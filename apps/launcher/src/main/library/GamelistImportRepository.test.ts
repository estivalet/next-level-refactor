import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseGamelist } from '../gamelist/parseGamelist.ts';
import { planGamelistImport } from '../gamelist/planGamelistImport.ts';
import { GamelistImportRepository } from './GamelistImportRepository.ts';
import { seedGames, tempLibrary } from './testing.ts';

const NOW = new Date(Date.UTC(2026, 11, 15, 9, 0, 0));

let library: Awaited<ReturnType<typeof tempLibrary>>;
beforeEach(async () => {
  library = await tempLibrary();
});
afterEach(() => library.cleanup());

const client = () => library.db.$client;
const row = (id: number | undefined) =>
  client()
    .prepare(
      `select g.system_id as systemId, g.rel_path as relPath, g.missing, g.collection_only as collectionOnly,
         m.title, m.sort_title as sortTitle, m.year, m.developer, m.description, m.genre,
         s.favorite, s.hidden, s.play_count as playCount
       from games g join game_metadata m on m.game_id = g.id
       left join game_user_state s on s.game_id = g.id where g.id = ?`,
    )
    .get(id) as Record<string, unknown> | undefined;
const countIn = (systemId: string) =>
  client().prepare('select count(*) from games where system_id = ?').pluck().get(systemId);

const xml = (games: string) => parseGamelist(`<gameList>${games}</gameList>`) ?? [];

function seed() {
  const [pacman = 0, oldset = 0, homebrew = 0] = seedGames(library.db, 'mame', [
    { title: 'pacman', relPath: 'pacman.zip', genre: 'Maze', favorite: true, playCount: 12 },
    { title: 'oldset', relPath: 'oldset.zip', missing: true },
    { title: 'homebrew', relPath: 'homebrew.zip' },
  ]);
  // Another system with the same file names, one of them missing: never touched.
  const [otherPacman = 0, otherOldset = 0] = seedGames(library.db, 'fbneo', [
    { title: 'pacman', relPath: 'pacman.zip', genre: 'Maze' },
    { title: 'oldset', relPath: 'oldset.zip', missing: true },
  ]);
  return { pacman, oldset, homebrew, otherPacman, otherOldset };
}

