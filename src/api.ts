import { rankTrending, sortLanguages, trendDay, type Anime, type Imdb, type Part, type Trending } from './model';
import imdbMap from './data/imdb.json';

const FIELDS = `id title{romaji english native} coverImage{extraLarge large color} bannerImage format status episodes duration seasonYear
 startDate{year month day} studios(isMain:true){nodes{name}} genres averageScore description(asHtml:false) nextAiringEpisode{episode airingAt}`;

export class ApiError extends Error {}

async function query<T>(q: string, variables: object, signal?: AbortSignal): Promise<T> {
  let r: Response;
  try {
    r = await fetch('https://graphql.anilist.co', {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query: q, variables }) });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    // A browser reports a rate-limit reply without CORS headers the same way as no connection
    throw new ApiError(navigator.onLine ? 'Could not reach AniList. Try again in a minute.' : 'You are offline. Connect and try again.');
  }
  if (r.status === 429) throw new ApiError(`AniList needs a short break. Try again in ${r.headers.get('Retry-After') ?? 60} seconds.`);
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.data) throw new ApiError('AniList had a problem. Try again in a minute.');
  return j.data as T;
}

/** AniList summaries hold simple HTML. Keep the text only. */
function plain(html: string | null): string {
  if (!html) return '';
  const d = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n'), 'text/html');
  return (d.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}
/* eslint-disable @typescript-eslint/no-explicit-any */
const toAnime = (m: any): Anime => ({
  id: m.id, title: m.title, cover: m.coverImage?.extraLarge ?? m.coverImage?.large ?? null, color: /^#[0-9a-f]{6}$/i.test(m.coverImage?.color ?? '') ? m.coverImage.color : null, banner: m.bannerImage,
  format: m.format, airing: m.status, episodes: m.episodes, duration: m.duration, year: m.seasonYear ?? m.startDate?.year ?? null,
  start: m.startDate ?? { year: null, month: null, day: null }, studio: m.studios?.nodes?.[0]?.name ?? null, genres: m.genres ?? [], score: m.averageScore,
  summary: plain(m.description), next: m.nextAiringEpisode ? { episode: m.nextAiringEpisode.episode, at: m.nextAiringEpisode.airingAt } : null, fetchedAt: Date.now() });

const seen = new Map<string, Anime[]>();
async function cached(key: string, run: () => Promise<Anime[]>): Promise<Anime[]> {
  const hit = seen.get(key); if (hit) return hit;
  const v = await run(); seen.set(key, v); return v;
}

export const search = (text: string, signal?: AbortSignal) => cached('s:' + text.toLowerCase(), async () =>
  (await query<any>(`query($s:String){Page(perPage:24){media(search:$s,type:ANIME,isAdult:false,sort:SEARCH_MATCH){${FIELDS}}}}`, { s: text }, signal)).Page.media.map(toAnime));

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;
export const thisSeason = (signal?: AbortSignal) => {
  const d = new Date(), season = SEASONS[Math.floor(d.getMonth() / 3)], year = d.getFullYear();
  return cached(`n:${season}${year}`, async () =>
    (await query<any>(`query($s:MediaSeason,$y:Int){Page(perPage:24){media(season:$s,seasonYear:$y,type:ANIME,isAdult:false,sort:POPULARITY_DESC){${FIELDS}}}}`, { s: season, y: year }, signal)).Page.media.map(toAnime));
};

export async function byIds(ids: number[]): Promise<Anime[]> {
  return (await query<any>(`query($i:[Int]){Page(perPage:50){media(id_in:$i,type:ANIME){${FIELDS}}}}`, { i: ids.slice(0, 50) })).Page.media.map(toAnime);
}

/** Top 10 of the last seven full days. First the busiest title-days of both weeks, then each title's daily numbers.
 *  AniList counts every Page as a request and allows 30 a minute, so this asks for six, not one per day. */
export async function trending(): Promise<Trending> {
  const today = trendDay(Date.now()), D = 86400;
  const page = (name: string, from: number, to: number, p: number) => `${name}${p}:Page(page:${p},perPage:50){mediaTrends(date_greater:${from - 10800},date_lesser:${to - 10800},sort:TRENDING_DESC){mediaId trending}}`;
  const lead = await query<Record<string, any>>(`{${[1, 2, 3].map(p => page('now', today - 7 * D, today, p)).join(' ')} ${[1, 2].map(p => page('was', today - 14 * D, today - 7 * D, p)).join(' ')}}`, {});
  const total = new Map<number, number>();
  for (const [k, v] of Object.entries(lead)) v.mediaTrends.forEach((m: any) => total.set(m.mediaId, (total.get(m.mediaId) ?? 0) + (k.startsWith('now') ? m.trending : m.trending / 2)));
  const ids = [...total].sort((a, b) => b[1] - a[1]).slice(0, 50).map(x => x[0]);
  const data = await query<any>(`query($i:[Int]){Page(perPage:50){media(id_in:$i,type:ANIME,isAdult:false){${FIELDS} trends(sort:DATE_DESC,perPage:25){nodes{date trending}}}}}`, { i: ids });
  const rows = rankTrending(data.Page.media.map((m: any) => ({ anime: toAnime(m), days: m.trends.nodes })), today);
  if (rows.length < 10) throw new ApiError('AniList has no full list for this week yet. Try again later.');
  return { day: String(today), from: today - 7 * D, to: today - D, rows };
}

const ids = imdbMap as Record<string, string>;
export const imdbId = (animeId: number): string | null => ids[animeId] ?? null;
let shared: Set<string> | null = null;
/** True when several AniList entries (seasons) point at one IMDb page. */
export function imdbIsWholeSeries(animeId: number): boolean {
  if (!shared) {
    const once = new Set<string>(); shared = new Set();
    for (const v of Object.values(ids)) (once.has(v) ? shared : once).add(v);
  }
  return shared.has(ids[animeId]);
}
const rated = new Map<string, Imdb>();
export async function imdbRating(animeId: number, key: string): Promise<Imdb> {
  const id = imdbId(animeId);
  if (!id) return { rating: null, at: Date.now() };
  const hit = rated.get(id); if (hit) return hit;
  let r: Response;
  try { r = await fetch(`https://www.omdbapi.com/?i=${id}&apikey=${encodeURIComponent(key)}`); }
  catch { throw new ApiError('Could not reach OMDb for the IMDb rating.'); }
  const j = await r.json().catch(() => null);
  if (r.status === 401) throw new ApiError(/limit/i.test(j?.Error ?? '') ? 'Today’s shared IMDb lookups are used up. You can add your own free key in Settings.' : 'OMDb did not accept the key in Settings.');
  if (!r.ok || !j) throw new ApiError('OMDb had a problem. Try again later.');
  const v = { rating: /^\d/.test(j.imdbRating ?? '') ? (j.imdbRating as string) : null, at: Date.now() };
  rated.set(id, v); return v;
}

/** Languages with a voice cast on AniList, Japanese and English first. AniList has no list of subtitles. */
const spokenIn = new Map<number, string[]>();
export async function languages(id: number): Promise<string[]> {
  const hit = spokenIn.get(id); if (hit) return hit;
  // Without the ids AniList answers with null instead of the voices
  const { Media } = await query<any>('query($i:Int){Media(id:$i,type:ANIME){characters(sort:[ROLE,RELEVANCE],perPage:25){edges{node{id} voiceActors{id languageV2}}}}}', { i: id });
  const all = sortLanguages((Media.characters?.edges ?? []).flatMap((e: any) => (e.voiceActors ?? []).map((v: any) => v.languageV2)));
  spokenIn.set(id, all); return all;
}

/** Pairs of titles that follow each other, for everything connected to `ids`. Fifty titles a request, slowly, for AniList's limit. */
export async function seriesLinks(ids: number[]): Promise<{ seen: number[]; links: [number, number][] }> {
  const seen = new Set<number>(), links: [number, number][] = []; let todo = [...new Set(ids)];
  for (let i = 0; i < 16 && todo.length; i++) {
    if (i) await new Promise(r => setTimeout(r, 2500));
    const now = todo.slice(0, 50), near = new Set(todo.slice(50)); now.forEach(x => seen.add(x));
    const walk = (m: any) => m.relations?.edges.forEach((e: any) => {
      if ((e.relationType !== 'SEQUEL' && e.relationType !== 'PREQUEL') || e.node.type !== 'ANIME') return;
      links.push([m.id, e.node.id]); near.add(e.node.id); walk(e.node);
    });
    (await query<any>('query($i:[Int]){Page(perPage:50){media(id_in:$i,type:ANIME){id relations{edges{relationType node{id type relations{edges{relationType node{id type}}}}}}}}}', { i: now })).Page.media.forEach(walk);
    todo = [...near].filter(x => !seen.has(x));
  }
  return { seen: [...seen], links };
}

/** Every anime before and after this one in the story. AniList keeps each season as its own title, linked to the next. */
const stories = new Map<number, Part[]>();
export async function story(id: number): Promise<Part[]> {
  const hit = stories.get(id); if (hit) return hit;
  const found = new Map<number, Part>(), asked = new Set<number>(); let todo = [id];
  // Each request also brings the neighbours' neighbours, so a long series needs only a few
  for (let i = 0; i < 5 && todo.length && found.size < 60; i++) {
    todo.forEach(x => asked.add(x));
    const near = new Set<number>(), walk = (edges: any[]) => edges.forEach(e => {
      if ((e.relationType !== 'SEQUEL' && e.relationType !== 'PREQUEL') || e.node.type !== 'ANIME') return;
      near.add(e.node.id); if (e.node.relations) walk(e.node.relations.edges);
    });
    const { Page } = await query<any>(`query($i:[Int]){Page(perPage:50){media(id_in:$i,type:ANIME){id title{romaji english native} format status episodes startDate{year month day} nextAiringEpisode{episode airingAt}
      relations{edges{relationType node{id type relations{edges{relationType node{id type}}}}}}}}}`, { i: todo.slice(0, 50) });
    for (const m of Page.media) { found.set(m.id, { id: m.id, title: m.title, format: m.format, airing: m.status, episodes: m.episodes, start: m.startDate, next: m.nextAiringEpisode ? { episode: m.nextAiringEpisode.episode, at: m.nextAiringEpisode.airingAt } : null }); walk(m.relations.edges); }
    todo = [...near].filter(x => !asked.has(x));
  }
  const all = [...found.values()].filter(p => p.format !== 'MUSIC');
  all.forEach(p => stories.set(p.id, all)); return all;
}
