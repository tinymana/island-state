import type { SaveData, SaveMeta } from '../sim/save';
/** Save slots in IndexedDB. Headers and bodies live apart so the list opens instantly. */
export interface Slot { id: string; name: string; when: number; meta: SaveMeta; auto: boolean }
let p: Promise<IDBDatabase> | null = null; const mem = { slots: new Map<string, Slot>(), data: new Map<string, SaveData>() }; let useMem = false;
const open = (): Promise<IDBDatabase> => (p ??= new Promise((ok, no) => { try { const r = indexedDB.open('island-state', 1); r.onupgradeneeded = () => { r.result.createObjectStore('slots', { keyPath: 'id' }); r.result.createObjectStore('data'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } }));
const run = async <T>(mode: IDBTransactionMode, f: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(['slots', 'data'], mode); const r = f(t); t.oncomplete = () => ok(r ? r.result : undefined); t.onerror = () => no(t.error); t.onabort = () => no(t.error ?? new Error('Storage is full')); }); };
export async function list(): Promise<Slot[]> { try { if (!useMem) return ((await run('readonly', (t) => t.objectStore('slots').getAll())) as Slot[]).sort((a, b) => b.when - a.when); } catch { useMem = true; } return [...mem.slots.values()].sort((a, b) => b.when - a.when); }
export async function put(s: Slot, d: SaveData): Promise<void> { if (useMem) { mem.slots.set(s.id, s); mem.data.set(s.id, d); return; } await run('readwrite', (t) => { t.objectStore('slots').put(s); t.objectStore('data').put(d, s.id); }); }
export async function read(id: string): Promise<SaveData | undefined> { return useMem ? mem.data.get(id) : ((await run('readonly', (t) => t.objectStore('data').get(id))) as SaveData | undefined); }
export async function del(id: string): Promise<void> { if (useMem) { mem.slots.delete(id); mem.data.delete(id); return; } await run('readwrite', (t) => { t.objectStore('slots').delete(id); t.objectStore('data').delete(id); }); }
/** True when the browser refuses storage and saves last only for this visit. */
export const isTemporary = (): boolean => useMem;
