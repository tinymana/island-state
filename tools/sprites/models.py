"""All Island State models. Each function returns (Mesh, w, d, H)."""
import math, random
from kit import *

FH = .17   # storey height in tiles


def pan(m, f, x, y, w, d, u0, u1, z0, z1, dep, mat):
    """Panel on a visible wall. f='Y' faces down-left, f='X' faces down-right."""
    if f == 'Y': m.box(x + u0, y + d, z0, u1 - u0, dep, z1 - z0, mat, bottom=True)
    else: m.box(x + w, y + u0, z0, dep, u1 - u0, z1 - z0, mat, bottom=True)


def glass(rng, lit=.55, kind='g'):
    if rng.random() > lit: return kind + 'Off' + (rng.choice(['', '2', '3']) if kind == 'c' else '')
    if kind == 't': return 'tCool'
    return kind + ('Warm' if rng.random() < .75 else 'Cool')


def wins(m, rng, x, y, z, w, d, floors, fh=FH, ww=.055, wh=.085, pitch=.13, lit=.55, trim='trim', shutter=None, balcony=0, skip0=False, faces='YX', sill=True, kind='g', arch=False):
    for f in faces:
        ln = w if f == 'Y' else d; n = max(1, int((ln - .03) / pitch)); off = (ln - n * pitch) / 2
        for fl in range(1 if skip0 else 0, floors):
            zb = z + fl * fh + fh * .30
            for i in range(n):
                c = off + (i + .5) * pitch; a, b = c - ww / 2, c + ww / 2
                bal = fl > 0 and rng.random() < balcony
                zb2 = zb - (.035 if bal else 0)
                if trim: pan(m, f, x, y, w, d, a - .009, b + .009, zb2 - .008, zb + wh + .012, .005, trim)
                pan(m, f, x, y, w, d, a, b, zb2, zb + wh, .008, glass(rng, lit, kind))
                if shutter:
                    pan(m, f, x, y, w, d, a - .03, a - .007, zb2, zb + wh, .012, shutter); pan(m, f, x, y, w, d, b + .007, b + .03, zb2, zb + wh, .012, shutter)
                elif sill: pan(m, f, x, y, w, d, a - .014, b + .014, zb - .014, zb - .003, .016, trim or 'trim')
                if bal:
                    pan(m, f, x, y, w, d, a - .035, b + .035, zb2 - .02, zb2 - .006, .06, 'trim')
                    for k in range(5):
                        u = a - .03 + (b - a + .06) * k / 4
                        if f == 'Y': m.box(x + u - .002, y + d + .054, zb2 - .006, .004, .004, .045, 'iron')
                        else: m.box(x + w + .054, y + u - .002, zb2 - .006, .004, .004, .045, 'iron')
                    if f == 'Y': m.box(x + a - .035, y + d + .052, zb2 + .037, b - a + .07, .007, .007, 'iron')
                    else: m.box(x + w + .052, y + a - .035, zb2 + .037, .007, b - a + .07, .007, 'iron')


def door(m, f, x, y, w, d, u, z=0, dw=.07, dh=.125, mat='door', frame_='trim'):
    pan(m, f, x, y, w, d, u - dw / 2 - .012, u + dw / 2 + .012, z, z + dh + .014, .007, frame_); pan(m, f, x, y, w, d, u - dw / 2, u + dw / 2, z, z + dh, .011, mat)


def awning(m, f, x, y, w, d, u0, u1, z, out=.09, drop=.045, mats=('awnR', 'awnW'), n=None):
    n = n or max(2, int((u1 - u0) / .035))
    for i in range(n):
        a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n; k = mats[i % len(mats)]
        if f == 'Y': p = [(x + a, y + d, z), (x + b, y + d, z), (x + b, y + d + out, z - drop), (x + a, y + d + out, z - drop)]; q = [p[3], p[2], (x + b, y + d + out, z - drop - .015), (x + a, y + d + out, z - drop - .015)]
        else: p = [(x + w, y + a, z), (x + w, y + b, z), (x + w + out, y + b, z - drop), (x + w + out, y + a, z - drop)]; q = [p[3], p[2], (x + w + out, y + b, z - drop - .015), (x + w + out, y + a, z - drop - .015)]
        m.face(p, k); m.face(q, k)


def shopfront(m, rng, f, x, y, w, d, z=0, h=.115, sign=None, aw=None):
    ln = w if f == 'Y' else d; n = max(1, int(ln / .2)); s = ln / n
    for i in range(n):
        pan(m, f, x, y, w, d, i * s + .018, (i + 1) * s - .018, z + .02, z + h, .008, 'gWarm')
        if i == n // 2: door(m, f, x, y, w, d, (i + .5) * s, z, .05, h - .01, 'door', 'trim')
    if aw: awning(m, f, x, y, w, d, .02, ln - .02, z + h + .035, mats=aw)
    if sign: pan(m, f, x, y, w, d, ln * .2, ln * .8, z + h + .045, z + h + .08, .012, sign)


def flatroof(m, rng, x, y, z, w, d, wall='trim', deck='roofgrey', par=.035, stuff=True, solar=False, garden=False):
    t = .022; m.box(x + .004, y + .004, z - .01, w - .008, d - .008, .022, deck); z += .012
    for a in ((x - .008, y - .008, w + .016, t), (x - .008, y + d - t + .008, w + .016, t), (x - .008, y, t, d), (x + w - t + .008, y, t, d)): m.box(a[0], a[1], z - .012, a[2], a[3], par + .012, wall)
    if solar:
        for i in range(int((w - .12) / .13)):
            for j in range(int((d - .12) / .11)):
                if rng.random() < .8:
                    a, b = x + .07 + i * .13, y + .07 + j * .11; m.face([(a, b, z + .045), (a + .11, b, z + .045), (a + .11, b + .08, z + .015), (a, b + .08, z + .015)], 'solar')
        return
    if garden:
        m.box(x + .03, y + .03, z, w - .06, d - .06, .014, 'lawn')
        for _ in range(int(w * d * 42) + 2): shrub(m, x + rng.uniform(.07, w - .07), y + rng.uniform(.07, d - .07), rng.uniform(.035, .06), rng, z=z + .01, n=34)
        return
    if stuff:
        for _ in range(max(1, int(w * d * 7))):
            a, b, c = rng.uniform(.06, .13), rng.uniform(.06, .11), rng.uniform(.03, .07)
            if w > a + .12 and d > b + .12: m.box(x + rng.uniform(.05, w - a - .05), y + rng.uniform(.05, d - b - .05), z, a, b, c, rng.choice(['steel', 'concrete', 'roofgrey', 'trim']))


def fence(m, x0, y0, x1, y1, mat='trim', h=.05, gap=None):
    L = math.hypot(x1 - x0, y1 - y0); n = max(2, int(L / .05))
    for i in range(n + 1):
        t = i / n
        if gap and gap[0] < t < gap[1]: continue
        m.box(x0 + (x1 - x0) * t - .004, y0 + (y1 - y0) * t - .004, 0, .008, .008, h, mat)
        if i < n and not (gap and gap[0] < t + 1 / n < gap[1]): m.beam((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, h * .75), (x0 + (x1 - x0) * (t + 1 / n), y0 + (y1 - y0) * (t + 1 / n), h * .75), .008, mat)


def lampost(m, x, y, h=.17):
    m.box(x - .005, y - .005, 0, .01, .01, h, 'iron'); m.box(x - .013, y - .013, h, .026, .026, .028, 'lamp'); m.box(x - .016, y - .016, h + .028, .032, .032, .006, 'iron')


def chimney(m, x, y, z, h, w=.045, mt='stone'): m.box(x, y, z, w, w, h, mt); m.box(x - .006, y - .006, z + h, w + .012, w + .012, .012, 'trim')


def stack(m, x, y, z, r, h, mt='brick', band=None):
    m.cyl(x, y, z, r, h, mt, 16, r * .72, 'black'); m.cyl(x, y, z + h - .03, r * .82, .035, 'brickdk' if mt == 'brick' else 'trim', 16, cap='black')
    if band:
        for k in range(3): m.cyl(x, y, z + h * (.62 + k * .13), r * (.84 - k * .035), h * .06, band, 16)


def person(m, x, y, col, z=0): m.box(x - .006, y - .006, z, .012, .012, .03, col); m.box(x - .005, y - .005, z + .03, .01, .01, .012, 'skin')


def crates(m, rng, x, y, n=4, z=0):
    for i in range(n): s = rng.uniform(.03, .05); m.box(x + rng.uniform(-.06, .06), y + rng.uniform(-.06, .06), z + (s if rng.random() < .25 else 0), s, s, s, rng.choice(['wood', 'wooddk', 'plankdeck']))


def umbrella(m, x, y, col='awnR', z=0): m.box(x - .003, y - .003, z, .006, .006, .09, 'trim'); m.cyl(x, y, z + .075, .05, .03, col, 8, 0)


# ------------------------------------------------------------------ housing
def hut(seed):
    r = random.Random(seed); m = Mesh(); w, d = .52, .44; x, y = .16, .2
    m.box(x, y, 0, w, d, .04, 'stonedk'); m.box(x, y, .04, w, d, .14, r.choice(['wood', 'cream', 'sand'])); door(m, 'Y', x, y, w, d, w * .5, .04, .07, .11)
    pan(m, 'X', x, y, w, d, .14, .22, .09, .15, .008, 'gWarm'); pan(m, 'Y', x, y, w, d, .05, .11, .09, .15, .008, 'gWarm')
    m.hip(x, y, .18, w, d, .2, 'thatch', .06, None); palm(m, .84, .2, .5, r); shrub(m, .8, .82, .06, r); crates(m, r, .16, .76, 3); fence(m, .06, .94, .94, .94, 'wooddk', .05, (.4, .6))
    return m, 1, 1, .75


def cottage(seed, wall, roof='terra', shutter='shgreen', pool=False, floors=1, porch=True, modern=False):
    r = random.Random(seed); m = Mesh(); flip = seed % 2
    w, d = (.6, .48) if not flip else (.48, .6); x, y = (.14, .12) if not flip else (.2, .08); h = floors * FH + .03
    m.box(x - .01, y - .01, 0, w + .02, d + .02, .025, 'stone'); m.box(x, y, .02, w, d, h, wall)
    wins(m, r, x, y, .02, w, d, floors, pitch=.15, shutter=shutter, lit=.75, balcony=.35 if floors > 1 else 0)
    door(m, 'Y', x, y, w, d, w * .5, .02, .06, .12)
    if porch:
        for i in range(4): m.box(x + .02 + (w - .05) * i / 3, y + d + .1, 0, .012, .012, .14, 'trim')
        m.box(x, y + d, 0, w, .13, .02, 'pave'); m.face([(x - .02, y + d, .175), (x + w + .02, y + d, .175), (x + w + .02, y + d + .14, .135), (x - .02, y + d + .14, .135)], roof)
    m.hip(x, y, .02 + h, w, d, .14, roof)
    if r.random() < .5: chimney(m, x + .1, y + .1, h + .04, .13, .04, wall)
    if not modern and r.random() < .7:
        ew = .2; m.box(x + w, y + .05, 0, .13, ew, .15, wall); m.hip(x + w, y + .05, .15, .13, ew, .06, roof, .02); pan(m, 'X', x + w, y + .05, .13, ew, .07, .13, .06, .12, .007, 'gWarm')
    if pool: m.box(.72, .74, .0, .2, .18, .015, 'trim'); m.box(.735, .755, .008, .17, .15, .01, 'water')
    palm(m, .9, .1, r.uniform(.5, .64), r); palm(m, .1, .88, r.uniform(.36, .5), r, r=.2)
    if r.random() < .6: shrub(m, .86, .56, .07, r, ['leafA', 'bougA', 'bougB', 'bougA'])
    for i in range(5): shrub(m, .1 + i * .035, .95 - (i % 2) * .02, .03, r, n=24)
    m.box(x + w * .5 - .025, y + d + (.13 if porch else 0), 0, .05, 1 - y - d - (.13 if porch else 0), .006, 'pave')
    return m, 1, 1, .85


