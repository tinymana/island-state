import { CIVIC_BY_KEY } from './catalog';
import { CLIMATES, costIndex, eraOf } from './config';
import { clamp, hash2, lerp } from './rng';
import { dateOf, yearF } from './calendar';
import { evict, removeHousehold } from './population';
import { closeFirm, rebuildZoneList } from './growth';
import { distance } from './worldgen';
import { BState, type Building, type NewsItem, type World } from './world';

export interface Decision { id: string; title: string; body: string; options: { label: string; note: string; cost: number; relief: number; effect?: 'restructure' | 'default' }[] }

export function post(w: World, sec: NewsItem['sec'], head: string, body: string, weight: number, x?: number, y?: number): void {
  w.news.push({ id: w.nextNews++, day: w.day, sec, head, body, w: weight, x, y }); w.touch('news');
  if (w.news.length > 2600) { const cut = w.day - 365 * 8; const keep = w.news.filter((q) => q.day > cut || q.w >= 5); w.news = keep.length < w.news.length ? keep : w.news.slice(400); }
}
const NAMES = ['Adela', 'Bruno', 'Celeste', 'Dorian', 'Estela', 'Felix', 'Greta', 'Hector', 'Ines', 'Jonas', 'Katia', 'Leandro', 'Marisol', 'Nestor', 'Olivia', 'Pascal', 'Rosa', 'Silvio', 'Teresa', 'Ulises', 'Vera', 'Wendel'];
const FREQ = { off: 0, rare: 0.05, normal: 0.13, frequent: 0.34 };

export function weatherDay(w: World): void {
  const W = w.weather, cl = CLIMATES[w.cfg.climate], d = dateOf(w.day), wetSeason = d.month >= 4 && d.month <= 10 ? 1.3 : 0.65, r = w.rng;
  const tgt = W.kind === 'clear' ? 0.22 : W.kind === 'cloudy' ? 0.5 : 1; W.wet = lerp(W.wet, tgt, 0.02);
  if (W.kind === 'hurricane') { const k = clamp(1 - (W.until - w.day) / 5, 0, 1); W.x = w.N * (1.15 - k * 1.3); W.y = w.N * (0.75 - k * 0.5); if (W.until - w.day === 2) strike(w); }
  if (w.day < W.until) return;
  const f = FREQ[w.cfg.disasters] * cl.storms; if (d.month >= 5 && d.month <= 10 && w.day - (w.flags.lastHur ?? -999) > 200 && r.chance(f / 45)) {
    W.kind = 'hurricane'; W.until = w.day + 5; W.name = NAMES[Math.floor(hash2(d.year, d.month, 4) * NAMES.length)]; w.flags.lastHur = w.day; w.touch('weather');
    post(w, 'front', `HURRICANE ${W.name.toUpperCase()} BEARS DOWN ON THE ISLANDS`, `Harbor masters have ordered small craft ashore. Families are boarding windows and carrying water uphill before ${W.name} makes landfall.`, 8); return; }
  const p = clamp(0.3 * cl.rain * wetSeason, 0.05, 0.72), q = r.next(); W.kind = q < p * 0.22 ? 'storm' : q < p ? 'rain' : q < p + 0.28 ? 'cloudy' : 'clear'; W.until = w.day + (W.kind === 'storm' ? 1 + r.int(2) : 2 + r.int(6)); w.touch('weather');
}
export function wreck(w: World, b: Building): number { const l = b.homes ? evict(w, b) : 0; for (let i = 0; i < w.hh.n; i++) { if (w.hh.w2[i] === b.id) w.hh.w2[i] = -1; if (w.hh.w1[i] === b.id) { w.hh.w1[i] = w.hh.w2[i]; w.hh.w2[i] = -1; } } closeFirm(w, b); w.clearBuilding(b); return l; }

