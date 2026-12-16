# Data model & configuration schema

Authoritative shapes of all persistent data. The Zod schemas in `packages/shared` are generated
from (and must match) this document; when they diverge, fix one in the same PR.

There are four stores:

| Store | Where | Format | Owner |
|---|---|---|---|
| Settings | `<NextLevel folder>\data\settings.json` (+ `backups\`) | JSON, Zod-validated | Launcher `SettingsService` |
| Library | `<NextLevel folder>\data\library.db` | SQLite | Launcher `LibraryService` |
| System catalog | `packages/system-catalog` (bundled, read-only) | JSON, Zod-validated | Released with the launcher |
| Service DB | API server volume | SQLite (→ Postgres) | API |

Plus files on disk the user owns (ROMs, media, theme packs) which the launcher reads and indexes
but never rewrites, except media written by the scraper and games installed from the catalog.

**Portable (D50).** The launcher writes only inside its own folder: `<folder of NextLevel.exe>\data`
holds `settings.json`, `backups\`, `library.db`, `secrets.bin`, `scraper-cache.sqlite`, `logs\`,
`chromium\` (Chromium profile and caches), `crashes\` and `temp\` (emptied at every start). Nothing
goes to `%APPDATA%`, `%LOCALAPPDATA%`, `%TEMP%` or Documents. Development uses
`<repo>\.nextlevel-dev\`. The first portable start moves an older `%APPDATA%\NextLevel` folder in
(each file copied and size-checked, then the old folder deleted; on any failure nothing changes
and the launcher says so). `general.lastRoot` records the NextLevel folder; when it differs at
start (another drive letter or PC), settings paths inside the old folder are rewritten to the
new one after a settings backup.

---

## 1. Identity rules

- **Systems** have a stable slug `id` (`nintendo-64`, `sega-saturn`, `arcade-mame`), never a display name.
  Display names can change without breaking anything. ([ADR-011](adr/ADR-011-stable-ids.md))
- **Games** have an integer `id` in the library. Natural key: `(system_id, rel_path)` where
  `rel_path` is relative to the system's ROM folder (so the same game found on drive 1 or drive 2
  is the same record).
- **Emulators, profiles, storage locations, collections, menus, nodes** have UUIDv7 IDs.
- **Catalog items** have a UUIDv7 `id` and a human `slug`.

---

## 2. Settings (`settings.json`)

Only the app writes this file. Every field has a default, so an empty file `{ "schemaVersion": 3 }`
is valid and the app fills the rest. Older files are migrated on load (`main/settings/migrate.ts`);
the next save backs up the old file first. v1 → v2 (M6) renames `screenshot-title` to
`screenshot-game-title` and drops `screenshot-select` in `themes.entries[*].art.gameArt` (D16). v2 → v3
(FR-MUS-4, 2026-11-15) adds the `info` input action (default key I): a file that already binds I
to another action gets `input.keyboard.info: []` so the new default does not collide with it.

**Implemented so far** (`packages/shared/src/settings/schema.ts`): `schemaVersion`, `general`
(`language`, `startWithWindows`, `setupCompletedAt`) and `experimental` since M1; `general.uiScale` (FR-SET-8, default `'100'`);
`storage.locations` and `systems` (`enabled`, `folderName`, `extensions`) since M2; `emulators`, `profiles` and `systems[id].defaultProfileId` since M3; `storage.assetsPath`, `storage.themesPath` (absolute or null) and `input` since M4a; `general.bootTarget` and `themes` (`activeDefault`, `lastUsed`, `entries`) since M4b; `themes.sound` (on, 50) since M4d, `systems[id].screenscraperId` (positive integer, overrides the catalog id; Settings → Systems, written by the importer) since M5d, `scraper` (`regionPriority`, `languagePriority`, `artKinds`, `fields`) and `storage.media` since M6a (schema v2), and each known theme's `entries[id].settings` is checked against that theme's schema (`packages/shared/src/frontend/themeSettings.ts`: HyperSpin `filtersInMenu`, `wheel`, `menuWheel`; Showcase `filtersInMenu`; unknown keys and unknown themes pass). Theme ids are kept even when unknown (a newer launcher's theme) and fall back to Big Box where used; `themes.lastUsed` is written by main when the front-end opens a theme (`frontend.themeOpened`, only when it changed). An emulator's `executable` is an absolute `.exe`/`.bat`/`.cmd` path (a `.bat`/`.cmd` emulator is refused at launch; script games run through the Script preset, `cmd.exe /d /s /c ""<rom>""` with verbatim arguments); every profile names an existing emulator and its templates pass §2.1 (`unknownToken`, `unclosedBrace`, `extraArgsAlone`). A `defaultProfileId` or per-game override that names a deleted profile is not an error: resolution falls through (§2.3), and deleting a profile in Settings clears the defaults that named it. Profiles copied from a preset keep `presetProfileId`. Storage paths
must be absolute and unique (compared case-insensitively, either slash, no trailing separator);
priority follows list order. `sync` (M10b, FR-SET-5, D55; default `{ enabled: false, deviceKey: null }`, no schema version change) is main-owned like `kiosk`: saves, resets, restores and imports keep it, so a settings file from another PC never brings its device key; only Settings → Sync changes it. `deviceKey` (a UUID) is created the first time sync is turned on and names this PC's play counters; it stays when sync is turned off. `deviceHost` (M10-1, D64; 16 hex characters of sha256 of the lower-cased host name, null before) records the PC the key was made on: a sync on another host (a copied portable folder) makes a new key, so the copy never shares the original's play counter; a null host is adopted at the next sync. What sync keeps between runs is `<data>\sync.json` (§4, Settings sync). `kiosk` (M10b, FR-SET-6, D54; default off, no PIN, every part hidden; no schema version change) is main-owned: Settings saves, resets, restores and imports keep the current section, and only `kiosk.configure` (unlocked) or a `reset-kiosk` file next to `NextLevel.exe` at start (turns it off and forgets the PIN) change it. `pinHash` is `scrypt$16384$<salt>$<hash>` of a 4–8 digit PIN. The lock itself is not stored: an enabled kiosk is locked at every start. `updates` (M10a, NFR-UPD-1, D53; default `{ channel: 'stable', auto: true }`, no schema version change: like every section added since v2 it comes from defaults; Settings → About) holds the update channel (`beta` also takes pre-releases) and whether checks run at start and every 6 hours. The updater's download cache is `<data>\updates\` (D50), where the installer also leaves its copy for differential updates. `customSystems` (FR-EMU-11, 2026-11-09; default `[]`, no schema version change) lists the systems the user added: `{ id, name, shortName?, manufacturer?, releaseYear?, kind (default console), description?, folderName, extensions (≥ 1), screenscraperId?, launchboxPlatform? }`. Ids are `custom-<slug of the name>` (`+` → `plus`, numbered when taken), fixed at creation, so they never clash with catalog ids (ADR-011); repeated ids or names (ignoring case) fail with `duplicateSystemId` / `duplicateSystemName` on the later entry. Enabling and the default profile still live in `systems[id]`; deleting one removes its `systems` entry and its id from profiles that cover other systems too. Its games stay in `library.db` and come back if a system with that id is added again. Main and the renderer see `withCustomSystems(catalog, customSystems)` (§3); the NextLevelOS importer uses the shipped catalog only. Unknown `systems` keys are kept so a newer catalog survives a downgrade. A `systems` entry, once written, records a decision (switching a system off keeps `{ enabled: false }`); a scan only turns on systems that have no entry (M2b). Each later
section is added, with defaults, by the milestone that uses it; `general.bootTarget` arrives with
themes in M4 (owner decision 2026-10-21). Unknown keys are stripped on load; wrong types make the
file invalid.

```ts
type Settings = {
  schemaVersion: 3;
  general: {
    language: 'en' | 'pt-BR';
    bootTarget: { kind: 'lastTheme' } | { kind: 'theme'; themeId: string } | { kind: 'desktop' };
    startWithWindows: boolean;
    uiScale: '80' | '90' | '100' | '110' | '125' | '150' | '175'; // percent; window zoom factor
    setupCompletedAt: string | null;          // ISO; null → first-run wizard
  };
  storage: {
    locations: StorageLocation[];             // ordered by priority (1 = first)
    managedLocationId: string | null;         // where catalog games are installed
    media: { mode: 'perRomFolder' } | { mode: 'central'; path: string };
    // FR-LIB-18 (2026-11-23; defaults, no schema version change): folders that name filters.
    folderFilters: {
      prefixes: Array<'!' | '+' | '#'>;       // default ['!', '+']; none = no folder filters
      outside: string;                        // filter of games in no such folder; default
                                              // 'Official', '' = none (`notAFilterName`)
      renames: Array<{ folder: string; filter: string }>; // ≤ 100; folder matched without
                                              // prefixes, case ignored (`duplicateRename`)
    };
    assetsPath: string | null;                // shared menu art
    themesPath: string | null;                // theme packs
  };
  systems: Record<SystemId, SystemSettings>;   // only systems the user touched/enabled
  emulators: Emulator[];
  profiles: EmulatorProfile[];
  themes: {
    activeDefault: string;                    // theme id
    lastUsed: string | null;
    entries: Record<string, ThemeOptions>;    // per-theme option overrides (see §2.5)
    sound: { enabled: boolean; volume: number }; // every theme's navigation sounds, 0–100 (D7)
  };
  input: InputSettings;
  scraper: {
    regionPriority: string[];                 // e.g. ['us','wor','eu','jp']
    languagePriority: string[];
    artKinds: GameArtKind[];
    fields: ScrapeField[];                    // batch defaults; never 'title' in a batch (D19)
    // No hasCredentials: presence is read from the secret store (scraper.credentials.status), so it can't drift.
  };
  updates: { channel: 'stable' | 'beta'; auto: boolean }; // M10a (NFR-UPD-1, D53): default stable, true
  kiosk: { enabled: boolean; pinHash: string | null; hide: ('desktop'|'settings'|'themeSwitcher'|'catalog'|'account'|'quit')[] }; // M10b; main-owned
  sync: { enabled: boolean; deviceKey: string | null; deviceHost: string | null }; // M10b (FR-SET-5, D55; deviceHost D64); main-owned
  experimental: Record<string, boolean>;
};

type StorageLocation = { id: string; name: string; path: string; priority: number; managed?: boolean };
// managed (M9e, D45): the Catalog games folder — at most one, saved last, added as
// `<NextLevel folder>\Catalog` on the first install (D50). A save that changes its path keeps the old
// folder as an ordinary location "<name> (old)" (same id, so installed games still resolve) and adds
// the new path as a new managed location.

type SystemSettings = {
  enabled: boolean;
  folderName?: string;            // default: catalog defaultFolderName
  extensions?: string[];          // default: catalog extensions (lowercase, no dot)
  defaultProfileId?: string;
  screenscraperId?: number;       // default: catalog value
  themeId?: string;               // per-system theme override
  // FR-LIB-15 (2026-11-19; no default, no schema version change): names and folders the scan
  // skips, added to the catalog's own walk rules. ≤ 100 entries; a repeat (same kind, case
  // ignored) fails with `duplicateExclusion` on the later one.
  scanExclusions?: ScanExclusion[];
  // FR-LIB-11, US-C15 (2026-12-15; absent = off, no schema version change): the system's games
  // come only from an imported gamelist. Scans then add no games to it (they still mark games
  // present or missing); set from Settings → Systems or the Replace import's checkbox.
  gamelistOnly?: boolean;
};

type ScanExclusion =
  | { kind: 'pattern'; pattern: string }  // one file or folder name, `*` = any characters, case
                                          // ignored; no \ / : < > " | ?; a matching folder is
                                          // skipped with everything in it
  | { kind: 'folder'; path: string };     // relative to the system's ROM folder, `/`-separated,
                                          // applies in every storage location; not absolute, no
                                          // `.`/`..` (`notInSystemFolder`)

type Emulator = { id: string; name: string; presetId?: string; executable: string; version?: string };

type EmulatorProfile = {
  id: string;
  name: string;                   // "RetroArch – mupen64plus_next"
  emulatorId: string;
  systems: SystemId[];
  args: string[];                 // one template per argv element, e.g. ['-L', '{emulatorDir}/cores/{core}.dll', '{rom}']
  cwd?: string;                   // template; default {emulatorDir}
  core?: string;                  // RetroArch core name
  archives: 'pass' | 'extract';             // default 'pass'
  squashfs: 'pass' | 'mount';               // default 'pass'; 'mount': a .wsquashfs is mounted as a drive first (FR-EMU-9)
  entries: EntryRule[];                     // default []; game file rules, max 16 (FR-EMU-9)
  argsFile?: string;                        // template; its words go before the game's extra args when it exists
  pointerExtensions: string[];              // default [], max 8; a ROM with one of these extensions names the game file in its first line, relative to the system folder (Xbox 360 m3u, XBLA xbox360); that file is {rom} (FR-EMU-9)
  env: Record<string, string>;              // default {}; values are templates
  presetProfileId?: string;                 // the preset profile it was copied from
};

// Tried in order: the first rule whose `file` exists (a `*` in the file name matches any
// characters, first match alphabetically) renders its `args` at `{entryArgs}`, with
// `{entry}` = that file. No match with rules present → LAUNCH_FAILED `entryMissing`.
type EntryRule = { file: string /* template */; args: string[] /* 1–8 templates */ };

// Settings.tools (FR-EMU-9):
//   squashfsMount: string | null   // absolute mountsquashfs.exe; null = <NextLevel>\tools\, then
//                                  // <emulators folder>\..\tools\ (relative to the emulator)

type InputSettings = {
  keyboard: Record<InputAction, string[]>;   // KeyboardEvent.code values
  gamepad: Record<InputAction, GamepadButton[]>;
  repeatDelayMs: number;                     // default 400
  repeatRateHz: number;                      // default 10
};
type InputAction = 'up'|'down'|'left'|'right'|'select'|'back'|'home'|'menu'|'help'|'search'
                 | 'favorite'|'hide'|'random'|'tabPrev'|'tabNext'|'pageUp'|'pageDown'|'toDesktop'|'switchTheme'
                 | 'info';                                 // FR-MUS-4: open a system's museum page
// GamepadButton: 'a'|'b'|'x'|'y'|'lb'|'rb'|'lt'|'rt'|'view'|'start'|'ls'|'rs'|'dpadUp'|… |'guide'
// plus 'lsUp'|'lsDown'|'lsLeft'|'lsRight' (left stick past 0.5). A gamepad binding is one button
// or a two-button chord ('view+start'). The same binding on two actions is `duplicateBinding`.
```

### 2.1 Template tokens

The only tokens allowed in `args`, `cwd` and `env` values. Unknown tokens fail validation on save.

| Token | Value | Example |
|---|---|---|
| `{rom}` | Absolute path of the ROM (or the extracted file) | `E:\roms\Nintendo 64\Super Mario 64 (USA).z64` |
| `{romDir}` | Directory of `{rom}` | `E:\roms\Nintendo 64` |
| `{romName}` | File name without extension | `Super Mario 64 (USA)` |
| `{romFile}` | File name with extension | `Super Mario 64 (USA).z64` |
| `{romExt}` | Extension without dot | `z64` |
| `{systemId}` | System id | `nintendo-64` |
| `{systemDir}` | System ROM folder on the resolved storage location | `E:\roms\Nintendo 64` |
| `{emulatorDir}` | Directory of the emulator executable | `E:\NextLevel\emulators\retroarch` |
| `{core}` | Profile core or game override | `mupen64plus_next_libretro` |
| `{extraArgs}` | Game override extra args — expands to **zero or more argv elements** | — |
| `{gameDir}` | Folder holding the game's files: the mounted drive (`Q:`, no separator), a game folder ROM itself (`maddog-hd.hypseus`), else `{romDir}` | `Q:` |
| `{entryArgs}` | Alone in an arg: the args of the first matching entry rule (FR-EMU-9) | `-script Q:\Agent328OB.singe` |
| `{entry}` | Only inside an entry rule's args: the file the rule matched | `Q:\Agent328OB.singe` |
| `{{` / `}}` | Literal braces | — |

`{entry}` outside a rule's args is `entryOnlyInRules`; `{entryArgs}` not alone, or outside `args`,
is `entryArgsAlone`. A working folder that renders to a bare drive (`Q:`) becomes `Q:\`.

**squashfs mounting (FR-EMU-9).** `mountsquashfs.exe -drive <X:> -overlay <dir> <image>` (WinFsp)
runs while the game runs; killing it unmounts. The drive is the first free letter of
`Z Y X W V U T S Q P O N M`. Writes go to the overlay `<data>\squashfs-overlay\<systemId>\<image>\`
(kept, so saves and high scores survive). Running mounts are recorded in `<data>\mounts.json`
(`[{pid, drive, image}]`); at start a recorded PID that is still `mountsquashfs.exe` is killed and
the record cleared. Every launch path unmounts (spawn failure, early exit, normal exit, Test launch).

### 2.2 Settings rules

- Saves are atomic (write `settings.json.tmp`, fsync, rename). The previous file goes to
  `backups/settings-<ISO>.json`; the newest 10 are kept.
- On load: parse → migrate in memory (`schemaVersion` n → n+1; the file on disk changes at the next write, which backs up the old file first) → validate. An invalid file is
  never overwritten silently: the app offers *Restore latest backup* or *Reset to defaults*.
- Secrets (ScreenScraper password, refresh token) are **never** in this file; they use Electron
  `safeStorage`-encrypted entries in `secrets.bin`. Since M6a it holds `screenscraper.devId`,
  `screenscraper.devPassword`, `screenscraper.user`, `screenscraper.password` (D15: the
  developer pair is user-entered until an ADR before M10 decides how the app ships it).
  FR-SCR-7 adds `gemini.apiKey` (the Gemini API key; the renderer only sees "set / not set").

### 2.3 Resolution: which emulator runs a game

`game_launch_override.profile_id` → `settings.systems[system].defaultProfileId` → first profile
whose `systems` includes the system → error `NO_PROFILE`.

### 2.4 Resolution: where a game's file is

For storage locations by ascending priority: `<location.path>/<folderName>/<rel_path>`; first
existing wins (cached by the scan, re-checked at launch).

### 2.5 Theme options

Same shape as the current `themes.json` theme entry (`art.logoVariant`, `art.backgroundVariants`,
`art.useVideoBackground`, `art.gameBackgroundSources`, `art.gameArt` (per system id), `settings.*`
such as `filtersInMenu` and wheel options). Precedence: theme defaults (in code) → theme pack
`theme.json` → `settings.themes.entries[id]`. Pack `theme.json` keeps the current schema (see
the current repo's `docs/themes.md`).
HyperSpin `wheel` / `menuWheel` keys and ranges: `width` (`%`, `px` or `vw`), `itemHeight`
24–400, `spacing` 0.3–2, `focusScale` 0.5–3, `shrink` 0–0.5, `minScale` 0.1–1, `focusOffset`
−400–400, `curve` 1–100, `padding` 4 × 0–400, `pointerHeight` 16–1200. Settings edits every
option on a theme page (S9); a value left unset uses the pack's, then the module's.

---

## 3. System catalog (`packages/system-catalog`)

```ts
type SystemDefinition = {
  id: SystemId;                    // 'n64'
  name: string;                    // 'Nintendo 64'
  shortName?: string;              // 'N64'
  manufacturer?: string;           // 'Nintendo' — only where reliably known
  releaseYear?: number;
  kind: 'console' | 'handheld' | 'arcade' | 'computer' | 'pinball' | 'engine' | 'other';
  description?: string;            // only custom systems so far (FR-EMU-11)
  extensions: string[];            // ['z64','n64','v64','zip','7z']
  defaultFolderName: string;       // 'Nintendo 64' — matches current NextLevelOS folders
  multiDisc?: boolean;
  scraper: { screenscraperId?: number };
  presetProfiles: string[];        // preset profile ids, best first
  scan?: { topLevelOnly?: boolean; ignore?: string[]; gameFolderFile?: string };  // walk rules: no sub-folders; file names (`*` globs, any case) that are never games; games = sub-folders holding that file (`wa.exe`)
  aliases?: string[];              // old names, used by the importer
};

type EmulatorPreset = {
  id: string;                      // 'retroarch'
  name: string;
  executableNames: string[];       // ['retroarch.exe'] — used to auto-detect
  homepage: string;
  profiles: Array<Omit<EmulatorProfile, 'id' | 'emulatorId'> & { id: string }>;
};
```

Seeded by `packages/system-catalog/scripts/seed.ts` from the current `launchers.json` keys (all 438
systems, plus the seed's `EXTRA_SYSTEMS`: 9 Coleco Telstar models, 447 in all; id = slug of the NextLevelOS name), `screenscraper.json` IDs and ES-DE's `es_systems.xml`
(MIT) for extensions, falling back to the NextLevelOS per-system `romext`, then the global
`scanExtensions`. `kind` is `other` where unknown. Since M3 the seed also writes `data/presets.json` (RetroArch per core, MAME per system with the runner's `-uimodekey DEL -skip_gameinfo`, standalone emulators including HBMAME) and each system's `presetProfiles`, from `nextlevel-launcher.py`'s `SYSTEM_EMULATORS` and `MAME_CUSTOM_ARGS` (see `packages/system-catalog/README.md`). Versioned with the launcher; user overrides live in
settings. User-added systems (`settings.customSystems`, §2) are placed by name among the shipped ones (which are A–Z; a test pins it) by `withCustomSystems()` (`src/custom.ts`), so every system list stays A–Z, as definitions with no preset profiles or aliases; IPC `systems.catalog` stays the shipped list and the renderer's `useSystemCatalog()` adds the saved custom systems.

---

### 3.1 System museum seed (FR-MUS-1, FR-MUS-5)

`packages/system-catalog/data/system-info.json` (`{ source, entries: SystemInfo[] }`, sorted by
system id) holds one museum entry per system the import matched; `systemInfoSeed(systemId)` reads
it. `SystemInfo` (`packages/shared/src/systems/info.ts`): `systemId`, an optional `kind`
(the owner's Type, one of `SYSTEM_KINDS` incl. `virtual`; absent means the system's shipped kind,
FR-MUS-10), plus optional overview (`fullName`, `manufacturer`, `country`, `releaseYear`, `discontinuedYear`, `generation`,
`unitsSold`), story (`description`, `history`, `legacy`), hardware (`cpu`, `ram`, `graphics`,
`sound`, `media`, `display`), `models` (`name`, `releaseYear`, `launchPrice`, `cpu`, `ram`,
`notes`, `imageUrl`), related (`predecessor`, `successor`, `peripherals`), `topGames`
(`title`, `year?`, `gameId?`) and `sources` (`name`, `url?`). Seed text that came from Wikipedia is
CC BY-SA 4.0: `sources` holds `Wikipedia (CC BY-SA 4.0)` with the licence URL, preceded by a
`Wikipedia` source with the article URL when the scraped file named one; text filled from LaunchBox
adds `LaunchBox Games Database` with its site URL. Text fields have limits (`SYSTEM_INFO_TEXT_LIMITS`,
`SYSTEM_INFO_MODEL_LIMITS`); the import cuts longer text at a word with "…". See the
[system-catalog README](../../packages/system-catalog/README.md#system-museum-seed) for the import
and the licence note. Edits live in `library.db` (§4, `system_info`).

**Personal notes and gallery (FR-MUS-6, FR-MUS-8):** `SystemPersonal` (`packages/shared/src/systems/personal.ts`) is `{ systemId, notes?, gallery[] }`: notes are trimmed, 1 to 20000 characters; the gallery holds up to 50 `{ file, caption? }` items in display order (caption 1 to 200 characters, files unique). Files are named `<uuid>.<ext>` with ext png, jpg, jpeg, webp or gif, up to 20 MiB each, and live in `<dataDir>/museum/<systemId>/`, outside the library database. Adding an image copies it (through a `.tmp` file renamed into place); the original is never referenced afterwards. Saving the record deletes stored files it no longer lists, and `systems.personal.cleanup` does the same for a discarded edit; neither touches `*.tmp` files, and neither deletes anything when the library is unavailable or the stored row no longer validates (the files it may reference are kept).

## 4. Library (`library.db`)

SQLite with WAL, foreign keys on. Migrations via Drizzle Kit; `meta.schema_version`.

**Implemented so far** (`apps/launcher/src/main/library/`): `meta`, `games` and `game_metadata`
since M2b; `game_user_state`, `game_filters`, `collections`, `collection_games` and `games_fts`
since M2c; `game_launch_override` and `launch_log` since M3; `game_media` since M4a; `smart_filters`,
`menus`, `menu_nodes` and `collections.source` since M5a (migration `0005`); `arcade_info` since
M5d (migration `0006`, filled by the importer); `system_info` since the Systems museum (FR-MUS-2, migration `0018`: `system_id` primary key, `entry` JSON text of a `SystemInfo`, `updated_at`; a row replaces the shipped entry as a whole and Reset deletes it); `system_personal` since the museum redesign (FR-MUS-6, FR-MUS-8, migration `0019`: `system_id` primary key, `data` JSON text of a `SystemPersonal`, `updated_at`; an empty record (no notes, no images) deletes the row, and Reset never touches it); the other tables arrive
with the milestones that use them, each as a new migration.
- `better-sqlite3` 13 (N-API prebuilds, so one binary serves Node and Electron), `busy_timeout` 5 s.
- `games.rel_path` is `COLLATE NOCASE` and uses `/` (`! Brazil/Game (Brazil).zip`), so the
  natural key ignores case like Windows does.
- `disc_group` is the set's name without the disc tag (`Saga (USA)`) when loose `Disc 1/2` files
  were collapsed into one game (the row points at the first disc); `null` otherwise.
- New games get `game_metadata.title` from the file name (extension and disc tag removed, tags such
  as `(USA)` kept) and `sort_title` = lowercase title; a scan never changes existing metadata.
- Before a migration the existing file is copied to `backups/library-<ISO>-v<old>.db`. A library
  from a newer app version is refused (`LIBRARY_UNAVAILABLE`) and left untouched.
- A scan matches a vanished row to a new file of the same system by basename and size (moved),
  then by extension, size and mtime (renamed, owner decision 2026-10-21), each only when it is
  the single candidate on both sides. **Relink** does the same by hand: the missing row takes the
  other row's file fields and that row is deleted.
- `games_fts` indexes `game_metadata.title` only (`sort_title` is its lowercase copy), as an
  external-content FTS5 table (`unicode61 remove_diacritics 2`, prefix indexes 2 and 3) kept in
  sync by triggers in the hand-written migration `0002_games_fts.sql`. Search text becomes quoted
  prefix terms (`"zel"*`), so typed characters are never FTS syntax.
- No `game_user_state` row means not favorite, not hidden, no rating, never played. Edited
  metadata fields are added to `locked_fields` (sorted JSON array).
- Every column that references `games` leads an index (migration 0023 added `collection_games`, `launch_log` and `scrape_job_items`): deleting a game cascades by `game_id`, and without one each deleted game scans the whole table (removing 63k missing MAME games took minutes). A schema test enforces it.
- `collections.name` is `COLLATE NOCASE` and unique; `collection_games.position` is dense
  (0..n-1) and only used for the `manual` sort. Drag reorder (`collections.move`, M5c) puts a
  block of games right before an anchor game (or at the end) and renumbers in one transaction, so
  members hidden from the view keep their relative place.
- The `games_system` index from M2b was dropped: the `(system_id, rel_path)` unique index serves
  lookups by system.
- **Smart filters** (FR-LIB-9): `query` is a `SmartFilterQuery` (`packages/shared/src/library/smartFilters.ts`:
  systems, favorite, filters, genre, year range, min players, played/never/within days, sort, limit
  1–10,000) turned into SQL by `smartFilterSql.ts`; missing games never match. Names are unique
  ignoring case (`NAME_TAKEN`). Favorites, Recently played (50) and Most played (50) are created
  once per library at startup, named in the UI language (`meta.smart_filters_seeded`, D10). A
  summary also counts the menus with a node showing the filter (`menus`, for the delete warning).
- **Menus** (FR-MENU-1..3): a save replaces every `menu_nodes` row of that menu in one transaction
  and bumps `menus.revision`; a save from an older `baseRevision` is `CONFLICT` and writes nothing.
  Node ids are unique across all menus: a node id another menu uses is `VALIDATION_FAILED`
  (`details.nodeId`), so copies get new ids (the Menu Editor's "Copy of current" does).
  The first menu created is active; deleting the active one activates the most recently changed
  other one. `source` (`nextlevelos:<file>`) is set for imported menus and collections (D12) and
  null for those made here. While `menus` is empty themes get the generated menu (FR-MENU-3).
- **Resolving a menu for themes** (`main/menus/resolveMenu.ts`): invisible nodes (and subtrees),
  disabled, unknown or empty systems, deleted or empty collections and smart filters, and categories
  left empty are left out. Ids: categories `m:<nodeId>`, references `s:<systemId>`, `c:<id>`,
  `sf:<id>`, filter children `<systemNodeId>:f:<filter>` (only with `filter_tabs`); a reference that
  repeats gets `~2`, `~3`… in document order (`s:snes~2`), which `frontend.games` ignores.
  `menu_nodes.theme_id` is stored but unused until a later milestone (D9).
- **NextLevelOS import** (FR-IMP-1/2, M5d; `main/import/`, `main/library/ImportRepository.ts`):
  a dry run reads the folder (never writes there; `screenscraper.credentials.json` is never
  opened), maps it (§6) and walks the would-be system folders read-only; its `token` hashes every
  read file's name, size and mtime, and the apply refuses a changed folder (`CONFLICT`) or a
  running scan/import (`BUSY`). The apply stages settings (one write and backup, skipped when
  nothing changes) → games in 2,000-entry transactions → collections → a scan of the imported
  systems that only updates rows (`addNew: false`) → menus, emitting `import.progress`. The
  library follows the gamelists: files no system gamelist names are not added (a manual scan
  still adds them). Games match by (system, rel path), then by disc set; an entry without a game
  becomes a missing row (`size 0`, `mtime 0`, D13) that the scan revives by path. A collection
  member no system gamelist names becomes a `collection_only` row: it shows in its collections
  only (system lists, counts, search, smart filters and themes' system views leave it out); a
  later import listing it, or a scan that adds new games (not the import's `addNew: false` scan)
  finding its file, clears the flag (counted as `added`). Collection gamelists that no `menu*.json` opens (old
  copies) are reported (`notInMenu`) and not imported. Re-import (D12): unlocked metadata fields NextLevelOS has, filters (unless
  locked), favorite and hidden take its values; `play_count` = max, `last_played_at` = later;
  the launch override's core/extra args and `arcade_info` are replaced when NextLevelOS has them
  (`profile_id` kept); absent values never clear data here. Imported collections (by `source`)
  get contents, order and sort replaced (`manual`; `title` for an Essentials collection, FR-LIB-8) and keep a name changed here; a name taken by
  a collection made here gets ` (NextLevelOS)`. Imported menus are replaced in place by
  `source` and config.json's menu becomes active.

```mermaid
erDiagram
  games ||--o| game_metadata : has
  games ||--o{ game_filters : tagged
  games ||--o| game_user_state : has
  games ||--o| game_launch_override : has
  games ||--o{ game_media : has
  games ||--o| scrape_status : has
  games ||--o| arcade_info : has
  games ||--o{ collection_games : in
  collections ||--o{ collection_games : contains
  menus ||--o{ menu_nodes : contains
  menu_nodes ||--o{ menu_nodes : parent
  games ||--o{ launch_log : launched
```

| Table | Columns (type) | Notes |
|---|---|---|
| `games` | `id` int PK, `system_id` text, `rel_path` text, `source` text (`local`/`catalog`), `catalog_item_id` text?, `location_id` text?, `size` int, `mtime` int, `missing` bool, `missing_since` text?, `disc_group` text?, `added_at` text, `collection_only` bool (0011) | UNIQUE(`system_id`,`rel_path`) |
| `game_metadata` | `game_id` PK FK, `title`, `sort_title`, `year` int?, `developer`, `publisher`, `genre`, `players`, `description`, `region`, `rating` real?, `locked_fields` json, `updated_at` | `locked_fields` = fields edited by the user; scrapes don't overwrite them |
| `game_filters` | `game_id` FK, `filter` text, `source` text (`own` \| `folder`, default `own`) | PK(`game_id`,`filter`,`source`); values: `official`, `homebrew`, `hack`, `translation`, `prototype`, `unlicensed`, …. `own` = imported or set in Edit details; `folder` (FR-LIB-18, migration `0021`) = worked out from `rel_path` and the `storage.folderFilters` settings, replaced per system in the scan's transaction and for the whole library when the settings' fingerprint differs from `meta.folder_filters` (at start and after a settings save); collection-only games get none. Reads take both, each filter once per game |
| `game_user_state` | `game_id` PK FK, `favorite` bool, `hidden` bool, `user_rating` int?, `play_count` int, `last_played_at` text?, `play_seconds` int, `playability` text? (`works`/`issues`/`broken`, FR-LIB-13, migration 0016), `playability_note` text (`''`), `playability_at` text?, `delete_later` bool (FR-LIB-19, migration 0022: the owner's cleanup mark; the launcher never deletes files) | The Duplicates tab (FR-LIB-19) groups a system's games by `lower(trim(title))` and by `name_key(rel_path)`, a SQLite function registered on the connection (`duplicates.ts`: file name without folder, extension and `(…)`/`[…]` tags, lower-cased; null when nothing is left) |
| `game_launch_override` | `game_id` PK FK, `profile_id` text?, `core` text?, `extra_args` json | Replaces gamelist `core`/`config`/`shader`/`emulator` fields |
| `game_media` | `game_id` FK, `kind` text, `path` text, `size` int, `version` int (since M6b) | PK(`game_id`,`kind`); since M4a every scan rebuilds a system's rows from `media/<kind>/<rom stem>.<ext>` (png > jpg > jpeg > webp > gif; mp4 > webm); a scrape upserts the row of each kind it writes (M6b); `version` = file mtime in ms, carried by `nextlevel://media/<id>/<kind>?v=<version>` so a replaced file is never served from cache (FR-SCR-5); themes read only this |
| `scrape_status` | `game_id` PK FK cascade, `provider` text (`screenscraper`/`launchbox`, FR-SCR-6; `gemini`, FR-SCR-7), `provider_game_id` int?, `status` text (`scraped`/`review`/`notFound`/`failed`), `candidates` int, `error` text?, `scraped_at` text | Since M6b (migration 0007); one row per game, replaced by every scrape; the single-game dialog writes `scraped` (or `failed` when nothing was saved); a batch (M6c) writes `scraped`, `review` (with `candidates`), `notFound` or `failed` (with the error code); `GameDetails.scrape` |
| `scrape_job_items` | PK (`job_id` FK → `scrape_jobs` cascade, `game_id` FK → `games` cascade), `outcome` text (`applied`/`review`/`notFound`/`failed`/`skipped`), `provider` text? (`screenscraper`/`launchbox`; null for skipped), `error` text? (error code of a failed game, or `MEDIA_WRITE`), `handled_at` text; index (`job_id`, `outcome`, `handled_at`); index (`game_id`) since migration 0023 | Since migration 0020 (FR-SCR-8): one row per game a scrape job handled, written with the job's counters in one transaction; `scrape_status` keeps only a game's latest scrape, so per-job results live here. Jobs from before 0020 have no rows for their earlier games |
| `scrape_jobs` | `id` PK autoincrement, `scope` json (`{ systemIds }` or `{ gameIds }`), `rules` json (`BatchRules`: `onlyMissing`, `kinds`, `fields`, `regions`, `launchbox` (absent = off)), `status` text (`running`/`paused`/`finished`/`cancelled`), `cursor_game_id` int?, `total` int, `done` int, `applied` int, `review` int, `not_found` int, `failed` int, `launchbox` int (games LaunchBox wrote to; migration 0013, FR-SCR-6), `paused_reason` text? (`quota`/`network`/`credentials`/`user`/`media`/`error`/`launchbox`/`gemini-quota`/`webTool`), `resume_at` text?, `source` text (`scrape`/`gemini`, migration 0015, FR-SCR-7; Gemini jobs keep `GeminiBatchRules` in `rules`), `created_at`, `updated_at` | Since M6c (migration 0008); saved after every game; games are handled by id after the cursor; at launch the newest `running` job of each source resumes and a `quota` / `gemini-quota` pause waits for `resume_at` (FR-SCR-2, D18) |
| `gemini_answers` | `game_id` PK FK cascade, `answer` json (`GeminiAnswer`: route, checked fields `{ known, value }`, title suggestion, sources, grounded), `asked_at` text | Since migration 0014 (FR-SCR-7); one row per game until the answer is applied or dismissed, so Needs review reopens it without a new request |
| `arcade_info` | `game_id` PK FK, `rom`, `parent`, `driver`, `manufacturer` | MAME data |
| `collections` | `id` PK, `name` UNIQUE, `sort` text (`manual`/`title`/`year`), `source` text? UNIQUE, `created_at`, `sync_id` text? UNIQUE | `source` since M5a (import provenance); `sync_id` since migration 0017 (M10b, D55): the collection's id in settings sync, the same on every PC, given when sync first reads it |
| `collection_games` | `collection_id` FK, `game_id` FK, `position` int | PK(`collection_id`,`game_id`); index (`game_id`) since migration 0023 |
| `gamelist_hidden` | `game_id` PK FK → `games` cascade | Since migration 0024 (FR-LIB-11, US-C15): the games a gamelist Replace hid (`game_user_state.hidden`) because the file didn't list them while their files were present. A later Replace that lists one shows it again and drops its row; a game hidden by the user has no row and stays hidden |
| `smart_filters` | `id` PK (autoincrement), `name` UNIQUE NOCASE, `query` json, `created_at`, `sync_id` text? UNIQUE | `SmartFilterQuery` serialized; `sync_id` as for collections (0017) |
| `menus` | `id` PK, `title`, `active` bool, `revision` int, `source` text? UNIQUE, `created_at`, `updated_at` | at most one active (partial unique index) |
| `menu_nodes` | `id` PK, `menu_id` FK, `parent_id` FK?, `position` int, `type` (`category`/`system`/`collection`/`smartFilter`), `ref_id` text?, `name` text, `display_name`?, `short_name`?, `theme_id`?, `filter_tabs` bool?, `visible` bool | `name` is also the menu-art key (current convention) |
| `launch_log` | `id` PK, `game_id` FK? (set null on delete), `game_title`, `profile_id`, `profile_name`, `argv` json (executable first), `cwd`, `test` bool, `started_at`, `ended_at`?, `exit_code` int?, `error_code` text?, `stderr_tail` text? (last 4 KiB) | keep last 1,000; index (`game_id`) since migration 0023; titles and names are copies so rows outlive renames and deletes; `ended_at` null = still running or the launcher quit first |
| `games_fts` | FTS5(`title`, content=`game_metadata`, content_rowid=`game_id`) | global search; triggers keep it in sync |
| `downloads` | `id` PK (uuidv7), `catalog_item_id`, `version`, `item` json (the `CatalogItem` at queue time), `state` (`queued`/`downloading`/`paused`/`failed`/`done`), `paused_reason`? (`user`/`network`/`offline`), `bytes_done`, `bytes_total`, `error`? (`checksum`/`diskFull`/`network`/`refused`/`write`), `created_at`, `updated_at` | M9e (migration 0009); the queue survives restarts with partial files in `<data>\downloads\<id>\<fileId>.part`; a finished download's row is deleted |
| `catalog_installs` | `game_id` PK FK cascade, `catalog_item_id` UNIQUE, `version`, `files` json (paths relative to the location, `/`-separated: exactly what the installer wrote), `location_id`, `state` (`current`/`update`/`gone`), `on_lapse` (`keep`/`remove`), `installed_at` | M9e; a catalog game is `<location>\<system folder>\<slug>\<filename>` with `rel_path` `<slug>/<filename>` of its first ROM/disc; uninstall deletes only `files`, then the row — or makes it `local` again when a local file is at the same path in another location |
| `meta` | `key` PK, `value` | `schema_version` |

**Deleting:** games are never deleted by a scan, only marked `missing`. Uninstalling a catalog
game deletes its row (cascade) after confirmation.

### Game art kinds

`box-front`, `box-back`, `box-3d`, `cart-front`, `fanart`, `video`, `screenshot-game-play`,
`screenshot-game-title`, `logo-clear`, `marquee` (D16: the NextLevelOS folder names; any other
folder under `media/` is still indexed, but Settings and the scraper offer these). Folder on disk: `<systemDir>/media/<kind>/<romName>.<ext>`
(current convention) or `<central>/<systemId>/<kind>/…`.

### Menu art kinds (theme packs and assets folder)

Unchanged from the current app: `logo/clear|silver|steel`, `background/wallpaper|artwork|photo`,
`video`, `art/hardware`, `system-info`, `pointer`, `sound`. Keyed by menu node `name`.

---

### Settings sync (M10b, FR-SET-5, D55)

The four API documents (`settings`, `menus`, `collections`, `userState`; §5 `sync_documents`)
each hold `{ v: 1, entries: { [key]: { value, updatedAt, deleted? } } }` (`SyncDataSchema`).
Entries merge one by one: the newer `updatedAt` wins, equal stamps take the server's copy;
an entry is never newer than its document's server `updatedAt` (clamped on read, so a PC
whose clock runs ahead can't win every merge); tombstones (`deleted`, value null) are dropped
after 90 days. A change here is stamped now, or 1 ms after the copy it replaces if this PC's
clock is behind; at a PC's first sync its values are stamped 1970, so the account's copy wins.

| Document | Keys → value |
|---|---|
| `settings` | `SYNC_SETTINGS_KEYS` paths (`general.language`, `themes.activeDefault`, `themes.entries`, `themes.sound`, `input`, `scraper.regionPriority`, `scraper.languagePriority`, `scraper.artKinds`, `scraper.fields`, `scraper.gemini.model`, `scraper.gemini.grounding`) → that value. Anything else in a document is never applied; a value this version can't parse is skipped |
| `collections` | `c:<syncId>` → `{ name, sort }`; `m:<syncId>\|<gameKey>` → `{ position }` (a number; games added between others get a position between theirs, a reorder renumbers); `f:<syncId>` → `{ name, query }` (smart filter). A collection or smart filter made on two PCs with the same name (ignoring case) becomes one when the PC's own never synced |
| `userState` | `g:<gameKey>` → `{ favorite, hidden, completed, userRating }` (absent = all off); `p:<deviceKey>\|<gameKey>` → `{ count, seconds, lastPlayedAt }`, written only by that PC. Locally `play_count` / `play_seconds` are the sum over PCs and `last_played_at` the latest; this PC's counter is the total minus the other PCs'. Playability stays per PC |
| `menus` | `menu:<id>` (or `menu:s:<source>` for an imported menu, the same on every PC that imported it) → `{ id (null when imported), title, source, nodes }` with collection and smart filter nodes naming their target by sync id (a node whose target this PC lacks is left out); `active` → the active menu's key |

A game key is `catalog:<itemId>` for a catalog game, else `<systemId>/<relPath>` lowercased with
`/`. State for a game this PC doesn't have stays in the document and is applied when a scan adds
the game; a game found again takes the document's state rather than resetting it.

`<data>\sync.json` (`SyncStoreSchema`): `{ v: 1, userId, lastSync, kinds: { [kind]: { revision, entries, held } } }`:
the merged document per kind, the server revision it was merged with, and the game keys this PC
had then. Another account signing in starts over. Delete synced data (here or on another PC)
keeps only the other PCs' play counters, so this PC's own share stays apart if sync is turned
on again; another PC finding a document cleared after it synced turns sync off instead of
uploading its copy again; Delete synced data waits for a running sync first. The merged copy
is kept right after it is applied, before the write to the API, so a write that fails never
makes applied values (other PCs' plays) look like changes made here; after a write its stamps are
clamped to the server's `updatedAt`, so a PC whose clock runs ahead doesn't keep winning. A value
this PC can't apply (a collection name taken here, a newer version's value) keeps this PC's own
copy in `sync.json` stamped as the account's entry: the account keeps its copy and it is tried
again. Renames go through a temporary name, so names swapped on one PC swap on the others. A
collection or smart filter here whose sync id the account doesn't have takes the account's id for
the same name. Each document syncs on its own: one that fails (or is over 5 MiB, counted in bytes
before anything is applied) doesn't stop the others. A write of this file that fails is logged
and never fails a sync.

## 5. Service database (API)

| Table | Columns | Notes |
|---|---|---|
| `users` | `id` PK, `google_sub` UNIQUE, `email`, `name`, `avatar_url`, `role` (`admin`/`subscriber`), `status` (`active`/`suspended`), `suspended_reason`?, `created_at`, `last_seen_at` | `role=subscriber` is the default; access still needs a subscription |
| `devices` | `id` PK, `user_id` FK, `name`, `platform`, `app_version`, `created_at`, `last_seen_at`, `revoked_at`? | |
| `refresh_tokens` | `id` PK, `device_id` FK, `token_hash` (SHA-256), `expires_at`, `replaced_by`?, `revoked_at`? | rotation + reuse detection |
| `plans` | `id` PK, `slug` UNIQUE, `name`, `device_limit`, `scope_ids` json, `stripe_price_monthly`?, `stripe_price_yearly`?, `price_monthly_amount`?, `price_yearly_amount`?, `currency`?, `archived` bool, `created_at` | seeded: `default` ("Default", 3 devices, no scopes): the plan of every allowed user while billing is off (D21) and the device limit of users with no plan; can't be archived. Amounts (minor units) and currency are read from Stripe when a price id is saved: active, recurring, matching interval, one currency for both. Archived plans keep existing subscribers but can't be bought or granted |
| `subscriptions` | `id` PK, `user_id` FK, `plan_id` FK, `source` (`stripe`/`comp`), `status` (`active`/`past_due`/`canceled`/`expired`), `interval` (`month`/`year`)?, `current_period_end`?, `cancel_at_period_end` bool, `stripe_customer_id`?, `stripe_subscription_id` UNIQUE?, `granted_by` FK?, `note`?, `created_at`, `updated_at` | index `user_id`. The **current** row is the newest that gives access: comp `active` with no end or an end in the future, or Stripe `active`/`past_due`. One access-giving Stripe subscription or comp grant per user (D35). Stripe to ours: `active`/`trialing` → `active`, `past_due` → `past_due`, `canceled` → `canceled`, `unpaid`/`incomplete_expired`/`paused` → `expired`, `incomplete` not stored. Comp: `current_period_end` = the grant's end (null = until revoked); revoke → `canceled` |
| `catalog_scopes` | `id` PK, `slug` UNIQUE, `name`, `description`, `created_at` | e.g. `homebrew-8bit`; plans pick scopes from M8, items use them from M9 (D37) |
| `catalog_items` | `id` PK, `slug` UNIQUE (≤ 60, `^[a-z0-9]+(-[a-z0-9]+)*$`), `title`, `system_id`, `scope_id` FK, `description`, `year`?, `developer`, `publisher`, `genre`, `players`?, `license_id` FK?, `on_lapse` (`keep`/`remove`)? (no default), `status` (`draft`/`published`/`unpublished`), `starter` bool (D46), `published_at`?, `version` int (starts at 1), `created_at`, `updated_at` | index `status`, `system_id`. Publish needs a verified, unexpired license, `on_lapse` and ≥ 1 ready `rom`/`disc` file (C10, D44); a file change on a published item bumps `version` (D41) |
| `catalog_files` | `id` PK, `item_id` FK, `filename` (safe single segment, system extension for `rom`/`disc`), `size`, `sha256`, `storage_key`, `role` (`rom`/`disc`/`extra`), `status` (`pending`/`ready`), `created_at`, `link_url` (FR-CAT-9: the normalized Drive/archive.org link; null for an upload, whose `storage_key` is then empty), `link_state` (`checking`/`failed`/null), `link_error` | index `item_id`. One ready file per filename per item (enforced in code: a new one replaces it). Pending uploads older than 24 h are deleted with their data; pending links stay until the admin retries or removes them |
| `catalog_media` | `item_id` FK, `kind`, `storage_key`, `size`, `sha256`, `version` | PK(`item_id`,`kind`); game art kinds |
| `licenses` | `id` PK, `type` (`author-permission`/`freeware`/`open-source`/`public-domain`/`commercial-license`), `rights_holder`, `contact`, `terms`, `evidence_key`?, `evidence_filename`?, `territories` json?, `starts_at`?, `expires_at`?, `verified_by` FK?, `verified_at`?, `created_at` | one per item; see content policy. Verified only with evidence; replacing it clears verification |
| `downloads` | `id` PK, `user_id`, `device_id`, `file_id`, `item_id` (the file's item, kept after the file is replaced or removed; migration `0004`, M9d), `issued_at`, `ip_hash` (HMAC of the IP, never the IP) | index `issued_at`, `user_id`; rows older than 12 months are deleted (security §5) |
| `audit_log` | `id` PK, `actor_id`? (null: a system action, e.g. a license expiring), `action`, `target_type` (`user`/`device`/`settings`/`plan`/`scope`/`subscription`/`item`), `target_id`, `before` json, `after` json, `at` | append-only |
| `stripe_events` | `id` PK (Stripe event id), `type`, `received_at`, `processed_at`? | webhook idempotency |
| `app_settings` | `key` PK, `value` json | `graceDays` (14, 1–30: never past the 30-day refresh token), `signUpMode` (`open`/`allowList`/`closed`, default `allowList`), `allowList` (lowercased emails), `banner` (≤ 280 chars or null), `minLauncherVersion` (semver or null, default null, M10a: older launchers get `426 UPDATE_REQUIRED`); seeded with these defaults |
| `admin_sessions` | `id` PK, `token_hash` UNIQUE (SHA-256 of the `nl_session` cookie), `user_id` FK, `created_at`, `last_seen_at` | admin console sessions; 8 h idle timeout |
| `sync_documents` | `user_id` → users, `kind` (`settings`/`menus`/`collections`/`userState`), `revision` int (bumped per write; the update matches the base revision), `data` json (≤ 5 MiB; null after Delete synced data, the row and its revision stay), `updated_at` (server time) | PK(`user_id`,`kind`); migrations 0005 + 0006 (M10b, `data` nullable); in the account export (cleared ones left out), removed with the account |

### Entitlement (computed, returned by `/v1/me/entitlement`, cached by the launcher)

```ts
type Entitlement = {
  userId: string;
  role: 'admin' | 'subscriber';
  status: 'active' | 'grace' | 'none' | 'suspended';
  plan: { slug: string; name: string; deviceLimit: number } | null;
  scopes: string[];               // catalog scope slugs
  checkedAt: string;              // server time
  offlineUntil: string;           // checkedAt + grace days, capped at a known end (below)
  subscription?: {                // the current subscription; null/absent when there is none
    source: 'stripe' | 'comp';
    status: 'active' | 'past_due' | 'canceled' | 'expired';
    interval: 'month' | 'year' | null;
    periodEnd: string | null;     // paid-until or grant end; null = grant until revoked
    cancelAtPeriodEnd: boolean;
  } | null;
};
```

Admins always get `status: 'active'` and all scopes. Suspended → `suspended`. Billing off
(FR-SUB-5) → `active` on the Default plan. Billing on: the current subscription decides.
Stripe `past_due` → `grace` (Stripe's retry window, FR-SUB-3); any other current row →
`active` on its plan; no current row → `none` (`plan: null`, no scopes; the launcher shows
Subscribe). `offlineUntil` never passes a known end: the comp grant's end, or the period end
when `cancelAtPeriodEnd` (US-F2).

---

## 6. Import mapping (current NextLevelOS → new)

| Current | New |
|---|---|
| `config.json` `storage[]` | `settings.storage.locations` |
| `config.json` `scanExtensions` | dropped (the catalog's lists were seeded from it) |
| `config.json` `assets`, `themesPath` | `settings.storage.assetsPath`, `themesPath` |
| `config.json` `wsl.*`, `squashfs.exe`, `overlay.*`, `extraction.*` | `hookSetting` (not imported: WSL is dropped; the mount tool is found in `<NextLevel>\tools\` or set in Settings → Emulators, FR-EMU-9) |
| `config.json` `test.mode`, `test.data`, other keys | `dropped` |
| `config.json` `menu` | which imported menu is `active` |
| `launchers.json` key | matched by name, alias, then case/punctuation-insensitive → system id (`unknownSystem`); a system with a gamelist or a menu node is enabled |
| `launchers.json` `rompath` | `%SYSTEMS_BASE_PATH%/<folder>` → `systems[id].folderName` when not the default; an absolute path is `absoluteRompath` |
| `launchers.json` `romext` | added to the catalog's `extensions` (NextLevelOS scanned `scanExtensions` ∪ `romext`) |
| `launchers.json` `command` | runner commands: emulators come from the optional emulators folder (D14: detection adds preset profiles and `defaultProfileId` only for enabled systems without a profile); a system whose default profile runs RetroArch and whose `<RA>\config\<name>.cfg` exists (`<name>`: the command's `-s` value, else the launcher key; config folders below use it too) gets a copy of that profile for it alone, with `-c <that file>` after the core, as its default (`retroarchSystemConfig`; the runner always passed it; a default that already has `-c` is kept); a default MAME or HBMAME profile without `-uimodekey` gets `-uimodekey DEL` before `-skip_gameinfo` (`mameUiModeKey`, in place); non-runner commands are `customCommand` with the text; `emulators`, `gameArt` are `dropped` |
| `menu*.json` | `menus` + `menu_nodes` (`source` `nextlevelos:<file>`); untyped node with children → category; `type:system` → system node (`unknownSystem` dropped); its filter children turn `filter_tabs` on (`favorite` → Favorites tab, nested filters flatten); `type:collection` → collection node, or the system when the name is a launcher key (`noGamelist` dropped); untyped leaf → `untypedEntry`; `theme` → `themeOverride` (D9); `disply` typo accepted as `display` |
| `gamelists/<System>.json` games (name = launcher key; that decides the system) | `games` + `game_metadata` (`genre` or `category` → `genre`; year 1950–2100), `game_filters` (`filter` minus `favorite`, as slugs: `msxdev_2003` → `msxdev-2003`), `game_user_state` (`favorite` filter, `hidden`, `played` string/number/null, `lastPlayedOn` `M/D/YYYY, h:mm:ss AM` local time; `tests` → the playability mark of the last record with status `passed` (Works) or `failed` (Broken), its `notes` and `updatedAt` (else the import time), only where the launcher has no mark yet; PC/CPU/GPU/memory/emulator dropped; `playability`), `game_launch_override` (`core`; `config` → `-c <RA>\config\<config>.cfg`, which replaces the system's `-c` because RetroArch keeps the last one; `alt_game_config` → `--appendconfig <RA>\config\<system>\<alt_game_config>\<rom stem>.cfg`, else `--appendconfig <RA>\config\<system>\<rom stem>.cfg` when that file exists and the system runs RetroArch; `shader` → `--set-shader <RA>\shaders\…` when RetroArch is known, else `retroarchNotFound`), `arcade_info` (`rom`, `parent`, `driver`, `manufacturer`); `emulator` (when the command passes `%emulator%`) and `mame_media` (with `%mame_media%`) → the override's profile: the system's preset profile for that emulator or medium, copied from the preset when missing (with the emulators folder's emulator), only when it isn't the system's default (`perGameProfile`; `presetEmulatorMissing` when the emulator is found nowhere); `launch_args` (when the command passes `%launch_args%`) → the override's extra arguments `-autoboot_delay <delay> -autoboot_command <text>` when the profile the game runs with has an `autobootDelay` (presets keep the delay of the runner's `%COMMANDS%` pair; the text's command-line quoting — `\"`, `&quot;`, doubled `""` — becomes plain quotes; `mameAutoboot`, else `perGameEmulator`); `alt_core` and other `emulator` values → `perGameEmulator`; `squashfs_exe` → `hookSetting`; `updatedAt`/`ai_updated`/`artfolder` → `scrapeInM6`; `./` and `\` normalized, duplicates and `Disc N` entries merged, `folder` entries reported |
| `gamelists/<Collection>.json` (name not a launcher key; or a launcher key the menus open only as a collection whose games all name another launcher's system, e.g. American Laser Games → Singe: that launcher is skipped, `collectionLaunchers`) | `collections` + `collection_games` in file order (games resolved by `system` + `filename`, then disc set; members without a game become missing rows); unknown systems `unknownCollectionSystem`; per-entry launch fields `collectionLaunchFields` |
| non-gamelist / unreadable JSON in `gamelists/` | `notAGamelist` / `invalidFile` |
| `themes.json` | `settings.themes` (`activeDefault`; per built-in theme `art` and `settings` key by key, `gameArt` keys mapped from system name to id; unknown themes `unknownTheme`) |
| `screenscraper.json` | `systems[id].screenscraperId` where it differs from the catalog |
| `scrappers/screenscraper.credentials.json` | never read by the importer (keychain in M6, FR-SCR-3) |

Report reasons are `IMPORT_UNMAPPED_REASONS` / `IMPORT_MAPPED_REASONS` in
`packages/shared/src/import/report.ts`, shown through `import.reason.<code>`.

## LaunchBox index (FR-SCR-6)

`<data>\launchbox\launchbox.db` is a separate, read-only SQLite file built from LaunchBox's
public `Metadata.zip` (never the library database): `games` (`id` = LaunchBox `DatabaseID`,
`name`, `norm` (normalized title), `platform`, `year`, `developer`, `publisher`, `genres`,
`players`, `overview`, `rating` 0–5), `alternates` (`id`, `name`, `norm`), `images` (`id`,
`file_name`, `type`, `region`; only the types NextLevel maps) and `meta` (`builtAt`, `games`).
While refreshing, `Metadata.zip.part` (+ `.part.version` with the server's ETag) and
`launchbox.db.building` sit beside it; the build swaps in when no batch is using the index.

## Gemini website tool files (FR-SCR-7)

`<data>\gemini\jobs\<job id>\` holds the hand-off with `tools/gemini-web`: `request.json`
(`GeminiWebRequest`: `jobId`, `fields`, `language`, `games` with `gameId`, `system`, `title`,
`file`, `known`; never a key), `results.jsonl` (one `{ gameIds, reply }` line per 10 games, the
raw reply; the launcher checks it) and `done.json`. A resumed job keeps `results.jsonl`; other
jobs' folders are removed when a website job starts.
