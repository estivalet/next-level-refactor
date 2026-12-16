# Changelog

All notable changes are recorded here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [SemVer](https://semver.org/) (`0.<milestone>.<patch>` until 1.0).

## [Unreleased]

M10-1 — polish before 1.0.

### Added

- **Library cleanup** (FR-LIB-19, US-C13): the list view shows each game's file under its title;
  a system's **Duplicates** tab lists games you have in more than one version (same title, or
  the same file name without tags such as `(Japan)` or `[T-En by …]`); **Delete later** marks a
  game (details panel or right-click) and lists the marks in its own tab. The launcher never
  deletes files: delete them in Explorer, and the next scan moves them to Missing.
- **Import gamelist** (FR-LIB-11, US-C15): a system's header has **Import gamelist…**, which
  reads an EmulationStation `gamelist.xml` into that system only. A preview shows what the
  import would do before anything is written. Favorites, play history, collections, scraped art
  and the fields you edited are kept, present games are never removed, and
  the library is backed up to the backups folder before each import (the last 3 are kept).
- **Cleanup script** (FR-LIB-20, US-C14): the Delete later tab exports a PowerShell script that
  sends the marked games' files to the Recycle Bin, in every storage location (with a `.cue`'s
  or `.m3u`'s files and the other discs of a set), for you to review and run. Files on drives
  without a Recycle Bin are skipped, never deleted, and Windows asks before deleting anything it
  can't recycle; `-DryRun` only lists what would happen.
- **Collections in game details** (FR-LIB-8, US-C10): the details panel lists the collections a
  game is in; remove it from one with its ×, or add it to more with **Add to collection…**.
- **Remove all missing** (FR-LIB-14, US-C7): the Missing tab of a system, collection or smart
  filter has **Remove all missing…**, which removes every game listed there from the library
  after asking. Only library entries go; files on disk are never touched.
- **Ignore when scanning** (FR-LIB-15, US-D8): each system in Settings → Systems has its own
  list of names (with `*` wildcards, such as `*[v*` or `*updates_dlcs`) and folders (picked with
  **Add folder…**) that a scan skips, so updates and DLC don't show up as games. No system has
  one by default. Games already found are marked missing at the next scan; remove them with
  **Remove from library…**. Nothing on disk changes.
- **Game file location** (FR-LIB-16, US-C9): Edit details shows the full path of the game's file
  as the last field of its Info tab, with **Copy path** and **Open folder**; a missing game shows
  where it was expected.
- **Game totals on the Library home** (FR-LIB-17, US-C11): category and *Not in menu* cards
  show how many games they hold ("3,812 games · 41 items"), through their systems, collections
  and smart filters, each game once; the
  fixed *Collections* card now reads "N collections".
- **Folder filters** (FR-LIB-18, US-C12): folders whose name starts with `!` or `+` become
  filters for the games in them (`! Prototypes` → Prototypes; nested folders add one each), and
  games in no such folder get Official, as NextLevelOS did. A folder named like a filter with its
  own label (`! Hacks`, `! Prototypes`, `! Homebrews`) joins that filter, so Hacks shows once. Settings → Storage → **Folder filters**
  sets the prefixes, the filter outside them and renames (e.g. Homebrews → Homebrew). They are
  worked out from the library's paths, so your library gets them at start and setting changes
  apply at once, with no rescan. Filters you set in Edit details or imported stay as they are;
  folder ones show there read-only. Library migration `0021`.
- **Batch scrape details** (FR-SCR-8, US-C8): the batch line in the Library header names what it
  scrapes and says when a batch carried on from your last session. Click it for a panel with the
  job's progress, rules, current game and every game it handled, filterable by outcome.
- **Theme crash screen** (NFR-REL-2): a theme that crashes shows *Theme stopped working* with
  Restart theme, Switch theme and Back to desktop (the last two only when a locked kiosk allows
  them); your library and settings are untouched. A crashed desktop app shows Reload window in its
  own window, and a crash of the whole shell offers Reload NextLevel. Crashes go to the log.
- **Scan: storage locations not found** (FR-LIB-3): the scan result names each storage location
  whose folder wasn't there ("Not found: Arcade drive (E:\Roms) — is the drive connected?").
- **Catalog folder warning** (FR-CAT-3): Settings → Storage warns when the Catalog folder is,
  is inside or contains one of your ROM folders.
- **Essentials only** (D63): a Library filter for the games in your "… Essentials" collections
  (exports keep it), and an *Essentials collections only* option in Import NextLevelOS.
- **Search within a list** (FR-LIB-10): a *Search Arcade…* box in the Library list header finds
  games in the open system, collection or tab only; the top box still searches everything.
