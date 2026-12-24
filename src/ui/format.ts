import { get } from './store';
const short = (v: number): string => { const a = Math.abs(v); return a >= 1e12 ? (v / 1e12).toFixed(2) + 'T' : a >= 1e9 ? (v / 1e9).toFixed(a >= 1e10 ? 1 : 2) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2) + 'M' : a >= 1e5 ? (v / 1e3).toFixed(0) + 'K' : Math.round(v).toLocaleString('en-US'); };
/** Internal money to the nation's currency. */
export const money = (v: number): string => { const x = v * get().scale; return (x < -0.5 ? '−' : '') + get().cfg.symbol + short(Math.abs(x)); };
export const price = (v: number): string => { const x = v * get().scale; return get().cfg.symbol + (x < 100 ? x.toFixed(2) : short(x)); };
export const signed = (v: number): string => (v >= 0 ? '+' : '') + money(v);
export const num = (v: number): string => short(v);
export const int = (v: number): string => Math.round(v).toLocaleString('en-US');
export const pct = (v: number, d = 1): string => (v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + '%';
