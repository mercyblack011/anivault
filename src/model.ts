// Library rules. Pure functions only, so they can be tested without a screen.
export type Status = 'want' | 'watching' | 'down' | 'done';
export type Priority = 1 | 2 | 3;
export type TitleLang = 'romaji' | 'english' | 'native';

export interface Anime {
  id: number;
  title: { romaji: string | null; english: string | null; native: string | null };
  cover: string | null; color: string | null; banner: string | null;
  format: string | null; airing: string | null;
  episodes: number | null; duration: number | null;
  year: number | null; start: { year: number | null; month: number | null; day: number | null };
  studio: string | null; genres: string[]; score: number | null; summary: string;
  next: { episode: number; at: number } | null;
  fetchedAt: number;
}
export interface Imdb { rating: string | null; at: number }
export interface Entry {
  anime: Anime; status: Status; watched: number; kept: boolean;
  priority: Priority; order: number; lists: string[];
  addedAt: number; updatedAt: number; imdb?: Imdb;
  /** When the person last changed anything here. Decides which device wins. */
  at?: number;
}
export interface UserList { id: string; name: string; icon: 'fiber_new' | 'workspace_premium' | 'folder'; at?: number }
export interface Settings { theme: 'system' | 'light' | 'dark'; lang: TitleLang; omdbKey: string; reduceMotion: boolean }
export interface TrendRow { anime: Anime; move: number | null }
export interface Trending { day: string; from: number; to: number; rows: TrendRow[] }
export interface Library { version: 1; entries: Record<string, Entry>; lists: UserList[]; settings: Settings; trending: Trending | null;
  /** When titles ('e' + id) and lists ('l' + id) were deleted, so other devices delete them too. */
  removed: Record<string, number>; account: Account | null;
  /** Which series a title belongs to. Worked out from AniList on each device, so it is never synced. */
  series?: Record<string, number> }
export interface Account { token: string; name: string; email: string; rev: number; syncedAt: number }
/** Shared by everyone who has not saved a key of their own. 1,000 lookups a day in total. */
export const DEFAULT_OMDB_KEY = '223bdba';

export const STATUSES: Status[] = ['want', 'watching', 'down', 'done'];
export const STATUS_NAME: Record<Status, string> = { want: 'Want to watch', watching: 'Watching', down: 'Downloaded', done: 'Completed' };
export const PRIORITY_NAME: Record<Priority, string> = { 3: 'Must watch', 2: 'Soon', 1: 'Someday' };

export const emptyLibrary = (): Library => ({
  version: 1, entries: {}, trending: null, removed: {}, account: null,
  lists: [{ id: 'new', name: 'New releases', icon: 'fiber_new' }, { id: 'masterpiece', name: 'Masterpiece', icon: 'workspace_premium' }],
  settings: { theme: 'system', lang: 'english', omdbKey: '', reduceMotion: false },
});

export const titleOf = (a: Anime, lang: TitleLang): string =>
  a.title[lang] || a.title.english || a.title.romaji || a.title.native || 'Untitled';

/** Number of episodes that can be watched at most, or null when nobody knows yet. */
export const lastEpisode = (a: Anime): number | null => a.episodes;

export function newEntry(anime: Anime, status: Status, priority: Priority, order: number, now: number): Entry {
  const e: Entry = { anime, status: 'want', watched: 0, kept: false, priority, order, lists: [], addedAt: now, updatedAt: now };
  return status === 'want' ? e : setStatus(e, status, now);
}

export function setStatus(e: Entry, status: Status, now: number): Entry {
  if (status === e.status) return e;
  const n: Entry = { ...e, status, updatedAt: now };
  const last = lastEpisode(e.anime);
  if (status === 'want') { n.watched = 0; n.kept = false; }
  if (status === 'down') { n.watched = 0; n.kept = true; }
  if (status === 'done') n.watched = last ?? e.watched;
  // Going back to Watching from Completed means watching it again
  if (status === 'watching' && e.status === 'done') n.watched = 0;
  return n;
}

export function setWatched(e: Entry, count: number, now: number): Entry {
  const last = lastEpisode(e.anime);
  const watched = Math.max(0, last === null ? Math.floor(count) : Math.min(last, Math.floor(count)));
  if (!Number.isFinite(watched) || watched === e.watched) return e;
  const status: Status = last !== null && watched >= last ? 'done' : watched > 0 ? 'watching' : e.kept ? 'down' : 'want';
  return { ...e, watched, status, updatedAt: now };
}

