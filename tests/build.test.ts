import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain module
import { stamp } from '../tools/build/stamp.mjs';
const root = resolve(__dirname, '..'), docs = join(root, 'docs');
describe('the published site', () => {
  it('was built from the current source (run npm run build if this fails)', () => { expect(readFileSync(join(docs, 'source.txt'), 'utf8').trim()).toBe(stamp(root)); });
  it('links only to files that exist, by relative path', () => {
    for (const page of ['index.html', 'play/index.html']) { const h = readFileSync(join(docs, page), 'utf8'), at = join(docs, page, '..'); const refs = [...h.matchAll(/(?:src|srcset|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|#|data:|mailto:)/.test(u)); expect(refs.length).toBeGreaterThan(2); for (const u of refs) { expect(u.startsWith('/'), u).toBe(false); const p = join(at, u); expect(existsSync(u.endsWith('/') ? join(p, 'index.html') : p), `${page} → ${u}`).toBe(true); } }
    expect(existsSync(join(docs, '.nojekyll'))).toBe(true); expect(readdirSync(join(docs, 'sprites'))).toContain('atlas.json');
  });
});
