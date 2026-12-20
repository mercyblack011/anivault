import { useEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type MouseEvent, type PointerEvent as RPointer } from 'react';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { countLine, DEFAULT_OMDB_KEY, episodesOut, faceOf, groupSeries, seriesOf, episodeText, facts, formatName, PRIORITY_NAME, readLibrary, releaseDate, seasonRows, STATUS_NAME, STATUSES, titleOf, trendDay, upNext, type Anime, type Choice, type Entry, type Library as Lib, type Part, type Priority, type Settings as Set_, type Status } from './model';
import { episode, getLib, keep, mark, prioritise, reorder, restore, saveSeasons, say, setImdb, setSettings, setTrending, updateFacts, useStore } from './store';
import { byIds, imdbId, imdbIsWholeSeries, imdbRating, languages, story, trending } from './api';
import { exportFile } from './platform';
import { Bones, Icon, isFilm, Pips, Poster, Row, spoken, STATUS_ICON, useTitle } from './ui';
import { ListPicker, SeasonPick, type At, type Kind, type Sort } from './sheets';
import { deleteAccount, signIn, signOut, signUp, sync, useSync } from './sync';
import rowLight from './assets/logo/row_light.png';
import rowDark from './assets/logo/row_dark.png';

export interface View { status: Status | 'all'; list: string | null; sort: Sort; kind: Kind }
type Open = (a: Anime, el?: HTMLElement) => void;
export const Logo = ({ className }: { className?: string }) => { const d = useStore(() => document.documentElement.dataset.theme === 'dark'); return <img className={className} src={d ? rowDark : rowLight} alt="AniVault" />; };

/* ---------- Library ---------- */
const SORTERS: Record<Sort, (a: Entry, b: Entry) => number> = {
  updated: (a, b) => b.updatedAt - a.updatedAt, added: (a, b) => b.addedAt - a.addedAt, title: () => 0,
  year: (a, b) => (b.anime.year ?? 9999) - (a.anime.year ?? 9999), score: (a, b) => (b.anime.score ?? -1) - (a.anime.score ?? -1) };

/** One card for a series. `g` holds the seasons that match the filter, `all` every saved one. The strip under the poster has a piece for each saved season, in the colour of its status. */
function Card({ g, all, open, menu, sel, toggle }: { g: Entry[]; all: Entry[]; open: Open; menu(id: number, at: At): void; sel: Set<number> | null; toggle(ids: number[]): void }) {
  const e = faceOf(g), many = all.length > 1, t = useTitle((many ? all : g)[0].anime), picked = !!sel && g.every(x => sel.has(x.anime.id)), n = many ? seasonRows(all.map(x => x.anime)).seasons : 0;
  const what = n > 1 ? `${n} seasons` : `${all.length} titles`, done = all.filter(x => x.status === 'done').length;
  const id = e.anime.id, press = useRef<{ t: number; x: number; y: number } | null>(null), held = useRef(false);
  const stop = () => { if (press.current) clearTimeout(press.current.t); press.current = null; };
  return <button className="card" data-id={id} data-card title={t} aria-label={many ? `${t}, ${what}: ${all.map(x => STATUS_NAME[x.status]).join(', ')}` : spoken(e.anime, t, e)} aria-pressed={sel ? picked : undefined}
    onPointerDown={(ev: RPointer) => { held.current = false; if (ev.pointerType === 'mouse') return; const { clientX: x, clientY: y } = ev; press.current = { x, y, t: window.setTimeout(() => { held.current = true; menu(id, { x, y }); }, 450) }; }}
    onPointerMove={ev => { if (press.current && Math.hypot(ev.clientX - press.current.x, ev.clientY - press.current.y) > 8) stop(); }} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}
    onContextMenu={ev => { ev.preventDefault(); if (held.current) return; stop();
      // Android sends this for a long press, often before the timer above, and cancels the touch
      if (/touch|pen/.test((ev.nativeEvent as PointerEvent).pointerType)) held.current = true;
      const b = ev.currentTarget.getBoundingClientRect(); menu(id, ev.clientX ? { x: ev.clientX, y: ev.clientY } : { x: b.left + 24, y: b.top + 24 }); }}
    onClick={(ev: MouseEvent<HTMLElement>) => { if (held.current) { held.current = false; return; } if (sel || ev.ctrlKey || ev.shiftKey) toggle(g.map(x => x.anime.id)); else open(e.anime, ev.currentTarget); }}>
    <Poster a={e.anime} />{sel && <span className="tick">{picked && <Icon n="check" />}</span>}
    {many && <span className="strip-row" aria-hidden>{all.map(x => <i key={x.anime.id} className={x.status} />)}</span>}
    <h3 className="one">{t}</h3><span className="meta one">{many ? `${what} · ${done === all.length ? 'all completed' : `${done} completed`}` : facts(e.anime)}</span></button>;
}

