import { app, BrowserWindow, dialog, ipcMain, protocol, safeStorage, shell } from 'electron';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  AppErrorException,
  MUSEUM_IMAGE_EXTENSIONS,
  uiScaleFactor,
  type ExportFormat,
} from '@nextlevel/shared';
import { emulatorPresets, systemCatalog } from '@nextlevel/system-catalog';
import { v7 as uuidv7 } from 'uuid';
import { createAuth } from './auth/startAuth.ts';
import { createHandlers } from './handlers.ts';
import { createEventSink, type EmitEvent } from './ipc/events.ts';
import { registerIpcRouter } from './ipc/register.ts';
import { createIpcRouter } from './ipc/router.ts';
import { MuseumImageStore } from './systems/MuseumImageStore.ts';
import { initLogger, logger as log } from './log.ts';
import { externalUrlAllowed, isAllowedNavigation } from './navigation.ts';
import { ArtIndexService } from './frontend/ArtIndexService.ts';
import { createMenuWatch } from './menus/menuWatch.ts';
import { createNextlevelHandler, NEXTLEVEL_SCHEME } from './protocol/register.ts';
import { RemoteImageCache } from './remoteImages/RemoteImageCache.ts';
import { accountOf, createScraperClient } from './scraper/runtime.ts';
import { SCREENSCRAPER_URL } from './scraper/screenscraper/client.ts';
import { SecretStore } from './secrets/SecretStore.ts';
import { SettingsService } from './settings/SettingsService.ts';
import { startCatalog } from './catalog/startCatalog.ts';
import { startSync } from './sync/startSync.ts';
import type { SyncService } from './sync/SyncService.ts';
import { markSetupAtBoot } from './settings/setupComplete.ts';
import { currentSettings, startLibrary, type LibraryHost } from './startLibrary.ts';
import { preparePortable, setPortablePaths } from './portable/boot.ts';
import { startUpdates } from './update/startUpdates.ts';
import { KioskService } from './kiosk/KioskService.ts';
import { createCloseGuard } from './kiosk/closeGuard.ts';
import type { UpdateService } from './update/UpdateService.ts';
import { electronPaths } from './portable/portableRoot.ts';

// D50: everything the launcher writes lives in its own folder; set before `ready`.
const portable = setPortablePaths();
// One launcher at a time: two would race moving old data in and writing the same files.
if (!app.requestSingleInstanceLock()) app.exit(0);
const dataDir = portable.data;
// Must happen before the app is ready (FR-THM-6).
protocol.registerSchemesAsPrivileged([NEXTLEVEL_SCHEME]);
const logsDir = electronPaths(dataDir).logs;
initLogger(logsDir);

const devServerUrl = app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL'];
const rendererPage = join(import.meta.dirname, '../renderer/index.html');
const rendererPageUrl = pathToFileURL(rendererPage).href;
const JSON_FILES = [{ name: 'JSON', extensions: ['json'] }];

function openExternally(url: string): void {
  if (externalUrlAllowed(url)) {
    shell.openExternal(url).catch((error: unknown) => {
      log.error({ url, error }, 'could not open external URL');
    });
  }
}

function setOpenAtLogin(openAtLogin: boolean): void {
  // In development this would register electron.exe itself, so it only applies when packaged.
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin });
  else log.info({ openAtLogin }, 'start with Windows skipped in development');
}

/** Zooms every launcher window (FR-SET-8): text and layout scale together. */
function setUiScale(factor: number): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.setZoomFactor(factor);
  }
}

