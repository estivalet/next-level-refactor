import type { AppError } from '@nextlevel/shared';
import { AppErrorException } from '@nextlevel/shared';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { EmitEvent } from '../ipc/events.ts';
import { GamelistImportRepository } from '../library/GamelistImportRepository.ts';
import { seedGames, tempLibrary } from '../library/testing.ts';
import { GamelistImportService, type GamelistImportDeps } from './GamelistImportService.ts';

const FILE = 'D:\\scripts\\mame\\gamelist.xml';
const GAMELIST = `<?xml version="1.0"?>
<gameList>
  <game><path>./pacman.zip</path><name>Pac-Man</name></game>
  <game><path>./newset.zip</path></game>
  <game><path>../outside.zip</path></game>
</gameList>`;

let library: Awaited<ReturnType<typeof tempLibrary>>;
let files: Map<string, string>;
let deps: GamelistImportDeps & {
  emit: Mock<EmitEvent>;
  backup: Mock<() => Promise<string>>;
  afterWrite: Mock<(systemId: string) => void>;
  scanSystem: Mock<(systemId: string) => Promise<void>>;
  setGamelistOnly: Mock<(systemId: string) => Promise<void>>;
  isGamelistOnly: Mock<(systemId: string) => boolean>;
};
let ids: number[];

beforeEach(async () => {
  library = await tempLibrary();
  ids = seedGames(library.db, 'mame', [
    { title: 'pacman', relPath: 'pacman.zip' },
    { title: 'oldset', relPath: 'oldset.zip', missing: true },
  ]);
  seedGames(library.db, 'fbneo', [{ title: 'oldset', relPath: 'oldset.zip', missing: true }]);
  files = new Map([[FILE, GAMELIST]]);
  deps = {
    repo: new GamelistImportRepository(library.db),
    systemExists: (id) => id === 'mame' || id === 'fbneo',
    pickFile: () => Promise.resolve(FILE),
    readFile: (path) => {
      const text = files.get(path);
      return text === undefined
        ? Promise.reject(new Error('ENOENT'))
        : Promise.resolve(Buffer.from(text, 'utf8'));
    },
    fileSize: (path) => Promise.resolve(files.get(path)?.length ?? 0),
    busy: () => false,
    backup: vi.fn<() => Promise<string>>(() => Promise.resolve('library-2026-12-15-gamelist.db')),
    afterWrite: vi.fn<(systemId: string) => void>(),
    scanSystem: vi.fn<(systemId: string) => Promise<void>>(() => Promise.resolve()),
    setGamelistOnly: vi.fn<(systemId: string) => Promise<void>>(() => Promise.resolve()),
    isGamelistOnly: vi.fn<(systemId: string) => boolean>(() => false),
    log: { warn: () => undefined },
    emit: vi.fn<EmitEvent>(),
    clock: () => new Date(Date.UTC(2026, 11, 15)),
    newToken: () => 'token-1',
  };
});
afterEach(() => library.cleanup());

const service = () => new GamelistImportService(deps);
const gamesIn = (systemId: string) =>
  library.db.$client
    .prepare('select rel_path from games where system_id = ? order by rel_path')
    .pluck()
    .all(systemId);

async function errorOf(run: () => Promise<unknown>): Promise<AppError> {
  try {
    await run();
  } catch (error) {
    if (error instanceof AppErrorException) return error.error;
    throw error;
  }
  throw new Error('expected an AppErrorException');
}

