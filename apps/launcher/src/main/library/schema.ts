import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  customType,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

/** Windows paths ignore case, so the natural key (system_id, rel_path) does too. */
const nocaseText = customType<{ data: string; notNull: true }>({
  dataType: () => 'text COLLATE NOCASE',
});

/** Library tables (data model §4). M2b creates games and their metadata; later milestones add the rest. */
export const meta = sqliteTable('meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const games = sqliteTable(
  'games',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    systemId: text('system_id').notNull(),
    relPath: nocaseText('rel_path').notNull(),
    source: text('source', { enum: ['local', 'catalog'] })
      .notNull()
      .default('local'),
    catalogItemId: text('catalog_item_id'),
    locationId: text('location_id'),
    size: integer('size').notNull(),
    mtime: integer('mtime').notNull(),
    missing: integer('missing', { mode: 'boolean' }).notNull().default(false),
    missingSince: text('missing_since'),
    discGroup: text('disc_group'),
    addedAt: text('added_at').notNull(),
    /** Only a collection names it: left out of its system's lists and counts (import). */
    collectionOnly: integer('collection_only', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [
    // Its (system_id, rel_path) prefix also serves lookups by system.
    uniqueIndex('games_system_rel_path').on(table.systemId, table.relPath),
  ],
);

export const gameMetadata = sqliteTable(
  'game_metadata',
  {
    gameId: integer('game_id')
      .primaryKey()
      .references(() => games.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    sortTitle: text('sort_title').notNull(),
    year: integer('year'),
    developer: text('developer'),
    publisher: text('publisher'),
    genre: text('genre'),
    players: text('players'),
    description: text('description'),
    region: text('region'),
    rating: real('rating'),
    lockedFields: text('locked_fields')
      .notNull()
      .default(sql`'[]'`),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('game_metadata_sort_title').on(table.sortTitle)],
);

/** Favorites, hidden, completed, the user's rating and play stats (FR-LIB-7, D60); no row = all defaults. */
export const gameUserState = sqliteTable(
  'game_user_state',
  {
    gameId: integer('game_id')
      .primaryKey()
      .references(() => games.id, { onDelete: 'cascade' }),
    favorite: integer('favorite', { mode: 'boolean' }).notNull().default(false),
    hidden: integer('hidden', { mode: 'boolean' }).notNull().default(false),
    /** The user finished the game (D60). */
    completed: integer('completed', { mode: 'boolean' }).notNull().default(false),
    /** The user plans to delete this file by hand (FR-LIB-19); the launcher never deletes it. */
    deleteLater: integer('delete_later', { mode: 'boolean' }).notNull().default(false),
    userRating: integer('user_rating'),
    playCount: integer('play_count').notNull().default(0),
    lastPlayedAt: text('last_played_at'),
    playSeconds: integer('play_seconds').notNull().default(0),
    /** works | issues | broken, or null (FR-LIB-13); note and date go with it. */
    playability: text('playability', { enum: ['works', 'issues', 'broken'] }),
    playabilityNote: text('playability_note').notNull().default(''),
    playabilityAt: text('playability_at'),
  },
  (table) => [
    index('game_user_state_hidden').on(table.hidden),
    // The themes' Favorite filters are looked for after every game change (menuFingerprint).
    index('game_user_state_favorite').on(table.favorite),
  ],
);

/**
 * Filter tags such as `homebrew` or `hack` (FR-LIB-6). `own` ones are imported or set in Edit
 * details; `folder` ones are worked out from the game's folders (FR-LIB-18) and replaced whenever
 * those rules or the game's path change. A game can have the same filter from both.
 */
export const gameFilters = sqliteTable(
  'game_filters',
  {
    gameId: integer('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    filter: text('filter').notNull(),
    source: text('source', { enum: ['own', 'folder'] })
      .notNull()
      .default('own'),
  },
  (table) => [primaryKey({ columns: [table.gameId, table.filter, table.source] })],
);

export const collections = sqliteTable('collections', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: nocaseText('name').notNull().unique(),
  sort: text('sort', { enum: ['manual', 'title', 'year'] })
    .notNull()
    .default('manual'),
  createdAt: text('created_at').notNull(),
  /** Import provenance (`nextlevelos:<name>`); null for collections made here (D12). */
  source: text('source').unique(),
  /** Settings sync's id for it (FR-SET-5, D55): the same on every PC; set when sync first reads it. */
  syncId: text('sync_id').unique(),
});

export const collectionGames = sqliteTable(
  'collection_games',
  {
    collectionId: integer('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    gameId: integer('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.collectionId, table.gameId] }),
    index('collection_games_position').on(table.collectionId, table.position),
    // Deleting a game cascades here by game_id; without it each delete scans the table (FR-LIB-14).
    index('collection_games_game').on(table.gameId),
  ],
);

// games_fts (FTS5 over game_metadata.title) is created by the hand-written migration
// 0002_games_fts.sql: Drizzle Kit can't describe virtual tables or triggers.

