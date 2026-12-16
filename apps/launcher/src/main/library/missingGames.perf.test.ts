import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { removeMissingGames } from './missingGames.ts';
import { perfBudget, seedManyGames, tempLibrary } from './testing.ts';

const GAMES = 60_000;
let library: Awaited<ReturnType<typeof tempLibrary>>;
let ids: number[];

beforeAll(async () => {
  library = await tempLibrary();
  ids = seedManyGames(library.db, 'mame', GAMES);
  const client = library.db.$client;
  // Every game is in a collection, as after a NextLevelOS import: the cascade has rows to find.
  client.transaction(() => {
    const collection = Number(
      client
        .prepare(
          "insert into collections (name, sort, created_at) values ('All', 'manual', '2026-12-16')",
        )
        .run().lastInsertRowid,
    );
    const member = client.prepare(
      'insert into collection_games (collection_id, game_id, position) values (?, ?, ?)',
    );
    ids.forEach((id, position) => member.run(collection, id, position));
    client.prepare('update games set missing = 1').run();
  })();
}, 120_000);
afterAll(() => library.cleanup());

describe('remove missing games performance', () => {
  it('NFR-PERF, FR-LIB-14: removing 60k missing games in collections stays within budget', () => {
    const started = performance.now();
    const { removed } = removeMissingGames(library.db.$client, ids);
    const elapsed = performance.now() - started;
    expect(removed).toHaveLength(GAMES);
    expect(library.db.$client.prepare('select count(*) from collection_games').pluck().get()).toBe(
      0,
    );
    expect(elapsed).toBeLessThan(perfBudget(15_000));
  }, 120_000);
});