export function Library({ view, set, open, menu, sel, toggle, onAdd, onFilter, onLists }: { onLists(): void; view: View; set(p: Partial<View>): void; open: Open; menu(id: number, at: At): void; sel: Set<number> | null; toggle(ids: number[]): void; onAdd(): void; onFilter(): void }) {
  const lib = useStore(s => s.lib), all = Object.values(lib.entries), list = lib.lists.find(l => l.id === view.list);
  const base = all.filter(e => (!list || e.lists.includes(list.id)) && (view.kind === 'all' || (view.kind === 'other' ? e.anime.format !== 'TV' && e.anime.format !== 'MOVIE' : e.anime.format === view.kind)));
  const shown = base.filter(e => view.status === 'all' || e.status === view.status).sort(view.sort === 'title' ? (a, b) => titleOf(a.anime, lib.settings.lang).localeCompare(titleOf(b.anime, lib.settings.lang)) : SORTERS[view.sort]);
  const groups = groupSeries(shown, lib.series), count = (x: Entry[]) => groupSeries(x, lib.series).length;
  const whole = new Map(groupSeries(Object.values(lib.entries), lib.series).map(g => [seriesOf(g[0].anime.id, lib.series), g]));
  return <main className="page" key={view.list}>
    <div className="page-head">{list && <button className="ib narrow-only back-list" aria-label="Back to My lists" onClick={onLists}><Icon n="arrow_back" /></button>}<h1 className={`one tall ${list ? 'in-list' : ''}`}>{list?.name ?? 'Library'}</h1>
      <button className="field open-search wide-only" onClick={onAdd}><Icon n="search" /><span className="grow" style={{ textAlign: 'left' }}>Search or add anime</span><kbd>Ctrl K</kbd></button>
      {!list && <button className="ib narrow-only" aria-label="Search or add anime" onClick={onAdd}><Icon n="search" /></button>}
      <button className="ib" aria-label="Sort and filter" title="Sort and filter" onClick={onFilter}><Icon n="tune" /></button></div>
    {all.length > 0 && <div className="chips" role="group" aria-label="Status" style={{ marginBottom: 8 }}>
      <button className={`chip ${view.status === 'all' ? 'on' : ''}`} aria-pressed={view.status === 'all'} onClick={() => set({ status: 'all' })}>All {count(base)}</button>
      {STATUSES.map(s => <button key={s} className={`chip st ${s} ${view.status === s ? 'on' : ''}`} aria-pressed={view.status === s} onClick={() => set({ status: view.status === s ? 'all' : s })}><Icon n={STATUS_ICON[s]} fill />{STATUS_NAME[s]} {count(base.filter(e => e.status === s))}</button>)}</div>}
    {shown.length ? <div className="grid">{groups.map(g => <Card key={seriesOf(g[0].anime.id, lib.series)} g={g} all={whole.get(seriesOf(g[0].anime.id, lib.series)) ?? g} open={open} menu={menu} sel={sel} toggle={toggle} />)}</div>
      : !all.length ? <div className="empty"><Logo /><h2>Nothing here yet</h2><p className="muted">Add the first anime you want to watch.</p><button className="btn primary" onClick={onAdd}><Icon n="add" />Add anime</button></div>
        : <div className="empty"><h2>{list && !base.length ? 'This list is empty' : 'No titles match'}</h2><p className="muted">{list && !base.length ? 'Open a title and tick this list to fill it.' : 'Try another status or format.'}</p><button className="btn" onClick={() => set({ status: 'all', kind: 'all', list: null })}>Show everything</button></div>}
  </main>;
}

/* ---------- My lists: the phone's way to what the side bar shows on a wide window ---------- */
export function Lists({ onPick, onEdit }: { onPick(id: string): void; onEdit(id: string | null): void }) {
  const { lists, entries, series } = useStore(s => s.lib);
  return <main className="page"><div className="page-head"><h1>My lists</h1></div>
    <div className="my-lists">{lists.map(l => {
      const inside = Object.values(entries).filter(e => e.lists.includes(l.id)).sort((a, b) => b.updatedAt - a.updatedAt), shows = groupSeries(inside, series), n = shows.length;
      const covers = shows.map(faceOf).filter(e => e.anime.cover).slice(0, 3);
      return <div className="my-list" key={l.id}><button className="hit" onClick={() => onPick(l.id)}>
        <span className="pile" aria-hidden>{covers.length ? covers.map(e => <img key={e.anime.id} src={e.anime.cover!} alt="" loading="lazy" style={{ background: e.anime.color ?? undefined }} />) : <span className="none"><Icon n={l.icon} /></span>}</span>
        <span className="grow"><b className="lines2">{l.name}</b><span className="meta">{n ? `${n} title${n > 1 ? 's' : ''}` : 'Empty'}</span></span></button>
        <button className="ib" aria-label={`Edit ${l.name}`} onClick={() => onEdit(l.id)}><Icon n="edit" /></button></div>; })}</div>
    {!lists.length && <div className="empty"><h2>No lists yet</h2><p className="muted">Make one to group anime your own way.</p></div>}
    <button className="btn wide" style={{ marginTop: 12 }} onClick={() => onEdit(null)}><Icon n="add" />New list</button></main>;
}

