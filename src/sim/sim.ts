import { CIVIC, CIVIC_BY_KEY, SECTOR_NAMES, Z, ZONE_COST, ZONE_NAMES, type CivicDef } from './catalog';
import { costIndex, DIFFICULTY, eraOf, frontier, GOVERNMENTS, powerNeed, TREASURY, type GameConfig } from './config';
import { dateOf, dayOf, fmtDate, MONTHS, yearF } from './calendar';
import { clamp, hash2, lerp } from './rng';
import { bestRot, canCivic, canRoad, canZone, gradePad, gradeRoad, nearRoad } from './placement';
import { BState, midH, SERIES, World, type Building, type Factor, type Nation } from './world';
import { computeCoverage, computeFields, computeNetworks, netHasPort, sampleTraffic, supplyOf, useOf } from './networks';
import { growthDay, heritage, openFirm, plotLevel, surname } from './growth';
import { demography, happiness, labourMarket, migration, newHousehold, REF_WAGE } from './population';
import { economyMonth, market } from './economy';
import { fireDay, post, weatherDay, worldDay, wreck, type Decision } from './events';
import { generateWorld } from './worldgen';

export type Command =
  | { t: 'road'; kind: 1 | 2; path: number[] } | { t: 'line'; path: number[] } | { t: 'zone'; z: number; tiles: number[] } | { t: 'bulldoze'; tiles: number[] }
  | { t: 'civic'; key: string; x: number; y: number; rot: number } | { t: 'tax'; key: keyof Nation['tax']; v: number } | { t: 'fund'; key: keyof Nation['fund']; v: number }
  | { t: 'borrow'; v: number } | { t: 'repay'; v: number } | { t: 'decide'; k: number };
export interface Result { ok: boolean; why?: string; cost?: number; n?: number }

export const BASE = { street: 9, avenue: 26, bridge: 7, line: 4, bulldoze: 3 };
/** Price of a public work today, in internal money. */
export const priceOf = (w: { day: number; cfg: GameConfig }, base: number): number => base * costIndex(yearF(w.day)) * GOVERNMENTS[w.cfg.government].mods.buildCost * DIFFICULTY[w.cfg.difficulty].costs;
export const available = (w: { day: number }, c: CivicDef): boolean => yearF(w.day) >= c.from && !c.auto;
export const TAX_MAX = { income: 40, sales: 25, property: 6, corporate: 50, tariff: 60 } as const;

export class Sim {
  constructor(public w: World) { this.hook(); }
  static create(cfg: GameConfig): Sim { const w = generateWorld(cfg); w.day = dayOf(cfg.startYear); const s = new Sim(w); s.initNation(); return s; }
  private hook(): void {
    const w = this.w as any; w.onComplete = (b: Building) => this.completed(b); w.onFail = (b: Building) => { if (this.w.rng.chance(0.3)) post(this.w, 'economy', `${b.name.toUpperCase()} CLOSES ITS DOORS`, `After months of losses the business has let its staff go. The building stands empty.`, 2, b.x, b.y); };
  }
  initNation(): void {
    const w = this.w, y = w.cfg.startYear, P = frontier(y), m = (v: number) => market(v);
    w.nat = { treasury: 0, debt: 0, constr: 0, exch: 0, foreign: 0, dividend: 0, tax: { income: 10, sales: 5, property: 1, corporate: 12, tariff: 5 }, fund: { education: 1, health: 1, safety: 1, works: 1, leisure: 1 }, wage: REF_WAGE * P * 0.95,
      market: { food: m(4), mat: m(4.4), goods: m(10) }, svc: { price: 5, util: 0.8, cap: 0, dem: 0 }, cpi: 100, cpi0: 0, cpiHist: [], gdpM: 0, gdpHist: [], gdpParts: {}, approval: 58, stability: 65, happiness: 58, factors: [], pop: 0, hh: 0, homes: 0, lf: 0, employed: 0, jobs: 0, vac: 0, seekers: 0, kids: 0, elders: 0, births: 0, deaths: 0, arrivals: 0, departures: 0, appeal: 0.4, appealWhy: [], eduIndex: 0.3, healthIndex: 60, crime: 0, pollution: 0,
      tradeCap: 0, tradeUse: 0, tourists: 0, tourismAppeal: 0, revenue: {}, spending: {}, lastRevenue: {}, lastSpending: {}, yearRevenue: 0, yearSpending: 0, demand: [0, 0.5, 0.2, 0.2, 0.4, 0.2], demandWhy: [[], [], [], [], [], []], power: { need: 0, cap: 0 }, waterS: { need: 0, cap: 0 }, credit: 'A', rate: 4, frozen: false };
    this.give(20000 * costIndex(y) * TREASURY[w.cfg.treasury] * DIFFICULTY[w.cfg.difficulty].treasury);
  }
  /** Money from abroad: founding grants and loans. */
  give(v: number): void { this.w.nat.treasury += v; this.w.nat.foreign -= v; }

  welcome(): void { const w = this.w, c = w.cfg, y = c.startYear; post(w, 'front', `${c.nation.toUpperCase()} IS BORN`, `The flag of ${c.nation} was raised over ${c.capital} at sunrise. The new government pledges to live by its motto: \u201c${c.motto}.\u201d ${y < 1900 ? 'Three cheers carried across the anchorage.' : y < 2000 ? 'Crowds listened on every wireless set.' : 'Messages of congratulation arrived from around the world.'}`, 10); }

