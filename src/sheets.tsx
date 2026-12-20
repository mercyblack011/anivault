// Everything that opens above a page: status menu, add, filters, lists.
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { countLine, facts, seasonRows, seriesOf, STATUS_NAME, STATUSES, type Anime, type Choice, type Priority, type SeasonRow, type Status } from './model';
import { createList, deleteList, episode, getLib, mark, remove, renameList, reorder, saveSeasons, toggleList, useStore } from './store';
import { byIds, search, story, thisSeason } from './api';
import { upNext } from './model';
import { Bones, Icon, isFilm, Pips, Row, Sheet, STATUS_ICON, useModal, useTitle } from './ui';

export interface At { x: number; y: number }
const Radio = ({ on }: { on: boolean }) => <Icon n={on ? 'radio_button_checked' : 'radio_button_unchecked'} />;

export function StatusOptions({ value, pick, first }: { value: Status | null; pick(s: Status): void; first?: boolean }) {
  return <div role="radiogroup" aria-label="Status">{STATUSES.map((s, i) =>
    <button key={s} className={`opt ${s}`} role="radio" aria-checked={value === s} data-first={first && i === 0 ? '' : undefined} onClick={() => pick(s)}><u /><Icon n={STATUS_ICON[s]} /><span className="grow">{STATUS_NAME[s]}</span><Radio on={value === s} /></button>)}</div>;
}

export function TitleMenu({ ids, at, onClose, onSelect, onSeasons, movable }: { onSeasons?(a: Anime): void; ids: number[]; at: At; onClose(): void; onSelect?(): void; movable?: boolean }) {
  const entries = useStore(s => s.lib.entries), [view, setView] = useState<'main' | 'lists'>('main');
  const one = ids.length === 1 ? entries[ids[0]] : undefined;
  const title = useOne(one?.anime) ?? `${ids.length} titles`;
  const same = ids.every(i => entries[i]?.status === entries[ids[0]]?.status) ? entries[ids[0]]?.status ?? null : null;
  return <Sheet label={title} at={at} onClose={onClose}>{close => view === 'lists' ? <><h2>Add to a list</h2><ListPicker ids={ids} /><button className="opt" onClick={() => close()}><span className="grow">Finished</span></button></> : <>
    <h2 className="lines2">{title}</h2>
    <StatusOptions first value={same} pick={s => close(() => mark(ids, s))} />
    <hr />
    {one && one.status !== 'done' && !isFilm(one.anime) && <button className="opt" onClick={() => close(() => episode(one.anime.id, one.watched + 1))}><Icon n="exposure_plus_1" />Mark episode {one.watched + 1}</button>}
    {movable && one && <button className="opt" onClick={() => close(() => toTop(one.anime.id))}><Icon n="vertical_align_top" />Move to top</button>}
    {one && onSeasons && <button className="opt" onClick={() => close(() => onSeasons(one.anime))}><Icon n="lists" />Set each season</button>}
    <button className="opt" onClick={() => setView('lists')}><Icon n="playlist_add" />Add to a list</button>
    {onSelect && <button className="opt" onClick={() => close(onSelect)}><Icon n="checklist" />Select several</button>}
    <button className="opt" onClick={() => close(() => remove(ids))}><Icon n="delete" />Remove from library</button>
  </>}</Sheet>;
}
const useOne = (a?: Anime) => { const t = useTitle(a ?? ({ title: {} } as Anime)); return a ? t : null; };
export function toTop(id: number) {
  const rows = upNext(getLib().entries, getLib().series).map(e => e.anime.id).filter(x => x !== id);
  const p = (n: Priority) => rows.filter(x => getLib().entries[x].priority === n).map(String);
  reorder(['p3', String(id), ...p(3), 'p2', ...p(2), 'p1', ...p(1)]);
}

