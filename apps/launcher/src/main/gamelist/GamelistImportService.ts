import {
  AppErrorException,
  ERROR_CODES,
  GAMELIST_SKIPPED_SHOWN,
  type ErrorCode,
  type GamelistImportApply,
  type GamelistImportPick,
  type GamelistImportPreview,
  type GamelistImportResult,
} from '@nextlevel/shared';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import type { EmitEvent } from '../ipc/events.ts';
import type { GamelistImportRepository } from '../library/GamelistImportRepository.ts';
import { parseGamelist, type GamelistEntry } from './parseGamelist.ts';
import { planGamelistImport } from './planGamelistImport.ts';

/** A gamelist larger than this is refused (a 40k-game MAME list is about 30 MB). */
export const GAMELIST_MAX_BYTES = 64 * 1024 * 1024;

export interface GamelistImportDeps {
  repo: Pick<GamelistImportRepository, 'systemGames' | 'write'>;
  systemExists: (systemId: string) => boolean;
  /** Native Open dialog for a `.xml`; null when cancelled. */
  pickFile: () => Promise<string | null>;
  readFile: (path: string) => Promise<Buffer>;
  fileSize: (path: string) => Promise<number>;
  /** A scan or another import is running. */
  busy: () => boolean;
  /** Copies `library.db` to the backups folder; resolves the copy's file name. */
  backup: () => Promise<string>;
  /** After a write: the system's folder filters for the games it added (FR-LIB-18). */
  afterWrite: (systemId: string) => void;
  emit: EmitEvent;
  clock: () => Date;
  newToken: () => string;
}

interface Picked {
  token: string;
  systemId: string;
  path: string;
  hash: string;
}

function fail(code: ErrorCode, details?: unknown): never {
  throw new AppErrorException({ code, message: ERROR_CODES[code], details });
}

const hashOf = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/**
 * Imports an EmulationStation `gamelist.xml` into one system (FR-LIB-11, US-C15). `pick` reads and
 * plans the file for both modes and writes nothing; `apply` re-reads it (CONFLICT when it changed),
 * backs up `library.db`, then writes the plan into that system only, in one transaction. Main
 * keeps the picked file: the renderer only names the preview by its token.
 */
export class GamelistImportService {
  private picked: Picked | null = null;
  private applying = false;

  constructor(private readonly deps: GamelistImportDeps) {}

  async pick({ systemId }: GamelistImportPick): Promise<GamelistImportPreview> {
    const { deps } = this;
    if (!deps.systemExists(systemId)) fail('NOT_FOUND', { systemId });
    this.picked = null;
    const path = await deps.pickFile();
    if (path === null) return { status: 'cancelled' };
    if ((await deps.fileSize(path)) > GAMELIST_MAX_BYTES) {
      return { status: 'invalid', reason: 'tooLarge' };
    }
    const bytes = await deps.readFile(path);
    const entries = parseGamelist(bytes.toString('utf8'));
    if (entries === null) return { status: 'invalid', reason: 'notGamelist' };
    const games = deps.repo.systemGames(systemId);
    const merge = planGamelistImport(entries, games, 'merge');
    const replace = planGamelistImport(entries, games, 'replace');
    const token = deps.newToken();
    this.picked = { token, systemId, path, hash: hashOf(bytes) };
    return {
      status: 'ready',
      token,
      file: basename(path),
      entries: entries.length,
      merge: merge.counts,
      replace: replace.counts,
      skipped: replace.skipped.slice(0, GAMELIST_SKIPPED_SHOWN),
      skippedTotal: replace.skipped.length,
    };
  }

  async apply({ token, mode }: GamelistImportApply): Promise<GamelistImportResult> {
    const { deps } = this;
    const picked = this.picked;
    if (picked?.token !== token) fail('CONFLICT', { reason: 'noPick' });
    if (this.applying || deps.busy()) fail('BUSY');
    this.applying = true;
    try {
      const entries = await this.reread(picked);
      const backup = await deps.backup();
      const written = deps.repo.write(
        picked.systemId,
        (games) => planGamelistImport(entries, games, mode),
        deps.clock(),
      );
      this.picked = null;
      deps.afterWrite(picked.systemId);
      deps.emit('library.changed', { systems: [picked.systemId] });
      // A removed game may have been a collection's last one (FR-MENU-2).
      if (written.counts.removed > 0) deps.emit('menus.changed', {});
      return { ...written.counts, backup };
    } finally {
      this.applying = false;
    }
  }

  /** The picked file's entries, as long as it is the file the preview read. */
  private async reread(picked: Picked): Promise<GamelistEntry[]> {
    const bytes = await this.deps.readFile(picked.path).catch(() => null);
    if (bytes === null || hashOf(bytes) !== picked.hash)
      fail('CONFLICT', { reason: 'fileChanged' });
    return parseGamelist(bytes.toString('utf8')) ?? fail('CONFLICT', { reason: 'fileChanged' });
  }
}