describe('GamelistImportService', () => {
  it('FR-LIB-11, US-C15: pick previews each Details choice, with all or only listed games, and writes nothing', async () => {
    const all = { matched: 1, changed: 1, added: 1, removed: 0, hidden: 0, shown: 0, total: 3 };
    const onlyListed = { ...all, removed: 1, total: 2 };
    const preview = await service().pick({ systemId: 'mame' });
    expect(preview).toEqual({
      status: 'ready',
      token: 'token-1',
      file: 'gamelist.xml',
      entries: 3,
      counts: { merge: { all, onlyListed }, replace: { all, onlyListed } },
      gamelistOnly: false,
      skipped: [{ path: '../outside.zip', reason: 'outsideFolder' }],
      skippedTotal: 1,
    });
    expect(gamesIn('mame')).toEqual(['oldset.zip', 'pacman.zip']);
    expect(deps.backup).not.toHaveBeenCalled();
  });

  it('FR-LIB-11, US-C15: pick scans the system first, so the preview matches the disk', async () => {
    // The scan finds oldset's file again: Replace then hides it instead of removing it.
    deps.scanSystem.mockImplementation((systemId) => {
      library.db.$client
        .prepare("update games set missing = 0 where system_id = ? and rel_path = 'oldset.zip'")
        .run(systemId);
      return Promise.resolve();
    });
    const preview = await service().pick({ systemId: 'mame' });
    expect(deps.scanSystem).toHaveBeenCalledWith('mame');
    expect(preview).toMatchObject({
      counts: { replace: { onlyListed: { removed: 0, hidden: 1, total: 2 } } },
    });
  });

  it('FR-LIB-11, US-C15: the preview says whether the system takes its games only from gamelists', async () => {
    deps.isGamelistOnly.mockReturnValue(true);
    expect(await service().pick({ systemId: 'mame' })).toMatchObject({ gamelistOnly: true });
    expect(deps.isGamelistOnly).toHaveBeenCalledWith('mame');
  });

  it('FR-LIB-11: pick is BUSY while a scan or import runs, before any dialog', async () => {
    deps.busy = () => true;
    const pickFile = vi.fn(() => Promise.resolve(FILE));
    deps.pickFile = pickFile;
    expect((await errorOf(() => service().pick({ systemId: 'mame' }))).code).toBe('BUSY');
    expect(pickFile).not.toHaveBeenCalled();
    expect(deps.scanSystem).not.toHaveBeenCalled();
  });

  it('FR-LIB-11: a scan that fails stops the pick, and nothing can be applied', async () => {
    deps.scanSystem.mockImplementation(() => Promise.reject(new Error('scan failed')));
    const imports = service();
    await expect(imports.pick({ systemId: 'mame' })).rejects.toThrow('scan failed');
    expect(
      (
        await errorOf(() =>
          imports.apply({ token: 'token-1', details: 'replace', onlyListed: true }),
        )
      ).code,
    ).toBe('CONFLICT');
  });

  it('FR-LIB-11, US-C15: after the write the system is scanned again, so listed files show as present', async () => {
    const order: string[] = [];
    deps.scanSystem.mockImplementation(() => {
      order.push(`scan:${gamesIn('mame').join(',')}`);
      return Promise.resolve();
    });
    const imports = service();
    await imports.pick({ systemId: 'mame' });
    await imports.apply({ token: 'token-1', details: 'replace', onlyListed: true });
    expect(order).toEqual(['scan:oldset.zip,pacman.zip', 'scan:newset.zip,pacman.zip']);
  });

  it('FR-LIB-11: a scan that fails after the write is logged; the import still stands', async () => {
    const warn = vi.fn();
    deps.log = { warn };
    const imports = service();
    await imports.pick({ systemId: 'mame' });
    deps.scanSystem.mockImplementation(() => Promise.reject(new Error('drive gone')));
    const result = await imports.apply({ token: 'token-1', details: 'replace', onlyListed: true });
    expect(result.added).toBe(1);
    expect(gamesIn('mame')).toEqual(['newset.zip', 'pacman.zip']);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ systemId: 'mame' }),
      'scan after a gamelist import failed',
    );
  });

  it('FR-LIB-11, US-C15: apply turns on games-only-from-a-gamelist when asked, and only then', async () => {
    const imports = service();
    await imports.pick({ systemId: 'mame' });
    await imports.apply({ token: 'token-1', details: 'replace', onlyListed: true });
    expect(deps.setGamelistOnly).not.toHaveBeenCalled();
    await imports.pick({ systemId: 'mame' });
    await imports.apply({
      token: 'token-1',
      details: 'replace',
      onlyListed: true,
      gamelistOnly: true,
    });
    expect(deps.setGamelistOnly).toHaveBeenCalledWith('mame');
  });

  it('FR-LIB-11: a cancelled dialog, a file that is not a gamelist or a huge file is reported', async () => {
    deps.pickFile = () => Promise.resolve(null);
    expect(await service().pick({ systemId: 'mame' })).toEqual({ status: 'cancelled' });
    deps.pickFile = () => Promise.resolve(FILE);
    files.set(FILE, '<LaunchBox/>');
    expect(await service().pick({ systemId: 'mame' })).toEqual({
      status: 'invalid',
      reason: 'notGamelist',
    });
    deps.fileSize = () => Promise.resolve(200 * 1024 * 1024);
    expect(await service().pick({ systemId: 'mame' })).toEqual({
      status: 'invalid',
      reason: 'tooLarge',
    });
  });

  it('FR-LIB-11: an unknown system is NOT_FOUND before any dialog', async () => {
    const pickFile = vi.fn(() => Promise.resolve(FILE));
    deps.pickFile = pickFile;
    expect((await errorOf(() => service().pick({ systemId: 'nope' }))).code).toBe('NOT_FOUND');
    expect(pickFile).not.toHaveBeenCalled();
  });

  it('FR-LIB-11, US-C15: apply backs up first, then writes the picked system only', async () => {
    const order: string[] = [];
    deps.backup.mockImplementation(() => {
      order.push(`backup:${gamesIn('mame').join(',')}`);
      return Promise.resolve('library-2026-12-15-gamelist.db');
    });
    const imports = service();
    await imports.pick({ systemId: 'mame' });
    const result = await imports.apply({ token: 'token-1', details: 'replace', onlyListed: true });

    expect(order).toEqual(['backup:oldset.zip,pacman.zip']);
    expect(result).toEqual({
      matched: 1,
      changed: 1,
      added: 1,
      removed: 1,
      hidden: 0,
      shown: 0,
      total: 2,
      backup: 'library-2026-12-15-gamelist.db',
    });
    expect(gamesIn('mame')).toEqual(['newset.zip', 'pacman.zip']);
    expect(gamesIn('fbneo')).toEqual(['oldset.zip']);
    expect(deps.afterWrite).toHaveBeenCalledWith('mame');
    expect(deps.emit).toHaveBeenCalledWith('library.changed', { systems: ['mame'] });
    expect(deps.emit).toHaveBeenCalledWith('menus.changed', {});
  });

  it('FR-LIB-11: apply without a matching pick, or a second time, is CONFLICT and writes nothing', async () => {
    const imports = service();
    expect(
      (
        await errorOf(() =>
          imports.apply({ token: 'token-1', details: 'merge', onlyListed: false }),
        )
      ).code,
    ).toBe('CONFLICT');
    await imports.pick({ systemId: 'mame' });
    expect(
      (await errorOf(() => imports.apply({ token: 'other', details: 'merge', onlyListed: false })))
        .code,
    ).toBe('CONFLICT');
    await imports.apply({ token: 'token-1', details: 'merge', onlyListed: false });
    expect(
      (
        await errorOf(() =>
          imports.apply({ token: 'token-1', details: 'merge', onlyListed: false }),
        )
      ).code,
    ).toBe('CONFLICT');
    expect(deps.backup).toHaveBeenCalledTimes(1);
  });

  it('FR-LIB-11: a file changed since the preview is CONFLICT and writes nothing', async () => {
    const imports = service();
    await imports.pick({ systemId: 'mame' });
    files.set(FILE, GAMELIST.replace('Pac-Man', 'Changed'));
    const error = await errorOf(() =>
      imports.apply({ token: 'token-1', details: 'replace', onlyListed: true }),
    );
    expect(error).toMatchObject({ code: 'CONFLICT', details: { reason: 'fileChanged' } });
    expect(gamesIn('mame')).toEqual(['oldset.zip', 'pacman.zip']);
    expect(deps.backup).not.toHaveBeenCalled();
  });

  it('FR-LIB-11: while a scan or import runs, apply is BUSY and writes nothing', async () => {
    const imports = service();
    await imports.pick({ systemId: 'mame' });
    deps.busy = () => true;
    expect(
      (
        await errorOf(() =>
          imports.apply({ token: 'token-1', details: 'replace', onlyListed: true }),
        )
      ).code,
    ).toBe('BUSY');
    expect(gamesIn('mame')).toEqual(['oldset.zip', 'pacman.zip']);
  });

  it('FR-LIB-11: a failed backup stops the import before anything is written', async () => {
    deps.backup.mockImplementation(() => Promise.reject(new Error('disk full')));
    const imports = service();
    await imports.pick({ systemId: 'mame' });
    await expect(
      imports.apply({ token: 'token-1', details: 'replace', onlyListed: true }),
    ).rejects.toThrow('disk full');
    expect(gamesIn('mame')).toEqual(['oldset.zip', 'pacman.zip']);
    expect(
      library.db.$client
        .prepare('select title from game_metadata where game_id = ?')
        .pluck()
        .get(ids[0]),
    ).toBe('pacman');
  });
});
