import { CIVIC_BY_KEY, type Sector } from './catalog';
import { CLIMATES, costIndex, frontier, GOVERNMENTS, powerNeed } from './config';
import { clamp, curve, dpow, dsin, hashString, lerp } from './rng';
import { yearF } from './calendar';
import { BState, midH, T, type Building, type Market, type World } from './world';
import { closeFirm, farmSoil } from './growth';
import { within } from './placement';

/** World prices in 1800 money. Food, materials and goods trade by sea; services sell at home. */
const WP = { food: 4, mat: 4.4, goods: 10, svc: 5 };
export type Com = 'food' | 'mat' | 'goods';
const COMS: Com[] = ['food', 'mat', 'goods'];
/** Units one worker makes per month in 1800. */
const YIELD: Record<Sector, number> = { none: 0, gov: 0, farm: 4.2, fish: 4.3, raw: 3.3, factory: 3.1, shop: 3.1, office: 3.2, resort: 3.4 };
const PAY: Record<Sector, number> = { none: 1, gov: 1.05, farm: 0.9, fish: 0.95, raw: 1.12, factory: 1.04, shop: 0.95, office: 1.35, resort: 0.95 };
const SVC_SHARE = [[1800, 0.5], [1900, 0.54], [1950, 0.58], [2000, 0.66], [2050, 0.7]] as const;
export const PORT_DUE = 0.12;
export const market = (price: number): Market => ({ stock: 0, price, prod: 0, dom: 0, imp: 0, exp: 0, spoil: 0, short: 0 });

/** Seeded global business cycle plus a slow one per commodity. */
export function worldPrice(w: World, c: Com | 'svc'): number {
  const s = hashString(w.cfg.seed + c) % 1000, y = yearF(w.day), cyc = dsin((y + s) * 0.74) * 0.045 + dsin((y + s * 1.7) * 0.31) * 0.05 + dsin((y + s * 0.3) * 1.9) * 0.02;
  return WP[c] * (1 + cyc) * (1 - (w.flags.recession > w.day ? 0.11 : 0));
}
export const skill = (edu: number): number => 0.82 + edu / 250 * 0.62;
export function tradeCapacity(w: World): number {
  let cap = 0, lh = 0; const P = dpow(frontier(yearF(w.day)), 0.8);
  for (const b of w.b) if (b && b.kind === 'civic' && b.state === BState.ACTIVE) { const c = CIVIC_BY_KEY[b.key]; if (c.trade) cap += c.trade * P * clamp(b.workers / c.staff, 0.3, 1); if (b.key === 'lighthouse') lh++; }
  return cap * (1 + Math.min(2, lh) * 0.1);
}
const led = (o: Record<string, number>, k: string, v: number) => { o[k] = (o[k] ?? 0) + v; };

/**
 * One month of the national economy.
 *
 * Money is never created or destroyed: household savings, business cash, the
 * treasury, the construction pool and the clearing accounts always sum to minus
 * the foreign balance. Tests check this to the cent over a century.
 */
