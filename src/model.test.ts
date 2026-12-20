import { describe, expect, it } from 'vitest';
import { countLine, episodesOut, seasonRows, applyOrder, emptyLibrary, merge, signature, stamp, toWire, episodeText, newEntry, rankTrending, readLibrary, releaseDate, setStatus, setWatched, trendDay, upNext, type Anime, sortLanguages, joinSeries, groupSeries, faceOf, type Status } from './model';

const anime = (id: number, p: Partial<Anime> = {}): Anime => ({
  id, title: { romaji: 'T' + id, english: null, native: null }, cover: null, color: null, banner: null, format: 'TV', airing: 'FINISHED',
  episodes: 12, duration: 24, year: 2026, start: { year: 2026, month: 10, day: 4 }, studio: null, genres: [], score: null, summary: '', next: null, fetchedAt: 0, ...p });

describe('status', () => {
  it('starts watching on episode 1 and keeps the downloaded mark', () => {
    const e = setWatched(newEntry(anime(1), 'down', 2, 0, 1), 1, 2);
    expect(e).toMatchObject({ status: 'watching', watched: 1, kept: true });
    expect(setWatched(e, 0, 3).status).toBe('down');
  });
  it('completes on the last episode and never goes past it', () => {
    expect(setWatched(newEntry(anime(1), 'watching', 2, 0, 1), 99, 2)).toMatchObject({ status: 'done', watched: 12 });
  });
  it('completing by hand fills the count, watching again resets it', () => {
    const d = newEntry(anime(1), 'done', 2, 0, 1);
    expect(d.watched).toBe(12);
    expect(setStatus(d, 'watching', 2).watched).toBe(0);
  });
  it('does not complete an ongoing show with no known length', () => {
    expect(setWatched(newEntry(anime(1, { episodes: null }), 'watching', 2, 0, 1), 1100, 2)).toMatchObject({ status: 'watching', watched: 1100 });
  });
});

describe('up next', () => {
  const lib = { 1: newEntry(anime(1), 'want', 2, 0, 1), 2: newEntry(anime(2), 'down', 3, 1, 1), 3: newEntry(anime(3), 'watching', 3, 2, 1) };
  it('shows want and downloaded, highest priority first', () => expect(upNext(lib).map(e => e.anime.id)).toEqual([2, 1]));
  it('dropping under another heading changes priority', () => {
    const n = applyOrder(lib, ['p3', 'p2', 'p1', '1', '2']);
    expect([n[1].priority, n[2].priority, n[1].order, n[2].order]).toEqual([1, 1, 0, 1]);
    expect(n[3]).toBe(lib[3]);
  });
});

describe('trending', () => {
  const D = 86400, t = trendDay(Date.UTC(2026, 11, 19, 14, 56));
  it('starts the day at midnight in Japan', () => expect(new Date(t * 1000).toISOString()).toBe('2026-12-18T15:00:00.000Z'));
  it('ignores today, adds up seven days and reports movement', () => {
    const d = (n: number, v: number) => ({ date: t - n * D, trending: v });
    const r = rankTrending([
      { anime: anime(1), days: [d(0, 9999), d(1, 10), d(8, 50)] },
      { anime: anime(2), days: [d(1, 20), d(7, 20), d(9, 30)] },
      { anime: anime(3), days: [d(2, 5)] }], t);
    expect(r.map(x => [x.anime.id, x.move])).toEqual([[2, 1], [1, -1], [3, null]]);
  });
});

describe('text and backups', () => {
  it('shows as much of a date as is known', () => {
    expect(releaseDate({ year: 2026, month: 10, day: 4 })).toBe('4 Oct 2026');
    expect(releaseDate({ year: 2026, month: 10, day: null })).toBe('Oct 2026');
    expect(releaseDate({ year: null, month: null, day: null })).toBe('To be announced');
  });
  it('describes an ongoing show', () => expect(episodeText(anime(1, { episodes: null, next: { episode: 12, at: 0 } }))).toBe('Ongoing, 11 so far'));
  it('round-trips a backup, drops broken entries, refuses other files', () => {
    const l = emptyLibrary(); l.entries = { 1: newEntry(anime(1), 'want', 2, 0, 1), 2: { bad: true } as never };
    const back = readLibrary(JSON.parse(JSON.stringify(l)))!;
    expect(Object.keys(back.entries)).toEqual(['1']);
    expect(readLibrary({ hello: 1 })).toBeNull();
    expect(readLibrary(null)).toBeNull();
  });
});