export function ListPicker({ ids }: { ids: number[] }) {
  const lists = useStore(s => s.lib.lists), entries = useStore(s => s.lib.entries);
  return <>{lists.map(l => { const on = ids.every(i => entries[i]?.lists.includes(l.id));
    return <button key={l.id} className="opt" role="checkbox" aria-checked={on} onClick={() => toggleList(ids, l.id)}><Icon n={l.icon} /><span className="grow one">{l.name}</span><Icon n={on ? 'check_box' : 'check_box_outline_blank'} /></button>; })}
    <NewList onMade={id => toggleList(ids, id)} /></>;
}
function NewList({ onMade }: { onMade(id: string): void }) {
  const [text, setText] = useState('');
  return <form className="row" style={{ margin: '8px 0' }} onSubmit={e => { e.preventDefault(); if (text.trim()) { onMade(createList(text)); setText(''); } }}>
    <label className="field grow" style={{ height: 48 }}><Icon n="add" /><input value={text} maxLength={40} placeholder="New list" aria-label="New list name" onChange={e => setText(e.target.value)} /></label>
    {text.trim() && <button className="btn primary">Create</button>}</form>;
}
export function ListSheet({ id, onClose, onGone }: { id: string | null; onClose(): void; onGone(): void }) {
  const list = useStore(s => s.lib.lists.find(l => l.id === id)), [text, setText] = useState(list?.name ?? ''), [sure, setSure] = useState(false);
  return <Sheet label={id ? 'Edit list' : 'New list'} onClose={onClose}>{close => <form onSubmit={e => { e.preventDefault(); if (text.trim()) close(() => (id ? renameList(id, text) : createList(text))); }}>
    <h2>{sure ? `Delete “${list?.name}”?` : id ? 'Edit list' : 'New list'}</h2>
    {sure ? <><p className="muted" style={{ margin: '8px 0 20px' }}>Titles stay in your library. The list itself cannot be brought back.</p>
      <div className="row"><button type="button" className="btn grow" onClick={() => setSure(false)}>Keep list</button><button type="button" className="btn outline grow" onClick={() => close(() => { deleteList(id!); onGone(); })}>Delete list</button></div></>
      : <><label className="field" style={{ margin: '12px 0 20px' }}><input data-first value={text} maxLength={40} placeholder="Rainy Sundays" aria-label="List name" onChange={e => setText(e.target.value)} /></label>
        <div className="row">{id && <button type="button" className="btn outline" onClick={() => setSure(true)}>Delete list</button>}<button className="btn primary grow" disabled={!text.trim()}>{id ? 'Save name' : 'Create list'}</button></div></>}
  </form>}</Sheet>;
}

/** The app's own drop-down for a status. Focus stays on the button, so it also works inside a sheet. `value` null shows the hint instead. */
function StatusSelect({ value, label, hint, soon, busy, onPick }: { value: Choice | null; label: string; hint?: string; soon?: boolean; busy?: boolean; onPick(c: Choice): void }) {
  const options = (['', ...STATUSES] as Choice[]).filter(s => !s || !soon || s === 'want' || s === value), id = useId();
  const [open, setOpen] = useState(false), [at, setAt] = useState(0), [pos, setPos] = useState<CSSProperties>({ visibility: 'hidden' });
  const btn = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null);
  const show = () => { setAt(Math.max(0, options.indexOf(value ?? ''))); setPos({ visibility: 'hidden' }); setOpen(true); };
  const choose = (c: Choice) => { setOpen(false); if (c !== value) onPick(c); };
  useLayoutEffect(() => {
    if (!open) return;
    const b = btn.current!.getBoundingClientRect(), h = menu.current!.offsetHeight, w = menu.current!.offsetWidth, up = b.bottom + 6 + h > innerHeight - 12 && b.top - 6 - h >= 12;
    setPos({ left: Math.max(12, Math.min(b.right - w, innerWidth - w - 12)), top: up ? b.top - 6 - h : Math.max(12, Math.min(b.bottom + 6, innerHeight - h - 12)), transformOrigin: up ? '100% 100%' : '100% 0' });
  }, [open]);
  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = e => {
    if (e.key === 'Tab') return setOpen(false);
    const step = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[e.key];
    if (step !== undefined) setAt(Math.max(0, Math.min(options.length - 1, step)));
    else if (e.key === 'Enter' || e.key === ' ') choose(options[at]);
    else if (e.key === 'Escape') setOpen(false);
    else if (e.key.length === 1) { const n = options.findIndex(s => (s ? STATUS_NAME[s] : NOT_WANTED).toLowerCase().startsWith(e.key.toLowerCase())); if (n >= 0) setAt(n); }
    // On the window, so this runs before the sheet below and only the menu closes
    e.preventDefault(); e.stopPropagation();
  };
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => keys.current(e), shut = () => setOpen(false);
    addEventListener('keydown', key, true); addEventListener('resize', shut); addEventListener('scroll', shut, true);
    return () => { removeEventListener('keydown', key, true); removeEventListener('resize', shut); removeEventListener('scroll', shut, true); };
  }, [open]);
  return <><button ref={btn} type="button" className={`season-pick ${value ?? ''}`} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-activedescendant={open ? id + at : undefined}
      aria-label={value === null ? label : `${label}: ${value ? STATUS_NAME[value] : NOT_WANTED}`} disabled={busy} onClick={() => (open ? setOpen(false) : show())}
      onKeyDown={e => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); e.stopPropagation(); show(); } }}>
      {value && <Icon n={STATUS_ICON[value]} fill />}<span>{value === null ? hint : value ? STATUS_NAME[value] : NOT_WANTED}</span><Icon n="keyboard_arrow_down" /></button>
    {open && createPortal(<><div className="pick-back" onPointerDown={e => e.preventDefault()} onClick={() => setOpen(false)} onWheel={() => setOpen(false)} />
      <div ref={menu} id={id} className="pick-menu" role="listbox" aria-label={label} style={pos} onPointerDown={e => e.preventDefault()}>{options.map((s, i) =>
        <div key={s} id={id + i} className={`opt ${s} ${i === at ? 'on' : ''}`} role="option" aria-selected={s === value} onPointerMove={() => i !== at && setAt(i)} onClick={() => choose(s)}><u /><Icon n={s ? STATUS_ICON[s] : 'close'} /><span className="grow">{s ? STATUS_NAME[s] : NOT_WANTED}</span><Radio on={s === value} /></div>)}</div></>, document.body)}</>;
}
const NOT_WANTED = 'Not wanted';
/** The status of one season. A season that is not out yet can only be wanted or not. */
export const SeasonPick = ({ value, name, soon, busy, onPick }: { value: Choice; name: string; soon?: boolean; busy?: boolean; onPick(c: Choice): void }) =>
  <StatusSelect value={value} label={`Status of ${name}`} soon={soon} busy={busy} onPick={onPick} />;

