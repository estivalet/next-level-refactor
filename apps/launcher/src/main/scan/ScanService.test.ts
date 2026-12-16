import { rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseGamelist } from '../gamelist/parseGamelist.ts';
import { planGamelistImport } from '../gamelist/planGamelistImport.ts';
import { GamelistImportRepository } from '../library/GamelistImportRepository.ts';
import { MediaRepository } from '../library/MediaRepository.ts';
import { setupScan, type ScanSetupOptions } from './serviceTesting.ts';
import { ScanCancelled, inProcessWalker, type Walker } from './walker.ts';

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});
const setup = (options: ScanSetupOptions = {}) => setupScan(cleanups, options);

describe('ScanService', () => {
  it('FR-LIB-3: a scan logs system folders it could not read', async () => {
    const logged: unknown[] = [];
    const { write, run, roms } = await setup({
      log: { error: (context) => logged.push(context) },
    });
    await write('Nintendo 64');
    const summary = await run(['nintendo-64']);
    expect(summary.outcome).toBe('completed');
    expect(logged).toEqual([{ systemId: 'nintendo-64', dirs: [join(roms, 'Nintendo 64')] }]);
  });

  it('a scan without addNew finds files for known games and adds no others', async () => {
    const { write, scan, library } = await setup();
    await write('Nintendo 64/Demo One.z64');
    await write('Nintendo 64/Demo Two.z64');
    library.db.$client
      .prepare(
        `insert into games (system_id, rel_path, size, mtime, missing, added_at)
         values ('nintendo-64', 'Demo One.z64', 0, 0, 1, '2026-10-21T00:00:00.000Z')`,
      )
      .run();
    await scan.start(['nintendo-64'], { addNew: false });
    await scan.whenIdle();
    expect(scan.status().last?.systems).toMatchObject([
      { systemId: 'nintendo-64', present: 1, added: 0, restored: 1 },
    ]);
    expect(library.repo.listSystemGames('nintendo-64')).toEqual([
      expect.objectContaining({ relPath: 'Demo One.z64', missing: false }),
    ]);
  });

  it('FR-LIB-11, US-C15: a system whose games come only from a gamelist gets no new games from a scan', async () => {
    const { write, scan, library } = await setup({
      systems: {
        'nintendo-64': { enabled: true, gamelistOnly: true },
        'sega-genesis': { enabled: true },
      },
    });
    await write('Nintendo 64/Demo One.z64');
    await write('Nintendo 64/bios.z64');
    await write('Sega Genesis/Other.md');
    library.db.$client
      .prepare(
        `insert into games (system_id, rel_path, size, mtime, missing, added_at)
         values ('nintendo-64', 'Demo One.z64', 0, 0, 1, '2026-10-21T00:00:00.000Z')`,
      )
      .run();
    // An ordinary scan of everything.
    await scan.start();
    await scan.whenIdle();
    expect(library.repo.listSystemGames('nintendo-64')).toEqual([
      expect.objectContaining({ relPath: 'Demo One.z64', missing: false }),
    ]);
    // Other systems still get their new games.
    expect(library.repo.listSystemGames('sega-genesis')).toEqual([
      expect.objectContaining({ relPath: 'Other.md' }),
    ]);
  });

  it('FR-LIB-11, US-C15: a rescan keeps the games a gamelist Replace hid hidden', async () => {
    const { write, scan, library } = await setup();
    await write('Nintendo 64/Demo One.z64');
    await write('Nintendo 64/bios.z64');
    await scan.start();
    await scan.whenIdle();
    const entries = parseGamelist(
      '<gameList><game><path>./Demo One.z64</path><name>Demo One</name></game></gameList>',
    );
    new GamelistImportRepository(library.db).write(
      'nintendo-64',
      (games) => planGamelistImport(entries ?? [], games, { details: 'replace', onlyListed: true }),
      new Date(Date.UTC(2026, 11, 16)),
    );
    const hidden = () =>
      library.db.$client
        .prepare(
          `select g.rel_path as relPath, coalesce(u.hidden, 0) as hidden from games g
           left join game_user_state u on u.game_id = g.id order by hidden`,
        )
        .all();
    expect(hidden()).toEqual([
      { relPath: 'Demo One.z64', hidden: 0 },
      { relPath: 'bios.z64', hidden: 1 },
    ]);

    // An ordinary scan (new games allowed) finds both files again.
    await scan.start();
    await scan.whenIdle();
    expect(scan.status().last?.outcome).toBe('completed');
    expect(hidden()).toEqual([
      { relPath: 'Demo One.z64', hidden: 0 },
      { relPath: 'bios.z64', hidden: 1 },
    ]);
  });

  type Library = Awaited<ReturnType<typeof setup>>['library'];
  const collectionOnly = (library: Library) =>
    library.db.$client
      .prepare(
        `insert into games (system_id, rel_path, size, mtime, missing, collection_only, added_at)
         values ('nintendo-64', 'Demo One.z64', 0, 0, 1, 1, '2026-10-21T00:00:00.000Z')`,
      )
      .run();
  const shown = (library: Library) =>
    library.db.$client
      .prepare("select collection_only from games where system_id = 'nintendo-64'")
      .pluck()
      .all();

  it('FR-LIB-3: a scan brings a collection-only game it finds into the system as added', async () => {
    const { write, run, library } = await setup();
    await write('Nintendo 64/Demo One.z64');
    collectionOnly(library);
    const summary = await run(['nintendo-64']);
    expect(summary.systems).toMatchObject([
      { systemId: 'nintendo-64', present: 1, added: 1, restored: 1 },
    ]);
    expect(shown(library)).toEqual([0]);
    expect(library.repo.systemCounts()).toEqual([
      { systemId: 'nintendo-64', games: 1, missing: 0, review: 0 },
    ]);
  });

  it('FR-IMP-1: a scan without addNew leaves a collection-only game in its collections only', async () => {
    const { write, scan, library } = await setup();
    await write('Nintendo 64/Demo One.z64');
    collectionOnly(library);
    await scan.start(['nintendo-64'], { addNew: false });
    await scan.whenIdle();
    expect(scan.status().last?.systems).toMatchObject([
      { systemId: 'nintendo-64', added: 0, restored: 1 },
    ]);
    expect(shown(library)).toEqual([1]);
  });

  it('FR-LIB-3: a scan adds the games of every enabled system and reports progress', async () => {
    const { write, run, events, library } = await setup();
    await write('Nintendo 64/Demo One.z64');
    await write('Nintendo 64/Sub/Demo Two.z64');
    const summary = await run();
    expect(summary).toMatchObject({
      scanId: 'scan-1',
      outcome: 'completed',
      systems: [
        { systemId: 'nintendo-64', present: 2, added: 2, moved: 0, restored: 0, missing: 0 },
      ],
      enabledSystemIds: [],
    });
    expect(events.map((e) => e.event)).toEqual([
      'scan.progress',
      'scan.progress',
      'library.changed',
      'scan.progress',
      'scan.finished',
    ]);
    expect(events[0]?.payload).toMatchObject({ systemsTotal: 1, systemId: null });
    expect(events[3]?.payload).toMatchObject({ systemsDone: 1, systemsTotal: 1, filesSeen: 2 });
    expect(library.repo.systemCounts()).toEqual([
      { systemId: 'nintendo-64', games: 2, missing: 0, review: 0 },
    ]);
  });

  it('US-C12: a scan gives games their folder filters and a move changes them', async () => {
    const { write, run, roms, library } = await setup();
    await write('Nintendo 64/! Prototypes/Demo.z64', 'demo');
    await write('Nintendo 64/Other.z64');
    await run();
    const client = library.db.$client;
    const filters = () =>
      client
        .prepare(
          `select m.title || ':' || f.filter || ':' || f.source from game_filters f
           join game_metadata m on m.game_id = f.game_id order by 1`,
        )
        .pluck()
        .all();
    expect(filters()).toEqual(['Demo:prototype:folder', 'Other:official:folder']);

    client
      .prepare(
        "insert into game_filters (game_id, filter) select game_id, 'rpg' from game_metadata where title = 'Demo'",
      )
      .run();
    await rename(
      join(roms, 'Nintendo 64/! Prototypes/Demo.z64'),
      join(roms, 'Nintendo 64/Demo.z64'),
    );
    await run();
    expect(filters()).toEqual(['Demo:official:folder', 'Demo:rpg:own', 'Other:official:folder']);
  });

  it('FR-THM-2: a scan indexes game media and a rescan drops deleted files', async () => {
    const { write, run, roms, library, events } = await setup();
    await write('Nintendo 64/Demo.z64');
    await write('Nintendo 64/media/box-front/Demo.png', 'png');
    await write('Nintendo 64/media/video/Demo.mp4', 'mp4');
    await run();
    const media = new MediaRepository(library.db);
    const id = library.repo.listSystemGames('nintendo-64')[0]?.id ?? 0;
    expect(media.kindsByGame([id]).get(id)).toEqual(['box-front', 'video']);

    events.length = 0;
    await rm(join(roms, 'Nintendo 64', 'media', 'video', 'Demo.mp4'));
    await run();
    expect(media.kindsByGame([id]).get(id)).toEqual(['box-front']);
    expect(events.map((e) => e.event)).toContain('library.changed');
  });

  it('FR-LIB-3: scan all includes untouched systems whose folder exists and enables those with games', async () => {
    const { write, run, events, settings } = await setup({ systems: {} });
    await write('Sega Genesis/Demo.md');
    const summary = await run();
    expect(summary.systems.map((s) => s.systemId)).toEqual(['sega-genesis']);
    expect(summary.enabledSystemIds).toEqual(['sega-genesis']);
    const current = settings.get();
    expect(current.kind === 'ok' && current.snapshot.settings.systems).toEqual({
      'sega-genesis': { enabled: true },
    });
    expect(events.filter((e) => e.event === 'settings.changed')).toHaveLength(1);
  });

  it('FR-LIB-3: a system switched off is neither scanned nor re-enabled', async () => {
    const { write, run, settings } = await setup({
      systems: { 'switched-off': { enabled: false } },
    });
    await write('Off/Demo.zip');
    const summary = await run();
    expect(summary.systems).toEqual([]);
    expect(summary.enabledSystemIds).toEqual([]);
    const current = settings.get();
    expect(current.kind === 'ok' && current.snapshot.settings.systems).toEqual({
      'switched-off': { enabled: false },
    });
  });

  it('FR-LIB-4: a disconnected drive marks games missing; reconnecting restores the same rows', async () => {
    const { write, run, roms, library } = await setup();
    await write('Nintendo 64/Demo.z64');
    await run();
    const before = library.db.$client.prepare('select game_id, title from game_metadata').all();

    await rename(roms, `${roms}-away`);
    const gone = await run();
    expect(gone.systems).toEqual([
      { systemId: 'nintendo-64', present: 0, added: 0, moved: 0, restored: 0, missing: 1 },
    ]);
    expect(library.repo.systemCounts()).toEqual([
      { systemId: 'nintendo-64', games: 1, missing: 1, review: 0 },
    ]);

    await rename(`${roms}-away`, roms);
    const back = await run();
    expect(back.systems[0]).toMatchObject({ present: 1, added: 0, restored: 1, missing: 0 });
    expect(library.db.$client.prepare('select game_id, title from game_metadata').all()).toEqual(
      before,
    );
  });

  it('FR-LIB-3: cancel stops the scan; the interrupted system is unchanged', async () => {
    let walks = 0;
    let started: () => void = () => undefined;
    const secondStarted = new Promise<void>((resolve) => (started = resolve));
    const createWalker = (): Walker => {
      const real = inProcessWalker();
      let reject: (error: unknown) => void = () => undefined;
      return {
        walk: (job) => {
          walks += 1;
          if (walks === 1) return real.walk(job);
          started();
          return new Promise((_resolve, rejectWalk) => (reject = rejectWalk));
        },
        stop: () => {
          reject(new ScanCancelled());
        },
      };
    };
    const { write, scan, library } = await setup({
      systems: { 'nintendo-64': { enabled: true }, 'sega-genesis': { enabled: true } },
      createWalker,
    });
    await write('Nintendo 64/Demo.z64');
    await write('Sega Genesis/Demo.md');

    await scan.start();
    await secondStarted;
    expect(scan.cancel().running).toBe(true);
    await scan.whenIdle();

    const status = scan.status();
    expect(status.running).toBe(false);
    expect(status.progress).toBeNull();
    expect(status.last).toMatchObject({
      outcome: 'cancelled',
      systems: [{ systemId: 'nintendo-64' }],
    });
    expect(library.repo.systemCounts()).toEqual([
      { systemId: 'nintendo-64', games: 1, missing: 0, review: 0 },
    ]);
  });

  it('FR-LIB-3: starting while a scan runs returns the running status', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const createWalker = (): Walker => {
      const real = inProcessWalker();
      return { walk: async (job) => (await gate, real.walk(job)), stop: () => undefined };
    };
    const { scan } = await setup({ createWalker });
    const first = await scan.start();
    const second = await scan.start();
    expect(first.running).toBe(true);
    expect(second).toEqual(scan.status());
    release();
    await scan.whenIdle();
    expect(scan.status().last?.systems).toHaveLength(1);
  });

  it('FR-LIB-3: an unknown explicit system id is rejected', async () => {
    const { scan } = await setup();
    await expect(scan.start(['nope'])).rejects.toMatchObject({
      error: { code: 'VALIDATION_FAILED' },
    });
    expect(scan.status().running).toBe(false);
  });

  it('FR-LIB-3: a failing walk ends the scan as failed', async () => {
    const createWalker = (): Walker => ({
      walk: () => Promise.reject(new Error('disk on fire')),
      stop: () => undefined,
    });
    const { run } = await setup({ createWalker });
    expect((await run()).outcome).toBe('failed');
  });

  it('NFR-REL-1: a failed settings write still finishes the scan', async () => {
    const { write, run, scan, events } = await setup({
      systems: {},
      wrapSettings: (settings) => ({
        get: () => settings.get(),
        update: () => Promise.reject(new Error('EPERM: file locked')),
      }),
    });
    await write('Sega Genesis/Demo.md');
    const summary = await run();
    expect(summary).toMatchObject({ outcome: 'completed', enabledSystemIds: [] });
    expect(scan.status().running).toBe(false);
    expect(events.at(-1)?.event).toBe('scan.finished');
  });

  it('FR-LIB-3: enabling found systems never overwrites an entry saved meanwhile', async () => {
    const { write, run, settings } = await setup({
      systems: {},
      wrapSettings: (real) => ({
        get: () => real.get(),
        // The user's save lands in the queue just before the scan's update.
        update: async (change) => {
          const current = real.get();
          if (current.kind !== 'ok') throw new Error('not ok');
          await real.save(
            {
              ...current.snapshot.settings,
              systems: { 'sega-genesis': { enabled: false, folderName: 'Sega Genesis' } },
            },
            current.snapshot.revision,
          );
          return real.update(change);
        },
      }),
    });
    await write('Sega Genesis/Demo.md');
    expect((await run()).enabledSystemIds).toEqual([]);
    const current = settings.get();
    expect(current.kind === 'ok' && current.snapshot.settings.systems).toEqual({
      'sega-genesis': { enabled: false, folderName: 'Sega Genesis' },
    });
  });

  it('FR-LIB-3: a scan is running and cancellable while folders are still being checked', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { scan } = await setup({
      systems: {},
      folderExists: async () => {
        await gate;
        return true;
      },
    });
    const started = await scan.start();
    expect(started).toMatchObject({ running: true, progress: { systemId: null } });
    expect(scan.cancel().running).toBe(true);
    release();
    await scan.whenIdle();
    expect(scan.status().last).toMatchObject({ outcome: 'cancelled', systems: [] });
  });
});
