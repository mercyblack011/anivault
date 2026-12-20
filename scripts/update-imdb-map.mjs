// Builds src/data/imdb.json: AniList id -> IMDb id, from the open Fribb/anime-lists project.
import { writeFileSync } from 'node:fs';
const r = await fetch('https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-full.json');
if (!r.ok) throw new Error('Download failed: ' + r.status);
const out = {};
for (const x of await r.json()) {
  const id = Array.isArray(x.imdb_id) ? x.imdb_id[0] : x.imdb_id;
  if (Number.isInteger(x.anilist_id) && /^tt\d+$/.test(id ?? '')) out[x.anilist_id] = id;
}
writeFileSync(new URL('../src/data/imdb.json', import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, 'titles');
