import type {
  GamelistImportChoice,
  GamelistImportCounts,
  GamelistImportMode,
  GamelistSkipReason,
} from '@nextlevel/shared';
import {
  gamelistRelPath,
  type GamelistDetails,
  type GamelistEntry,
  type GamelistField,
} from './parseGamelist.ts';

type DetailValue = string | number | null;

/** A game of the system being imported into, as the plan needs it. */
export interface SystemGame {
  id: number;
  relPath: string;
  missing: boolean;
  collectionOnly: boolean;
  hidden: boolean;
  /** Hidden by an earlier Replace because its file didn't list it (`gamelist_hidden`). */
  importHidden: boolean;
  /** Fields edited in the launcher (`locked_fields`): never changed by an import. */
  locked: readonly string[];
  details: Record<GamelistField, DetailValue> & { title: string };
}

export interface GamelistUpdate {
  id: number;
  /** Only the fields that change; null clears one. */
  set: Partial<Record<GamelistField, DetailValue>>;
  /** It was collection-only and now joins the system's lists. */
  listed: boolean;
}

export interface GamelistPlan {
  updates: GamelistUpdate[];
  /** Listed entries with no game: added as missing games. */
  inserts: Array<{ relPath: string; details: GamelistDetails }>;
  /** Replace only: missing games of the system the file doesn't list. */
  removals: number[];
  /** Replace only: present games the file doesn't list, to hide (and remember as hidden by it). */
  hides: number[];
  /** Only listed games: listed games an earlier import hid, to show again. */
  shows: number[];
  skipped: Array<{ path: string; reason: GamelistSkipReason }>;
  counts: GamelistImportCounts;
}

const FIELDS: readonly GamelistField[] = [
  'title',
  'description',
  'year',
  'developer',
  'publisher',
  'genre',
  'players',
  'region',
  'rating',
];

/** Windows paths ignore case, as the library's (system_id, rel_path) key does. */
const keyOf = (relPath: string) => relPath.toLowerCase();

function changes(game: SystemGame, entry: GamelistDetails, mode: GamelistImportMode) {
  const set: GamelistUpdate['set'] = {};
  for (const field of FIELDS) {
    if (game.locked.includes(field)) continue;
    const given = entry[field];
    // Merge keeps what the file lacks; Replace clears it, except the title a game always has.
    if (given === undefined && (mode === 'merge' || field === 'title')) continue;
    const next = given ?? null;
    if (next !== game.details[field]) set[field] = next;
  }
  return set;
}

/**
 * What importing a gamelist does to one system (FR-LIB-11, US-C15); pure, so the preview and the
 * apply plan alike. Only `games` (the system's own rows) are ever touched: listed ones are updated
 * as `details` says, unlisted entries become missing games, and `onlyListed` makes the system show
 * only the listed games: it removes unlisted games whose files are missing, hides unlisted present
 * ones (BIOS, device and parent sets: never removed, a scan would add them back) and shows listed
 * ones an earlier import hid.
 * A game only a collection holds, or one the user hid, is left as it is.
 */
export function planGamelistImport(
  entries: readonly GamelistEntry[],
  games: readonly SystemGame[],
  { details: mode, onlyListed }: GamelistImportChoice,
): GamelistPlan {
  const byPath = new Map(games.map((game) => [keyOf(game.relPath), game]));
  const seen = new Set<string>();
  const plan: GamelistPlan = {
    updates: [],
    inserts: [],
    removals: [],
    hides: [],
    shows: [],
    skipped: [],
    counts: { matched: 0, changed: 0, added: 0, removed: 0, hidden: 0, shown: 0, total: 0 },
  };
  const listed: SystemGame[] = [];
  for (const { path, ...entry } of entries) {
    if (path === null) {
      plan.skipped.push({ path: '', reason: 'noPath' });
      continue;
    }
    const relPath = gamelistRelPath(path);
    if (relPath === null) {
      plan.skipped.push({ path, reason: 'outsideFolder' });
      continue;
    }
    const key = keyOf(relPath);
    if (seen.has(key)) {
      plan.skipped.push({ path, reason: 'repeated' });
      continue;
    }
    seen.add(key);
    const game = byPath.get(key);
    if (!game) {
      plan.inserts.push({ relPath, details: entry });
      continue;
    }
    plan.counts.matched += 1;
    listed.push(game);
    const set = changes(game, entry, mode);
    if (Object.keys(set).length > 0 || game.collectionOnly) {
      plan.updates.push({ id: game.id, set, listed: game.collectionOnly });
    }
  }
  // The games the system shows afterwards (missing ones included), before the added ones.
  let shown: number;
  if (onlyListed) {
    const unlisted = games.filter((game) => !game.collectionOnly && !seen.has(keyOf(game.relPath)));
    plan.removals = unlisted.filter((game) => game.missing).map((game) => game.id);
    plan.hides = unlisted.filter((game) => !game.missing && !game.hidden).map((game) => game.id);
    plan.shows = listed.filter((game) => game.importHidden).map((game) => game.id);
    // A game the user hid stays hidden.
    shown = listed.filter((game) => !game.hidden || game.importHidden).length;
  } else {
    // Every game shown now stays shown, and so do the collection-only ones the file names.
    shown =
      games.filter((game) => !game.collectionOnly && !game.hidden).length +
      listed.filter((game) => game.collectionOnly && !game.hidden).length;
  }
  plan.counts.changed = plan.updates.length;
  plan.counts.added = plan.inserts.length;
  plan.counts.removed = plan.removals.length;
  plan.counts.hidden = plan.hides.length;
  plan.counts.shown = plan.shows.length;
  plan.counts.total = shown + plan.inserts.length;
  return plan;
}