/** One save for the whole series. Each season has its own status, the lists are shared. A new series starts as Want to watch. */
export function AddSheet({ a, onClose }: { a: Anime; onClose(): void }) {
  const t = useTitle(a), lib = useStore(s => s.lib), family = seriesOf(a.id, lib.series);
  const own = Object.values(lib.entries).filter(e => e.anime.id === a.id || seriesOf(e.anime.id, lib.series) === family);
  const [on, setOn] = useState<string[]>(() => [...new Set(own.flatMap(e => e.lists))]);
  const [rows, setRows] = useState<SeasonRow[] | null>(null), [pick, setPick] = useState<Record<number, Choice>>({ [a.id]: lib.entries[a.id]?.status ?? 'want' });
  const [bad, setBad] = useState(''), [wait, setWait] = useState(false), touched = useRef(false), moved = useRef(false);
  useEffect(() => {
    let live = true;
    story(a.id).then(parts => {
      if (!live) return;
      const r = seasonRows(parts).rows, saved = getLib().entries, any = r.some(x => saved[x.id]); setRows(r);
      if (r.length > 1) setPick(p => Object.fromEntries(r.map(x => [x.id, x.id === a.id && touched.current ? p[x.id] : saved[x.id]?.status
        ?? (x.id === a.id || (!any && x.label.startsWith('Season') && x.airing !== 'NOT_YET_RELEASED') ? 'want' : '')])));
    }, () => live && setRows([]));
    return () => { live = false; };
  }, [a.id]);
  const many = !!rows && rows.length > 1, name = many ? rows![0].title[lib.settings.lang] || rows![0].title.romaji : t, flip = (id: string) => { moved.current = true; setOn(x => (x.includes(id) ? x.filter(i => i !== id) : [...x, id])); };
  const all = (c: Choice) => setPick(p => Object.fromEntries(rows!.map(r => [r.id, !r.label.startsWith('Season') && c ? p[r.id] : r.airing === 'NOT_YET_RELEASED' && c && c !== 'want' ? p[r.id] : c])));
  const count = Object.values(pick).filter(Boolean).length;
  const save = async (close: (then?: () => void) => void) => {
    setBad(''); setWait(true);
    try {
      const need = Object.entries(pick).filter(([id, s]) => s && Number(id) !== a.id && !getLib().entries[id]).map(([id]) => Number(id));
      const got = need.length ? await byIds(need) : [];
      if (got.length < need.length) throw new Error('AniList did not send every season. Try again.');
      close(() => saveSeasons([a, ...got], pick, on, many ? rows!.map(r => r.id) : [a.id], !count ? `${name} removed` : count > 1 ? `${name}: ${count} seasons saved` : `${many ? name : t} saved`, !moved.current));
    } catch (e) { setBad((e as Error).message); setWait(false); }
  };
  return <Sheet label={`Save ${t}`} onClose={onClose}>{close => <>
    <h2 className="lines2">Save {name}</h2>
    {many ? <div className="pick-list"><div className="row" style={{ margin: '12px 0 8px' }}><h3 className="grow">Seasons</h3><span className="set-all small"><span className="muted" aria-hidden>Set all</span>
        <StatusSelect value={null} label="Set all seasons" hint="Choose" onPick={all} /></span></div>
        {rows!.map(r => <div className="pick-row" key={r.id}><span className="grow"><b>{r.label}</b><span className="meta one">{[r.label.startsWith('Season') ? r.start.year : r.title[lib.settings.lang] || r.title.romaji, countLine(r, Date.now())].filter(Boolean).join(' · ')}</span></span>
          <SeasonPick value={pick[r.id] ?? ''} name={r.label} soon={r.airing === 'NOT_YET_RELEASED'} onPick={c => setPick(p => ({ ...p, [r.id]: c }))} /></div>)}</div>
      : <div className="pick-row" style={{ margin: '10px 0' }}><span className="grow"><b>Status</b><span className="meta" role="status">{rows ? 'You can change this later.' : 'Looking for more seasons…'}</span></span>
        <SeasonPick value={pick[a.id] ?? ''} name={t} soon={a.airing === 'NOT_YET_RELEASED'} onPick={c => { touched.current = true; setPick({ [a.id]: c }); }} /></div>}
    <h3 style={{ marginTop: 16 }}>Add to lists</h3>
    {lib.lists.map(l => <button key={l.id} className="opt" role="checkbox" aria-checked={on.includes(l.id)} onClick={() => flip(l.id)}><Icon n={l.icon} /><span className="grow one">{l.name}</span><Icon n={on.includes(l.id) ? 'check_box' : 'check_box_outline_blank'} /></button>)}
    <NewList onMade={flip} />
    <div className="sheet-foot">{bad && <p className="small" role="alert" style={{ color: 'var(--link)' }}>{bad}</p>}
      <button className="btn primary wide" data-first disabled={wait || (!count && !own.length)} onClick={() => void save(close)}>{wait ? 'Saving…' : count > 1 ? `Save ${count} seasons` : 'Save'}</button></div>
  </>}</Sheet>;
}

