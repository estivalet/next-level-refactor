# 02 — Product requirements (PRD)

Authoritative list of what v1 must do. Priorities: **M** = must for v1, **S** = should, **C** = could.
Each requirement has a stable ID; stories in [03-user-stories.md](03-user-stories.md) and tests
reference these IDs. Schemas live in [data-model.md](../03-architecture/data-model.md), not here.

## 1. Accounts & access (`FR-AUTH`)

| ID | Requirement | P |
|---|---|---|
| FR-AUTH-1 | Users sign in with Google. No passwords are stored by the service. | M |
| FR-AUTH-2 | The launcher signs in through the system browser (not an embedded web view) and receives a session from the API. | M |
| FR-AUTH-3 | Two roles: `admin` and `subscriber`. A user without an active or in-grace subscription may sign in but only sees the subscribe screen. | M |
| FR-AUTH-4 | Admins are designated in the admin console or by an environment allow-list at first boot (bootstrap admin). An `ADMIN_EMAILS` address becomes admin when its account is created; a later demotion in the console sticks. | M |
| FR-AUTH-5 | The launcher works offline for up to the grace period (default 14 days, admin-configurable) after its last successful entitlement check. After that it shows the sign-in screen; local data is untouched. | M |
| FR-AUTH-6 | Users can sign out; sign-out removes tokens from the device and leaves the local library intact. | M |
| FR-AUTH-7 | An admin can suspend a user; the suspension takes effect at the launcher's next entitlement check (at most 1 hour while online). | M |
| FR-AUTH-8 | A user can be signed in on up to N devices (default 3, per plan). Users can see and revoke their devices. | S |

## 2. Subscriptions & billing (`FR-SUB`)

| ID | Requirement | P |
|---|---|---|
| FR-SUB-1 | Plans have a name, monthly/yearly price, device limit and catalog scopes. Admins manage plans. | M |
| FR-SUB-2 | Subscribing, changing plan, cancelling and updating payment details happen in a hosted payment page (Stripe Checkout / Customer Portal). The service never sees card numbers. | M |
| FR-SUB-3 | Subscription state is driven by payment-provider webhooks: `active`, `past_due`, `canceled`, `expired`. `past_due` keeps access for the provider's retry window. | M |
| FR-SUB-4 | Admins can grant a complimentary subscription (for testers, reviewers, demos). | M |
| FR-SUB-5 | Billing can be switched off entirely (development and early milestones): every signed-in allow-listed user is treated as subscribed to a default plan. | M |

## 3. Library & ROM sources (`FR-LIB`)

