# Screen specifications

One section per screen: purpose, layout, contents, actions, states. Visual design for themes
follows the existing NextLevelOS themes (see `docs/themes.md` in the current repo). Wireframes are
ASCII; replace with images as screens are built.

Common states every screen must define: **loading**, **empty**, **error**, **offline** (when
relevant), **populated**.

---

## S1 Splash

- Purpose: show progress while booting (settings load, library open, entitlement check).
- Contents: logo, step label ("Opening library…"), progress bar. Same look as NextLevelOS for
  now: "Next**Level**" on near-black (`#05070c`), sky-blue bar. `index.html` paints a static
  copy at 0 % before any script runs, and the window stays hidden until that first paint, so
  startup never flashes white. Steps: settings (25 %), language and start route (50 %),
  account check (75 %).
- Errors: fatal (library DB unreadable) → "Repair library / Open data folder / Quit".

## S1b Launch screen

- Purpose: while a game runs (FR-EMU-6), cover the launcher, desktop and front-end alike, so
  the Windows desktop never shows before the emulator's window appears. The launcher window
  is no longer minimized (replaces D4 of the M3 plan); it gets focus back when the game ends.
- Contents: box art when there is some, "Now playing", the title, a spinner, "NextLevel comes
  back when the game closes." Plain for now; to be customized later.
- Shows from `launch.started` (or `launch.running` at load) until `launch.finished`.

## S2 Sign-in

```
┌──────────────────────────────────────────────┐
│                 NEXTLEVEL                    │
│                                              │
│        [ G  Sign in with Google ]            │
│                                              │
│   Waiting for your browser…   (Cancel)       │
│                                              │
│   Offline? Your access expires in — days     │
└──────────────────────────────────────────────┘
```
- Actions: Sign in, Cancel (while waiting), Quit.
- States: idle, waiting-for-browser (with timeout 5 min), error (with message + retry), not-allowed ("This Google account isn't authorized" when sign-up is closed).
- Gamepad: A = sign in.
- As built (M7b): the reasons shown are cancelled, browser timeout, not authorized, PC signed out (revoked), "Connect to the internet to continue" (offline past the grace), can't reach NextLevel, and a generic failure — each with **Try again**. The maintenance banner (D28) shows above the card. A device-limit step lists the account's devices with **Remove and continue** (US-A4); Cancel signs out. A suspended account sees "This account is suspended" with Sign out only (FR-AUTH-7).
- As built (M10a, NFR-UPD-1): when the API answers `426 UPDATE_REQUIRED` the gate shows **Update NextLevel to continue** with the update status: **Update now** (checks and downloads), then **Restart to update**; a zip copy gets **Open the download page** instead. The sign-in is kept, so the updated launcher goes straight back in.

## S3 Subscribe

- Contents: user avatar/email, plan cards (name, price month/year, device limit, what the catalog includes), "Sign out".
- Actions: Choose plan → opens browser checkout; "I've already paid" → refresh.
- States: waiting-for-payment (polling indicator), payment-failed (from `past_due`), suspended (no plans, contact text).
- M7 (billing off, D21): a placeholder — "Subscriptions aren't open yet", the account's email, Sign out.
- As built (M8c, US-A2): "Choose a plan" with a Monthly/Yearly toggle (Monthly first) and one card per plan on sale: name, price for the period in the UI locale's currency format, "Devices: N", scope names, **Choose** (the first choosable one has focus). A plan without a price for the period says "Monthly only" / "Yearly only" and can't be chosen. Choose opens Stripe Checkout in the browser; the screen shows "Waiting for your payment…" with a progress bar, **I've already paid** (checks now) and **Choose another plan**, while main checks every 3 s for up to 2 minutes; the launcher unlocks as soon as the payment is seen. Errors (billing unavailable, offline) show under the cards. Sign out is always there. With billing off it stays the M7 notice. A payment-failed subscription is in its grace, so it reaches the launcher; the Account app says so.

## S4 First-run wizard

Five steps with a stepper, each with **Skip** and **Back**:

1. **Systems**: grid of systems grouped by manufacturer, popular ones pre-checked, search box.
2. **ROM folders**: list of storage locations (path, priority drag handle, remove), "Add folder", live scan counts per system.
3. **Emulators**: one row per enabled system that has games — suggested preset, "Locate executable…", status ✓/✗.
4. **Theme**: gallery of theme previews; select one.
5. **Done**: summary + "Start" (or "Browse catalog" when the library is empty).

As built in M9g (FR-ONB-1, FR-ONB-2, D48): a full-screen card with "Step n of 5", the step title,
the step body with its own **Next** (which saves that step), and a footer with **Back** and
**Skip**. Systems is a ticked list (the popular systems for a new install) plus a search that adds
any other system. Game folders lists folders in priority order (remove each) with **Add folder…**
and **Scan now**; the scan shows "Scanning <system>" and then "<system> · n games". Emulators
lists enabled systems with games: "Ready", or **Locate executable…** and an **Official site**
link. Look is the Start in field (last theme, a theme, the desktop). Done counts the games and
says **Start**, or **Browse catalog** when there are none. Theme previews (a gallery) are not built
in M9.

## S5 Front-end (themes)

Each theme is specified by its own doc in `packages/themes/src/<id>/README.md`, ported from the
current themes (Big Box since M4b; Big Box List, Console Home and PS5 Style since M4c). Common
requirements:

- Levels: menu levels (categories/systems) → game list → (optional) details panel.
- Always-available inputs: back, home, theme menu, key/button help (`?` / gamepad *View*), in-list search, favorite, play.
- Game list tabs: All · Favorites · Hidden, plus the system's filter tabs when enabled.
- Status: offline badge, download-in-progress badge, clock.
- Empty system → "No games yet — Scan / Browse catalog".
- As built (M4b): while a game runs the front-end shows "Playing…" and ignores input; a launch
  failure shows its reason with Fix in Settings and Close, driven by the same input actions.
- As built (M4c): the theme menu is Desktop · Switch theme · Resume. The theme switcher (T, or
  Switch theme) shows one card per bundled theme; left/right and select apply one, back cancels.
  The new theme opens on the same level with the same game focused and becomes the last-used
  theme. LT/RT (PageUp/PageDown) jump a page in game lists: 7 tiles in Big Box, 10 rows in Big
  Box List, 3 rows in Console Home, 2 rows in PS5 Style; HyperSpin keeps letter jumps (M4d).
- As built (FR-MUS-4, US-G1): the **info** action (key I) or the PS5 home's **…** button opens a
  system's museum page (logo, overview, story, hardware, models, related, top games, Sources as text);
  Back closes it. On the PS5 home, Down from the shelf focuses Explore, Left/Right switch between
  Explore and **…**, Up returns to the shelf; any change of level, category or shelf focus resets
  to the shelf. An owned top game launches with Enter.