def villa_modern(seed, wall='purewhite', green=False):
    r = random.Random(seed); m = Mesh(); x, y, w, d = .14, .14, .56, .44
    m.box(x, y, 0, w, d, .16, wall); m.box(x + .1, y - .02, .16, w - .06, d * .72, .15, wall)
    for f in 'YX': pan(m, f, x, y, w, d, .04, (w if f == 'Y' else d) - .04, .025, .135, .008, 'gWarm'); pan(m, f, x + .1, y - .02, w - .06, d * .72, .04, (w - .06 if f == 'Y' else d * .72) - .03, .18, .285, .008, 'cWarm')
    m.box(x - .02, y + d, .15, w + .04, .08, .015, 'wood'); flatroof(m, r, x + .1, y - .02, .31, w - .06, d * .72, wall, 'rooflight', .02, solar=not green, garden=green)
    m.box(.2, .72, 0, .42, .2, .01, 'pave'); m.box(.23, .745, .006, .32, .14, .01, 'water'); palm(m, .86, .3, .55, r); palm(m, .82, .84, .45, r, r=.2)
    for i in range(6): shrub(m, .78, .4 + i * .06, .034, r, n=26)
    umbrella(m, .68, .82, 'awnW'); return m, 1, 1, .85


def block(seed, n, floors, wall, roof='flat', base=None, shutter=None, balcony=0, shop=None, ww=.055, wh=.085, pitch=.13, trim='trim', inset=.09, setback=None, kind='g', lit=.55, solar=False, garden=False, cornice=True, trees=2, signs=None, greens=0, round_=False, bands=None):
    """The general urban building: n tiles square, storeys, facade grammar, roof."""
    r = random.Random(seed); m = Mesh(); s = n - 2 * inset; x = y = inset; z = 0
    parts = [(x, y, s, s, floors)] if not setback else []
    if setback:
        zf = 0
        for k, (frac, fl) in enumerate(setback): q = s * frac; parts.append((x + (s - q) * .4, y + (s - q) * .4, q, q, fl))
    for k, (px, py, pw, pd, fl) in enumerate(parts):
        h = fl * FH + (.03 if k == 0 else 0); mt = (base or wall) if (k == 0 and setback and base) else wall
        m.box(px, py, z, pw, pd, h, mt)
        if k == 0 and base and not setback: m.box(px - .006, py - .006, 0, pw + .012, pd + .012, FH + .005, base)
        wins(m, r, px, py, z + (.02 if k == 0 else 0), pw, pd, fl, FH, ww, wh, pitch, lit, trim, shutter, balcony, skip0=(k == 0 and shop is not None), kind=kind)
        if k == 0 and shop is not None:
            aw = shop or None
            for f in 'YX': shopfront(m, r, f, px - (.006 if base else 0), py - (.006 if base else 0), pw + (.012 if base else 0), pd + (.012 if base else 0), sign=(signs[0] if signs and f == 'Y' else None), aw=aw)
        elif k == 0: door(m, 'Y', px - .006 * bool(base), py - .006 * bool(base), pw + .012 * bool(base), pd + .012 * bool(base), pw * .5, 0, .08, .125)
        if bands:
            for fl_ in range(1, fl + 1): m.box(px - .012, py - .012, z + fl_ * FH, pw + .024, pd + .024, .016, bands, bottom=True)
        z += h
        if cornice: m.box(px - .016, py - .016, z - .016, pw + .032, pd + .032, .02, trim or 'trim', bottom=True)
        last = k == len(parts) - 1
        if not last: m.box(px, py, z, pw, pd, .008, 'roofgrey')
        if greens:
            for _ in range(greens): shrub(m, px + r.uniform(.04, pw - .02), py + pd - .01, r.uniform(.04, .06), r, z=z, n=40); shrub(m, px + pw - .01, py + r.uniform(.04, pd - .02), r.uniform(.04, .06), r, z=z, n=40)
    px, py, pw, pd, _ = parts[-1]
    if roof == 'flat':
        flatroof(m, r, px, py, z, pw, pd, wall if trim is None else trim, solar=solar, garden=garden, stuff=floors < 5 or bool(setback)); top = z + .12
        if floors >= 5 and not setback:   # stair and lift penthouse
            q = .46; bx, by, bw, bd = px + pw * .12, py + pd * .1, pw * q, pd * q * .8; m.box(bx, by, z, bw, bd, .15, wall); wins(m, r, bx, by, z, bw, bd, 1, .15, .06, .07, .12, .7, None, sill=False); m.box(bx - .012, by - .012, z + .15, bw + .024, bd + .024, .016, trim or 'trim', 'roofgrey', True); m.box(px + pw * .68, py + pd * .3, z, .1, .08, .06, 'steel'); m.cyl(px + pw * .74, py + pd * .72, z, .05, .08, 'steel', 12); top = z + .25
    elif roof == 'spire': m.box(px + pw * .3, py + pd * .3, z, pw * .4, pd * .4, .18, wall); m.cyl(px + pw / 2, py + pd / 2, z + .18, .05, .42, 'steel', 8, .004); m.cyl(px + pw / 2, py + pd / 2, z + .58, .012, .02, 'beacon', 6); top = z + .65
    else: m.hip(px, py, z, pw, pd, .16 + .05 * n, roof); top = z + .3
    e = .06
    for i in range(trees):
        t = (i + .5) / trees * n
        palm(m, n - e, t, r.uniform(.4, .55), r, r=.17) if i % 2 == 0 else palm(m, t, n - e, r.uniform(.4, .55), r, r=.17)
    return m, n, n, max(top, .7) + .05


def courtyard(seed, wall='cream', floors=2, roof='terra', shutter='shgreen'):
    """Colonial 2x2: four wings around a patio, arcade on the street."""
    r = random.Random(seed); m = Mesh(); a, L, t = .12, 1.76, .5; h = floors * FH + .04
    for (x, y, w, d) in ((a, a, L, t), (a, a + t, t, L - 2 * t), (a + L - t, a + t, t, L - 2 * t), (a, a + L - t, L, t)):
        m.box(x, y, 0, w, d, h, wall)
    wins(m, r, a, a, .02, L, L, floors, pitch=.17, shutter=shutter, balcony=.5, skip0=True, lit=.6)
    for f in 'YX':
        for i in range(8): u = .1 + i * .222; pan(m, f, a, a, L, L, u - .06, u + .06, 0, .13, .006, 'gWarm' if r.random() < .6 else 'shbrown'); pan(m, f, a, a, L, L, u - .078, u - .06, 0, .15, .016, 'trim'); pan(m, f, a, a, L, L, u + .06, u + .078, 0, .15, .016, 'trim')
        pan(m, f, a, a, L, L, 0, L, .15, .17, .02, 'trim')
    o = .05; b0, b1, i0, i1, k0, k1 = a - o, a + L + o, a + t + o, a + L - t - o, a + t / 2, a + L - t / 2; zr = h + .16
    m.box(b0, b1 - .02, h - .02, b1 - b0, .02, .02, 'trim', bottom=True); m.box(b1 - .02, b0, h - .02, .02, b1 - b0, .02, 'trim', bottom=True)
    O = [(b0, b0), (b1, b0), (b1, b1), (b0, b1)]; K = [(k0, k0), (k1, k0), (k1, k1), (k0, k1)]; I = [(i0, i0), (i1, i0), (i1, i1), (i0, i1)]
    for q in range(4):
        e = (q + 1) % 4
        m.face([(*O[q], h), (*O[e], h), (*K[e], zr), (*K[q], zr)], roof); m.face([(*I[q], h), (*I[e], h), (*K[e], zr), (*K[q], zr)], roof)
    tree(m, 1, 1, .6, r); palm(m, 1.94, .4, .5, r); palm(m, 1.94, 1.5, .55, r); palm(m, .5, 1.94, .5, r); lampost(m, 1.4, 1.95); lampost(m, 1.95, 1.0)
    return m, 2, 2, 1.0


def slab(seed, floors, wall='purewhite', acc='sky', n=2):
    r = random.Random(seed); m = Mesh(); x, y, w, d = .25, .3, 1.45, .8; h = floors * FH + .06
    m.box(x, y, 0, w, d, h, wall)
    for fl in range(floors):
        z = .06 + fl * FH
        for i in range(7):
            u = .03 + i * .2; pan(m, 'Y', x, y, w, d, u, u + .17, z + .02, z + .135, .006, glass(r, .55)); pan(m, 'Y', x, y, w, d, u - .005, u + .175, z - .005, z + .055, .07, acc if (i + fl) % 3 == 0 else 'trim')
        for i in range(3): pan(m, 'X', x, y, w, d, .1 + i * .24, .22 + i * .24, z + .05, z + .13, .008, glass(r, .5))
    pan(m, 'X', x, y, w, d, .35, .45, 0, h, .012, acc); flatroof(m, r, x, y, h, w, d, 'trim'); m.box(x + .5, y + .2, h, .25, .3, .12, wall)
    m.box(.3, 1.3, 0, 1.0, .5, .006, 'asphalt')
    for i in range(5): car_shape(m, .36 + i * .18, 1.42, r.choice(['red', 'blue', 'purewhite', 'yellow', 'teal']), 'y', .8)
    for p in ((1.86, .3), (1.84, .9), (1.8, 1.6), (.14, 1.7), (.12, 1.2)): palm(m, *p, r.uniform(.45, .6), r)
    tree(m, 1.55, 1.6, .45, r); return m, 2, 2, h + .2


def glasstower(seed, floors, n=2, round_=False, kind='c', frame_='steel', crown='flat', wall='concrete', green=False):
    r = random.Random(seed); m = Mesh(); h = floors * FH; c = n / 2
    m.box(.12, .12, 0, n - .24, n - .24, .2, 'purewhite')
    for f in 'YX': pan(m, f, .12, .12, n - .24, n - .24, .06, n - .3, .02, .16, .008, 'gWarm')
    if round_:
        R = n * .36; k = 28
        for fl in range(floors):
            z = .2 + fl * FH; q = R * (1 - (.10 if crown == 'taper' else 0) * (fl / floors) ** 2 * 3)
            for i in range(k):
                a0, a1 = 2 * math.pi * i / k, 2 * math.pi * (i + 1) / k
                m.face([(c + q * math.cos(a0), c + q * math.sin(a0), z), (c + q * math.cos(a1), c + q * math.sin(a1), z), (c + q * math.cos(a1), c + q * math.sin(a1), z + FH * .86), (c + q * math.cos(a0), c + q * math.sin(a0), z + FH * .86)], glass(r, .5, kind))
            m.cyl(c, c, z + FH * .86, q + .014, FH * .14, frame_, k)
            if green and fl % 3 == 1:
                for i in range(7): a = r.uniform(-.6, 2.2); shrub(m, c + q * math.cos(a), c + q * math.sin(a), .06, r, z=z + FH, n=40)
        m.cyl(c, c, .2 + h, q * .7, .1, 'purewhite', k); top = .2 + h
        if crown == 'taper': m.cyl(c, c, top + .1, .02, .5, 'steel', 6, .004); m.cyl(c, c, top + .6, .012, .02, 'beacon', 6); top += .5
    else:
        s = n * .66; x = y = (n - s) / 2 - .05
        m.box(x, y, .2, s, s, h, 'concretedk')
        np = int(s / .11)
        for f in 'YX':
            for fl in range(floors):
                z = .2 + fl * FH
                for i in range(np): u = s * i / np; pan(m, f, x, y, s, s, u + .005, u + s / np - .005, z + .012, z + FH - .012, .01, glass(r, .5, kind))
            for i in range(0, np + 1, 3): u = s * i / np; pan(m, f, x, y, s, s, max(0, u - .008), min(s, u + .008), .2, .2 + h, .022, frame_)
        top = .2 + h; flatroof(m, r, x, y, top, s, s, frame_, garden=green)
        if crown == 'step': m.box(x + s * .25, y + s * .25, top, s * .5, s * .5, .28, 'cOff'); m.cyl(x + s / 2, y + s / 2, top + .28, .016, .4, 'steel', 6, .003); m.cyl(x + s / 2, y + s / 2, top + .68, .012, .02, 'beacon', 6); top += .6
        if green:
            for _ in range(floors * 2): f = r.random() < .5; u = r.uniform(.05, s - .05); z = .2 + r.randint(1, floors - 1) * FH; shrub(m, x + (u if f else s), y + (s if f else u), r.uniform(.045, .07), r, z=z - .03, n=42)
    for i in range(4): palm(m, n - .06, .3 + i * (n - .5) / 3, r.uniform(.42, .55), r, r=.17); palm(m, .3 + i * (n - .5) / 3, n - .06, r.uniform(.42, .55), r, r=.17)
    return m, n, n, top + .25


