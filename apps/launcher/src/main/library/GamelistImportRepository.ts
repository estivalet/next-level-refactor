import type { GamelistField } from '../gamelist/parseGamelist.ts';
import type { GamelistPlan, SystemGame } from '../gamelist/planGamelistImport.ts';
import { titleFromRelPath } from '../scan/discs.ts';
import type { LibraryDb } from './openLibrary.ts';

/** Import field → `game_metadata` column (a fixed list: no column name comes from the file). */
const COLUMNS: Record<GamelistField, string> = {
  title: 'title',
  description: 'description',
  year: 'year',
  developer: 'developer',
  publisher: 'publisher',
  genre: 'genre',
  players: 'players',
  region: 'region',
  rating: 'rating',
};

interface GameRow {
  id: number;
  relPath: string;
  missing: number;
  collectionOnly: number;
  hidden: number;
  importHidden: number;
  lockedFields: string;
  title: string;
  description: string | null;
  year: number | null;
  developer: string | null;
  publisher: string | null;
  genre: string | null;
  players: string | null;
  region: string | null;
  rating: number | null;
}

/**
 * Reads and writes one system's games for a gamelist import (FR-LIB-11, US-C15). Every statement
 * is bound to the system: a plan that names another system's game changes nothing there, and only
 * that system's missing, listed games can be removed.
 */
export class GamelistImportRepository {
  constructor(private readonly db: LibraryDb) {}

  private get client() {
    return this.db.$client;
  }

  /** The system's games (collection-only ones too), in id order. */
  systemGames(systemId: string): SystemGame[] {
    const rows = this.client
      .prepare(
        `select g.id, g.rel_path as relPath, g.missing, g.collection_only as collectionOnly,
           coalesce(u.hidden, 0) as hidden, (h.game_id is not null) as importHidden,
           m.locked_fields as lockedFields, m.title, m.description, m.year, m.developer,
           m.publisher, m.genre, m.players, m.region, m.rating
         from games g join game_metadata m on m.game_id = g.id
           left join game_user_state u on u.game_id = g.id
           left join gamelist_hidden h on h.game_id = g.id
         where g.system_id = ? order by g.id`,
      )
      .all(systemId) as GameRow[];
    return rows.map(
      ({
        id,
        relPath,
        missing,
        collectionOnly,
        hidden,
        importHidden,
        lockedFields,
        ...details
      }) => ({
        id,
        relPath,
        missing: missing === 1,
        collectionOnly: collectionOnly === 1,
        hidden: hidden === 1,
        importHidden: importHidden === 1,
        locked: JSON.parse(lockedFields) as string[],
        details,
      }),
    );
  }

  /**
   * Plans against the system's games as they are now and writes the plan, all in one transaction:
   * a failure part-way writes nothing. Returns the plan written.
   */
  write(systemId: string, plan: (games: SystemGame[]) => GamelistPlan, now: Date): GamelistPlan {
    const at = now.toISOString();
    const c = this.client;
    const listed = c.prepare(
      'update games set collection_only = 0 where id = ? and system_id = ? and collection_only = 1',
    );
    const insertGame = c.prepare(
      `insert into games (system_id, rel_path, size, mtime, missing, missing_since, added_at)
       values (@systemId, @relPath, 0, 0, 1, @at, @at)`,
    );
    const insertMetadata = c.prepare(
      `insert into game_metadata (game_id, title, sort_title, year, developer, publisher, genre,
         players, description, region, rating, updated_at)
       values (@id, @title, @sortTitle, @year, @developer, @publisher, @genre, @players,
         @description, @region, @rating, @at)`,
    );
    const remove = c.prepare(
      `delete from games where system_id = ? and missing = 1 and collection_only = 0
         and id in (select value from json_each(?))`,
    );
    // Only the system's own games, whatever the plan names.
    const ofSystem = 'and (select system_id from games where id = @id) = @systemId';
    const hide = c.prepare(
      `insert into game_user_state (game_id, hidden) select @id, 1 where 1 = 1 ${ofSystem}
       on conflict (game_id) do update set hidden = 1`,
    );
    const rememberHidden = c.prepare(
      `insert or ignore into gamelist_hidden (game_id) select @id where 1 = 1 ${ofSystem}`,
    );
    const show = c.prepare(
      `update game_user_state set hidden = 0
       where game_id = @id and game_id in (select game_id from gamelist_hidden) ${ofSystem}`,
    );
    const forgetHidden = c.prepare(`delete from gamelist_hidden where game_id = @id ${ofSystem}`);
    return c.transaction(() => {
      const written = plan(this.systemGames(systemId));
      for (const update of written.updates) {
        const fields = Object.keys(update.set) as GamelistField[];
        if (fields.length > 0) {
          const assignments = fields.map((field) => `${COLUMNS[field]} = @${field}`);
          if (update.set.title !== undefined) assignments.push('sort_title = @sortTitle');
          c.prepare(
            `update game_metadata set ${assignments.join(', ')}, updated_at = @at
             where game_id = @id
               and (select system_id from games where id = @id) = @systemId`,
          ).run({
            ...update.set,
            sortTitle: typeof update.set.title === 'string' ? update.set.title.toLowerCase() : null,
            id: update.id,
            systemId,
            at,
          });
        }
        if (update.listed) listed.run(update.id, systemId);
      }
      for (const { relPath, details } of written.inserts) {
        const id = Number(insertGame.run({ systemId, relPath, at }).lastInsertRowid);
        const title = details.title ?? titleFromRelPath(relPath);
        insertMetadata.run({
          id,
          title,
          sortTitle: title.toLowerCase(),
          year: details.year ?? null,
          developer: details.developer ?? null,
          publisher: details.publisher ?? null,
          genre: details.genre ?? null,
          players: details.players ?? null,
          description: details.description ?? null,
          region: details.region ?? null,
          rating: details.rating ?? null,
          at,
        });
      }
      if (written.removals.length > 0) remove.run(systemId, JSON.stringify(written.removals));
      for (const id of written.hides) {
        hide.run({ id, systemId });
        rememberHidden.run({ id, systemId });
      }
      for (const id of written.shows) {
        show.run({ id, systemId });
        forgetHidden.run({ id, systemId });
      }
      return written;
    })();
  }
}
