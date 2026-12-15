import { z } from 'zod';
import type { Result } from '../result.ts';
import { EmulatorPresetSchema, SystemDefinitionSchema } from '../catalog/schema.ts';
import {
  LaunchLogPageSchema,
  LaunchOverrideSchema,
  LaunchPreviewSchema,
  LaunchStartedSchema,
  TestLaunchResultSchema,
} from '../launch/schema.ts';
import {
  COLLECTION_SORTS,
  CollectionNameSchema,
  CollectionSummarySchema,
} from '../library/collections.ts';
import { CleanupScriptRequestSchema, CleanupScriptResultSchema } from '../library/cleanupScript.ts';
import { GameExportRequestSchema, GameExportResultSchema } from '../library/export.ts';
import {
  GamelistImportApplySchema,
  GamelistImportPickSchema,
  GamelistImportPreviewSchema,
  GamelistImportResultSchema,
} from '../library/gamelistImport.ts';
import {
  GameDetailsSchema,
  GameFacetsQuerySchema,
  GameFacetsSchema,
  GameFlagsSchema,
  GameIdsSchema,
  GameListPageSchema,
  GameListQuerySchema,
  GameScopeSchema,
  MetadataChangesSchema,
  SearchResultSchema,
} from '../library/games.ts';
import { ArtIndexSchema, MenuTreeSchema, THEME_ID, ThemeGamesSchema } from '../frontend/schema.ts';
import { SystemHealthSchema } from '../library/health.ts';
import { HomeTotalsRequestSchema, HomeTotalsSchema } from '../library/homeTotals.ts';
import { PlayabilityChangeSchema } from '../library/playability.ts';
import { ScanStatusSchema, SystemSummarySchema } from '../library/schema.ts';
import {
  ScrapeApplyInputSchema,
  ScrapeApplyResultSchema,
  ScrapePreviewInputSchema,
  ScrapeSearchInputSchema,
  ScraperSystemSchema,
} from '../scraper/apply.ts';
import {
  BatchItemsInputSchema,
  BatchItemsPageSchema,
  BatchJobDetailsSchema,
  BatchRulesSchema,
  BatchScopeSchema,
  BatchStatusSchema,
} from '../scraper/batch.ts';
import {
  CredentialStatusSchema,
  ScrapePreviewSchema,
  ScraperAccountSchema,
  ScrapeSearchResultSchema,
} from '../scraper/schema.ts';
import {
  SmartFilterNameSchema,
  SmartFilterQuerySchema,
  SmartFilterSummarySchema,
} from '../library/smartFilters.ts';
import { MenuDraftSchema } from '../menus/schema.ts';
import { EmulatorProfileSchema, EmulatorSchema } from '../settings/emulators.ts';
import { SettingsSchema } from '../settings/schema.ts';
import { authContract } from './authContract.ts';
import { catalogContract } from './catalogContract.ts';
import { geminiContract } from './geminiContract.ts';
import { launchboxContract } from './launchboxContract.ts';
import { updateContract } from './updateContract.ts';
import { importContract } from './importContract.ts';
import { kioskContract } from './kioskContract.ts';
import { menuContract } from './menuContract.ts';
import { syncContract } from './syncContract.ts';
import { systemInfoContract } from './systemInfoContract.ts';
import type { IpcEvent, IpcEventPayload } from './events.ts';
import { SettingsSnapshotSchema, type SettingsSnapshot } from './snapshot.ts';

export { SettingsSnapshotSchema, type SettingsSnapshot };

export const SettingsLoadSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ok'), snapshot: SettingsSnapshotSchema }),
  z.object({
    kind: z.literal('invalid'),
    reason: z.enum(['unreadable', 'invalid', 'newerVersion']),
    latestBackupId: z.string().nullable(),
  }),
]);

export const BackupInfoSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  size: z.number(),
  changes: z.array(z.string()),
});

const gameId = z.number().int().positive();
const collectionId = z.number().int().positive();
const smartFilterId = z.number().int().positive();

/** A profile from Settings, saved or not, for Preview and Test launch (FR-EMU-5). */
function launchDraft<G extends z.ZodType>(game: G) {
  return z
    .strictObject({ emulator: EmulatorSchema, profile: EmulatorProfileSchema, gameId: game })
    .refine((draft) => draft.profile.emulatorId === draft.emulator.id, {
      message: 'unknownEmulator',
      path: ['profile', 'emulatorId'],
    });
}

export const DetectedEmulatorSchema = z.object({ presetId: z.string(), executable: z.string() });
export type DetectedEmulator = z.output<typeof DetectedEmulatorSchema>;

/** Folders (and `licenses`, the third-party licenses file) Settings can open in the OS. */
export const APP_PATH_KEYS = ['data', 'backups', 'logs', 'licenses'] as const;