/** `uiScale` is read at every page load: Chromium resets the zoom when the page reloads. */
function createWindow(
  uiScale: () => number,
  onClose: (event: { preventDefault(): void }) => void,
): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'NextLevel',
    // Hidden until the first paint (the static splash in index.html), on the splash's own
    // background, so startup never flashes an empty white window.
    show: false,
    backgroundColor: '#05070c',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });
  window.on('close', onClose);
  // FR-SHELL-6: open maximized; 1280×800 is the size it restores to.
  window.once('ready-to-show', () => {
    window.maximize();
    window.show();
  });

  // Security doc §3: no remote content in app windows; https links go to the system browser.
  window.webContents.setWindowOpenHandler(({ url }) => {
    openExternally(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (isAllowedNavigation(url, devServerUrl, rendererPageUrl)) return;
    event.preventDefault();
    openExternally(url);
  });

  window.webContents.on('did-finish-load', () => {
    window.webContents.setZoomFactor(uiScale());
  });

  const loading = devServerUrl ? window.loadURL(devServerUrl) : window.loadFile(rendererPage);
  loading.catch((error: unknown) => {
    log.error({ error }, 'could not load the renderer');
    // ready-to-show may never come then: show the window anyway rather than nothing at all.
    if (!window.isDestroyed()) window.show();
  });
  return window;
}

let mainWindow: BrowserWindow | null = null;

/** The launcher window after a game: it stayed up behind the emulator (launch screen); focus returns. */
const launcherWindow = {
  restore: () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  },
};

// menus.changed also goes out when a game or settings change alters what the menu can show.
const menuWatch = createMenuWatch(
  createEventSink(
    () =>
      BrowserWindow.getAllWindows()
        .map((window) => window.webContents)
        .filter((contents) => !contents.isDestroyed()),
    log,
  ),
  log,
);
/** Set once sync starts (after sign-in is set up); changes it syncs reach it (D55). */
let sync: SyncService | undefined;
const SYNCED_EVENTS: ReadonlySet<string> = new Set([
  'settings.changed',
  'library.changed',
  'menus.changed',
]);
const emit: EmitEvent = (event, payload) => {
  menuWatch.emit(event, payload);
  if (SYNCED_EVENTS.has(event)) sync?.notify();
};

/** A Save dialog for a JSON file; null when cancelled. */
async function pickJsonSavePath(defaultName: string): Promise<string | null> {
  const window = BrowserWindow.getFocusedWindow();
  const options = { defaultPath: defaultName, filters: JSON_FILES };
  const result = await (window
    ? dialog.showSaveDialog(window, options)
    : dialog.showSaveDialog(options));
  return result.canceled || !result.filePath ? null : result.filePath;
}

const EXPORT_FILES: Record<ExportFormat, Array<{ name: string; extensions: string[] }>> = {
  csv: [{ name: 'CSV', extensions: ['csv'] }],
  json: JSON_FILES,
  gamelistXml: [{ name: 'gamelist.xml', extensions: ['xml'] }],
};

/** A Save dialog for a game list export (FR-LIB-11); null when cancelled. */
async function pickExportPath(defaultName: string, format: ExportFormat): Promise<string | null> {
  const window = BrowserWindow.getFocusedWindow();
  const options = { defaultPath: defaultName, filters: EXPORT_FILES[format] };
  const result = await (window
    ? dialog.showSaveDialog(window, options)
    : dialog.showSaveDialog(options));
  return result.canceled || !result.filePath ? null : result.filePath;
}

/** A Save dialog for the Delete later cleanup script (FR-LIB-20); null when cancelled. */
async function pickScriptPath(defaultName: string): Promise<string | null> {
  const window = BrowserWindow.getFocusedWindow();
  const options = {
    defaultPath: defaultName,
    filters: [{ name: 'PowerShell', extensions: ['ps1'] }],
  };
  const result = await (window
    ? dialog.showSaveDialog(window, options)
    : dialog.showSaveDialog(options));
  return result.canceled || !result.filePath ? null : result.filePath;
}

/** An Open dialog for a gamelist.xml to import into a system (FR-LIB-11); null when cancelled. */
async function pickGamelistPath(): Promise<string | null> {
  // End-to-end tests can't drive the native dialog; development builds only.
  const e2eFile = app.isPackaged ? undefined : process.env['NEXTLEVEL_E2E_PICK_GAMELIST'];
  if (e2eFile) return e2eFile;
  const window = BrowserWindow.getFocusedWindow();
  const options = {
    properties: ['openFile' as const],
    filters: [{ name: 'gamelist.xml', extensions: ['xml'] }],
  };
  const result = await (window
    ? dialog.showOpenDialog(window, options)
    : dialog.showOpenDialog(options));
  return result.canceled ? null : (result.filePaths[0] ?? null);
}

