import { useSyncExternalStore } from 'react';
import { DEFAULT_CONFIG, moneyScale, type GameConfig } from '../sim/config';
import type { NewsItem } from '../sim/world';
import type { Command, Result } from '../sim/sim';
import { Link } from '../worker/link';
import { View, type OverlayId, type VB } from '../render/view';
import { loadAtlas, Renderer, type Atlas } from '../render/renderer';
import * as db from '../save/db';
import { pack, unpack } from '../sim/save';
import { sound } from '../audio/audio';

export type Tool = { k: 'inspect' } | { k: 'road'; kind: 1 | 2 } | { k: 'line' } | { k: 'zone'; z: number } | { k: 'civic'; key: string; rot: number } | { k: 'bulldoze' };
export type Panel = 'economy' | 'population' | 'infrastructure' | 'statistics' | 'saves' | 'settings' | null;
export interface Settings { cycle: boolean; music: number; ambience: number; effects: number; quality: number; autosave: boolean; hints: boolean }
export interface State {
  screen: 'boot' | 'title' | 'new' | 'loading' | 'game'; error: string | null; load: { f: number; label: string }; cfg: GameConfig; scale: number; stats: any; price: number; news: NewsItem[]; month: number; speed: number; lastSpeed: number; tool: Tool; tray: string | null; overlay: OverlayId; panel: Panel; herald: number | null; inspect: any; sel: VB | null; toast: { text: string; bad: boolean; id: number } | null; tag: { x: number; y: number; text: string; bad: boolean } | null; pending: { ok: boolean; text: string } | null; slots: db.Slot[]; settings: Settings; menu: boolean; saving: string | null; touch: boolean; panelTab: string;
}
const DS: Settings = { cycle: true, music: 0.35, ambience: 0.5, effects: 0.6, quality: 1, autosave: true, hints: true };
const readSettings = (): Settings => { try { return { ...DS, ...JSON.parse(localStorage.getItem('island-state.settings') ?? '{}') }; } catch { return DS; } };
let S: State = { screen: 'boot', error: null, load: { f: 0, label: 'Loading' }, cfg: DEFAULT_CONFIG, scale: 1, stats: null, price: 1, news: [], month: 0, speed: 0, lastSpeed: 1, tool: { k: 'inspect' }, tray: null, overlay: 'none', panel: null, herald: null, inspect: null, sel: null, toast: null, tag: null, pending: null, slots: [], settings: readSettings(), menu: false, saving: null, touch: false, panelTab: '' };
const subs = new Set<() => void>();
export const get = (): State => S;
export const set = (p: Partial<State>): void => { S = { ...S, ...p }; for (const f of subs) f(); };
export function useG<T>(f: (s: State) => T): T { return useSyncExternalStore((c) => { subs.add(c); return () => subs.delete(c); }, () => f(S)); }

export const link = new Link();
export const G = { view: null as View | null, r: null as Renderer | null, atlas: null as Atlas | null, lastSave: 0, playing: false };
/** Artwork sits beside the built code, wherever the page that loaded it lives. */
const here = import.meta.env.DEV ? document.baseURI : import.meta.url;
export const assetBase = new URL('../', here).href;

let tid = 0;
export function toast(text: string, bad = false): void { const id = ++tid; set({ toast: { text, bad, id } }); if (bad) sound.play('deny'); setTimeout(() => { if (S.toast?.id === id) set({ toast: null }); }, 3600); }

link.on = (m) => {
  if (m.t === 'progress') set({ load: { f: m.f, label: m.label } });
  else if (m.t === 'ready') { const v = new View(m.N); v.apply(m); G.view = v; set({ cfg: m.cfg, scale: moneyScale(m.cfg.startYear), stats: m.stats, price: m.prices, news: m.news, screen: 'game', speed: 0, tool: { k: 'inspect' }, tray: null, overlay: 'none', panel: null, herald: null, inspect: null, sel: null, menu: false, error: null }); G.lastSave = performance.now(); if (G.r) startView(); }
  else if (m.t === 'delta') { if (!G.view) return; G.view.apply(m); const p: Partial<State> = {}; if (m.stats) { p.stats = m.stats; const mv = G.r?.movers; if (mv) { mv.employed = m.stats.employed; mv.trade = m.stats.trade.use; mv.tourists = m.stats.tourists; } if (m.stats.decision && S.speed) { p.lastSpeed = S.speed; } } if (m.prices) p.price = m.prices; if (m.news) { p.news = S.news.concat(m.news); const big = m.news.filter((n: NewsItem) => n.w >= 7).pop(); if (big) sound.play('news'); } if (m.month !== undefined) p.month = m.month; if (Object.keys(p).length) set(p); if (S.sel && m.buildings?.some((b: any) => b.id === S.sel!.id && b.gone)) closeInspect(); }
  else if (m.t === 'error') { if (S.screen === 'loading') set({ screen: 'title', error: m.message }); else toast(m.message, true); }
};
export function startView(): void { const v = G.view!, r = G.r!; r.setView(v); r.movers.employed = S.stats.employed; r.movers.trade = S.stats.trade.use; r.movers.tourists = S.stats.tourists; r.center(v.start.x + 2, v.start.y - 2); r.cam.z = window.innerWidth < 720 ? 0.55 : 0.8; r.clock = 0.4; applySettings(); }
export function applySettings(): void { const s = S.settings; if (G.r) { G.r.cycle = s.cycle; if (!s.cycle) G.r.clock = 0.46; G.r.quality = s.quality; G.r.speed = S.speed; } sound.levels(s.music, s.ambience, s.effects); try { localStorage.setItem('island-state.settings', JSON.stringify(s)); } catch { /* private browsing */ } }
export function setSettings(p: Partial<Settings>): void { set({ settings: { ...S.settings, ...p } }); applySettings(); }

