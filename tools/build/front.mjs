/**
 * GitHub Pages can publish this repository from its root or from docs/, and it is one easily missed menu.
 * So the build also writes the two pages at the root, pointing at the same files inside docs/. Either choice works.
 */
export const fronts = ['index.html', 'play/index.html'];
export function front(page, html) { const up = '../'.repeat(page.split('/').length - 1) || './'; return html.replace(/((?:src|srcset|href)=")(\.\.?\/)((?:art|assets|sprites)\/)/g, (_, a, _b, c) => `${a}${up}docs/${c}`); }
