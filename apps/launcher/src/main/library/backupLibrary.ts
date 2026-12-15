import type Database from 'better-sqlite3';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

/** Gamelist import backups kept; older ones are deleted. Migration backups are never touched. */
export const GAMELIST_BACKUPS_KEPT = 3;

const GAMELIST_BACKUP = /^library-[\dT-]+Z-gamelist\.db$/;

/**
 * Copies `library.db` into `dir` before a gamelist import (FR-LIB-11) and resolves the copy's file
 * name; then deletes all but the newest `GAMELIST_BACKUPS_KEPT` of those copies. SQLite's online
 * backup reads a consistent copy without blocking the launcher.
 */
export async function backupLibrary(
  client: Database.Database,
  dir: string,
  clock: () => Date,
): Promise<string> {
  await mkdir(dir, { recursive: true });
  const stamp = clock().toISOString().replace(/[:.]/g, '-');
  const name = `library-${stamp}-gamelist.db`;
  await client.backup(join(dir, name));
  // The ISO stamp sorts by time.
  const old = (await readdir(dir))
    .filter((file) => GAMELIST_BACKUP.test(file))
    .sort()
    .reverse()
    .slice(GAMELIST_BACKUPS_KEPT);
  for (const file of old) await rm(join(dir, file), { force: true });
  return name;
}
