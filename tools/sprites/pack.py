"""python3 pack.py <raw dir> <out dir>   Crops, packs and writes the day, night and shadow atlases."""
import sys, os, json, glob
import numpy as np
from PIL import Image
raw, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True); PAGE = 4096; PAD = 4

def shelf(items, W):
    """items: (key, w, h). Shelf packing, tallest first. Returns positions and height per page."""
    pages = []; pos = {}
    for k, w, h in sorted(items, key=lambda t: (-t[2], -t[1])):
        w += PAD * 2; h += PAD * 2; done = False
        for pi, p in enumerate(pages):
            for s in p['s']:
                if s['h'] >= h and s['x'] + w <= W and h > s['h'] * .55: pos[k] = (pi, s['x'] + PAD, s['y'] + PAD); s['x'] += w; done = True; break
            if done: break
            if p['y'] + h <= W: p['s'].append({'y': p['y'], 'h': h, 'x': w}); pos[k] = (pi, PAD, p['y'] + PAD); p['y'] += h; done = True; break
        if not done: pages.append({'s': [{'y': 0, 'h': h, 'x': w}], 'y': h}); pos[k] = (len(pages) - 1, PAD, PAD)
    return pos, [p['y'] for p in pages]

def crop(im, thr=3):
    a = np.asarray(im)[..., 3] > thr; ys, xs = np.where(a.any(1))[0], np.where(a.any(0))[0]
    return None if len(ys) == 0 else (int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1)

day, night, shad, meta = {}, {}, {}, {}
for f in sorted(glob.glob(raw + '/*_d.png')):
    n = os.path.basename(f)[:-6]; m = json.load(open(f'{raw}/{n}.json')); im = Image.open(f).convert('RGBA'); c = crop(im)
    if not c: print('empty', n); continue
    day[n] = im.crop(c); e = {'w': m.get('w', 0), 'd': m.get('d', 0), 'o': [round(m['frame'][0] + c[0], 1), round(m['frame'][1] + c[1], 1)]}
    if m.get('night'):
        ni = Image.open(f'{raw}/{n}_n.png').convert('RGB'); x0, y0, x1, y1 = c[0] // 2, c[1] // 2, (c[2] + 1) // 2, (c[3] + 1) // 2; ni = ni.crop((x0, y0, x1, y1))
        if np.asarray(ni).max() > 14: night[n] = ni; e['no'] = [m['frame'][0] + x0 * 2, m['frame'][1] + y0 * 2]
    sp = f'{raw}/{n}_s.png'
    if os.path.exists(sp):
        s = Image.open(sp).convert('RGBA'); a = np.asarray(s)[..., 3].astype(np.float32); a = np.clip((a - 10) * 1.06, 0, 255).astype(np.uint8); ys, xs = np.where((a > 4).any(1))[0], np.where((a > 4).any(0))[0]
        if len(ys): x0, y0, x1, y1 = int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1; shad[n] = Image.fromarray(a[y0:y1, x0:x1]); e['so'] = [m['sframe'][0] + x0 * 2, m['sframe'][1] + y0 * 2]
    meta[n] = e
def write(d, name, mode, bg, key, q):
    pos, hs = shelf([(k, v.width, v.height) for k, v in d.items()], PAGE); files = []
    for pi, h in enumerate(hs):
        H = PAGE if h > PAGE // 2 else PAGE // 2 if h > PAGE // 4 else PAGE // 4; A = Image.new(mode, (PAGE, H), bg)
        for k, (p, x, y) in pos.items():
            if p == pi: A.paste(d[k], (x, y)); meta[k][key] = [p, x, y, d[k].width, d[k].height]
        if mode == 'RGBA':   # bleed colour under transparent edges so filtering never picks up black
            a = np.asarray(A).copy(); import cv2; rgb = a[..., :3].astype(np.float32); al = (a[..., 3:4] / 255.).astype(np.float32); acc = rgb * al; w = al.copy(); b = cv2.GaussianBlur(acc, (0, 0), 3); bw = cv2.GaussianBlur(w, (0, 0), 3)[..., None]; fill = b / np.maximum(bw, 1e-4); a[..., :3] = np.where(a[..., 3:4] < 8, np.clip(fill, 0, 255), a[..., :3]); A = Image.fromarray(a)
        fn = f'{name}{pi}.webp'; A.save(f'{out}/{fn}', quality=q, method=5, alpha_quality=92, exact=True); files.append([fn, PAGE, H]); print(fn, A.size, os.path.getsize(f'{out}/{fn}') // 1024, 'KB')
    return files
pages = {'day': write(day, 'day', 'RGBA', (0, 0, 0, 0), 'a', 86), 'night': write(night, 'night', 'RGB', (0, 0, 0), 'n', 80), 'shadow': write(shad, 'shadow', 'L', 0, 's', 80)}
json.dump({'pages': pages, 'sprites': meta}, open(out + '/atlas.json', 'w'), separators=(',', ':')); print(len(meta), 'sprites', os.path.getsize(out + '/atlas.json') // 1024, 'KB json')