  // ------------------------------------------------------------------ time
  tick(): void {
    const w = this.w; w.day++; const d = dateOf(w.day);
    weatherDay(w); worldDay(w); growthDay(w); fireDay(w);
    if (w.netDirty) computeNetworks(w);
    for (let i = 0; i < w.traf.length; i++) if (w.traf[i]) { w.traf[i] *= 0.965; if (w.traf[i] < 0.05) w.traf[i] = 0; } const S = clamp(Math.ceil(w.nat.employed / 260), 2, 14); sampleTraffic(w, S, w.nat.employed / S * 0.035);
    switch (d.day) {
      case 1: demography(w); migration(w); break;
      case 4: labourMarket(w); break;
      case 8: economyMonth(w); break;
      case 12: computeNetworks(w); computeCoverage(w); break;
      case 16: computeFields(w); break;
      case 20: happiness(w); w.flags.airfield = w.b.some((b) => b && b.key === 'airfield' && b.state === BState.ACTIVE) ? 1 : 0; if (w.flags.relief) w.flags.relief *= 0.93; break;
      case 27: this.closeMonth(d.year, d.month); break;
    }
    if (d.day === 10 && w.nat.frozen && (w.flags.broke ?? 0) >= 2 && !w.decision && !w.flags.prelude) this.creditors();
    if (d.day === 1 && d.month === 0) { const n = w.nat; n.revenue = {}; n.spending = {}; n.yearRevenue = n.yearSpending = 0; this.modernise(); }
  }
  /** A nation that cannot pay always has a way out. Both ways cost something. */
  private creditors(): void {
    const w = this.w, n = w.nat, exp = Object.values(n.lastSpending).reduce((a, b) => a + b, 0), names = 'The treasury is empty and nobody will lend. A committee of creditors has arrived by the morning boat and is waiting in the anteroom.';
    w.decision = { id: 'debt', title: 'The creditors’ conference', body: names, options: [{ label: 'Restructure the debt', note: 'Creditors write off 45% and fix interest at 3.5% for fifteen years. They advance six months of spending to restart the government. Pride takes a knock.', cost: 0, relief: -4, effect: 'restructure' }, { label: 'Default', note: 'The debt is gone. So is all credit for fifteen years, and a quarter of harbor trade for five.', cost: 0, relief: -9, effect: 'default' }] } satisfies Decision; void exp;
    post(w, 'front', 'CREDITORS LAND AT THE HARBOR', 'Men in dark coats were seen climbing the steps of the Governor’s House. The government must settle or default.', 9);
  }
  private settle(e: 'restructure' | 'default'): void {
    const w = this.w, n = w.nat, exp = Object.values(n.lastSpending).reduce((a, b) => a + b, 0) - (n.lastSpending['Debt interest'] ?? 0), hole = Math.max(0, -n.treasury);
    if (e === 'restructure') { n.debt = n.debt * 0.55 + exp * 6; this.give(hole + exp * 6); w.flags.fixedRate = w.day + 365 * 15; n.rate = 3.5; } else { n.debt = 0; this.give(hole + exp * 1.5); w.flags.noCredit = w.day + 365 * 15; w.flags.embargo = w.day + 365 * 5; } n.frozen = false; w.flags.broke = 0;
    post(w, 'front', e === 'restructure' ? 'DEBT TREATY SIGNED' : 'NATION DEFAULTS ON ITS DEBTS', e === 'restructure' ? 'Nearly half of what is owed will be forgiven. The remainder must be paid, and the world is watching.' : 'The government has torn up its bonds. Foreign captains are asking for payment in advance.', 9);
  }
  private closeMonth(year: number, month: number): void {
    const w = this.w, n = w.nat, un = n.lf ? (1 - n.employed / n.lf) * 100 : 0, gy = n.gdpHist.reduce((a, b) => a + b, 0) / Math.max(1, n.gdpHist.length) * 12, sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0), M = n.market;
    const inf = n.cpiHist.length > 12 ? (n.cpiHist[n.cpiHist.length - 1] / n.cpiHist[0] - 1) * 100 : 0; w.flags.inflation = inf;
    const v: Record<string, number> = { pop: n.pop, gdp: gy, gdppc: n.pop ? gy / n.pop : 0, treasury: n.treasury, debt: n.debt, unemployment: un, inflation: inf, cpi: n.cpi, approval: n.approval, stability: n.stability, happiness: n.happiness, wage: n.wage, exports: M.food.exp * M.food.price + M.mat.exp * M.mat.price + M.goods.exp * M.goods.price + (n.gdpParts.Offices ?? 0) + (n.gdpParts.Tourism ?? 0), imports: M.food.imp * M.food.price + M.mat.imp * M.mat.price + M.goods.imp * M.goods.price, revenue: sum(n.lastRevenue), spending: sum(n.lastSpending), food: M.food.price, materials: M.mat.price, goods: M.goods.price, services: n.svc.price, health: n.healthIndex, education: n.eduIndex * 100, crime: n.crime, pollution: n.pollution, tourists: n.tourists, births: n.births, deaths: n.deaths, arrivals: n.arrivals, departures: n.departures };
    if (!w.hist.pop.length) w.histFrom = year * 12 + month; for (const k of SERIES) w.hist[k].push(Math.fround(v[k])); w.touch('hist'); this.reportNews(un, inf, month, year);
  }
  /** Harbors keep pace with the age; new harbor art arrives with steam and then containers. */
  private modernise(): void { const w = this.w, y = yearF(w.day); for (const b of w.b) if (b && b.kind === 'civic') { const c = CIVIC_BY_KEY[b.key]; if (b.key !== 'port' && b.key !== 'wharf') continue; const s = c.sprite(y, b.rot); if (s !== b.sprite) { b.sprite = s; w.dirtyB.add(b.id); if (b.key === 'port' && this.once(s.slice(0, 6))) post(w, 'economy', y >= 1950 ? 'CONTAINER CRANES RISE OVER THE HARBOR' : 'STEAM CRANES ARRIVE AT THE HARBOR', 'The quays have been rebuilt for a new age of shipping.', 5, b.x, b.y); } } }
  private once(k: string): boolean { if (this.w.flags[k]) return false; this.w.flags[k] = this.w.day || 1; return true; }
  private every(k: string, days: number): boolean { if (this.w.day - (this.w.flags[k] ?? -1e9) < days) return false; this.w.flags[k] = this.w.day; return true; }

  private reportNews(un: number, inf: number, month: number, year: number): void {
    const w = this.w, n = w.nat, cap = w.cfg.capital, nat = w.cfg.nation, H = w.hist, back = (k: 'gdp' | 'pop' | 'approval' | 'tourists' | 'food', m: number) => H[k][Math.max(0, H[k].length - 1 - m)];
    if (w.flags.prelude) return;
    for (const p of [100, 250, 500, 1000, 2500, 5000, 10000, 20000, 35000, 50000, 75000, 100000, 150000, 200000, 300000]) if (n.pop >= p && this.once('pop' + p) && H.pop[0] < p) post(w, 'front', `${p >= 1000 ? nat.toUpperCase() : cap.toUpperCase()} REACHES ${p.toLocaleString('en-US')} RESIDENTS`, `The registrar confirmed the figure this week. ${n.arrivals > n.births ? 'Most of the growth has come by sea.' : 'Most of the growth is home grown, with cradles outnumbering coffins.'}`, 8);
    if (n.homes && n.hh / n.homes > 0.97 && n.pop > 80 && this.every('nHomes', 365 * 2)) post(w, 'city', 'NOT A ROOM TO BE HAD', `Families are sharing beds in ${cap}. Builders say they would put up homes tomorrow if land were zoned for them.`, 4);
    if (un > 14 && n.pop > 200 && this.every('nUnemp', 365 * 2)) post(w, 'economy', `ONE IN ${Math.max(2, Math.round(100 / un))} WORKERS IDLE`, `Unemployment stands at ${un.toFixed(0)}%. Those with savings are waiting. Those without are asking about passage abroad.`, 6);
    if (un < 2.5 && n.pop > 500 && this.every('nLab', 365 * 4)) post(w, 'economy', 'EMPLOYERS COMPETE FOR EVERY HAND', `With almost everyone in work, wages are climbing and ${n.vac} positions remain open.`, 3);
    const F = n.market.food; if (F.short > (F.dom + F.short) * 0.04 && this.every('nFood', 300)) post(w, 'front', 'SHELVES EMPTY AS FOOD RUNS SHORT', 'Farms and wharves cannot meet demand and the harbor cannot land enough to make up the difference.', 8);
    else if (F.dom && F.imp > F.dom * 0.4 && this.every('nImp', 365 * 5)) post(w, 'economy', 'NATION LEANS ON IMPORTED FOOD', `Four meals in ten now arrive by ship. Growers say more farmland would bring prices down.`, 4);
    if (F.dom && F.exp > F.dom * 0.3 && this.once('nExp')) post(w, 'economy', 'FIRST GREAT HARVEST SAILS ABROAD', `Holds full of ${nat} produce left the harbor this month.`, 5);
    if (n.tradeCap && n.tradeUse > n.tradeCap * 0.97 && this.every('nPort', 365 * 3)) post(w, 'economy', 'SHIPS QUEUE OUTSIDE A CROWDED HARBOR', 'Captains report waits of several days. Merchants want a second harbor.', 5);
    if (inf > 8 && this.every('nInf', 365 * 2)) post(w, 'economy', `PRICES UP ${inf.toFixed(0)}% IN A YEAR`, `Dearer ${F.price > 4.6 ? 'food' : 'services'} is squeezing household budgets.`, 5);
    if (H.gdp.length > 24) { const g = (back('gdp', 0) / Math.max(1, back('gdp', 12)) - 1) * 100; if (g > 12 && this.every('nBoom', 365 * 4)) post(w, 'economy', `ECONOMY GROWS ${g.toFixed(0)}% IN A YEAR`, `New buildings, new businesses and new arrivals have made this the busiest year in recent memory.`, 6); if (g < -6 && this.every('nBust', 365 * 3)) post(w, 'front', 'ECONOMY SHRINKS', `Output has fallen ${(-g).toFixed(0)}% from a year ago. ${w.flags.recession > w.day ? 'Weak foreign demand is to blame.' : un > 9 ? 'Closed businesses and idle workers tell the story.' : 'Merchants speak of thin trade.'}`, 7); }
    if (n.pop > 100) { const a = n.approval; if (a > 72 && this.every('nHigh', 365 * 5)) post(w, 'nation', 'CONFIDENCE IN GOVERNMENT AT A HIGH', `${a.toFixed(0)}% of citizens approve of the administration's work.`, 5); if (a < 34 && this.every('nLow', 365 * 2)) { const worst = [...n.factors].sort((p, q) => p.v - q.v)[0]; post(w, 'front', 'CROWDS GATHER OUTSIDE THE GOVERNOR’S HOUSE', `Approval has fallen to ${a.toFixed(0)}%. The complaint heard most often: ${worst ? worst.label.toLowerCase() : 'everything'}.`, 7); } }
    if (n.frozen && this.every('nFroz', 365)) post(w, 'front', 'TREASURY EMPTY, PUBLIC WORKS HALTED', 'Lenders have refused further credit. Services will run on skeleton staff until the books balance.', 9); else if (w.flags.emergency === w.day - 19 && this.every('nEmer', 365)) post(w, 'economy', 'GOVERNMENT BORROWS TO PAY ITS BILLS', `The treasury ran dry and an emergency loan was arranged at ${n.rate.toFixed(1)}%.`, 6);
    if (n.power.need > n.power.cap && n.power.cap > 0 && this.every('nPow', 365)) post(w, 'city', 'LIGHTS FLICKER AS DEMAND OUTRUNS SUPPLY', 'Whole streets went dark this week. The power stations are running flat out.', 5);
    if (powerNeed(yearF(w.day)) > 0.12 && !n.power.cap && n.pop > 400 && this.every('nNoPow', 365 * 3)) post(w, 'city', 'OTHER CAPITALS GLOW WHILE OURS SITS IN THE DARK', 'Visitors ask why there is no electricity. A power station would answer them.', 5);
    if (n.waterS.need > n.waterS.cap * 1.05 && n.pop > 60 && this.every('nWat', 365)) post(w, 'city', 'TAPS AND WELLS RUN DRY', 'Queues form before sunrise. Doctors warn of sickness if supply is not increased.', 6);
    if (w.weather.wet < 0.27 && this.every('nDry', 365 * 3)) post(w, 'nation', 'DROUGHT WITHERS THE FIELDS', 'Months without proper rain have cut the harvest.', 5);
    if (n.crime > 26 && this.every('nCrime', 365 * 2)) post(w, 'city', 'SHOPKEEPERS BAR THEIR WINDOWS', 'Theft is rising in the crowded districts. Residents want more constables.', 5);
    if (n.pollution > 28 && this.every('nPol', 365 * 3)) post(w, 'city', 'SMOKE SETTLES OVER THE STREETS', 'Washing comes off the line grey. Families near the works report bad chests.', 4);
    if (month === 11) {
      const s = n.yearRevenue - n.yearSpending, k = s / Math.max(1, n.yearRevenue), c = Math.round(Math.abs(k) * 100), debt = n.debt > 0 ? `The national debt carries a ${n.credit} rating.` : 'The nation owes nothing to anyone.';
      const [head, body] = k > 0.2 ? ['COFFERS FULL AS THE YEAR CLOSES', `The government kept ${c} of every hundred it collected in ${year}. Expect calls for lower taxes, or for something to show for them.`] : k > 0.03 ? ['YEAR ENDS WITH A SURPLUS', `The ${year} accounts close with ${c} of every hundred collected still in the vault.`] : k > -0.03 ? ['BOOKS BALANCE, JUST', `Almost every coin collected in ${year} was spent in ${year}.`] : k > -0.2 ? ['YEAR ENDS IN DEFICIT', `For every hundred the government collected in ${year}, it spent ${100 + c}.`] : ['GOVERNMENT LIVES BEYOND ITS MEANS', `Spending ran ${c > 100 ? 'to more than double' : `${c} percent past`} the taxes collected in ${year}. Somebody will be asked to pay the difference.`];
      post(w, 'economy', head, `${body} ${debt}`, 3);
    }
    if (w.day - w.cfg.startYear * 365 > 365 * 99 && this.once('century')) post(w, 'front', `${nat.toUpperCase()} CELEBRATES ITS CENTENARY`, 'Fireworks burst over the harbor as five generations gathered to mark one hundred years.', 10);
  }
  private completed(b: Building): void {
    const w = this.w; if (w.flags.prelude) return; const c = CIVIC_BY_KEY[b.key];
    if (b.kind === 'civic') { const first = this.once('first_' + b.key); post(w, first ? 'nation' : 'city', `${c.name.toUpperCase()} OPENS${first ? ' TO CHEERS' : ''}`, first ? `The first ${c.name.toLowerCase()} in ${w.cfg.nation}. ${c.blurb.split('. ')[0]}.` : `Another ${c.name.toLowerCase()} joins the ${dateOf(w.day).year} works program.`, first ? 6 : 2, b.x, b.y); }
    else if (b.level === 3 && this.once(`tower${b.era}${b.zone}`)) post(w, 'city', b.sector === 'office' ? 'TOWER CHANGES THE SKYLINE' : 'GRAND NEW BUILDING RISES', `Passers-by stop to count the storeys. Land nearby is suddenly in demand.`, 5, b.x, b.y);
  }

  // ------------------------------------------------------------------ commands
  private pay(base: number, dry: boolean): Result { const w = this.w, c = priceOf(w, base), n = w.nat; if (c > n.treasury && !w.cfg.sandbox) return { ok: false, why: 'Not enough money in the treasury', cost: c }; if (!dry) { n.treasury -= c; n.constr += c; } return { ok: true, cost: c }; }
  cmd(c: Command, dry = false): Result {
    const w = this.w, N = w.N, n = w.nat;
    switch (c.t) {
      case 'road': {
        let base = 0; const go: number[] = []; const u = c.kind === 2 ? BASE.avenue : BASE.street; for (const i of c.path) { if (w.road[i] >= c.kind) continue; const k = canRoad(w, i % N, (i / N) | 0); if (!k.ok) return { ok: false, why: k.why }; base += u * (w.water[i] ? BASE.bridge : 1) + (w.tree[i] ? 2 : 0) - (w.road[i] ? BASE.street * 0.5 : 0); go.push(i); }
        if (!go.length) return { ok: false, why: 'There is already a road here' }; const r = this.pay(base, dry); if (!r.ok || dry) return { ...r, n: go.length };
        for (const i of go) { w.road[i] = c.kind; w.zone[i] = 0; w.tree[i] = 0; w.line[i] = 0; gradeRoad(w, i % N, (i / N) | 0); } w.zoneList = null; w.netDirty = true; w.touch('road', 'zone', 'tree', 'h', 'line'); return { ...r, n: go.length };
      }
      case 'line': {
        const go = c.path.filter((i) => !w.line[i] && !w.road[i] && !w.bld[i]); if (!go.length) return { ok: false, why: 'Nothing to connect here' }; let b = 0; for (const i of go) b += BASE.line * (w.water[i] === 1 ? 5 : 1); if (yearF(w.day) < 1884) return { ok: false, why: 'Electricity arrives in 1884' }; const r = this.pay(b, dry); if (!r.ok || dry) return { ...r, n: go.length }; for (const i of go) w.line[i] = 1; w.netDirty = true; w.touch('line'); return { ...r, n: go.length };
      }
      case 'zone': {
        const go = c.tiles.filter((i) => (c.z === 0 ? w.zone[i] && !w.bld[i] : w.zone[i] !== c.z && canZone(w, i % N, (i / N) | 0).ok)); if (!go.length) return { ok: false, why: c.z ? canZoneWhy(w, c.tiles) : 'No empty zones here' }; const r = c.z ? this.pay(go.length * ZONE_COST, dry) : { ok: true, cost: 0 }; if (!r.ok || dry) return { ...r, n: go.length }; for (const i of go) w.zone[i] = c.z; w.zoneList = null; w.touch('zone'); return { ...r, n: go.length };
      }
      case 'bulldoze': {
        const bs = new Set<number>(); let b = 0, k = 0; for (const i of c.tiles) { if (w.bld[i]) { const o = w.b[w.bld[i] - 1]!; if (o.key === 'governor') return { ok: false, why: "The Governor's House cannot be demolished" }; if (!bs.has(o.id)) { bs.add(o.id); b += BASE.bulldoze * o.w * o.d + (o.homes + o.jobs) * 0.6; } k++; } else if (w.road[i] || w.line[i] || w.zone[i] || w.tree[i]) { b += w.road[i] ? BASE.bulldoze : 1; k++; } }
        if (!k) return { ok: false, why: 'Nothing to clear' }; const r = this.pay(b, dry); if (!r.ok || dry) return { ...r, n: k }; let left = 0; for (const id of bs) { const o = w.b[id]!; left += wreck(w, o); } for (const i of c.tiles) { if (w.road[i]) w.road[i] = 0; w.line[i] = 0; w.zone[i] = 0; w.tree[i] = 0; w.traf[i] = 0; } w.zoneList = null; w.netDirty = true; w.touch('road', 'zone', 'tree', 'line', 'bld'); void left; return { ...r, n: k };
      }
      case 'civic': {
        const d = CIVIC_BY_KEY[c.key]; if (!d) return { ok: false, why: 'Unknown building' }; if (yearF(w.day) < d.from) return { ok: false, why: `Available from ${d.from}` }; if (d.minPop && n.pop < d.minPop) return { ok: false, why: `Needs ${d.minPop.toLocaleString('en-US')} residents` }; if (d.unique && w.b.some((b) => b && b.key === d.key)) return { ok: false, why: 'Only one may stand' };
        const k = canCivic(w, d, c.x, c.y, c.rot); if (!k.ok) return { ok: false, why: k.why }; const r = this.pay(d.cost, dry); if (!r.ok || dry) return r; this.placeCivic(d, c.x, c.y, c.rot, false); return r;
      }
      case 'tax': n.tax[c.key] = clamp(c.v, 0, TAX_MAX[c.key]); return { ok: true };
      case 'fund': n.fund[c.key] = clamp(c.v, 0.4, 1.5); return { ok: true };
      case 'borrow': { const room = this.room(), v = Math.min(c.v, room); if (v <= 0) return { ok: false, why: w.flags.noCredit > w.day ? 'No lender has forgotten the default' : 'Lenders refuse: the debt is too large for this economy' }; if (!dry) { n.debt += v; this.give(v); } return { ok: true, cost: v }; }
      case 'repay': { const v = Math.min(c.v, n.debt, n.treasury); if (v <= 0) return { ok: false, why: n.debt > 0 ? 'The treasury is empty' : 'There is no debt to repay' }; if (!dry) { n.debt -= v; n.treasury -= v; n.foreign += v; } return { ok: true, cost: v }; }
      case 'decide': { const D = w.decision as Decision | undefined; if (!D) return { ok: false, why: 'Nothing to decide' }; const o = D.options[c.k]; if (!o) return { ok: false, why: 'Unknown choice' }; if (o.effect) { this.settle(o.effect); w.flags.relief = (w.flags.relief ?? 0) + o.relief; w.decision = undefined; return { ok: true, cost: 0 }; } n.treasury -= o.cost; n.dividend += o.cost; w.flags.relief = (w.flags.relief ?? 0) + o.relief; w.decision = undefined; w.flags.decide = 0; post(w, 'nation', o.relief > 4 ? 'GOVERNMENT PLEDGES FULL RELIEF' : o.relief > 0 ? 'SHELTERS OPEN FOR STORM VICTIMS' : 'NO PUBLIC MONEY FOR STORM VICTIMS', o.relief > 4 ? 'Every family that lost a home will be paid from the treasury. Approval should follow the money.' : o.relief > 0 ? 'Cots and kitchens have been set up. Rebuilding will be left to owners.' : 'Parish halls are taking in who they can. Anger is not hard to find.', 6); return { ok: true, cost: o.cost }; }
    }
  }
  room(): number { return this.w.flags.noCredit > this.w.day ? 0 : Math.max(0, this.gdpYear() * 1.1 - this.w.nat.debt); }
  gdpYear(): number { const h = this.w.nat.gdpHist; return h.length ? h.reduce((a, b) => a + b, 0) / h.length * 12 : 2000 * costIndex(this.w.cfg.startYear); }
  placeCivic(d: CivicDef, x: number, y: number, rot: number, done: boolean): Building {
    const w = this.w, yr = yearF(w.day); for (let yy = y; yy < y + d.d; yy++) for (let xx = x; xx < x + d.w; xx++) { w.zone[w.i(xx, yy)] = 0; w.line[w.i(xx, yy)] = 0; }
    const b = w.addBuilding({ kind: 'civic', key: d.key, sprite: d.sprite(yr, rot), x, y, w: d.w, d: d.d, z: 0, rot, zone: 0, level: 0, era: 0, built: w.day, state: done ? BState.ACTIVE : BState.BUILDING, progress: done ? 1 : 0, days: d.days, homes: 0, hh: 0, people: 0, jobs: d.jobs ?? d.staff, workers: 0, want: d.jobs ?? d.staff, fire: 0, sector: d.sector ?? 'gov', cash: 0, rev: 0, costs: 0, profit: 0, util: 0.8, out: 0, name: d.name, powered: 0, watered: 0, comp: -1, bad: 0, cond: 100 });
    if (d.place === 'coast' && d.w > 1) { for (let vy = y; vy <= y + d.d; vy++) for (let vx = x; vx <= x + d.w; vx++) { const k = vy * (w.N + 1) + vx; if (w.h[k] > 0.08) w.h[k] = Math.fround(0.08); } b.z = 0; } else b.z = gradePad(w, x, y, d.w, d.d);
    if (done && d.jobs) openFirm(w, b); w.zoneList = null; w.touch('zone', 'line', 'h'); return b;
  }

  // ------------------------------------------------------------------ reports
  inspect(x: number, y: number): any {
    const w = this.w, i = w.i(x, y), b = w.at(x, y), n = w.nat, f = { land: w.lv[i], pollution: w.pol[i], crime: w.crime[i], fertility: w.fert[i], ore: w.ore[i], height: midH(w, x, y), traffic: w.traf[i], edu: w.edu[i], health: w.health[i], police: w.police[i], fire: w.fire[i], park: w.park[i], power: w.pw[i], water: w.wt[i] };
    if (!b) { const z = w.zone[i], notes: string[] = []; if (z) { if (!nearRoad(w, x, y, 1, 1, 2)) notes.push('No road within two tiles'); else { let c = -1; for (let yy = y - 2; yy <= y + 2; yy++) for (let xx = x - 2; xx <= x + 2; xx++) { const v = w.net[w.i(clamp(xx, 0, w.N - 1), clamp(yy, 0, w.N - 1))]; if (v >= 0) c = v; } if (!netHasPort(w, c)) notes.push('This road does not lead to a harbor'); } if (n.demand[z] < 0.05) notes.push(...n.demandWhy[z]); if (!notes.length) notes.push('Waiting for a developer'); if (z === Z.A && w.fert[i] < 40) notes.push('The soil is too poor for crops'); } return { kind: 'tile', x, y, zone: ZONE_NAMES[z], z, terrain: w.terrain[i], water: w.water[i], road: w.road[i], tree: w.tree[i], notes, f }; }
    const u = useOf(w, b), s = supplyOf(w, b), c = CIVIC_BY_KEY[b.key], notes: string[] = [], hh: any[] = [];
    if (b.state === BState.BUILDING) notes.push(`Under construction, ${Math.round(b.progress * 100)}% complete`); if (b.state === BState.ABANDONED) notes.push('The last business here failed. A new one may move in when demand returns.'); if (b.cond < 100) notes.push('On fire'); if (b.comp < 0) notes.push('Not connected to a road'); else if (!netHasPort(w, b.comp)) notes.push('This road network has no harbor');
    if (b.kind === 'grow' && heritage(b) && eraOf(yearF(w.day)) > b.era && w.day - b.built > 365 * 32) notes.push('A protected historic building'); if (b.state === BState.ACTIVE) { if (!b.watered && u.w > 0) notes.push('No water supply'); if (!b.powered && u.p > 0 && powerNeed(yearF(w.day)) > 0.1) notes.push('No electricity'); if (b.kind === 'grow' && b.zone !== Z.A) { const L = plotLevel(w, i, b.zone); if (L.why) notes.push(L.why[0].toUpperCase() + L.why.slice(1)); } if (b.jobs && b.workers < b.want * 0.6) notes.push('Struggling to find workers'); if (b.sector !== 'gov' && b.jobs && b.profit < 0) notes.push('Losing money'); }
    if (b.homes) for (let k = 0; k < w.hh.n && hh.length < 6; k++) if (w.hh.home[k] === b.id) { const H = w.hh, j = H.w1[k] >= 0 ? w.b[H.w1[k]] : null; hh.push({ name: surname(H.uid[k]), adults: H.adults[k], kids: H.kids[k], elders: H.elders[k], age: H.age[k], edu: H.edu[k], hap: H.hap[k], health: H.hea[k], inc: H.inc[k], sav: H.sav[k], food: H.food[k], work: j ? j.name || c?.name || SECTOR_NAMES[j.sector] : H.lf[k] ? 'Looking for work' : 'Retired' }); }
    return { kind: 'building', id: b.id, x: b.x, y: b.y, w: b.w, d: b.d, sprite: b.sprite, title: b.kind === 'civic' ? c.name : b.name || (b.homes ? ['', 'Homes', 'Apartments', 'Residential tower'][b.level] : 'Building'), sub: b.kind === 'civic' ? '' : ZONE_NAMES[b.zone], sector: b.sector, sectorName: SECTOR_NAMES[b.sector], blurb: c?.blurb, state: b.state, progress: b.progress, built: fmtDate(b.built), year: dateOf(b.built).year, homes: b.homes, hh: b.hh, people: b.people, jobs: b.kind === 'civic' && !c.jobs ? c.staff : b.jobs, workers: b.workers, cash: b.cash, rev: b.rev, profit: b.profit, util: b.util, out: b.out, powered: b.powered, watered: b.watered, use: u, supply: s, trade: c?.trade ? n.tradeCap : 0, tradeUse: n.tradeUse, upkeep: c ? c.upkeep * costIndex(yearF(w.day)) + b.workers * n.wage * 1.05 : 0, notes, households: hh, f };
  }
  /** What needs attention, most urgent first. Every line is computed from current state. */
  advice(): { sev: 0 | 1 | 2; text: string; go: string }[] {
    const w = this.w, n = w.nat, y = yearF(w.day), a: { sev: 0 | 1 | 2; text: string; go: string }[] = [], un = n.lf ? 1 - n.employed / n.lf : 0, add = (sev: 0 | 1 | 2, text: string, go: string) => a.push({ sev, text, go }); let empty = [0, 0, 0, 0, 0, 0], dryB = 0, dark = 0, off = 0; for (let i = 0; i < w.zone.length; i++) if (w.zone[i] && !w.bld[i]) empty[w.zone[i]]++;
    for (const b of w.b) if (b && b.state === BState.ACTIVE) { if (!b.watered && b.people + b.workers > 0) dryB++; if (!b.powered && b.people + b.workers > 0) dark++; if (b.comp < 0) off++; }
    if (n.frozen) add(2, 'The treasury is empty and lenders have stopped. Raise taxes or cut funding.', 'economy'); else if (n.treasury < 0) add(2, 'The treasury is overdrawn.', 'economy'); else { const net = (Object.values(n.lastRevenue).reduce((p, q) => p + q, 0) - Object.values(n.lastSpending).reduce((p, q) => p + q, 0)); if (net < 0 && n.treasury < -net * 18 && n.pop > 50) add(1, 'At this rate the treasury will be empty within eighteen months.', 'economy'); }
    if (n.market.food.short > (n.market.food.dom + 1) * 0.03) add(2, 'Food is running short. Zone farmland, add a fishing wharf or expand the harbor.', 'build:zone:4');
    if (n.waterS.need > n.waterS.cap) add(n.pop > 200 ? 2 : 1, n.waterS.cap ? 'Water demand is higher than supply.' : 'There is no water supply. Build a public well beside a road.', 'build:utilities'); else if (dryB > 3) add(1, `${dryB} buildings have no water. Connect their roads to your supply.`, 'overlay:water');
    if (powerNeed(y) > 0.1) { if (!n.power.cap) add(n.pop > 300 ? 2 : 1, 'The city has no electricity. Build a power station.', 'build:utilities'); else if (n.power.need > n.power.cap) add(2, 'Electricity demand is higher than supply.', 'build:utilities'); else if (dark > 3) add(1, `${dark} buildings have no electricity. Connect their network to a power station.`, 'overlay:power'); }
    if (n.demand[1] > 0.2 && empty[1] < 6) add(1, 'People want homes but there is no free residential land.', 'build:zone:1'); if (n.demand[2] > 0.25 && empty[2] < 3) add(1, 'Shoppers have money and nowhere to spend it. Zone commercial land.', 'build:zone:2'); if (n.demand[3] > 0.25 && empty[3] < 4) add(1, 'Investors are looking for industrial land.', 'build:zone:3'); if (n.demand[4] > 0.3 && empty[4] < 6) add(1, 'Growers are looking for farmland.', 'build:zone:4');
    if (un > 0.12 && n.pop > 80) add(1, `${Math.round(un * 100)}% of workers have no job. Zone industry or commerce, or lower corporate tax.`, 'build:zone:3'); if (n.tradeCap && n.tradeUse > n.tradeCap * 0.95) add(1, 'The harbor is at capacity. Trade is being turned away.', 'build:transport'); if (!n.tradeCap) add(2, 'No working harbor. Nobody can arrive and nothing can be traded.', 'build:transport');
    const big = n.pop > 350, cov = (k: 'school' | 'health' | 'safety' | 'air' | 'parks' | 'food' | 'tax' | 'work') => n.factors.find((f) => f.key === k)?.v ?? 0; if (big && cov('school') < -0.6) add(0, 'Too many children live out of reach of a school.', 'overlay:edu'); if (big && cov('health') < -0.6) add(0, 'Many homes are far from a clinic.', 'overlay:health'); if (n.crime > 20) add(1, 'Crime is hurting the crowded districts.', 'overlay:crime'); if (cov('air') < -2.2) add(0, 'Smoke is drifting over homes. Keep industry downwind, or plant parks.', 'overlay:pol'); if (cov('tax') < -4) add(0, 'Taxes are the loudest complaint in the street.', 'economy'); if (off) add(0, `${off} buildings are cut off from the road.`, 'overlay:traffic');
    return a.sort((p, q) => q.sev - p.sev).slice(0, 7);
  }
  /** Compact numbers for the interface. */
  stats(): any {
    const w = this.w, n = w.nat, un = n.lf ? (1 - n.employed / n.lf) * 100 : 0, seg: Record<string, [number, number, number]> = {}; let sites = 0, aband = 0; const byEdu = [0, 0, 0, 0], ages = [n.kids, n.pop - n.kids - n.elders, n.elders];
    for (const b of w.b) if (b) { if (b.state === BState.BUILDING) sites++; if (b.state === BState.ABANDONED) aband++; if (b.jobs && b.state === BState.ACTIVE) { const s = (seg[b.sector] ??= [0, 0, 0]); s[0]++; s[1] += b.workers; s[2] += b.profit; } } const H = w.hh; let q1 = 0, q5 = 0; if (H.n > 20) { const a = Array.from(H.inc.subarray(0, H.n)).sort((p, q) => p - q), k = Math.floor(H.n / 5); for (let i = 0; i < k; i++) { q1 += Math.max(0, a[i]); q5 += a[H.n - 1 - i]; } } for (let i = 0; i < H.n; i++) byEdu[H.edu[i] < 60 ? 0 : H.edu[i] < 120 ? 1 : H.edu[i] < 180 ? 2 : 3] += H.adults[i];
    return { day: w.day, treasury: n.treasury, debt: n.debt, credit: n.credit, rate: n.rate, room: this.room(), frozen: n.frozen, pop: n.pop, hh: n.hh, homes: n.homes, gdp: this.gdpYear(), gdpParts: n.gdpParts, unemployment: un, inflation: w.flags.inflation ?? 0, approval: n.approval, stability: n.stability, happiness: n.happiness, factors: n.factors, appeal: n.appeal, appealWhy: n.appealWhy, wage: n.wage, tax: { ...n.tax }, fund: { ...n.fund }, rev: n.lastRevenue, exp: n.lastSpending, yRev: n.revenue, yExp: n.spending, yearRevenue: n.yearRevenue, yearSpending: n.yearSpending, demand: n.demand.slice(), demandWhy: n.demandWhy, power: n.power, water: n.waterS, trade: { cap: n.tradeCap, use: n.tradeUse }, market: n.market, svc: n.svc, crime: n.crime, pollution: n.pollution, edu: n.eduIndex, health: n.healthIndex, kids: n.kids, elders: n.elders, births: n.births, deaths: n.deaths, arrivals: n.arrivals, departures: n.departures, lf: n.lf, employed: n.employed, vac: n.vac, tourists: n.tourists, tourismAppeal: n.tourismAppeal, sectors: seg, sites, aband, ages, byEdu, gap: q1 > 0 ? q5 / q1 : 0, weather: w.weather, advice: this.advice(), decision: w.decision ?? null, fires: w.b.reduce((k, b) => k + (b && b.cond < 100 ? 1 : 0), 0), recession: (w.flags.recession ?? 0) > w.day };
  }
}
function canZoneWhy(w: World, t: number[]): string { for (const i of t) { const k = canZone(w, i % w.N, (i / w.N) | 0); if (!k.ok && k.why !== 'Built' && k.why !== 'Road') return k.why; } return 'Nothing to zone here'; }
export { newHousehold, BState, CIVIC, MONTHS, bestRot, hash2, lerp }; export type { Factor };