| ID | Requirement | P |
|---|---|---|
| FR-LIB-1 | Users add **storage locations** (base folders) with a priority. Systems' ROM folders resolve under each location; the first location that contains a game wins. | M |
| FR-LIB-2 | Each system can override its ROM folder name and accepted file extensions. Defaults come from the system catalog. | M |
| FR-LIB-3 | A scan finds new, moved and missing games per system or for all systems, runs in the background, can be cancelled and reports progress. | M |
| FR-LIB-4 | Missing files are flagged, not deleted, so metadata survives a disconnected drive. | M |
| FR-LIB-5 | Multi-disc games (`.m3u`, `.cue` + `.bin`, `Disc 1/2`) appear as one game. | M |
| FR-LIB-6 | Games carry metadata (title, year, developer, publisher, genre, players, description, region, filters) editable in-app. | M |
| FR-LIB-7 | Users can favorite, hide, rate and mark games completed (D60); the launcher records play count and last played. | M |
| FR-LIB-8 | Collections: create, rename, delete, add/remove games from any system, order manually or by field. Owner request (2026-11-17): added games always go in alphabetical order (before the first member whose title sorts after them; hand moves are kept), and imported "… Essentials" collections are sorted by Title. Owner request (2026-11-14, D63): a scope view filter **Essentials only** shows the games in any collection named "Essentials" or "… Essentials". Owner request (2026-11-19): game details list the collections the game is in as chips (by name), each with a remove button that takes the game out of that collection, and **Add to collection…** opens the add dialog for that game. | M |
| FR-LIB-9 | Smart filters: saved queries (e.g. "Favorites", "Recently played", "Genre = Shooter") usable as menu nodes. | S |
| FR-LIB-10 | Global search across all systems by title, with results under 150 ms for 200k games. Owner request 2026-11-14, D66: a box in the list header searches only the open scope. | M |
| FR-LIB-11 | Import and export of game lists in EmulationStation `gamelist.xml` format. Export is built (owner decision 2026-11-01): a system, collection or smart filter to CSV, JSON or `gamelist.xml`, every game or the list as shown, with the fields the user picks. **Import** (owner request 2026-12-14, built 2026-12-15: a curated MAME romset built by an external script, rebuilt with each MAME release): a system has **Import gamelist…**, which reads one `gamelist.xml` picked with a file dialog (64 MB at most) into that system; nothing outside that system is ever changed. Each `<game>` is matched to a library game by its `<path>` relative to the system's ROM folder (a leading `./` and case ignored; a disc set by its playlist). Two separate choices (owner decision 2026-12-16, so scraped details survive an import that hides unlisted games). **Details**: **Merge** sets the details the file has a value for (`name`, `desc`, `releasedate` → year (1950–2100), `developer`, `publisher`, `genre`, `players`, `region`, `rating` (ES 0–1 → 0–5); the tags the export writes; longer values are cut to what Edit details accepts) and keeps the others, scraped ones included; **Replace** makes those details exactly the file's, clearing one the file leaves empty (never the title). **Show only the games in this file** (off unless the system takes its games only from gamelists) removes the system's games the file doesn't list whose files are missing (as FR-LIB-14 does; a game only a collection holds stays); an unlisted game whose file is present is never removed (a scan would add it back): it is hidden (owner decision 2026-12-15, so a set's BIOS, device and parent files leave the lists; it stays in the Hidden tab) and the import records that it hid it, so a later import of only listed games that lists it shows it again; a game the user hid stays hidden. With either choice locked fields are never changed, and favorite, hidden, rating, completed, play count, last played, playability, Delete later and collection memberships are kept: the file's `favorite`, `hidden`, `playcount` and `lastplayed` are ignored, and so are media tags (`image`, `video`, `marquee`, …), which scraping fills (FR-SCR-2). An entry with no game becomes a missing game (FR-LIB-4), titled from its file when the entry has no name, that the next scan links when its file appears; a listed game only a collection held joins the system. Choosing the file first scans the system (present and missing only, no games added; refused while a scan or a NextLevelOS import runs), so the dry run counts what is on disk. Before anything is written the import shows a dry run: games matched, changed, new (missing), removed, hidden and shown again (only listed games), the number of games the system will show, and entries skipped with the reason (no path, path outside the system folder, repeated path, file not a gamelist); Cancel writes nothing. **Import** re-reads the file (refused when it changed since the dry run, or while a scan or a NextLevelOS import runs), copies `library.db` to `<data>\backups\library-<time>-gamelist.db` (the last 3 such copies kept), then writes in one transaction and scans the system again (no games added), so listed files that are there become present; a scan that fails then is logged and the import stands. Showing only listed games offers **Games come only from this gamelist**, which turns on the system's setting of the same name (Settings → Systems, off by default): scans then add no games to that system and only mark its games present or missing. Nothing else on disk is changed. | C |
| FR-LIB-13 | Playability mark (owner request 2026-11-03, last item of the dashboard port): per game Works / Minor issues / Broken, a short note (≤ 500 characters) and the date it was set; shown and set in game details, Edit details and the game menu (several games at once, notes kept), matched by smart filters (any of the marks or Not set) and exported. Replaces NextLevelOS's per-game `tests`: the importer brings `passed` → Works and `failed` → Broken with the notes and date (PC, CPU, GPU, memory and emulator are dropped); a mark set in the launcher wins over an imported one. | S |
| FR-LIB-12 | System health (owner request 2026-11-02): a grade per system (A–F, 0–100) from ROMs found, graded art (box front, gameplay screenshot, clear logo) and details (year, genre, developer, publisher, players, description), sortable worst first, with each system's gaps and a Show that opens its games narrowed to the ones lacking it. Hidden and collection-only games are left out. | S |
| FR-LIB-14 | Remove missing games (owner request 2026-11-09): from the game menu, after a confirmation, the user removes one or several games whose files are missing from the library, with their details, flags, play history, playability, media records and collection memberships. Present games are never removed (a scan would only add them back; use Hide), and no file on disk is touched. Relink (FR-LIB-3) stays the way to keep a game's history when its file was replaced. Owner request 2026-11-19: the Missing tab of a system, collection or smart filter has **Remove all missing…**, which after a confirmation naming the count removes every game that tab lists, the same way. | S |
| FR-LIB-15 | Scan exclusions (owner request 2026-11-19): in Settings → Systems each system (catalog or custom) has its own list of exclusions; no system gets a default. An entry is either a **name pattern** typed as free text (`*` matches any characters, case is ignored; matched against every file and folder name the scan meets, and a matching folder is skipped with everything in it) or a **folder** picked with a folder dialog (that folder and everything in it is skipped; it must be inside the system's ROM folder in a storage location, is kept relative to that ROM folder and so applies in every storage location). Empty or repeated entries are refused. Exclusions add to the catalog's own scan rules and apply from the next scan; games already in the library that an exclusion now hides are flagged missing (FR-LIB-4) and can be removed with FR-LIB-14. Nothing on disk is changed. | S |
| FR-LIB-16 | Game file location (owner request 2026-11-19): Edit details shows, as the last field of its Info tab, the full path of the game's file (storage location + path in the system folder; for a multi-disc game, its playlist or first disc), read-only and selectable, with **Copy path** and **Open folder** (opens Explorer with the file selected; for a missing game, shows the path it was expected at and opens the nearest folder that still exists). The details panel keeps only Open folder (and, for a missing game, the expected path), not the path block (owner decision 2026-11-19). Nothing on disk is changed. | S |
| FR-LIB-17 | Game totals on the Library home (owner request 2026-11-21): a category card shows the games under it next to its items ("3,812 games · 41 items"), at any depth: the distinct games its systems, collections and smart filters reach, so a game reached twice (a system and its Essentials collection, two collections) counts once (owner correction 2026-11-21: a category of collections, such as Essentials, showed 0). **Not in menu** shows its systems' games the same way. The fixed **Collections** card counts its collections and smart filters ("548 collections") with no game total. | S |
| FR-LIB-18 | Folder filters (owner request 2026-11-23; NextLevelOS derived filters from folders in `inferFilterFromPath`): a scan gives each game the filters its folders name. Every folder between the system folder and the game whose name starts with a **filter prefix** (default `!` and `+`) adds one filter, named after the folder without the prefix and the spaces after it (`! Prototypes` → Prototypes; nested `! Hacks/! Hacks-SMW` → both), following the rules imported filter names follow; a folder named like a filter that has its own label (official, homebrew, hack, translation, prototype, unlicensed), singular or plural, gives that filter (`! Hacks` → hack), so it merges with imported ones instead of showing twice (owner correction 2026-11-23); a game in no such folder gets the **outside filter** (default Official). Settings → Storage → **Folder filters**: the prefixes (any of `!`, `+`, `#`; none turns folder filters off), the outside filter (empty for none) and **renames** (folder name → filter name, case ignored, e.g. Homebrews → Homebrew; empty or repeated folder names refused). Folder filters are kept apart from the game's own filters (imported from NextLevelOS or set in Edit details, which stay as they are): every scan recomputes the folder filters of each game it finds, so moving a file to another folder changes them, a missing game keeps its last ones, and the game's own filters are never touched. The sidebar, counts, smart filters and export use both, a filter in both counted once; Edit details shows folder filters read-only, marked as coming from the folder. Folder filters are worked out from the game's path the library already holds, never by reading the disk: an existing library gets them when the launcher starts, and changed settings apply as soon as they are saved, with no rescan (owner request 2026-11-23); a scan refreshes them for the systems it walks. Nothing on disk is changed. | S |
| FR-LIB-19 | Library cleanup (owner request 2026-11-24): the list view shows each game's file (its path inside the system folder) under the title; a system's **Duplicates** tab lists games with another version in the system, by the same title or the same file name without `(…)`/`[…]` tags (hidden, missing and collection-only games don't count); a **Delete later** mark (details panel and context menu) with its own tab, hidden games included, missing ones not. The launcher never deletes, moves or renames files: the owner deletes them by hand and the next scan marks them missing. | S |
| FR-LIB-20 | Delete-later cleanup script (owner request 2026-11-25): the Delete later tab exports a PowerShell script that sends every file of the tab's games to the Recycle Bin, in every storage location the file is in. Files a `.cue`/`.m3u` names and the other discs of a disc set are included; Files a Catalog install wrote are listed as comments only (Uninstall removes them); other files in the Catalog folder are the owner's ROMs and go like any other (owner correction 2026-11-26). One line per file, so the owner can comment out what to keep; a file on a drive without a Recycle Bin (network share, USB stick) is skipped, never deleted, and wherever else Windows can't recycle a file (too big for the bin, bin turned off) it asks before deleting it for good, and No keeps it; files a playlist names come along only when they are files inside the system folder, and other discs only with the game file's extension; `-DryRun` only lists. The owner reviews and runs the script; the launcher itself still never deletes, moves or renames files (FR-LIB-19), and the next scan marks the games missing. | S |

## 4. Systems, emulators & launching (`FR-EMU`)

| ID | Requirement | P |
|---|---|---|
| FR-EMU-1 | The launcher ships a **system catalog** (id, name, manufacturer, year, type, default extensions, scraper IDs, suggested emulators). Users enable the systems they want. | M |
| FR-EMU-2 | Users add **emulators** (name, executable path, version) and **emulator profiles** (argument template, working directory, supported systems, RetroArch core where relevant) in Settings. | M |
| FR-EMU-3 | Argument templates use a fixed, documented set of tokens (e.g. `{rom}`, `{romDir}`, `{romName}`, `{core}`, `{emulatorDir}`). Unknown tokens fail validation when saving, not at launch. | M |
| FR-EMU-4 | Each system has a default profile; each game may override it (profile, core, extra args). | M |
| FR-EMU-5 | A **Test launch** button in Settings runs a profile against a chosen game and shows the exact command and the emulator's exit code/stderr. | M |
| FR-EMU-6 | Launching hides the front-end, waits for the emulator to exit, then restores focus to the same game. | M |
| FR-EMU-7 | Built-in presets for common emulators (RetroArch, Dolphin, PCSX2, DuckStation, PPSSPP, MAME, Cemu, …) so the user only picks the executable. | M |
| FR-EMU-8 | Archives (`.zip`, `.7z`) are passed directly when the profile supports them, otherwise extracted to a temp folder that is cleaned after exit. | S |
| FR-EMU-9 | Pre-launch steps (mount squashfs, WSL, custom script) as optional profile hooks. *2026-11-01:* squashfs mounting (WinFsp tool, no WSL), game file rules and script games are built (Laserdisc and VHS); other hooks stay later. *2026-11-02:* pointer files (Xbox 360 `.m3u`, XBLA `.xbox360`) launch the file they name. | C |
| FR-EMU-10 | Each launch is recorded in a launch log (time, profile, command, exit code, duration) viewable in Settings. | S |
| FR-EMU-11 | Users **add, edit and delete their own systems** in Settings → Systems for hardware the catalog lacks (name, short name, manufacturer, release year, type, description, ROM folder, extensions, ScreenScraper id, LaunchBox platform, emulator profile). They work like catalog systems everywhere (scan, library, menus, emulator profiles, scraping); catalog systems stay read-only apart from FR-LIB-2 overrides. *2026-11-09, owner request (Nintendo Switch 2).* | S |

## 5. Online catalog & downloads (`FR-CAT`)

| ID | Requirement | P |
|---|---|---|
| FR-CAT-1 | Subscribers browse the catalog by system, genre and text search, filtered to what their plan allows. Built in M9 (Catalog app Browse: Starter set, New, per-system rows; scopes enforced by the API, C8). | M |
| FR-CAT-2 | Each catalog item shows title, system, description, art, size, license and rights holder/credit. | M |
| FR-CAT-3 | Install downloads the files into a launcher-managed storage location, verifies SHA-256 checksums, and adds the game (with metadata and art) to the library. Built in M9: the Catalog games folder (`<NextLevel folder>\Catalog` by default, D45). | M |
| FR-CAT-4 | Downloads are resumable, queued, cancellable, and show progress. Built in M9: one at a time, queue and partial files survive restarts, an expired link is asked for again once. | M |
| FR-CAT-5 | Installed catalog games can be uninstalled from the launcher. Local ROMs are never deleted by uninstall. | M |
| FR-CAT-6 | Download URLs are short-lived and tied to the user; they cannot be shared. Linked files (FR-CAT-9) are the exception: their host's link is public. | M |
| FR-CAT-7 | When a catalog item is removed or a subscription lapses, installed copies remain playable or are removed according to the item's license terms (field on the item). Built in M9: `on_lapse` keep/remove, applied after each online sign-in check (D43); a lapsed subscription locks the launcher and removes nothing. | M |
| FR-CAT-8 | Every catalog item has a license record (see [content policy](../06-legal/content-policy.md)); items without one cannot be published. | M |
| FR-CAT-9 | A catalog file can be a link to a copy on Google Drive or archive.org instead of an upload; the API verifies it once (size, SHA-256, no copy kept) and the launcher downloads it from the host. Owner request 2026-11-14, D65 ([ADR-015](../03-architecture/adr/ADR-015-linked-catalog-files.md)): linked URLs are public and don't expire. | S |

## 6. Themes & front-end mode (`FR-THM`)

| ID | Requirement | P |
|---|---|---|
| FR-THM-1 | Port the six NextLevelOS themes (Big Box, Big Box List, Console Home, PS5 Style, HyperSpin Classic, Showcase) onto the shared themes engine. | M |
| FR-THM-2 | Theme packs: per-theme folder with art + option overrides, falling back to the shared asset folder. Art coverage report per theme. | M |
| FR-THM-3 | Every theme is fully usable with a gamepad (Xbox/PlayStation layouts), keyboard, or mouse. Inputs are remappable in Settings. | M |
| FR-THM-4 | Theme options (logo variant, background order, video backgrounds, per-system game-art choice, wheel settings, sounds) are edited in Settings. | M |
| FR-THM-5 | The launcher can boot straight into the last theme, a chosen theme, or the desktop. | M |
| FR-THM-6 | Themes read data only through the engine's host interface, so the same theme code runs in the web player later. | M |

## 6a. Systems museum (`FR-MUS`)

| ID | Requirement | P |
|---|---|---|
| FR-MUS-1 | Every catalog and custom system has a museum entry: overview, story, hardware, models, related, top games, sources; seeded from the shipped data. *2026-11-15, owner request.* | M |
| FR-MUS-2 | The Museum app lists every system and edits every field of its entry; edits are saved locally and replace the shipped entry; Reset restores it. *2026-11-15, owner request.* | M |
| FR-MUS-3 | Top games are a curated, ordered list of titles; a title is "owned" when pinned to a library game or when its normalized title matches a present game of that system. *2026-11-15, owner request.* | M |
| FR-MUS-4 | Themes read an entry through `ThemeHost.getSystemInfo`; a museum page opens from a focused system (`open-info`: key I, or the PS5 home's "…" button), shows the entry, and launches owned top games. Model photos are fetched by the launcher, cached on disk and shown through `nextlevel://remote-image` (D67, [ADR-016](../03-architecture/adr/ADR-016-remote-image-cache.md)). *2026-11-15, owner request.* | M |
| FR-MUS-5 | Entries credit their sources; the page and the app show a Sources line. Seed text taken from Wikipedia is CC BY-SA 4.0: its `sources` entry is `Wikipedia (CC BY-SA 4.0)` linking the licence, plus a `Wikipedia` link to the article when the scraped file names one; text from LaunchBox credits `LaunchBox Games Database` with its site link ([system-catalog README](../../packages/system-catalog/README.md)). *2026-11-15, owner request.* | M |
| FR-MUS-6 | Each system has personal notes, edited in the Museum app and stored apart from the museum entry (`system_personal`). Reset never clears them. *2026-11-16, owner request.* | M |
| FR-MUS-7 | The Museum shows the emulators set up to launch a system: every emulator profile that lists it, grouped by emulator. Read-only. *2026-11-16, owner request.* | M |
| FR-MUS-8 | A system page shows its hardware image from the menu art folder, and a gallery of images the owner adds. Added images are copied into the launcher's data folder (`<dataDir>/museum/<systemId>/`) and can be captioned, ordered and removed. *2026-11-16, owner request.* | M |
| FR-MUS-9 | The Museum window has a left menu with Home first, a hero header per system, a Home page (welcome banner with the owner's museum picture, recently changed, has notes; *welcome replaced the featured system 2026-11-17, owner review*), and edit actions in a bar pinned to the bottom of the window. *2026-11-16, owner request.* | M |
| FR-MUS-10 | The owner can set a system's Type in the Museum editor, including **Virtual system** for platforms that never existed as hardware (emulators, game engines). The choice is a museum edit, stored locally (Reset restores the shipped Type), and the Museum list marks virtual systems with a badge. The shipped catalog is unchanged. *2026-11-17, owner request.* | M |

## 7. Menus (`FR-MENU`)

| ID | Requirement | P |
|---|---|---|
| FR-MENU-1 | Visual menu editor: add, rename, reorder (drag and keyboard), hide, delete nodes; categories nest without limit. | M |
| FR-MENU-2 | Node types: category, system, collection, smart filter. Nodes reference systems/collections by ID, so renaming never breaks links. | M |
| FR-MENU-3 | Several menus can exist; one is active. A new user gets a generated menu (by manufacturer) of their enabled systems. | M |
| FR-MENU-4 | Per-node options: display name, short name, theme override, filter tabs on/off. (v0.5.0: all but theme override, which is stored and reported by the importer — D9.) | S |

## 8. Scraping & media (`FR-SCR`)

| ID | Requirement | P |
|---|---|---|
| FR-SCR-1 | Scrape one game: search ScreenScraper, preview candidates, choose fields and art kinds to apply. | M |
| FR-SCR-2 | Batch scrape a system with rules (only missing fields, art kinds, region priority), resumable and rate-limit aware. | S |
| FR-SCR-3 | Scraper credentials are entered in Settings and stored in the OS credential store. | M |
| FR-SCR-4 | Media is stored per system under `media/<art kind>/` next to the ROM folder (current convention) or in a central media folder (setting). | M |
| FR-SCR-5 | The library records which media files exist so themes never probe the disk at render time. | M |
| FR-SCR-6 | LaunchBox Games Database as a second scraper (owner request 2026-11-02): single game (Scrape from LaunchBox…, Try LaunchBox) and a batch fill after ScreenScraper, from its public database download indexed locally in the data folder; personal use only, never for the online catalog. | S |
| FR-SCR-7 | Gemini fills missing game details (owner request 2026-11-03): single game (Fill details with Gemini…) and batch (Review or Auto-update), through a free Gemini API key, with a Selenium website tool as a fallback; unknown stays unknown, a batch never changes the title. | S |
| FR-SCR-8 | Batch job details (owner request 2026-11-19): the batch strip names the job's scope and says when a job was resumed after a restart; clicking it opens a panel with the job's state, start time, rules, current game, counts by outcome and every game it handled (outcome, source, error), filterable; no time estimate. | S |

## 9. Settings (`FR-SET`)

| ID | Requirement | P |
|---|---|---|
| FR-SET-1 | Every launcher option is editable in the Settings app. No feature requires editing a file. | M |
| FR-SET-2 | Settings are validated on save with field-level messages; invalid settings are never written. | M |
| FR-SET-3 | Each save keeps a rotating backup (last 10). Settings → Backups can restore any of them. | M |
| FR-SET-4 | Settings can be exported to and imported from a single file. | M |
| FR-SET-5 | Optional cloud sync of settings, menus, collections and user game state across a subscriber's devices (not ROMs or media). D64 (2026-11-14): a portable folder copied to another PC gets its own device key, so play counts still add up. | S |
| FR-SET-6 | Kiosk mode: hide the desktop and Settings; a PIN unlocks them. | S |
| FR-SET-7 | Settings show where data lives on disk (data folder, library DB, logs) with "open folder" buttons. | M |
| FR-SET-8 | Settings → General → UI scale (80–175 %, default 100 %) zooms the whole launcher window, text and layout together, so nothing overlaps; it is applied on save and at every start. (Owner request 2026-10-31.) | M |

## 9a. Desktop shell (`FR-SHELL`)

Screen: [S6 Desktop shell](../02-design/screen-specifications.md#s6-desktop-shell). All rows **(proposed)**.

| ID | Requirement | P |
|---|---|---|
| FR-SHELL-1 | The desktop shows an icon for each launcher app; double-click, or Enter on a focused icon, opens it in a window. | M |
| FR-SHELL-2 | Windows can be moved, resized, minimized, maximized/restored and closed. The window that is opened or clicked comes to the front with focus. Windows are kept inside the desktop area so their title bar stays reachable. | M |
| FR-SHELL-3 | Opening an app that is already open brings its window to the front (restoring it if minimized) instead of opening a second one, unless the app allows several. | M |
| FR-SHELL-4 | The taskbar shows Start, one entry per open window, and a tray with the clock. Activating an entry focuses or restores its window, or minimizes it if it is already focused. Tray indicators (downloads, online status) arrive with their milestones. | M |
| FR-SHELL-5 | The Start menu lists the apps, filters them as you type, and offers Quit. Esc or a click outside closes it. Front-end, Account and Sign out entries arrive with M4 and M7. | M |
| FR-SHELL-6 | The launcher window opens maximized, like NextLevelOS. (Owner request 2026-10-31.) | M |

## 10. First run & import (`FR-ONB`, `FR-IMP`)

| ID | Requirement | P |
|---|---|---|
| FR-ONB-1 | First-run wizard: sign in → choose systems → add ROM folders (or skip) → pick emulator executables for enabled systems (or skip) → pick a theme. Every step can be skipped and revisited in Settings. Built in M9 (D48; Settings → General → Run setup again; existing installs skip it). | M |
| FR-ONB-2 | A user who skips everything lands in the catalog with a suggested starter set. | M |
| FR-IMP-1 | Import a current NextLevelOS data folder: storage, systems, launchers (as emulator profiles where possible), menus, gamelists, collections, favorites/hidden/played, themes, ScreenScraper IDs. Owner request (2026-11-14, D63): an **Essentials collections only** option imports just the "… Essentials" collections. | M |
| FR-IMP-2 | The importer is a dry run first: it reports what maps, what doesn't, and why, before writing anything. | M |

## 11. Admin console (`FR-ADM`)

| ID | Requirement | P |
|---|---|---|
| FR-ADM-1 | Users: list, search, view subscription and devices, grant complimentary access, suspend/unsuspend, change role. Complimentary grants: M8 (plan, optional end, note; D35); also Delete account (D36). | M |
| FR-ADM-2 | Plans: create, edit, archive; set price IDs, device limit, catalog scopes. | M |
| FR-ADM-3 | Catalog: create items, upload files, attach art and metadata, attach license record, publish/unpublish. Built in M9 (console Catalog; see the catalog guide). | M |
| FR-ADM-4 | Settings: grace period, sign-up open/closed (allow-list mode), maintenance banner text. | M |
| FR-ADM-5 | Audit log of every admin action (who, what, when, before/after). | M |
| FR-ADM-6 | Dashboard: active subscribers, downloads per day, top catalog items. Built in M9 (D49: plus MRR, latest sign-ups, failed payments). | S |

## 12. Non-functional requirements (`NFR`)

| ID | Requirement |
|---|---|
| NFR-PERF-1 | Cold start to interactive theme ≤ 3 s on the reference PC (Ryzen 5 4600H, 16 GB, SSD) with 200k games. |
| NFR-PERF-2 | Opening a game list of 10k games ≤ 300 ms; scrolling holds 60 fps (virtualized). |
| NFR-PERF-3 | Global search ≤ 150 ms for 200k games (SQLite FTS). |
| NFR-PERF-4 | Launcher idle memory ≤ 400 MB with a theme open. |
| NFR-REL-1 | No write leaves a file or database half-written (atomic writes, transactions). |
| NFR-REL-2 | A crash in a theme never loses library data and the shell can recover (error boundary + restart theme). Built in M10-1: Restart theme / Switch theme / Back to desktop; desktop windows and the whole shell have their own boundaries; crashes are logged. |
| NFR-SEC-1 | See [security-and-privacy.md](../06-legal/security-and-privacy.md). Renderer has no Node access; all OS access goes through typed IPC with validated input. |
| NFR-A11Y-1 | Shell and Settings: full keyboard navigation, visible focus, WCAG AA contrast, screen-reader labels. Themes: focus always visible, reduced-motion setting respected. |
| NFR-I18N-1 | All UI strings go through a translation layer; v1 ships English, with Portuguese (pt-BR) as the second locale (confirmed by the owner 2026-10-21; pt-BR ships from M1). |
| NFR-COMP-1 | Windows 10 22H2+ and Windows 11, x64. |
| NFR-OBS-1 | Launcher writes rotating local logs; API writes structured JSON logs with request IDs. No telemetry without opt-in. |
| NFR-MAINT-1 | TypeScript strict everywhere; lint, type-check and tests pass in CI before merge. |
| NFR-MAINT-2 | Every requirement here traces to at least one test or a documented manual check. |
| NFR-UPD-1 | The launcher auto-updates from a release channel, with the option to defer. |
