import Database from 'better-sqlite3';
import { readdir, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backupLibrary } from './backupLibrary.ts';
import { seedGames, tempLibrary } from './testing.ts';

let library: Awaited<ReturnType<typeof tempLibrary>>;
beforeEach(async () => {
  library = await tempLibrary();
  seedGames(library.db, 'mame', ['pacman']);
});
afterEach(() => library.cleanup());

const at = (minute: number) => () => new Date(Date.UTC(2026, 11, 15, 9, minute, 0));

describe('backupLibrary', () => {
  it('FR-LIB-11: copies library.db into the backups folder before a gamelist import', async () => {
    const dir = join(library.dir, 'backups');
    const name = await backupLibrary(library.db.$client, dir, at(0));
    expect(name).toBe('library-2026-12-15T09-00-00-000Z-gamelist.db');
    const copy = new Database(join(dir, name), { readonly: true });
    try {
      expect(copy.prepare('select title from game_metadata').pluck().all()).toEqual(['pacman']);
    } finally {
      copy.close();
    }
  });

  it('FR-LIB-11: keeps the last 3 import backups and never deletes other files', async () => {
    const dir = join(library.dir, 'backups');
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'library-2026-01-01T00-00-00-000Z-v12.db'), 'migration backup');
    await writeFile(join(dir, 'settings-2026-01-01.json'), '{}');
    for (const minute of [1, 2, 3, 4]) await backupLibrary(library.db.$client, dir, at(minute));
    expect((await readdir(dir)).sort()).toEqual([
      'library-2026-01-01T00-00-00-000Z-v12.db',
      'library-2026-12-15T09-02-00-000Z-gamelist.db',
      'library-2026-12-15T09-03-00-000Z-gamelist.db',
      'library-2026-12-15T09-04-00-000Z-gamelist.db',
      'settings-2026-01-01.json',
    ]);
  });
});