export async function boot(): Promise<void> {
  try { G.atlas = await loadAtlas(assetBase + 'sprites/', (f) => set({ load: { f, label: 'Loading the islands' } })); await refreshSlots(); set({ screen: 'title' }); } catch (e: any) { set({ error: 'The game files could not be loaded. Check your connection and reload the page. (' + e.message + ')' }); }
}
export const setSpeed = (v: number): void => { if (v) set({ lastSpeed: v }); set({ speed: v }); if (G.r) G.r.speed = v; link.send({ t: 'speed', v }); };
export const togglePause = (): void => setSpeed(S.speed ? 0 : S.lastSpeed || 1);
export const setOverlay = (o: OverlayId): void => { set({ overlay: o }); G.r?.setOverlay(o); };
export function setTool(t: Tool, tray?: string | null): void { set({ tool: t, tag: null, pending: null, ...(tray !== undefined ? { tray } : {}) }); if (G.r) { G.r.ghost = null; G.r.marks = null; G.r.zoneAlpha = t.k === 'zone' ? 1 : 0; G.r.grid = t.k === 'inspect' ? 0 : 1; } if (t.k !== 'inspect') closeInspect(); if (t.k === 'line') setOverlay('power'); else if (S.overlay === 'power' && t.k !== 'civic') setOverlay('none'); }
export const newGame = (cfg: GameConfig): void => { set({ screen: 'loading', load: { f: 0, label: 'Charting the ocean' }, cfg, error: null }); link.send({ t: 'new', cfg }); };
export const command = async (c: Command, dry = false): Promise<Result> => { try { return await link.ask<Result>({ t: 'cmd', c, dry }); } catch (e: any) { return { ok: false, why: e.message }; } };
/** Run a command and tell the player plainly if it was refused. */
export async function act(c: Command, snd?: 'build' | 'zone' | 'clear' | 'click'): Promise<Result> { const r = await command(c); if (!r.ok) toast(r.why ?? 'That did not work', true); else if (snd) sound.play(snd); return r; }

export async function inspectAt(b: VB | null, x: number, y: number): Promise<void> { const r = await link.ask({ t: 'inspect', x, y }); set({ inspect: r, sel: b }); if (G.r) G.r.select = b; }
export function closeInspect(): void { set({ inspect: null, sel: null }); if (G.r) G.r.select = null; }
export function goTo(x: number, y: number): void { const r = G.r; if (!r) return; const from = { ...r.cam }; r.center(x, y); const to = { ...r.cam }; to.z = Math.max(0.7, from.z); Object.assign(r.cam, from); fly(to); }
let flight = 0; export function fly(to: { x: number; y: number; z: number }): void { const r = G.r!, id = ++flight, a = { ...r.cam }, t0 = performance.now(), D = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 650; const f = () => { if (id !== flight) return; const k = Math.min(1, (performance.now() - t0) / D), e = 1 - Math.pow(1 - k, 3); r.cam.x = a.x + (to.x - a.x) * e; r.cam.y = a.y + (to.y - a.y) * e; r.cam.z = a.z + (to.z - a.z) * e; if (k < 1) requestAnimationFrame(f); }; f(); }
export const cancelFlight = (): void => { flight++; };

// ------------------------------------------------------------------ saves
export async function refreshSlots(): Promise<void> { set({ slots: await db.list() }); }
export async function save(id: string, name: string, quiet = false): Promise<void> { set({ saving: name }); try { const r = await link.ask({ t: 'save' }); await db.put({ id, name, when: Date.now(), meta: r.meta, auto: id.startsWith('auto') }, r.data); await refreshSlots(); G.lastSave = performance.now(); if (!quiet) toast(`Saved ${name}`); } catch (e: any) { toast('The game could not be saved: ' + e.message, true); } finally { set({ saving: null }); } }
let autoN = 0; export const autosave = (): Promise<void> => save('auto' + (autoN = (autoN + 1) % 3), 'Autosave', true);
export async function load(id: string): Promise<void> { set({ screen: 'loading', load: { f: 0.5, label: 'Unrolling the charts' } }); try { const d = await db.read(id); if (!d) throw new Error('This save no longer exists'); link.send({ t: 'load', data: d }); } catch (e: any) { set({ screen: 'title', error: e.message }); } }
export async function removeSlot(id: string): Promise<void> { await db.del(id); await refreshSlots(); }
export async function exportSave(): Promise<void> { const r = await link.ask({ t: 'save' }); let b: Blob = new Blob([pack(r.data) as BlobPart]); if ('CompressionStream' in window) b = await new Response(b.stream().pipeThrough(new CompressionStream('gzip'))).blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${S.cfg.nation.replace(/[^\p{L}\d]+/gu, '-')}-${Math.floor(S.stats.day / 365)}.island`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
export async function importSave(f: File): Promise<void> { set({ screen: 'loading', load: { f: 0.4, label: 'Reading the save file' } }); try { let u = new Uint8Array(await f.arrayBuffer()); if (u[0] === 0x1f && u[1] === 0x8b) u = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); link.send({ t: 'load', data: unpack(u) }); } catch (e: any) { set({ screen: 'title', error: e.message }); } }
export function quit(): void { setSpeed(0); link.send({ t: 'stop' }); G.view = null; set({ screen: 'title', menu: false, panel: null, herald: null, inspect: null }); void refreshSlots(); sound.scene('title'); }