/* ---------- One series, many seasons ---------- */
export type Series = Record<string, number> | undefined;
export const seriesOf = (id: number, series: Series): number => series?.[id] ?? id;
const released = (a: Pick<Anime, 'id' | 'start'>) => (a.start.year ? a.start.year * 372 + (a.start.month ?? 12) * 31 + (a.start.day ?? 31) : 1e9);
export const byRelease = (a: Entry, b: Entry): number => released(a.anime) - released(b.anime) || a.anime.id - b.anime.id;
/** Puts the seasons of a series together, in release order. The series keep the order they first appear in. */
export function groupSeries(entries: Entry[], series: Series): Entry[][] {
  const out = new Map<number, Entry[]>();
  for (const e of entries) { const k = seriesOf(e.anime.id, series), g = out.get(k); if (g) g.push(e); else out.set(k, [e]); }
  return [...out.values()].map(g => g.sort(byRelease));
}
/** The season a series card opens: the one being watched, else the first one left to watch, else the newest. */
export const faceOf = (g: Entry[]): Entry =>
  g.find(e => e.status === 'watching') ?? g.find(e => e.status === 'down') ?? g.find(e => e.status === 'want') ?? g[g.length - 1];
/** Joins linked titles into series. `links` holds pairs of ids. */
export function joinSeries(known: Record<string, number>, ids: number[], links: [number, number][]): Record<string, number> {
  const up = new Map<number, number>();
  const root = (x: number): number => { let r = x; while ((up.get(r) ?? r) !== r) r = up.get(r)!; return r; };
  const join = (a: number, b: number) => { const x = root(a), y = root(b); if (x !== y) up.set(Math.max(x, y), Math.min(x, y)); };
  for (const [id, r] of Object.entries(known)) join(Number(id), r);
  links.forEach(([a, b]) => join(a, b));
  return Object.fromEntries([...new Set([...Object.keys(known).map(Number), ...ids, ...links.flat()])].map(id => [id, root(id)]));
}

/** Everything waiting, or with `series` only the next season of each series. */
export const upNext = (entries: Record<string, Entry>, series?: Series): Entry[] => {
  const all = Object.values(entries).filter(e => e.status === 'want' || e.status === 'down');
  return (series ? groupSeries(all, series).map(g => g[0]) : all).sort((a, b) => b.priority - a.priority || a.order - b.order);
};

/** `ids` is the new order of rows with the group headings ('p3', 'p2', 'p1') among them. */
export function applyOrder(entries: Record<string, Entry>, ids: string[]): Record<string, Entry> {
  const out = { ...entries };
  let p: Priority = 3, order = 0;
  for (const id of ids) {
    const h = /^p([123])$/.exec(id);
    if (h) { p = Number(h[1]) as Priority; continue; }
    const e = out[id];
    if (e && (e.priority !== p || e.order !== order)) out[id] = { ...e, priority: p, order };
    order++;
  }
  return out;
}

/** Where a newly added title goes: the end of its group. */
export const nextOrder = (entries: Record<string, Entry>): number =>
  Object.values(entries).reduce((m, e) => Math.max(m, e.order + 1), 0);

const DAY = 86400, JST = 32400;
/** AniList counts trend days from midnight in Japan. Returns today's start in seconds. */
export const trendDay = (nowMs: number): number => Math.floor((nowMs / 1000 + JST) / DAY) * DAY - JST;