/** Set in start(); settings changes reach it once it exists. */
let updates: UpdateService | undefined;
/** Set in start() once the library is open: settings changes may change folder filters. */
let applyFolderFilters: (() => void) | undefined;

async function start(): Promise<void> {
  if (!(await preparePortable(portable))) return;
  const settings = new SettingsService({
    dir: dataDir,
    clock: () => new Date(),
    log,
    onChanged: (snapshot) => {
      emit('settings.changed', snapshot);
      updates?.applySettings();
      applyFolderFilters?.();
    },
    dialogs: {
      pickExportPath: pickJsonSavePath,
      pickImportPath: async () => {
        const window = BrowserWindow.getFocusedWindow();
        const options = { filters: JSON_FILES, properties: ['openFile' as const] };
        const result = await (window
          ? dialog.showOpenDialog(window, options)
          : dialog.showOpenDialog(options));
        return result.canceled ? null : (result.filePaths[0] ?? null);
      },
    },
  });
  await settings.load();
  const adopted = await settings.adoptRoot(portable.root);
  // Kiosk (FR-SET-6, D54): locked at every start; `reset-kiosk` next to the exe turns it off.
  const kiosk = new KioskService({
    settings: () => currentSettings(settings).kiosk,
    update: async (change) => {
      const result = await settings.update(change);
      if (!result.ok) throw new AppErrorException(result.error);
    },
    clock: () => new Date(),
    emit,
    log,
  });
  await kiosk.resetIfRequested(portable.root);
  // Set by before-quit: quits NextLevel starts itself close the window; the X and Alt+F4 ask the
  // kiosk first.
  let quitting = false;
  app.on('before-quit', () => {
    quitting = true;
  });
  const closeGuard = createCloseGuard({
    guard: () => {
      kiosk.guard('quit');
    },
    quitting: () => quitting,
  });
  // A theme switch right before quitting must still be remembered (FR-THM-5).
  let settingsSettled = false;
  app.on('before-quit', (event) => {
    if (settingsSettled) return;
    event.preventDefault();
    // Capped, so a stuck disk can't keep the app from quitting.
    const capped = new Promise<void>((resolve) => setTimeout(resolve, 3000));
    void Promise.race([settings.idle(), capped]).finally(() => {
      settingsSettled = true;
      app.quit();
    });
  });
  const secrets = new SecretStore(
    join(dataDir, 'secrets.bin'),
    {
      available: () => safeStorage.isAsyncEncryptionAvailable(),
      encrypt: (text) => safeStorage.encryptStringAsync(text),
      decrypt: async (data) => {
        const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(data);
        return { text: result, reEncrypt: shouldReEncrypt };
      },
    },
    log,
  );
  // e2e points the client at a local fake ScreenScraper; packaged builds never read the variable.
  const scraperUrl = app.isPackaged ? undefined : process.env['NEXTLEVEL_SCREENSCRAPER_URL'];
  const scraper = createScraperClient({
    fetch: (input, init) => fetch(input, init),
    secrets,
    cacheFile: join(dataDir, 'scraper-cache.sqlite'),
    baseUrl: scraperUrl ?? SCREENSCRAPER_URL,
    log,
  });
  app.on('will-quit', () => {
    scraper.cache.close();
  });
  let libraryParts: Parameters<NonNullable<LibraryHost['onOpened']>>[0] | null = null;
  const library = startLibrary(settings, scraper.client, scraper.quota, {
    dataDir,
    root: portable.root,
    emit,
    menuWatch,
    launcherWindow,
    tempDir: electronPaths(dataDir).temp,
    baseEnv: portable.originalEnv,
    moved: adopted.movedFrom ? { from: adopted.movedFrom, to: portable.root } : null,
    geminiKey: () => secrets.get('gemini.apiKey'),
    pickGamelist: pickGamelistPath,
    onOpened: (parts) => {
      libraryParts = parts;
    },
  });
  applyFolderFilters = library?.syncFolderFilters;
  // Set once sign-in is set up (below); the protocol handler asks it for catalog art.
  const catalogRef: { current: ReturnType<typeof startCatalog> | undefined } = {
    current: undefined,
  };
  const artPaths = () => {
    const { assetsPath, themesPath } = currentSettings(settings).storage;
    return { assetsPath, themesPath };
  };
  // Node's global `fetch` on purpose: no cookie jar. Electron's `net.fetch` would send Chromium
  // session cookies and use its proxy settings.
  const remoteImages = new RemoteImageCache({
    dir: join(dataDir, 'cache', 'remote-images'),
    fetcher: fetch,
    now: Date.now,
  });
  const museumImages = new MuseumImageStore({
    root: join(dataDir, 'museum'),
    newId: uuidv7,
    log,
  });
  protocol.handle(
    'nextlevel',
    createNextlevelHandler({
      mediaPath: (gameId, kind) => library?.media.path(gameId, kind) ?? null,
      scrapeThumb: (id) => library?.scrape.thumbnail(id) ?? Promise.resolve(null),
      launchboxThumb: (id) => library?.launchboxScrape.thumbnail(id) ?? Promise.resolve(null),
      // The catalog starts after sign-in is set up (below); until then there is no art.
      catalogArt: (itemId, kind) => catalogRef.current?.art(itemId, kind) ?? Promise.resolve(null),
      remoteImage: (url) => remoteImages.get(url),
      museumImage: (systemId, file) => museumImages.path(systemId, file),
      paths: artPaths,
    }),
  );

  const signIn = createAuth({
    isPackaged: app.isPackaged,
    env: process.env,
    builtApiUrl: import.meta.env.MAIN_VITE_API_URL,
    secrets,
    emit,
    log,
    appVersion: app.getVersion(),
    language: () => currentSettings(settings).general.language,
    openExternal: (url) => shell.openExternal(url),
    // e2e (development builds only): Download my data saves without a dialog.
    pickSavePath: (name) => {
      const e2eFile = app.isPackaged ? undefined : process.env['NEXTLEVEL_E2E_PICK_FILE'];
      return e2eFile ? Promise.resolve(e2eFile) : pickJsonSavePath(name);
    },
  });
  app.on('will-quit', () => {
    signIn.dispose();
  });
  // The catalog needs the library and a sign-in (none with sign-in off, D25).
  const opened = libraryParts as Parameters<NonNullable<LibraryHost['onOpened']>>[0] | null;
  const gameCatalog =
    opened && signIn.catalog
      ? startCatalog({
          ...opened,
          settings,
          // Packaged: <NextLevel folder>\Catalog (D45, D50). Development (and e2e): inside the
          // data folder, never the repo.
          root: app.isPackaged ? portable.root : dataDir,
          dataDir,
          api: signIn.catalog.api,
          session: signIn.catalog.service,
          emit,
          log,
          // End-to-end tests pause a download mid-way; development builds only.
          fileDelayMs: app.isPackaged
            ? 0
            : Number(process.env['NEXTLEVEL_E2E_DOWNLOAD_DELAY_MS'] ?? 0),
        })
      : undefined;
  catalogRef.current = gameCatalog;
  // Settings sync (FR-SET-5, D55): signed-in subscribers only, so none with sign-in off.
  sync = signIn.catalog
    ? startSync({
        settings,
        library: opened,
        auth: signIn.catalog.service,
        api: signIn.catalog.api,
        dataDir,
        emit,
        log,
      })
    : undefined;
  app.on('will-quit', () => {
    sync?.dispose();
  });
  // After the library, so a slow first check never delays it (D53).
  updates = startUpdates({
    root: portable.root,
    dataDir,
    settings: () => currentSettings(settings).updates,
    emit,
    log,
  });
  const handlers = createHandlers({
    settings,
    appVersion: () => app.getVersion(),
    quit: () => {
      app.quit();
    },
    paths: {
      data: dataDir,
      logs: logsDir,
      // Written by scripts/licenses.ts before packaging (release workflow).
      licenses: app.isPackaged
        ? join(process.resourcesPath, 'licenses.txt')
        : join(app.getAppPath(), 'resources', 'licenses.txt'),
    },
    openPath: (path) => shell.openPath(path),
    setOpenAtLogin,
    setUiScale,
    log,
    catalog: systemCatalog,
    library,
    artIndex: new ArtIndexService({ paths: artPaths }),
    clock: () => new Date(),
    emit,
    revealFile: (path) => {
      shell.showItemInFolder(path);
    },
    pathExists: existsSync,
    newId: uuidv7,
    secrets,
    auth: signIn.auth,
    ...(gameCatalog ? { gameCatalog } : {}),
    updates,
    kiosk,
    ...(sync ? { sync } : {}),
    openExternal: (url) => shell.openExternal(url),
    scraperAccount: () => accountOf(scraper.client, scraper.quota),
    scraperSystems: (opts) => scraper.client.systems(opts),
    presets: emulatorPresets,
    pickFile: async (title) => {
      const e2eFile = app.isPackaged ? undefined : process.env['NEXTLEVEL_E2E_PICK_FILE'];
      if (e2eFile) return e2eFile;
      const window = BrowserWindow.getFocusedWindow();
      const options = {
        properties: ['openFile' as const],
        filters: [{ name: 'Programs', extensions: ['exe'] }],
        ...(title ? { title } : {}),
      };
      const result = await (window
        ? dialog.showOpenDialog(window, options)
        : dialog.showOpenDialog(options));
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
    museumImages,
    pickImages: async (title) => {
      // End-to-end tests can't drive the native dialog; development builds only.
      const e2eImages = app.isPackaged ? undefined : process.env['NEXTLEVEL_E2E_PICK_IMAGES'];
      if (e2eImages) return e2eImages.split(';').filter((path) => path.length > 0);
      const window = BrowserWindow.getFocusedWindow();
      const options = {
        properties: ['openFile' as const, 'multiSelections' as const],
        filters: [{ name: 'Images', extensions: [...MUSEUM_IMAGE_EXTENSIONS] }],
        ...(title ? { title } : {}),
      };
      const result = await (window
        ? dialog.showOpenDialog(window, options)
        : dialog.showOpenDialog(options));
      return result.canceled ? [] : result.filePaths;
    },
    pickExportPath,
    pickScriptPath,
    pickFolder: async (title, defaultPath) => {
      // End-to-end tests can't drive the native dialog; development builds only.
      const e2eFolder = app.isPackaged ? undefined : process.env['NEXTLEVEL_E2E_PICK_FOLDER'];
      if (e2eFolder) return e2eFolder;
      const window = BrowserWindow.getFocusedWindow();
      const options = {
        properties: ['openDirectory' as const],
        ...(title ? { title } : {}),
        ...(defaultPath ? { defaultPath } : {}),
      };
      const result = await (window
        ? dialog.showOpenDialog(window, options)
        : dialog.showOpenDialog(options));
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
  });
  registerIpcRouter(ipcMain, createIpcRouter(handlers, log));
  // D48: an existing install never sees the first-run wizard; decided before the window opens.
  await markSetupAtBoot(
    settings,
    library?.repo.systemCounts().reduce((sum, row) => sum + row.games, 0) ?? 0,
    // e2e (development builds only): the other tests start at the desktop.
    { skip: !app.isPackaged && process.env['NEXTLEVEL_E2E_SETUP'] === 'skip', log },
  );
  const uiScale = () => uiScaleFactor(currentSettings(settings).general.uiScale);
  mainWindow = createWindow(uiScale, closeGuard);
  // The gate shows "checking" until boot routing (F2) settles; it never blocks the window.
  signIn.start().catch((error: unknown) => {
    log.error({ error }, 'sign-in could not start');
  });
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow(uiScale, closeGuard);
  });
}

app
  .whenReady()
  .then(start)
  .catch((error: unknown) => {
    log.error({ error }, 'launcher failed to start');
    app.exit(1);
  });

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
