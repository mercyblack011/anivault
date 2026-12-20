import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { arrayMove } from '@dnd-kit/sortable';
import { STATUS_NAME, STATUSES, type Anime } from './model';
import { closeToast, episode, getLib, mark, remove, reorder, undo, useStore } from './store';
import { desktop, onBack, paintSystemBars } from './platform';
import { Icon, STATUS_ICON } from './ui';
import { Details, Library, Lists, Logo, Settings, Trending, UpNext, upIds, type View } from './pages';
import { AddPage, AddSheet, FilterSheet, ListSheet, TitleMenu, type At } from './sheets';
import tile from './assets/logo/tile.png';

const TABS = [['library', 'Library', 'video_library'], ['lists', 'My lists', 'lists'], ['next', 'Up next', 'low_priority'], ['trending', 'Trending', 'trending_up'], ['settings', 'Settings', 'settings']] as const;
type Tab = (typeof TABS)[number][0];
const wide = () => matchMedia('(min-width: 840px)').matches;
const still = () => document.documentElement.dataset.reduce !== undefined;

function useTheme() {
  const { theme, reduceMotion } = useStore(s => s.lib.settings), [, redraw] = useState(0);
  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
    const set = () => {
      const d = theme === 'dark' || (theme === 'system' && dark.matches), r = document.documentElement;
      r.dataset.theme = d ? 'dark' : 'light'; r.toggleAttribute('data-reduce', reduceMotion || calm.matches); void paintSystemBars(d); redraw(n => n + 1);
    };
    set(); dark.addEventListener('change', set); calm.addEventListener('change', set);
    return () => { dark.removeEventListener('change', set); calm.removeEventListener('change', set); };
  }, [theme, reduceMotion]);
}

function Toast() {
  const t = useStore(s => s.toast);
  useEffect(() => { if (!t) return; const h = setTimeout(() => closeToast(t.id), t.bad ? 10000 : 6000); return () => clearTimeout(h); }, [t]);
  if (!t) return <div role="status" className="sr" />;
  return <div className="toast" role="status" key={t.id}>{!t.bad && <Icon n="check" />}<span className="grow lines2">{t.text}</span>{t.undo ? <button onClick={undo}>Undo</button> : <button onClick={() => closeToast()}>Close</button>}</div>;
}