export function rankTrending(
  items: { anime: Anime; days: { date: number; trending: number }[] }[], today: number,
): TrendRow[] {
  const sum = (d: { date: number; trending: number }[], a: number, b: number) =>
    d.reduce((s, x) => (x.date >= a && x.date < b ? s + x.trending : s), 0);
  const all = items.map(i => ({ anime: i.anime, now: sum(i.days, today - 7 * DAY, today), was: sum(i.days, today - 14 * DAY, today - 7 * DAY) }));
  const before = all.filter(x => x.was > 0).sort((a, b) => b.was - a.was).map(x => x.anime.id);
  return all.filter(x => x.now > 0).sort((a, b) => b.now - a.now).slice(0, 10).map((x, i) => {
    const old = before.indexOf(x.anime.id);
    // Outside the previous ten counts as a new entry
    return { anime: x.anime, move: old < 0 || old > 9 ? null : old - i };
  });
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function releaseDate(s: Anime['start']): string {
  if (!s.year) return 'To be announced';
  if (!s.month) return String(s.year);
  return `${s.day ? s.day + ' ' : ''}${MONTHS[s.month - 1]} ${s.year}`;
}
const FORMAT: Record<string, string> = { TV: 'TV', TV_SHORT: 'TV short', MOVIE: 'Movie', SPECIAL: 'Special', OVA: 'OVA', ONA: 'ONA', MUSIC: 'Music' };
export const formatName = (f: string | null): string => (f && FORMAT[f]) || 'Unknown';
export function episodeText(a: Anime): string {
  if (a.episodes) return String(a.episodes);
  if (a.next) return `Ongoing, ${a.next.episode - 1} so far`;
  return a.airing === 'NOT_YET_RELEASED' ? 'To be announced' : a.airing === 'RELEASING' ? 'Ongoing' : 'Unknown';
}
export const facts = (a: Anime): string =>
  [formatName(a.format), a.year, a.episodes && a.episodes > 1 ? `${a.episodes} ep` : null].filter(Boolean).join(' · ');

/** Reads a saved library or a backup. Returns null when it is not one of ours. */
export function readLibrary(raw: unknown): Library | null {
  const o = raw as Library;
  if (!o || typeof o !== 'object' || o.version !== 1 || !o.entries || typeof o.entries !== 'object' || !Array.isArray(o.lists)) return null;
  const base = emptyLibrary(), entries: Record<string, Entry> = {};
  const lists = o.lists.filter(l => l && typeof l.id === 'string' && typeof l.name === 'string')
    .map(l => ({ id: l.id, name: l.name, at: Number(l.at) || 0, icon: (['fiber_new', 'workspace_premium'].includes(l.icon) ? l.icon : 'folder') as UserList['icon'] }));
  for (const [id, e] of Object.entries(o.entries)) {
    if (!e || !e.anime || String(e.anime.id) !== id || !e.anime.title || !e.anime.start || !STATUSES.includes(e.status)) continue;
    entries[id] = { ...e, anime: { ...e.anime, genres: Array.isArray(e.anime.genres) ? e.anime.genres : [], summary: String(e.anime.summary ?? '') }, watched: Math.max(0, Number(e.watched) || 0), priority: ([1, 2, 3].includes(e.priority) ? e.priority : 2) as Priority,
      order: Number(e.order) || 0, kept: !!e.kept, lists: Array.isArray(e.lists) ? e.lists.filter(x => lists.some(l => l.id === x)) : [] };
  }
  return { version: 1, entries, lists, settings: { ...base.settings, ...(o.settings ?? {}) }, trending: o.trending && Array.isArray(o.trending.rows) ? o.trending : null,
    removed: Object.fromEntries(Object.entries(o.removed ?? {}).filter(([, t]) => Number.isFinite(t))), account: o.account && typeof o.account.token === 'string' ? o.account : null,
    series: o.series && typeof o.series === 'object' ? Object.fromEntries(Object.entries(o.series).filter(([, v]) => Number.isFinite(v))) : {} };
}

/* ---------- Syncing between devices ---------- */
const at = (e: Entry) => e.at ?? e.updatedAt;

/** Marks what differs between two states with the time, and remembers what was deleted. */
export function stamp(prev: Library, next: Library, now: number): Library {
  const entries = { ...next.entries }, removed = { ...next.removed };
  for (const id of Object.keys(entries)) if (entries[id] !== prev.entries[id]) { entries[id] = { ...entries[id], at: now }; delete removed['e' + id]; }
  for (const id of Object.keys(prev.entries)) if (!entries[id]) removed['e' + id] = now;
  const lists = next.lists.map(l => { if (prev.lists.includes(l)) return l; delete removed['l' + l.id]; return { ...l, at: now }; });
  for (const l of prev.lists) if (!lists.some(x => x.id === l.id)) removed['l' + l.id] = now;
  return { ...next, entries, lists, removed };
}

type Shared = Pick<Library, 'entries' | 'lists' | 'removed'>;
/** Joins two copies. The newest change to each title wins. Facts come from `mine` when it has them. */
export function merge(mine: Shared, theirs: Shared, now: number): Shared {
  const removed: Record<string, number> = {};
  for (const side of [mine, theirs]) for (const [k, t] of Object.entries(side.removed)) if (now - t < 365 * 864e5) removed[k] = Math.max(removed[k] ?? 0, t);
  const gone = (k: string, t: number) => { if ((removed[k] ?? -1) >= t) return true; delete removed[k]; return false; };
  const lists: UserList[] = [];
  for (const l of [...mine.lists, ...theirs.lists]) {
    const i = lists.findIndex(x => x.id === l.id);
    if (i < 0) lists.push(l); else if ((l.at ?? 0) > (lists[i].at ?? 0)) lists[i] = l;
  }
  const kept = lists.filter(l => !gone('l' + l.id, l.at ?? 0)), entries: Record<string, Entry> = {};
  for (const id of new Set([...Object.keys(mine.entries), ...Object.keys(theirs.entries)])) {
    const a = mine.entries[id], b = theirs.entries[id], win = !a ? b : !b ? a : at(b) > at(a) ? b : a;
    if (gone('e' + id, at(win))) continue;
    entries[id] = win === a && a.lists.every(x => kept.some(l => l.id === x)) ? a
      : { ...win, anime: a?.anime ?? b.anime, imdb: a?.imdb ?? b?.imdb, lists: win.lists.filter(x => kept.some(l => l.id === x)) };
  }
  return { entries, lists: kept, removed };
}
/** Same signature means nothing the person did is different. */
export const signature = (s: Shared): string => JSON.stringify([
  Object.keys(s.entries).sort().map(id => [id, at(s.entries[id])]), s.lists.map(l => [l.id, l.at ?? 0]).sort(), Object.entries(s.removed).sort()]);
/** What travels to the server. Long facts stay behind: each device gets them from AniList. */
export const toWire = (s: Shared) => ({ version: 1 as const, lists: s.lists, removed: s.removed,
  entries: Object.fromEntries(Object.entries(s.entries).map(([id, e]) => [id, { ...e, imdb: undefined, anime: { ...e.anime, summary: '', fetchedAt: 0 } }])) });

/* ---------- Seasons ---------- */
export interface Part { id: number; title: Anime['title']; format: string | null; airing: string | null; episodes: number | null; next: Anime['next']; start: Anime['start'] }
export interface SeasonRow extends Part { label: string }
/** A status, or nothing for a season the person does not want. */
export type Choice = Status | '';

/** Episodes already shown, or null when AniList does not say. */
export function episodesOut(a: Pick<Anime, 'airing' | 'episodes' | 'next'>, nowMs: number): number | null {
  if (a.airing === 'FINISHED') return a.episodes;
  if (a.airing === 'NOT_YET_RELEASED') return 0;
  if (!a.next) return null;
  return a.next.at * 1000 <= nowMs ? a.next.episode : a.next.episode - 1;
}
/** "12 episodes", "7 of 12 out", "1,154 out so far", "Coming Jan 2027" */
export function countLine(a: Pick<Anime, 'airing' | 'episodes' | 'next' | 'start'>, nowMs: number): string {
  if (a.airing === 'NOT_YET_RELEASED') return a.start.year ? `Coming ${releaseDate({ ...a.start, day: null })}` : 'Coming, no date yet';
  if (a.airing === 'RELEASING' || a.airing === 'HIATUS') {
    const out = episodesOut(a, nowMs);
    return out === null ? (a.episodes ? `${a.episodes} episodes, airing` : 'Airing') : a.episodes ? `${out} of ${a.episodes} out` : `${out.toLocaleString('en-GB')} out so far`;
  }
  return a.episodes ? `${a.episodes} episode${a.episodes > 1 ? 's' : ''}` : 'Episodes unknown';
}

const PART = /[\s:,-]*\b(?:part|cour)\s*(\d+|ii+)\b.*$/i;
const nameKey = (s: string | null) => (s ?? '').replace(PART, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** Puts a story in release order and numbers its seasons. "Season 3 Part 2" stays in season 3, and films are not seasons. */
export function seasonRows(parts: Part[]): { rows: SeasonRow[]; seasons: number } {
  const when = (p: Part) => (p.start.year ? p.start.year * 372 + (p.start.month ?? 12) * 31 + (p.start.day ?? 31) : 1e9);
  let n = 0, piece = 1, last: Part | null = null;
  const rows = [...parts].sort((a, b) => when(a) - when(b) || a.id - b.id).map(p => {
    const isSeason = p.format === 'TV' || p.format === 'TV_SHORT' || (p.format === 'ONA' && p.episodes !== 1);
    if (!isSeason) return { ...p, label: p.format === 'MOVIE' ? 'Film' : formatName(p.format) };
    const same = last && (['english', 'romaji'] as const).some(l => PART.test(p.title[l] ?? '') && nameKey(p.title[l]) !== '' && nameKey(p.title[l]) === nameKey(last!.title[l]));
    if (same) piece++; else { n++; piece = 1; }
    last = p;
    return { ...p, label: piece > 1 ? `Season ${n}, part ${piece}` : `Season ${n}` };
  });
  return { rows, seasons: n };
}

/** Each language once: Japanese, English, then A to Z. */
export function sortLanguages(all: (string | null)[]): string[] {
  const first = ['Japanese', 'English'], at = (l: string) => (first.indexOf(l) + 1) || 9;
  return [...new Set(all.filter((l): l is string => !!l))].sort((a, b) => at(a) - at(b) || a.localeCompare(b));
}
