import { decodeXmlEntities } from '../launchbox/parseMetadata.ts';

/** The details of a `<game>` the import reads (FR-LIB-11); a field is absent when the file has none. */
export interface GamelistDetails {
  title?: string;
  description?: string;
  year?: number;
  developer?: string;
  publisher?: string;
  genre?: string;
  players?: string;
  region?: string;
  /** The library's 0–5 scale (ES rates 0–1). */
  rating?: number;
}

export type GamelistField = keyof GamelistDetails;

/** One `<game>` of the file: its `<path>` as written (null when it has none) and its details. */
export interface GamelistEntry extends GamelistDetails {
  path: string | null;
}

type TextField = Exclude<GamelistField, 'year' | 'rating'>;

/** ES tag → library field and the longest value Edit details accepts (MetadataChangesSchema). */
const TEXT_TAGS: Record<string, [TextField, number]> = {
  name: ['title', 300],
  desc: ['description', 20000],
  developer: ['developer', 200],
  publisher: ['publisher', 200],
  genre: ['genre', 200],
  players: ['players', 200],
  region: ['region', 200],
};

const GAME = /<game\b[^>]*?(?:\/>|>([\s\S]*?)<\/game\s*>)/g;
const CHILD = /<(\w+)\b[^>]*?(?:\/>|>([\s\S]*?)<\/\1\s*>)/g;
const CDATA = /<!\[CDATA\[([\s\S]*?)\]\]>/g;

/** A tag's text: entities decoded outside CDATA sections, CDATA kept as written, trimmed. */
function textOf(raw: string): string {
  let out = '';
  let last = 0;
  for (const match of raw.matchAll(CDATA)) {
    out += decodeXmlEntities(raw.slice(last, match.index)) + (match[1] ?? '');
    last = match.index + match[0].length;
  }
  return (out + decodeXmlEntities(raw.slice(last))).trim();
}

/** `19800101T000000` or `1980` → 1980, within the years Edit details accepts. */
function yearOf(text: string): number | undefined {
  const year = Number(/^(\d{4})/.exec(text)?.[1]);
  return Number.isInteger(year) && year >= 1950 && year <= 2100 ? year : undefined;
}

/** ES 0–1 → 0–5 with one decimal. */
function ratingOf(text: string): number | undefined {
  const value = Number(text);
  return text !== '' && Number.isFinite(value) && value >= 0 && value <= 1
    ? Math.round(value * 50) / 10
    : undefined;
}

function entryOf(body: string): GamelistEntry {
  const entry: GamelistEntry = { path: null };
  const seen = new Set<string>();
  for (const [, tag = '', raw = ''] of body.matchAll(CHILD)) {
    if (seen.has(tag)) continue;
    seen.add(tag);
    const text = textOf(raw);
    if (tag === 'path') {
      entry.path = text === '' ? null : text;
    } else if (tag === 'releasedate') {
      const year = yearOf(text);
      if (year !== undefined) entry.year = year;
    } else if (tag === 'rating') {
      const rating = ratingOf(text);
      if (rating !== undefined) entry.rating = rating;
    } else {
      const known = TEXT_TAGS[tag];
      if (known && text !== '') entry[known[0]] = text.slice(0, known[1]);
    }
  }
  return entry;
}

/**
 * The games of an EmulationStation `gamelist.xml` (FR-LIB-11, US-C15), in file order; null when
 * the text has no `<gameList>`. Only the details the import uses are read: media, favorite,
 * hidden, play count and last played are ignored. Comments and `<folder>` entries are skipped.
 */
export function parseGamelist(text: string): GamelistEntry[] | null {
  const body = text.replace(/^\uFEFF/, '').replace(/<!--[\s\S]*?-->/g, '');
  if (!/<gameList[\s/>]/.test(body)) return null;
  return [...body.matchAll(GAME)].map(([, inner = '']) => entryOf(inner));
}

/**
 * A `<path>` as a path inside the system folder (forward slashes, no `./`), or null when it
 * points outside it (absolute, a drive, a share, or `..`).
 */
export function gamelistRelPath(path: string): string | null {
  const unified = path.trim().replace(/\\/g, '/');
  if (unified.startsWith('/') || /^[a-z]:/i.test(unified)) return null;
  const parts: string[] = [];
  for (const part of unified.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') return null;
    parts.push(part);
  }
  return parts.length > 0 ? parts.join('/') : null;
}