/** A game's own profile, core and extra args (FR-EMU-4); no row = use the system's profile. */
export const gameLaunchOverride = sqliteTable('game_launch_override', {
  gameId: integer('game_id')
    .primaryKey()
    .references(() => games.id, { onDelete: 'cascade' }),
  profileId: text('profile_id'),
  core: text('core'),
  extraArgs: text('extra_args')
    .notNull()
    .default(sql`'[]'`),
});

/** Every launch (FR-EMU-10), newest 1,000 kept; titles and names are copies so rows outlive them. */
export const launchLog = sqliteTable(
  'launch_log',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    gameId: integer('game_id').references(() => games.id, { onDelete: 'set null' }),
    gameTitle: text('game_title').notNull(),
    profileId: text('profile_id').notNull(),
    profileName: text('profile_name').notNull(),
    argv: text('argv').notNull(),
    cwd: text('cwd').notNull(),
    test: integer('test', { mode: 'boolean' }).notNull().default(false),
    startedAt: text('started_at').notNull(),
    endedAt: text('ended_at'),
    exitCode: integer('exit_code'),
    errorCode: text('error_code'),
    stderrTail: text('stderr_tail'),
  },
  (table) => [
    index('launch_log_started').on(table.startedAt),
    // Deleting a game sets game_id null here (FR-LIB-14).
    index('launch_log_game').on(table.gameId),
  ],
);

/** One indexed media file per game and kind (`media/<kind>/<rom stem>.<ext>`), filled by the scan. */
export const gameMedia = sqliteTable(
  'game_media',
  {
    gameId: integer('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    path: text('path').notNull(),
    size: integer('size').notNull(),
    /** File mtime in ms; part of the media URL so a replaced file is never served from cache. */
    version: integer('version').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.gameId, table.kind] })],
);

/**
 * Games a gamelist Replace hid because its file didn't list them (FR-LIB-11, US-C15): a later
 * Replace that lists one shows it again. Games the user hid have no row and stay hidden.
 */
export const gamelistHidden = sqliteTable('gamelist_hidden', {
  gameId: integer('game_id')
    .primaryKey()
    .references(() => games.id, { onDelete: 'cascade' }),
});

/** The last scrape of a game (FR-SCR-2, FR-SCR-5); no row = never scraped. */
export const scrapeStatus = sqliteTable('scrape_status', {
  gameId: integer('game_id')
    .primaryKey()
    .references(() => games.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),
  providerGameId: integer('provider_game_id'),
  status: text('status', { enum: ['scraped', 'review', 'notFound', 'failed'] }).notNull(),
  candidates: integer('candidates').notNull().default(0),
  error: text('error'),
  scrapedAt: text('scraped_at').notNull(),
});

/** Gemini answers kept until applied or dismissed (FR-SCR-7): Needs review reopens them free. */
export const geminiAnswers = sqliteTable('gemini_answers', {
  gameId: integer('game_id')
    .primaryKey()
    .references(() => games.id, { onDelete: 'cascade' }),
  /** GeminiAnswer as JSON. */
  answer: text('answer').notNull(),
  askedAt: text('asked_at').notNull(),
});

