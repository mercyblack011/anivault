import { useSyncExternalStore } from 'react';
import { applyOrder, emptyLibrary, joinSeries, merge, seriesOf, newEntry, nextOrder, readLibrary, stamp, setStatus, setWatched, STATUS_NAME, titleOf,
  type Anime, type Choice, type Entry, type Library, type Priority, type Settings, type Status } from './model';
import { byIds, seriesLinks } from './api';
import { loadRaw, saveRaw, tick } from './platform';

export interface Toast { id: number; text: string; undo?: boolean; bad?: boolean }
interface State { lib: Library; toast: Toast | null }
let state: State = { lib: emptyLibrary(), toast: null };
const subs = new Set<() => void>();
const emit = (s: State) => { state = s; subs.forEach(f => f()); };
export const getLib = () => state.lib;
export function useStore<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => pick(state));
}

/* Saving: one write at a time, always ending with the newest state */
let writing = false, dirty = false;
async function save() {
  dirty = true;
  if (writing) return;
  writing = true;
  try { while (dirty) { dirty = false; await saveRaw(JSON.stringify(state.lib)); } }
  catch { say('Could not save your library. Check the free space on this device.', { bad: true }); }
  finally { writing = false; }
}
function setLib(p: Partial<Library>) { emit({ ...state, lib: { ...state.lib, ...p } }); void save(); }
/** For what the person did. It is stamped with the time and sent to their other devices. */
let changed = () => {};
export const onUserChange = (f: () => void) => { changed = f; };
function setUser(p: Partial<Library>) { setLib(stamp(state.lib, { ...state.lib, ...p }, Date.now())); changed(); }

export async function start(): Promise<void> {
  const raw = await loadRaw();
  if (raw) {
    let lib: Library | null = null;
    try { lib = readLibrary(JSON.parse(raw)); } catch { /* damaged file, handled below */ }
    if (lib) emit({ ...state, lib });
    else { await saveRaw(raw, true); say('The saved library could not be read. A copy was kept beside it.', { bad: true }); }
  }
  void refresh().then(linkSeries);
}

let n = 0;
export function say(text: string, o: { undo?: boolean; bad?: boolean } = {}) { emit({ ...state, toast: { id: ++n, text, ...o } }); }
export const closeToast = (id?: number) => { if (state.toast && (id === undefined || state.toast.id === id)) emit({ ...state, toast: null }); };
/** Only the titles a change touched, so undo never disturbs what arrived from another device. */
let last: Record<string, Entry | undefined> | null = null;
export function undo() {
  if (!last) return;
  const entries = { ...state.lib.entries };
  for (const [id, e] of Object.entries(last)) if (e) entries[id] = e; else delete entries[id];
  last = null; setUser({ entries }); closeToast();
}
/** Every change to titles goes through here, so every change can be undone. */
function change(entries: Record<string, Entry>, text?: string) {
  if (entries === state.lib.entries) return;
  const was = state.lib.entries;
  last = Object.fromEntries([...new Set([...Object.keys(was), ...Object.keys(entries)])].filter(id => was[id] !== entries[id]).map(id => [id, was[id]]));
  setUser({ entries });
  if (text) say(text, { undo: true });
}
const name = (a: Anime) => titleOf(a, state.lib.settings.lang);
const each = (ids: number[], f: (e: Entry) => Entry) => {
  const out = { ...state.lib.entries };
  for (const id of ids) if (out[id]) out[id] = f(out[id]);
  return out;
};
const what = (ids: number[]) => ids.length === 1 && state.lib.entries[ids[0]] ? name(state.lib.entries[ids[0]].anime) : `${ids.length} titles`;

export function add(anime: Anime, status: Status = 'want', priority: Priority = 2, lists: string[] = []) {
  const now = Date.now(), e = newEntry(anime, status, priority, nextOrder(state.lib.entries), now);
  change({ ...state.lib.entries, [anime.id]: { ...e, lists } }, `${name(anime)} added to ${STATUS_NAME[status]}`);
}
export function mark(ids: number[], status: Status) {
  if (!ids.some(i => state.lib.entries[i] && state.lib.entries[i].status !== status)) return;
  const w = what(ids); void tick();
  change(each(ids, e => setStatus(e, status, Date.now())), status === 'done' ? `${w} completed` : `${w} moved to ${STATUS_NAME[status]}`);
}
export function episode(id: number, count: number) {
  const e = state.lib.entries[id]; if (!e) return;
  const next = setWatched(e, count, Date.now()); if (next === e) return;
  void tick();
  change({ ...state.lib.entries, [id]: next }, next.status === 'done' ? `${name(e.anime)} completed` : `${name(e.anime)}, episode ${next.watched} marked`);
}
export function keep(id: number, kept: boolean) { change(each([id], e => ({ ...e, kept }))); }
export function remove(ids: number[]) {
  const w = what(ids), out = { ...state.lib.entries };
  ids.forEach(i => delete out[i]); change(out, `${w} removed`);
}
export function prioritise(id: number, priority: Priority) { change(each([id], e => ({ ...e, priority, order: nextOrder(state.lib.entries) }))); }
/** Later seasons of a moved series come along, so they turn up in the same place when their turn comes. */
export function reorder(ids: string[]) {
  const was = state.lib.entries, out = applyOrder(was, ids), moved = new Map<number, Entry>();
  for (const id of ids) if (out[id] && out[id] !== was[id]) moved.set(seriesOf(Number(id), state.lib.series), out[id]);
  for (const [id, e] of Object.entries(out)) {
    const m = moved.get(seriesOf(Number(id), state.lib.series));
    if (m && !ids.includes(id) && (e.status === 'want' || e.status === 'down')) out[id] = { ...e, priority: m.priority, order: m.order };
  }
  change(out);
}