def shell(seed, floors, n=2):
    """Future residential / civic tower: swept white fins, sky gardens."""
    r = random.Random(seed); m = Mesh(); c = n / 2; k = 24; h = floors * FH
    for fl in range(floors):
        t = fl / floors; z = .1 + fl * FH; rx = n * (.34 - .16 * t ** 2.2); ry = rx * .78; tw = t * .9
        P = lambda a, e=0: (c + (rx + e) * math.cos(a) * math.cos(tw) - (ry + e) * math.sin(a) * math.sin(tw), c + (rx + e) * math.cos(a) * math.sin(tw) + (ry + e) * math.sin(a) * math.cos(tw))
        for i in range(k):
            a0, a1 = 2 * math.pi * i / k, 2 * math.pi * (i + 1) / k; p, q, p2, q2 = P(a0), P(a1), P(a0, .03), P(a1, .03)
            m.face([(*p, z), (*q, z), (*q, z + FH * .72), (*p, z + FH * .72)], glass(r, .55, 't')); m.face([(*p2, z + FH * .72), (*q2, z + FH * .72), (*q2, z + FH), (*p2, z + FH)], 'purewhite'); m.face([(*p2, z + FH), (*q2, z + FH), (c, c, z + FH)], 'rooflight'); m.face([(*p2, z + FH * .72), (*q2, z + FH * .72), (c, c, z + FH * .72)], 'purewhite')
        if fl % 3 == 2:
            for _ in range(6): a = r.uniform(-.8, 2.4); p = P(a, .01); shrub(m, *p, .055, r, z=z + FH * .9, n=40)
    m.cyl(c, c, .1 + h, .03, .45, 'purewhite', 8, .003); m.cyl(c, c, .55 + h, .012, .02, 'beacon', 6)
    for i in range(5): tree(m, n - .12, .25 + i * (n - .4) / 4, .32, r, n=50); tree(m, .25 + i * (n - .4) / 4, n - .12, .32, r, n=50)
    return m, n, n, h + .75


def terraces(seed, tiers, n=2, kind='t'):
    r = random.Random(seed); m = Mesh(); z = 0
    for k in range(tiers):
        s = (n - .24) * (1 - k * .62 / tiers); x = y = .12 + k * .03; f = 2; m.box(x, y, z, s, s, f * FH, 'purewhite')
        wins(m, r, x, y, z, s, s, f, FH, .1, .11, .125, .6, None, sill=False, kind=kind); z += f * FH
        m.box(x - .02, y - .02, z - .015, s + .04, s + .04, .02, 'purewhite', 'lawn', bottom=True)
        for i in range(int(s * 9)): u = r.uniform(.03, s); shrub(m, x + u, y + s - .01, r.uniform(.04, .065), r, z=z - .01, n=40); u = r.uniform(.03, s); shrub(m, x + s - .01, y + u, r.uniform(.04, .065), r, z=z - .01, n=40)
    tree(m, .12 + s * .4, .12 + s * .4, .4, r, z=z); return m, n, n, z + .5


def market(seed):
    r = random.Random(seed); m = Mesh(); m.box(.05, .05, 0, .9, .9, .01, 'pave')
    for (x, y, a, b) in ((.12, .16, 'awnR', 'awnW'), (.54, .14, 'awnG', 'awnW'), (.14, .58, 'awnB', 'awnW'), (.56, .56, 'awnY', 'awnW')):
        for (u, v) in ((0, 0), (.28, 0), (0, .22), (.28, .22)): m.box(x + u, y + v, 0, .012, .012, .17, 'wooddk')
        for i in range(7): m.face([(x - .02 + i * .0474, y - .03, .2), (x - .02 + (i + 1) * .0474, y - .03, .2), (x - .02 + (i + 1) * .0474, y + .28, .14), (x - .02 + i * .0474, y + .28, .14)], a if i % 2 == 0 else b)
        m.box(x + .02, y + .08, 0, .25, .1, .06, 'wood')
        for _ in range(9): q = r.uniform(.015, .024); m.box(x + r.uniform(.03, .24), y + r.uniform(.09, .15), .06, q, q, q, r.choice(['flowR', 'flowY', 'orange', 'leafB', 'green']))
    crates(m, r, .5, .92, 4); [person(m, r.uniform(.2, .85), r.choice([.5, .9, .47]), r.choice(['red', 'blue', 'cream', 'trim', 'teal'])) for _ in range(7)]; palm(m, .93, .5, .52, r); return m, 1, 1, .7


# ------------------------------------------------------------------ industry
def factory(seed, n, wall='brick', roof='saw', stacks=1, tank=0, tower=False, floors=1, metal='zinc', yard='crates', band=None):
    r = random.Random(seed); m = Mesh(); x, y = .1, .1; w, d = n - .5, n - .42; h = .22 + floors * .12
    m.box(x, y, 0, w, d, h, wall); wins(m, r, x, y, .0, w, d, max(1, int(h / .2)), .2, .08, .1, .16, .6, 'trim' if wall != 'brick' else 'sand', sill=False)
    pan(m, 'Y', x, y, w, d, w * .38, w * .38 + .2, 0, .17, .012, 'wooddk' if wall == 'brick' else 'steel')
    if roof == 'saw':
        k = max(2, int(w / .34)); s = w / k
        for i in range(k):
            a = x + i * s; m.face([(a, y, h), (a, y + d, h), (a + s * .82, y + d, h + .15), (a + s * .82, y, h + .15)], metal); m.face([(a + s, y, h), (a + s, y + d, h), (a + s * .82, y + d, h + .15), (a + s * .82, y, h + .15)], 'gCool')
            m.face([(a, y + d, h), (a + s, y + d, h), (a + s * .82, y + d, h + .15)], wall); m.face([(a, y, h), (a + s, y, h), (a + s * .82, y, h + .15)], wall)
    elif roof == 'gable': m.gable(x, y, h, w, d, .2, metal, wall, 'x'); m.box(x + .1, y + d / 2 - .05, h + .18, w - .2, .1, .06, 'trim', metal)
    else: flatroof(m, r, x, y, h, w, d, 'trim', 'rooflight', solar=(roof == 'solar'))
    top = h + .3
    for i in range(stacks): sh = .75 + .12 * n; stack(m, n - .24, .3 + i * .3, 0, .07, sh, 'brick' if wall in ('brick', 'brickdk', 'wood', 'stone') else 'concrete', band); top = max(top, sh + .05)
    for i in range(tank): m.cyl(n - .22, n - .5 - i * .34, 0, .13, .26, 'purewhite', 20, cap='steel'); m.dome(n - .22, n - .5 - i * .34, .26, .13, .04, 'steel', 20, 3)
    if tower: watertower(m, .35, n - .24, .55, 'rust')
    for i in range(3): crates(m, r, .4 + i * .3, n - .16, 3)
    if n > 1: palm(m, n - .08, n - .08, .5, r)
    return m, n, n, top + .05


def watertower(m, x, y, h, col='sky', R=.14):
    for a in range(4): an = a * math.pi / 2 + .785; m.beam((x + math.cos(an) * R * 1.15, y + math.sin(an) * R * 1.15, 0), (x + math.cos(an) * R * .7, y + math.sin(an) * R * .7, h), .018, 'iron')
    for k in (.3, .62):
        for a in range(4): a0, a1 = a * math.pi / 2 + .785, (a + 1) * math.pi / 2 + .785; q = R * (1.15 - .45 * k); m.beam((x + math.cos(a0) * q, y + math.sin(a0) * q, h * k), (x + math.cos(a1) * q, y + math.sin(a1) * q, h * k), .01, 'iron')
    m.cyl(x, y, h, R, .2, col, 20); m.cyl(x, y, h + .2, R * 1.08, .09, col, 20, .01); m.cyl(x, y, h - .05, R * .4, .05, col, 16, R); m.box(x - .012, y - .012, 0, .024, .024, h, 'steel')


def sawmill(seed):
    r = random.Random(seed); m = Mesh(); m.box(.1, .15, 0, 1.1, .7, .26, 'wood'); m.gable(.1, .15, .26, 1.1, .7, .24, 'rust', 'wood'); pan(m, 'Y', .1, .15, 1.1, .7, .35, .75, 0, .2, .01, 'wooddk')
    m.box(1.22, .2, 0, .5, .55, .02, 'dirt'); stack(m, 1.4, .28, 0, .05, .7, 'iron')
    for (cx, cy) in ((.45, 1.25), (1.1, 1.3), (1.6, 1.2)):
        for j in range(3):
            for i in range(4 - j): yy = cy + (i + j * .5) * .07; m.beam((cx - .22, yy, .035 + j * .06), (cx + .22, yy, .035 + j * .06), .062, 'trunk')
    for i in range(3): m.box(.25 + i * .5, 1.68, 0, .34, .18, .08 + r.random() * .06, 'plankdeck')
    tree(m, 1.8, .15, .5, r); tree(m, 1.86, 1.8, .45, r); return m, 2, 2, .85


def mine(seed, modern=False):
    r = random.Random(seed); m = Mesh(); k = 26
    for j in range(4):
        R0, R1 = .86 - j * .17, .78 - j * .17; z0, z1 = .16 - j * .075, .16 - j * .075
        for i in range(k):
            a0, a1 = 2 * math.pi * i / k, 2 * math.pi * (i + 1) / k; f = lambda R, a, z: (1 + math.cos(a) * R * 1.02, 1 + math.sin(a) * R * 1.02, z)
            m.face([f(R0, a0, z0), f(R0, a1, z0), f(R1, a1, z1), f(R1, a0, z1)], 'ore'); m.face([f(R1, a0, z1), f(R1, a1, z1), f(R1 - .09, a1, z1 - .075), f(R1 - .09, a0, z1 - .075)], 'orewall')
    m.cyl(1, 1, -.15, .28, .012, 'ore', k)
    for i in range(k):
        a0, a1 = 2 * math.pi * i / k, 2 * math.pi * (i + 1) / k; m.face([(1 + math.cos(a0) * .98, 1 + math.sin(a0) * .98, 0), (1 + math.cos(a1) * .98, 1 + math.sin(a1) * .98, 0), (1 + math.cos(a1) * .876, 1 + math.sin(a1) * .876, .16), (1 + math.cos(a0) * .876, 1 + math.sin(a0) * .876, .16)], 'orewall')
    if modern:
        m.beam((.9, .9, .02), (1.7, 1.75, .5), .05, 'yellow'); m.box(1.6, 1.6, 0, .3, .3, .42, 'zinc')
        for p in ((.7, 1.05), (1.15, .7), (1.0, 1.25)): m.box(p[0], p[1], .0, .1, .07, .05, 'yellow'); m.box(p[0] + .065, p[1] + .01, .05, .03, .05, .025, 'black')
    else:
        for a in ((1.45, .3), (1.75, .3), (1.45, .6), (1.75, .6)): m.beam((*a, 0), (1.6, .45, .75), .03, 'wooddk')
        m.cyl(1.6, .45, .7, .07, .03, 'iron', 12); m.box(1.25, 1.55, 0, .5, .3, .2, 'wood'); m.gable(1.25, 1.55, .2, .5, .3, .12, 'rust', 'wood')
    for _ in range(4): rock(m, r.uniform(.1, 1.9), r.choice([.1, 1.9]), .1, .12, r)
    return m, 2, 2, .85


def farm(seed, crop, barn=True, modern=False, solar=False):
    r = random.Random(seed); m = Mesh(); rows = 13
    m.box(.04, .04, 0, 1.92, 1.92, .008, 'soil')
    skip = lambda cx, cy: barn and cx < .95 and cy < .9
    for i in range(rows * 2):
        yy = .09 + i * 1.84 / (rows * 2)
        for j in range(24):
            xx = .08 + j * .077
            if skip(xx, yy): continue
            h = {'crop1': .045, 'crop2': .06, 'crop3': .04}[crop] * r.uniform(.7, 1.2)
            m.box(xx, yy + r.uniform(-.004, .004), .006, .07, .036, h, crop)
    if barn:
        m.box(.04, .04, .006, .9, .85, .006, 'lawn'); b = 'redroof' if modern else 'terra'; wl = 'purewhite' if modern else r.choice(['cream', 'wood', 'sand'])
        m.box(.12, .12, 0, .42, .3, .19, wl); m.hip(.12, .12, .19, .42, .3, .12, b); wins(m, r, .12, .12, .0, .42, .3, 1, .17, pitch=.14, lit=.8); 
        bw = 'red' if modern else 'wooddk'; m.box(.14, .54, 0, .46, .28, .16, bw); m.gable(.14, .54, .16, .46, .28, .14, 'zinc' if modern else 'thatch', bw); pan(m, 'X', .14, .54, .46, .28, .08, .2, 0, .13, .008, 'trim')
        if modern:
            for i in range(2): m.cyl(.72, .2 + i * .17, 0, .07, .34, 'steel', 16); m.dome(.72, .2 + i * .17, .34, .07, .05, 'steel', 16, 4)
        else: palm(m, .74, .25, .55, r)
        tree(m, .8, .66, .4, r)
    return m, 2, 2, .8


