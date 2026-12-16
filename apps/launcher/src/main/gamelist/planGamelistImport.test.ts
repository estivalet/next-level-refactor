import { describe, expect, it } from 'vitest';
import type { GamelistEntry } from './parseGamelist.ts';
import { planGamelistImport, type SystemGame } from './planGamelistImport.ts';

const details = {
  title: 'pacman',
  description: 'Old text',
  year: null,
  developer: null,
  publisher: null,
  genre: 'Maze',
  players: null,
  region: null,
  rating: null,
};

function game(id: number, relPath: string, more: Partial<SystemGame> = {}): SystemGame {
  return {
    id,
    relPath,
    missing: false,
    collectionOnly: false,
    hidden: false,
    importHidden: false,
    locked: [],
    details: { ...details, title: relPath.replace(/\..*$/, '') },
    ...more,
  };
}

const pacman: GamelistEntry = {
  path: './pacman.zip',
  title: 'Pac-Man',
  year: 1980,
  developer: 'Namco',
};

// The two choices of the dialog: how details are written, and whether only listed games show.
const MERGE_ALL = { details: 'merge', onlyListed: false } as const;
const REPLACE_ONLY = { details: 'replace', onlyListed: true } as const;

describe('planGamelistImport', () => {
  it('FR-LIB-11, US-C15: Merge sets the details the file has and keeps the others', () => {
    const plan = planGamelistImport([pacman], [game(1, 'pacman.zip')], MERGE_ALL);
    expect(plan.updates).toEqual([
      { id: 1, set: { title: 'Pac-Man', year: 1980, developer: 'Namco' }, listed: false },
    ]);
    expect(plan.counts).toEqual({
      matched: 1,
      changed: 1,
      added: 0,
      removed: 0,
      hidden: 0,
      shown: 0,
      total: 1,
    });
  });

  it('FR-LIB-11, US-C15: Replace also clears the details the file leaves empty, but never the title', () => {
    const plan = planGamelistImport(
      [{ path: './pacman.zip', year: 1980 }],
      [game(1, 'pacman.zip')],
      REPLACE_ONLY,
    );
    expect(plan.updates).toEqual([
      { id: 1, set: { description: null, year: 1980, genre: null }, listed: false },
    ]);
  });

  it('FR-LIB-11, US-C15: locked fields are never changed, in either mode', () => {
    const locked = game(1, 'pacman.zip', { locked: ['title', 'description', 'genre'] });
    for (const mode of ['merge', 'replace'] as const) {
      const plan = planGamelistImport([pacman], [locked], { details: mode, onlyListed: false });
      expect(plan.updates[0]?.set).toEqual({ year: 1980, developer: 'Namco' });
    }
  });

  it('FR-LIB-11: a game whose details already match is matched, not changed', () => {
    const same = game(1, 'pacman.zip', {
      details: { ...details, title: 'Pac-Man', year: 1980, developer: 'Namco' },
    });
    const plan = planGamelistImport([pacman], [same], MERGE_ALL);
    expect(plan.updates).toEqual([]);
    expect(plan.counts).toEqual({
      matched: 1,
      changed: 0,
      added: 0,
      removed: 0,
      hidden: 0,
      shown: 0,
      total: 1,
    });
  });

  it('FR-LIB-11: paths match whatever their case and ./ or backslashes', () => {
    const plan = planGamelistImport(
      [{ path: '.\\Sub\\PACMAN.ZIP', title: 'Pac-Man' }],
      [game(1, 'sub/pacman.zip')],
      MERGE_ALL,
    );
    expect(plan.updates.map((u) => u.id)).toEqual([1]);
  });

  it('FR-LIB-11, US-C15: an entry with no game is added as missing, titled from the file when unnamed', () => {
    const plan = planGamelistImport(
      [
        { path: './newset.zip', title: 'New Set', year: 2001 },
        { path: './sub/Other Game (USA).zip' },
      ],
      [],
      REPLACE_ONLY,
    );
    expect(plan.inserts).toEqual([
      { relPath: 'newset.zip', details: { title: 'New Set', year: 2001 } },
      { relPath: 'sub/Other Game (USA).zip', details: {} },
    ]);
    expect(plan.counts.added).toBe(2);
  });

  it('FR-LIB-11, US-C15: showing only listed games removes only the missing games the file does not list', () => {
    const games = [
      game(1, 'pacman.zip'),
      game(2, 'oldset.zip', { missing: true }),
      game(3, 'homebrew.zip'),
      game(4, 'collected.zip', { missing: true, collectionOnly: true }),
    ];
    expect(planGamelistImport([pacman], games, REPLACE_ONLY).removals).toEqual([2]);
    expect(planGamelistImport([pacman], games, MERGE_ALL).removals).toEqual([]);
    expect(planGamelistImport([pacman], games, REPLACE_ONLY).counts.removed).toBe(1);
  });

  it('FR-LIB-11: a listed game that only a collection held joins the system', () => {
    const only = game(1, 'pacman.zip', {
      collectionOnly: true,
      details: { ...details, title: 'Pac-Man', year: 1980, developer: 'Namco' },
    });
    const plan = planGamelistImport([pacman], [only], MERGE_ALL);
    expect(plan.updates).toEqual([{ id: 1, set: {}, listed: true }]);
    expect(plan.counts.changed).toBe(1);
  });

  it('FR-LIB-11: entries with no path, a path outside the folder or a repeated path are skipped', () => {
    const plan = planGamelistImport(
      [
        { path: null, title: 'Nameless' },
        { path: '../other/x.zip' },
        pacman,
        { path: './PACMAN.zip', title: 'Again' },
      ],
      [game(1, 'pacman.zip')],
      REPLACE_ONLY,
    );
    expect(plan.skipped).toEqual([
      { path: '', reason: 'noPath' },
      { path: '../other/x.zip', reason: 'outsideFolder' },
      { path: './PACMAN.zip', reason: 'repeated' },
    ]);
    expect(plan.updates.map((u) => u.set.title)).toEqual(['Pac-Man']);
    expect(plan.inserts).toEqual([]);
  });

  it('FR-LIB-11, US-C15: showing only listed games hides the present games the file does not list; showing all hides none', () => {
    const games = [
      game(1, 'pacman.zip'),
      game(2, 'aleck64.zip'),
      game(3, 'gone.zip', { missing: true }),
      game(4, 'collected.zip', { collectionOnly: true }),
      game(5, 'mine.zip', { hidden: true }),
    ];
    const replace = planGamelistImport([pacman], games, REPLACE_ONLY);
    expect(replace.hides).toEqual([2]);
    expect(replace.removals).toEqual([3]);
    expect(replace.counts).toMatchObject({ hidden: 1, removed: 1, total: 1 });
    const merge = planGamelistImport([pacman], games, MERGE_ALL);
    expect(merge.hides).toEqual([]);
    // Merge keeps every visible game: pacman, aleck64 and the missing one.
    expect(merge.counts).toMatchObject({ hidden: 0, total: 3 });
  });

  it('FR-LIB-11, US-C15: showing only listed games shows one an earlier import hid, never one the user hid', () => {
    const games = [
      game(1, 'pacman.zip', { hidden: true, importHidden: true }),
      game(2, 'galaga.zip', { hidden: true }),
    ];
    const plan = planGamelistImport([pacman, { path: './galaga.zip' }], games, REPLACE_ONLY);
    expect(plan.shows).toEqual([1]);
    expect(plan.hides).toEqual([]);
    expect(plan.counts).toMatchObject({ shown: 1, hidden: 0, total: 1 });
    expect(planGamelistImport([pacman], games, MERGE_ALL).shows).toEqual([]);
  });

  it('FR-LIB-11: the total counts the games added from the file', () => {
    const plan = planGamelistImport(
      [pacman, { path: './newset.zip' }],
      [game(1, 'pacman.zip'), game(2, 'bios.zip')],
      REPLACE_ONLY,
    );
    expect(plan.counts).toMatchObject({ matched: 1, added: 1, hidden: 1, total: 2 });
  });

  it('FR-LIB-11, US-C15: Merge with only listed games keeps scraped details and hides the others', () => {
    const scraped = game(1, 'pacman.zip', {
      details: { ...details, title: 'pacman', description: 'Scraped text' },
    });
    const games = [scraped, game(2, 'bigtwin.zip'), game(3, 'gone.zip', { missing: true })];
    const plan = planGamelistImport([pacman], games, { details: 'merge', onlyListed: true });
    expect(plan.updates).toEqual([
      { id: 1, set: { title: 'Pac-Man', year: 1980, developer: 'Namco' }, listed: false },
    ]);
    expect(plan.hides).toEqual([2]);
    expect(plan.removals).toEqual([3]);
    expect(plan.counts).toMatchObject({ changed: 1, hidden: 1, removed: 1, total: 1 });
  });

  it('FR-LIB-11, US-C15: Replace for every game clears details but hides and removes nothing', () => {
    const games = [
      game(1, 'pacman.zip'),
      game(2, 'bigtwin.zip'),
      game(3, 'gone.zip', { missing: true }),
    ];
    const plan = planGamelistImport([pacman], games, { details: 'replace', onlyListed: false });
    expect(plan.updates[0]?.set).toMatchObject({ description: null, genre: null });
    expect(plan).toMatchObject({ hides: [], removals: [], shows: [] });
    expect(plan.counts).toMatchObject({ hidden: 0, removed: 0, total: 3 });
  });
});