export function economyMonth(w: World): void {
  const n = w.nat, H = w.hh, N = w.N, y = yearF(w.day), P = frontier(y), CI = costIndex(y), cl = CLIMATES[w.cfg.climate], gm = GOVERNMENTS[w.cfg.government].mods, M = n.market, rev: Record<string, number> = {}, exp: Record<string, number> = {}, t = n.tax, pn = powerNeed(y);
  const B = w.b.filter((b): b is Building => !!b); n.gdpParts = {}; const gdp = (k: string, v: number) => led(n.gdpParts, k, v);
  for (const b of B) { b.rev = 0; b.costs = 0; b.out = 0; }

  // construction pool pays builders at home and suppliers abroad
  { const p = n.constr * 0.33; n.constr -= p; const home = p * 0.55; n.dividend += home; n.foreign += p - home; gdp('Construction', home); }

  // 1. wages, dividends, income and property tax
  const edu = n.eduIndex * 250, es = new Map<number, number>(); let wt = 0; for (let i = 0; i < H.n; i++) wt += 0.4 + H.edu[i] / 125; const div = wt ? n.dividend / wt : 0; if (wt) n.dividend = 0;
  const pf = M.food.price, pg = M.goods.price, ps = n.svc.price, ss = curve(SVC_SHARE, y), st = 1 + t.sales / 100, era = curve([[1800, 1], [1950, 1.12], [2000, 1.25]], y), R = Math.ceil(N / 8), dS = new Float64Array(R * R), reg = (b: Building) => ((b.y + (b.d >> 1)) >> 3) * R + ((b.x + (b.w >> 1)) >> 3);
  let Df = 0, Dg = 0; const F = new Float64Array(H.n);
  for (let i = 0; i < H.n; i++) {
    let inc = 0, tx = 0; const sk = skill(H.edu[i]);
    for (const j of [H.w1[i], H.w2[i]]) if (j >= 0) { const b = w.b[j]!, pay = n.wage * PAY[b.sector] * (0.72 + 0.28 * sk / 1.05), k = pay * t.income / 100; if (b.sector === 'gov') { n.treasury -= pay * gm.upkeep; if (gm.upkeep !== 1) n.foreign += pay * (gm.upkeep - 1); const c = CIVIC_BY_KEY[b.key]; led(exp, c.key.startsWith('school') ? 'Education' : c.health ? 'Health' : c.police || c.fire ? 'Safety' : c.cat === 'utilities' ? 'Utilities' : c.cat === 'transport' ? 'Harbors and air' : 'Parks and landmarks', pay * gm.upkeep); gdp('Public service', pay); } else { b.cash -= pay; b.costs += pay; } es.set(j, (es.get(j) ?? 0) + sk); inc += pay - k; tx += k; }
    n.treasury += tx; led(rev, 'Income tax', tx); const dv = div * (0.4 + H.edu[i] / 125); inc += dv;
    const hb = w.b[H.home[i]]!, li = w.i(hb.x, hb.y), pt = Math.min(Math.max(0, H.sav[i] + inc) * 0.25, t.property / 1200 * n.wage * (9 + w.lv[li] * 0.16)); n.treasury += pt; led(rev, 'Property tax', pt); inc -= pt; H.sav[i] += inc; H.inc[i] = inc;
    const need = (H.adults[i] * 0.42 + H.kids[i] * 0.27 + H.elders[i] * 0.34) * era, bud = clamp(Math.max(inc * 0.93 + H.sav[i] * 0.035, need * pf), 0, Math.max(0, H.sav[i])), fs = Math.min(bud, need * pf), rest = bud - fs;
    F[i] = need > 0 ? fs / (need * pf) : 1; H.budget[i] = rest; Df += fs / pf; Dg += rest * (1 - ss) / st / pg; dS[reg(hb)] += rest * ss / st / ps;
  }
  const eff = (b: Building) => (b.powered ? 1 : 1 - 0.38 * pn) * (b.watered ? 1 : 0.94) * (b.workers ? (es.get(b.id) ?? b.workers) / b.workers : 1), wet = w.weather.wet, rain = clamp(1.08 - Math.abs(wet - 0.52) * 1.1, 0.55, 1.06);

  // 2. farms, fleets, mines
  let wh = 0; for (const b of B) if (b.sector === 'fish') wh++; const qf = new Map<Building, number>(), qm = new Map<Building, number>(), qg = new Map<Building, number>();
  for (const b of B) if (b.state === BState.ACTIVE && b.workers) {
    if (b.sector === 'farm') { const q = b.workers * YIELD.farm * P * farmSoil(w, b) * rain * eff(b); b.out = q; M.food.stock += q; qf.set(b, q); }
    else if (b.sector === 'fish') { const q = b.workers * YIELD.fish * dpow(P, 0.85) / (1 + Math.max(0, wh - 3) * 0.09) * (w.weather.kind === 'hurricane' ? 0.3 : 1) * eff(b); b.out = q; M.food.stock += q; qf.set(b, q); }
    else if (b.sector === 'raw') { const q = b.workers * YIELD.raw * P * eff(b); b.out = q; M.mat.stock += q; qm.set(b, q); }
  }
  for (const [c, q] of [['food', qf], ['mat', qm]] as const) { M[c].prod = 0; for (const v of q.values()) M[c].prod += v; }

  // 3. trade: imports fill shortages first, then surpluses go out, all within harbour capacity
  n.tradeCap = tradeCapacity(w) * (w.flags.embargo > w.day ? 0.75 : 1); let left = n.tradeCap; const pm = {} as Record<Com, number>, px = {} as Record<Com, number>, net = {} as Record<Com, number>; for (const c of COMS) { const wp = worldPrice(w, c); pm[c] = wp * 1.16 * (1 + t.tariff / 100); px[c] = wp * 0.88 / (1 + M[c].exp / (26000 * P)); net[c] = 0; M[c].imp = M[c].exp = M[c].dom = M[c].spoil = M[c].short = 0; }
  const buy = (c: Com, want: number): number => {      // returns the share of `want` that can be delivered
    if (want <= 0) return 1; const m = M[c], short = Math.max(0, want - m.stock), q = Math.min(short, left), wp = worldPrice(w, c) * 1.16; left -= q; m.imp += q; m.stock += q; const got = Math.min(want, m.stock); m.stock -= got; m.dom += got; m.short += want - got;
    n.foreign += q * wp; net[c] -= q * wp; const tf = q * wp * t.tariff / 100; net[c] -= tf; n.treasury += tf; if (tf) led(rev, 'Tariffs', tf); return got / want;
  };
  const rf = buy('food', Df);
  // power stations burn materials
  let fuel = 0; const plants = B.filter((b) => b.kind === 'civic' && b.state === BState.ACTIVE && CIVIC_BY_KEY[b.key].fuel); const load = n.power.cap > 0 ? clamp(n.power.need / n.power.cap, 0.12, 1) : 0.3; for (const b of plants) { const c = CIVIC_BY_KEY[b.key]; fuel += c.power! * c.fuel! * load; }
  if (fuel) { const r = n.frozen ? 0.6 : 1, k = buy('mat', fuel * r) * r, cost = fuel * k * M.mat.price; n.treasury -= cost; net.mat += cost; led(exp, 'Fuel', cost); for (const b of plants) b.util = lerp(b.util, k, 0.6); }
  // factories turn materials into goods
  let capG = 0; const fac = B.filter((b) => b.sector === 'factory' && b.state === BState.ACTIVE && b.workers); for (const b of fac) { b.out = b.workers * YIELD.factory * P * eff(b); capG += b.out; } const rm = buy('mat', capG); M.goods.prod = 0;
  for (const b of fac) { b.out *= rm; const c = b.out * M.mat.price; b.cash -= c; b.costs += c; net.mat += c; M.goods.stock += b.out; M.goods.prod += b.out; qg.set(b, b.out); }
  const rg = buy('goods', Dg);

  // 4. shops serve the districts around them
  const cS = new Float64Array(R * R), shops = B.filter((b) => b.sector === 'shop' && b.state === BState.ACTIVE && b.workers), pS = dpow(P, 0.86); for (const b of shops) { b.out = b.workers * YIELD.shop * pS * eff(b); cS[reg(b)] += b.out; }
  const vis = tourism(w, B, P, eff, gdp, rev); for (const b of B) if (b.sector === 'resort' && b.workers) dS[reg(b)] += vis.spend / Math.max(1, vis.hotels) / ps;
  const got = new Float64Array(R * R), dem = dS.slice(), sold = new Float64Array(R * R); let totD = 0, totC = 0; for (let k = 0; k < R * R; k++) { totD += dS[k]; totC += cS[k]; }
  for (let pass = 0; pass < 3; pass++) { const ask = new Float64Array(R * R), W = new Float64Array(R * R), reach = pass === 0 ? 0.55 : pass === 1 ? 0.14 : 0.02; for (let a = 0; a < R * R; a++) if (dem[a] > 1e-9) { const ax = a % R, ay = (a / R) | 0; for (let c = 0; c < R * R; c++) { const f = cS[c] - sold[c]; if (f > 1e-9) { const dx = c % R - ax, dy = ((c / R) | 0) - ay; W[a] += f / (1 + (dx * dx + dy * dy) * reach); } } if (W[a] > 0) for (let c = 0; c < R * R; c++) { const f = cS[c] - sold[c]; if (f > 1e-9) { const dx = c % R - ax, dy = ((c / R) | 0) - ay; ask[c] += dem[a] * f / (1 + (dx * dx + dy * dy) * reach) / W[a]; } } }
    const k = new Float64Array(R * R); for (let c = 0; c < R * R; c++) { const f = cS[c] - sold[c]; k[c] = ask[c] > 0 ? Math.min(1, f / ask[c]) : 0; } for (let a = 0; a < R * R; a++) if (dem[a] > 1e-9 && W[a] > 0) { const ax = a % R, ay = (a / R) | 0; let g = 0; for (let c = 0; c < R * R; c++) { const f = cS[c] - sold[c]; if (f > 1e-9) { const dx = c % R - ax, dy = ((c / R) | 0) - ay; g += dem[a] * f / (1 + (dx * dx + dy * dy) * reach) / W[a] * k[c]; } } got[a] += g; dem[a] -= g; } for (let c = 0; c < R * R; c++) sold[c] += ask[c] * k[c]; }
  const rs = new Float64Array(R * R); for (let a = 0; a < R * R; a++) rs[a] = dS[a] > 1e-9 ? got[a] / dS[a] : 1;

  // 5. households pay for what they received
  let sv = 0; const refG = WP.goods * 0.34 * dpow(P, 0.93);
  for (let i = 0; i < H.n; i++) {
    const hb = w.b[H.home[i]]!, need = (H.adults[i] * 0.42 + H.kids[i] * 0.27 + H.elders[i] * 0.34) * era, f = F[i] * need * pf * rf, r = rs[reg(hb)], g = H.budget[i] * (1 - ss) / st * rg, s = H.budget[i] * ss / st * r, tx = (g + s) * (st - 1);
    H.sav[i] -= f + g + s + tx; net.food += f; net.goods += g; sv += s; n.treasury += tx; led(rev, 'Sales tax', tx); const pc = (g + s) / Math.max(1, H.people(i) - H.kids[i] * 0.45);
    H.food[i] = Math.round(lerp(H.food[i], clamp(F[i] * rf * 100, 0, 100), 0.6)); H.goods[i] = Math.round(lerp(H.goods[i], clamp(50 * pc / refG, 0, 100), 0.35));
  }
  // tourists' share of shop sales comes from abroad
  { let ts = 0; const per = vis.spend / Math.max(1, vis.hotels); for (const b of B) if (b.sector === 'resort' && b.workers) ts += per * rs[reg(b)]; n.foreign -= ts; sv += ts; }
  const totS = sold.reduce((a, b) => a + b, 0); for (const b of shops) { const c = reg(b), u = cS[c] > 0 ? sold[c] / cS[c] : 0, v = totS > 0 ? sv * (b.out * u) / totS : 0; b.util = lerp(b.util, u, 0.5); b.cash += v; b.rev += v; gdp('Retail and services', v); } if (totS <= 0 && sv) n.dividend += sv;
  n.svc = { ...n.svc, cap: totC, dem: totD, util: totC > 0 ? totD / totC : totD > 0 ? 2 : 0 };

  // 6. exports, best value first
  for (const c of ['goods', 'mat', 'food'] as Com[]) { const m = M[c], keep = (c === 'food' ? Df * 1.1 : c === 'mat' ? (capG + fuel) * 0.6 : Dg * 0.6), s = Math.max(0, m.stock - keep), q = Math.min(s, left); left -= q; m.exp = q; m.stock -= q; n.foreign -= q * px[c]; net[c] += q * px[c]; if (q) led(rev, 'Harbor dues', 0);
    const lim = (c === 'food' ? Df : c === 'mat' ? capG + fuel : Dg) * 3 + 400 * P; if (m.stock > lim) { const sp = (m.stock - lim) * (c === 'food' ? 0.25 : 0.1); m.stock -= sp; m.spoil = sp; }
    const cover = m.dom > 0 ? m.stock / m.dom : 2, target = m.short > 0.5 ? pm[c] * (1 + 1.4 * m.short / (m.short + m.dom)) : m.imp > 0 ? pm[c] : m.exp > 0 ? px[c] : left <= 0 && cover > 2.5 ? px[c] * 0.7 : lerp(pm[c], px[c], clamp(cover / 1.6, 0, 1)); m.price = lerp(m.price, target, 0.3); }
  n.tradeUse = n.tradeCap - left; { const v = M.food.imp * pm.food + M.mat.imp * pm.mat + M.goods.imp * pm.goods + M.food.exp * px.food + M.mat.exp * px.mat + M.goods.exp * px.goods, due = Math.min(v * PORT_DUE * 0.4, Math.max(0, net.food + net.mat + net.goods) * 0.3); let pos = 0; for (const c of COMS) pos += Math.max(0, net[c]); if (pos > 0 && due > 0) { for (const c of COMS) net[c] -= due * Math.max(0, net[c]) / pos; n.treasury += due; led(rev, 'Harbor dues', due); } }
  // producers share what their market earned this month
  const pay = (c: Com, q: Map<Building, number>) => { const k = `x_${c}`; w.flags[k] = (w.flags[k] ?? 0) + net[c]; let s = 0; for (const v of q.values()) s += v; const pot = w.flags[k]; if (pot <= 0) return; if (s > 0) { for (const [b, v] of q) { const r = pot * v / s; b.cash += r; b.rev += r; } w.flags[k] = 0; w.flags[`n_${c}`] = lerp(w.flags[`n_${c}`] ?? WP[c], pot / s, 0.3); } else { n.dividend += pot; w.flags[k] = 0; } };
  pay('food', qf); pay('mat', qm); pay('goods', qg); n.exch = w.flags.x_food + w.flags.x_mat + w.flags.x_goods;
  for (const [b] of qf) gdp(b.sector === 'fish' ? 'Fishing' : 'Agriculture', b.rev); for (const [b] of qm) gdp('Mining and timber', b.rev); for (const [b] of qg) gdp('Manufacturing', b.rev - b.out * M.mat.price);

  // 7. offices sell to the world
  { let tot = 0; const of = B.filter((b) => b.sector === 'office' && b.state === BState.ACTIVE && b.workers); for (const b of of) { b.out = b.workers * YIELD.office * P * eff(b) * (0.55 + n.eduIndex * 0.75); tot += b.out; } const wd = (2600 + n.pop * 0.35) * P * (w.flags.airfield ? 1.3 : 1), p = worldPrice(w, 'svc') * 1.12 / (1 + tot / wd * 0.55); for (const b of of) { const v = b.out * p; n.foreign -= v; b.cash += v; b.rev += v; b.util = lerp(b.util, clamp(1.15 - tot / wd * 0.4, 0.3, 1), 0.3); gdp('Offices', v); } w.flags.officeP = p; }

  // 8. business results: profit tax, dividends, hiring plans, failures
  for (const b of B) if (b.jobs && b.sector !== 'gov' && b.sector !== 'none') {
    if (b.state !== BState.ACTIVE) continue; const pt = t.property / 1200 * n.wage * b.jobs * 1.4 * Math.min(1, b.workers / b.jobs + 0.2); b.cash -= pt; b.costs += pt; n.treasury += pt; led(rev, 'Property tax', pt);
    let prof = b.rev - b.costs; if (prof > 0) { const k = prof * t.corporate / 100; b.cash -= k; n.treasury += k; led(rev, 'Corporate tax', k); prof -= k; } b.profit = lerp(b.profit, prof, 0.25);
    const buf = b.jobs * n.wage * 3.5; if (b.cash > buf) { const x = (b.cash - buf) * 0.35; b.cash -= x; n.dividend += x * 0.68; n.foreign += x * 0.32; }
    const m = b.workers ? prof / (b.workers * n.wage) : 0.1; if (b.sector === 'shop') b.want = clamp(w.rng.round(b.workers * clamp(b.util / 0.86, 0.85, 1.18)) + (b.util > 0.84 ? 1 : 0), b.util < 0.5 ? 0 : 1, b.jobs); else if (b.sector === 'office') b.want = m > 0.02 ? Math.min(b.jobs, Math.ceil(b.workers * 1.06) + 1) : m > -0.05 ? b.workers : Math.max(1, Math.floor(b.workers * 0.96)); else { const ms = b.workers ? b.profit / (b.workers * n.wage) : 0.1; b.want = ms > -0.05 ? Math.min(b.jobs, b.workers + Math.max(1, Math.ceil(b.jobs * (ms > 0.04 ? 0.08 : 0.03)))) : Math.max(1, w.rng.round(b.workers * (ms > -0.2 ? 0.97 : 0.93))); }
    if (!b.workers && b.cash < buf * 0.4) b.bad++; else if (b.cash < -b.jobs * n.wage * 1.8) b.bad += 3; else b.bad = 0;
    if (b.bad > 11 && b.kind === 'grow' && !b.homes) { closeFirm(w, b); b.state = BState.ABANDONED; b.bad = w.day; b.want = 0; w.dirtyB.add(b.id); (w as any).onFail?.(b); } else if (b.bad > 11) { closeFirm(w, b); b.bad = 0; b.cash += buf * 0.5; n.foreign -= buf * 0.5; }
  }
  // 9. public upkeep, roads, interest
  let roads = 0, br = 0; for (let i = 0; i < N * N; i++) if (w.road[i]) { roads += w.road[i] === 2 ? 2 : 1; if (w.water[i]) br++; } const up = (roads * 0.15 + br * 0.7) * CI * n.fund.works * gm.upkeep; n.treasury -= up; n.constr += up; led(exp, 'Roads', up);
  for (const b of B) if (b.kind === 'civic' && b.state === BState.ACTIVE) { const c = CIVIC_BY_KEY[b.key]; if (!c.upkeep) continue; const fk = c.key.startsWith('school') ? n.fund.education : c.health ? n.fund.health : c.police || c.fire ? n.fund.safety : c.cat === 'leisure' || c.cat === 'landmarks' ? n.fund.leisure : n.fund.works, v = c.upkeep * CI * fk * gm.upkeep; n.treasury -= v; n.constr += v; led(exp, c.key.startsWith('school') ? 'Education' : c.health ? 'Health' : c.police || c.fire ? 'Safety' : c.cat === 'utilities' ? 'Utilities' : c.cat === 'transport' ? 'Harbors and air' : 'Parks and landmarks', v); }
  { const v = n.wage * n.pop / 40 * curve([[1800, 1], [1900, 1.15], [1950, 1.6], [2000, 2.1], [2050, 2.3]], y) * gm.upkeep; n.treasury -= v; n.dividend += v; led(exp, 'Administration', v); gdp('Public service', v); }   // clerks, courts, tax offices
  if (n.debt > 0) { const v = n.debt * n.rate / 1200; n.treasury -= v; n.foreign += v; led(exp, 'Debt interest', v); }

  // 10. national accounts
  n.gdpM = 0; for (const k in n.gdpParts) n.gdpM += n.gdpParts[k]; n.gdpHist.push(n.gdpM); if (n.gdpHist.length > 12) n.gdpHist.shift(); const gy = n.gdpHist.reduce((a, b) => a + b, 0) / n.gdpHist.length * 12;
  n.lastRevenue = rev; n.lastSpending = exp; for (const k in rev) { led(n.revenue, k, rev[k]); n.yearRevenue += rev[k]; } for (const k in exp) { led(n.spending, k, exp[k]); n.yearSpending += exp[k]; }
  const cpi = 0.45 * pf / WP.food + 0.25 * pg / WP.goods + 0.3 * ps / WP.svc; if (!n.cpi0) n.cpi0 = cpi; n.cpi = cpi / n.cpi0 * 100; n.cpiHist.push(n.cpi); if (n.cpiHist.length > 13) n.cpiHist.shift();
  // the wage curve: workers win a share of what they produce, larger when hands are scarce and smaller when many are idle
  const un = n.lf ? 1 - n.employed / n.lf : 0, vr = n.lf ? n.vac / n.lf : 0; let made = 0, hands = 0, cash = 0, wb = 0; for (const b of B) if (b.sector !== 'gov' && b.workers && b.state === BState.ACTIVE) { cash += b.profit; wb += b.workers * n.wage; hands += b.workers; made += b.sector === 'shop' ? b.out * b.util * WP.svc : b.sector === 'factory' ? b.rev - b.out * M.mat.price : b.rev; }
  const pm_ = wb ? cash / wb : 0; if (hands > 0) { w.flags.product = lerp(w.flags.product ?? made / hands, made / hands, 0.12); const share = clamp(0.74 - (un - 0.05) * 1.5 + (vr - 0.03) * 1.5, 0.42, 0.96), goal = w.flags.product * share; n.wage *= 1 + clamp((goal / n.wage - 1) * 0.05, -0.014, 0.018); } n.wage = clamp(n.wage, 3.6 * dpow(P, 0.7), 26 * P);
  const u = n.svc.util, floor = n.wage * PAY.shop / (YIELD.shop * pS) * 1.2; n.svc.price = clamp(n.svc.price * (1 + clamp((u - 0.86) * 0.05, -0.012, 0.016)), floor, floor * (2 + clamp(u - 1, 0, 1) * 1.5));
  // credit
  const dr = gy > 0 ? n.debt / gy : n.debt > 0 ? 9 : 0; n.credit = dr < 0.15 ? 'AAA' : dr < 0.3 ? 'AA' : dr < 0.5 ? 'A' : dr < 0.75 ? 'BBB' : dr < 1 ? 'BB' : dr < 1.35 ? 'B' : 'CCC'; n.rate = w.flags.fixedRate > w.day ? 3.5 : Math.min(11, 3.2 + dr * 4.2 + (w.flags.recession > w.day ? 1.2 : 0));
  if (n.treasury < 0 && !w.cfg.sandbox) { const room = w.flags.noCredit > w.day ? 0 : Math.max(0, gy * 1.25 - n.debt), k = Math.min(-n.treasury + n.yearSpending / 24, room); if (k > 0) { n.debt += k; n.treasury += k; n.foreign -= k; w.flags.emergency = w.day; } n.frozen = n.treasury < 0; } else n.frozen = false; w.flags.broke = n.frozen ? (w.flags.broke ?? 0) + 1 : 0;
  if (w.cfg.sandbox && n.treasury < 1e6 * CI) { const k = 1e6 * CI - n.treasury; n.treasury += k; n.foreign -= k; } void edu;
  demand(w, B, pm_);
}

