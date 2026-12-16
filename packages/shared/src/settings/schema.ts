import { z } from 'zod';
import { checkProfiles, EmulatorProfileSchema, EmulatorSchema } from './emulators.ts';
import { THEME_ID, ThemeOptionsSchema } from '../frontend/schema.ts';
import { checkInput, InputSettingsSchema } from './input.ts';
import { checkThemeSettings } from '../frontend/themeSettings.ts';
import { ScraperSettingsSchema } from '../scraper/schema.ts';
import { checkCustomSystems, CustomSystemSchema } from './customSystems.ts';
import { FolderFiltersSchema } from './folderFilters.ts';
import { ScanExclusionsSchema } from './scanExclusions.ts';
import { KIOSK_HIDE } from '../ipc/kioskContract.ts';

// Launcher settings (data model §2). Sections arrive with the milestones that use them; every
// field has a default, so `{ "schemaVersion": 1 }` is a complete file. Plain objects strip
// unknown keys (a typo is dropped, not fatal); wrong types fail with the field's path.
// Older files are brought up to date by main's `migrate()` before they are parsed.

export const CURRENT_SCHEMA_VERSION = 3;

export const LANGUAGES = ['en', 'pt-BR'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Form metadata attached with `.meta()`; fields without it are not shown in Settings. */
export type FieldMeta = {
  labelKey: string;
  helpKey?: string;
};

function field(path: string): FieldMeta {
  return { labelKey: `settings.fields.${path}.label`, helpKey: `settings.fields.${path}.help` };
}

const ThemeIdSchema = z.string().regex(THEME_ID);

/** Where the launcher opens after setup (FR-THM-5, owner decision D1). */
export const BootTargetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('lastTheme') }),
  z.object({ kind: z.literal('theme'), themeId: ThemeIdSchema }),
  z.object({ kind: z.literal('desktop') }),
]);

export type BootTarget = z.output<typeof BootTargetSchema>;

/** UI scale steps in percent (FR-SET-8); strings so the form shows them as a choice. */
export const UI_SCALES = ['80', '90', '100', '110', '125', '150', '175'] as const;
export type UiScale = (typeof UI_SCALES)[number];

/** Update channels (D53): `beta` also takes pre-releases. */
export const UPDATE_CHANNELS = ['stable', 'beta'] as const;

/** Updates (NFR-UPD-1, D53); changed in Settings → About. */
export const UpdateSettingsSchema = z.object({
  channel: z.enum(UPDATE_CHANNELS).default('stable').meta(field('updates.channel')),
  /** Check at start and every 6 hours; off = only when asked. */
  auto: z.boolean().default(true).meta(field('updates.auto')),
});

/** The window zoom factor for a UI scale: '125' → 1.25. */
export function uiScaleFactor(scale: UiScale): number {
  return Number(scale) / 100;
}

export const GeneralSchema = z.object({
  language: z.enum(LANGUAGES).default('en').meta(field('general.language')),
  /** Edited by its own control in Settings → General (a choice plus a theme). */
  bootTarget: BootTargetSchema.default({ kind: 'lastTheme' }),
  startWithWindows: z.boolean().default(false).meta(field('general.startWithWindows')),
  /** Scales the whole launcher window, text and layout together (FR-SET-8). */
  uiScale: z.enum(UI_SCALES).default('100').meta(field('general.uiScale')),
  /** ISO time the first-run wizard finished; null sends the user to the wizard (M9). */
  setupCompletedAt: z.iso.datetime().nullable().default(null),
  /** Settings → General → Run setup again (D48): the wizard shows at the next start even for an
   * install with folders or games; finishing it clears this. Internal, no Settings field. */
  setupRequested: z.boolean().default(false),
  /** The NextLevel folder at the last boot (D50); another one means the folder moved. */
  lastRoot: z.string().nullable().default(null),
});

/** Compares Windows paths: case-insensitive, either slash, no trailing separator. */
export function normalizePath(path: string): string {
  return path.trim().toLowerCase().replace(/\//g, '\\').replace(/\\+$/, '');
}

const ABSOLUTE_PATH = /^([a-zA-Z]:[\\/]|\\\\[^\\]+\\)/;

export const StorageLocationSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(40),
  path: z.string().trim().min(3),
  /** 1 = searched first; renumbered from the list order on save. */
  priority: z.number().int().min(1),
  /** The Catalog games folder (D45): at most one, kept last; the launcher installs into it. */
  managed: z.boolean().optional(),
});

