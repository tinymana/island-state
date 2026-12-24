/** Versioned save format: a JSON header plus raw typed arrays. */
import { SERIES, World, Households } from './world';
import { Sim } from './sim';
export const SAVE_VERSION = 1;
const LAYERS = ['h', 'water', 'terrain', 'tree', 'fert', 'ore', 'zone', 'road', 'line', 'bld', 'lv', 'pol', 'crime', 'traf', 'edu', 'health', 'police', 'fire', 'park', 'cult', 'net', 'pw', 'wt'] as const;
export interface SaveData { v: number; head: string; arr: Record<string, ArrayBufferView> }
export interface SaveMeta { nation: string; capital: string; day: number; pop: number; treasury: number; startYear: number; flag: any; symbol: string }

export function serialize(s: Sim): SaveData {
  const w = s.w, arr: Record<string, ArrayBufferView> = {}; for (const k of LAYERS) arr['l_' + k] = (w as any)[k].slice(); for (const [k] of Households.F) arr['h_' + k] = (w.hh as any)[k].slice(0, w.hh.n); for (const k of SERIES) arr['s_' + k] = Float32Array.from(w.hist[k]); arr.rng = w.rng.s.slice();
  const head = JSON.stringify({ cfg: w.cfg, N: w.N, day: w.day, b: w.b, free: w.free, hn: w.hh.n, uid: w.nextUid, nat: w.nat, histFrom: w.histFrom, news: w.news, nextNews: w.nextNews, flags: w.flags, weather: w.weather, volcano: w.volcano, start: w.start, routes: w.routes, decision: w.decision, netDirty: w.netDirty, port: w.portNet ? Array.from(w.portNet) : null }); return { v: SAVE_VERSION, head, arr };
}
export function deserialize(d: SaveData): Sim {
  if (!d || typeof d.v !== 'number') throw new Error('This file is not an Island State save'); if (d.v > SAVE_VERSION) throw new Error('This save comes from a newer version of the game');
  const j = JSON.parse(d.head), w = new World(j.cfg, j.N); for (const k of LAYERS) if (d.arr['l_' + k]) (w as any)[k].set(d.arr['l_' + k] as any); w.day = j.day; w.b = j.b; w.free = j.free; w.nextUid = j.uid; w.nat = j.nat; w.histFrom = j.histFrom; w.news = j.news; w.nextNews = j.nextNews; w.flags = j.flags; w.weather = j.weather; w.volcano = j.volcano; w.start = j.start; w.routes = j.routes; w.decision = j.decision; w.rng.s.set(d.arr.rng as Uint32Array);
  w.hh = new Households(Math.max(1024, j.hn * 2)); w.hh.n = j.hn; for (const [k] of Households.F) (w.hh as any)[k].set(d.arr['h_' + k] as any); for (const k of SERIES) w.hist[k] = Array.from((d.arr['s_' + k] as Float32Array) ?? []); w.netDirty = j.netDirty ?? true; w.portNet = j.port ? Uint8Array.from(j.port) : null; w.touch('all');
  return new Sim(w);
}
export const metaOf = (s: Sim): SaveMeta => ({ nation: s.w.cfg.nation, capital: s.w.cfg.capital, day: s.w.day, pop: s.w.nat.pop, treasury: s.w.nat.treasury, startYear: s.w.cfg.startYear, flag: s.w.cfg.flag, symbol: s.w.cfg.symbol });

/** Binary container for export: magic, JSON index, then the arrays back to back. */
export function pack(d: SaveData): Uint8Array {
  const enc = new TextEncoder(), idx: any = { v: d.v, a: {} }, parts: Uint8Array[] = [], put = (u: Uint8Array) => { const o = off; parts.push(u); off += u.length; return [o, u.length]; }; let off = 0; idx.head = put(enc.encode(d.head)); for (const k in d.arr) { const a = d.arr[k]; idx.a[k] = [a.constructor.name, ...put(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))]; }
  const ih = enc.encode(JSON.stringify(idx)), out = new Uint8Array(8 + ih.length + off); out.set([73, 83, 76, 49]); new DataView(out.buffer).setUint32(4, ih.length, true); out.set(ih, 8); let p = 8 + ih.length; for (const u of parts) { out.set(u, p); p += u.length; } return out;
}
export function unpack(u: Uint8Array): SaveData {
  if (u.length < 8 || u[0] !== 73 || u[1] !== 83 || u[2] !== 76) throw new Error('This file is not an Island State save'); const dec = new TextDecoder(), n = new DataView(u.buffer, u.byteOffset).getUint32(4, true), idx = JSON.parse(dec.decode(u.subarray(8, 8 + n))), b = 8 + n, C: any = { Uint8Array, Int32Array, Float32Array, Float64Array, Uint32Array }, arr: any = {};
  for (const k in idx.a) { const [t, o, l] = idx.a[k]; arr[k] = new C[t](u.slice(b + o, b + o + l).buffer); } return { v: idx.v, head: dec.decode(u.subarray(b + idx.head[0], b + idx.head[0] + idx.head[1])), arr };
}
/** A fingerprint of the whole nation, for determinism and save tests. */
export function fingerprint(s: Sim): string { const d = pack(serialize(s)); let a = 2166136261, b = 5381; for (let i = 0; i < d.length; i++) { a = Math.imul(a ^ d[i], 16777619); b = (Math.imul(b, 33) + d[i]) | 0; } return (a >>> 0).toString(16) + (b >>> 0).toString(16); }