export default function App() {
  useTheme();
  const [tab, setTab] = useState<Tab>('library'), [view, setView] = useState<View>({ status: 'all', list: null, sort: 'updated', kind: 'all' });
  const [detail, setDetail] = useState<Anime | null>(null), [menu, setMenu] = useState<{ ids: number[]; at: At } | null>(null), [adding, setAdding] = useState(false), [pick, setPick] = useState<Anime | null>(null);
  // Going back from a title opened in the search returns to the same results
  const searched = useRef(''), fromSearch = useRef(false);
  const openSearch = (text = '') => { searched.current = text; setAdding(true); };
  const [filter, setFilter] = useState(false), [listEdit, setListEdit] = useState<{ id: string | null } | null>(null), [sel, setSel] = useState<Set<number> | null>(null);
  const lists = useStore(s => s.lib.lists), entries = useStore(s => s.lib.entries), from = useRef<HTMLElement | null>(null);

  const open = (a: Anime, el?: HTMLElement) => {
    fromSearch.current = false; from.current = el ?? (document.activeElement as HTMLElement);
    const p = el?.querySelector<HTMLElement>('[data-poster]') ?? null;
    if (wide() || still() || !p || !document.startViewTransition) { setDetail(a); return; }
    p.style.viewTransitionName = 'poster'; document.documentElement.classList.remove('back');
    document.startViewTransition(() => { p.style.viewTransitionName = ''; flushSync(() => setDetail(a)); });
  };
  const closeDetail = () => {
    if (!detail) return;
    if (fromSearch.current) { fromSearch.current = false; setDetail(null); setAdding(true); return; }
    const p = document.querySelector<HTMLElement>(`.page [data-poster="${detail.id}"]`), r = p?.getBoundingClientRect();
    const focus = () => from.current?.isConnected && from.current.focus({ preventScroll: true });
    if (wide() || still() || !p || !r || r.bottom < 0 || r.top > innerHeight || !document.startViewTransition) { setDetail(null); setTimeout(focus); return; }
    document.documentElement.classList.add('back');
    const v = document.startViewTransition(() => { flushSync(() => setDetail(null)); p.style.viewTransitionName = 'poster'; });
    void v.finished.finally(() => { p.style.viewTransitionName = ''; document.documentElement.classList.remove('back'); focus(); });
  };
  const go = (t: Tab, list: string | null = null) => { fromSearch.current = false; setTab(t); if (t === 'library') setView(v => ({ ...v, list })); if (!wide() || t === 'settings') setDetail(null); setSel(null); };
  const toggle = (ids: number[]) => setSel(s => { const n = new Set(s), on = ids.every(i => n.has(i)); ids.forEach(i => (on ? n.delete(i) : n.add(i))); return n.size ? n : null; });
  const openMenu = (id: number, at: At) => setMenu({ ids: sel?.has(id) ? [...sel] : [id], at });

  /* Android back button: close the top layer first */
  const back = useRef<() => boolean>(() => false);
  back.current = () => {
    if (document.querySelector('.sheet, .pick-menu')) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; }
    if (adding) { setAdding(false); return true; }
    if (detail) { closeDetail(); return true; }
    if (sel) { setSel(null); return true; }
    if (tab === 'library' && view.list && !wide()) { go('lists'); return true; }
    if (tab !== 'library' || view.list) { go('library'); return true; }
    return false;
  };
  useEffect(() => { void onBack(() => back.current()); }, []);

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('.sheet, .pick-menu') && !adding) openSearch(); return; }
    const el = document.activeElement as HTMLElement | null;
    if (el?.matches('input, select') || document.querySelector('[data-modal]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (e.key === 'Escape') { if (detail) closeDetail(); else setSel(null); return; }
    if (e.ctrlKey || e.metaKey) return;
    const host = el?.closest<HTMLElement>('[data-id]'), id = host ? Number(host.dataset.id) : detail?.id;
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && tab === 'next' && host) {
      const ids = upIds(getLib()), i = ids.indexOf(String(id)), to = i + (e.key === 'ArrowUp' ? -1 : 1); e.preventDefault();
      if (i > 0 && to > 0 && to < ids.length) { flushSync(() => reorder(arrayMove(ids, i, to))); document.querySelector<HTMLElement>(`.page [data-id="${id}"] .rowhit`)?.focus(); } return;
    }
    if (e.altKey) return;
    if (el?.matches('[data-card]') && e.key.startsWith('Arrow')) {
      const all = [...document.querySelectorAll<HTMLElement>('[data-card]')], i = all.indexOf(el), cols = all.filter(c => c.offsetTop === all[0].offsetTop).length;
      all[i + ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key] ?? 0)]?.focus(); e.preventDefault(); return;
    }
    const entry = id ? getLib().entries[id] : undefined, ids = sel ? [...sel] : id ? [id] : [];
    if (!entry && !sel) return;
    if (/^[1-4]$/.test(e.key)) mark(ids, STATUSES[Number(e.key) - 1]);
    else if (e.key === 'Delete') { remove(ids); setSel(null); }
    else if (entry && !sel && (e.key === '+' || e.key === '=')) episode(entry.anime.id, entry.watched + 1);
    else if (entry && !sel && e.key === '-') episode(entry.anime.id, entry.watched - 1);
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);

  const navButton = ([t, n, i]: (typeof TABS)[number], side: boolean) => { const inList = tab === 'library' && !!view.list, on = t === 'lists' ? tab === t || inList : tab === t && !inList;
    return <button key={t} aria-current={on ? 'page' : undefined} title={side ? n : undefined} aria-label={n} onClick={() => go(t)}>{side ? <Icon n={i} fill={on} /> : <span className="pill"><Icon n={i} fill={on} /></span>}<span className="lbl">{n}</span></button>; };
  const choose = [...(sel ?? [])];
  return <div className="app">
    {desktop && <div className="titlebar">AniVault</div>}
    <div className="body">
      <nav className="side" aria-label="Main"><Logo className="logo-row" /><img className="logo-mark" src={tile} alt="AniVault" />{TABS.filter(t => t[0] !== 'lists').map(t => navButton(t, true))}
        <p className="cap">My lists</p>{lists.map(l => <button key={l.id} title={l.name} aria-label={l.name} aria-current={tab === 'library' && view.list === l.id ? 'page' : undefined} onClick={() => go('library', l.id)} onContextMenu={e => { e.preventDefault(); setListEdit({ id: l.id }); }} onDoubleClick={() => setListEdit({ id: l.id })}><Icon n={l.icon} /><span className="lbl one">{l.name}</span></button>)}
        <button title="New list" aria-label="New list" onClick={() => setListEdit({ id: null })}><Icon n="add" /><span className="lbl">New list</span></button></nav>
      {tab === 'library' ? <Library view={view} set={p => setView(v => ({ ...v, ...p }))} open={open} menu={openMenu} sel={sel} toggle={toggle} onAdd={() => openSearch()} onFilter={() => setFilter(true)} onLists={() => go('lists')} />
        : tab === 'lists' ? <Lists onPick={id => { setView(v => ({ ...v, status: 'all', kind: 'all' })); go('library', id); }} onEdit={id => setListEdit({ id })} />
        : tab === 'next' ? <UpNext open={open} menu={(id, at) => setMenu({ ids: [id], at })} onAdd={() => openSearch()} /> : tab === 'trending' ? <Trending open={open} onAdd={setPick} menu={(id, at) => setMenu({ ids: [id], at })} /> : <Settings />}
      {detail && <Details key={detail.id} a={detail} onClose={closeDetail} onAdd={setPick} onOther={setDetail} menu={(id, at) => setMenu({ ids: [id], at })} />}
    </div>
    <nav className="tabs" aria-label="Main">{TABS.map(t => navButton(t, false))}</nav>
    {tab === 'library' && !sel && !detail && <button className="fab" aria-label="Add anime" onClick={() => openSearch()}><Icon n="add" /></button>}
    {sel && <div className="selbar" role="toolbar" aria-label="Selected titles"><button className="ib" aria-label="Stop selecting" onClick={() => setSel(null)}><Icon n="close" /></button><b className="small">{sel.size} selected</b>
      {STATUSES.map(s => <button key={s} className={`dot ${s}`} aria-label={STATUS_NAME[s]} title={STATUS_NAME[s]} onClick={() => { mark(choose, s); setSel(null); }}><Icon n={STATUS_ICON[s]} fill /></button>)}
      <button className="ib" aria-label="More" onClick={e => { const b = e.currentTarget.getBoundingClientRect(); setMenu({ ids: choose, at: { x: b.left, y: b.top - 340 } }); }}><Icon n="more_vert" /></button></div>}
    {adding && <AddPage first={searched.current} onText={t => { searched.current = t; }} onClose={() => setAdding(false)} onAdd={setPick} onOpen={a => { fromSearch.current = true; setAdding(false); setDetail(a); }} />}
    {pick && <AddSheet key={pick.id} a={pick} onClose={() => setPick(null)} />}
    {menu && <TitleMenu onSeasons={setPick} ids={menu.ids} at={menu.at} movable={tab === 'next' && !!entries[menu.ids[0]]} onSelect={tab === 'library' && !detail && !sel ? () => setSel(new Set(menu.ids)) : undefined} onClose={() => setMenu(null)} />}
    {filter && <FilterSheet {...view} set={p => setView(v => ({ ...v, ...p }))} onClose={() => setFilter(false)} onEdit={id => setListEdit({ id })} />}
    {listEdit && <ListSheet id={listEdit.id} onClose={() => setListEdit(null)} onGone={() => setView(v => ({ ...v, list: null }))} />}
    <Toast />
  </div>;
}