export type StorageLocation = z.output<typeof StorageLocationSchema>;

const LocationsSchema = z.array(StorageLocationSchema).superRefine((locations, ctx) => {
  const paths = new Set<string>();
  const names = new Set<string>();
  locations.forEach((location, index) => {
    const path = normalizePath(location.path);
    if (!ABSOLUTE_PATH.test(location.path)) {
      ctx.addIssue({ code: 'custom', path: [index, 'path'], message: 'notAbsolute' });
    } else if (paths.has(path)) {
      ctx.addIssue({ code: 'custom', path: [index, 'path'], message: 'duplicatePath' });
    }
    const name = location.name.toLowerCase();
    if (names.has(name)) {
      ctx.addIssue({ code: 'custom', path: [index, 'name'], message: 'duplicateName' });
    }
    paths.add(path);
    names.add(name);
  });
  if (locations.filter((location) => location.managed).length > 1) {
    ctx.addIssue({ code: 'custom', path: [], message: 'twoManaged' });
  }
});

/** An optional absolute folder (art, theme packs); null = not set. */
const OptionalFolderSchema = z
  .string()
  .trim()
  .refine((path) => ABSOLUTE_PATH.test(path), { message: 'notAbsolute' })
  .nullable()
  .default(null);

/** An optional absolute `.exe` path (a helper tool); null = found automatically. */
const OptionalExecutableSchema = z
  .string()
  .trim()
  .refine((path) => ABSOLUTE_PATH.test(path) && /\.exe$/i.test(path), { message: 'notExecutable' })
  .nullable()
  .default(null);

/** Where scraped media is written and indexed (FR-SCR-4): next to the ROMs or one central folder. */
export const MediaLocationSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('perRomFolder') }),
  z.object({
    mode: z.literal('central'),
    path: z
      .string()
      .trim()
      .refine((path) => ABSOLUTE_PATH.test(path), { message: 'notAbsolute' }),
  }),
]);

export type MediaLocation = z.output<typeof MediaLocationSchema>;

/** Storage locations in list order, with priority renumbered 1..n (FR-LIB-1). */
export function orderedLocations(locations: readonly StorageLocation[]): StorageLocation[] {
  return locations.map((location, index) => ({ ...location, priority: index + 1 }));
}

export const SystemSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  /** Overrides the catalog's defaultFolderName (FR-LIB-2). */
  folderName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[^<>:"/\\|?*]+$/)
    .optional(),
  /** Overrides the catalog's extensions (FR-LIB-2). */
  extensions: z
    .array(z.string().regex(/^[a-z0-9]+$/))
    .min(1)
    .optional(),
  /** FR-EMU-4: the profile Play uses; a deleted profile falls through to the first match. */
  defaultProfileId: z.uuid().optional(),
  /** Overrides the catalog's ScreenScraper system id (data model §6; set by the importer). */
  screenscraperId: z.number().int().positive().optional(),
  /** Overrides the catalog's LaunchBox platform name (FR-SCR-6). */
  launchboxPlatform: z.string().min(1).max(120).optional(),
  /** Names and folders the scan skips (FR-LIB-15); added to the catalog's rules, no default. */
  scanExclusions: ScanExclusionsSchema.optional(),
  /**
   * FR-LIB-11, US-C15: the system's games come only from an imported gamelist. Scans then add no
   * games to it (they still find present and missing ones), so BIOS and device files stay out.
   * Absent means off, like the other per-system options.
   */
  gamelistOnly: z.boolean().optional(),
});

export type SystemSettings = z.output<typeof SystemSettingsSchema>;

