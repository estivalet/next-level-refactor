import {
  AppErrorException,
  ERROR_CODES,
  type EmulatorPreset,
  type SystemDefinition,
  type AppPathKey,
  type ExportFormat,
  type Result,
  type ScraperAccount,
  type ScraperSystem,
  type SettingsSnapshot,
  uiScaleFactor,
} from '@nextlevel/shared';
import { mkdir } from 'node:fs/promises';
import { withCustomSystems } from '@nextlevel/system-catalog';
import type { EmitEvent } from './ipc/events.ts';
import type { IpcHandlers } from './ipc/router.ts';
import type { LaunchService } from './launch/LaunchService.ts';
import type { ArtIndexService } from './frontend/ArtIndexService.ts';
import type { FrontendService } from './frontend/FrontendService.ts';
import { createFrontendHandlers } from './frontendHandlers.ts';
import { createLaunchHandlers } from './launchHandlers.ts';
import type { GamelistImportService } from './gamelist/GamelistImportService.ts';
import type { CollectionRepository } from './library/CollectionRepository.ts';
import type { GameExportReader } from './library/GameExportReader.ts';
import type { GameRepository } from './library/GameRepository.ts';
import type { LaunchRepository } from './library/LaunchRepository.ts';
import type { LibraryRepository } from './library/LibraryRepository.ts';
import type { MediaRepository } from './library/MediaRepository.ts';
import type { SmartFilterRepository } from './library/SmartFilterRepository.ts';
import type { SystemInfoRepository } from './library/SystemInfoRepository.ts';
import type { SystemPersonalRepository } from './library/SystemPersonalRepository.ts';
import type { MenuRepository } from './menus/MenuRepository.ts';
import { createLibraryHandlers } from './libraryHandlers.ts';
import { createSmartFilterHandlers } from './library/smartFilterHandlers.ts';
import { createCredentialHandlers } from './scraper/credentialHandlers.ts';
import { createBatchHandlers } from './scraper/batch/batchHandlers.ts';
import type { BatchScrapeService } from './scraper/batch/BatchScrapeService.ts';
import { createAuthHandlers, type AuthApi } from './auth/authHandlers.ts';
import {
  createCatalogHandlers,
  UNAVAILABLE_CATALOG,
  type CatalogApi,
} from './catalog/catalogHandlers.ts';
import { createScrapeHandlers } from './scraper/scrapeHandlers.ts';
import { createLaunchBoxHandlers } from './launchbox/launchboxHandlers.ts';
import { createUpdateHandlers } from './update/updateHandlers.ts';
import { createRendererErrorHandler } from './rendererErrorHandler.ts';
import { createKioskHandlers } from './kiosk/kioskHandlers.ts';
import { createSyncHandlers } from './sync/syncHandlers.ts';
import type { SyncService } from './sync/SyncService.ts';
import { withKioskGuards } from './kiosk/kioskGuards.ts';
import type { KioskService } from './kiosk/KioskService.ts';
import type { UpdateService } from './update/UpdateService.ts';
import { createGeminiHandlers } from './gemini/geminiHandlers.ts';
import type { GeminiClient } from './gemini/GeminiClient.ts';
import type { GeminiService } from './gemini/GeminiService.ts';
import type { GeminiBatchService } from './gemini/GeminiBatchService.ts';
import type { LaunchBoxService } from './launchbox/LaunchBoxService.ts';
import type { LaunchBoxScrapeService } from './launchbox/LaunchBoxScrapeService.ts';
import type { ScrapeService } from './scraper/ScrapeService.ts';
import type { SecretsLike } from './secrets/SecretStore.ts';
import { createMenuHandlers } from './menus/menuHandlers.ts';
import type { MuseumImageStore } from './systems/MuseumImageStore.ts';
import { createSystemInfoHandlers } from './systems/systemInfoHandlers.ts';
import { createImportHandlers } from './import/importHandlers.ts';
import type { ImportService } from './import/ImportService.ts';
import type { ScanService } from './scan/ScanService.ts';
import type { SettingsService } from './settings/SettingsService.ts';