def orchard(seed, bank='banana'):
    r = random.Random(seed); m = Mesh(); m.box(.04, .04, 0, 1.92, 1.92, .008, 'soil')
    for i in range(6):
        for j in range(6):
            x, y = .18 + i * .33, .18 + j * .33
            if i < 2 and j < 2: continue
            palm(m, x, y, r.uniform(.16, .22), r, r=.17, fronds=7) if bank == 'banana' else shrub(m, x, y, .1, r, ['leafC', 'leafA', 'leafB', 'flowY' if r.random() < .3 else 'leafB'], n=80)
    m.box(.14, .14, 0, .36, .3, .17, 'cream'); m.hip(.14, .14, .17, .36, .3, .12, 'terra'); door(m, 'Y', .14, .14, .36, .3, .18); return m, 2, 2, .6


# ------------------------------------------------------------------ civic
def flag(m, x, y, z, h=.5, mt='red'):
    m.cyl(x, y, z, .007, h, 'steel', 6); m.face([(x, y, z + h), (x + .16, y - .02, z + h - .01), (x + .16, y - .02, z + h - .1), (x, y, z + h - .1)], 'purewhite')  # tinted in-engine


def governor(seed=1):
    r = random.Random(seed); m = Mesh(); m.box(.2, .2, 0, 2.5, 2.5, .012, 'pave')
    x, y, w, d = .55, .5, 1.7, 1.0; m.box(x - .04, y - .04, 0, w + .08, d + .08, .06, 'stone'); m.box(x, y, .06, w, d, .4, 'cream')
    wins(m, r, x, y, .06, w, d, 2, .2, .07, .11, .17, .8, shutter='shgreen', balcony=.6); m.hip(x, y, .46, w, d, .26, 'terra', .06)
    for sx in (x - .02, x + w - .38): m.box(sx, y + d, 0, .4, .3, .46, 'cream'); wins(m, r, sx, y + d, .06, .4, .3, 2, .2, .07, .11, .17, .8, shutter='shgreen'); m.hip(sx, y + d, .46, .4, .3, .13, 'terra')
    for i in range(6): m.cyl(x + .46 + i * .156, y + d + .2, 0, .018, .24, 'trim', 10)
    m.box(x + .4, y + d, .24, .9, .24, .025, 'trim'); door(m, 'Y', x, y, w, d, w / 2, .06, .12, .15)
    m.box(x + w / 2 - .12, y + .35, .6, .24, .24, .28, 'cream'); m.hip(x + w / 2 - .12, y + .35, .88, .24, .24, .14, 'terra'); flag(m, x + w / 2, y + .47, 1.0, .42)
    m.box(1.3, 1.9, .01, .2, .9, .006, 'paveg')
    for p in ((.35, 2.3), (.9, 2.4), (1.85, 2.4), (2.5, 2.2), (2.6, 1.4), (2.6, .7)): palm(m, *p, r.uniform(.5, .7), r)
    for i in range(9): shrub(m, .5 + i * .085, 2.0, .045, r, ['leafC', 'leafA', 'bougA', 'leafB'], n=36); shrub(m, 1.65 + i * .085, 2.0, .045, r, ['leafC', 'leafA', 'bougA', 'leafB'], n=36)
    lampost(m, 1.2, 2.6); lampost(m, 1.6, 2.6); return m, 3, 3, 1.55


def capitol(seed=2):
    r = random.Random(seed); m = Mesh(); n = 4; m.box(.12, .12, 0, 3.76, 3.76, .012, 'pave')
    x, y, w, d = .5, .6, 2.9, 1.3; B = .12; m.box(x - .08, y - .08, 0, w + .16, d + .16, B, 'marble')
    H = .52; m.box(x, y, B, w, d, H, 'marble'); wins(m, r, x, y, B, w, d, 2, .25, .08, .15, .165, .75, 'trim'); 
    for f in 'YX':
        L = w if f == 'Y' else d
        for i in range(int(L / .165) + 1): u = i * .165 + (L % .165) / 2; pan(m, f, x, y, w, d, max(0, u - .016), min(L, u + .016), B, B + H, .022, 'marble')
    m.box(x - .03, y - .03, B + H, w + .06, d + .06, .05, 'trim', 'rooflight', True); m.box(x + .05, y + .05, B + H + .05, w - .1, d - .1, .02, 'rooflight')
    cx = x + w / 2; pw = 1.0; px = cx - pw / 2; py = y + d; pd = .4
    m.box(px, py, 0, pw, pd, B, 'marble'); m.box(px, py, B + H - .06, pw, pd, .11, 'trim', bottom=True)
    for i in range(8): m.cyl(px + .06 + i * (pw - .12) / 7, py + pd - .06, B, .032, H - .06, 'marble', 12, .026)
    m.gable(px, py, B + H + .05, pw, pd, .16, 'rooflight', 'marble', 'y', .02)
    for i in range(6): m.box(px - .04 + 0, py + pd + i * .05, 0, pw + .08, .05, B * (1 - (i + 1) / 7), 'marble')
    cy = y + d / 2; z = B + H + .05
    m.box(cx - .42, cy - .42, z, .84, .84, .14, 'marble'); z += .14; m.cyl(cx, cy, z, .36, .08, 'marble', 28); z += .08
    m.cyl(cx, cy, z, .26, .3, 'marble', 28)
    for i in range(18): a = 2 * math.pi * i / 18; m.cyl(cx + math.cos(a) * .32, cy + math.sin(a) * .32, z, .018, .3, 'trim', 8)
    for i in range(18): a = 2 * math.pi * (i + .5) / 18; q = .264; m.box(cx + math.cos(a) * q - .022, cy + math.sin(a) * q - .022, z + .06, .044, .044, .17, 'gWarm')
    z += .3; m.cyl(cx, cy, z, .355, .05, 'trim', 28); z += .05; m.cyl(cx, cy, z, .31, .07, 'marble', 28); z += .07
    m.dome(cx, cy, z, .3, .36, 'gold', 28, 9)
    for i in range(12): 
        a = 2 * math.pi * i / 12
        for j in range(7): t0, t1 = j / 8 * math.pi / 2, (j + 1) / 8 * math.pi / 2; R = .306; m.beam((cx + math.cos(a) * R * math.cos(t0), cy + math.sin(a) * R * math.cos(t0), z + .366 * math.sin(t0)), (cx + math.cos(a) * R * math.cos(t1), cy + math.sin(a) * R * math.cos(t1), z + .366 * math.sin(t1)), .014, 'trim')
    z += .35; m.cyl(cx, cy, z, .06, .1, 'marble', 12); m.dome(cx, cy, z + .1, .06, .07, 'gold', 12, 4); m.cyl(cx, cy, z + .16, .006, .3, 'steel', 6); m.face([(cx, cy, z + .46), (cx + .16, cy - .02, z + .45), (cx + .16, cy - .02, z + .36), (cx, cy, z + .37)], 'purewhite')
    m.cyl(cx, 3.35, 0, .28, .04, 'marble', 28); m.cyl(cx, 3.35, .02, .24, .025, 'water', 28); m.cyl(cx, 3.35, 0, .05, .14, 'marble', 12); m.cyl(cx, 3.35, .14, .09, .02, 'marble', 14); m.cyl(cx, 3.35, .16, .012, .14, 'purewhite', 6, .03)
    for sx in (.3, 2.45): 
        m.box(sx, 2.6, .012, 1.1, 1.1, .008, 'lawn')
        for i in range(8): shrub(m, sx + .1 + i * .13, 2.68, .05, r, ['leafC', 'leafA', 'bougA', 'bougB'] if i % 2 else LEAF, n=44)
        for p in ((.2, .4), (.8, .5), (.5, .9)): palm(m, sx + p[0], 2.6 + p[1], r.uniform(.5, .7), r)
    for p in ((3.7, .4), (3.7, 1.1), (3.7, 1.8), (.25, 2.2)): palm(m, *p, r.uniform(.5, .7), r)
    for p in ((1.5, 3.0), (2.4, 3.0), (1.5, 3.75), (2.4, 3.75)): lampost(m, *p)
    return m, 4, 4, 2.6


def church(seed=3):
    r = random.Random(seed); m = Mesh(); x, y, w, d = .45, .2, .75, 1.35; m.box(x, y, 0, w, d, .46, 'cream'); m.gable(x, y, .46, w, d, .3, 'terra', 'cream', 'y', .05)
    for i in range(4): pan(m, 'X', x, y, w, d, .16 + i * .3, .26 + i * .3, .16, .36, .008, 'gWarm'); pan(m, 'X', x, y, w, d, .005 + i * .3, .04 + i * .3, 0, .4, .05, 'cream')
    fy = y + d; m.box(x - .03, fy, 0, w + .06, .1, .62, 'cream'); m.box(x + .1, fy, .62, w - .2, .1, .16, 'cream'); m.box(x + .24, fy, .78, w - .48, .1, .2, 'cream'); m.hip(x + .22, fy - .02, .98, w - .44, .14, .1, 'terra', .02)
    pan(m, 'Y', x + .24, fy, w - .48, .1, .08, .19, .81, .93, .006, 'gOff'); m.box(x + w / 2 - .02, fy + .02, .85, .04, .05, .05, 'gold')
    door(m, 'Y', x, fy, w, .1, w / 2, 0, .17, .25, 'shbrown', 'stone'); m.cyl(x + w / 2, fy + .1, .45, .05, .005, 'gWarm', 14)
    pan(m, 'Y', x, fy, w, .1, w / 2 - .05, w / 2 + .05, .4, .5, .008, 'gWarm'); cx = x + w / 2; m.box(cx - .006, fy + .045, 1.08, .012, .012, .14, 'iron'); m.box(cx - .035, fy + .045, 1.15, .07, .012, .012, 'iron')
    for p in ((.2, 1.7), (1.5, 1.75), (1.6, .4), (1.7, 1.1)): palm(m, *p, r.uniform(.5, .7), r)
    shrub(m, 1.4, 1.5, .1, r, ['leafA', 'bougA', 'bougB', 'bougA']); shrub(m, .25, 1.4, .1, r, ['leafA', 'bougA', 'bougB', 'bougA']); m.box(.5, 1.66, 0, .65, .3, .008, 'pave'); return m, 2, 2, 1.3


def school(seed, big=False, modern=False):
    r = random.Random(seed); m = Mesh()
    if not big:
        x, y, w, d = .16, .2, .62, .42; m.box(x, y, 0, w, d, .24, 'cream'); wins(m, r, x, y, .02, w, d, 1, .2, .07, .1, .14, .7, shutter='shblue'); m.gable(x, y, .24, w, d, .17, 'terra', 'cream', 'x'); door(m, 'Y', x, y, w, d, w / 2, 0, .07, .15, 'shblue')
        m.box(x + w / 2 - .055, y + d / 2 - .055, .36, .11, .11, .14, 'trim'); m.cyl(x + w / 2, y + d / 2, .5, .09, .11, 'terra', 4, 0); m.box(x + w / 2 - .02, y + d / 2 - .02 + .055, .4, .04, .01, .06, 'gold'); palm(m, .88, .2, .5, r); fence(m, .06, .94, .94, .94, 'trim', .045, (.4, .6))
        for i in range(3): person(m, .3 + i * .16, .8, r.choice(['red', 'blue', 'yellow'])); 
        return m, 1, 1, .7
    wl = 'purewhite' if modern else 'brick'; rf = 'slate'; x, y, w, d = .2, .2, 1.5, .56
    m.box(x, y, 0, w, d, .42, wl); m.box(x - .01, y - .01, 0, w + .02, d + .02, .05, 'trim'); wins(m, r, x, y, .02, w, d, 2, .2, .075, .11, .14, .6)
    if modern: flatroof(m, r, x, y, .42, w, d, 'trim', solar=True)
    else: m.hip(x, y, .42, w, d, .2, rf)
    cx = x + w / 2; m.box(cx - .16, y + d, 0, .32, .12, .5, wl); 
    if modern: m.box(cx - .18, y + d, .5, .36, .16, .03, 'blue')
    else: m.gable(cx - .16, y + d, .5, .32, .12, .12, rf, wl, 'y'); m.box(cx - .09, y + .2, .5, .18, .18, .38, wl); m.box(cx - .105, y + .185, .88, .21, .21, .03, 'trim'); m.cyl(cx, y + .29, .91, .15, .2, rf, 4, 0); pan(m, 'Y', cx - .09, y + .2, .18, .18, .04, .14, .7, .8, .01, 'lamp')
    door(m, 'Y', cx - .16, y + d, .32, .12, .16, 0, .12, .16, 'blue')
    m.cyl(1.0, 1.42, 0, .4, .008, 'terradk', 32); m.cyl(1.0, 1.42, .004, .31, .008, 'lawn', 32); m.box(.8, 1.4, .012, .4, .008, .002, 'trim')
    for p in ((1.85, .3), (1.86, .8), (.14, 1.1), (1.8, 1.8), (.2, 1.84)): palm(m, *p, r.uniform(.45, .6), r)
    m.box(1.55, 1.12, 0, .2, .07, .07, 'yellow'); return m, 2, 2, 1.2