- As built (FR-THM-1): the PS5 Style home names the selected shelf item beside its tile, below the
  smaller tiles (on its left when the shelf's right edge leaves too little room): a badge with the
  node's short name in capitals (none without one), then the full name — for a system node the
  museum entry's `fullName`, else the menu label (shown while the entry loads); filter tiles keep
  their own names — on one line with an ellipsis. The hero sits about 140 px from the left; under
  its logo a muted *Manufacturer · Year* line from the museum entry leaves out a missing part and
  is shown only for a system node with either. At the bottom right, above the hint row, a trophy
  with **Games** over the visible-game count and **Favorites** over the visible favorites ("None"
  at 0), also for a system whose children are filters; a menu node (category) shows only
  **Items** over its child count. Both show "…" while loading and are hidden when the games
  cannot be listed.
- As built (M10-1, NFR-REL-2): a theme that crashes shows **Theme stopped working** ("Your
  library and settings are safe") with **Restart theme**, **Switch theme** and **Back to
  desktop** (the last two only when a locked kiosk doesn't hide them), driven by the same input
  actions. The crash is written to the log. A crashed desktop app shows **Reload window** inside
  its own window; a crash of the whole shell shows **Reload NextLevel**.

## S6 Desktop shell

```
┌─────────────────────────────────────────────────────────────┐
│ desktop icons                                    widgets     │
│ [Library] [Catalog] [Settings] …                 (clock)     │
│                                                              │
│              ┌ window ───────────────── _ □ × ┐               │
│              │                                 │              │
│              └─────────────────────────────────┘              │
├──────────────────────────────────────────────────────────────┤
│ [Start] [Front-end] [open windows…]       ⬇ 2  ◉ Online 21:04 │
└──────────────────────────────────────────────────────────────┘
```
- Visual style follows the current NextLevelOS shell (owner decision 2026-10-21): floating
  centered dock-style taskbar, macOS-style window buttons, dark glass Start menu with search. The
  wireframe above shows contents, not style. Requirements: FR-SHELL-1..5.
- Taskbar tray: downloads count, online/offline/grace indicator, notifications, clock; a downloaded update shows a **Restart to update to <version>** button (M10a).
- Start menu: apps, Front-end, Account, Sign out, Quit.
- Museum app (FR-MUS-1..10, US-G2, US-G3, US-G4): a single-instance window. Left, a menu with **Home** first, then a searchable list of every
  system (name, manufacturer, year, a **Virtual** badge for a virtual system, a dot when the entry is edited) with a Type filter. A system's
  Overview starts with its **Type** (editable in edit mode; Reset restores the shipped one). Right, **Home** or a system's page.
  Home: a welcome banner (title and intro over the owner's picture `system-info\museum.jpg` in the shared art folder; text only when it is missing), a counts line
  (systems, edited, with notes), and rows of cards, *Recently changed* and *With your notes*; empty rows are hidden and only a row scrolls sideways.
  A system page opens with a hero (its hardware image from the menu art folder, name, manufacturer and year), then the sections Overview,
  Story, Hardware, Models, Gallery, Related, Top games, Sources, Emulators and, last, Notes. Notes and Gallery are the owner's own and are
  kept apart from the entry; Emulators lists the emulator profiles set up for the system, grouped by emulator, read-only. The gallery shows
  the added images with captions; in edit mode you add images (a picker, up to 50; ones of the wrong type, over 20 MiB, unreadable or that could not be copied in are
  named in a message), caption, reorder and remove them. If the personal record cannot be read, the entry still shows with Notes and Gallery
  disabled. Editing happens in place; **Save**, **Discard** and **Reset to original** (confirm; only when edited) sit in a bar pinned to the bottom of the
  window while the page scrolls. Reset restores only the entry: with unsaved notes or gallery changes the form stays open with the shipped entry and
  those changes kept. Discard (or leaving the page) removes images added in that edit, even ones already removed again; saving notes or a gallery
  does not mark the entry as edited (no dot). In the image viewer, when Previous or Next disables at the first or last image, focus moves to Close.
  Models and top games are lists you can add to, remove from and reorder; a top game can be pinned to a library
  game of that system through a picker and an owned one shows a badge. Model photos show a
  placeholder when the link is broken or offline. Seed text from Wikipedia is credited in Sources
  as "Wikipedia (CC BY-SA 4.0)" linking the licence (and the article when known); source names are
  links here, while the theme's museum page shows names only (kiosk mode, FR-SET-6).

## S7 Library

```
Home (D61)
┌ Library ───────────────────────────────────────────────────────┐
│ [Search all games…]                       [Scrape ▾] [Scan ▾]  │
│ [Home] [Back]  Next Level › Consoles              [▦] [≡]      │
│ ┌────────────────┐ ┌────────────────┐ ┌────────────────┐       │
│ │ Nintendo       │ │ Sega           │ │ Not in menu    │ …     │
│ │ 3,812 games ·  │ │ 1,204 games ·  │ │ 75 games ·     │       │
│ │ 12 items       │ │ 9 items        │ │ 4 items        │       │
│ └────────────────┘ └────────────────┘ └────────────────┘       │
└─────────────────────────────────────────────────────────────────┘
Scope view (D62)
┌──────────────┬────────────────────────────────┬────────────────┐
│ All          │ [Back] Atari 2600      [▦] [≡] │ [video/shot]   │
│ Favorites    │ ┌────┐ ┌────┐ ┌────┐ ┌────┐    │ Title          │
│ Recently pl. │ │box │ │box │ │box │ │box │    │ [Play]         │
│ Completed    │ └────┘ └────┘ └────┘ └────┘    │ Year · Players │
│ Hidden …     │  (virtualized grid or list)    │ Description    │
│ FILTERS      │                                │ [★][🏆][Edit]  │
│ Brazil   100 │                                │                │
│ GENRES …     │                                │                │
├──────────────┴────────────────────────────────┴────────────────┤
│ 890 games · 12 missing · Sort: Title ▾               Atari 2600│
└─────────────────────────────────────────────────────────────────┘
```
- Context menu on a game: Play, Play with…, Edit details, Scrape…, Add to collection, Favorite, Hide, Open folder, Show missing reason.
- Bulk select: add to collection, hide, scrape, set launch profile.
- Missing games shown greyed with a tooltip naming the expected path.
- **System health (FR-LIB-12, owner request 2026-11-02):** Library home → **Health** replaces the
  cards with a table: System, Games, Grade (A–F badge + score), ROMs found, Art, Details (bar +
  %). Sort: Grade (worst first, default), Name, Games; **Systems in my menu** narrows to the
  active menu's systems. Clicking a system opens a side panel: grade and score, "What pulls it
  down" = every gap with a count (largest first: Missing: ROM file / an art kind / a detail),
  each with **Show** → the system's games narrowed to the ones lacking it (a "Missing: …" chip
  above the list clears it). Back from that list returns to Health; **Menu** returns to the
  cards. Read from the library database when opened (no disk access); refreshed on library
  changes.
- **As built in M2c** (look of the current NextLevelOS Game Library, owner decision):
  - Header: global search (≥ 2 characters replaces the list with results from every system,
    each with its system name; Esc clears) and **Scan ▾** (Scan all systems / Scan <system>;
    while running it shows "Scanning n/m" and offers Cancel; the last summary or a start error
    sits next to it).
  - **Home (D61, replaces the M2c system tree):** the Library opens on the active menu (or the
    generated one) as cards, one level at a time: categories open deeper, systems, collections
    and smart filters open their games. Home, Back (also Backspace or Alt+←) and a breadcrumb
    of the levels; a grid/list toggle, remembered on this machine; **Collections** next to Health
    jumps to the Collections level from any level (hidden while it is shown). The root ends with two fixed
    cards: **Not in menu** (systems with games the menu doesn't show — left out, hidden or
    disabled — only when there are any) and **Collections** (every collection and smart filter,
    with **New collection** (folder icon) and **New smart filter** (sparkles icon), each
    labelled like Health, matching the icons on their cards). Counts (FR-LIB-17): a category
    and Not in menu read "3,812 games · 12 items" — the distinct games its systems, collections
    and smart filters reach at any depth, counted by main (a category shows only its items
    until they arrive) — the fixed Collections card reads "N collections", and a system, collection or
    smart filter card reads "N games". A level that leaves the menu (an
    edit, another active menu, a scan) falls back to the deepest one left; the home follows menu
    changes live.
  - **Scope view (D62):** Back returns to the level it was opened from. Left column: tabs All,
    Favorites, Recently played (played games, newest first, whatever the sort), Completed
    (D60), then Hidden, Missing, Needs review, **Duplicates** (systems only) and **Delete later**
    (FR-LIB-19); then the scope's **Filters** and **Genres** with
    their counts in the tab. One filter and one genre narrow the list (picking it again clears
    it); the narrowing stays across tabs and clears when a scope is opened or left. **Essentials
    only** (M10-1, D63), above Filters when the scope has any, narrows to games in a collection
    named "Essentials" or "… Essentials" (also when an import renamed it, "… Essentials
    (NextLevelOS)"); counts use the app's language; an export of the list keeps it. The header
    has the scope's name, a **Search <scope>…** box (FR-LIB-10, D66: narrows this list like global
    search, with the tab and narrowing; "n of total games" while searching; cleared when another
    scope opens; Export… keeps it), on a system **Import gamelist…** (FR-LIB-11, US-C15), **Export…** and a grid/list toggle remembered per scope (grid by
    default, collections included); in a manual-order collection rows drag only in the list,
    and Move up / Move down work in both.
  - **Export… (FR-LIB-11):** a dialog with the format (Spreadsheet (CSV), JSON, EmulationStation
    `gamelist.xml`), which games (every game of the scope, hidden ones too, with the count; or
    only the games shown, with the tab, filter and genre named), and a checkbox per field with
    All / None. Title is always on; Description starts off. For `gamelist.xml` the file path is
    always on (relative to the system folder) and fields ES has no tag for (my rating, missing,
    system, date added, filters) are greyed out. Format and fields are remembered on this
    machine. **Export…** opens the Save dialog (suggested `<scope name>.csv` / `.json`, or
    `gamelist.xml`); the dialog then says "Exported N games." and offers Done.
  - **Import gamelist… (FR-LIB-11, US-C15; systems only):** a dialog titled "Import a gamelist
    into <system>" says only that system changes, its files are checked first, nothing is
    written until Import, and the library is backed up first. **Choose file…** opens the Open dialog (`.xml`); a file that is not a
    gamelist (or is over 64 MB) is named as such and Import stays off. While the system is
    scanned it says "Checking the files of <system>…". Otherwise it shows
    "<file> · N games", **Details** (**Merge**, the default: set the details the file has, keep
    the others, scraped ones too; **Replace**: make the details match the file, clearing the ones
    it doesn't have) and **Games**: **Show only the games in this file** (ticked when the system
    already takes its games only from gamelists; the others are hidden, or removed when missing).
    Under it, **Games come only from this gamelist** (off) also turns on the system's setting of
    that name, or a line says the system already does. For the choices: found in <system>,
    changed, added as missing and, when any, missing games removed, games hidden (not in the file)
    and hidden games shown again, then "<system> will show N games". With removals, an amber
    warning "This removes N missing games of
    <system> that the file doesn't list." Skipped entries are listed (up to 50, "…and N more")
    with the reason (no `<path>`, outside the system folder, listed twice). A note says
    favorites, play history, ratings, collections, scraped art and edited fields stay, games the user hid
    stay hidden and no file on disk changes. **Import** writes, scans the system again, and the
    dialog says "Imported into <system>: N changed, N added, N removed, N hidden. <system> shows N
    games. Backup: <file>" and offers Done; Busy or a
    file changed since it was chosen show the error and Choose file… picks again.
  - **Smart filters (M5c, FR-LIB-9, D10):** opening one lists its games (the tabs work) under a toolbar with **Edit…** and **Delete** (asks; "Used in N menus" when menus show
    it, they lose that entry). New/Edit dialog: name, systems (none ticked = all; enabled systems
    listed), favorites only, filter tags (any of, comma separated), genre contains, year from/to,
    minimum players, played (any/played/never), played in the last N days, sort (title, year, last
    played, most played, recently added), at most N games. A field's message shows once it was
    edited; Save stays off while anything is invalid; a taken name shows inline. The three
    built-ins (Favorites, Recently played, Most played) are ordinary, editable filters. Smart
    filters reach a menu only through the Menu Editor (D8).
  - Middle: a virtualized box-art grid (D62: cards with the box art or a same-size placeholder;
    arrows move across and between rows, Shift extends; PageUp/PageDown move three rows) or the
    virtualized multi-select list (click, Ctrl/⌘-click, Shift-click, arrows, Home/End,
    PageUp/PageDown; each row shows the game's file inside the system folder in small grey text
    under the title, and a trash mark when it is marked Delete later, FR-LIB-19); in both the ContextMenu key or Shift+F10 opens the menu and Enter plays. A collection adds a toolbar:
    sort (manual / title / year), Move up / Move down (manual), Add games… (since M5c), Rename,
    Delete (asks first). In manual order rows also drag into a new place (see S11).
  - Right: details (the preview from the media index: video, else a gameplay screenshot, else
    the box art (D62); title, system, scrape status, facts, filters, description), Favorite,
    Completed (D60), **Delete later** (FR-LIB-19; also in the context menu for a selection), 1–5 stars (choosing the same star clears), **Playability** (Works / Minor
    issues / Broken; pressing the chosen one clears it) with its note and "Set on <date>"
    (FR-LIB-13), **Collections** (FR-LIB-8,
    US-C10: a chip per collection the game is in, by name, with **Remove from <name>**; "In no
    collection" when none; **Add to collection…** opens the add dialog for the game), Edit details, Open folder; a missing
    game shows since when, the expected path and **Relink…**.
    The scrape status line reads "Scraped <date>", "Needs review", "Not found on
    ScreenScraper" or "Last scrape failed"; a game never scraped shows none.
  - Status bar: "N games · N missing", Sort (title, year, rating, recently added) for systems,
    and what is shown (the tabs moved to the left column, D62).
  - Context menu as built: Play (M3), Edit details…, Scrape… (M6b, one game), Add to / Remove
    from favorites, Mark completed / Mark not completed (D60), Hide / Unhide,
    Playability… (Works / Minor issues / Broken / Clear playability / Back, for every selected
    game; notes are kept, FR-LIB-13), Add to collection…, Remove from collection (in a
    collection), Launch options… (M3), Open folder, Show missing reason… (opens Relink), Remove
    from library… (FR-LIB-14: only when every selected game is missing; asks "Remove <title> /
    N games from the library?" with Cancel / Remove, and says the files on disk aren't touched).
    On a Missing tab with games, a bar above the list reads "N games whose files are missing"
    with **Remove all missing…** (FR-LIB-14, US-C7, 2026-11-19), which asks "Remove N missing
    games from the library?" the same way and removes every game that tab lists.
    On a Delete later tab with games, a bar reads "N games marked" with **Export cleanup
    script…** (FR-LIB-20, US-C14, 2026-11-25): a Save dialog for `delete-later-<scope>.ps1`, then
    the bar reads "Script saved: G games, F files. Review it before running." (or "Couldn't save
    the script."). The script sends each file to the Recycle Bin when the owner runs it.
    **Play with… is left out** (owner decision 2026-10-21). Add to collection opens a dialog
    listing the collections under a **Find or create a collection…** box: typing narrows the
    list, and a name no collection has yet (in any case) offers **New collection “name”**
    (also Enter), which creates it with the selected games in it and keeps the dialog open. Added games go in
    alphabetical order (FR-LIB-8, owner request 2026-11-17), so a list kept by title stays that way.
  - **Edit details (FR-LIB-6, owner request 2026-11-02):** the game's title, **Info** and
    **Media** tabs, and **‹ n / total ›** for the shown list (stepping selects that row; off
    with unsaved changes; the tab is kept). Info = the editable fields (under Filters, the game's folder filters as read-only chips "prototypes · from folder", FR-LIB-18), then playability, then last the **File** block (FR-LIB-16: the full path, selectable, with **Copy path** ("Copied" for 2 s) and **Open folder**; a missing game's reads **Expected at**). Media is look-only:
    a tile per standard art kind (found = image from the media index, missing = "Not
    found") plus any other indexed kind of the game, "N of M found", **Show found only**;
    a found tile opens full size over the Library (Esc or ✕ closes just that view).
  - **Scrape from LaunchBox… (FR-SCR-6):** the context menu has *Scrape from ScreenScraper…*
    (the Scrape… below) and *Scrape from LaunchBox…* (same dialog, titled "Scrape from
    LaunchBox: <title>", "Not on LaunchBox"; a missing database shows "Download the
    LaunchBox database (about 110 MB)?" + **Download**, then searches; a system without a
    LaunchBox platform shows the platform picker). A ScreenScraper search with no match
    offers **Try LaunchBox**. Details say "Scraped <date> from LaunchBox". Batch rules add
    **Then fill from LaunchBox** (ticked when the database exists, else a link to Settings);
    the progress adds "· N from LaunchBox". Settings → Scraper → *LaunchBox Games
    Database*: Download / progress + Cancel / "Updated <date> · N games" + Refresh;
    Settings → Systems → *LaunchBox platform*.
  - **Fill details with Gemini… (FR-SCR-7):** in the context menu after *Scrape from
    LaunchBox…*. "Fill details with Gemini: <title>": "Asking Gemini…", then a row per asked
    field (current value struck through, Gemini's value; "Gemini doesn't know" disabled) and a
    *Suggested title* row (never ticked at first), **Sources** links, **Ask about all fields**;
    a stored answer shows "Answer from <date>, waiting for review." with **Ask again** and
    **Dismiss**. No key: the message + **Open Settings**. Details: "Scraped <date> from Gemini"
    / "Needs review (Gemini)". Scrape ▾ adds *Fill <system> details with Gemini…* / *Fill n
    selected games with Gemini…* (also while a scrape batch runs) → "Fill <title> details with
    Gemini": the six fields, *When Gemini answers* (Review / Auto-update), *Ask* (Gemini API /
    Gemini website tool, with "No daily limit, but the website gives no sources. Close Firefox
    before starting."), Start; a missing key or tool path disables Start with **Open
    Settings**. A second progress line "Gemini 3/10 · saved 2 · review 1" with Pause / Resume
    / Cancel Gemini. Settings → Scraper → *Gemini*: API key (Save key, Test Gemini, Remove
    key), the AI Studio link and "don't add billing" help; in the Save bar: Model, Check
    answers with Google Search, Gemini website tool (Python program, Firefox profile folder,
    geckodriver).
  - **Scrape… (M6b, FR-SCR-1, FR-SCR-5, US-C5, D19):** "Scrape: <title>" searches on open —
    by ROM hash first (files under 512 MiB, not .m3u/.cue/.gdi; never for missing games),
    then by title with relaxed variants — and preselects the best candidate (thumbnail,
    name, year · region, similarity %, "Exact match" for a hash hit). The **Search title**
    box searches again by title, skipping the cache. Below, the preview lists every art kind
    ("Already have a local file" / "Missing locally" / "Not on ScreenScraper", disabled)
    and every field (current value struck through, scraped value). Ticked at first: missing
    art and empty fields; **Overwrite existing** ticks everything available. Title and
    fields the user edited (lock icon, "Edited by you…") are never ticked for the user;
    ticking one writes it and it stays locked. **Apply** writes the art where Settings →
    Storage says (next to the ROMs, `<system folder>/media/<kind>/<rom stem>.png|.jpg|.mp4`,
    or the central folder; D17) and the fields, then closes; kinds that fail are listed ("Video: could not be saved in the media folder")
    and the dialog stays open. A system without a ScreenScraper id shows a system picker
    (**Save system**, **Reload list**) and searches again. Errors (credentials, quota,
    network) show translated. Esc or **Close** closes; late answers are ignored.
  - **Scrape ▾ and batch scrape (M6d, FR-SCR-2, US-C6, D18):** in the header next to Scan ▾:
    **Scrape <system>…** (system scope) and **Scrape n selected games…** (2+ selected; also in
    the context menu of a multi-selection). The rules dialog "Scrape <what>" starts from
    Settings → Scraper: **Only missing art and fields** (on), art kinds, fields (never title),
    region order; **Start** is disabled with no kind and no field; a refusal (system without
    a ScreenScraper id, a job already there, a scan running) shows in the dialog. While a job
    runs, Scrape ▾ gives way to "Scraping n/m · applied a · review r" with **Pause** and
    **Cancel scraping**; paused: the reason ("Daily quota reached — resumes at <time>",
    network, account → **Open Settings** on Scraper, media folder, error) with **Resume** and
    **Cancel scraping**; finished: "Scraped N games · applied · review · not found · failed"
    and **Show Needs review**. The job lives in main: the header reads it when the Library
    opens and follows `scraper.batch.progress`.
  - **Batch details (FR-SCR-8, US-C8):** the strip names the scope ("Scraping Nintendo Switch
    24/753 · …", "2 systems", "selected games"); a job picked up from the last session shows
    "Resumed · started <date>" until its details open. The strip's text is a button that opens a
    right-side drawer over the Library (Esc or ✕ closes; it follows the job live):
    ```
    ┌ Scrape · Nintendo Switch ────────────────────── ✕ ┐
    │ Running · started 17 Nov 21:04 · resumed 19 Nov   │
    │ ██████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░    │
    │ Applied 15 (9 LaunchBox) · Review 6 · Not found 2 │
    │ · Failed 0 · Nothing to fill 1                    │
    │ Now: Mario Kart 8 Deluxe                          │
    │ [Pause] [Cancel scraping] [Show Needs review]     │
    │ ▸ Rules                                           │
    │ [All] [Applied] [Review] [Not found] [Failed] …   │
    │ Zelda: Tears of the Kingdom                       │
    │   Applied · ScreenScraper                   21:40 │
    └───────────────────────────────────────────────────┘
    ```
    Rows are newest first and load more on scroll; clicking one opens the game through the global
    search and closes the drawer. A job from before migration 0020 notes that earlier games aren't
    listed. No time estimate (owner decision).
  - **Needs review (M6d):** a fifth Filter entry lists games whose last scrape is `review`;
    the status bar adds "N needs review" for a system; scraping one from Scrape… takes it
    off the list.
  - **Play (M3, FR-EMU-6, US-C2):** the **Play** button in the details panel, Play in the menu,
    Enter or double-click on a row or a search result. The button is disabled for missing games
    and while a game is starting or running (one at a time); the menu leaves Play out then. While it runs the launch screen (S1b) covers the launcher and the Library
    shows "Playing <title>…"; afterwards the same row is selected and focused again and the
    details show "Played N times". A failure (before the start, or an exit code other than 0
    within 10 s) opens "<title> didn't start" with the message, the reason, the path, the exit
    code, the emulator output and **Fix in Settings**, which opens Settings on the section and
    item that fix it (Systems → the system, Emulators → the profile, Storage).
  - **Launch options… (M3, FR-EMU-4):** the profile ("System default (<name>)" or one of the
    profiles covering the system), a core and extra arguments (one per line), **Reset to system
    default**. A note says when the chosen profile has no `{extraArgs}`.
  - States: loading; empty ("No games yet" + Scan for games); library unavailable (message +
    Open data folder); no games in a tab.
  - Collections are managed here; S11 stays the M5 app for menus.

## S8 Catalog

- Tabs: **Browse** (rows: Starter set, New, by system), **Installed**, **Downloads**.
- Item card: art, title, system, size, license badge; states: available, queued, downloading (progress), installed, update available, failed.
- Item detail: description, screenshots, license + credit, size, Install/Uninstall/Play.
- Offline: "Catalog needs a connection — installed games still play".

As built in M9f (FR-CAT-1, FR-CAT-2, US-E1, D46, D47): a desktop **Catalog** app (Store icon) with
tabs Browse · Installed · Downloads (the tray indicator opens Downloads). **Browse**: search
(300 ms pause), System and Genre filters; with no filter the rows are Starter set (hidden when the
plan has none), New (newest published first, up to 12) and one row per system (title order); with a
filter, a Results row (a failed search shows the error instead). Cards show box art, title,
system, size, the license type badge and the state (Available, Queued, Downloading n%, Paused n%,
Installed, Update available, "Download failed — retry", or "Download corrupted — retry" for a
checksum failure); an item that left the catalog is not listed in Browse, so "No longer in the
catalog" shows only in Installed and in an open detail. Offline, Browse says "Catalog needs a
connection — installed games still play" with **Retry**. Arrow keys and
a gamepad (the player's Settings → Input bindings) move across cards and rows; select opens one.
**Item detail**: art, system · year · developer, "License: Freeware · © <holder>", size,
description, screenshots; Install (also after a failed download), Update, Play and Uninstall by
state; while it is queued, downloading or paused, its state, a progress bar and Pause / Resume;
Uninstall asks "Uninstall <title>?" only for a favorite or a game in a collection (US-E3).
**Installed**: this PC's catalog games (works offline) with Play, Update and Uninstall and a "No
longer in the catalog" / "Update available" line. **Downloads**: each download's progress bar,
state (Queued, Downloading n%, Paused, Waiting for the network, Waiting to be online, "The game's
host is busy or over its daily limit — try again later" for a linked file (FR-CAT-9; only Resume
restarts it), or why it failed, e.g. "The game's file is no longer at its host") and Pause / Resume / Retry / Cancel. A failed action (Install, Update, Uninstall, a download
button) says "That didn't work. Try again.", or the connection notice when offline. Games removed by the lapse rule show "Removed because
they left the catalog: …" (dismissable). Art reaches the app as `nextlevel://catalog-art/…`: main
fetches the signed URL, and asks the API for the item again (fresh URLs) when one has expired.

## S9 Settings

Left navigation of sections (see IA §1), right form pane.

- Forms are generated from the settings schema (labels, help text, defaults) with custom widgets where needed (path picker, token-aware template editor, drag-to-order lists, key/button capture).
- Save bar: appears when dirty — **Save** / **Discard**; field errors inline; Save disabled while invalid.
- Drafts survive outside changes: when the settings change underneath an open section (a scan
  turning systems on, a conflict reload), the draft is rebased; the user's unsaved edits win.
- **Storage → Where scraped art goes** (M6c, FR-SCR-4): **Next to the ROMs** (default:
  `<location>/<system folder>/media/<kind>/<rom stem>`) or **One central folder** (picks a folder;
  `<central>/<system id>/<kind>/<rom stem>`, absolute path required) with **Browse…**. The scan
  reads the central folder first, then the per-ROM folders for kinds the central one lacks; a
  missing central folder is no art, not a failed scan. After a change: "Rescan to update art…" and
  **Scan all** (disabled until saved or while a scan runs).
- **Storage → Folder filters** (FR-LIB-18, US-C12, 2026-11-23): **Folder name starts with**
  `!` `+` `#` checkboxes (`!` and `+` on by default), **Filter for games in no such folder**
  (default Official; empty for none) and **Renames** (Folder → Filter rows with a remove button,
  **Add rename**; a repeated folder or a name with no letters or digits shows inline and blocks
  Save). Saved changes apply from the library's paths at once: no rescan is offered.
- **Storage → Scan for games** (M2b, FR-LIB-3): **Scan now** (disabled with a hint while the
  section has unsaved changes or no storage location), then a progress bar (systems done / total,
  current system, files found) with **Cancel scan**, then the last result: "N games in N systems ·
  N new · N moved · N restored · N missing · N systems turned on · Not found: <name> (<path>) —
  is the drive connected?" (zero counts omitted; the last part names storage locations whose
  folder wasn't there, never the Catalog folder; M10-1), a
  cancelled/failed line, and a virtualized per-system list. If the library can't be opened, the
  panel shows that error with **Open data folder**. The Library app's Scan ▾ (S7, M2c) uses the
  same channels.
- **Emulators** (M3, FR-EMU-2/5/7): **Add emulator…** (choose a preset or Custom, then the
  program; picking a known program offers its preset) creates the emulator and the preset's
  profiles for enabled systems; **Find emulators in a folder…** lists preset programs found up to
  three folders deep (a copy in a folder named like the program first), checked unless already added.
  Two panes (2026-11-07): on the left, **Find emulator** (filters as you type, ignoring case and
  accents), the emulators A–Z with their profile count and a ⚠ *Needs attention* mark when the
  emulator or one of its profiles fails validation, **Add emulator…**, **Find emulators in a
  folder…**, and under **Tools** the squashfs mount tool. The first emulator is selected; a newly
  added one becomes selected. On the right, the selected emulator: name, program, **Change
  program…** and **⋯** → Delete (asks first, naming the profile count; clears system defaults that
  named them); then **Filter n profiles**, **Add profile ▾** (**From preset…** — the preset
  profiles it doesn't have, searchable — shown only for preset emulators; **Blank profile**) and
  the profiles A–Z (virtualized), each with its system count, Edit and Delete. A profile named
  "<emulator> – <name>" is listed as "<name>". Edit (or Fix in Settings) replaces the list with
  the profile editor and **← Back to <emulator>**.
- **Emulator profile editor**: name, a searchable system checklist, one row per argument with token
  autocomplete when `{` is typed and the first problem under the field ("Unknown token {romm}"),
  working folder, RetroArch core, archives (pass / extract first) and environment variables. A
  live preview of the resolved command for an example file or a game chosen from the library;
  **Test launch** (needs a game) shows command, exit code, duration and stderr, or the error.
- **Systems → system editor** (M3): the system's emulator profile: Automatic (first profile for
  the system) or one of the profiles that cover it.
- **Scraper** (M6a, FR-SCR-2, FR-SCR-3, US-D6, D15): **ScreenScraper account** — user name and
  password, and a collapsed **Developer credentials** group (developer id and password, marked
  **Required** while missing). Fields are always empty; a stored value shows "Saved" as its
  placeholder, and an empty field means unchanged. **Save credentials** (enabled once something
  is typed) writes to the Windows credential store and says "Credentials saved."; **Test** sends
  one request and shows "Signed in as X · N of M requests today" (or "Connected without an
  account…") or the translated error; **Remove credentials** asks inline, then clears all four.
  When Windows can't encrypt, the page says so and saving is off. Below, **Scraping** (settings
  file, Save bar): region priority and language priority (ordered lists; no region disables
  Save), and checkboxes for the batch art kinds and batch fields (no title, D19).
- **Data & logs → Import NextLevelOS** (M5d, FR-IMP-1/2, US-B3): data folder (folder picker,
  shown as a path), emulators folder (pre-filled, editable, optional), **Essentials collections
  only** (M10-1, D63: other collections are reported "Not imported (Essentials collections
  only)" and menu folders left empty by that are dropped; changing it needs a new dry run), **Dry run** and
  **Import…** (enabled only after a dry run of exactly these folders). The report lists counts
  (systems to enable, menus, entries, collections; entries with a file, kept as missing, new
  files) and three collapsible lists by area — not imported or changed (open), will replace,
  imported — each row with its key, translated reason, count and detail. Import asks first,
  shows `<stage>: n of total`, then a summary with Open Library / Open Menu Editor. CONFLICT says
  "The folder changed — run the dry run again."
- **Systems → system editor → ScreenScraper system id** (M5d): empty uses the catalog id
  (shown as the placeholder); Reset clears it with the folder and extensions.
- **Systems → Add system** (FR-EMU-11, US-D7): a form with name and file extensions (an empty or
  taken name, or no valid extension, says why under the fields); **Add** creates the system
  turned on, with the name as its folder, and opens its editor. A custom system's row reads
  "Custom · <manufacturer> · Folder: …"; its editor (titled with the name, "Custom · <id>") edits
  name, short name, manufacturer, release year, type, description, ROM folder name, extensions,
  ScreenScraper id, LaunchBox platform and emulator profile (with a hint to add one in Emulators
  when none covers it), and **Delete system** asks inline before removing it. All through the
  Save bar.
- **Systems → system editor → Games come only from an imported gamelist** (FR-LIB-11, US-C15,
  2026-12-15), above Ignore when scanning in shipped and custom systems' editors: a checkbox
  (off) with a help line that scans still find present and missing games but add none, for
  example to keep an arcade set's BIOS and device files out. Import gamelist… with Replace can
  turn it on. Through the Save bar; off removes the option.
- **Systems → system editor → Ignore when scanning** (FR-LIB-15, US-D8, 2026-11-19), in shipped
  and custom systems' editors, above Scan: a help line, the list (each entry marked Name or
  Folder, with **Remove <entry>**; "Nothing is ignored." when empty, the default for every
  system), a **Name pattern** box with **Add** (also Enter; off while empty, repeated or holding
  a path character, with the reason under it) and **Add folder…** (native folder dialog, opening in the system's ROM folder in the first storage
  location that has it; a
  folder inside the system's ROM folder in any storage location is kept relative to it, one
  outside says "Pick a folder inside this system's ROM folder.", a repeat says so; off without
  a storage location). Changes go through the Save bar and apply from the next scan; Reset to
  defaults leaves the list alone.
- **Systems → system editor → Scan <system>** (FR-LIB-3, 2026-11-09), in shipped and custom
  systems' editors: scans just that system (even when it is switched off), with its progress and
  then the summary line of that scan. Off while the page has unsaved changes ("Save your changes
  before scanning."), without a storage location, and while any scan runs.
- **Data & logs → Launch log** (M3, FR-EMU-10): the last 1,000 launches, newest first, loaded a
  page at a time: time, game (with a **Test** badge for Test launches), profile, duration
  ("Unknown" while it runs, or when the launcher never saw the end) and outcome (exit code or Failed). A row
  expands to the command line, the working folder and the emulator output. It refreshes when a
  launch ends.
- **General → UI scale** (FR-SET-8): a choice of 80, 90, 100, 110, 125, 150 or 175 % (default
  100 %). Saving zooms the whole window (Electron zoom factor), so text, spacing and layout grow
  together; it is reapplied at every start. The View menu's Ctrl + = / Ctrl + - / Ctrl + 0 still
  zoom for the session only.
- **General → Theme sounds** (M4d, FR-THM-4, D7): one on/off switch and a volume slider (0–100 %,
  default on at 50 %) for the navigation sounds of every theme; the slider is disabled while sounds
  are off. An open theme follows a save at once.
- **Themes** (M4b–M4d, FR-THM-1, FR-THM-2, FR-THM-4): a card per bundled theme (name, description,
  pack status, **In use**, **Use this theme**, **Options**). The pack status reads `No pack` (the pack
  folder has no art and no valid `theme.json`) or `Art NN%` (menu art the pack covers itself: logo, background and, with
  video backgrounds on, video per menu item; wallpaper shown but optional). A click opens the
  coverage panel: the pack's version · author · description, per slot `have / total` with the
  missing menu items, the pack's warnings, **Preview without fallback** (the front-end shows that
  theme with pack art only, until the launcher closes; never saved) and **Rescan art** (re-reads
  the folders; an open theme uses the new files; a failure is shown in the panel). **Options** opens the theme's page; **All themes** goes
  back to the card (with an invalid value the page stays, says why and moves focus to the value). The page has **Reset to
  defaults** (clears the theme's entry) and two groups:
  - **Art**: logo style (text with the `logo/<variant>` folders found in the art as suggestions),
    background order (ordered list of `background/<style>` folders: add, move up/down, remove),
    video backgrounds, background zoom, game background order (fanart · video · screenshot) and
    game art (All systems or one enabled system → ordered media kinds).
  - **Theme settings**, for the keys the theme's schema has: filters in the menu (HyperSpin,
    Showcase) and HyperSpin's game list wheel and menu wheel (every key with its range; an empty
    box uses the default shown as placeholder, the menu wheel's being the game list wheel's).
  Every option shows the value that applies without the user's ("Default: …", or "Pack default:
  …" when the theme pack sets it) and **Use default** once the user set one. Values out of range
  show the range and disable Save. An open theme follows a save at once.
- **Backups**: table (time, what changed, size) with Restore and Export.
- **Sync** (M10b, FR-SET-5, D55): **Sync with my account** switch (off on every PC until turned
  on there), with what syncs and what never does (folders and storage locations, emulators and
  profiles, per-system settings, keys and passwords, kiosk mode). A status line: "Never synced on
  this PC.", "Syncing…" or "Last synced <date and time>."; the last error in red (can't reach
  NextLevel, needs a subscription, deleted on another PC so sync was turned off here, over 5 MB,
  another PC syncing at the same time). **Sync now** (when on) and **Delete synced data**, which
  asks first ("Delete from my account" / Cancel) and turns sync off on this PC. Syncs at start,
  10 s after a change, hourly and on Sync now; a locked kiosk refuses the three actions.
- **Kiosk** (M10b, FR-SET-6, US-D4, D54): **Kiosk mode** switch; turning it on asks for a
  **New PIN** and **PIN again** (4–8 digits, "Use 4 to 8 digits." / "The PINs don't match.");
  once on, typing a new PIN twice changes it. **While locked, hide**: Desktop, Settings, Theme
  switcher, Catalog, Account, Quit (all ticked at first), with the unlock help (hold Esc or
  Start 3 s; forgot the PIN → empty `reset-kiosk` file next to `NextLevel.exe`). **Save**
  (`kiosk.configure`, its own button: the section isn't part of the settings form) and **Lock
  now**. While locked: hidden apps leave the desktop icons and Start menu and can't be opened
  from the tray (the Menu Editor goes with Settings), Quit leaves the Start menu, and with the
  desktop hidden the front-end stays open (also when booting to the desktop) and its menu has
  no Desktop or Switch theme entry. Holding Esc or Start 3 s opens the **PIN pad**: dots for the
  digits, keys 1–9, ⌫, 0, OK (arrows/d-pad and select or A, or typed digits), Cancel; "Wrong
  PIN.", and after five "Too many tries. Try again in 60 s." with OK off.
- **About** (M10a, NFR-UPD-1, D53): product name, version, **Third-party licenses** (opens
  `resources\licenses.txt`), then **Updates**: a status line (not checked yet / up to date with the
  last check time / checking / downloading N% / ready — installs when NextLevel closes / network,
  signature or other error / development builds don't update / an unzipped copy can't update
  itself) with **Check now** (disabled while busy) or **Restart to update**; a zip copy names a
  newer version and offers **Open the download page**. Below, the schema form: **Update channel**
  (Stable / Beta) and **Check for updates automatically**.

## S10 Menu Editor

As built in M5b (FR-MENU-1..4, D8, D9):

- **Header:** menu picker (the active menu is marked "(active)"; while no menu is stored the
  generated one shows as "Default (not saved)" and Save stores it), New menu, Duplicate, Delete
  menu (asks), Set as active, an unsaved-changes dot, Undo (50 steps), Preview, Save.
  New/Duplicate open a dialog: name + start from *Copy of current* (new node ids) · *Generated
  from enabled systems* · *Empty*. Switching menus, New, Duplicate or closing the window with
  unsaved changes asks to discard them. A save over a newer version shows "This menu was changed
  elsewhere" with **Reload**.
- **Left:** virtualized tree with a search box (matches and their categories); drag and drop
  (upper third before, middle inside a category, lower third after); keyboard: ↑/↓ select, →/←
  expand/collapse, Alt+↑/↓ move, Alt+→ indent into the previous category, Alt+← outdent, F2
  rename (categories: name; references: display name), Delete asks; eye button shows/hides.
  Entries that can't open in themes are greyed with the reason: *System turned off*, *No games*,
  *Collection deleted*, *Smart filter deleted*, *System not in the catalog*, *Nothing in it
  shows*. **Add category** below the tree.
- **Right:** the selected node's form — kind, target picker with search (references; keeps the
  node id; a name equal to the old target's name follows), name (the art key), display name,
  short name, filter tabs (systems), visible. No theme override field yet (D9). Below it, **Not
  in this menu**: enabled systems with games, collections and smart filters no node names, each
  with **Add** (systems go under the category named after their manufacturer when one exists,
  otherwise at the end of the selected category or the root). Nothing is added on its own (D8).
- **Preview** opens the current theme fullscreen on the unsaved menu; Back at the top level or
  To desktop returns to the editor with the edits intact. It never records the theme as last
  used and games don't start from it.

## S11 Collections

No separate app (D11): collections live in the Library (S7). The tree lists them with counts
(**+** creates one); selecting one shows its games with a toolbar: sort (manual, title, year…),
Move up / Move down, **Add games…**, Rename, Delete. In manual order rows drag into a new place
(upper half of a row = before it, lower half = after it); dragging a selected row moves the whole
selection, in order. **Add games…** searches every system (2+ characters), lists results with a
checkbox (games already in are ticked and can't be changed) and adds the ticked ones at the end.
Remove from collection is in the game's context menu.

## S12 Account

Profile (Google name/email/avatar), plan + renewal date + "Manage billing" (opens portal),
devices list with Revoke, Sign out.

As built (M7b, D24): profile; "Default plan — billing not enabled" (admins: Administrator); last check time (or "Offline — access until …") with **Refresh**; devices (this PC marked, Revoke on the others; offline: "Can't reach NextLevel"); a note when Windows couldn't store the sign-in. With sign-in off (development, D25) it says so. As built (M8c): the plan line follows the subscription — "Basic · Monthly · Renews on 12 Nov 2026", "… · Ends on …" after cancelling in the Portal, "Payment failed — update your payment details" (an alert) for a failed payment, "Basic · Complimentary · until …" or "until revoked" for a grant; Stripe subscriptions get **Manage billing** (the Stripe Customer Portal in the browser). With billing off it is the M7 line.

## S13 Admin console screens

| Screen | Contents |
|---|---|
| Dashboard | KPI tiles (active subscribers, MRR, downloads 7d), recent signups, failed payments |
| Users | Table (email, role, plan, status, devices, last seen), filters; detail: grant comp, suspend, role, devices, audit trail |
| Plans | Table; editor: name, prices (Stripe price IDs), device limit, catalog scopes, archived |
| Catalog | Table (title, system, scope, license status, published); editor tabs: Metadata · Files (upload with progress, checksum) · Art · License (type, rights holder, permission document upload, terms) · Publish |
| Audit log | Filterable table: time, admin, action, target, diff |
| Settings | Grace period days, sign-up mode (open / allow-list / closed), allow-list emails, maintenance banner |

As built in M7c (D27): a sidebar (Users, Audit log, Settings, language, Sign out) and a sign-in page
(**Sign in with Google**; "This account isn't an admin" / "Sign-in was cancelled" on return).
**Users**: search (after a 300 ms pause), status filter, columns email · role · plan · status ·
devices · last seen, Load more. **User detail**: role select, Suspend (dialog, reason required) /
Unsuspend, devices with a confirmed Revoke, the audit trail; refusals for the last admin and for
your own account are explained. **Audit log**: admin-id and target-id filters, only the changed keys
shown. **Settings**: grace days (1–90), who can sign in (radio), allow-list (one email per line, bad
lines named), banner with a 280 counter; Save is enabled only when something changed. Dashboard
(D38) and Catalog come in M9.

As built in M8d (FR-ADM-2, US-F4): sidebar gains **Plans** and **Catalog scopes**. **Plans**: name
(link) with an Archived badge, slug, prices ("R$ 19,90 / month · … / year"), devices, scopes,
subscribers; **New plan**. **Plan editor**: slug (fixed after creation), name, device limit (1–20),
scope checkboxes, monthly and yearly Stripe price ids (the stored amount under each), Archived
(existing plans); Save only when something changed. Server refusals show on their field: a price
that is not the right interval, not active, unknown, already on another plan, in another currency
(on Yearly), or no billing provider; a taken slug; archiving Default. **Catalog scopes**: each scope
edits its name and description in place (Save per row); a New scope row adds one (taken slug
explained).
**Users** gains Access (All, Active, Payment failed, No access, Complimentary) and Plan filters;
the Plan column is the plan of each user's entitlement. **User detail** gains Subscription: the
current one ("Stripe · Basic · Active · renews …" with the Stripe subscription id as copyable
text, or "Complimentary · … · until …/until revoked" with **Revoke grant**, confirmed) and the
history (source, plan, status, end, created, granted by, note). **Grant complimentary access**
opens a dialog: plan (archived plans left out), optional last day (access ends at the end of that
day, UTC), note (required, ≤ 500); "This user pays through Stripe — they must cancel first" and
the other refusals show in the dialog.

As built in M9d (FR-ADM-3, US-F1, C10): sidebar gains **Catalog**. **Catalog**: search (title or
slug, 300 ms pause), status and scope filters, columns title (link) · system · scope · license
(No license, Not verified, Not started, Verified, Expired) · status · version, Load more; **New
item**: slug (fixed after creation), title, system, scope (a taken slug is explained on its
field); it then opens the editor. **Item editor** (`#/catalog/<id>/<tab>`): title, system ·
slug · version and a status badge over five tabs. *Metadata*: title, description, year,
players, developer, publisher, genre, scope; Save sends only what changed. *Files*: table
(file, role, size, SHA-256, **Replace…**, **Remove**); role + **Upload a file**; a progress bar
with its percentage, then "<name> uploaded: <size> · SHA-256 <hash>"; a name the system can't
use is explained before anything is sent ("…must end in .nes, … or .zip"); on a published
item Replace (or uploading a file with an existing name) and Remove ask first (the version goes
up, players see Update available); removing its last game file is explained. **Add a link**
(FR-CAT-9): file name + share link (Google Drive or archive.org; anything else is explained
before sending) with the role picked above; the row shows "Checking link…" (the item is read
again every 3 s), then the SHA-256 and the host, or "Link failed: <reason>" with **Retry** and
**Remove**; a ready link has **Check again** instead of Replace. *Art*: one row
per art kind (stored size and version, or None) with Upload/Remove. *License*: type, rights
holder, contact, terms, territories (country codes), starts/expires on (UTC days); a note that
saving replaces the license (evidence and verification start over), and on a published item a
warning plus a confirmation that it unpublishes it. Evidence: the uploaded file as a download
link, **Upload evidence** (off once verified), **Mark verified** disabled with "Upload the
evidence first." until there is evidence, then "Verified by <email> on <time>". *Publish*:
When it leaves the catalog — Keep / Remove radios, none picked until the admin picks one,
saved at once; **Starter set** checkbox; "Status: …"; "Before publishing" lists every
blocker and **Publish** stays disabled until it is empty; **Unpublish** asks first.

As built in M9d (FR-ADM-6, D49): **Dashboard** is the landing page (`#/`, first in the sidebar).
Tiles: Active subscribers (total, "12 paying · 3 complimentary"), MRR (one amount per currency,
or "No paid subscriptions yet."), Downloads, last 7 days. **Downloads per day** for the last 30
UTC days: one-hue columns with a tooltip per day ("Oct 25 7 downloads") and **Show as table**;
with no downloads it says so instead. Then three tables: Top items, last 30 days (title links to
the item), Latest sign-ups (email links to the user, joined), Failed payments (email, paid
until), each with its own empty text.