describe('sync', () => {
  const base = () => stamp(emptyLibrary(), { ...emptyLibrary(), entries: { 1: newEntry(anime(1), 'want', 2, 0, 1), 2: newEntry(anime(2), 'want', 2, 1, 1) } }, 100);
  it('keeps the newest change per title and both additions', () => {
    const b = base(), t = 2000;
    const pc = stamp(b, { ...b, entries: { ...b.entries, 1: setStatus(b.entries[1], 'done', t), 3: newEntry(anime(3), 'want', 2, 2, t) } }, t);
    const phone = stamp(b, { ...b, entries: { ...b.entries, 1: setStatus(b.entries[1], 'down', t + 5), 4: newEntry(anime(4), 'want', 2, 2, t) } }, t + 5);
    const x = merge(pc, phone, t + 9), y = merge(phone, pc, t + 9);
    expect(Object.keys(x.entries)).toEqual(['1', '2', '3', '4']);
    expect(x.entries[1].status).toBe('down');
    expect(signature(x)).toBe(signature(y));
  });
  it('a deleted title stays deleted, unless it was changed later', () => {
    const b = base(), { 1: _, ...rest } = b.entries, del = stamp(b, { ...b, entries: rest }, 500);
    expect(merge(b, del, 600).entries[1]).toBeUndefined();
    const later = stamp(b, { ...b, entries: { ...b.entries, 1: { ...b.entries[1], priority: 3 } } }, 700);
    expect(merge(del, later, 800).entries[1].priority).toBe(3);
  });
  it('a deleted list disappears from titles on the other device', () => {
    const b = base(), other = stamp(b, { ...b, entries: { ...b.entries, 2: { ...b.entries[2], lists: ['new'] } } }, 600);
    const del = stamp(b, { ...b, lists: b.lists.filter(l => l.id !== 'new') }, 500), m = merge(del, other, 900);
    expect(m.lists.map(l => l.id)).toEqual(['masterpiece']);
    expect(m.entries[2].lists).toEqual([]);
  });
  it('survives the trip to the server without a difference', () => {
    const b = base(), back = readLibrary(JSON.parse(JSON.stringify(toWire(b))))!;
    expect(signature(back)).toBe(signature(b));
    expect(signature(merge(b, back, 900))).toBe(signature(b));
  });
});

describe('seasons', () => {
  const part = (id: number, english: string, year: number, p = {}) => ({ id, title: { english, romaji: null, native: null }, format: 'TV', airing: 'FINISHED', episodes: 12, next: null, start: { year, month: 4, day: 1 }, ...p });
  it('keeps parts inside their season and films out of the count', () => {
    const r = seasonRows([part(4, 'Titan Season 3 Part 2', 2019), part(1, 'Titan', 2013), part(3, 'Titan Season 3', 2018), part(2, 'Titan Season 2', 2017), part(5, 'Titan: The Movie', 2020, { format: 'MOVIE', episodes: 1 }), part(6, 'Titan Final Season', 2021)]);
    expect(r.rows.map(x => x.label)).toEqual(['Season 1', 'Season 2', 'Season 3', 'Season 3, part 2', 'Film', 'Season 4']);
    expect(r.seasons).toBe(4);
  });
  it('tells how much of a running show is out', () => {
    const a = anime(1, { airing: 'RELEASING', episodes: 12, next: { episode: 8, at: 1000 } });
    expect(episodesOut(a, 999000)).toBe(7); expect(episodesOut(a, 1000000)).toBe(8);
    expect(countLine(a, 999000)).toBe('7 of 12 out');
    expect(countLine({ ...a, episodes: null, next: { episode: 1155, at: 1000 } }, 0)).toBe('1,154 out so far');
    expect(countLine(anime(1, { airing: 'NOT_YET_RELEASED', start: { year: 2027, month: 1, day: null } }), 0)).toBe('Coming Jan 2027');
  });
});

it('languages are listed once, Japanese and English first', () => {
  expect(sortLanguages(['Spanish', 'English', null, 'Japanese', 'French', 'English'])).toEqual(['Japanese', 'English', 'French', 'Spanish']);
  expect(sortLanguages([])).toEqual([]);
});

it('joins seasons into one series and opens the right one', () => {
  const s = joinSeries({}, [1, 2, 3, 9], [[3, 2], [2, 1]]);
  expect(s).toEqual({ 1: 1, 2: 1, 3: 1, 9: 9 });
  expect(joinSeries(s, [10], [[10, 9], [9, 3]])).toEqual({ 1: 1, 2: 1, 3: 1, 9: 1, 10: 1 });
  const mk = (id: number, status: Status, year: number) => newEntry({ id, title: { romaji: 't' + id, english: null, native: null }, start: { year, month: 1, day: 1 }, episodes: 12, format: 'TV' } as Anime, status, 2, id, 1);
  const g = groupSeries([mk(9, 'want', 2020), mk(3, 'want', 2022), mk(1, 'done', 2018), mk(2, 'want', 2020)], s);
  expect(g.map(x => x.map(e => e.anime.id))).toEqual([[9], [1, 2, 3]]);
  expect(faceOf(g[1]).anime.id).toBe(2);
  expect(upNext(Object.fromEntries(g.flat().map(e => [e.anime.id, e])), s).map(e => e.anime.id)).toEqual([2, 9]);
});