function tourism(w: World, B: Building[], P: number, eff: (b: Building) => number, gdp: (k: string, v: number) => void, rev: Record<string, number>): { spend: number; hotels: number } {
  const n = w.nat, y = yearF(w.day), hs = B.filter((b) => b.sector === 'resort' && b.state === BState.ACTIVE && b.workers); void rev; let q = 0; for (const b of hs) { b.out = b.workers * YIELD.resort * dpow(P, 0.88) * eff(b); q += b.out; }
  let ap = 0; for (const b of hs) { const i = w.i(b.x + 1, b.y + 1); ap += clamp(1 - w.pol[i] / 90 - w.crime[i] / 160 + w.park[i] / 900 + (within(w, b.x, b.y, b.w, b.d, 2, (k) => w.terrain[k] === T.BEACH) ? 0.2 : 0), 0.05, 1.4) * b.out; } ap = q ? ap / q : 0;
  const safe = clamp(1.15 - n.crime / 60, 0.4, 1.1) * clamp(n.stability / 60, 0.4, 1.1), wld = curve([[1900, 60], [1930, 260], [1950, 700], [1980, 2600], [2025, 6200], [2100, 9000]], y) * dpow(P, 0.88) * 0.62; n.tourismAppeal = ap * safe * CLIMATES[w.cfg.climate].tourism * GOVERNMENTS[w.cfg.government].mods.tourism;
  const dem = wld * n.tourismAppeal * (w.flags.airfield ? 1.5 : 0.9) * (w.flags.recession > w.day ? 0.7 : 1), s = Math.min(q, dem), p = worldPrice(w, 'svc') * 1.35; for (const b of hs) { const v = q ? b.out / q * s * p : 0; n.foreign -= v; b.cash += v; b.rev += v; b.util = lerp(b.util, q ? s / q : 0, 0.4); gdp('Tourism', v); } n.tourists = Math.round(s / dpow(P, 0.88) * 1.7); return { spend: s * p * 0.35, hotels: hs.length };
}

