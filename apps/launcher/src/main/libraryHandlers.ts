import { AppErrorException, ERROR_CODES, defaultSettings } from '@nextlevel/shared';
import { findSystem, withCustomSystems } from '@nextlevel/system-catalog';
import { dirname } from 'node:path';
import { collectCleanupFiles } from './export/cleanupFiles.ts';
import { exportCleanupScript } from './export/exportCleanupScript.ts';
import { exportGames } from './export/exportGames.ts';
import { mainText } from './i18n/mainText.ts';
import { systemFolderName } from './library/expectedPath.ts';
import type { MainDeps } from './handlers.ts';
import type { IpcHandlers } from './ipc/router.ts';
import type { LaunchChannel } from './launchHandlers.ts';

type LibraryChannel = Exclude<
  Extract<keyof IpcHandlers, `library.${string}` | `collections.${string}`>,
  LaunchChannel
>;

/** The closest folder of `path` that exists; null when not even the drive does. */
export function nearestExisting(path: string, exists: (path: string) => boolean): string | null {
  let current = dirname(path);
  for (;;) {
    if (exists(current)) return current;
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

/**
 * Game Library and collection channels (FR-LIB-6..8, FR-LIB-10). Game changes are announced with
 * `library.changed` so every open view, and later the themes, refresh.
 */
export function createLibraryHandlers(deps: MainDeps): Pick<IpcHandlers, LibraryChannel> {
  const library = () => {
    if (!deps.library) {
      throw new AppErrorException({
        code: 'LIBRARY_UNAVAILABLE',
        message: ERROR_CODES.LIBRARY_UNAVAILABLE,
      });
    }
    return deps.library;
  };
  const changed = (gameIds: number[]) => {
    deps.emit('library.changed', { systems: library().games.systemOf(gameIds), gameIds });
  };
  // A menu shows a collection by name and hides it while it has no games (FR-MENU-2).
  const announceMenus = () => {
    deps.emit('menus.changed', {});
  };
  const menuChanged = <T>(value: T): T => {
    announceMenus();
    return value;
  };
  /** Removes the missing games among `gameIds` from the library only (FR-LIB-14). */
  const removeMissing = (gameIds: readonly number[]) => {
    const { removed, systems } = library().games.removeMissing(gameIds);
    if (removed.length > 0) {
      // The systems were read before the delete. A collection may have emptied (FR-MENU-2).
      deps.emit('library.changed', { systems, gameIds: removed });
      announceMenus();
    }
    return { removed: removed.length };
  };

  return {
    'library.games.list': (query) => library().games.list(query),
    'library.health': () => library().repo.systemHealth(),
    'library.homeTotals': ({ groups }) => library().repo.homeTotals(groups, library().smartFilters),
    'library.games.facets': ({ scope, tab }) => library().games.facets(scope, tab),
    'library.games.get': ({ gameId }) => library().games.get(gameId),
    'library.games.updateMetadata': ({ gameId, changes }) => {
      const details = library().games.updateMetadata(gameId, changes, deps.clock());
      changed([gameId]);
      return details;
    },
    'library.games.setFlags': ({ gameIds, flags }) => {
      library().games.setFlags(gameIds, flags);
      changed(gameIds);
    },
    'library.games.setPlayability': ({ gameIds, change }) => {
      library().games.setPlayability(gameIds, change, deps.clock());
      changed(gameIds);
    },
    'library.games.relink': ({ missingGameId, replacementGameId }) => {
      const details = library().games.relink(missingGameId, replacementGameId);
      changed([missingGameId]);
      return details;
    },
    'library.games.remove': ({ gameIds }) => removeMissing(gameIds),
    // Main reads the ids, so only what the Missing tab lists can go (FR-LIB-14, US-C7).
    'library.games.removeAllMissing': ({ scope }) =>
      removeMissing(library().games.missingIds(scope)),
    'library.games.reveal': ({ gameId }) => {
      const { path, missing } = library().games.filePath(gameId);
      // A missing file can't be selected; show the closest folder that still exists.
      const target = missing ? nearestExisting(path, deps.pathExists) : path;
      if (target) deps.revealFile(target);
      else deps.log.warn({ gameId, path }, 'nothing to reveal for a missing game');
    },
    'library.search': ({ text, limit }) => library().games.search(text, limit),
    'library.export': (request) =>
      exportGames(
        { reader: library().exports, pickPath: deps.pickExportPath, clock: deps.clock },
        request,
      ),
    'library.exportCleanupScript': (request) => {
      const loaded = deps.settings.get();
      const settings = loaded.kind === 'ok' ? loaded.snapshot.settings : defaultSettings();
      const systems = withCustomSystems(deps.catalog(), settings.customSystems);
      return exportCleanupScript(
        {
          reader: library().exports,
          files: (games) =>
            collectCleanupFiles(games, {
              locations: settings.storage.locations,
              folderName: (id) => systemFolderName(settings, findSystem(systems, id), id),
              installs: library().exports.catalogInstallFiles(),
            }),
          pickPath: deps.pickScriptPath,
          clock: deps.clock,
          text: (key) => mainText(settings.general.language, key),
        },
        request,
      );
    },
    'library.gamelistImport.pick': (request) => library().gamelists.pick(request),
    'library.gamelistImport.apply': (request) => library().gamelists.apply(request),
    'collections.list': () => library().collections.list(),
    // The generated menu lists every collection (FR-MENU-3).
    'collections.create': ({ name }) => menuChanged(library().collections.create(name)),
    'collections.update': ({ id, name, sort }) =>
      menuChanged(
        library().collections.update(id, {
          ...(name === undefined ? {} : { name }),
          ...(sort === undefined ? {} : { sort }),
        }),
      ),
    'collections.delete': ({ id }) => {
      library().collections.delete(id);
      announceMenus();
    },
    'collections.addGames': ({ id, gameIds }) =>
      menuChanged(library().collections.addGames(id, gameIds)),
    'collections.removeGames': ({ id, gameIds }) =>
      menuChanged(library().collections.removeGames(id, gameIds)),
    'collections.reorder': ({ id, gameId, swapWithGameId }) => {
      library().collections.reorder(id, gameId, swapWithGameId);
    },
    'collections.gameIds': ({ id }) => library().collections.gameIds(id),
    'collections.move': ({ id, gameIds, beforeGameId }) => {
      library().collections.move(id, gameIds, beforeGameId);
    },
  };
}