export interface MainDeps {
  settings: SettingsService;
  appVersion: () => string;
  quit: () => void;
  /** `licenses`: the third-party licenses file shipped in resources (About → Licenses). */
  paths: { data: string; logs: string; licenses: string };
  /** Opens a folder in the OS; resolves an error message, or '' on success (Electron's shell). */
  openPath: (path: string) => Promise<string>;
  setOpenAtLogin: (enabled: boolean) => void;
  /** Sets the launcher window's zoom factor (FR-SET-8). */
  setUiScale: (factor: number) => void;
  log: {
    warn(context: object, msg: string): void;
    /** Renderer crash reports (NFR-REL-2); falls back to warn. */
    error?(context: Record<string, unknown>, msg: string): void;
  };
  catalog: () => readonly SystemDefinition[];
  /** Native folder dialog; null when cancelled. */
  /** `defaultPath`: where the dialog opens (an existing folder), else where Windows last left it. */
  pickFolder: (title?: string, defaultPath?: string) => Promise<string | null>;
  /** Native file dialog for an emulator executable; null when cancelled. */
  pickFile: (title?: string) => Promise<string | null>;
  /** Native multi-select image dialog (FR-MUS-8); empty when cancelled. */
  pickImages: (title?: string) => Promise<string[]>;
  /** Stored museum gallery images (FR-MUS-8). */
  museumImages: Pick<MuseumImageStore, 'add' | 'keepOnly'>;
  /** Native Save dialog for a game list export (FR-LIB-11); null when cancelled. */
  pickExportPath: (defaultName: string, format: ExportFormat) => Promise<string | null>;
  /** Native Save dialog for the Delete later cleanup script (FR-LIB-20); null when cancelled. */
  pickScriptPath: (defaultName: string) => Promise<string | null>;
  presets: () => readonly EmulatorPreset[];
  /** null when `library.db` could not be opened; library channels then fail. */
  library: {
    repo: LibraryRepository;
    media: MediaRepository;
    frontend: FrontendService;
    scan: ScanService;
    games: GameRepository;
    exports: GameExportReader;
    collections: CollectionRepository;
    launches: LaunchRepository;
    launch: LaunchService;
    menus: MenuRepository;
    smartFilters: SmartFilterRepository;
    systemInfo: SystemInfoRepository;
    systemPersonal: SystemPersonalRepository;
    importer: ImportService;
    /** gamelist.xml import into one system (FR-LIB-11, US-C15). */
    gamelists: Pick<GamelistImportService, 'pick' | 'apply'>;
    scrape: Pick<ScrapeService, 'search' | 'preview' | 'apply' | 'thumbnail'>;
    batch: Pick<
      BatchScrapeService,
      'begin' | 'pause' | 'resume' | 'cancel' | 'status' | 'details' | 'items'
    >;
    launchbox: LaunchBoxService;
    launchboxScrape: Pick<LaunchBoxScrapeService, 'search' | 'preview' | 'apply' | 'thumbnail'>;
    gemini: Pick<GeminiService, 'ask' | 'stored' | 'apply' | 'dismiss'>;
    geminiClient: Pick<GeminiClient, 'test'>;
    geminiBatch: Pick<GeminiBatchService, 'start' | 'pause' | 'resume' | 'cancel' | 'status'>;
  } | null;
  /** Theme art lists (FR-THM-2); works without the library. */
  artIndex: Pick<ArtIndexService, 'index'>;
  clock: () => Date;
  emit: EmitEvent;
  /** Shows a file (or folder) selected in the OS file manager. */
  revealFile: (path: string) => void;
  pathExists: (path: string) => boolean;
  /** UUIDv7 for menus and menu nodes. */
  newId: () => string;
  /** OS-encrypted secrets (`secrets.bin`, FR-SCR-3). */
  secrets: SecretsLike;
  /** Settings → Scraper → Test: one ScreenScraper request with the stored credentials. */
  scraperAccount: () => Promise<ScraperAccount>;
  /** ScreenScraper's system list (cached 30 days unless `refresh`). */
  scraperSystems: (opts: { refresh?: boolean | undefined }) => Promise<ScraperSystem[]>;
  /** Sign-in and the entitlement (FR-AUTH-*); `DISABLED_AUTH` when sign-in is off. */
  auth: AuthApi;
  /** Catalog games and downloads (FR-CAT-*); unavailable until it is wired (M9e). */
  gameCatalog?: CatalogApi;
  /** Updates (NFR-UPD-1); absent in tests that don't wire them (acts as a development build). */
  updates?: Pick<UpdateService, 'state' | 'check' | 'restart'>;
  /** Kiosk mode (FR-SET-6); absent in tests that don't wire it (kiosk off, nothing guarded). */
  kiosk?: Pick<KioskService, 'state' | 'unlock' | 'lock' | 'configure' | 'guard'>;
  /** Settings sync (FR-SET-5); absent without sign-in (sync off). */
  sync?: Pick<SyncService, 'state' | 'setEnabled' | 'sync' | 'deleteRemote'>;
  /** Opens a web page in the browser (Electron's shell). */
  openExternal?: (url: string) => Promise<void>;
}

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new AppErrorException(result.error);
  return result.value;
}