function strike(w: World): void {
  const W = w.weather, ds = distance(w.N, (i) => w.water[i] === 1), power = w.rng.range(0.6, 1.4); let lost = 0, homeless = 0, hurt = 0, dead = 0, val = 0;
  for (const b of w.b.slice()) if (b && b.state !== BState.BUILDING) {
    const i = w.i(b.x, b.y), weak = b.kind === 'civic' ? 0.25 : [1.25, 0.85, 0.55, 0.35, 0.22][b.era] * (b.level === 1 ? 1.2 : 0.75), p = 0.07 * power * weak * (1.5 - clamp(ds[i] / 14, 0, 1)); if (!w.rng.chance(p)) continue;
    if (b.kind === 'civic') { b.state = BState.BUILDING; b.progress = 0.55; b.days = Math.max(20, CIVIC_BY_KEY[b.key].days); w.dirtyB.add(b.id); w.netDirty = true; hurt++; val += CIVIC_BY_KEY[b.key].cost * 0.3; }
    else { val += (b.homes * 42 + b.jobs * 26); homeless += b.people; for (let k = 0; k < b.people; k++) if (w.rng.chance(0.004)) dead++; wreck(w, b); lost++; }
  }
  for (let k = 0; k < w.N * w.N; k++) if (w.tree[k] && w.rng.chance(0.03 * power)) { w.tree[k] = 0; } w.touch('tree');
  killRandom(w, dead); const cost = Math.round(val * costIndex(yearF(w.day)) * 0.35 / 10) * 10;
  post(w, 'front', lost > 1 ? `${W.name.toUpperCase()} DESTROYS ${lost} BUILDINGS` : lost + hurt ? `${W.name.toUpperCase()} LEAVES DAMAGE BEHIND` : `${W.name.toUpperCase()} PASSES WITH LITTLE DAMAGE`, lost + hurt ? `The eye crossed the islands before dawn. ${lost === 0 ? 'No private building was lost' : lost === 1 ? 'One private building is gone' : `${lost} private buildings are gone`} and ${hurt === 0 ? 'every public work still stands' : hurt === 1 ? 'one public work is out of action' : `${hurt} public works are out of action`}. ${dead ? `${dead} ${dead === 1 ? 'person has' : 'people have'} died.` : 'No deaths have been reported.'}` : 'Sturdy building and good fortune spared the nation the worst.', 9);
  if (lost > 2 && homeless > 10) w.flags.decide = 1, w.decision = { id: 'relief', title: `After ${W.name}`, body: `${lost.toLocaleString('en-US')} buildings are lost and ${homeless.toLocaleString('en-US')} people need somewhere to sleep. What will the government do?`, options: [{ label: 'Full relief program', note: 'Pay families for what they lost. Approval rises.', cost, relief: 9 }, { label: 'Emergency shelter only', note: 'The essentials, nothing more.', cost: Math.round(cost * 0.35), relief: 2 }, { label: 'Leave it to the parishes', note: 'Costs nothing. People will remember.', cost: 0, relief: -10 }] } satisfies Decision;
}
export function killRandom(w: World, k: number): void { const H = w.hh; for (; k > 0 && H.n; k--) { const i = w.rng.int(H.n), b = w.b[H.home[i]]!; if (H.adults[i] > 1) H.adults[i]--; else if (H.elders[i]) H.elders[i]--; else if (H.kids[i]) H.kids[i]--; else continue; b.people--; w.nat.deaths++; if (!H.people(i)) removeHousehold(w, i); } }

export function fireDay(w: World): void {
  const r = w.rng, dry = 1.5 - w.weather.wet; let burning = 0;
  for (const b of w.b) if (b && b.cond < 100) {
    burning++; const cov = w.fire[w.i(b.x, b.y)] / 255, wetK = w.weather.kind === 'rain' || w.weather.kind === 'storm' || w.weather.kind === 'hurricane' ? 0.35 : 0;
    if (r.chance(0.12 + cov * 0.7 + wetK)) { b.cond = 100; w.dirtyB.add(b.id); continue; }
    b.cond -= 16 + r.int(18); if (b.cond <= 0) { const nm = b.name || (b.homes ? 'a home' : 'a building'); const ppl = b.people; if (b.kind === 'civic') { b.cond = 100; b.state = BState.BUILDING; b.progress = 0.3; w.dirtyB.add(b.id); w.netDirty = true; } else wreck(w, b); if (ppl > 20 || b.jobs > 30 || r.chance(0.3)) post(w, 'city', `FIRE CLAIMS ${nm.toUpperCase()}`, cov < 0.3 ? 'The nearest brigade was too far away to help. Neighbours fought the flames with buckets.' : 'Crews arrived quickly but the building could not be saved.', 3, b.x, b.y); continue; }
    if (r.chance(0.10 * (1 - cov) * dry)) { const x = b.x + r.int(b.w + 2) - 1, y = b.y + r.int(b.d + 2) - 1; if (x >= 0 && y >= 0 && x < w.N && y < w.N) { const o = w.at(x, y); if (o && o !== b && o.cond >= 100 && o.state !== BState.BUILDING) { o.cond = 92; w.dirtyB.add(o.id); } } } w.dirtyB.add(b.id);
  }
  if (w.cfg.disasters === 'off' || burning > 12) return; const k = { off: 0, rare: 0.4, normal: 1, frequent: 1.9 }[w.cfg.disasters], live = w.b.length; if (!live || !r.chance(live * 0.000022 * k * dry)) return;
  const b = w.b[r.int(live)]; if (!b || b.state !== BState.ACTIVE || b.sector === 'farm') return; const cov = w.fire[w.i(b.x, b.y)] / 255; if (r.chance(cov * 0.55)) return; b.cond = 90; w.dirtyB.add(b.id); void eraOf;
}
export function worldDay(w: World): void {
  const y = yearF(w.day); if (w.day % 30 === 7 && (w.flags.recession ?? 0) < w.day - 365 * 5 && w.rng.chance(1 / 95) && y > 1805) { w.flags.recession = w.day + 365 + w.rng.int(420); post(w, 'world', 'SLUMP IN FOREIGN MARKETS', 'Buyers overseas are cutting orders. Export prices, foreign visitors and credit will all suffer until confidence returns.', 7); }
  if (w.flags.recession === w.day) post(w, 'world', 'FOREIGN MARKETS RECOVER', 'Orders are arriving again at the harbor and lenders have eased their terms.', 6);
}
export { rebuildZoneList };
