import sys, glob, json, os
from PIL import Image, ImageDraw
raw, out = sys.argv[1], sys.argv[2]; pre = sys.argv[3:]; night = '--night' in pre; pre = [p for p in pre if p != '--night']
W = 1900; x = y = 0; rowh = 0; items = []
for f in sorted(glob.glob(raw + '/*_d.png')):
    n = os.path.basename(f)[:-6]
    if pre and not any(n.startswith(p) for p in pre): continue
    im = Image.open(f).convert('RGBA'); m = json.load(open(f'{raw}/{n}.json')); c = Image.new('RGBA', im.size, (104, 142, 62, 255))
    sp = f'{raw}/{n}_s.png'
    if os.path.exists(sp):
        s = Image.open(sp).convert('RGBA'); s = s.resize((s.width * 2, s.height * 2)); big = Image.new('RGBA', (max(im.width, s.width), im.height), (104, 142, 62, 255)); 
        big.alpha_composite(s.crop((0, 0, min(s.width, big.width), min(s.height, big.height))), (0, max(0, int(m['sframe'][1] - m['frame'][1])))); c = big
    if night and os.path.exists(f'{raw}/{n}_n.png'):
        import numpy as np
        c.alpha_composite(im); nn = Image.open(f'{raw}/{n}_n.png').convert('RGBA').resize(im.size); A = np.asarray(c.convert('RGB')).astype(float)[:, :im.width] * (.22, .27, .45) + np.asarray(nn.convert('RGB')).astype(float); c = Image.fromarray(A.clip(0, 255).astype('uint8')).convert('RGBA')
    else: c.alpha_composite(im)
    items.append((n, c))
H = 0; pos = []
for n, c in items:
    if x + c.width > W: x = 0; y += rowh; rowh = 0
    pos.append((x, y)); x += c.width; rowh = max(rowh, c.height)
S = Image.new('RGB', (W, y + rowh), (104, 142, 62)); d = ImageDraw.Draw(S)
for (n, c), p in zip(items, pos): S.paste(c.convert('RGB'), p); d.text((p[0] + 4, p[1] + 2), n, fill='white')
S.save(out)