export type Sort = 'updated' | 'added' | 'title' | 'year' | 'score';
export const SORTS: Record<Sort, string> = { updated: 'Last changed', added: 'Last added', title: 'Title', year: 'Newest release', score: 'AniList score' };
export type Kind = 'all' | 'TV' | 'MOVIE' | 'other';
export function FilterSheet({ sort, kind, list, set, onClose, onEdit }: { sort: Sort; kind: Kind; list: string | null; set(p: { sort?: Sort; kind?: Kind; list?: string | null }): void; onClose(): void; onEdit(id: string | null): void }) {
  const lists = useStore(s => s.lib.lists);
  return <Sheet label="Sort and filter" onClose={onClose}>{close => <>
    <h2>Sort and filter</h2>
    <h3 style={{ margin: '16px 0 8px' }}>Sort by</h3><div className="chips flow">{(Object.keys(SORTS) as Sort[]).map(s => <button key={s} aria-pressed={s === sort} className={`chip ${s === sort ? 'on' : ''}`} onClick={() => set({ sort: s })}>{s === sort && <Icon n="check" />}{SORTS[s]}</button>)}</div>
    <h3 style={{ margin: '20px 0 8px' }}>Format</h3><div className="chips flow">{([['all', 'All'], ['TV', 'TV'], ['MOVIE', 'Movie'], ['other', 'Other']] as [Kind, string][]).map(([k, n]) => <button key={k} aria-pressed={k === kind} className={`chip ${k === kind ? 'on' : ''}`} onClick={() => set({ kind: k })}>{k === kind && <Icon n="check" />}{n}</button>)}</div>
    <h3 style={{ margin: '20px 0 4px' }}>List</h3>
    <button className="opt" role="radio" aria-checked={!list} onClick={() => set({ list: null })}><Icon n="video_library" /><span className="grow">Everything</span><Radio on={!list} /></button>
    {lists.map(l => <div className="row" key={l.id} style={{ gap: 0 }}><button className="opt" role="radio" aria-checked={list === l.id} onClick={() => set({ list: l.id })}><Icon n={l.icon} /><span className="grow one">{l.name}</span><Radio on={list === l.id} /></button>
      <button className="ib" aria-label={`Edit ${l.name}`} onClick={() => close(() => onEdit(l.id))}><Icon n="edit" /></button></div>)}
    <button className="opt" onClick={() => close(() => onEdit(null))}><Icon n="add" />New list</button>
    <button className="btn primary wide" style={{ marginTop: 12 }} onClick={() => close()}>Show titles</button>
  </>}</Sheet>;
}