/** Every IPC channel's main-process implementation. */
export function createHandlers(deps: MainDeps): IpcHandlers {
  const { settings } = deps;
  const folders = (): Record<AppPathKey, string> => ({
    data: deps.paths.data,
    backups: settings.paths.backups,
    logs: deps.paths.logs,
    licenses: deps.paths.licenses,
  });
  // The shipped catalog plus the user's systems (FR-EMU-11). `systems.catalog` stays the shipped
  // list: the renderer adds the custom systems from the settings it already has.
  const allSystems = () => {
    const loaded = settings.get();
    return withCustomSystems(
      deps.catalog(),
      loaded.kind === 'ok' ? loaded.snapshot.settings.customSystems : [],
    );
  };

  // Settings that affect the OS or the window are applied after every successful write.
  const applied = (snapshot: SettingsSnapshot): SettingsSnapshot => {
    deps.setOpenAtLogin(snapshot.settings.general.startWithWindows);
    deps.setUiScale(uiScaleFactor(snapshot.settings.general.uiScale));
    return snapshot;
  };

  const library = () => {
    if (!deps.library) {
      throw new AppErrorException({
        code: 'LIBRARY_UNAVAILABLE',
        message: ERROR_CODES.LIBRARY_UNAVAILABLE,
      });
    }
    return deps.library;
  };

  const all: IpcHandlers = {
    ...createRendererErrorHandler({
      error: (context, msg) => {
        if (deps.log.error) deps.log.error(context, msg);
        else deps.log.warn(context, msg);
      },
    }),
    ...createLibraryHandlers(deps),
    ...createSmartFilterHandlers({ smartFilters: () => library().smartFilters, emit: deps.emit }),
    ...createMenuHandlers({
      menus: () => library().menus,
      generatedDraft: () => library().frontend.generatedDraft(deps.newId),
      newId: deps.newId,
      emit: deps.emit,
    }),
    ...createSystemInfoHandlers({
      systems: allSystems,
      customSystems: () => {
        const loaded = settings.get();
        return loaded.kind === 'ok' ? loaded.snapshot.settings.customSystems : [];
      },
      repo: () => deps.library?.systemInfo ?? null,
      personal: () => deps.library?.systemPersonal ?? null,
      images: deps.museumImages,
      pickImages: () => deps.pickImages(),
      emit: deps.emit,
      log: deps.log,
    }),
    ...createImportHandlers({
      importer: () => library().importer,
      folderExists: (dir) => Promise.resolve(deps.pathExists(dir)),
    }),
    ...createFrontendHandlers({
      frontend: () => library().frontend,
      artIndex: deps.artIndex,
      // A write only when the theme changed: each write keeps a settings backup.
      rememberTheme: async (themeId) => {
        const current = settings.get();
        if (current.kind === 'ok' && current.snapshot.settings.themes.lastUsed === themeId) return;
        unwrap(
          await settings.update((next) => ({
            ...next,
            themes: { ...next.themes, lastUsed: themeId },
          })),
        );
      },
    }),
    ...createCredentialHandlers({ secrets: deps.secrets, account: deps.scraperAccount }),
    ...createBatchHandlers({ batch: () => library().batch }),
    ...createGeminiHandlers({ secrets: deps.secrets, library }),
    ...createLaunchBoxHandlers({
      service: () => library().launchbox,
      updateSettings: async (change) => {
        unwrap(await settings.update(change));
      },
      systemExists: (systemId) => allSystems().some((system) => system.id === systemId),
    }),
    ...createAuthHandlers(deps.auth),
    ...createCatalogHandlers(deps.gameCatalog ?? UNAVAILABLE_CATALOG),
    ...createUpdateHandlers(deps.updates, deps.openExternal ?? (() => Promise.resolve())),
    ...createKioskHandlers(deps.kiosk),
    ...createSyncHandlers(deps.sync),
    ...createScrapeHandlers({
      service: () => library().scrape,
      launchbox: () => library().launchboxScrape,
      systems: deps.scraperSystems,
      updateSettings: async (change) => {
        unwrap(await settings.update(change));
      },
      systemExists: (systemId) => allSystems().some((system) => system.id === systemId),
    }),
    ...createLaunchHandlers({
      launch: () => {
        const { launch, launches } = library();
        return { service: launch, launches };
      },
      emit: deps.emit,
      presets: deps.presets,
      pickFile: deps.pickFile,
    }),
    'app.version': () => deps.appVersion(),
    'app.quit': () => {
      deps.quit();
    },
    'app.paths': () => ({ ...folders(), settings: settings.paths.settings }),
    'app.openPath': async ({ key }) => {
      const path = folders()[key];
      // The backups and logs folders only appear after the first backup or log line.
      if (key !== 'licenses') await mkdir(path, { recursive: true });
      const failure = await deps.openPath(path);
      if (failure) deps.log.warn({ key, path, failure }, 'could not open folder');
    },
    'app.pickFolder': ({ title, startIn }) =>
      deps.pickFolder(
        title,
        startIn?.find((path) => deps.pathExists(path)),
      ),
    'systems.catalog': () => [...deps.catalog()],
    'systems.list': () => {
      const counts = new Map(
        library()
          .repo.systemCounts()
          .map((row) => [row.systemId, row]),
      );
      const loaded = settings.get();
      const own = loaded.kind === 'ok' ? loaded.snapshot.settings.systems : {};
      return allSystems().map((system) => ({
        id: system.id,
        enabled: own[system.id]?.enabled ?? false,
        games: counts.get(system.id)?.games ?? 0,
        missing: counts.get(system.id)?.missing ?? 0,
        review: counts.get(system.id)?.review ?? 0,
      }));
    },
    'scan.start': ({ systemIds }) => library().scan.start(systemIds),
    'scan.cancel': () => library().scan.cancel(),
    'scan.status': () => library().scan.status(),
    'settings.get': () => settings.get(),
    'settings.save': async ({ settings: next, baseRevision }) =>
      applied(unwrap(await settings.save(next, baseRevision))),
    'settings.reset': async () => applied(await settings.reset()),
    'settings.backups.list': () => settings.listBackups(),
    'settings.backups.restore': async ({ id }) => applied(unwrap(await settings.restore(id))),
    'settings.export': async () => unwrap(await settings.exportTo()),
    'settings.import': async () => {
      const result = unwrap(await settings.importFrom());
      if (result.status === 'imported') applied(result.snapshot);
      return result;
    },
  };
  // Kiosk (FR-SET-6): the parts it hides are refused here too, not only hidden in the renderer.
  const { kiosk } = deps;
  return kiosk
    ? withKioskGuards(all, (part) => {
        kiosk.guard(part);
      })
    : all;
}
