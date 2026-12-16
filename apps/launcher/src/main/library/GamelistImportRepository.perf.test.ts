import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseGamelist } from '../gamelist/parseGamelist.ts';
import { planGamelistImport } from '../gamelist/planGamelistImport.ts';
import { GamelistImportRepository } from './GamelistImportRepository.ts';
import { perfBudget, seedGames, tempLibrary } from './testing.ts';

const GAMES = 40_000;
let library: Awaited<ReturnType<typeof tempLibrary>>;

beforeAll(async () => {
  library = await tempLibrary();
  // A full MAME set: every game present, a tenth of them dropped since the last list.
  seedGames(
    library.db,
    'mame',
    Array.from({ length: GAMES }, (_, i) => ({
      title: `set${String(i)}`,
      relPath: `set${String(i)}.zip`,
      missing: i % 10 === 0,
    })),
  );
}, 120_000);
afterAll(() => library.cleanup());

/**
 * The new list: every game but the dropped ones (4,000 missing, removed; 4,000 present, hidden),
 * with details, plus 2,000 new sets.
 */
function gamelist(): string {
  const games: string[] = [];
  for (let i = 0; i < GAMES + 2000; i++) {
    if (i < GAMES && (i % 10 === 0 || i % 10 === 5)) continue;
    games.push(
      `<game><path>./set${String(i)}.zip</path><name>Set ${String(i)}</name>` +
        `<desc>Arcade game number ${String(i)}.</desc><releasedate>19${String(80 + (i % 20))}0101T000000</releasedate>` +
        `<developer>Maker</developer><genre>Action</genre><players>1-2</players></game>`,
    );
  }
  return `<?xml version="1.0"?>\n<gameList>\n${games.join('\n')}\n</gameList>\n`;
}

describe('gamelist import performance', () => {
  it('NFR-PERF, FR-LIB-11: a 40k-game MAME list parses, plans and applies with Replace within budget', () => {
    const repo = new GamelistImportRepository(library.db);
    const text = gamelist();
    const started = performance.now();
    const entries = parseGamelist(text) ?? [];
    const plan = repo.write(
      'mame',
      (games) => planGamelistImport(entries, games, { details: 'replace', onlyListed: true }),
      new Date(Date.UTC(2026, 11, 15)),
    );
    const elapsed = performance.now() - started;
    expect(plan.counts).toEqual({
      matched: 32_000,
      changed: 32_000,
      added: 2000,
      removed: 4000,
      hidden: 4000,
      shown: 0,
      total: 34_000,
    });
    expect(elapsed).toBeLessThan(perfBudget(15_000));
  }, 120_000);
});