describe('GamelistImportRepository', () => {
  it('FR-LIB-11, US-C15: reads only the system’s games, with their details and locked fields', () => {
    const { pacman } = seed();
    client()
      .prepare(`update game_metadata set locked_fields = '["title"]' where game_id = ?`)
      .run(pacman);
    const games = new GamelistImportRepository(library.db).systemGames('mame');
    expect(games.map((g) => g.relPath)).toEqual(['pacman.zip', 'oldset.zip', 'homebrew.zip']);
    expect(games[0]).toMatchObject({
      id: pacman,
      missing: false,
      collectionOnly: false,
      locked: ['title'],
      details: { title: 'pacman', genre: 'Maze', year: null },
    });
    expect(games[1]?.missing).toBe(true);
  });

  it('FR-LIB-11, US-C15: Replace writes into the system only and keeps favorites and plays', () => {
    const ids = seed();
    const repo = new GamelistImportRepository(library.db);
    const entries = xml(
      '<game><path>./pacman.zip</path><name>Pac-Man</name><releasedate>1980</releasedate></game>' +
        '<game><path>./newset.zip</path><name>New Set</name></game>',
    );
    const plan = repo.write(
      'mame',
      (games) => planGamelistImport(entries, games, { details: 'replace', onlyListed: true }),
      NOW,
    );

    expect(plan.counts).toMatchObject({ matched: 1, changed: 1, added: 1, removed: 1, hidden: 1 });
    expect(row(ids.pacman)).toMatchObject({
      title: 'Pac-Man',
      sortTitle: 'pac-man',
      year: 1980,
      genre: null,
      favorite: 1,
      playCount: 12,
    });
    expect(row(ids.oldset)).toBeUndefined();
    // Present but not listed: hidden, never removed.
    expect(row(ids.homebrew)).toMatchObject({ title: 'homebrew', missing: 0, hidden: 1 });
    const added = client()
      .prepare("select id from games where system_id = 'mame' and rel_path = 'newset.zip'")
      .pluck()
      .get() as number;
    expect(row(added)).toMatchObject({ systemId: 'mame', missing: 1, title: 'New Set' });
    // The other system is exactly as it was.
    expect(row(ids.otherPacman)).toMatchObject({ title: 'pacman', genre: 'Maze', year: null });
    expect(row(ids.otherOldset)).toMatchObject({ title: 'oldset', missing: 1 });
    expect(countIn('fbneo')).toBe(2);
    expect(countIn('mame')).toBe(3);
  });

  it('FR-LIB-11: an entry without a name is added titled from its file, as a scan would', () => {
    seed();
    const repo = new GamelistImportRepository(library.db);
    const entries = xml('<game><path>./sub/Ms. Pac-Man (USA).zip</path></game>');
    repo.write(
      'mame',
      (games) => planGamelistImport(entries, games, { details: 'merge', onlyListed: false }),
      NOW,
    );
    const title = client()
      .prepare(
        "select m.title from games g join game_metadata m on m.game_id = g.id where g.rel_path = 'sub/Ms. Pac-Man (USA).zip'",
      )
      .pluck()
      .get();
    expect(title).toBe('Ms. Pac-Man (USA)');
  });

  it('FR-LIB-11: a listed game that only a collection held joins the system', () => {
    const { pacman } = seed();
    client().prepare('update games set collection_only = 1 where id = ?').run(pacman);
    const repo = new GamelistImportRepository(library.db);
    const entries = xml('<game><path>./pacman.zip</path></game>');
    repo.write(
      'mame',
      (games) => planGamelistImport(entries, games, { details: 'merge', onlyListed: false }),
      NOW,
    );
    expect(row(pacman)).toMatchObject({ collectionOnly: 0 });
  });

  it('FR-LIB-11: a plan naming another system’s game changes and removes nothing there', () => {
    const ids = seed();
    const repo = new GamelistImportRepository(library.db);
    repo.write(
      'mame',
      () => ({
        updates: [{ id: ids.otherPacman, set: { title: 'Hijacked' }, listed: false }],
        inserts: [],
        removals: [ids.otherOldset],
        hides: [ids.otherPacman],
        shows: [],
        skipped: [],
        counts: { matched: 1, changed: 1, added: 0, removed: 1, hidden: 0, shown: 0, total: 0 },
      }),
      NOW,
    );
    expect(row(ids.otherPacman)).toMatchObject({ title: 'pacman', hidden: null });
    expect(row(ids.otherOldset)).toMatchObject({ missing: 1 });
  });

  it('FR-LIB-11: Replace never removes a present game, even when a plan names it', () => {
    const ids = seed();
    const repo = new GamelistImportRepository(library.db);
    repo.write(
      'mame',
      () => ({
        updates: [],
        inserts: [],
        removals: [ids.homebrew],
        hides: [],
        shows: [],
        skipped: [],
        counts: { matched: 0, changed: 0, added: 0, removed: 1, hidden: 0, shown: 0, total: 0 },
      }),
      NOW,
    );
    expect(row(ids.homebrew)).toMatchObject({ title: 'homebrew' });
  });

  it('FR-LIB-11: a failure part-way writes nothing', () => {
    const ids = seed();
    const repo = new GamelistImportRepository(library.db);
    expect(() =>
      repo.write(
        'mame',
        () => ({
          updates: [{ id: ids.pacman, set: { title: 'Pac-Man' }, listed: false }],
          // The same file twice breaks the (system, path) key on the second insert.
          inserts: [
            { relPath: 'dup.zip', details: {} },
            { relPath: 'DUP.zip', details: {} },
          ],
          removals: [ids.oldset],
          hides: [],
          shows: [],
          skipped: [],
          counts: { matched: 1, changed: 1, added: 2, removed: 1, hidden: 0, shown: 0, total: 0 },
        }),
        NOW,
      ),
    ).toThrow();
    expect(row(ids.pacman)).toMatchObject({ title: 'pacman' });
    expect(row(ids.oldset)).toMatchObject({ missing: 1 });
    expect(countIn('mame')).toBe(3);
  });

  it('FR-LIB-11, US-C15: a game Replace hid shows again when a later list has it; one the user hid stays hidden', () => {
    const ids = seed();
    const repo = new GamelistImportRepository(library.db);
    const [mine = 0] = seedGames(library.db, 'mame', [
      { title: 'mine', relPath: 'mine.zip', hidden: true },
    ]);
    const replace = (games: string) =>
      repo.write(
        'mame',
        (rows) => planGamelistImport(xml(games), rows, { details: 'replace', onlyListed: true }),
        NOW,
      );

    replace('<game><path>./pacman.zip</path></game>');
    expect(row(ids.homebrew)).toMatchObject({ hidden: 1 });
    expect(repo.systemGames('mame').find((g) => g.id === ids.homebrew)).toMatchObject({
      hidden: true,
      importHidden: true,
    });

    const plan = replace(
      '<game><path>./pacman.zip</path></game><game><path>./homebrew.zip</path></game>' +
        '<game><path>./mine.zip</path></game>',
    );
    expect(plan.counts).toMatchObject({ shown: 1, hidden: 0 });
    expect(row(ids.homebrew)).toMatchObject({ hidden: 0 });
    expect(row(mine)).toMatchObject({ hidden: 1 });
    expect(repo.systemGames('mame').find((g) => g.id === ids.homebrew)?.importHidden).toBe(false);
  });
});
