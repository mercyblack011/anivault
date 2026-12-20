// Account and syncing. The library always works without it: this only copies changes between devices.
import { useSyncExternalStore } from 'react';
import { emptyLibrary, readLibrary, signature, toWire, type Account } from './model';
import { clearDevice, getLib, mergeRemote, onUserChange, refresh, say, setAccount } from './store';
import { remote } from './platform';

export class SyncError extends Error { constructor(m: string, public status = 0) { super(m); } }
async function call(action: string, body: object): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  let r: { status: number; text: string };
  try { r = await remote(action, JSON.stringify(body)); }
  catch { throw new SyncError(navigator.onLine ? 'Could not reach the AniVault server. Try again in a minute.' : 'You are offline. Connect and try again.'); }
  let j; try { j = JSON.parse(r.text); } catch { throw new SyncError('The AniVault server is not set up yet, or is having a problem.'); }
  if (r.status !== 200) throw new SyncError(j?.error ?? 'The AniVault server had a problem. Try again later.', r.status);
  return j;
}

interface State { busy: boolean; error: string }
let state: State = { busy: false, error: '' };
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach(f => f()); };
export const useSync = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => state);

let again = false, timer = 0, lastRun = 0;
export async function sync(): Promise<void> {
  if (!getLib().account) return;
  if (state.busy) { again = true; return; }
  clearTimeout(timer); lastRun = Date.now(); set({ busy: true, error: '' });
  const token = getLib().account!.token, mine = () => getLib().account?.token === token;
  try {
    for (let i = 0; i < 4; i++) {
      const got = await call('pull', { token });
      if (!mine()) return;
      const theirs = got.data ? readLibrary(JSON.parse(got.data)) : { ...emptyLibrary(), lists: [] };
      if (!theirs) throw new SyncError('The copy on the server could not be read. Your library here is safe.');
      if (mergeRemote(theirs)) void refresh();
      let rev = got.rev as number;
      if (signature(getLib()) !== signature(theirs)) {
        try { rev = (await call('push', { token, rev, data: JSON.stringify(toWire(getLib())) })).rev; }
        catch (e) { if ((e as SyncError).status === 409) continue; throw e; } // another device was faster: join again
      }
      if (mine()) setAccount({ ...getLib().account!, rev, syncedAt: Date.now() });
      return;
    }
    throw new SyncError('Your other device is saving too. Trying again soon.');
  } catch (e) {
    if (!mine()) return;
    if ((e as SyncError).status === 401) { setAccount(null); say('You were signed out. Sign in again to keep syncing.', { bad: true }); return; }
    set({ error: (e as Error).message });
  } finally {
    set({ busy: false });
    if (again) { again = false; later(1000); }
  }
}
function later(ms: number) { clearTimeout(timer); timer = window.setTimeout(() => void sync(), ms); }

export function startSync() {
  onUserChange(() => { if (getLib().account) later(3000); });
  const look = () => { if (document.visibilityState === 'visible' && Date.now() - lastRun > 30000) void sync(); };
  document.addEventListener('visibilitychange', look); addEventListener('focus', look); addEventListener('online', () => void sync());
  setInterval(look, 120000);
  void sync();
}

const enter = async (action: string, body: object) => {
  const r = await call(action, body);
  setAccount({ token: r.token, name: r.name, email: r.email, rev: 0, syncedAt: 0 } satisfies Account);
  await sync();
};
export const signUp = (name: string, email: string, password: string) => enter('signup', { name, email, password });
export const signIn = (email: string, password: string) => enter('login', { email, password });
export async function signOut(clear: boolean) {
  await sync();
  if (clear && state.error) throw new SyncError('Your last changes are not saved online yet. Connect first, or keep the library here.');
  const token = getLib().account?.token; setAccount(null); set({ error: '' });
  if (clear) clearDevice();
  if (token) await call('logout', { token }).catch(() => {});
}
export async function deleteAccount(password: string) {
  await call('delete', { token: getLib().account!.token, password }); setAccount(null); set({ error: '' });
}
