import type { ExportView, GameScope } from '@nextlevel/shared';
import type { ExportGame } from '../export/formats.ts';
import type { ResolvePath } from './GameRepository.ts';
import { ftsQuery } from './ftsQuery.ts';
import { ROW_COLUMNS, listShape, type RawRow } from './gameSql.ts';
import type { LibraryDb } from './openLibrary.ts';
import { resolveScope } from './scopeQuery.ts';

interface RawExportRow extends RawRow {
  developer: string | null;
  publisher: string | null;
  description: string | null;
  region: string | null;
  rating: number | null;
  playCount: number | null;
  lastPlayedAt: string | null;
  addedAt: string;
  filters: string;
  playability: string | null;
  playabilityNote: string | null;
}

const EXPORT_COLUMNS = `${ROW_COLUMNS}, m.developer as developer, m.publisher as publisher,
  m.description as description, m.region as region, m.rating as rating,
  u.play_count as playCount, u.last_played_at as lastPlayedAt, g.added_at as addedAt,
  u.playability as playability, u.playability_note as playabilityNote,
  (select json_group_array(filter) from (select distinct f.filter from game_filters f
    where f.game_id = g.id order by f.filter)) as filters`;

/** A game the Delete later tab lists, as its cleanup script needs it (FR-LIB-20). */
export interface DeleteLaterGame {
  title: string;
  systemId: string;
  /** The system's name, as the Library shows it. */
  system: string;
  /** The file (or game folder) inside its system folder, `/`-separated. */
  relPath: string;
  /** Set when the game is a loose multi-disc set (FR-LIB-5): its name without the disc tag. */
  discGroup: string | null;
}

/**
 * Reads a scope's games for an export (FR-LIB-11): every game (hidden and missing too), or the
 * list as shown (tab, sort, filter, genre), in the Library's order. One query; an export is rare,
 * so nothing is cached.
 */
export class GameExportReader {
  constructor(
    private readonly db: LibraryDb,
    private readonly resolvePath: ResolvePath,
    private readonly systemName: (systemId: string) => string,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  read(scope: GameScope, view: ExportView | null): ExportGame[] {
    const client = this.db.$client;
    const { collectionSort, smart, params } = resolveScope(
      (sql) => client.prepare(sql),
      scope,
      this.clock(),
    );
    // FR-LIB-10: a searched list exports its matches, as the list shows them.
    const match = view?.text === undefined ? null : ftsQuery(view.text);
    const shape = listShape(
      { scope, tab: view?.tab ?? null, ...(view?.sort ? { sort: view.sort } : {}) },
      collectionSort,
      match !== null,
      smart?.sql ?? null,
      {
        filter: view?.filter !== undefined,
        genre: view?.genre !== undefined,
        essentials: view?.essentials === true,
      },
    );
    const rows = client
      .prepare(`select ${EXPORT_COLUMNS} ${shape.from} order by ${shape.order}`)
      .all({
        ...params,
        ...(match === null ? {} : { match }),
        ...(view?.filter === undefined ? {} : { filter: view.filter }),
        ...(view?.genre === undefined ? {} : { genre: view.genre }),
      }) as RawExportRow[];
    return rows.map((row) => this.toGame(row));
  }

  /** The games a scope's Delete later tab lists, for its cleanup script (FR-LIB-20). */
  deleteLaterGames(scope: GameScope): DeleteLaterGame[] {
    const client = this.db.$client;
    const { collectionSort, smart, params } = resolveScope(
      (sql) => client.prepare(sql),
      scope,
      this.clock(),
    );
    const shape = listShape(
      { scope, tab: 'deleteLater' },
      collectionSort,
      false,
      smart?.sql ?? null,
    );
    const rows = client
      .prepare(
        `select ${ROW_COLUMNS}, g.disc_group as discGroup ${shape.from} order by ${shape.order}`,
      )
      .all(params) as Array<RawRow & { discGroup: string | null }>;
    return rows.map((row) => ({
      title: row.title,
      systemId: row.systemId,
      system: this.systemName(row.systemId),
      relPath: row.relPath,
      discGroup: row.discGroup,
    }));
  }

  /**
   * Every file a Catalog install wrote (location-relative, `/`-separated): the cleanup script
   * leaves those to Uninstall (FR-LIB-20).
   */
  catalogInstallFiles(): Array<{ locationId: string; relPath: string }> {
    return this.db.$client
      .prepare(
        `select i.location_id as locationId, f.value as relPath
         from catalog_installs i, json_each(i.files) f order by i.game_id, f.key`,
      )
      .all() as Array<{ locationId: string; relPath: string }>;
  }

  private toGame(row: RawExportRow): ExportGame {
    return {
      title: row.title,
      system: this.systemName(row.systemId),
      year: row.year,
      genre: row.genre,
      players: row.players,
      developer: row.developer,
      publisher: row.publisher,
      region: row.region,
      description: row.description,
      rating: row.rating,
      userRating: row.userRating,
      favorite: row.favorite === 1,
      completed: row.completed === 1,
      hidden: row.hidden === 1,
      missing: row.missing === 1,
      path: this.resolvePath(row),
      relPath: row.relPath,
      playCount: row.playCount ?? 0,
      lastPlayed: row.lastPlayedAt,
      added: row.addedAt,
      filters: JSON.parse(row.filters) as string[],
      playability: row.playability,
      // The note only means something with a mark.
      playabilityNote: row.playability && row.playabilityNote ? row.playabilityNote : null,
    };
  }
}
