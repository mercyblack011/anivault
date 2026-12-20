// The only file that knows whether we run on Windows (Electron), Android (Capacitor) or in a browser.
import { Capacitor, registerPlugin } from '@capacitor/core';

interface Desktop { load(): Promise<string | null>; save(text: string, aside?: boolean): Promise<void>; titleBar(dark: boolean): void; remote(action: string, body: string): Promise<{ status: number; text: string }> }
declare global { interface Window { anivault?: Desktop } }
export const desktop = window.anivault;
export const android = Capacitor.getPlatform() === 'android';
const KEY = 'anivault.library';

export async function loadRaw(): Promise<string | null> {
  if (desktop) return desktop.load();
  if (android) return (await (await import('@capacitor/preferences')).Preferences.get({ key: KEY })).value;
  return localStorage.getItem(KEY);
}
/** `aside` keeps a copy of a library that could not be read. */
export async function saveRaw(text: string, aside = false): Promise<void> {
  if (desktop) return desktop.save(text, aside);
  const key = aside ? KEY + '.unreadable' : KEY;
  if (android) return (await import('@capacitor/preferences')).Preferences.set({ key, value: text });
  localStorage.setItem(key, text);
}

export async function exportFile(name: string, text: string): Promise<void> {
  if (android) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const f = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, files: [f.uri] });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function tick(): Promise<void> {
  if (!android) return;
  const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
  await Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}
export async function paintSystemBars(dark: boolean): Promise<void> {
  desktop?.titleBar(dark);
  if (!android) return;
  const { StatusBar, Style } = await import('@capacitor/status-bar');
  await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {});
}
/** `handler` returns true when it closed something. Otherwise the app goes to the background. */
export async function onBack(handler: () => boolean): Promise<void> {
  if (!android) return;
  const { App } = await import('@capacitor/app');
  await App.addListener('backButton', () => { if (!handler()) void App.minimizeApp(); });
}

/** The website calls its own server. The apps go through a page of that site (electron/main.cjs, SitePlugin.java). */
const site = android ? registerPlugin<{ remote(o: { action: string; body: string }): Promise<{ status: number; text: string }> }>('Site') : null;
export async function remote(action: string, body: string): Promise<{ status: number; text: string }> {
  if (desktop) return desktop.remote(action, body);
  if (site) return site.remote({ action, body });
  const r = await fetch(`api/index.php?a=${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  return { status: r.status, text: await r.text() };
}
