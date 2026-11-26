import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CollectionRepository } from './CollectionRepository.ts';
import { GameExportReader } from './GameExportReader.ts';
import { seedGames, tempLibrary } from './testing.ts';

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

async function setup() {
  const temp = await tempLibrary();
  cleanups.push(temp.cleanup);
  const reader = new GameExportReader(
    temp.db,
    (row) => join('X:', 'roms', row.systemId, row.relPath),
    (id) => (id === 'nintendo-64' ? 'Nintendo 64' : id),
  );
  return { ...temp, reader };
}

const N64 = { kind: 'system', systemId: 'nintendo-64' } as const;

describe('GameExportReader.deleteLaterGames', () => {
  it('US-C14: deleteLaterGames lists the Delete later tab with system and disc group', async () => {
    const { db, reader } = await setup();
    const ids = seedGames(db, 'nintendo-64', [
      { title: 'Saga', relPath: 'Saga (USA) (Disc 1).chd' },
      { title: 'Adventure', hidden: true },
      { title: 'Gone', missing: true },
      { title: 'Kept' },
    ]);
    const mark = db.$client.prepare(
      `insert into game_user_state (game_id, delete_later) values (?, 1)
       on conflict (game_id) do update set delete_later = 1`,
    );
    for (const id of ids.slice(0, 3)) mark.run(id);
    db.$client.prepare(`update games set disc_group = 'Saga (USA)' where id = ?`).run(ids[0]);

    expect(reader.deleteLaterGames(N64)).toEqual([
      {
        title: 'Adventure',
        systemId: 'nintendo-64',
        system: 'Nintendo 64',
        relPath: 'Adventure.zip',
        discGroup: null,
      },
      {
        title: 'Saga',
        systemId: 'nintendo-64',
        system: 'Nintendo 64',
        relPath: 'Saga (USA) (Disc 1).chd',
        discGroup: 'Saga (USA)',
      },
    ]);
  });
});

describe('GameExportReader.catalogInstallFiles', () => {
  it('FR-LIB-20: lists every file Catalog installs wrote, with their location', async () => {
    const { db, reader } = await setup();
    const [game] = seedGames(db, 'nintendo-64', ['Homebrew']);
    expect(reader.catalogInstallFiles()).toEqual([]);
    db.$client
      .prepare(
        `insert into catalog_installs (game_id, catalog_item_id, version, files, location_id,
           state, on_lapse, installed_at) values (?, 'item-1', 1, ?, 'loc-c', 'current', 'keep', ?)`,
      )
      .run(game, JSON.stringify(['Nintendo 64/Homebrew.z64', 'Nintendo 64/Homebrew.txt']), 'now');

    expect(reader.catalogInstallFiles()).toEqual([
      { locationId: 'loc-c', relPath: 'Nintendo 64/Homebrew.z64' },
      { locationId: 'loc-c', relPath: 'Nintendo 64/Homebrew.txt' },
    ]);
  });
});