- **Linked catalog files** (FR-CAT-9, ADR-015): in the admin console a catalog file can be a
  Google Drive or archive.org link instead of an upload. The API downloads it once to record its
  size and SHA-256 (nothing is kept); players download it straight from the host, checked as
  usual. **Check again** picks up a file changed at its host as an update. If the host refuses
  (Drive's daily limit), the download pauses until the player resumes it.
- **System Type in the Museum** (FR-MUS-10, US-G4): set each system's **Type** in the Museum editor (first in Overview), including the new
  **Virtual system** for platforms that never existed as hardware, such as AAE or ScummVM. Virtual systems show a **Virtual** badge in the
  Museum list and the Type filter finds them. Your choice stays in this install; **Reset to original** restores the shipped Type.
- **Museum redesign** (FR-MUS-6..9, US-G3): the Museum app has a left menu with **Home** first, a hero header per system,
  and **Save**/**Discard** in a bar pinned to the bottom of the window. Home opens on a welcome over your own museum picture (`system-info\museum.jpg` in the art folder), then the systems you changed
  recently and the ones with your notes. Each system gains your own **Notes**, the last section on the page (kept apart from the entry; Reset never clears them, not even unsaved ones),
  a read-only **Emulators** list just before them (the profiles set up for it, by emulator) and a **Gallery** of your own images, copied into
  `data\museum` and captioned, ordered and removed here; discarding an edit removes images you had just added. Stored images are never
  deleted while the library is unavailable or your saved record cannot be read (a damaged record shows notes and gallery as unavailable and is never saved over), and adding images is refused while kiosk mode is locked.
  The hardware picture comes from the menu art folder.
- **Systems museum** (FR-MUS-1..5, D67, ADR-016): every system has a museum entry (overview,
  story, hardware, models, related systems, top games, sources), seeded from shipped data. The new
  **Museum** app lists every system and edits each field; edits replace the shipped entry and
  **Reset** brings it back; top games can be pinned to a library game. In the PS5 Style theme, press
  **I** (new *info* input action, bindable in Settings → Input) on a focused system, or choose
  **…** next to Explore on the home (Down from the shelf, then Right), to open its museum page and launch owned top
  games. Showcase now prefers the museum description over `system-info` art files. Model photos
  are fetched and cached by the launcher (public https hosts only, 5 MiB each, 200 MiB in all);
  the content security policy is unchanged. Seed text from Wikipedia is CC BY-SA 4.0 and credited
  in Sources with a link to the licence (and to the article when known); LaunchBox text links the
  LaunchBox Games Database. Settings move to schema v3; a file that already binds I to another action keeps its
  binding and leaves *info* unbound.

### Fixed

- **Import gamelist** (FR-LIB-11, US-C15): the dialog now has two separate choices: **Details**
  (Merge keeps the details the file doesn't have, scraped ones included; Replace makes them match
  the file) and **Show only the games in this file**, which hides the games the file doesn't list
  when their files are there (an arcade set's BIOS, device and parent files) and shows them again
  when a later list includes them. Merge with only the listed games keeps scraped descriptions.
  The system's files are checked before the preview and again after Import, so the preview
  counts what is on disk and says how many games the system will show. A new per-system option,
  **Games come only from an imported gamelist** (Settings → Systems, or a checkbox in the dialog),
  keeps scans from adding other games to it.
- Removing missing games (FR-LIB-14) and Import gamelist → Replace no longer freeze the Library
  on large systems: removing 60,000 games took over a minute and now takes about 2 seconds. The
  library gains three indexes on the next start (it is backed up first, as for every update).
- Scan (FR-LIB-3): a game the NextLevelOS import kept only for a collection now joins its system
  when a scan finds its file, so it shows in the system's list, counts and the Relink list. Before,
  such files (e.g. ones moved out of a `! Japan` folder) stayed hidden after every rescan.
- Library home (D61): Back from a system, collection or smart filter returns to where you had
  scrolled instead of the top, and each menu level keeps its own place (a deeper level opens at
  the top).
- Theme tiles and icons (FR-THM-2) — the PS5 Style shelf and game-list icon, and the Console Home
  tiles — use the theme's **Backgrounds** order and never `background/wallpaper`, as the themes
  guide says, so a system's tile and its full-screen wallpaper can be different pictures.
- Theme navigation sounds (FR-THM-1) play on the first move after a few seconds of idling,
  instead of being swallowed while the audio output wakes up. Affects every theme.
- Library dialogs (Edit details and the others) show their fields' borders before you click
  them.
- A portable NextLevel folder copied to another PC gets its own sync device key (D64), so play
  counts from both PCs add up instead of overwriting each other.
- Settings → Sync says "Sign in to sync this PC." when signed out; the Delete synced data
  confirmation says other PCs turn sync off at their next sync unless this PC syncs again first
  (1.0.0-beta.1's notes said "everywhere").
- Kiosk: hidden parts no longer show until the kiosk state loads; an Esc hold ends when the
  window loses focus; the sign-in screen hides Quit when a locked kiosk hides it.
- A zip copy that is offline keeps showing the newer version it found.
- *Backup restored* shows as soon as the restore is done.
- Release workflow: the packaging smoke runs before the draft release is created; the draft is
  titled with the tag, and re-running the workflow replaces a draft's files (a published release
  is left alone).
- The whole-launcher crash screen works with a gamepad (select reloads).
- Delete synced data on a copied portable folder gives it its own device key first (D64).
- Import NextLevelOS: an import must use the same *Essentials collections only* choice as its
  dry run; menu folders are only dropped when that option leaves them empty; an imported
  Essentials collection renamed on a name clash ("… Essentials (NextLevelOS)") counts as Essentials.
- Library counts use the app's language (1.234 in Portuguese), not the system's.
- The daily API backup fails on a read error instead of hanging; `.dockerignore` keeps every
  `.env*` file and `.nextlevel-dev` out of images.

### Changed

- **Collections stay alphabetical** (FR-LIB-8): games you add to a collection go in their
  alphabetical place instead of at the end (games you moved by hand stay where they are), and
  imported "… Essentials" collections are sorted by Title.
- **PS5 Style home** (FR-THM-1): the selected system is named beside its tile — a badge with its
  short name, then its full name from the museum entry (the menu name until it loads). The hero
  moves right and shows *Manufacturer · Year* under the logo instead of the game count, and
  **Games** (with a trophy) and **Favorites** ("None" at 0) sit at the bottom right; a category
  shows **Items**.

## [1.0.0-beta.1] - 2026-11-13

M10 — Release 1.0, first beta: a Windows installer and zip that never touch your `data` and
`Catalog` folders, automatic updates (stable and beta), kiosk mode for cabinets, and settings
sync between your PCs. The service side is ready to host (Docker image, Caddy, daily backups,
Cloudflare R2 for catalog files) but **not deployed**: like 0.9 it runs on your own PC (D56).

- **Builds are not code-signed** (D52): Windows SmartScreen warns the first time — choose
  **More info → Run anyway**.
- **Billing is in Stripe test mode only** and off by default; the real Stripe check (D32) and real
  Google sign-in (D26) are owner checks on the 1.0 checklist.
- Beta first: after at least 48 hours on the beta channel and the release checklist, the same
  build becomes `v1.0.0`.

### Changed

- **Settings → Emulators** is now two panes (FR-EMU-2): the emulators A–Z on the left with a
  **Find emulator** search, profile counts and a ⚠ mark on ones that need attention; the
  selected emulator on the right with its program, a **Filter profiles** search, one
  **Add profile ▾** (From preset… / Blank profile) and its profiles A–Z, shown without the
  "<emulator> –" prefix. Editing a profile opens in the right pane with **← Back**, instead of at
  the top of the page. The squashfs mount tool moved under **Tools** in the left pane.

### Added

- **R2 file store** (M10c, D40, D57): `FILE_STORE=s3` keeps catalog files, art and license
  evidence in an S3-compatible bucket (Cloudflare R2, MinIO), and downloads and art go straight to
  it through presigned URLs (files 10 minutes, art 1 hour). `FILE_STORE=local` stays the default.
  The maintenance job also deletes stored files no catalog row names after 24 hours. **On hold**
  (owner, 2026-11-14): prepared but not in use and never tried against a real bucket; set
  `S3_TEST_ENDPOINT` to run its tests against one.
- **Kiosk mode** (M10b, FR-SET-6, US-D4, D54): Settings → Kiosk turns it on with a PIN of 4 to 8
  digits. At every start NextLevel is locked: the parts you ticked (desktop, Settings, theme
  switcher, Catalog, Account, Quit) are hidden and also refused behind the scenes. Hold Esc or
  Start for 3 seconds to get the PIN pad; it stays unlocked until restart or **Lock now**. Five
  wrong PINs make it wait a minute. Forgot the PIN: put an empty file named `reset-kiosk` next
  to `NextLevel.exe` and start NextLevel.
- **Settings sync** (M10b, FR-SET-5, D55): Settings → Sync keeps your language, theme choices,
  sounds, input mapping, scraper preferences, menus, collections, smart filters, favorites,
  hidden and completed games, ratings, play counts, play time and last played the same on every
  PC where you turn it on (off by default; signed-in subscribers). Changes merge one by one, so
  a rename on one PC and an add on another both survive; play counts and time add up across PCs.
  Folders, emulators, per-system settings, keys and kiosk mode never sync. A game matches by its
  system and path inside its storage location (catalog games by item); state for a game a PC
  doesn't have waits until a scan finds it. **Sync now** and **Delete synced data** (turns sync off
  everywhere at the next sync). The service stores it at `/v1/sync`, included in Download my
  data and removed with the account.
- **Installer and zip** (M10a, D51): `npm run dist -w apps/launcher` builds a per-user Windows
  installer (default folder `C:\NextLevel`, Program Files refused; Start-menu and desktop
  shortcuts) and a zip of the same build. Updating or uninstalling never deletes the `data` and
  `Catalog` folders; a manual uninstall says they were kept. Builds are unsigned for now (D52).
- **Automatic updates** (M10a, NFR-UPD-1, D53): installed copies check GitHub Releases at start
  and every 6 hours (Settings → About → **Check for updates automatically**), download in the
  background and install when NextLevel closes, or now with **Restart to update** (About, or the
  tray button). **Update channel** Stable or Beta (pre-releases); a beta build always follows
  Beta, so testers of `1.0.0-beta.1` get the next beta. Everything the updater writes,
  including the installer's own copy, stays in `data\updates` (D50). A zip copy can't update
  itself: About names a newer release and opens its download page.
- **Minimum launcher version** (M10a): console Settings → **Minimum launcher version**. Older
  launchers get `426 UPDATE_REQUIRED` from the API and show **Update NextLevel to continue**
  (Update now / Restart to update, or the download page for a zip copy); the sign-in is kept.
  The launcher sends `X-NextLevel-Version` on every API call.
- **Third-party licenses** (M10a): Settings → About opens the licenses of every package NextLevel
  ships.
- **Release workflow** (M10a): a `v*` tag builds, publishes a draft GitHub release (pre-release
  for `-` tags) and runs the packaging smoke test (install, upgrade and uninstall keep `data\`
  and `Catalog\`; nothing in `%LOCALAPPDATA%`). Signs when signing secrets exist.
- **Remove from library…** (FR-LIB-14): the game menu offers it when every selected game is
  missing, for example the old file of a game you replaced with a newer version. After a
  confirmation the games leave every list, search, collection and count, with their details and
  play history; files on disk are never touched. Present games can't be removed (use Hide), and
  to keep a game's history on its new file use **Show missing reason… → Relink** instead.
- **Add your own systems** (FR-EMU-11): Settings → Systems → **Add system** creates a system
  the catalog doesn't have yet, such as Nintendo Switch 2, with its name, short name,
  manufacturer, release year, type, description, ROM folder, file extensions, ScreenScraper id,
  LaunchBox platform and emulator profile. It is tagged **Custom**, works like any other system
  (scan, library, menus, emulator profiles, scraping) and can be edited or deleted. It is
  listed in name order with the other systems everywhere (Settings → Systems, an emulator
  profile's systems, scan results).

- **Scan one system from Settings** (FR-LIB-3): every system's editor in Settings → Systems,
  shipped or custom, has **Scan <system>**, which scans just that system instead of all of them.

- **Add to collection…** can make a new collection: type a name in the box and choose
  **New collection “name”** (or press Enter); it is created with the selected games in it
  (FR-LIB-8).

- **Playability mark** (FR-LIB-13, the last item of the dashboard port): every game can be
  marked **Works**, **Minor issues** or **Broken**, with a short note and the date it was set.
  Set it in the game details (pressing the chosen mark again clears it), in **Edit details**
  (mark and note) or from the game menu → **Playability…** for every selected game (notes are
  kept). Smart filters can match marks (or *Not set*), and Export has *Playability* and
  *Playability note* columns. **Settings → Import NextLevelOS** brings each game's `tests` over:
  `passed` → Works, `failed` → Broken, with its notes and date; a mark set here wins.

- **Edit details** has a **Media** tab (look-only): a tile for every art kind of the game, the
  found ones with their image and the missing ones marked "Not found", "N of M found" and
  **Show found only**; a tile opens full size (a video plays). Other art folders the library
  indexed for the game (`manual`, `box-side`…) show too. **‹ ›** step through the games of the
  shown list, and the list follows (off while there are unsaved changes) (FR-LIB-6).
- **System health** (Library home → **Health**): every system with games gets a grade (A–F and
  a 0–100 score) from ROMs found, art (box front, gameplay screenshot, clear logo) and details
  (year, genre, developer, publisher, players, description), sorted worst first (or by name or
  games), optionally only the systems in your menu. Pick a system to see what pulls it down
  ("Missing: Box front · 51"); **Show** opens its games narrowed to those, with a chip that clears
  it, and Back returns to Health (FR-LIB-12).
- **LaunchBox as a second scraper** (FR-SCR-6, `docs/02-design/scraping-guide.md` §5): the
  free LaunchBox Games Database fills what ScreenScraper can't find.
  - Settings → Scraper → *LaunchBox Games Database*: **Download** (about 110 MB, into the data
    folder) / **Refresh**, with progress and Cancel; Settings → Systems → *LaunchBox platform*
    (about 200 systems come filled in).
  - The game menu offers **Scrape from ScreenScraper…** and **Scrape from LaunchBox…**; a
    ScreenScraper search with no match offers **Try LaunchBox**; the dialog offers the download
    when needed and a platform picker for a system without one.
  - Batch scrape: **Then fill from LaunchBox** fills each game's still-missing art and details
    after ScreenScraper (lone match ≥ 90 applied, else Needs review); "· N from LaunchBox".
  - Library migration 0013 (`scrape_jobs.launchbox`).
- **Gemini fills missing details** (FR-SCR-7, `docs/02-design/scraping-guide.md` §6): it
  answers only what it is sure of, and unknown stays empty.
  - Settings → Scraper → *Gemini*: a free AI Studio API key (in the secret store; no billing,
    so it never costs money), **Test Gemini**, the model and **Check answers with Google
    Search**.
  - **Fill details with Gemini…** in the game menu: asks about empty fields, shows "Gemini
    doesn't know", sources and a title suggestion you tick yourself; the answer is kept for
    Needs review.
  - Scrape ▾ → **Fill <system> details with Gemini…**: a batch (10 games per request,
    Review or Auto-update, never the title) beside the scrape batch; the daily limit pauses
    until Google's reset.
  - **Gemini website tool** (`tools/gemini-web`, Python + Selenium + Firefox): the fallback
    with no daily limit; the launcher checks and saves its answers.
  - Library migrations 0014 (`gemini_answers`) and 0015 (`scrape_jobs.source`).

### Changed

- Library home: a **Collections** button next to Health opens the Collections level from
  anywhere in the home, instead of only from the last card of the root (FR-LIB-8, D61).
- Library home → **Collections**: the two identical **+** buttons now read **New collection**
  (folder icon) and **New smart filter** (sparkles icon), matching their cards (FR-LIB-8,
  FR-LIB-9).
- The startup splash has the NextLevelOS look (logo, progress bar, step label) and shows from
  the first paint: the window stays hidden until then, so there is no white flash (S1).
- Playing a game shows a launch screen (box art, title, spinner) over the launcher instead of
  minimizing it, so the Windows desktop no longer shows before the emulator opens (FR-EMU-6).
- The launcher window opens maximized (FR-SHELL-6).
- The Game Library opens on the active menu as cards, one level at a time (Home, Back, breadcrumb,
  grid or list), with **Not in menu** and **Collections** cards; the long system tree is gone
  (D61).
- A system, collection or smart filter opens into three columns: tabs, filters and genres with
  counts on the left; a box-art grid or the list in the middle (remembered per system); details
  with the video, screenshot or box on the right (D62).
- The open scope shows how many games it lists next to its name, and each tab (All, Favorites,
  Recently played…) shows its count. A scan's summary says "found again" instead of "restored",
  and an import's scan no longer reports every imported game as restored.

### Fixed

- Xbox 360 and XBLA games start in Xenia Canary: the profile's new **Pointer files** setting
  (on for `m3u, xbox360` in the Xenia Canary preset) launches the file a game's `.m3u` /
  `.xbox360` names in its first line, as NextLevelOS did. Xbox 360 now scans its top-level
  `.m3u` files (it listed none, so the system had no games and was hidden from the menu), and
  XBLA scans only its top-level `.xbox360` files (FR-EMU-9).
- Find emulators searches three folders deep, so Xenia Canary
  (`xenia\Emulators\Xenia Canary\xenia_canary.exe`) is found, and of several copies of one
  program it sets up the one in a folder named like it (`xemu\xemu.exe` before
  `xemu-chihiro-…`) (FR-EMU-7).
- Singe and American Laser Games start: a `<game>.hypseus` folder runs with
  `-singedir <Singe folder> -script <game>.singe`, and a game image runs its Lua zip
  (`-zlua <game>.zip`), as NextLevelOS did. Before, the folder's script could not find its own
  files (FR-EMU-9).
- WoW Action Max games start: Mattel Captain Power, Sega Video Driver and WoW Action Max get
  their own **Hypseus Singe (shared Lua zip)** profile, which always runs
  `-zlua <system zip> -usealt <game>`. Before, WoW Action Max was given its `<game>.singe` file,
  and the game did not load (FR-EMU-9).
- Settings → Emulators: a profile's edit (pencil) button scrolls up to the editor it opens.
- Every theme offers a **Favorite** filter on a system with favorites, like the other filters
  (logo `logo/clear/Favorite.png`); it appears with the system's first favorite and goes with
  its last (FR-THM-6).
- Menu filters (Official, Homebrew, Hack…) show their own logo, e.g. `logo/clear/Official.png`,
  in every theme instead of repeating the system's; the system logo is the fallback (FR-THM-2).
- Importing NextLevelOS gives each system exactly the games of its gamelist: files on disk that
  no gamelist names are no longer added (a manual scan still adds them), games that only a
  collection names stay in that collection instead of joining the system, and gamelists no menu
  opens (old copies such as `Atari 2600 copy`) are reported and skipped. Library migration 0011.
- Importing NextLevelOS keeps each system's RetroArch settings: a system with
  `<RetroArch>\config\<system>.cfg` gets its own copy of its RetroArch profile that passes
  `-c <that file>`, as NextLevelOS did, and a game's own `config` now replaces the system's
  (`-c`) instead of being appended. A game with its own `<RetroArch>\config\<system>\<game>.cfg`
  gets it appended. Config files follow the name the NextLevelOS launcher passed (Handy Vision
  uses `Nintendo NES`). Run Settings → Import NextLevelOS again to apply it.
- MAME starts with `-uimodekey DEL`, so Delete toggles MAME's UI as in NextLevelOS: the MAME
  presets pass it, and importing NextLevelOS adds it to the imported systems' MAME profiles that
  don't choose a UI key.
- Importing NextLevelOS keeps a game's own emulator (its `emulator`, when the system's command
  passed it) and MAME medium (`mame_media`) as its launch option, setting up that emulator's
  profile when it's missing; a game whose emulator isn't set up or in the emulators folder is
  reported.
- Importing NextLevelOS keeps a game's own MAME autoboot command (`launch_args`): MAME types it
  after the system's delay, as NextLevelOS did, now with its quotes (NextLevelOS's command line
  dropped them, so `MLOAD""INVADERS""` reached MAME as `MLOADINVADERS`).

### Added

- **Laserdisc and VHS** games (FR-EMU-9, `docs/02-design/laserdisc-guide.md`): Daphne, Singe,
  WoW Action Max, Mattel Captain Power, Sega Video Driver, Pioneer LaserActive and VM Labs Nuon.
  - `.wsquashfs` images are **mounted** as a drive while the game runs (WinFsp and
    `mountsquashfs.exe` in `<NextLevel>\tools\`; no WSL, nothing extracted); game writes go to
    `data\squashfs-overlay\`, and every exit, failure or crash releases the drive.
  - A **Hypseus Singe** preset (Singe-style and Daphne profiles) finds each game's `.singe`,
    `.zip` or shared Lua zip and Daphne's `.commands` by name, with no per-game setup.
  - A **Script (.bat/.cmd)** preset runs script games through Windows' `cmd.exe`.
  - Profiles get *squashfs images*, *Game files* rules and an *Arguments file* in Settings →
    Emulators, plus the mount tool's path; new tokens `{gameDir}`, `{entryArgs}`, `{entry}`.
  - Scans accept game folders (`maddog-hd.hypseus`) and skip support files of these systems.
  - To use it: put `mountsquashfs.exe` in `<NextLevel>\tools\`, install WinFsp, run Settings →
    Emulators → *Find emulators in a folder…* (or Import NextLevelOS again), then scan the
    systems.
- **Pong (Coleco Telstar)**: the Coleco Telstar system and its 9 models (Alpha, Classic,
  Colormatic, Colortron, Deluxe, Marksman, Ranger, Regent, Sportsman; new in the system catalog,
  447 systems) find each game as a folder holding its own WinArcadia (`wa.exe`), and the Script
  preset's new **WinArcadia (game folder)** profile runs it from that folder. Catalog scan rule
  `gameFolderFile`. To use it: *Find emulators in a folder…* (or *Add from preset* on an existing
  Script emulator), then scan.
- An **HBMAME** emulator preset (`hbmame.exe`), so HBMAME games can launch; Settings → Emulators
  and Import NextLevelOS find it in the emulators folder.
- **openMSX** (MSX, MSX2, MSX2+, Turbo R, Gradiente), **ColEm** (ColecoVision) and **YAPE**
  (Commodore Plus/4) emulator presets, with NextLevelOS's arguments; openMSX keeps its settings
  in its own folder (`OPENMSX_HOME`).

- **Export…** in a system, collection or smart filter: save its games as a spreadsheet (CSV),
  JSON or an EmulationStation `gamelist.xml`; every game or only the ones shown (tab, filter,
  genre), with the fields you tick (description off by default). The choices are remembered
  (FR-LIB-11).
- **Completed**: mark games completed from the context menu or the details, and a Completed tab;
  importing NextLevelOS turns a game's `completed` tag into the flag (D60). Library migration 0010.
- **Recently played** tab (played games, newest first).
- Settings → General → UI scale (80–175 %) zooms the whole launcher window, text and layout
  together, and is remembered across starts (FR-SET-8).
- Showcase keeps NextLevelOS's spacing between covers at any window height or UI scale: the
  row's slot width and gap follow its height instead of fixed pixels.

## [0.9.0] - 2026-10-30

M9 — Catalog & downloads. Admins publish rights-cleared games with a verified license in the
console; subscribers browse what their plan includes, install them with resumable, checksum-
verified downloads into a Catalog games folder, update and uninstall them; installed games follow
each item's keep/remove rule when it leaves the catalog. A first-run wizard sets up new installs,
the console opens on a dashboard, and the launcher is portable: it writes nothing outside its own
folder. Catalog files are stored on the API machine's disk only (`FILES_DIR`); R2 storage comes
with production deployment in M10. Real Google sign-in (D26) and Stripe test mode (D32) still wait
for the owner's checks.

### Added

- **Catalog admin API (M9b):** catalog items with files, art and one license record each.
  Uploads stream through the API, which computes size and SHA-256 (4 GiB per file; local disk
  storage, `FILES_DIR`). Publishing needs a verified, unexpired license with evidence, an
  `on_lapse` choice and a game file (C10). Replacing a file bumps the item's version. Expired
  licenses unpublish their items automatically; download records are kept 12 months. Every change
  is in the audit log (system actions show as System). Migration `0003`.
- **Subscriber catalog API (M9c):** launchers browse the published items their plan's scopes
  allow (filters by system, genre, text and the Starter set), get item details, and ask for
  download URLs: one signed URL per file, valid 10 minutes, for their own device only, 60 per
  hour; downloads resume with byte ranges. `POST /v1/catalog/status` tells the launcher which
  installed items are current, have an update, or left the catalog (with the item's on_lapse
  rule). Logs show the files route's pattern, never a token or download URL.
- **Console Catalog (M9d):** a Catalog page (search, status and scope filters; title, system,
  scope, license state, status, version) and an item editor with Metadata, Files (upload with
  progress, then the size and SHA-256 the API computed; Replace and Remove ask first on a
  published item), Art (one image or video per kind), License (the record, evidence upload,
  Mark verified once evidence is there; saving a new license on a published item warns it
  unpublishes it) and Publish (On lapse Keep/Remove with no default, Starter set, every blocker
  named, Publish/Unpublish). File names a system can't use are explained before uploading.
- **Console Dashboard (M9d, D49):** the console opens on a dashboard: active subscribers
  (paying · complimentary), MRR per currency, downloads in the last 7 days, a downloads-per-day
  chart for 30 days (with a table view), the top 10 items, the 10 latest sign-ups and failed
  payments (`GET /v1/admin/stats`). Download records now keep their item (migration `0004`).
- **Launcher catalog downloads and installs (M9e):** the launcher installs catalog games
  through a download queue that survives restarts. Downloads run one at a time, resume from
  their partial files, ask again once when a link has expired, pause when the network drops and
  continue when it's back, and check every file's size and SHA-256 before installing. Games go
  to the **Catalog games** folder (Settings → Storage; by default `Catalog` inside the
  NextLevel folder; changing it affects new installs only), with their metadata and art.
  Uninstall deletes only the files the catalog installed and asks first for a favorite or a
  game in a collection. After each online sign-in check, installed games whose items left the
  catalog follow the item's rule: kept and marked, or removed with a notice.
- **Catalog app (M9f):** a desktop Catalog app with Browse (Starter set, New and one row per
  system; search, system and genre filters; keyboard and gamepad), item details with the license
  credit, Install / Update / Play / Uninstall, an Installed tab that works offline, and a Downloads
  tab with pause, resume, retry and cancel. Games removed because they left the catalog are listed
  in a notice. The taskbar tray shows running downloads (count and overall %); a click opens the
  Downloads tab.
- **First-run wizard (M9g, D48):** a new install walks through systems (popular ones ticked), game
  folders with a scan, emulators (Locate executable… and the official site; nothing is
  installed for you), where NextLevel starts, and Done. Skipping everything lands in the Catalog
  on its Starter set. Existing installs never see it; Settings → General → Run setup again shows
  it at the next start. Play on a game whose system has no emulator offers Locate emulator… and
  the official site, then plays.

### Changed

- **Portable launcher (D50, M9a):** everything the launcher writes lives in its own folder —
  `data\` next to `NextLevel.exe` (development: `.nextlevel-dev\` in the repo): settings,
  library, secrets, logs, the Chromium profile, crash dumps and temp files. The first start moves
  an older `%APPDATA%\NextLevel` folder in (size-checked, then deleted; on a failure nothing changes
  and a dialog says so). A NextLevel folder moved to another drive letter or PC keeps its paths
  (settings paths inside it follow, after a backup); on another PC the encrypted secrets can't
  be read, so you sign in again. A folder the launcher can't write (e.g. under Program Files)
  shows a dialog instead of starting.

### Fixed

- API: a URL refused by the router keeps its status (414 for a too-long parameter), is logged
  and carries the security headers; sign-in's token pruning uses an index on
  `refresh_tokens.expires_at` (migration `0002`); plan subscriber counts count active users once.
- Billing: a subscription deleted in Stripe is logged and its event stored instead of retried
  for days; late events for a deleted account are ignored; a second paying subscription for one
  user is logged; deleting an account whose subscription Stripe already cancelled succeeds; grant
  notes leave the audit log with the account. The billing stub's Pay page says when the webhook
  failed.
- Launcher Subscribe screen: errors from "I've already paid" and "Choose another plan" are shown;
  a wait that times out says the payment wasn't seen yet; a browser that won't open is explained;
  pending buttons keep focus (gamepad); no "Choose a plan" flash when subscriptions aren't open;
  no browser opens if you sign out while Checkout is being prepared.
- Admin console: Grant explains when no plan can be granted, keeps the dialog open while the
  grant is sent, refuses past dates in the picker and clears an old revoke error; focus returns
  to Grant after a revoke; the plan editor keeps typed edits across refreshes, shows a price
  refusal under the price that was sent and says why Save is disabled; scope rows show errors
  under the field they name and "Saved."; no Delete account on a deleted (tombstone) user.

### Docs

- Catalog guide (players and admins), the takedown runbook as built, `FILES_DIR` backups, where the
  C8–C10 tests live, and a release check from a packaged portable build.
- Registering a Stripe webhook endpoint for staging/production (events and API version).
- M9 catalog plan (`docs/superpowers/plans/2026-10-28-m9-catalog.md`).

## [0.8.0] - 2026-10-27

Never tagged on its own: these changes first shipped in 0.9.0. The real Stripe test-mode check
(D32) that held the tag moved to the 1.0 release checklist.

M8 — Subscriptions, in **Stripe test mode only** (D31): plans with monthly/yearly prices, the
launcher's Subscribe screen with Stripe Checkout, the Customer Portal for billing, webhooks that
keep access in step with Stripe, complimentary grants, and — before anyone is charged —
Download my data and Delete account. Billing is switched by `BILLING_ENABLED`; with it off
(the default) everyone allowed stays on the Default plan as in 0.7. `BILLING_STUB=1` runs the
whole flow without a Stripe account. Live keys, Stripe Tax and the compliance checklist are M10.
Guide: `docs/02-design/accounts-guide.md`; setup: `docs/05-operations/environment-setup.md`.

### Added

- Billing contracts and data (M8a): plans with Stripe prices, catalog scopes, subscriptions,
  `stripe_events` (migration `0001_billing`). Admin API for plans, scopes and complimentary grants
  (audited); public `GET /v1/plans`. With `BILLING_ENABLED=true` access follows the current
  subscription (payment failed → grace; offline access stops at a grant's end); the device limit
  comes from the plan.
- Billing provider (M8b): Stripe Checkout and Customer Portal (ADR-009 accepted), or the
  `BILLING_STUB=1` fake with signed webhooks. `POST /v1/me/billing/checkout` and `/portal` (one
  payable checkout per user), a return page in English and Portuguese, and
  `POST /v1/webhooks/stripe` (signature checked, idempotent, state re-read from Stripe).
- Launcher (M8c): Subscribe screen (Monthly/Yearly, plan cards, waiting for the payment, unlocks
  without a restart), Account billing line and **Manage billing**.
- Admin console (M8d): Plans and Catalog scopes pages, the Subscription panel with complimentary
  grants and revoke, Users filters by access and plan.
- Download my data and Delete account (M8e, D36) in the launcher's Account app and the admin
  console: Stripe is cancelled first (nothing is deleted if it can't be), audit entries lose the
  email, former admins are kept as anonymous tombstones.

### Changed

- The Users list's Plan column shows each user's real plan (it said "Default" for everyone).
- `BILLING_ENABLED=true` is accepted (M7 refused it); new `BILLING_STUB`, `STRIPE_SECRET_KEY`,
  `STRIPE_WEBHOOK_SECRET`.

## [0.7.0] - 2026-10-25

M7 — Accounts: only allowed accounts reach the launcher. Google sign-in in the system browser,
14 days of offline play, devices you can see and revoke, and an admin console for users,
settings and the audit log. Billing is off until M8 (everyone allowed is on the Default plan).
User guide: `docs/02-design/accounts-guide.md`.

**Not yet verified:** sign-in with a real Google account. Automated tests and CI use the
`AUTH_STUB=1` sign-in stub; the owner's check with real Google clients (D26) is still to come.
The offline grace can be set from 1 to 30 days (a sign-in lasts 30 days). The admin console's
end-to-end test needs Chromium (`npx playwright install chromium`).

### Added

- `apps/api` (M7a): Fastify + Drizzle over SQLite, run by Node 24 from TypeScript. Env checked at
  start, one error envelope with request ids, OpenAPI at `/v1/openapi.json`, health check.
- Launcher sign-in on the API: Google (or the `AUTH_STUB=1` personas) code exchange with PKCE,
  access tokens (15 min) and rotating refresh tokens (30 days, reuse revokes the device), sign-up
  mode (allow-list by default), bootstrap admins from `ADMIN_EMAILS`, the Default plan while
  billing is off, a 3-device limit with "remove one to continue", `/v1/me` and devices, rate
  limits. `npm run dev` now starts the API, the admin console and the launcher together.
- Launcher sign-in (M7b): Sign in with Google in the system browser (PKCE + loopback), the
  session in the Windows credential store, an hourly entitlement check, 14 days offline with an
  Offline indicator, "Connect to the internet to continue" after that (library untouched),
  suspended and not-authorized screens, "remove a device to continue", the maintenance banner,
  and the **Account** app (profile, plan, devices with Revoke, Refresh, Sign out).
- Admin console v0 (M7c, `apps/admin`): Google sign-in for admins (cookie session, CSRF,
  8 h idle), **Users** (search, filter, detail with role, Suspend with a reason, Unsuspend,
  devices with Revoke, audit trail), **Settings** (offline grace days, who can sign in,
  allow-list, maintenance banner) and the **Audit log**; English and Portuguese. Every admin
  change is recorded with who, what, when and before/after.

### Fixed

- Batch scrape: the summary says "1 game" in the singular; done never shows above the total;
  Pause and Cancel read "Pausing…" / "Cancelling…" until the current game finishes; after Start
  the keyboard is on Pause, after Close back on Scrape ▾; **Show Needs review** opens the
  batch's system.
- Art downloads running at the same time no longer fail when one removes the shared temp folder.
- Candidate thumbnails are served only when the bytes are an image, with the type the bytes show.
- Choosing a ScreenScraper system for an unknown system id is refused.

## [0.6.0] - 2026-10-25

M6 — Scraping & media: ScreenScraper art and details for one game with a preview, or a whole
system in a resumable background batch; art written where NextLevelOS finds it and shown at
once. User guide: `docs/02-design/scraping-guide.md`.

### Added
- M6a scraper core (FR-SCR-3, US-D6): **Settings → Scraper** keeps the ScreenScraper account and
  the developer id/password (D15) in the Windows credential store (`secrets.bin`, encrypted with
  Electron `safeStorage`), never in settings, backups or logs; **Test** shows the account and
  today's request count. The same page orders regions and languages and picks the art kinds and
  fields a batch scrape fills. Under the hood: a TypeScript ScreenScraper client ported from
  NextLevelOS (title matching, hash identify, metadata, art selection) with quota limits and a
  response cache.
- M6b single-game scrape (FR-SCR-1, FR-SCR-4, FR-SCR-5, US-C5): **Scrape…** in the Library's
  game menu finds the game on ScreenScraper (by ROM hash, then by title), previews its art
  and fields against what the game has, and applies the ticked ones. Art is written where
  NextLevelOS looks for it (`media/<kind>/<rom stem>`, PNG / JPEG fanart / MP4, D17) and
  shows at once in the Library and the themes; fields you edited stay yours unless you tick
  them (D19). The details panel shows the box art and when the game was last scraped.
- M6c media location and batch engine (FR-SCR-2, FR-SCR-4): **Settings → Storage → Where
  scraped art goes** — next to the ROMs (default) or one central folder, which the scan reads
  first. A batch scrape engine fills a system or a selection one game at a time: it applies a
  game only on an exact hash match or a single close candidate and marks the rest for review
  (D18), never touches fields you edited, pauses when the daily quota runs out (resuming on
  its own) or the network or credentials fail, and picks up where it left off after a
  restart.
- M6d batch scrape in the Library (FR-SCR-2, US-C6): **Scrape ▾** next to Scan ▾ (a system, or
  the selected games) with a rules dialog from your Settings → Scraper defaults; progress,
  Pause / Resume / Cancel and the reason for a pause in the header; a finished summary with
  **Show Needs review**, a new Filter entry listing the games a batch couldn't match on its
  own, with a count in the status bar.

### Changed
- Game art kinds follow the NextLevelOS folder names (D16): `box-3d`, `cart-front` and
  `screenshot-game-title` are offered, `screenshot-select` is gone. Settings move to schema
  version 2; saved theme game-art lists are renamed on load (the next save backs up the old
  file).

## [0.5.0] - 2026-10-24

M5 — Menus, collections & import: menus as user data with a visual Menu Editor and live
preview, smart filters and collection editing in the Library, and an importer that brings a
NextLevelOS setup over with a dry run first.

### Added
- M5a menus core (FR-MENU-1..3, FR-LIB-9, US-D5): menus are stored in the library and themes show
  the active one; until a menu is saved they keep the generated menu. Menu nodes can be
  categories, systems, collections and smart filters; what can't open (hidden, disabled, empty or
  deleted) is left out. Smart filters are saved game queries; Favorites, Recently played and Most
  played are created on first start. An open theme reloads its menu when a menu, collection or
  smart filter changes or a scan finishes, and stays on the same entry. The Menu Editor arrives in
  M5b.
- M5b Menu Editor (FR-MENU-1..4, US-D5): a new desktop app to keep several menus with one active,
  edit the tree (drag and drop, keyboard moves, rename, search, undo), point entries at systems,
  collections and smart filters, and see what isn't in the menu yet (nothing is added on its own).
  Entries that can't show are greyed with the reason. Preview shows the unsaved menu in the
  current theme. A save over a newer version asks to reload.
- M5c smart filters and collections in the Library (FR-LIB-8, FR-LIB-9): a Smart filters list
  with counts, a dialog to create and edit them over every field, and delete that says which
  menus lose the entry. Collections in manual order reorder by dragging rows (a selection moves
  together) and gain **Add games…**, a search picker across systems.
- HyperSpin letter jumps and the HyperSpin/Showcase settled game stay fast on 10k-game lists.
- Open themes now also reload the menu when a game change makes a menu entry appear or go away
  (e.g. the first favorite brings in Favorites), when a system is turned on or off, and when a
  collection is created.
- M5d Import NextLevelOS (FR-IMP-1/2, US-B3) in Settings → Data: choose the NextLevelOS
  `public\data` folder (and, optionally, an emulators folder: found emulators are added for
  systems without one), run a dry run that reports what maps, what doesn't and why, then import
  with progress per stage. Storage, systems (folders, extensions, ScreenScraper ids), theme
  options, games with metadata, favorites, hidden, filters, play history, per-game core and
  RetroArch options, arcade info, collections and menus come over; games whose files aren't
  found are kept as missing and come back when a scan finds them. Importing again updates what
  the last import brought and never duplicates; collections and menus made here are left alone.
  The NextLevelOS folder is only read.
- Settings → Systems: a ScreenScraper system id override per system.

### Changed
- Scans search group folders whose name starts with `!`, `+` or `#` (`! Hacks/! Hacks-SMW/…`) up
  to 10 levels deep; other sub-folders are still searched one level deep.
- The theme art lists in Settings refresh when the art or theme packs folder changes.

## [0.4.0] - 2026-10-22

M4 — Themes: the fullscreen front-end with the six themes on one engine, gamepad and keyboard
input (remappable), theme options and sounds in Settings, theme packs with art coverage, and
starting straight into a theme. User guide: [docs/02-design/themes-guide.md](docs/02-design/themes-guide.md).

### Added
- M4a themes engine (FR-THM-2, FR-THM-3, FR-THM-6, ADR-010): `packages/themes` holds the engine
  ported from NextLevelOS (navigation, levels, art paths, pack merge, coverage) behind a
  `ThemeHost` interface; the launcher implements it over IPC. Themes arrive in M4b.
- A game media index: every scan records `media/<kind>/<rom>.<ext>` files per game, and
  `nextlevel://` serves indexed media and theme art (pack before the shared art folder) with
  ranged requests, never outside the configured folders.
- The front-end reads a generated menu (manufacturer → system → filters, then collections) and
  whole game levels in one call each.
- Settings → Storage gets the art folder and the theme packs folder; Settings → Input maps every
  action to keys and gamepad buttons (press to bind, View+Start style chords, duplicate check,
  reset, repeat delay and rate). Held directions repeat after 400 ms at 10 per second by default.
- M4b front-end mode with Big Box (FR-THM-1, FR-THM-3, FR-THM-5, US-C1, US-C2): the theme runs
  fullscreen above the desktop. M or View+Start goes to the desktop and the taskbar's Front-end
  button (or Start → Front-end) comes back to the same place; back at the top, or Start, opens the
  theme menu (Desktop · Resume). Big Box shows logo plates for menus and box art for games, with
  All · Favorites · Hidden tabs, search, favorite and hide, and a key help that shows your own
  keys and buttons. Mouse: click to focus, double-click to open or play, wheel to move.
- Play from the front-end: input pauses while the game runs and comes back on the same game; a
  failure shows the reason and Fix in Settings, also from a gamepad.
- The launcher starts in the last theme (Big Box the first time), a chosen theme or the desktop
  (Settings → General → Start in); it starts on the desktop while the library has no games.
  Settings → Themes lists the themes and the one in use.
- M4c themes (FR-THM-1): Big Box List (Big Box menus with a split game list), Console Home (light
  home tiles and a tabbed game grid) and PS5 Style (category tabs, icon shelf, dark game grid),
  each with the All · Favorites · Hidden tabs, search, favorite and hide on keys and buttons.
- The theme switcher: T (or Switch theme in the theme menu) picks another theme and opens it on
  the same level with the same game focused; it is also the theme the launcher starts in next.
- LT/RT (PageUp/PageDown) jump a page through game lists.
- HyperSpin Classic (FR-THM-1): a curved logo wheel with a pointer and an animated stage of logo,
  video and box art; left/right and LT/RT jump by letter, R3 (R) picks a random game, LB/RB step
  through the filters. Its wheel shape and filter layout are theme options.
- Showcase (FR-THM-1): big system tiles with a description from `system-info/<name>.json`, and a
  cover strip under the focused game's details, last-played time and video. A system's filters
  are game-list tabs (opening on Official) unless the theme option puts them in the menu.
- Theme options in Settings (FR-THM-4): Settings → Themes → Options opens a page per theme for
  its logo style, background order, video backgrounds, background zoom, game background order,
  game art per system, filters in the menu and HyperSpin's wheels, each showing its default (or
  the pack's) with Use default and Reset to defaults; an open theme follows a save at once.
- Settings → General → Theme sounds: on/off and volume for every theme's navigation sounds.
- Theme pack coverage (FR-THM-2): each theme card in Settings → Themes shows `No pack` or `Art NN%`;
  its panel lists the art each pack covers and misses, the pack's warnings, Preview without
  fallback for this session, and Rescan art.

### Changed
- The Library no longer shows a failure for a game started from the front-end; the front-end
  shows it.

## [0.3.0] - 2026-10-21

M3 — Launching: emulators, profiles and presets, Test launch, Play from the Library, per-game
launch options and the launch log.

### Added
- M3a launching engine (FR-EMU-2..5, FR-EMU-7, FR-EMU-8, ADR-004): emulators and launch profiles
  live in settings. Argument templates use a fixed token set (`{rom}`, `{romDir}`, `{core}`,
  `{extraArgs}`, …), are checked on save, and render to an argv array that's spawned without a
  shell. The profile comes from the game's override, then the system default, then the first
  profile for the system. The ROM is looked up on the game's own storage location first.
- Emulator presets for RetroArch (one profile per core), MAME (one per system) and Dolphin, PCSX2,
  DuckStation, PPSSPP, Cemu, Ryujinx, Azahar, xemu, Xenia Canary, DOSBox, ScummVM and Flycast,
  ported from the NextLevelOS runner. A snapshot test pins each preset's argv.
- Settings → Emulators: add an emulator from a preset (you only choose the program) or as Custom,
  find emulators in a folder, add more preset profiles, and edit profiles. The editor has token
  autocomplete, names unknown tokens, shows a live command preview, and has a Test launch with
  the exit code and stderr; a failure names the path and the reason (for example a missing working
  folder). Settings → Systems sets a system's emulator profile.
- `.zip`/`.7z` games are extracted to a temp folder for profiles that can't read archives, using
  the bundled 7-Zip (ADR-014). The folder is removed after the emulator exits; start-up removes
  folders left by an earlier run.
- Every launch, including Test launches, is recorded in a launch log (newest 1,000) with its
  command, exit code and the last 4 KiB of stderr.
- M3b Play from the Library (FR-EMU-6, US-C2): the Play button, Play in the game menu, Enter or
  double-click. The launcher minimizes while the game runs, says "Playing <title>…", and comes
  back to the same game, with its play count. If the game doesn't start (or quits with an error
  within 10 seconds), a dialog says why, shows the emulator's output and has **Fix in Settings**,
  which opens the setting to change.
- Launch options per game (FR-EMU-4): another profile, a core and extra arguments, or back to the
  system default.
- Settings → Data & logs shows the launch log (FR-EMU-10); a row opens to the command line and
  the emulator's output.

### Changed
- The standalone emulator presets pass a game's extra arguments (`{extraArgs}`) first. Profiles
  you already added keep their arguments; Launch options says when a profile has no
  `{extraArgs}`.

## [0.2.0] - 2026-10-21

M2 — Library core: system catalog, storage, background scan and the Game Library app.

### Added
- M2a system catalog (FR-EMU-1): all 438 NextLevelOS systems with permanent ids, default folder
  names, extensions (ES-DE v3.5.0 where names match — MIT, see `packages/system-catalog/NOTICE.md`
  — else NextLevelOS data) and ScreenScraper ids; regenerated by a seed script, never hand-edited.
- Settings → Storage (FR-LIB-1): add, rename, reorder and remove storage locations; duplicate or
  relative paths are rejected.
- Settings → Systems (FR-EMU-1, FR-LIB-2): searchable, virtualized list of every system; enable
  systems and override a system's ROM folder name and extensions.
- M2b library (FR-LIB-1, FR-LIB-4, NFR-REL-1): games live in `library.db` (SQLite, WAL), created
  and migrated at start-up with a backup of the old file first; a library from a newer version is
  refused instead of overwritten. If it can't be opened the app still starts and says so.
- Scan for games in Settings → Storage (FR-LIB-3, FR-LIB-5): runs in a background worker with
  progress and Cancel; finds new, moved (renamed, same size) and missing games across storage
  locations, first location wins; `.cue`/`.m3u` sets and loose `Disc 1/2` files count as one game.
  Missing files are flagged, never deleted, and come back when the drive is reconnected. Systems
  with games that you never set are turned on; systems you switched off are left alone.
- Settings drafts keep unsaved edits when the settings change underneath them (a scan, a
  conflict reload) instead of discarding them.
- M2c Game Library app (FR-LIB-6..8, FR-LIB-10, NFR-PERF-2/3), in the NextLevelOS look:
  - Systems grouped by manufacturer with game counts, and collections, in a virtualized tree; a
    virtualized game list that loads only the pages on screen; a details panel.
  - Missing games are greyed and name the path where the file was expected.
  - Filter All / Favorites / Hidden / Missing and sort by title, year, rating or recently added.
    Hidden games show only under Hidden and are left out of global search.
  - Global search across all systems (SQLite FTS5): about 50 ms for 200k games.
  - Favorite, hide (also for several selected games) and rate 1–5 stars.
  - Edit details (title, year, developer, publisher, genre, players, description, region,
    filters). Edited fields are locked, so a later scrape keeps them.
  - Collections: create, rename, delete, add games from any system, remove, order by hand or by
    title or year.
  - Scan ▾ scans all systems or the one shown, with progress and Cancel.
  - Relink a missing game to the file it was renamed or moved to; it keeps its details,
    favorite and collections.
- A scan now also recognises a renamed file (same extension, size and modified time), so
  `Game.zip` → `Game (USA).zip` keeps the game's details.

### Fixed
- Settings → Storage: a scan that fails to start now says why, and scan results show each
  system's total missing games, not only the ones that went missing in that scan.
- An unreadable system folder (for example access denied) is now logged instead of looking
  empty.

## [0.1.0] - 2026-10-21

M1 — Shell: desktop shell and settings.

### Added
- M1b settings (FR-SET-1..4, FR-SET-7, US-D3): `settings.json` validated by one shared Zod schema,
  atomic saves (NFR-REL-1) with the newest 10 backups, stale saves rejected (`CONFLICT`),
  restore with a backup of the current state first, export/import with validation, and a recovery
  screen (restore latest backup / reset to defaults) when the file can't be used.
- Settings app: schema-driven General section (language, start with Windows) with field-level
  validation and a Save/Discard bar; Backups (what changed, restore, export, import); Data & logs
  (paths and open folder). Boot splash while settings load.
- Portuguese (pt-BR) translation, switching live (NFR-I18N-1); a test keeps both locales in sync.
- File logging with electron-log in `<data>/logs`.
- M1a desktop shell (FR-SHELL-1..5, proposed): desktop icons, movable/resizable windows kept
  inside the desktop, minimize/maximize/close, a dock-style taskbar with a clock, and a Start menu
  with app search and Quit (`app.quit` IPC channel). Look follows the current NextLevelOS shell.
- Settings app skeleton with an About section (version via TanStack Query).
- Hardening (NFR-SEC-1): no remote navigation in app windows (https links open in the system
  browser), CSP per the security doc, extra IPC arguments and unknown channels rejected, renderer
  and themes/ui import guards built from Node's full built-in list.

## [0.0.0] - 2026-10-21

M0 — Foundations.

### Added
- M0 foundations (NFR-MAINT-1): npm-workspaces monorepo (`apps/launcher`, `apps/api` and
  `apps/admin` stubs, `packages/shared`, `system-catalog`, `themes`, `ui`, `config`); strict
  TypeScript with project references; ESLint (incl. package boundary rules), Prettier, Vitest.
- Shared `Result`, `AppError` and the typed IPC contract with its first channel, `app.version`.
- Launcher: Electron window built with electron-vite, sandboxed renderer, typed
  `window.nextlevel` bridge, Zod-validated IPC router, i18n "Hello" screen showing the version.
- Playwright Electron smoke test and a GitHub Actions workflow on `windows-latest`.
- Project documentation: vision, requirements, user stories, roadmap, glossary, information
  architecture, screen specs, architecture, data model, API/IPC spec, coding standards, ADR-001…013,
  test strategy, release checklist, environment setup, deployment & operations, security & privacy,
  content policy, optional series plan, CLAUDE.md / AGENTS.md.

### Changed
- Node 24 LTS is the baseline (was 22) for the launcher tooling and the API.