/* ---------- Up next ---------- */
function SortRow({ id, e, open, menu }: { id: string; e?: Entry; open: Open; menu(id: number, at: At): void }) {
  const s = useSortable({ id, disabled: { draggable: !e }, transition: { duration: 240, easing: 'cubic-bezier(.2,0,0,1)' } });
  const style: CSSProperties = { transform: CSS.Translate.toString(s.transform), transition: s.transition };
  if (!e) { const p = Number(id[1]) as Priority; return <h2 ref={s.setNodeRef} className="group" style={style}><Pips p={p} />{PRIORITY_NAME[p]}</h2>; }
  return <div ref={s.setNodeRef} className={`sort-row ${s.isDragging ? 'drag' : ''}`} style={style} onContextMenu={ev => { ev.preventDefault(); menu(e.anime.id, { x: ev.clientX, y: ev.clientY }); }}>
    <Row a={e.anime} onOpen={el => open(e.anime, el)} end={<button className="ib" aria-label="More" title="More" onClick={ev => { const b = ev.currentTarget.getBoundingClientRect(); menu(e.anime.id, { x: b.left, y: b.bottom }); }}><Icon n="more_vert" /></button>} />
    <button className="handle" title="Drag to move" {...s.attributes} {...s.listeners} aria-label={`Move ${titleOf(e.anime, getLib().settings.lang)}`}><Icon n="drag_indicator" /></button></div>;
}
export const upIds = ({ entries, series }: Pick<Lib, 'entries' | 'series'>): string[] => {
  const rows = upNext(entries, series ?? {}); return ([3, 2, 1] as Priority[]).flatMap(p => ['p' + p, ...rows.filter(e => e.priority === p).map(e => String(e.anime.id))]);
};
export function UpNext({ open, menu, onAdd }: { open: Open; menu(id: number, at: At): void; onAdd(): void }) {
  const lib = useStore(s => s.lib), entries = lib.entries, ids = upIds(lib);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const end = ({ active, over }: DragEndEvent) => { if (over && over.id !== active.id) reorder(arrayMove(ids, ids.indexOf(String(active.id)), Math.max(1, ids.indexOf(String(over.id))))); };
  return <main className="page"><div className="page-head"><h1>Up next</h1></div>
    {ids.length === 3 ? <div className="empty"><h2>Nothing is waiting</h2><p className="muted">Titles marked Want to watch or Downloaded line up here.</p><button className="btn primary" onClick={onAdd}><Icon n="add" />Add anime</button></div>
      : <><p className="muted small">Drag to change the order. Dropping in another group changes the priority.</p>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}><SortableContext items={ids} strategy={verticalListSortingStrategy}>{ids.map(id => <SortRow key={id} id={id} e={entries[id]} open={open} menu={menu} />)}</SortableContext></DndContext></>}
  </main>;
}

/* ---------- Trending ---------- */
let risen = false;
const dayMonth = (s: number, month: boolean) => new Date((s + 32400) * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: month ? 'long' : undefined, timeZone: 'UTC' });
const moveText = (m: number | null) => (m === null ? 'New' : m ? `${m > 0 ? 'Up' : 'Down'} ${Math.abs(m)}` : 'No change');
const Move = ({ m }: { m: number | null }) => <span className={`mv ${m === null ? 'new' : ''}`} title={m === null ? 'Not in the top 10 the week before' : 'Compared with the week before'}>{m ? <Icon n={m > 0 ? 'arrow_drop_up' : 'arrow_drop_down'} /> : null}{moveText(m)}</span>;