export const SettingsSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    general: GeneralSchema.prefault({}),
    storage: z
      .object({
        locations: LocationsSchema.default([]),
        /** Shared menu art (FR-THM-2). */
        assetsPath: OptionalFolderSchema,
        /** Theme packs: `<themesPath>/<theme id>/` (FR-THM-2). */
        themesPath: OptionalFolderSchema,
        media: MediaLocationSchema.default({ mode: 'perRomFolder' }),
        /** Filters a game's folders name (FR-LIB-18); applied from the library's paths. */
        folderFilters: FolderFiltersSchema.prefault({}),
      })
      .prefault({}),
    // Keyed by system id. Unknown ids are kept so a newer catalog's settings survive a downgrade.
    systems: z.record(z.string(), SystemSettingsSchema).default({}),
    /** Systems the user added (FR-EMU-11); enabling and profiles still go through `systems`. */
    customSystems: z.array(CustomSystemSchema).default([]),
    emulators: z.array(EmulatorSchema).default([]),
    profiles: z.array(EmulatorProfileSchema).default([]),
    /** Helper programs launches use (FR-EMU-9). */
    tools: z
      .object({
        /** `mountsquashfs.exe`; null = `<root>\tools\` or next to the emulators folder. */
        squashfsMount: OptionalExecutableSchema,
      })
      .prefault({}),
    // Theme ids are kept even when unknown (a newer launcher's theme); they fall back to Big Box
    // where they are used.
    themes: z
      .object({
        /** The theme the front-end opens when none was used yet. */
        activeDefault: ThemeIdSchema.default('big-box'),
        /** The theme open last (boot target `lastTheme`). */
        lastUsed: ThemeIdSchema.nullable().default(null),
        /** Per-theme option overrides (data model §2.5). */
        entries: z.record(ThemeIdSchema, ThemeOptionsSchema).default({}),
        /** Navigation sounds of every theme (FR-THM-4, D7): on/off and volume 0–100. */
        sound: z
          .object({
            enabled: z.boolean().default(true),
            volume: z.number().int().min(0).max(100).default(50),
          })
          .prefault({}),
      })
      .prefault({}),
    input: InputSettingsSchema.prefault({}),
    scraper: ScraperSettingsSchema.prefault({}),
    updates: UpdateSettingsSchema.prefault({}),
    /**
     * Kiosk mode (FR-SET-6, D54). Main-owned: Settings saves, imports, restores and resets keep
     * it; only `kiosk.configure` (unlocked) changes it.
     */
    kiosk: z
      .object({
        enabled: z.boolean().default(false),
        /** `scrypt$N$salt$hash` of the PIN; never the PIN itself. */
        pinHash: z.string().startsWith('scrypt$').nullable().default(null),
        hide: z.array(z.enum(KIOSK_HIDE)).default([...KIOSK_HIDE]),
      })
      .prefault({}),
    /**
     * Settings sync (FR-SET-5, D55), off by default on every PC. Main-owned like `kiosk`:
     * `deviceKey` names this PC's play counters and is created when sync is first turned on.
     */
    sync: z
      .object({
        enabled: z.boolean().default(false),
        deviceKey: z.uuid().nullable().default(null),
        /**
         * D64: a hash of the PC's host name the key was made on. A portable folder copied to
         * another PC finds a different host and makes its own key, so the two PCs never share one
         * play counter. Null on PCs that synced before 1.0.0-beta.2 (adopted at the next sync).
         */
        deviceHost: z
          .string()
          .regex(/^[0-9a-f]{16}$/)
          .nullable()
          .default(null),
      })
      .prefault({}),
    experimental: z.record(z.string(), z.boolean()).default({}),
  })
  .superRefine((settings, ctx) => {
    checkProfiles(settings, ctx);
    checkInput(settings, ctx);
    checkThemeSettings(settings.themes.entries, ctx);
    checkCustomSystems(settings.customSystems, ctx);
  });

export type Settings = z.output<typeof SettingsSchema>;
/** Theme navigation sounds (D7). */
export type ThemeSound = Settings['themes']['sound'];

/** A complete settings object with every default filled in. */
export function defaultSettings(): Settings {
  return SettingsSchema.parse({ schemaVersion: CURRENT_SCHEMA_VERSION });
}

/** The form metadata of a schema field, or undefined when the field is not user-editable. */
export function fieldMeta(schema: z.ZodType): FieldMeta | undefined {
  const meta = schema.meta();
  if (!meta || typeof meta['labelKey'] !== 'string') return undefined;
  const helpKey = meta['helpKey'];
  return typeof helpKey === 'string'
    ? { labelKey: meta['labelKey'], helpKey }
    : { labelKey: meta['labelKey'] };
}