describe('GameExportReader', () => {
  it('FR-LIB-11: every game of a system, hidden and missing ones too, by title', async () => {
    const { db, reader } = await setup();
    const [racer] = seedGames(db, 'nintendo-64', [
      {
        title: 'Racer',
        year: 1997,
        genre: 'Racing',
        favorite: true,
        playCount: 2,
        filters: ['hack'],
      },
      { title: 'Adventure', hidden: true },
      { title: 'Zebra', missing: true },
    ]);
    seedGames(db, 'sega-genesis', ['Other']);
    db.$client
      .prepare(
        `update game_metadata set developer = 'Studio', description = 'Fast.', rating = 4
         where game_id = ?`,
      )
      .run(racer);

    const games = reader.read(N64, null);

    expect(games.map((game) => game.title)).toEqual(['Adventure', 'Racer', 'Zebra']);
    expect(games[1]).toEqual({
      title: 'Racer',
      system: 'Nintendo 64',
      year: 1997,
      genre: 'Racing',
      players: null,
      developer: 'Studio',
      publisher: null,
      region: null,
      description: 'Fast.',
      rating: 4,
      userRating: null,
      favorite: true,
      completed: false,
      hidden: false,
      missing: false,
      path: join('X:', 'roms', 'nintendo-64', 'Racer.zip'),
      relPath: 'Racer.zip',
      playCount: 2,
      lastPlayed: null,
      added: '2026-10-21T12:00:00.000Z',
      filters: ['hack'],
      playability: null,
      playabilityNote: null,
    });
    expect(games[0]?.hidden).toBe(true);
    expect(games[2]?.missing).toBe(true);
  });

  it('FR-LIB-13: the playability mark and note export', async () => {
    const { db, reader } = await setup();
    const [racer = 0] = seedGames(db, 'nintendo-64', ['Racer']);
    db.$client
      .prepare(
        `insert into game_user_state (game_id, playability, playability_note, playability_at)
         values (?, 'issues', 'Slow menus', '2026-11-03T00:00:00.000Z')`,
      )
      .run(racer);
    expect(reader.read(N64, null)[0]).toMatchObject({
      playability: 'issues',
      playabilityNote: 'Slow menus',
    });
  });

  it('FR-LIB-11: the shown list keeps its tab, genre and sort', async () => {
    const { db, reader } = await setup();
    seedGames(db, 'nintendo-64', [
      { title: 'Alpha', year: 1999, genre: 'Racing', favorite: true },
      { title: 'Beta', year: 1990, genre: 'Racing', favorite: true },
      { title: 'Gamma', year: 1980, genre: 'Puzzle', favorite: true },
      { title: 'Delta', year: 1985, genre: 'Racing' },
    ]);

    const games = reader.read(N64, { tab: 'favorites', sort: 'year', genre: 'Racing' });

    expect(games.map((game) => game.title)).toEqual(['Beta', 'Alpha']);
  });

  it('FR-LIB-11: a collection exports in its own order across systems', async () => {
    const { db, reader } = await setup();
    const [a] = seedGames(db, 'nintendo-64', ['Alpha']);
    const [b] = seedGames(db, 'sega-genesis', ['Beta']);
    const collections = new CollectionRepository(db, () => new Date(Date.UTC(2026, 9, 21)));
    const { id } = collections.create('Picks');
    collections.update(id, { sort: 'manual' });
    collections.addGames(id, [b ?? 0, a ?? 0]);
    collections.move(id, [b ?? 0], a ?? 0); // by hand: Beta before Alpha

    const games = reader.read({ kind: 'collection', collectionId: id }, null);

    expect(games.map((game) => [game.title, game.system])).toEqual([
      ['Beta', 'sega-genesis'],
      ['Alpha', 'Nintendo 64'],
    ]);
  });

  it('FR-LIB-11: NOT_FOUND for a collection that is gone', async () => {
    const { reader } = await setup();
    expect(() => reader.read({ kind: 'collection', collectionId: 99 }, null)).toThrow();
  });

  it('D63: an export of the list narrowed to Essentials only has just those games', async () => {
    const { db, reader } = await setup();
    const [mario = 0] = seedGames(db, 'nintendo-64', ['Mario 64', 'Other']);
    const collections = new CollectionRepository(db, () => new Date());
    collections.addGames(collections.create('N64 Essentials').id, [mario]);
    const games = reader.read(N64, { tab: 'all', essentials: true });
    expect(games.map((g) => g.title)).toEqual(['Mario 64']);
  });

  it('FR-LIB-10: an export of a searched list has only the matching games', async () => {
    const { db, reader } = await setup();
    seedGames(db, 'nintendo-64', ['Mario', 'Zelda', 'Metroid']);
    const games = reader.read(N64, { tab: 'all', text: 'zel' });
    expect(games.map((g) => g.title)).toEqual(['Zelda']);
  });

  it('FR-LIB-10: search text with quotes and stars exports without an error', async () => {
    const { db, reader } = await setup();
    seedGames(db, 'nintendo-64', ['Mario', 'Zelda']);
    expect(() => reader.read(N64, { tab: 'all', text: '"zel* (' })).not.toThrow();
  });
});
