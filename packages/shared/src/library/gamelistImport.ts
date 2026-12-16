import { z } from 'zod';

/**
 * FR-LIB-11, US-C15: import an EmulationStation `gamelist.xml` into one system. Pick reads and
 * plans it (writes nothing); apply writes the plan the token names, in one transaction, after a
 * backup of `library.db`.
 */
/**
 * How the file's details are written: Merge sets the fields the file has and keeps the others
 * (scraped ones too); Replace makes them match the file, clearing the ones it leaves empty.
 */
export const GAMELIST_IMPORT_MODES = ['merge', 'replace'] as const;
export type GamelistImportMode = (typeof GAMELIST_IMPORT_MODES)[number];

/** Why an entry of the file was left out. */
export const GAMELIST_SKIP_REASONS = ['noPath', 'outsideFolder', 'repeated'] as const;
export type GamelistSkipReason = (typeof GAMELIST_SKIP_REASONS)[number];

/** The skipped entries the preview lists; `skippedTotal` counts every one. */
export const GAMELIST_SKIPPED_SHOWN = 50;

export const GamelistImportPickSchema = z.strictObject({
  systemId: z.string().trim().min(1).max(100),
});

const count = z.number().int().min(0);

/**
 * The import's two choices: how details are written, and whether the system then shows only the
 * games the file lists (the others hidden, or removed when missing).
 */
export const GamelistImportChoiceSchema = z.strictObject({
  details: z.enum(GAMELIST_IMPORT_MODES),
  onlyListed: z.boolean(),
});

/**
 * What a choice does to the system: listed games found, changed, added as missing, removed;
 * games hidden because the file doesn't list them, games an earlier import hid that are listed
 * again; and how many games the system shows afterwards (hidden and collection-only ones aside).
 */
export const GamelistImportCountsSchema = z.object({
  matched: count,
  changed: count,
  added: count,
  removed: count,
  hidden: count,
  shown: count,
  total: count,
});

export const GamelistImportPreviewSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('cancelled') }),
  /** The file is not a gamelist (no `<gameList>`), or too large to read. */
  z.object({ status: z.literal('invalid'), reason: z.enum(['notGamelist', 'tooLarge']) }),
  z.object({
    status: z.literal('ready'),
    token: z.string().min(1).max(200),
    /** The picked file's name, without its folder. */
    file: z.string(),
    /** `<game>` entries in the file. */
    entries: count,
    /** Counts for each Details choice, showing all games or only the listed ones. */
    counts: z.object({
      merge: z.object({ all: GamelistImportCountsSchema, onlyListed: GamelistImportCountsSchema }),
      replace: z.object({
        all: GamelistImportCountsSchema,
        onlyListed: GamelistImportCountsSchema,
      }),
    }),
    /** The system's "games come only from an imported gamelist" setting is on. */
    gamelistOnly: z.boolean(),
    skipped: z
      .array(z.object({ path: z.string(), reason: z.enum(GAMELIST_SKIP_REASONS) }))
      .max(GAMELIST_SKIPPED_SHOWN),
    skippedTotal: count,
  }),
]);

export const GamelistImportApplySchema = GamelistImportChoiceSchema.extend({
  token: z.string().min(1).max(200),
  /**
   * Also turn on the system's "games come only from an imported gamelist" setting; only with
   * `onlyListed`, since scans adding nothing fits a system that shows only listed games.
   */
  gamelistOnly: z.boolean().optional(),
}).refine((apply) => apply.gamelistOnly !== true || apply.onlyListed, {
  path: ['gamelistOnly'],
  message: 'gamelistOnly needs onlyListed',
});

export const GamelistImportResultSchema = GamelistImportCountsSchema.extend({
  /** The backup of `library.db` made before writing (file name in the backups folder). */
  backup: z.string(),
});

export type GamelistImportChoice = z.output<typeof GamelistImportChoiceSchema>;
export type GamelistImportPick = z.output<typeof GamelistImportPickSchema>;
export type GamelistImportCounts = z.output<typeof GamelistImportCountsSchema>;
export type GamelistImportPreview = z.output<typeof GamelistImportPreviewSchema>;
export type GamelistImportApply = z.output<typeof GamelistImportApplySchema>;
export type GamelistImportResult = z.output<typeof GamelistImportResultSchema>;
