// Shared pieces: icons, poster with its band, rows, sheets.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { facts, STATUS_NAME, titleOf, type Anime, type Entry, type Priority, type Status } from './model';
import { useStore } from './store';

const raw = import.meta.glob<string>('/node_modules/@material-symbols/svg-400/rounded/{bookmark,bookmark-fill,play_arrow,play_arrow-fill,download_done,download_done-fill,check,check-fill,video_library,video_library-fill,low_priority,low_priority-fill,trending_up,trending_up-fill,settings,settings-fill,add,search,tune,exposure_plus_1,exposure_neg_1,drag_indicator,fiber_new,workspace_premium,folder,playlist_add,checklist,delete,close,arrow_back,more_vert,keyboard_arrow_down,cloud_off,arrow_drop_up,arrow_drop_down,radio_button_checked,radio_button_unchecked,check_box,check_box_outline_blank,vertical_align_top,edit,lists,lists-fill}.svg', { query: '?raw', import: 'default', eager: true });
const svg: Record<string, string | undefined> = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.split('/').pop()!.slice(0, -4), v]));
const missing = (n: string) => { if (import.meta.env.DEV) console.error(`No icon called ${n}`); return ''; };
export const Icon = ({ n, fill }: { n: string; fill?: boolean }) =>
  <span className="icon" aria-hidden dangerouslySetInnerHTML={{ __html: svg[fill && svg[n + '-fill'] ? n + '-fill' : n] ?? missing(n) }} />;
export const STATUS_ICON: Record<Status, string> = { want: 'bookmark', watching: 'play_arrow', down: 'download_done', done: 'check' };

export const isFilm = (a: Anime) => a.format === 'MOVIE' && (a.episodes ?? 1) === 1;
export function countText(e: Entry): string {
  const n = e.anime.episodes;
  if (isFilm(e.anime)) return 'Film';
  if (e.status === 'watching') return `${e.watched}/${n ?? '?'}`;
  return n ? `${n} ep` : '';
}

/** The status band. It animates only when the status changes while it is on screen. */
function Band({ e }: { e: Entry }) {
  const prev = useRef(e.status);
  const [from, setFrom] = useState<Status | null>(null);
  useLayoutEffect(() => {
    if (prev.current === e.status) return;
    setFrom(prev.current); prev.current = e.status;
    const t = setTimeout(() => setFrom(null), 620);
    return () => clearTimeout(t);
  }, [e.status]);
  const n = e.anime.episodes, h = e.status !== 'watching' ? 1 : isFilm(e.anime) ? 0.5 : n ? e.watched / n : 0.5;
  return <>
    {from && <span className={`band ${from}`}><span className="fill" /></span>}
    <span key={e.status} className={`band ${e.status} ${from ? 'wipe' : ''} ${from && e.status === 'done' ? 'finish' : ''}`}>
      <span className="fill" style={{ transform: `scaleY(${h})` }} /><Icon n={STATUS_ICON[e.status]} fill /><b>{countText(e)}</b>
    </span></>;
}
function FirstBand({ e, fresh }: { e: Entry; fresh: boolean }) {
  return fresh ? <span className={`band wrap-on ${e.status}`}><span className="fill" style={{ transform: `scaleY(${e.status !== 'watching' ? 1 : e.anime.episodes && !isFilm(e.anime) ? e.watched / e.anime.episodes : 0.5})` }} /><Icon n={STATUS_ICON[e.status]} fill /><b>{countText(e)}</b></span> : <Band e={e} />;
}

export function Poster({ a, strip, shared }: { a: Anime; strip?: boolean; shared?: boolean }) {
  const e = useStore(s => s.lib.entries[a.id]);
  const had = useRef(!!e), [fresh, setFresh] = useState(false), img = useRef<HTMLImageElement>(null), [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    if (!!e === had.current) return;
    had.current = !!e;
    if (!e) { setFresh(false); return; }
    setFresh(true); const t = setTimeout(() => setFresh(false), 420); return () => clearTimeout(t);
  }, [e]);
  useLayoutEffect(() => { if (img.current?.complete && img.current.naturalWidth) setReady(true); }, []);
  return <span className={`poster ${strip ? 'strip' : ''}`} data-poster={shared ? undefined : a.id} style={{ background: a.color ?? undefined, viewTransitionName: shared ? 'poster' : undefined } as CSSProperties}>
    {a.cover && <img ref={img} src={a.cover} alt="" loading="lazy" className={ready ? 'ready' : ''} onLoad={() => setReady(true)} draggable={false} />}
    {e && <FirstBand e={e} fresh={fresh} />}
  </span>;
}