/** One save for a whole series: a status for each season, nothing for the ones not wanted. `lists` goes to every saved season, or with `keepLists` only to the new ones. */
export function saveSeasons(list: Anime[], pick: Record<number, Choice>, lists: string[] | null, family: number[], text: string, keepLists = false) {
  const now = Date.now(), out = { ...state.lib.entries };
  if (family.length > 1) setLib({ series: joinSeries(state.lib.series ?? {}, family, family.slice(1).map(id => [family[0], id])) });
  for (const [k, s] of Object.entries(pick)) {
    const have = out[k], a = list.find(x => x.id === Number(k));
    if (!s) { if (have) delete out[k]; continue; }
    let e = have ? setStatus(have, s, now) : a ? newEntry(a, s, 2, nextOrder(out), now) : null;
    if (!e) continue;
    if (lists && !(have && keepLists) && (e.lists.length !== lists.length || lists.some(l => !e!.lists.includes(l)))) e = { ...e, lists };
    if (e !== have) out[k] = e;
  }
  const same = Object.keys(out).length === Object.keys(state.lib.entries).length && Object.keys(out).every(k => out[k] === state.lib.entries[k]);
  if (!same) change(out, text);
}
/** Finds out which saved titles belong together. Once per title, kept on this device. */
let linking = false;
export async function linkSeries() {
  const todo = Object.keys(state.lib.entries).filter(id => state.lib.series?.[id] === undefined).map(Number);
  if (linking || !todo.length) return;
  linking = true;
  try { const { seen, links } = await seriesLinks(todo); setLib({ series: joinSeries(state.lib.series ?? {}, seen, links) }); } catch { /* next start tries again */ } finally { linking = false; }
}

export function toggleList(ids: number[], list: string) {
  const all = ids.every(i => state.lib.entries[i]?.lists.includes(list));
  change(each(ids, e => ({ ...e, lists: all ? e.lists.filter(l => l !== list) : [...new Set([...e.lists, list])] })));
}
export function createList(text: string): string {
  const id = 'l' + Date.now().toString(36);
  setUser({ lists: [...state.lib.lists, { id, name: text.trim().slice(0, 40), icon: 'folder' }] }); return id;
}
export const renameList = (id: string, text: string) => setUser({ lists: state.lib.lists.map(l => (l.id === id ? { ...l, name: text.trim().slice(0, 40) } : l)) });
export function deleteList(id: string) {
  last = null; closeToast();
  setUser({ lists: state.lib.lists.filter(l => l.id !== id), entries: each(Object.keys(state.lib.entries).map(Number), e => (e.lists.includes(id) ? { ...e, lists: e.lists.filter(l => l !== id) } : e)) });
}

export const setSettings = (p: Partial<Settings>) => setLib({ settings: { ...state.lib.settings, ...p } });
export const setTrending = (trending: Library['trending']) => setLib({ trending });
/** New facts never touch the person's own marks. */
export function updateFacts(list: Anime[]) {
  const entries = { ...state.lib.entries }; let hit = false;
  for (const a of list) if (entries[a.id]) { entries[a.id] = { ...entries[a.id], anime: a }; hit = true; }
  if (hit) setLib({ entries });
}
export function setImdb(id: number, imdb: Entry['imdb']) { if (state.lib.entries[id]) setLib({ entries: each([id], e => ({ ...e, imdb })) }); }
export function restore(lib: Library) { last = null; setUser({ ...lib, account: state.lib.account, removed: state.lib.removed, settings: { ...lib.settings, omdbKey: lib.settings.omdbKey || state.lib.settings.omdbKey } }); }

/** Airing titles daily, finished ones monthly, 50 at a time and eight requests at most. */
export async function refresh() {
  const now = Date.now(), H = 3600e3;
  const old = Object.values(state.lib.entries).filter(e => now - e.anime.fetchedAt > (e.anime.airing === 'FINISHED' || e.anime.airing === 'CANCELLED' ? 720 : 24) * H)
    .sort((a, b) => a.anime.fetchedAt - b.anime.fetchedAt).slice(0, 400).map(e => e.anime.id);
  try { for (let i = 0; i < old.length; i += 50) updateFacts(await byIds(old.slice(i, i + 50))); } catch { /* saved facts stay */ }
}

/* Account and syncing, used by sync.ts */
export const setAccount = (account: Library['account']) => setLib({ account });
export function mergeRemote(theirs: Library): boolean {
  const before = Object.keys(state.lib.entries).length, m = merge(state.lib, theirs, Date.now());
  setLib(m); void linkSeries(); return Object.keys(m.entries).length !== before;
}
export function clearDevice() { last = null; closeToast(); setLib({ ...emptyLibrary(), settings: state.lib.settings, trending: state.lib.trending, series: state.lib.series }); }