function Rank({ a, no, move, open, onAdd, i }: { a: Anime; no: number; move: number | null; open: Open; onAdd(a: Anime): void; i: number }) {
  const t = useTitle(a), e = useStore(s => s.lib.entries[a.id]);
  return <div className="rank" data-id={a.id} style={{ '--i': i } as CSSProperties}>
    <button className="rowhit" aria-label={`${no}. ${spoken(a, t, e)}, ${moveText(move)}`} onClick={ev => open(a, ev.currentTarget)}>
      <Poster a={a} /><span className="no">{no}</span>
      <span className="txt"><h3 className="lines2">{t}</h3><span className="meta one">{facts(a)}</span><span className="meta one genres">{a.genres.slice(0, 2).join(', ')}</span><Move m={move} /></span></button>
    <span className="foot"><Move m={move} />{e ? <span className={`chip st ${e.status}`}><Icon n={STATUS_ICON[e.status]} fill />{STATUS_NAME[e.status]}</span>
      : <button className="chip" onClick={() => onAdd(a)}><Icon n="add" />Add</button>}</span></div>;
}
function First({ a, move, open, onAdd, menu }: { menu(id: number, at: At): void; a: Anime; move: number | null; open: Open; onAdd(a: Anime): void }) {
  const t = useTitle(a), e = useStore(s => s.lib.entries[a.id]);
  return <section className="first" data-id={a.id}>
    <div className="art" style={{ background: a.color ?? undefined }}>{(a.banner ?? a.cover) && <img src={a.banner ?? a.cover!} alt="" />}</div>
    <div className="plate">
      <button className="cover" aria-label={`Details: ${t}`} onClick={ev => open(a, ev.currentTarget)}><Poster a={a} /></button>
      <span className="no" role="img" aria-label="Number 1">1</span>
      <div className="txt"><h2 className="headline lines2">{t}</h2>
        <p className="meta">{facts(a)}{a.score ? ` · AniList ${a.score}%` : ''}</p><Move m={move} /><p className="small story">{a.summary}</p></div>
      <div className="acts">{e ? <button className={`btn st ${e.status}`} aria-haspopup="dialog" onClick={ev => { const b = ev.currentTarget.getBoundingClientRect(); menu(a.id, { x: b.left, y: b.bottom + 4 }); }}><Icon n={STATUS_ICON[e.status]} fill />{STATUS_NAME[e.status]}<Icon n="keyboard_arrow_down" /></button> : <button className="btn primary" onClick={() => onAdd(a)}><Icon n="add" />Add to library</button>}
        <button className="btn ghost" onClick={() => open(a)}>Details</button></div></div></section>;
}
export function Trending({ open, onAdd, menu }: { menu(id: number, at: At): void; open: Open; onAdd(a: Anime): void }) {
  const t = useStore(s => s.lib.trending), [bad, setBad] = useState(''), [n, setN] = useState(0);
  const stale = t?.day !== String(trendDay(Date.now()));
  useEffect(() => {
    if (!stale) return; let on = true; setBad('');
    trending().then(r => { setTrending(r); updateFacts(r.rows.map(x => x.anime)); }, e => on && setBad(e.message)); return () => { on = false; };
  }, [n, stale]);
  const rise = useRef(!risen); useEffect(() => { if (t) risen = true; }, [t]);
  const same = t && dayMonth(t.from, true).split(' ')[1] === dayMonth(t.to, true).split(' ')[1];
  return <main className="page"><header className="trend-head"><h1>Trending this week</h1>
    {t && <p className="muted small">Top 10 on AniList, {dayMonth(t.from, !same)} to {dayMonth(t.to, true)}</p>}</header>
    {bad && <div className="note"><Icon n="cloud_off" /><div><p>{bad}{t ? ' Showing the last saved list.' : ''}</p><button className="btn text" onClick={() => setN(n + 1)}>Try again</button></div></div>}
    {!t && !bad && <Bones rows />}
    {t?.rows[0] && <div className="trend"><First menu={menu} a={t.rows[0].anime} move={t.rows[0].move} open={open} onAdd={onAdd} />
      <div className={`ranks ${rise.current ? 'rise' : ''}`}>{t.rows.slice(1).map((x, i) => <Rank key={x.anime.id} a={x.anime} no={i + 2} move={x.move} open={open} onAdd={onAdd} i={i + 1} />)}</div></div>}
  </main>;
}

