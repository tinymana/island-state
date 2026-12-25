import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain module
import { stamp } from '../tools/build/stamp.mjs';
const root = resolve(__dirname, '..'), docs = join(root, 'docs');
/** GitHub Pages can serve either folder. Both have to work. */
describe.each([['the docs folder', docs], ['the repository root', root]])('the published site, served from %s', (_, base) => {
  it.each(['index.html', 'play/index.html'])('%s links only to finished files, by relative path', (page) => {
    const h = readFileSync(join(base, page), 'utf8'), at = join(base, page, '..'), refs = [...h.matchAll(/(?:src|srcset|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|#|data:|mailto:)/.test(u)); expect(refs.length).toBeGreaterThan(2);
    expect(refs.some((u) => /assets\/.*\.js$/.test(u))).toBe(true); for (const u of refs) { expect(u.startsWith('/'), u).toBe(false); expect(u, 'browsers cannot run source files').not.toMatch(/\.tsx?$/); const p = join(at, u); expect(existsSync(u.endsWith('/') ? join(p, 'index.html') : p), `${page} → ${u}`).toBe(true); }
  });
  it('skips the Jekyll step', () => expect(existsSync(join(base, '.nojekyll'))).toBe(true));
});
it('the build matches the current source (run npm run build if this fails)', () => { expect(readFileSync(join(docs, 'source.txt'), 'utf8').trim()).toBe(stamp(root)); expect(readdirSync(join(docs, 'sprites'))).toContain('atlas.json'); });