def cross(m, f, x, y, w, d, u, z, s, mt='green'): pan(m, f, x, y, w, d, u - s / 2, u + s / 2, z - s / 6, z + s / 6, .014, mt); pan(m, f, x, y, w, d, u - s / 6, u + s / 6, z - s / 2, z + s / 2, .014, mt)


def clinic(seed, big=False):
    r = random.Random(seed); m = Mesh()
    if not big:
        x, y, w, d = .18, .16, .6, .5; m.box(x, y, 0, w, d, .3, 'white'); wins(m, r, x, y, .0, w, d, 1, .2, .06, .1, .15, .8, shutter='shgreen'); m.hip(x, y, .3, w, d, .13, 'terra'); door(m, 'Y', x, y, w, d, w / 2, 0, .08, .14, 'shgreen'); cross(m, 'Y', x, y, w, d, w / 2, .235, .09); palm(m, .9, .25, .5, r); shrub(m, .85, .8, .07, r)
        m.box(.4, .66, 0, .16, .3, .006, 'pave'); return m, 1, 1, .7
    x, y, w, d = .15, .2, 1.65, .85; m.box(x, y, 0, w, d, .74, 'purewhite'); wins(m, r, x, y, .02, w, d, 4, .18, .12, .1, .15, .7, None, sill=False, kind='c'); flatroof(m, r, x, y, .74, w, d, 'trim', 'rooflight')
    m.box(.35, y + d, 0, .8, .3, .38, 'purewhite'); pan(m, 'Y', .35, y + d, .8, .3, .06, .74, .02, .16, .01, 'gWarm'); pan(m, 'X', .35, y + d, .8, .3, .04, .26, .2, .32, .01, 'cWarm'); m.box(.5, y + d + .3, .17, .5, .14, .02, 'green', bottom=True)
    m.cyl(1.35, .6, .74, .3, .03, 'concrete', 28); m.cyl(1.35, .6, .765, .22, .008, 'yellow', 28); m.cyl(1.35, .6, .768, .19, .008, 'concrete', 28); m.box(1.29, .5, .778, .03, .2, .004, 'trim'); m.box(1.38, .5, .778, .03, .2, .004, 'trim'); m.box(1.29, .585, .778, .12, .03, .004, 'trim')
    m.box(.3, .3, .74, .5, .4, .22, 'purewhite'); cross(m, 'Y', .3, .3, .5, .4, .25, .86, .16); cross(m, 'X', .3, .3, .5, .4, .2, .86, .16)
    for p in ((1.88, .3), (1.88, 1.0), (1.5, 1.8), (.2, 1.8), (.9, 1.86)): palm(m, *p, r.uniform(.45, .6), r)
    m.box(1.35, 1.35, 0, .17, .08, .07, 'purewhite'); m.box(1.35, 1.35, .03, .17, .082, .015, 'green'); return m, 2, 2, 1.1


def police(seed, modern=False):
    r = random.Random(seed); m = Mesh(); x, y, w, d = .16, .16, .62, .54
    if not modern:
        m.box(x, y, 0, w, d, .32, 'stone'); wins(m, r, x, y, .02, w, d, 1, .2, .06, .1, .16, .8, sill=False); m.hip(x, y, .32, w, d, .12, 'terradk'); m.cyl(x + w, y + d, 0, .1, .5, 'stone', 12); m.cyl(x + w, y + d, .5, .12, .03, 'trim', 12); m.dome(x + w, y + d, .53, .09, .1, 'stone', 12, 5); door(m, 'Y', x, y, w, d, .2, 0, .09, .15, 'shblue')
    else:
        m.box(x, y, 0, w, d, .4, 'white'); m.box(x - .006, y - .006, .18, w + .012, d + .012, .035, 'navy'); wins(m, r, x, y, .0, w, d, 2, .2, .09, .09, .13, .8, None, sill=False); flatroof(m, r, x, y, .4, w, d); door(m, 'Y', x, y, w, d, w / 2, 0, .1, .14, 'navy'); m.box(x + .2, y + .2, .4, .02, .02, .35, 'steel'); pan(m, 'Y', x, y, w, d, w / 2 - .05, w / 2 + .05, .22, .25, .02, 'neonB')
        car_shape(m, .3, .84, 'purewhite', 'x', .9, 'navy')
    flag(m, .86, .2, 0, .6); palm(m, .1, .88, .45, r, r=.18); return m, 1, 1, .85


def fire(seed, modern=False):
    r = random.Random(seed); m = Mesh(); x, y, w, d = .12, .14, .66, .56; wl = 'purewhite' if modern else 'brick'
    m.box(x, y, 0, w, d, .36, wl); wins(m, r, x, y, 0, w, d, 2, .18, .06, .08, .15, .7, skip0=True)
    for i in range(2): pan(m, 'Y', x, y, w, d, .06 + i * .3, .3 + i * .3, 0, .17, .012, 'red'); pan(m, 'Y', x, y, w, d, .08 + i * .3, .28 + i * .3, .09, .13, .015, 'gWarm')
    if modern: flatroof(m, r, x, y, .36, w, d)
    else: m.hip(x, y, .36, w, d, .13, 'slate')
    m.box(x + .02, y + .02, .3, .15, .15, .45, wl); m.box(x + .005, y + .005, .75, .18, .18, .025, 'trim'); m.cyl(x + .095, y + .095, .775, .12, .12, 'red', 4, 0)
    m.box(.5, .8, .015, .24, .09, .075, 'red'); m.box(.5, .825, .09, .2, .035, .015, 'steel'); palm(m, .9, .5, .45, r); return m, 1, 1, 1.0


def fountain(m, x, y, R=.2):
    m.cyl(x, y, 0, R, .045, 'marble', 28); m.cyl(x, y, .02, R * .87, .028, 'water', 28); m.cyl(x, y, 0, R * .16, .13, 'marble', 12); m.cyl(x, y, .13, R * .4, .02, 'marble', 16); m.cyl(x, y, .15, .01, .12, 'purewhite', 6, .03)


def plaza(seed):
    r = random.Random(seed); m = Mesh(); m.box(.03, .03, 0, .94, .94, .012, 'pave'); fountain(m, .5, .5)
    for p in ((.14, .14), (.86, .14), (.14, .86), (.86, .86)): m.box(p[0] - .08, p[1] - .08, .01, .16, .16, .02, 'lawn'); palm(m, *p, r.uniform(.42, .58), r, r=.19); shrub(m, p[0] + .05, p[1] + .04, .04, r, ['leafA', 'flowR', 'bougA', 'flowY'], n=34)
    lampost(m, .5, .9); lampost(m, .9, .5); [person(m, r.uniform(.25, .75), r.choice([.8, .24]), r.choice(['red', 'blue', 'trim', 'yellow'])) for _ in range(5)]; return m, 1, 1, .8


def garden(seed):
    r = random.Random(seed); m = Mesh(); m.box(.03, .03, 0, .94, .94, .01, 'lawn'); m.box(.44, .03, .008, .12, .94, .006, 'pave'); m.box(.03, .44, .008, .94, .12, .006, 'pave'); m.cyl(.5, .5, .008, .16, .008, 'pave', 20)
    tree(m, .22, .22, .5, r); tree(m, .78, .24, .42, r, ['leafA', 'bougA', 'bougB', 'bougB']); tree(m, .24, .78, .42, r); shrub(m, .72, .72, .08, r, ['leafA', 'flowY', 'flowR', 'flowY']); shrub(m, .84, .64, .05, r, ['leafA', 'bougA']); shrub(m, .64, .84, .05, r); lampost(m, .58, .58); return m, 1, 1, .7


def bigpark(seed):
    r = random.Random(seed); m = Mesh(); m.box(.03, .03, 0, 1.94, 1.94, .01, 'lawn'); m.cyl(1, 1, .006, .5, .008, 'pave', 36); m.box(.92, .03, .006, .16, 1.94, .007, 'pave'); m.box(.03, .92, .006, 1.94, .16, .007, 'pave'); fountain(m, 1, 1, .27)
    for k in range(26): a = 2 * math.pi * k / 26; (abs(math.sin(a)) > .25 and abs(math.cos(a)) > .25) and shrub(m, 1 + math.cos(a) * .58, 1 + math.sin(a) * .58, .045, r, r.choice([['leafA', 'bougA'], ['leafA', 'flowY'], ['leafA', 'flowR'], LEAF]), n=34)
    for p in ((.3, .3), (1.7, .3), (.3, 1.7)): tree(m, *p, r.uniform(.5, .62), r)
    tree(m, 1.7, 1.7, .4, r, ['leafA', 'bougA', 'bougB', 'bougB'])
    for p in ((.2, .75), (.75, .2), (1.3, .2), (1.82, .75), (1.82, 1.3), (1.3, 1.82), (.7, 1.82), (.2, 1.3)): palm(m, *p, r.uniform(.45, .6), r)
    for p in ((1.14, 1.6), (1.6, 1.14), (.86, .5), (.5, .86)): lampost(m, *p)
    return m, 2, 2, .85


def monument(seed):
    r = random.Random(seed); m = Mesh(); m.box(.08, .08, 0, .84, .84, .015, 'pave')
    for i in range(3): m.box(.26 + i * .04, .26 + i * .04, .015 + i * .03, .48 - i * .08, .48 - i * .08, .03, 'marble')
    m.box(.41, .41, .1, .18, .18, .2, 'marble'); m.cyl(.5, .5, .3, .09, .8, 'marble', 4, .045); m.cyl(.5, .5, 1.1, .045, .06, 'gold', 4, 0)
    for p in ((.14, .5), (.5, .86), (.86, .5)): shrub(m, *p, .05, r, ['leafA', 'bougA', 'bougB'], n=40)
    lampost(m, .86, .86); return m, 1, 1, 1.25


def lighthouse(seed=5):
    r = random.Random(seed); m = Mesh(); m.cyl(.5, .5, 0, .3, .05, 'stone', 18); m.box(.08, .5, 0, .3, .26, .15, 'white'); m.hip(.08, .5, .15, .3, .26, .1, 'terra'); wins(m, r, .08, .5, 0, .3, .26, 1, .15, .05, .07, .14, 1)
    z = .05; R0, R1 = .165, .105
    for i, c in enumerate(['white', 'red', 'white', 'red', 'white']): t0, t1 = i / 5, (i + 1) / 5; m.cyl(.5, .42, z + t0 * .85, R0 + (R1 - R0) * t0, .17, c, 22, R0 + (R1 - R0) * t1)
    m.cyl(.5, .42, .9, .15, .025, 'iron', 22); m.cyl(.5, .42, .925, .08, .13, 'lens', 14)
    for i in range(8): a = i * math.pi / 4; m.box(.5 + math.cos(a) * .085 - .004, .42 + math.sin(a) * .085 - .004, .925, .008, .008, .13, 'iron'); m.box(.5 + math.cos(a) * .14 - .003, .42 + math.sin(a) * .14 - .003, .925, .006, .006, .05, 'iron')
    m.dome(.5, .42, 1.055, .11, .08, 'red', 18, 5); m.cyl(.5, .42, 1.13, .008, .08, 'iron', 6); palm(m, .86, .7, .45, r); rock(m, .8, .2, .1, .1, r); return m, 1, 1, 1.3


# ------------------------------------------------------------------ utilities
def well(seed):
    r = random.Random(seed); m = Mesh(); m.cyl(.5, .5, 0, .34, .01, 'pave', 20); m.cyl(.5, .5, 0, .15, .1, 'stone', 16, cap='water')
    for x in (.36, .62): m.box(x, .49, 0, .022, .022, .28, 'wooddk')
    m.gable(.32, .36, .27, .36, .28, .11, 'terra', 'wood', 'x'); m.beam((.37, .5, .22), (.63, .5, .22), .02, 'wood'); m.box(.48, .48, .13, .04, .04, .045, 'wood'); person(m, .72, .66, 'blue'); palm(m, .16, .2, .5, r); shrub(m, .84, .24, .07, r); return m, 1, 1, .65


def tower_water(seed): r = random.Random(seed); m = Mesh(); m.box(.16, .16, 0, .68, .68, .012, 'gravel'); watertower(m, .5, .5, .62, 'sky', .22); m.box(.12, .66, 0, .2, .2, .12, 'white'); m.hip(.12, .66, .12, .2, .2, .06, 'terra', .02); shrub(m, .84, .84, .06, r); return m, 1, 1, 1.05