/* ---------- Details ---------- */
function Seasons({ a, onOther, onAdd }: { a: Anime; onOther(a: Anime): void; onAdd(a: Anime): void }) {
  const [parts, setParts] = useState<Part[] | null>(null), [bad, setBad] = useState(''), [n, setN] = useState(0), [busy, setBusy] = useState(0);
  const entries = useStore(s => s.lib.entries), lang = useStore(s => s.lib.settings.lang);
  useEffect(() => { let on = true; setBad(''); story(a.id).then(p => on && setParts(p), e => on && setBad(e.message)); return () => { on = false; }; }, [a.id, n]);
  if (bad) return <div className="section"><h3>Seasons</h3><p className="small muted">{bad} <button className="inline" onClick={() => setN(n + 1)}>Try again</button></p></div>;
  if (!parts) return <div className="section" role="status" aria-label="Loading seasons"><h3>Seasons</h3><div className="bones"><span className="bone" style={{ display: 'block', width: '60%' }} /></div></div>;
  const { rows, seasons } = seasonRows(parts), now = Date.now();
  if (!seasons) return null;
  const shows = rows.filter(r => r.label.startsWith('Season')), films = rows.filter(r => r.label === 'Film').length;
  const out = shows.reduce((t, r) => t + (episodesOut(r, now) ?? 0), 0);
  const open = async (id: number) => {
    const mine = entries[id]?.anime; if (mine) return onOther(mine);
    setBusy(id); try { const [x] = await byIds([id]); if (x) onOther(x); } catch (e) { say((e as Error).message, { bad: true }); } finally { setBusy(0); }
  };
  const set = async (r: Part, label: string, c: Choice) => {
    const t = titleOf({ title: r.title } as Anime, lang), mine = entries[r.id]; if ((mine?.status ?? '') === c) return;
    setBusy(r.id);
    try {
      const got = mine ? [mine.anime] : r.id === a.id ? [a] : await byIds([r.id]); if (!got.length) throw new Error('AniList did not send this season. Try again.');
      // A season added here joins the lists its series is already in
      const lists = mine ? mine.lists : [...new Set(rows.flatMap(x => entries[x.id]?.lists ?? []))];
      saveSeasons(got, { [r.id]: c }, lists, rows.map(x => x.id), c ? `${label} of ${t}: ${STATUS_NAME[c]}` : `${t} removed`);
    } catch (e) { say((e as Error).message, { bad: true }); } finally { setBusy(0); }
  };
  return <div className="section"><div className="row"><h3 className="grow">Seasons</h3>{rows.length > 1 && <button className="btn text" onClick={() => onAdd(a)}>Set all</button>}</div>
    <p className="small muted" style={{ margin: '-4px 0 8px' }}>{[`${seasons} season${seasons > 1 ? 's' : ''}`, films ? `${films} film${films > 1 ? 's' : ''}` : null, out ? `${out.toLocaleString('en-GB')} episodes out` : null].filter(Boolean).join(', ')}</p>
    <div className="seasons">{rows.map(r => { const e = entries[r.id], here = r.id === a.id, t = titleOf({ title: r.title } as Anime, lang);
      return <div key={r.id} className={`season ${e ? e.status : ''}`} aria-current={here || undefined}><u />
        <button className="go" disabled={here || busy === r.id} title={t} onClick={() => void open(r.id)}><b>{r.label}{here && <span className="muted"> · this one</span>}</b><span className="meta one">{[r.start.year, countLine(r, now)].filter(Boolean).join(' · ')}</span><span className="meta one">{t}</span></button>
        <SeasonPick value={e?.status ?? ''} name={`${r.label}, ${t}`} soon={r.airing === 'NOT_YET_RELEASED'} busy={busy === r.id} onPick={c => void set(r, r.label, c)} /></div>; })}</div></div>;
}
function Languages({ id }: { id: number }) {
  const [all, setAll] = useState<string[] | null>(null), [bad, setBad] = useState(''), [n, setN] = useState(0);
  useEffect(() => { let on = true; setBad(''); languages(id).then(l => on && setAll(l), e => on && setBad(e.message)); return () => { on = false; }; }, [id, n]);
  return <div className="section"><h3>Languages</h3>
    {bad ? <p className="small muted">{bad} <button className="inline" onClick={() => setN(n + 1)}>Try again</button></p>
      : !all ? <div className="bones" role="status" aria-label="Loading languages"><span className="bone" style={{ display: 'block', width: '60%' }} /></div>
        : !all.length ? <p className="small muted">AniList has no voice cast for this title yet.</p>
          : <><p className="small muted" style={{ margin: '-4px 0 8px' }}>Voiced in {all.length} language{all.length > 1 ? 's' : ''}. Subtitles depend on where you watch.</p>
            <ul className="langs">{all.map(l => <li key={l}>{l}</li>)}</ul></>}</div>;
}
export function Details({ a: given, onClose, onAdd, onOther, menu }: { onOther(a: Anime): void; a: Anime; onClose(): void; onAdd(a: Anime): void; menu(id: number, at: At): void }) {
  const e = useStore(s => s.lib.entries[given.id]), a = e?.anime ?? given, t = useTitle(a), key = useStore(s => s.lib.settings.omdbKey) || DEFAULT_OMDB_KEY;
  const [more, setMore] = useState(false), [err, setErr] = useState(''), [rating, setRating] = useState(e?.imdb);
  const id = imdbId(a.id), box = useRef<HTMLElement>(null);
  useEffect(() => {
    setErr('');
    const saved = getLib().entries[a.id]?.imdb; setRating(saved);
    if (!id || (saved && Date.now() - saved.at < 7 * 864e5)) return;
    let on = true;
    imdbRating(a.id, key).then(r => { if (on) setRating(r); setImdb(a.id, r); }, x => on && setErr(x.message)); return () => { on = false; };
  }, [a.id, key]);
  useEffect(() => { if (Date.now() - a.fetchedAt > 3600e3 && e) byIds([a.id]).then(updateFacts, () => {}); box.current?.focus({ preventScroll: true }); }, []);
  const menuAt = (el: HTMLElement) => { const b = el.getBoundingClientRect(); menu(a.id, { x: b.left, y: b.bottom + 4 }); };
  const when = a.next && a.next.at * 1000 > Date.now() ? `Ep ${a.next.episode}, ${new Date(a.next.at * 1000).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}` : null;
  const airing = a.airing === 'RELEASING' || a.airing === 'HIATUS', out = episodesOut(a, Date.now());
  const info: [string, string | null][] = [['Released', releaseDate(a.start)], ['Year', a.year ? String(a.year) : null], ['Episodes', a.episodes ? String(a.episodes) : airing ? 'Not announced' : episodeText(a)], ['Length', a.duration ? `${a.duration} min` : null], ['Format', formatName(a.format)], ['Studio', a.studio ?? 'Unknown']];
  return <aside className="details" ref={box} tabIndex={-1} aria-label={t}>
    <div className="top"><button className="ib fillbg" aria-label="Close details" title="Close" onClick={onClose}><Icon n="arrow_back" /></button>{e && <button className="ib fillbg" aria-label="More" title="More" onClick={ev => menuAt(ev.currentTarget)}><Icon n="more_vert" /></button>}</div>
    <div className="banner" style={{ background: a.color ?? undefined }}>{a.banner && <img src={a.banner} alt="" />}</div>
    <div className="inner">
      <div className="lead"><Poster a={a} shared /><div><h1 className={`lines2 ${t.length > 26 ? 'long' : ''}`} style={t.length > 26 ? { WebkitLineClamp: 4 } : undefined}>{t}</h1><p className="meta" style={{ marginTop: 4 }}>{a.genres.slice(0, 3).join(', ')}</p></div></div>
      <div className="row" style={{ marginTop: 16, gap: 8 }}>{e ? <>
        <button className={`status-btn ${e.status}`} aria-haspopup="dialog" onClick={ev => menuAt(ev.currentTarget)}><Icon n={STATUS_ICON[e.status]} fill />{STATUS_NAME[e.status]}{e.status === 'watching' && !isFilm(a) ? ` ${e.watched}/${a.episodes ?? '?'}` : ''}<Icon n="keyboard_arrow_down" /></button>
        {isFilm(a) ? null : <><button className="ib fillbg" aria-label="One episode back" title="One episode back" disabled={!e.watched} style={{ opacity: e.watched ? 1 : .4 }} onClick={() => episode(a.id, e.watched - 1)}><Icon n="exposure_neg_1" /></button>
        <button className="ib fillbg" aria-label="Mark next episode" title="Mark next episode" disabled={e.status === 'done'} style={{ opacity: e.status === 'done' ? .4 : 1 }} onClick={() => episode(a.id, e.watched + 1)}><Icon n="exposure_plus_1" /></button></>}</>
        : <button className="btn primary wide" onClick={() => onAdd(a)}><Icon n="add" />Add to library</button>}</div>
      <div className="scores">
        <div><p className="meta">{id && imdbIsWholeSeries(a.id) ? 'IMDb, all seasons' : 'IMDb'}</p>{rating?.rating ? <b>{rating.rating}<small> /10</small></b> : <b className="none">{!id || rating ? 'Not rated' : err ? 'Unavailable' : 'Loading'}</b>}</div>
        <div><p className="meta">AniList</p>{a.score ? <b>{a.score}<small> %</small></b> : <b className="none">Not rated</b>}</div></div>
      {err && <p className="small" style={{ color: 'var(--link)', marginTop: -8 }}>{err}</p>}
      {airing && <div className="airing"><div className="row"><b className="grow">{a.airing === 'HIATUS' ? 'On a break' : 'Airing now'}</b><b>{countLine(a, Date.now())}</b></div>
        {!!a.episodes && out !== null && <span className="bar" aria-hidden><i style={{ width: `${Math.min(100, (out / a.episodes) * 100)}%` }} /></span>}
        {when && <p className="small muted">Next: {when}</p>}</div>}
      <dl className="facts">{info.map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {a.summary && <div className="section"><h3>Story</h3><p className={`summary ${more ? '' : 'cut'}`}>{a.summary}</p>{a.summary.length > 220 && <button className="btn text" style={{ marginLeft: -8 }} aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Show less' : 'Read more'}</button>}</div>}
      <Seasons a={a} onOther={onOther} onAdd={onAdd} />
      <Languages id={a.id} />
      {e && (e.status === 'want' || e.status === 'down') && <div className="section"><h3>Priority</h3><div className="chips flow" role="radiogroup" aria-label="Priority">{([1, 2, 3] as Priority[]).map(p => <button key={p} role="radio" aria-checked={e.priority === p} className={`chip ${e.priority === p ? 'on' : ''}`} onClick={() => e.priority !== p && prioritise(a.id, p)}>{PRIORITY_NAME[p]}</button>)}</div></div>}
      {e && <div className="section"><h3>Lists</h3><ListPicker ids={[a.id]} /></div>}
      {e && (e.status === 'watching' || e.status === 'done') && <div className="section row"><Icon n="download_done" /><span className="grow">Files kept on this device</span><button className="switch" role="switch" aria-checked={e.kept} aria-label="Files kept on this device" onClick={() => keep(a.id, !e.kept)} /></div>}
      <p className="section small"><a href={`https://anilist.co/anime/${a.id}`} target="_blank" rel="noreferrer">Open on AniList</a>{id && <> · <a href={`https://www.imdb.com/title/${id}/`} target="_blank" rel="noreferrer">Open on IMDb</a></>}</p>
    </div></aside>;
}

/* ---------- Settings ---------- */
function Field({ label, ...p }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return <label className="labelled"><span className="small">{label}</span><span className="field"><input {...p} /></span></label>;
}
function AccountBox() {
  const me = useStore(s => s.lib.account), { busy, error } = useSync();
  const [mode, setMode] = useState<'up' | 'in' | 'out' | 'delete'>('up'), [v, setV] = useState({ name: '', email: '', password: '' }), [bad, setBad] = useState(''), [wait, setWait] = useState(false);
  const on = (k: keyof typeof v) => ({ value: v[k], onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }) });
  const run = async (f: () => Promise<unknown>, done: string, next: typeof mode) => {
    setBad(''); setWait(true);
    try { await f(); setV({ name: '', email: '', password: '' }); setMode(next); say(done); } catch (e) { setBad((e as Error).message); } finally { setWait(false); }
  };
  const alert = bad && <p className="small" role="alert" style={{ color: 'var(--link)' }}>{bad}</p>;
  if (me) return <section><h2>Account</h2>
    <div><b>{me.name}</b><p className="muted small">{me.email}</p></div>
    <p className="small" role="status">{busy ? 'Syncing…' : error ? error : me.syncedAt ? `Synced ${new Date(me.syncedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Not synced yet'}</p>
    {mode === 'out' ? <div className="note" style={{ display: 'block' }}><p>Keep your library on this device after signing out?</p><div className="row wrap" style={{ marginTop: 12 }}>
      <button className="btn" disabled={wait} onClick={() => void run(() => signOut(false), 'Signed out', 'in')}>Keep it here</button><button className="btn outline" disabled={wait} onClick={() => void run(() => signOut(true), 'Signed out', 'in')}>Remove it from here</button><button className="btn text" onClick={() => { setMode('in'); setBad(''); }}>Cancel</button></div>{alert}</div>
    : mode === 'delete' ? <form className="note form" onSubmit={e => { e.preventDefault(); void run(() => deleteAccount(v.password), 'Account deleted', 'up'); }}><p>This deletes your account and the online copy of your library. The library on this device stays.</p>
      <Field label="Password" type="password" autoComplete="current-password" required {...on('password')} />{alert}
      <div className="row wrap"><button type="button" className="btn" onClick={() => { setMode('in'); setBad(''); }}>Keep account</button><button className="btn outline" disabled={wait}>Delete account</button></div></form>
    : <div className="row wrap"><button className="btn" disabled={busy} onClick={() => void sync()}>Sync now</button><button className="btn" onClick={() => setMode('out')}>Sign out</button><button className="btn text" onClick={() => setMode('delete')}>Delete account</button></div>}
  </section>;
  const up = mode === 'up';
  return <section><h2>{up ? 'Create an account to sync' : 'Sign in to sync'}</h2><p className="muted small">Your library stays the same on your PC and phone. Your name, email and library are saved on anivalut.free.nf.</p>
    <form className="form" onSubmit={e => { e.preventDefault(); void run(() => (up ? signUp(v.name, v.email, v.password) : signIn(v.email, v.password)), up ? 'Account created' : 'Signed in', 'in'); }}>
      {up && <Field label="Name" autoComplete="name" maxLength={60} required {...on('name')} />}
      <Field label="Email" type="email" autoComplete="email" required {...on('email')} />
      <Field label={up ? 'Password, at least 8 characters' : 'Password'} type="password" autoComplete={up ? 'new-password' : 'current-password'} minLength={up ? 8 : undefined} maxLength={72} required {...on('password')} />
      {up && <p className="muted small">Keep the password safe. It cannot be reset by email yet.</p>}{alert}
      <div className="row wrap"><button className="btn primary" disabled={wait}>{wait ? 'One moment…' : up ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="btn text" onClick={() => { setMode(up ? 'in' : 'up'); setBad(''); }}>{up ? 'I have an account' : 'Create an account'}</button></div></form></section>;
}
function Pick<K extends keyof Set_>({ k, label, options }: { k: K; label: string; options: [Set_[K], string][] }) {
  const v = useStore(s => s.lib.settings[k]);
  return <div className="seg" role="radiogroup" aria-label={label}>{options.map(([o, n]) => <button key={String(o)} role="radio" aria-checked={v === o} className={`chip ${v === o ? 'on' : ''}`} onClick={() => setSettings({ [k]: o } as Partial<Set_>)}>{v === o && <Icon n="check" />}{n}</button>)}</div>;
}
export function Settings() {
  const s = useStore(x => x.lib.settings), count = useStore(x => Object.keys(x.lib.entries).length), [key, setKey] = useState(s.omdbKey), file = useRef<HTMLInputElement>(null), [pending, setPending] = useState<Lib | null>(null);
  const save = async () => {
    const lib = getLib(), d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    // The key is personal, so it stays out of a file people may share
    try { await exportFile(`AniVault backup ${day}.json`, JSON.stringify({ ...lib, trending: null, account: null, removed: {}, settings: { ...lib.settings, omdbKey: '' } })); } catch (e) { if (!/cancel/i.test(String(e))) say('The backup was not saved. Try again.', { bad: true }); }
  };
  const read = async (f?: File) => {
    if (!f) return; let lib: Lib | null = null;
    try { lib = readLibrary(JSON.parse(await f.text())); } catch { /* not JSON */ }
    if (file.current) file.current.value = '';
    if (lib) setPending(lib); else say('That file is not an AniVault backup.', { bad: true });
  };
  return <main className="page"><div className="page-head"><h1>Settings</h1></div><div className="settings">
    <AccountBox />
    <section><h2>Appearance</h2><Pick k="theme" label="Theme" options={[['system', 'Same as device'], ['light', 'Light'], ['dark', 'Dark']]} />
      <div className="row"><span className="grow">Reduce motion</span><button className="switch" role="switch" aria-checked={s.reduceMotion} aria-label="Reduce motion" onClick={() => setSettings({ reduceMotion: !s.reduceMotion })} /></div></section>
    <section><h2>Show titles in</h2><Pick k="lang" label="Title language" options={[['english', 'English'], ['romaji', 'Romaji'], ['native', 'Japanese']]} /></section>
    <section><h2>IMDb ratings</h2><p className="muted small">Ratings work straight away with a key everyone shares, up to 1,000 lookups a day. If that runs out, get your own free key from <a href="https://www.omdbapi.com/apikey.aspx" target="_blank" rel="noreferrer">omdbapi.com</a>.</p>
      <form className="row wrap" onSubmit={e => { e.preventDefault(); setSettings({ omdbKey: key.trim() }); say(key.trim() ? 'Your OMDb key is in use' : 'The shared key is in use'); }}><label className="field grow"><input value={key} placeholder="Using the shared key" aria-label="Your own OMDb key" autoComplete="off" spellCheck={false} onChange={e => setKey(e.target.value)} /></label><button className="btn" disabled={key.trim() === s.omdbKey}>Save key</button>
        {s.omdbKey && <button type="button" className="btn" onClick={() => { setKey(''); setSettings({ omdbKey: '' }); say('The shared key is in use'); }}>Use shared key</button>}</form></section>
    <section><h2>Backup</h2><p className="muted small">A backup file is a copy of your whole library that you keep yourself.</p>
      {pending ? <div className="note" style={{ display: 'block' }}><p>Replace the {count} titles here with the {Object.keys(pending.entries).length} titles in this backup?</p><div className="row" style={{ marginTop: 12 }}><button className="btn" onClick={() => setPending(null)}>Keep current</button><button className="btn primary" onClick={() => { restore(pending); setPending(null); say('Backup restored'); }}>Replace library</button></div></div>
        : <div className="row wrap"><button className="btn" onClick={save}>Save backup</button><button className="btn" onClick={() => file.current?.click()}>Restore backup</button></div>}
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => void read(e.target.files?.[0])} /></section>
    <section><Logo className="brand" /><p className="muted small">Version {__VERSION__}. Anime facts and activity come from AniList. IMDb ratings come through OMDb (CC BY-NC 4.0). ID matching comes from Fribb/anime-lists. AniVault is not connected to any of them, and does not download or play episodes.</p></section>
  </div></main>;
}
export { mark };