export function AddPage({ first, onText, onClose, onAdd, onOpen }: { first: string; onText(t: string): void; onClose(): void; onAdd(a: Anime): void; onOpen(a: Anime): void }) {
  const ref = useModal(onClose), [text, setText] = useState(first), [found, setFound] = useState<Anime[] | null>(null), [bad, setBad] = useState(''), [again, setAgain] = useState(0);
  const entries = useStore(s => s.lib.entries), q = text.trim(), latest = useRef(0);
  useEffect(() => onText(text), [text]);
  useEffect(() => {
    const me = ++latest.current, stop = new AbortController(); setBad(''); setFound(null);
    if (q.length === 1) return;
    const t = setTimeout(() => {
      (q ? search(q, stop.signal) : thisSeason(stop.signal)).then(r => { if (me === latest.current) setFound(r); }, e => { if (me === latest.current && e.name !== 'AbortError') setBad(e.message); });
    }, q ? 300 : 0);
    return () => { clearTimeout(t); stop.abort(); };
  }, [q, again]);
  const low = q.toLowerCase();
  const mine = q.length > 1 ? Object.values(entries).filter(e => Object.values(e.anime.title).some(t => t?.toLowerCase().includes(low))).slice(0, 8) : [];
  const rest = found?.filter(a => !mine.some(m => m.anime.id === a.id));
  const line = (a: Anime) => <Row key={a.id} a={a} onOpen={() => onOpen(a)} end={entries[a.id]
    ? <span className="ib fillbg" role="img" aria-label="In your library"><Icon n="check" /></span>
    : <button className="ib primary" aria-label="Save" title="Save to library" onClick={() => onAdd(a)}><Icon n="add" /></button>} />;
  return <><div className="scrim" style={{ zIndex: 14 }} onClick={onClose} /><div ref={ref} className="add" role="dialog" aria-modal aria-label="Add anime" data-modal="add">
    <div className="bar"><button className="ib" aria-label="Close" onClick={onClose}><Icon n="arrow_back" /></button>
      <label className="field"><Icon n="search" /><input data-first={first && matchMedia('(pointer: coarse)').matches ? undefined : true} type="search" enterKeyHint="search" value={text} placeholder="Search anime" aria-label="Search anime" onChange={e => setText(e.target.value)} />{text && <button aria-label="Clear" onClick={() => setText('')}><Icon n="close" /></button>}</label></div>
    <div className="results" aria-live="polite">
      {mine.length > 0 && <><h3>In your library</h3>{mine.map(e => line(e.anime))}</>}
      {q.length === 1 ? <p className="muted" style={{ padding: 16 }}>Type one more letter.</p> : bad ? <div className="note"><Icon n="cloud_off" /><div><p>{bad}</p><button className="btn text" onClick={() => setAgain(n => n + 1)}>Try again</button></div></div>
        : !rest ? <Bones rows /> : rest.length ? <><h3>{q ? 'From AniList' : 'Popular this season'}</h3>{rest.map(line)}</>
          : mine.length ? null : <div className="empty"><h2>No match for “{q}”</h2><p className="muted">Check the spelling or try the Japanese title.</p></div>}
    </div></div></>;
}
export { Pips, facts };