export const useTitle = (a: Anime) => titleOf(a, useStore(s => s.lib.settings.lang));
export function spoken(a: Anime, title: string, e?: Entry): string {
  const s = e ? `, ${STATUS_NAME[e.status]}${e.status === 'watching' && !isFilm(a) ? `, ${e.watched} of ${a.episodes ?? 'unknown'} episodes` : ''}` : '';
  return `${title}${s}, ${facts(a).replaceAll(' · ', ', ')}`;
}
export function Row({ a, onOpen, end, lines = 2 }: { a: Anime; onOpen(el: HTMLElement): void; end?: ReactNode; lines?: number }) {
  const t = useTitle(a), e = useStore(s => s.lib.entries[a.id]);
  return <div className="item" data-id={a.id}>
    <button className="rowhit" style={{ gridColumn: '1 / 3', display: 'grid', gridTemplateColumns: '54px minmax(0,1fr)', gap: 12, alignItems: 'center' }} aria-label={spoken(a, t, e)} title={t} onClick={ev => onOpen(ev.currentTarget)}>
      <Poster a={a} strip /><span><h3 className={lines === 2 ? 'lines2' : 'one'}>{t}</h3><span className="meta one">{facts(a)}</span></span>
    </button>{end ?? <span />}</div>;
}
export const Pips = ({ p }: { p: Priority }) => <span className="pips" aria-hidden>{[1, 2, 3].map(i => <i key={i} className={i <= p ? 'on' : ''} />)}</span>;

/** Focus stays inside, Escape closes, focus returns to where it was. */
export function useModal(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, el = ref.current!;
    if (!el.contains(document.activeElement)) (el.querySelector<HTMLElement>('[data-first]') ?? el.querySelector<HTMLElement>('button,input,select,a'))?.focus({ preventScroll: true });
    const key = (ev: KeyboardEvent) => {
      const all = document.querySelectorAll('[data-modal]'); if (all[all.length - 1] !== el) return;
      if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); close.current(); }
      const list = [...el.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,a[href]')];
      if (ev.key === 'Tab' && list.length) {
        const first = list[0], last = list[list.length - 1];
        if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
      if (el.dataset.modal === 'menu' && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) {
        ev.preventDefault(); const i = list.indexOf(document.activeElement as HTMLElement);
        list[(i + (ev.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
      }
    };
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('keydown', key, true); if (before?.isConnected) before.focus({ preventScroll: true }); };
  }, []);
  return ref;
}

/** Bottom sheet on narrow screens. On wide screens a menu at `at`, or a centred box without it. */
export function Sheet({ label, at, onClose, children }: { label: string; at?: { x: number; y: number }; onClose(): void; children(close: (then?: () => void) => void): ReactNode }) {
  const [out, setOut] = useState(false), gone = useRef(false), [pos, setPos] = useState<CSSProperties>();
  const close = (then?: () => void) => {
    if (gone.current) return; gone.current = true; then?.(); setOut(true);
    setTimeout(onClose, matchMedia('(min-width: 840px)').matches || document.documentElement.dataset.reduce !== undefined ? 80 : 240);
  };
  const ref = useModal(() => close()), since = useRef(Date.now());
  useLayoutEffect(() => {
    if (!at || !matchMedia('(min-width: 840px)').matches) return;
    const place = () => { const b = ref.current!; setPos({ left: Math.max(12, Math.min(at.x, innerWidth - b.offsetWidth - 12)), top: Math.max(12, Math.min(at.y, innerHeight - b.offsetHeight - 12)) }); };
    place(); const o = new ResizeObserver(place); o.observe(ref.current!); return () => o.disconnect();
  }, []);
  return <><div className={`scrim ${at ? 'at' : ''} ${out ? 'out' : ''}`} onClick={() => close()} onContextMenu={e => { e.preventDefault(); if (Date.now() - since.current > 700) close(); /* the press that opened it may still be going */ }} />
    <div ref={ref} className={`sheet ${at ? '' : 'center'} ${out ? 'out' : ''}`} role="dialog" aria-modal aria-label={label} data-modal={at ? 'menu' : 'sheet'} style={pos}>{children(close)}</div></>;
}

export function Bones({ rows }: { rows?: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShow(true), 200); return () => clearTimeout(t); }, []);
  if (!show) return <p className="sr" role="status">Loading</p>;
  return <div className={`bones ${rows ? '' : 'grid'}`} role="status" aria-label="Loading">{Array.from({ length: 8 }, (_, i) => rows
    ? <div className="item" key={i}><span className="poster strip" /><span><span className="bone" style={{ display: 'block', width: `${70 - i * 4}%` }} /><span className="bone" style={{ display: 'block', width: '30%', marginTop: 8 }} /></span></div>
    : <span className="poster" key={i} />)}</div>;
}