/** What developers want to build next, with the reasons shown to the player. */
function demand(w: World, B: Building[], margin: number): void {
  const n = w.nat, un = n.lf ? 1 - n.employed / n.lf : 0; let homes = 0, hv = 0, planH = 0, planJ = { shop: 0, factory: 0, farm: 0 } as Record<string, number>, idle = 0; const mg: Record<string, [number, number]> = {};
  for (const b of B) { if (b.homes) { if (b.state === BState.BUILDING) planH += b.homes - b.hh; else if (b.state === BState.ACTIVE) { homes += b.homes; hv += b.homes - b.hh; } } if (b.kind === 'grow' && b.jobs) { if (b.state === BState.BUILDING) planJ[b.sector] = (planJ[b.sector] ?? 0) + b.jobs; else if (b.state === BState.ACTIVE) { const m = (mg[b.sector] ??= [0, 0]); m[0] += b.profit; m[1] += b.workers * n.wage; idle += Math.max(0, b.jobs - b.workers); } } }
  const mar = (k: string, d: number) => (mg[k] && mg[k][1] > 0 ? mg[k][0] / mg[k][1] : d), lab = clamp((un - 0.045) * 7 - clamp((n.vac + planJ.shop + planJ.factory + planJ.farm) / Math.max(60, n.lf) - 0.06, 0, 0.5) * 4, -0.7, 0.8), vacR = homes ? (hv + planH) / homes : planH ? 1 : 0; const W: string[][] = [[], [], [], [], [], []];
  const seed = n.pop < 300 ? 0.35 : 0;
  const r = clamp((0.075 - vacR) * 9 + Math.min(0.5, n.appeal * 0.45) + seed - clamp((un - 0.09) * 4, 0, 0.8) - (planH > homes * 0.25 + 40 ? 0.6 : 0), -1, 1); W[1].push(vacR < 0.04 ? 'Homes are full' : vacR > 0.12 ? 'Many homes stand empty' : 'Some homes are free', n.appeal > 0.3 ? 'People want to move here' : n.appeal < 0 ? 'People are choosing to leave' : 'Few newcomers right now');
  const sc = n.svc.cap + planJ.shop * YIELD.shop * dpow(frontier(yearF(w.day)), 0.86) * 0.8, ur = sc > 0 ? n.svc.dem / sc : n.svc.dem > 0 ? 2 : 0, om = mar('office', 0.2); const cc = clamp((ur - 0.82) * 2.2 + (ur > 0.8 ? clamp((mar('shop', 0) - 0.25) * 0.5, 0, 0.45) : 0), -1, 1), oc = n.pop > 2500 && yearF(w.day) >= 1900 ? clamp((om - 0.1) * 1.6 + n.eduIndex * 0.5 - 0.25 + lab * 0.5, -1, 0.7) : -1; W[2].push(ur > 0.95 ? 'Shoppers have more to spend than shops can serve' : ur < 0.7 ? 'Shops have too few customers' : 'Shops are comfortably busy'); if (oc > 0) W[2].push('Offices are finding clients abroad');
  const fm = mar('factory', 0.22), port = n.tradeCap > 0 ? n.tradeUse / n.tradeCap : 1; const ic = clamp((fm - 0.06) * 1.8 + lab - (port > 0.97 ? 0.5 : 0) + seed * 0.4, -1, 1); W[3].push(fm > 0.1 ? 'Factories are profitable' : 'Factory profits are thin', lab > 0 ? 'Workers are available' : 'Workers are scarce'); if (port > 0.97) W[3].push('The harbor is at capacity');
  const am = mar('farm', 0.25), M = n.market.food, self = M.dom ? M.imp / M.dom : 0; const ac = clamp((am - 0.05) * 1.5 + self * 0.9 + lab * 0.8 + seed * 0.8 - 0.05, -1, 1); W[4].push(self > 0.15 ? 'Food is being imported' : 'The nation feeds itself', am > 0.1 ? 'Farms are profitable' : 'Farm profits are thin');
  const D = [0, r, Math.max(cc, oc), ic, ac, cc < -0.3 ? -0.2 : clamp((r + Math.max(cc, oc)) / 2 + 0.05, -1, 1)]; W[5].push('Follows housing and shopping demand together'); n.demand = D.map((v, i) => lerp(n.demand[i] ?? 0, v, 0.5)); n.demandWhy = W; void margin; void midH; void idle;
}

/** Everything that should always sum to zero. */
export function moneyTotal(w: World): number { const n = w.nat; let s = n.treasury + n.constr + n.dividend + n.foreign + (w.flags.x_food ?? 0) + (w.flags.x_mat ?? 0) + (w.flags.x_goods ?? 0); for (const b of w.b) if (b) s += b.cash; for (let i = 0; i < w.hh.n; i++) s += w.hh.sav[i]; return s; }