def waterworks(seed):
    r = random.Random(seed); m = Mesh(); m.box(.05, .05, 0, 2.9, 2.9, .01, 'paveg')
    for (x, y, R) in ((.75, 1.95, .55), (1.95, 2.2, .55), (2.2, 1.0, .5)):
        m.cyl(x, y, 0, R, .09, 'concrete', 36); m.cyl(x, y, .03, R - .04, .05, 'water', 36); m.cyl(x, y, 0, .06, .14, 'concrete', 14); m.beam((x - R + .03, y, .12), (x + R - .03, y, .12), .035, 'steel')
        for a in (.5, 1.6, 2.7): m.beam((x, y, .1), (x + math.cos(a) * (R - .05), y + math.sin(a) * (R - .05), .1), .014, 'purewhite')
    m.box(.2, .2, 0, 1.0, .6, .3, 'white'); wins(m, r, .2, .2, 0, 1.0, .6, 1, .25, .1, .1, .16, .7); flatroof(m, r, .2, .2, .3, 1.0, .6); 
    for i in range(2): m.cyl(1.5, .3 + i * .36, 0, .15, .3, 'purewhite', 20, cap='steel')
    m.beam((1.2, .5, .1), (2.2, .5, .1), .05, 'blue'); m.beam((2.2, .5, .1), (2.2, .6, .1), .05, 'blue')
    for p in ((2.85, 1.7), (2.85, 2.8), (1.3, 2.85), (.15, 2.8), (2.8, .2)): palm(m, *p, .5, r)
    return m, 3, 3, .75


def coalplant(seed):
    r = random.Random(seed); m = Mesh(); m.box(.05, .05, 0, 2.9, 2.9, .01, 'gravel'); x, y, w, d = .3, .55, 1.5, 1.0
    m.box(x, y, 0, w, d, .62, 'brick'); wins(m, r, x, y, .05, w, d, 1, .5, .1, .32, .2, .8, 'sand', sill=False); m.gable(x, y, .62, w, d, .26, 'zinc', 'brick', 'x'); m.box(x + .2, y + d / 2 - .06, .86, w - .4, .12, .08, 'trim', 'zinc')
    m.box(x + w, y + .2, 0, .5, .7, .36, 'brickdk'); m.box(x + w, y + .2, .36, .5, .7, .02, 'roofgrey')
    stack(m, 2.55, .6, 0, .12, 1.55, 'brick'); stack(m, 2.55, 1.1, 0, .12, 1.55, 'brick')
    m.cyl(.8, 2.25, 0, .42, .3, 'coal', 18, .06); m.cyl(1.5, 2.45, 0, .3, .2, 'coal', 16, .05); m.beam((1.0, 2.1, .3), (1.2, 1.5, .5), .06, 'iron')
    for i in range(3): m.box(2.1 + i * .24, 2.3, 0, .16, .3, .16, 'steel'); m.cyl(2.18 + i * .24, 2.45, .16, .03, .1, 'terradk', 8)
    palm(m, .15, 2.8, .5, r); return m, 3, 3, 1.75


def oilplant(seed):
    r = random.Random(seed); m = Mesh(); m.box(.05, .05, 0, 2.9, 2.9, .01, 'paveg'); m.box(.3, .4, 0, 1.3, .9, .7, 'zinc'); m.box(.29, .39, .5, 1.32, .92, .06, 'blue'); wins(m, r, .3, .4, 0, 1.3, .9, 2, .24, .14, .08, .2, .7, None, sill=False); flatroof(m, r, .3, .4, .7, 1.3, .9)
    for i in range(2): stack(m, 2.0 + i * .42, .55, 0, .11, 1.7, 'purewhite', 'red')
    for i in range(3): cx, cy = .6 + i * .85, 2.3; m.cyl(cx, cy, 0, .34, .34, 'purewhite', 30, cap='steel'); m.cyl(cx, cy, .27, .345, .03, 'teal', 30)
    m.box(1.8, 1.1, 0, .8, .5, .35, 'concrete'); flatroof(m, r, 1.8, 1.1, .35, .8, .5)
    for z in (.1, .16, .22): m.beam((1.6, 1.45, z), (1.8, 1.45, z), .03, 'craneR'); m.beam((.6, 1.95, z), (2.4, 1.95, z), .025, 'steel')
    return m, 3, 3, 1.9


def windturbine(seed, phase=0):
    r = random.Random(seed); m = Mesh(); m.cyl(.5, .5, 0, .13, .03, 'concrete', 16); m.cyl(.5, .5, .02, .035, 1.45, 'purewhite', 12, .02); m.box(.47, .44, 1.45, .06, .14, .06, 'purewhite')
    hx, hy, hz = .5, .6, 1.48; m.cyl(hx, hy - .01, hz - .02, .028, .04, 'purewhite', 10); shrub(m, .8, .7, .06, r); m.box(.62, .3, 0, .1, .1, .09, 'white'); return m, 1, 1, 1.65


def blades(ang):
    """Rotor only; the hub sits where windturbine() leaves it."""
    m = Mesh(); hx, hy, hz = .5, .61, 1.48; m.cyl(hx, hy, hz - .02, .024, .04, 'purewhite', 10)
    for k in range(3):
        a = ang + k * 2 * math.pi / 3; c, s = math.cos(a), math.sin(a); L = .56
        m.face([(hx - s * .018, hy, hz + c * .018), (hx + c * L * .25 - s * .034, hy, hz + s * L * .25 + c * .034), (hx + c * L, hy, hz + s * L), (hx + c * L * .25 + s * .01, hy, hz + s * L * .25 - c * .01), (hx + s * .018, hy, hz - c * .018)], 'purewhite')
    return m, 1, 1, 2.1


def solarfarm(seed):
    r = random.Random(seed); m = Mesh(); m.box(.05, .05, 0, 1.9, 1.9, .008, 'lawn')
    for j in range(6):
        for i in range(4): x, y = .14 + i * .44, .16 + j * .29; m.face([(x, y, .17), (x + .4, y, .17), (x + .4, y + .19, .05), (x, y + .19, .05)], 'solar'); m.box(x + .04, y + .06, 0, .014, .014, .12, 'steel'); m.box(x + .34, y + .06, 0, .014, .014, .12, 'steel'); m.face([(x, y + .19, .05), (x + .4, y + .19, .05), (x + .4, y + .19, .04), (x, y + .19, .04)], 'steel')
    m.box(1.75, 1.75, 0, .14, .14, .13, 'purewhite'); return m, 2, 2, .3


def geothermal(seed):
    r = random.Random(seed); m = Mesh(); m.box(.05, .05, 0, 1.9, 1.9, .008, 'gravel'); m.box(.2, .25, 0, .9, .6, .36, 'purewhite'); wins(m, r, .2, .25, 0, .9, .6, 1, .3, .12, .1, .18, .7, None, sill=False); m.gable(.2, .25, .36, .9, .6, .1, 'greenroof', 'purewhite', 'x')
    for i in range(2):
        cx, cy = 1.5, .45 + i * .62; prev = .24
        for j in range(8): t0, t1 = j / 8, (j + 1) / 8; q = lambda t: .17 + .10 * (abs(t - .72) / .72) ** 1.6; m.cyl(cx, cy, t0 * .6, q(t0), .075, 'concrete', 26, q(t1), cap='black')
    for i in range(4): m.beam((.35 + i * .25, 1.6, .07), (.35 + i * .25, .85, .07), .035, 'steel'); m.cyl(.35 + i * .25, 1.62, 0, .05, .13, 'craneR', 10)
    rock(m, 1.8, 1.8, .1, .1, r); shrub(m, 1.6, 1.7, .08, r); return m, 2, 2, .85


def pole(seed, axis='x'):
    m = Mesh(); m.box(.488, .488, 0, .024, .024, .62, 'wooddk')
    if axis == 'x': m.box(.49, .38, .55, .02, .24, .018, 'wooddk')
    else: m.box(.38, .49, .55, .24, .02, .018, 'wooddk')
    return m, 1, 1, .7


# ------------------------------------------------------------------ coast
def turn(m, n, rot):
    """Rotate a square n x n model in quarter turns. rot 0 = seaward side faces +gy."""
    c = n / 2
    def f(p):
        x, y = p[0] - c, p[1] - c
        for _ in range(rot): x, y = y, -x
        return (x + c, y + c, p[2])
    m.tf = f


def crane(m, x, y, h=.9, mt='craneR'):
    for a in ((-.13, -.15), (.13, -.15), (-.13, .15), (.13, .15)): m.box(x + a[0] - .015, y + a[1] - .015, .1, .03, .03, h - .1, mt)
    for z in (.35, .62, h - .03): m.beam((x - .13, y + .15, z), (x + .13, y + .15, z), .025, mt); m.beam((x - .13, y - .15, z), (x + .13, y - .15, z), .025, mt); m.beam((x + .13, y - .15, z), (x + .13, y + .15, z), .025, mt); m.beam((x - .13, y - .15, z), (x - .13, y + .15, z), .025, mt)
    m.beam((x - .05, y - .4, h), (x - .05, y + .75, h), .03, mt); m.beam((x + .05, y - .4, h), (x + .05, y + .75, h), .03, mt)
    for k in range(9): yy = y - .36 + k * .13; m.beam((x - .05, yy, h), (x + .05, yy + .06, h), .014, mt)
    m.beam((x, y - .1, h), (x, y - .05, h + .34), .03, mt); m.beam((x, y - .05, h + .34), (x, y + .7, h + .02), .012, 'iron'); m.beam((x, y - .05, h + .34), (x, y - .38, h + .02), .012, 'iron'); m.box(x - .05, y + .3, h - .07, .1, .1, .06, 'purewhite'); m.beam((x, y + .5, h), (x, y + .5, .35), .006, 'iron')


def piles(m, x0, y0, x1, y1, z=.1, step=.25):
    y = y0
    while y <= y1 + .01:
        x = x0
        while x <= x1 + .01: m.box(x - .02, y - .02, -.5, .04, .04, z + .5, 'wooddk'); x += step
        y += step