/** Batch jobs (FR-SCR-2, D18, FR-SCR-7); at most one per source is running or paused. */
export const scrapeJobs = sqliteTable('scrape_jobs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  /** BatchScope as JSON. */
  scope: text('scope').notNull(),
  /** BatchRules as JSON. */
  rules: text('rules').notNull(),
  status: text('status', { enum: ['running', 'paused', 'finished', 'cancelled'] }).notNull(),
  /** The last game handled; the next one has a larger id. */
  cursorGameId: integer('cursor_game_id'),
  total: integer('total').notNull().default(0),
  done: integer('done').notNull().default(0),
  applied: integer('applied').notNull().default(0),
  review: integer('review').notNull().default(0),
  notFound: integer('not_found').notNull().default(0),
  failed: integer('failed').notNull().default(0),
  /** FR-SCR-6: games LaunchBox wrote to. */
  launchbox: integer('launchbox').notNull().default(0),
  /** FR-SCR-7: which batch owns the job; a scrape job and a Gemini job can run together. */
  source: text('source', { enum: ['scrape', 'gemini'] })
    .notNull()
    .default('scrape'),
  pausedReason: text('paused_reason'),
  resumeAt: text('resume_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/**
 * What a batch job did with each game it handled (FR-SCR-8), kept per job: `scrape_status` holds
 * only a game's latest scrape and is overwritten by a manual scrape or a later job.
 */
export const scrapeJobItems = sqliteTable(
  'scrape_job_items',
  {
    jobId: integer('job_id')
      .notNull()
      .references(() => scrapeJobs.id, { onDelete: 'cascade' }),
    gameId: integer('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    outcome: text('outcome', {
      enum: ['applied', 'review', 'notFound', 'failed', 'skipped'],
    }).notNull(),
    provider: text('provider', { enum: ['screenscraper', 'launchbox'] }),
    /** Error code of a failed game. */
    error: text('error'),
    handledAt: text('handled_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.jobId, table.gameId] }),
    index('scrape_job_items_list').on(table.jobId, table.handledAt, table.gameId),
    index('scrape_job_items_outcome').on(table.jobId, table.outcome, table.handledAt, table.gameId),
    // Deleting a game cascades here by game_id (FR-LIB-14).
    index('scrape_job_items_game').on(table.gameId),
  ],
);

/** Arcade ROM facts NextLevelOS kept per game (data model §4); filled by the importer (D12). */
export const arcadeInfo = sqliteTable('arcade_info', {
  gameId: integer('game_id')
    .primaryKey()
    .references(() => games.id, { onDelete: 'cascade' }),
  rom: text('rom'),
  parent: text('parent'),
  driver: text('driver'),
  manufacturer: text('manufacturer'),
});

/** Saved game queries (FR-LIB-9); `query` is a SmartFilterQuery as JSON. */
export const smartFilters = sqliteTable('smart_filters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: nocaseText('name').notNull().unique(),
  query: text('query').notNull(),
  createdAt: text('created_at').notNull(),
  /** Settings sync's id for it (FR-SET-5, D55), as for collections. */
  syncId: text('sync_id').unique(),
});

/** Museum entries the user edited (FR-MUS-2); `entry` is a SystemInfo as JSON. Replaces the seed. */
export const systemInfo = sqliteTable('system_info', {
  systemId: text('system_id').primaryKey(),
  entry: text('entry').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/** The owner's museum notes and gallery per system (FR-MUS-6); `data` is a SystemPersonal as JSON. Reset never touches it. */
export const systemPersonal = sqliteTable('system_personal', {
  systemId: text('system_id').primaryKey(),
  data: text('data').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/** Menus (FR-MENU-3): at most one active; `source` marks imported ones (D12). */
export const menus = sqliteTable(
  'menus',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    active: integer('active', { mode: 'boolean' }).notNull().default(false),
    revision: integer('revision').notNull().default(0),
    source: text('source').unique(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('menus_one_active')
      .on(table.active)
      .where(sql`active = 1`),
  ],
);

/** Menu tree nodes (FR-MENU-1/2); `ref_id` names a system, collection or smart filter. */
export const menuNodes = sqliteTable(
  'menu_nodes',
  {
    id: text('id').primaryKey(),
    menuId: text('menu_id')
      .notNull()
      .references(() => menus.id, { onDelete: 'cascade' }),
    parentId: text('parent_id').references((): AnySQLiteColumn => menuNodes.id, {
      onDelete: 'cascade',
    }),
    position: integer('position').notNull(),
    type: text('type', { enum: ['category', 'system', 'collection', 'smartFilter'] }).notNull(),
    refId: text('ref_id'),
    name: text('name').notNull(),
    displayName: text('display_name'),
    shortName: text('short_name'),
    /** FR-MENU-4 theme override: stored, not applied yet (D9). */
    themeId: text('theme_id'),
    filterTabs: integer('filter_tabs', { mode: 'boolean' }).notNull().default(true),
    visible: integer('visible', { mode: 'boolean' }).notNull().default(true),
  },
  (table) => [index('menu_nodes_menu').on(table.menuId, table.parentId, table.position)],
);

/**
 * Catalog downloads (FR-CAT-4, D47): the queue survives restarts, and so do partial files
 * (`<data>\downloads\<id>\<fileId>.part`). `item` is the CatalogItem at queue time.
 */
export const downloads = sqliteTable(
  'downloads',
  {
    id: text('id').primaryKey(),
    catalogItemId: text('catalog_item_id').notNull(),
    version: integer('version').notNull(),
    item: text('item').notNull(),
    state: text('state', { enum: ['queued', 'downloading', 'paused', 'failed', 'done'] }).notNull(),
    pausedReason: text('paused_reason', { enum: ['user', 'network', 'offline', 'hostLimit'] }),
    bytesDone: integer('bytes_done').notNull().default(0),
    bytesTotal: integer('bytes_total').notNull(),
    error: text('error'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('downloads_item').on(table.catalogItemId)],
);

/**
 * An installed catalog item (FR-CAT-3, FR-CAT-5, FR-CAT-7): the files the installer wrote
 * (relative to the location, `/`-separated), so uninstall deletes exactly those.
 */
export const catalogInstalls = sqliteTable('catalog_installs', {
  gameId: integer('game_id')
    .primaryKey()
    .references(() => games.id, { onDelete: 'cascade' }),
  catalogItemId: text('catalog_item_id').notNull().unique(),
  version: integer('version').notNull(),
  files: text('files').notNull(),
  locationId: text('location_id').notNull(),
  state: text('state', { enum: ['current', 'update', 'gone'] })
    .notNull()
    .default('current'),
  onLapse: text('on_lapse', { enum: ['keep', 'remove'] }).notNull(),
  installedAt: text('installed_at').notNull(),
});
