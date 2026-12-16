import { AppErrorException } from '@nextlevel/shared';
import { stat, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import type { EmitEvent } from '../ipc/events.ts';
import { backupLibrary } from '../library/backupLibrary.ts';
import { refreshFolderFilters } from '../library/folderFilters.ts';
import { GamelistImportRepository } from '../library/GamelistImportRepository.ts';
import type { LibraryDb } from '../library/openLibrary.ts';
import type { ScanService } from '../scan/ScanService.ts';
import type { SettingsService } from '../settings/SettingsService.ts';
import { GamelistImportService } from './GamelistImportService.ts';
import { scanSystemOnly, withGamelistOnly } from './gamelistSteps.ts';

export interface GamelistImportParts {
  db: LibraryDb;
  /** `<data>\backups`, where migrations also back up `library.db`. */
  backupsDir: string;
  systemExists: (systemId: string) => boolean;
  /** A scan or a NextLevelOS import is running. */
  busy: () => boolean;
  /** The current folder filter settings (FR-LIB-18). */
  folderFilters: () => Parameters<typeof refreshFolderFilters>[1];
  emit: EmitEvent;
  /** Native Open dialog for a gamelist.xml; null when cancelled. */
  pickFile: () => Promise<string | null>;
  scan: Pick<ScanService, 'start' | 'whenIdle' | 'status'>;
  settings: Pick<SettingsService, 'update'>;
  log: { warn(context: object, msg: string): void };
  /** The system's "games come only from an imported gamelist" setting is on. */
  isGamelistOnly: (systemId: string) => boolean;
}

/** The gamelist.xml import (FR-LIB-11, US-C15) on the open library, with the real disk. */
export function createGamelistImport(parts: GamelistImportParts): GamelistImportService {
  const { db } = parts;
  const clock = () => new Date();
  return new GamelistImportService({
    repo: new GamelistImportRepository(db),
    systemExists: parts.systemExists,
    pickFile: parts.pickFile,
    readFile: (path) => readFile(path),
    fileSize: async (path) => (await stat(path)).size,
    busy: parts.busy,
    backup: () => backupLibrary(db.$client, parts.backupsDir, clock),
    // Games added as missing get their folder filters now, as a scan would give them.
    afterWrite: (systemId) => {
      db.$client.transaction(() => {
        refreshFolderFilters(db.$client, parts.folderFilters(), systemId);
      })();
    },
    scanSystem: (systemId) => scanSystemOnly(parts.scan, systemId),
    setGamelistOnly: async (systemId) => {
      const saved = await parts.settings.update((current) => withGamelistOnly(current, systemId));
      if (!saved.ok) throw new AppErrorException(saved.error);
    },
    isGamelistOnly: parts.isGamelistOnly,
    log: parts.log,
    emit: parts.emit,
    clock,
    newToken: randomUUID,
  });
}