export type SettingsLoad = z.output<typeof SettingsLoadSchema>;
export type BackupInfo = z.output<typeof BackupInfoSchema>;
export type AppPathKey = (typeof APP_PATH_KEYS)[number];

/** Every IPC channel between renderer and main, with its input and output schemas. */
const secretValue = z.string().min(1).max(200).nullable().optional();

export const ipcContract = {
  ...authContract,
  ...catalogContract,
  ...launchboxContract,
  ...geminiContract,
  ...updateContract,
  ...kioskContract,
  ...syncContract,
  ...importContract,
  ...menuContract,
  ...systemInfoContract,
  'app.version': { input: z.void(), output: z.string() },
  'app.quit': { input: z.void(), output: z.void() },
  /** NFR-REL-2: a renderer error boundary caught a crash; main writes it to the log. */
  'app.reportError': {
    input: z.strictObject({
      where: z.enum(['theme', 'window', 'shell']),
      id: z.string().max(100),
      message: z.string().max(2000),
      stack: z.string().max(20000).optional(),
    }),
    output: z.void(),
  },
  'app.paths': {
    input: z.void(),
    output: z.object({
      data: z.string(),
      settings: z.string(),
      backups: z.string(),
      logs: z.string(),
    }),
  },
  'app.openPath': { input: z.strictObject({ key: z.enum(APP_PATH_KEYS) }), output: z.void() },
  'app.pickFolder': {
    input: z.strictObject({
      title: z.string().max(200).optional(),
      /** The dialog opens in the first of these that exists (FR-LIB-15: the system's folders). */
      startIn: z.array(z.string().min(1).max(1000)).max(20).optional(),
    }),
    output: z.string().nullable(),
  },
  'app.pickFile': {
    input: z.strictObject({ title: z.string().max(200).optional(), kind: z.literal('executable') }),
    output: z.string().nullable(),
  },
  'systems.catalog': { input: z.void(), output: z.array(SystemDefinitionSchema) },
  'systems.list': { input: z.void(), output: z.array(SystemSummarySchema) },
  /** System health: each system with shown games and how many lack a ROM, art kind or detail. */
  'library.health': { input: z.void(), output: z.array(SystemHealthSchema) },
  /** FR-LIB-17: the distinct games each Library home card reaches (one count per group). */
  'library.homeTotals': { input: HomeTotalsRequestSchema, output: HomeTotalsSchema },
  'scan.start': {
    input: z.strictObject({ systemIds: z.array(z.string()).min(1).optional() }),
    output: ScanStatusSchema,
  },
  'scan.cancel': { input: z.void(), output: ScanStatusSchema },
  'scan.status': { input: z.void(), output: ScanStatusSchema },
  'library.games.list': { input: GameListQuerySchema, output: GameListPageSchema },
  /** D62: a scope's filter tags and genres with their game counts in a tab. */
  'library.games.facets': { input: GameFacetsQuerySchema, output: GameFacetsSchema },
  'library.games.get': { input: z.strictObject({ gameId }), output: GameDetailsSchema },
  'library.games.updateMetadata': {
    input: z.strictObject({ gameId, changes: MetadataChangesSchema }),
    output: GameDetailsSchema,
  },
  'library.games.setFlags': {
    input: z.strictObject({ gameIds: GameIdsSchema, flags: GameFlagsSchema }),
    output: z.void(),
  },
  'library.games.setPlayability': {
    input: z.strictObject({ gameIds: GameIdsSchema, change: PlayabilityChangeSchema }),
    output: z.void(),
  },
  'library.games.relink': {
    input: z.strictObject({ missingGameId: gameId, replacementGameId: gameId }),
    output: GameDetailsSchema,
  },
  /** FR-LIB-14: removes the missing games among `gameIds`; present ones are skipped. */
  'library.games.remove': {
    input: z.strictObject({ gameIds: GameIdsSchema }),
    output: z.strictObject({ removed: z.number().int().min(0) }),
  },
  /** FR-LIB-14, US-C7: removes every game the scope's Missing tab lists (Remove all missing). */
  'library.games.removeAllMissing': {
    input: z.strictObject({ scope: GameScopeSchema }),
    output: z.strictObject({ removed: z.number().int().min(0) }),
  },
  'library.games.reveal': { input: z.strictObject({ gameId }), output: z.void() },
  'library.search': {
    input: z.strictObject({
      text: z.string().max(200),
      limit: z.number().int().min(1).max(200).optional(),
    }),
    output: SearchResultSchema,
  },
  /** FR-LIB-11: writes a scope's games to a file the user picks (CSV, JSON or gamelist.xml). */
  'library.export': { input: GameExportRequestSchema, output: GameExportResultSchema },
  /** FR-LIB-20: writes the Delete later tab's cleanup script to a file the user picks. */
  'library.exportCleanupScript': {
    input: CleanupScriptRequestSchema,
    output: CleanupScriptResultSchema,
  },
  /** FR-LIB-11, US-C15: picks a gamelist.xml for one system and plans it; writes nothing. */
  'library.gamelistImport.pick': {
    input: GamelistImportPickSchema,
    output: GamelistImportPreviewSchema,
  },
  /** FR-LIB-11, US-C15: writes the picked plan into its system only, after a backup. */
  'library.gamelistImport.apply': {
    input: GamelistImportApplySchema,
    output: GamelistImportResultSchema,
  },
  'library.games.launchOverride': {
    input: z.strictObject({ gameId }),
    output: LaunchOverrideSchema,
  },
  'library.games.setLaunchOverride': {
    input: z.strictObject({ gameId, override: LaunchOverrideSchema }),
    output: LaunchOverrideSchema,
  },
  'launch.game': {
    input: z.strictObject({ gameId }),
    output: z.object({ launchId: z.number().int().positive() }),
  },
  'launch.test': { input: launchDraft(gameId), output: TestLaunchResultSchema },
  'launch.preview': { input: launchDraft(gameId.optional()), output: LaunchPreviewSchema },
  'launch.log': {
    input: z.strictObject({
      offset: z.number().int().min(0),
      limit: z.number().int().min(1).max(200),
    }),
    output: LaunchLogPageSchema,
  },
  'launch.running': { input: z.void(), output: LaunchStartedSchema.nullable() },
  'emulators.presets': { input: z.void(), output: z.array(EmulatorPresetSchema) },
  'emulators.detect': {
    input: z.strictObject({ folder: z.string().trim().min(3).max(500) }),
    output: z.array(DetectedEmulatorSchema),
  },
  'collections.list': { input: z.void(), output: z.array(CollectionSummarySchema) },
  'collections.create': {
    input: z.strictObject({ name: CollectionNameSchema }),
    output: CollectionSummarySchema,
  },
  'collections.update': {
    input: z.strictObject({
      id: collectionId,
      name: CollectionNameSchema.optional(),
      sort: z.enum(COLLECTION_SORTS).optional(),
    }),
    output: CollectionSummarySchema,
  },
  'collections.delete': { input: z.strictObject({ id: collectionId }), output: z.void() },
  'collections.addGames': {
    input: z.strictObject({ id: collectionId, gameIds: GameIdsSchema }),
    output: CollectionSummarySchema,
  },
  'collections.removeGames': {
    input: z.strictObject({ id: collectionId, gameIds: GameIdsSchema }),
    output: CollectionSummarySchema,
  },
  'collections.reorder': {
    // Swaps two members, so a move works on the rows the user sees whatever is filtered out.
    input: z.strictObject({ id: collectionId, gameId, swapWithGameId: gameId }),
    output: z.void(),
  },
  /** Drag reorder (D11): the games, in order, go right before `beforeGameId` (null = the end). */
  'collections.move': {
    input: z.strictObject({
      id: collectionId,
      gameIds: GameIdsSchema,
      beforeGameId: gameId.nullable(),
    }),
    output: z.void(),
  },
  /** A collection's games in their order, for "Add games…" to tick those already in. */
  'collections.gameIds': { input: z.strictObject({ id: collectionId }), output: z.array(gameId) },
  'smartFilters.list': { input: z.void(), output: z.array(SmartFilterSummarySchema) },
  'smartFilters.create': {
    input: z.strictObject({ name: SmartFilterNameSchema, query: SmartFilterQuerySchema }),
    output: SmartFilterSummarySchema,
  },
  'smartFilters.update': {
    input: z
      .strictObject({
        id: smartFilterId,
        name: SmartFilterNameSchema.optional(),
        query: SmartFilterQuerySchema.optional(),
      })
      .refine((input) => input.name !== undefined || input.query !== undefined, {
        message: 'empty',
      }),
    output: SmartFilterSummarySchema,
  },
  'smartFilters.delete': { input: z.strictObject({ id: smartFilterId }), output: z.void() },
  'frontend.menu': { input: z.void(), output: MenuTreeSchema },
  /** The Menu Editor's live preview: an unsaved menu resolved like the active one. */
  'frontend.resolveMenu': {
    input: z.strictObject({ draft: MenuDraftSchema }),
    output: MenuTreeSchema,
  },
  'frontend.games': {
    input: z.strictObject({ nodeId: z.string().min(1).max(200) }),
    output: ThemeGamesSchema,
  },
  'frontend.artIndex': {
    input: z.strictObject({ themeId: z.string().regex(THEME_ID), refresh: z.boolean().optional() }),
    output: ArtIndexSchema,
  },
  /** FR-THM-5: the front-end opened this theme; saved as `themes.lastUsed`. */
  'frontend.themeOpened': {
    input: z.strictObject({ themeId: z.string().regex(THEME_ID) }),
    output: z.void(),
  },
  /** Which ScreenScraper credentials the OS store holds (FR-SCR-3); never the values. */
  'scraper.credentials.status': { input: z.void(), output: CredentialStatusSchema },
  /** Sets the given credentials (omitted = unchanged, null = removed). */
  'scraper.credentials.set': {
    input: z.strictObject({
      devId: secretValue,
      devPassword: secretValue,
      user: secretValue,
      password: secretValue,
    }),
    output: CredentialStatusSchema,
  },
  /** One ScreenScraper request with the stored credentials (Settings → Scraper → Test). */
  'scraper.test': { input: z.void(), output: ScraperAccountSchema },
  /** ScreenScraper's systems for the system picker; `refresh` skips the cache. */
  'scraper.systems': {
    input: z.strictObject({ refresh: z.boolean().optional() }),
    output: z.array(ScraperSystemSchema),
  },
  /** Candidates for one game: by ROM hash, else by title (FR-SCR-1, US-C5). */
  'scraper.search': { input: ScrapeSearchInputSchema, output: ScrapeSearchResultSchema },
  /** What a candidate has against what the game has (art kinds, fields, locks). */
  'scraper.preview': { input: ScrapePreviewInputSchema, output: ScrapePreviewSchema },
  /** Writes the chosen art and fields; per-kind failures don't stop the rest (FR-SCR-4/5). */
  'scraper.apply': { input: ScrapeApplyInputSchema, output: ScrapeApplyResultSchema },
  /** Starts a batch scrape (FR-SCR-2, D18); BUSY while one runs or is paused, or a scan runs. */
  'scraper.batch.start': {
    input: z.strictObject({ scope: BatchScopeSchema, rules: BatchRulesSchema }),
    output: BatchStatusSchema,
  },
  /** Stops after the current game (`pausedReason: 'user'`). */
  'scraper.batch.pause': { input: z.void(), output: BatchStatusSchema },
  'scraper.batch.resume': { input: z.void(), output: BatchStatusSchema },
  /** A running job stops after the current game; a paused one at once. */
  'scraper.batch.cancel': { input: z.void(), output: BatchStatusSchema },
  'scraper.batch.status': { input: z.void(), output: BatchStatusSchema },
  /** The current job with its rules and scope (FR-SCR-8); null when idle. */
  'scraper.batch.details': { input: z.void(), output: BatchJobDetailsSchema.nullable() },
  /** Games the current job handled, newest first, keyset-paged (FR-SCR-8). */
  'scraper.batch.items': { input: BatchItemsInputSchema, output: BatchItemsPageSchema },
  /** Saves a system's ScreenScraper id (settings `systems[id].screenscraperId`). */
  'scraper.setSystemId': {
    input: z.strictObject({
      systemId: z.string().min(1).max(80),
      screenscraperId: z.number().int().positive(),
    }),
    output: z.void(),
  },
  'settings.get': { input: z.void(), output: SettingsLoadSchema },
  'settings.save': {
    input: z.strictObject({ settings: SettingsSchema, baseRevision: z.number().int() }),
    output: SettingsSnapshotSchema,
  },
  'settings.reset': { input: z.void(), output: SettingsSnapshotSchema },
  'settings.backups.list': { input: z.void(), output: z.array(BackupInfoSchema) },
  'settings.backups.restore': {
    input: z.strictObject({ id: z.string() }),
    output: SettingsSnapshotSchema,
  },
  'settings.export': {
    input: z.void(),
    output: z.object({ status: z.enum(['saved', 'cancelled']) }),
  },
  'settings.import': {
    input: z.void(),
    output: z.discriminatedUnion('status', [
      z.object({ status: z.literal('cancelled') }),
      z.object({ status: z.literal('imported'), snapshot: SettingsSnapshotSchema }),
    ]),
  },
} as const;

export type IpcContract = typeof ipcContract;
export type IpcChannel = keyof IpcContract;
export type IpcInput<C extends IpcChannel> = z.infer<IpcContract[C]['input']>;
export type IpcOutput<C extends IpcChannel> = z.infer<IpcContract[C]['output']>;

/** The bridge the preload exposes as `window.nextlevel`. */
export interface NextLevelBridge {
  invoke<C extends IpcChannel>(
    channel: C,
    ...args: undefined extends IpcInput<C> ? [input?: IpcInput<C>] : [input: IpcInput<C>]
  ): Promise<Result<IpcOutput<C>>>;
  /** Subscribes to a main → renderer event; returns the unsubscribe function. */
  on<E extends IpcEvent>(event: E, listener: (payload: IpcEventPayload<E>) => void): () => void;
}
