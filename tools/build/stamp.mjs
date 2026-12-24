/** One fingerprint for everything that goes into the built site, so a stale docs/ folder is caught by the tests. */
import { createHash } from 'node:crypto'; import { readdirSync, readFileSync, statSync } from 'node:fs'; import { join } from 'node:path';
const walk = (d) => readdirSync(d).sort().flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
export function stamp(root) { const h = createHash('sha256'); for (const p of [join(root, 'index.html'), ...['play', 'public', 'src'].flatMap((d) => walk(join(root, d)))]) { h.update(p.slice(root.length + 1).replaceAll('\\', '/')); h.update(/\.(webp|png)$/.test(p) ? readFileSync(p) : readFileSync(p, 'utf8').replaceAll('\r\n', '\n')); } return h.digest('hex').slice(0, 16); }