def quay(seed, era, rot):
    """3x3 harbour. Landward half on shore, seaward half over water."""
    r = random.Random(seed); m = Mesh(); turn(m, 3, rot); Z = .12
    if era == 0:
        m.box(.1, .05, -.3, 2.8, 1.2, .3 + Z, 'stone', 'pave'); m.box(1.0, 1.25, Z - .04, 1.0, 1.6, .04, 'plankdeck', bottom=True); piles(m, 1.05, 1.35, 1.95, 2.8, Z); 
        m.box(.35, .25, Z, .95, .6, .28, 'stone'); m.hip(.35, .25, Z + .28, .95, .6, .2, 'terra')
        for f in 'YX': wins(m, r, .35, .25, Z, .95, .6, 1, .25, .08, .1, .2, .7, 'trim')
        m.box(1.8, .3, Z, .7, .5, .2, 'wood'); m.gable(1.8, .3, Z + .2, .7, .5, .16, 'thatch', 'wood', 'x')
        crates(m, r, 1.5, 1.0, 6, Z); crates(m, r, 1.3, 1.9, 4, Z); crates(m, r, 1.75, 2.4, 4, Z)
        for i in range(4): m.cyl(2.3 + (i % 2) * .09, 1.0 + (i // 2) * .09, Z, .035, .07, 'wood', 10)
        m.beam((1.9, 1.7, Z), (1.9, 1.7, Z + .55), .035, 'wooddk'); m.beam((1.9, 1.7, Z + .5), (2.25, 1.9, Z + .7), .025, 'wooddk'); top = 1.0
    elif era == 1:
        m.box(.05, .05, -.3, 2.9, 1.9, .3 + Z, 'stonedk', 'paveg'); m.box(1.0, 1.95, -.3, 1.0, .95, .3 + Z, 'stonedk', 'paveg')
        for i in range(2): m.box(.2 + i * 1.35, .2, Z, 1.2, .7, .34, 'brick'); m.gable(.2 + i * 1.35, .2, Z + .34, 1.2, .7, .2, 'zinc', 'brick', 'x'); wins(m, r, .2 + i * 1.35, .2, Z, 1.2, .7, 1, .3, .1, .12, .22, .7, 'sand')
        crane(m, .6, 1.5, .85, 'iron'); crane(m, 2.35, 1.5, .85, 'iron')
        for i in range(5): crates(m, r, 1.0 + i * .25, 1.35, 4, Z)
        lampost(m, 1.5, 2.8, .3); top = 1.4
    else:
        m.box(.02, .02, -.3, 2.96, 2.3, .3 + Z, 'concrete', 'paveg'); crane(m, .75, 1.95, 1.05); crane(m, 2.2, 1.95, 1.05)
        cols = ['craneR', 'blue', 'green', 'orange', 'steel', 'yellow', 'teal']
        for i in range(6):
            for j in range(3):
                for k in range(r.randint(1, 4)): m.box(.2 + i * .3, 1.05 + j * .13, Z + k * .1, .27, .11, .098, r.choice(cols))
        m.box(.2, .15, Z, 1.5, .7, .32, 'purewhite'); m.gable(.2, .15, Z + .32, 1.5, .7, .1, 'greenroof', 'purewhite', 'x'); m.box(2.1, .2, Z, .6, .5, .5, 'white'); wins(m, r, 2.1, .2, Z, .6, .5, 2, .22, .1, .1, .14, .8); flatroof(m, r, 2.1, .2, Z + .5, .6, .5); top = 1.65
    return m, 3, 3, top


def wharf(seed, rot, modern=False):
    r = random.Random(seed); m = Mesh(); turn(m, 2, rot); Z = .1
    m.box(.1, .05, -.3, 1.8, .85, .3 + Z, 'stone', 'plankdeck'); m.box(.75, .9, Z - .035, .5, 1.0, .035, 'plankdeck', bottom=True); piles(m, .78, 1.0, 1.22, 1.85, Z, .22)
    wl = 'white' if modern else 'wood'; m.box(.2, .15, Z, .7, .45, .2, wl); m.gable(.2, .15, Z + .2, .7, .45, .15, 'greenroof' if modern else 'rust', wl, 'x'); wins(m, r, .2, .15, Z, .7, .45, 1, .2, .07, .08, .18, .8)
    for i in range(3): m.beam((1.15 + i * .22, .3, Z), (1.15 + i * .22, .3, Z + .16), .015, 'wooddk'); m.beam((1.15 + i * .22, .6, Z), (1.15 + i * .22, .6, Z + .16), .015, 'wooddk'); m.beam((1.15 + i * .22, .3, Z + .16), (1.15 + i * .22, .6, Z + .16), .01, 'sail')
    crates(m, r, 1.5, .75, 5, Z); crates(m, r, .95, 1.5, 3, Z)
    for (x, y, c) in ((.5, 1.3, 'blue'), (1.5, 1.4, 'red')): m.box(x - .07, y - .2, 0, .14, .36, .06, c, 'wood'); m.beam((x, y, .05), (x, y, .34), .012, 'wooddk'); m.box(x - .04, y - .12, .06, .08, .1, .06, 'white')
    return m, 2, 2, .7


def resort(seed, era):
    r = random.Random(seed); m = Mesh(); fl = {1: 3, 2: 6, 3: 8}[era]; wl = {1: 'butter', 2: 'purewhite', 3: 'purewhite'}[era]
    for (x, y, w, d, f) in ((.2, .2, 2.4, .6, fl), (.2, .8, .6, 1.3, max(2, fl - 1))):
        m.box(x, y, 0, w, d, f * FH + .04, wl); wins(m, r, x, y, .02, w, d, f, FH, .075, .1, .15, .65, 'trim', balcony=.85, kind='g' if era < 3 else 'c')
        if era == 3: flatroof(m, r, x, y, f * FH + .04, w, d, garden=True)
        else: m.hip(x, y, f * FH + .04, w, d, .18, 'terra')
    m.box(1.0, 1.0, 0, 1.8, 1.8, .012, 'pave'); m.box(1.25, 1.2, .01, .9, .55, .012, 'water'); m.cyl(2.2, 1.6, .01, .28, .013, 'water', 26); m.cyl(1.5, 1.45, .015, .1, .02, 'lawn', 16); palm(m, 1.5, 1.45, .4, r)
    for i in range(9): x, y = 1.15 + (i % 5) * .36, 2.05 + (i // 5) * .35; umbrella(m, x, y, ['awnR', 'awnW', 'awnB', 'awnY'][i % 4]); m.box(x + .03, y + .02, .012, .03, .1, .015, 'trim')
    for p in ((2.85, .3), (2.85, 1.0), (2.85, 2.1), (2.8, 2.85), (1.9, 2.85), (1.0, 2.88), (.15, 2.4), (.5, 2.7)): palm(m, *p, r.uniform(.5, .7), r)
    shrub(m, .95, 2.4, .09, r, ['leafA', 'bougA', 'bougB']); return m, 3, 3, fl * FH + .5


def airfield(seed):
    r = random.Random(seed); m = Mesh(); m.box(.05, 1.9, 0, 5.9, .9, .008, 'asphalt')
    for i in range(14): m.box(.35 + i * .4, 2.33, .008, .22, .03, .002, 'trim')
    for i in range(5): m.box(.12, 2.0 + i * .15, .008, .16, .07, .002, 'trim'); m.box(5.7, 2.0 + i * .15, .008, .16, .07, .002, 'trim')
    m.box(1.0, 1.1, 0, 4.0, .8, .007, 'paveg'); m.box(.3, .2, 0, 2.6, .6, .3, 'purewhite'); wins(m, r, .3, .2, .02, 2.6, .6, 1, .26, .16, .16, .2, .85, None, sill=False, kind='c'); m.box(.26, .16, .3, 2.7, .72, .03, 'blue', 'rooflight', True)
    m.cyl(3.35, .5, 0, .09, .75, 'white', 14); m.cyl(3.35, .5, .75, .1, .16, 'cWarm', 12, .16); m.cyl(3.35, .5, .91, .17, .03, 'white', 14); m.cyl(3.35, .5, .94, .008, .2, 'red', 6)
    for i in range(2): x = 3.9 + i * .95; m.box(x, .25, 0, .85, .6, .18, 'zinc'); m.gable(x, .25, .18, .85, .6, .2, 'zinc', 'zinc', 'y'); pan(m, 'Y', x, .25, .85, .6, .12, .73, 0, .17, .01, 'navy')
    for p in ((1.5, 1.4), (2.7, 1.4)): plane_shape(m, p[0], p[1], .02, 1.0)
    return m, 6, 3, 1.2


# ------------------------------------------------------------------ construction, bridges
def scaffold(seed, n, stage, modern):
    r = random.Random(seed); m = Mesh(); a, s = .1, n - .2; fl = (1 if stage == 0 else 2) + (n - 1) * (1 + stage) * (2 if modern else 1); mt = 'steel' if modern else 'wood'; fl = fl if modern else min(fl, 2 + stage)
    m.box(a, a, 0, s, s, .012, 'dirt'); step = .3 if n > 1 else .26
    k = max(2, int(s / step)); q = s / k
    if modern:
        for f in range(fl):
            m.box(a + .04, a + .04, f * FH, s - .08, s - .08, .018, 'concrete', bottom=True)
            for i in range(k + 1):
                for j in range(k + 1): m.box(a + .04 + i * (s - .1) / k, a + .04 + j * (s - .1) / k, f * FH, .02, .02, FH, 'concrete')
        if stage: m.box(a + .04, a + .04, 0, s - .08, s - .08, max(FH, (fl - 2) * FH), 'concretedk')
        if n > 1:
            h = fl * FH + .55; x, y = a + .1, a + .1; m.box(x, y, 0, .05, .05, h, 'yellow'); m.beam((x - .3, y + .025, h), (x + 1.2, y + .025, h), .04, 'yellow'); m.box(x - .3, y - .02, h - .08, .12, .09, .08, 'concretedk'); m.beam((x + .02, y + .02, h + .16), (x + 1.1, y + .02, h), .01, 'iron'); m.beam((x + .02, y + .02, h), (x + .02, y + .02, h + .16), .03, 'yellow'); m.beam((x + .9, y + .025, h), (x + .9, y + .025, h - .35), .006, 'iron'); m.box(x + .82, y - .02, h - .4, .16, .08, .03, 'craneR')
    else:
        m.box(a + .08, a + .08, 0, s - .16, s - .16, FH * (.4 + stage * fl * .8), r.choice(['stone', 'cream', 'brick']), 'plankdeck')
    for f in range(fl + 1):
        z = (f + 1) * FH * .9
        for i in range(k + 1):
            for (x, y) in ((a + i * q, a + s), (a + s, a + i * q)): m.box(x - .006, y - .006, 0, .012, .012, (fl + 1) * FH * .9, mt)
        m.beam((a, a + s, z), (a + s, a + s, z), .012, mt); m.beam((a + s, a, z), (a + s, a + s, z), .012, mt); m.box(a, a + s - .035, z - .02, s, .04, .008, 'plankdeck', bottom=True); m.box(a + s - .035, a, z - .02, .04, s, .008, 'plankdeck', bottom=True)
    crates(m, r, .2, n - .08, 3); return m, n, n, (fl + 1) * FH + (.75 if modern and n > 1 else .1)


def bridge(era, axis):
    m = Mesh(); Z = .18; mt = {0: 'wooddk', 1: 'stone', 2: 'concrete'}[era]; tp = {0: 'plankdeck', 1: 'paveg', 2: 'asphalt'}[era]
    def b(x, y, z, w, d, h, a, t=None):
        m.box(x, y, z, w, d, h, a, t, True) if axis == 'x' else m.box(y, x, z, d, w, h, a, t, True)
    b(0, .12, Z - .05, 1, .76, .05, mt, tp)
    if era == 2:
        for i in range(3): b(.08 + i * .34, .485, Z, .17, .025, .002, 'yellow')
        b(.4, .22, -.7, .2, .14, .7 + Z - .05, mt); b(.4, .64, -.7, .2, .14, .7 + Z - .05, mt); b(.36, .16, Z - .1, .28, .68, .05, mt)
    elif era == 1: b(.3, .14, -.7, .4, .72, .7 + Z - .1, mt); b(.2, .13, Z - .1, .6, .74, .05, mt)
    else:
        for i in (.15, .65):
            for j in (.2, .74): b(i, j, -.7, .05, .05, .7 + Z, mt)
    for j in (.12, .85): b(0, j, Z, 1, .03, .05 if era else .012, mt)
    if era == 0:
        for i in range(5):
            for j in (.12, .85): b(i * .22 + .04, j, Z, .02, .02, .07, mt)
        for j in (.12, .85): b(0, j, Z + .06, 1, .018, .014, mt)
    return m, 1, 1, .35


# ------------------------------------------------------------------ nature
def jungle(seed, n=1, kind='jungle'):
    r = random.Random(seed); m = Mesh(); pts = []; k = {'jungle': 7, 'palm': 5, 'pine': 8, 'mixed': 7, 'scrub': 8}[kind]; gap = {'jungle': .24, 'palm': .27, 'pine': .2, 'mixed': .23, 'scrub': .2}[kind]
    tries = 0
    while len(pts) < k and tries < 200:
        tries += 1; p = (r.uniform(.08, .92), r.uniform(.08, .92))
        if all(math.hypot(p[0] - q[0], p[1] - q[1]) > gap for q in pts): pts.append(p)
    for i, p in enumerate(sorted(pts, key=lambda q: q[0] + q[1])):
        if kind == 'jungle': tree(m, *p, r.uniform(.44, .74), r, r.choice([LEAF, LEAF, ['leafC', 'leafA', 'leafA', 'leafB'], ['leafA', 'leafB', 'leafD', 'leafD']]), n=80, spread=1.18)
        elif kind == 'palm': palm(m, *p, r.uniform(.45, .8), r)
        elif kind == 'pine': pine(m, *p, r.uniform(.45, .8), r)
        elif kind == 'mixed': palm(m, *p, r.uniform(.5, .8), r) if i % 2 else tree(m, *p, r.uniform(.38, .58), r, n=70, spread=1.2)
        else: shrub(m, *p, r.uniform(.06, .11), r, r.choice([LEAF, LEAF, ['leafA', 'bougA', 'bougB'], ['leafA', 'flowY']]), n=60)
    if kind in ('jungle', 'mixed', 'palm'):
        for _ in range(5): shrub(m, r.uniform(.08, .92), r.uniform(.08, .92), r.uniform(.06, .1), r, n=44)
    return m, 1, 1, {'jungle': .85, 'palm': 1.1, 'pine': .95, 'mixed': 1.1, 'scrub': .3}[kind]


def rocks(seed, big=False):
    r = random.Random(seed); m = Mesh(); k = 4 if not big else 5
    for i in range(k): q = r.uniform(.1, .2) * (1.45 if big else 1); rock(m, r.uniform(.25, .75), r.uniform(.25, .75), q, q * r.uniform(.8, 1.7) * (1.2 if big else 1), r)
    return m, 1, 1, .7


# ------------------------------------------------------------------ movers (centred on 0,0; heading is applied by rotate())
def spin(m, ang):
    c, s = math.cos(ang), math.sin(ang); m.tf = lambda p: (p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2])


def car_shape(m, x, y, col, axis='x', k=1.0, roof=None):
    L, W = .13 * k, .062 * k; bx = lambda u, v, z, l, w, h, c: m.box(x + u, y + v, z, l, w, h, c) if axis == 'x' else m.box(x + v, y + u, z, w, l, h, c)
    bx(0, 0, .012 * k, L, W, .026 * k, col); bx(L * .22, W * .08, .038 * k, L * .5, W * .84, .024 * k, 'gOff'); bx(L * .27, W * .12, .062 * k, L * .4, W * .76, .004, roof or col)


def plane_shape(m, x, y, z, k=1.0, jet=True, col='purewhite', stripe='blue'):
    """Nose toward +x."""
    f = lambda px, py, pz: (x + px * k, y + py * k, z + pz * k)
    n = 10; prof = [(-.36, .008), (-.28, .03), (-.1, .042), (.2, .042), (.3, .03), (.36, .008)]
    for (a, ra), (b, rb) in zip(prof, prof[1:]):
        for i in range(n):
            t0, t1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            m.face([f(a, ra * math.cos(t0), .06 + ra * math.sin(t0)), f(a, ra * math.cos(t1), .06 + ra * math.sin(t1)), f(b, rb * math.cos(t1), .06 + rb * math.sin(t1)), f(b, rb * math.cos(t0), .06 + rb * math.sin(t0))], stripe if i in (0, 4) else col)
    sw = .16 if jet else .02
    for s in (1, -1):
        m.face([f(.1, .03 * s, .05), f(-.04, .03 * s, .05), f(-.04 - sw, .36 * s, .065), f(.04 - sw, .36 * s, .065)], col); m.face([f(-.27, .01 * s, .07), f(-.34, .01 * s, .07), f(-.38, .13 * s, .075), f(-.33, .13 * s, .075)], col)
        if jet: m.box(*[a - b for a, b in zip(f(.0, .13 * s, .02), (0, .015 * k, 0))], .08 * k, .03 * k, .025 * k, 'steel')
    m.face([f(-.26, 0, .09), f(-.35, 0, .09), f(-.39, 0, .2), f(-.33, 0, .2)], stripe)
    if not jet: m.face([f(.37, -.07, .05), f(.37, .07, .07), f(.37, .07, .055), f(.37, -.07, .065)], 'black')


def vehicle(kind, ang):
    m = Mesh(); spin(m, ang)
    if kind == 'cart':
        m.box(-.09, -.03, .025, .1, .06, .035, 'wood', 'wooddk'); [m.box(-.07 + i * .06, s * .035 - .004, 0, .035, .008, .035, 'wooddk') for i in (0, 1) for s in (-1, 1)]; crates(m, random.Random(4), -.05, 0, 3, .05)
        m.box(.03, -.014, .035, .07, .028, .035, 'horse'); m.box(.09, -.009, .06, .022, .018, .035, 'horse'); [m.box(.035 + i * .05, s * .009 - .004, 0, .008, .008, .036, 'horse') for i in (0, 1) for s in (-1, 1)]; person(m, -.0, 0, 'cream', .06)
    elif kind == 'carriage': m.box(-.1, -.032, .03, .1, .064, .06, 'black'); m.box(-.085, -.034, .05, .07, .068, .025, 'gWarm'); m.box(-.11, -.036, .09, .12, .072, .008, 'black'); m.box(.03, -.014, .035, .07, .028, .035, 'horse'); m.box(.09, -.009, .06, .022, .018, .035, 'horse')
    elif kind == 'vintage': c = 'navy'; m.box(-.075, -.03, .014, .15, .06, .02, 'black'); m.box(-.065, -.026, .03, .085, .052, .045, c); m.box(-.055, -.028, .048, .065, .056, .02, 'gOff'); m.box(.02, -.018, .03, .05, .036, .025, c); m.box(-.07, -.03, .075, .1, .06, .006, 'black')
    elif kind == 'oldtruck': m.box(-.11, -.034, .02, .13, .068, .05, 'wood', 'wooddk'); m.box(.02, -.03, .02, .045, .06, .06, 'green'); m.box(.063, -.02, .02, .035, .04, .032, 'green'); m.box(.025, -.031, .05, .03, .062, .02, 'gOff'); crates(m, random.Random(2), -.05, 0, 4, .06)
    elif kind.startswith('car'): car_shape(m, -.065, -.031, {'carR': 'red', 'carB': 'blue', 'carW': 'purewhite', 'carY': 'yellow'}[kind], 'x', 1.0); m.box(.062, -.024, .02, .004, .012, .008, 'lamp'); m.box(.062, .012, .02, .004, .012, .008, 'lamp')
    elif kind == 'bus': m.box(-.13, -.036, .015, .26, .072, .075, 'yellow'); m.box(-.125, -.038, .05, .25, .076, .024, 'gWarm'); m.box(-.13, -.036, .09, .26, .072, .006, 'purewhite')
    elif kind == 'truck': m.box(-.15, -.038, .02, .2, .076, .09, 'purewhite'); m.box(-.15, -.039, .05, .2, .078, .02, 'craneR'); m.box(.06, -.034, .016, .06, .068, .065, 'blue'); m.box(.09, -.035, .045, .031, .07, .026, 'gOff')
    elif kind == 'pod': m.dome(-.03, 0, .02, .045, .045, 'purewhite', 14, 5); m.dome(.03, 0, .02, .045, .045, 'cCool', 14, 5); m.box(-.05, -.04, .008, .1, .08, .014, 'purewhite')
    elif kind == 'podvan': m.box(-.09, -.04, .012, .18, .08, .075, 'purewhite'); m.box(-.092, -.041, .045, .184, .082, .018, 'tCool')
    return m, .22


def hullshape(m, L, W, h, mt, deck, z=0, sheer=.03):
    n = 8; pts = []
    for i in range(n + 1): t = i / n; w = W / 2 * (1 - max(0, (t - .55) / .45) ** 2.2) * (.82 + .18 * min(1, t * 4)); pts.append((-L / 2 + L * t, w, z + h + sheer * abs(t - .4) * 2))
    for s in (1, -1):
        for a, b in zip(pts, pts[1:]): m.face([(a[0] * .97, a[1] * s * .7, z - .05), (b[0] * .95, b[1] * s * .7, z - .05), (b[0], b[1] * s, b[2]), (a[0], a[1] * s, a[2])], mt)
    for a, b in zip(pts, pts[1:]): m.face([(a[0], -a[1], a[2] - .015), (b[0], -b[1], b[2] - .015), (b[0], b[1], b[2] - .015), (a[0], a[1], a[2] - .015)], deck)
    a = pts[0]; m.face([(a[0] * .97, -a[1] * .7, z - .05), (a[0] * .97, a[1] * .7, z - .05), (a[0], a[1], a[2]), (a[0], -a[1], a[2])], mt)


def sailset(m, x, z, w, h, belly=.05, mt='sail'):
    n = 4
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n; b0, b1 = belly * math.sin(math.pi * t0), belly * math.sin(math.pi * t1)
        m.face([(x + b0, -w / 2, z + h * t0), (x + b0, w / 2, z + h * t0), (x + b1, w / 2 * .95, z + h * t1), (x + b1, -w / 2 * .95, z + h * t1)], mt)
    m.beam((x, -w / 2 - .01, z + h), (x, w / 2 + .01, z + h), .012, 'wooddk')


def boat(kind, ang):
    m = Mesh(); spin(m, ang); H = .6; R = .5; r = random.Random(3)
    if kind == 'galleon':
        hullshape(m, .95, .27, .12, 'hull', 'plankdeck', 0, .09); m.box(-.46, -.1, .12, .2, .2, .1, 'hull', 'plankdeck'); m.box(-.465, -.08, .15, .01, .16, .04, 'gWarm')
        for x, h in ((.24, .72), (0, .85), (-.26, .62)): m.beam((x, 0, .1), (x, 0, .1 + h), .02, 'wooddk'); sailset(m, x + .015, .2, .32, h * .36); sailset(m, x + .015, .2 + h * .4, .25, h * .26); sailset(m, x + .015, .2 + h * .7, .17, h * .14)
        m.beam((.42, 0, .2), (.64, 0, .3), .014, 'wooddk'); m.face([(.62, 0, .29), (.3, 0, .32), (.26, 0, .7)], 'sail'); H, R = 1.05, .7
    elif kind == 'steamer':
        hullshape(m, 1.15, .27, .13, 'black', 'plankdeck', 0, .05); m.box(-.22, -.09, .12, .5, .18, .08, 'white'); m.box(-.12, -.075, .2, .32, .15, .06, 'white'); m.box(-.21, -.092, .145, .48, .184, .02, 'gWarm'); m.box(.12, -.08, .26, .07, .16, .05, 'wood')
        for x in (-.04, .05): m.cyl(x, 0, .24, .03, .2, 'craneR', 12, cap='black'); m.cyl(x, 0, .4, .031, .04, 'black', 12)
        for x in (.38, -.4): m.beam((x, 0, .1), (x, 0, .6), .014, 'wooddk')
        crates(m, r, .38, 0, 5, .13); crates(m, r, -.36, 0, 5, .13); H, R = .75, .7
    elif kind == 'container':
        hullshape(m, 1.7, .34, .15, 'navy', 'craneR', 0, .03); m.box(-.76, -.13, .14, .16, .26, .3, 'purewhite'); m.box(-.605, -.12, .36, .006, .24, .04, 'gWarm'); m.box(-.72, -.03, .44, .06, .06, .1, 'craneR'); cols = ['craneR', 'blue', 'green', 'orange', 'steel', 'yellow', 'teal']
        for i in range(6):
            for j in range(4):
                for k in range(r.randint(2, 4)): m.box(-.54 + i * .2, -.15 + j * .075, .14 + k * .06, .185, .07, .058, r.choice(cols))
        H, R = .7, 1.0
    elif kind == 'cruise':
        hullshape(m, 1.9, .34, .15, 'purewhite', 'rooflight', 0, .04)
        for k in range(5): q = k * .07; m.box(-.78 + q * .5, -.14 + k * .006, .14 + k * .062, 1.35 - q * 1.6, .28 - k * .012, .06, 'purewhite'); m.box(-.77 + q * .5, -.142 + k * .006, .158 + k * .062, 1.33 - q * 1.6, .284 - k * .012, .024, 'gWarm')
        m.box(-.4, -.05, .45, .16, .1, .14, 'navy'); m.box(-.05, -.07, .452, .22, .14, .008, 'water'); m.box(.3, -.11, .4, .06, .22, .05, 'gOff'); H, R = .75, 1.1
    elif kind == 'sailboat': hullshape(m, .4, .11, .05, 'purewhite', 'wood', 0, .02); m.beam((.02, 0, .04), (.02, 0, .52), .01, 'steel'); m.face([(.01, 0, .09), (-.17, .02, .09), (.01, 0, .5)], 'purewhite'); m.face([(.03, 0, .48), (.2, 0, .07), (.05, .025, .08)], 'sail'); m.box(-.06, -.025, .05, .09, .05, .02, 'purewhite'); H, R = .6, .35
    elif kind == 'fishing': hullshape(m, .4, .13, .06, 'blue', 'wood', 0, .04); m.box(-.12, -.035, .05, .1, .07, .08, 'white'); m.box(-.018, -.03, .09, .004, .06, .03, 'gWarm'); m.beam((.05, 0, .05), (.05, 0, .3), .01, 'wooddk'); m.beam((.05, 0, .28), (-.14, .06, .18), .007, 'wooddk'); m.beam((.05, 0, .28), (-.14, -.06, .18), .007, 'wooddk'); H, R = .4, .35
    elif kind == 'dory': hullshape(m, .3, .1, .045, 'wood', 'wooddk', 0, .03); person(m, -.02, 0, 'cream', .04); person(m, .06, 0, 'blue', .04); m.beam((0, 0, .03), (0, 0, .32), .008, 'wooddk'); m.face([(0, 0, .3), (-.02, .0, .07), (-.13, .03, .08)], 'sail'); H, R = .4, .3
    elif kind == 'yacht': hullshape(m, .62, .16, .08, 'purewhite', 'wood', 0, .04); m.box(-.2, -.055, .075, .32, .11, .05, 'purewhite'); m.box(-.19, -.057, .088, .31, .114, .022, 'cWarm'); m.box(-.15, -.045, .125, .19, .09, .035, 'purewhite'); m.box(-.14, -.047, .133, .18, .094, .016, 'cOff'); H, R = .4, .45
    return m, R, H


def aircraft(kind, ang):
    m = Mesh(); spin(m, ang); plane_shape(m, 0, 0, 0, 1.0 if kind == 'prop' else 1.35, kind != 'prop', 'purewhite', 'craneR' if kind == 'prop' else 'blue'); return m, .55
