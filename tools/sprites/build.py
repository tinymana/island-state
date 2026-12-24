"""python3 build.py <outdir> [name-prefix ...]   Renders every sprite pass to <outdir>/raw."""
import sys, os, json, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import *
from models import *

R = {}   # name -> thunk
AW1, AW2, AW3 = ('awnR', 'awnW'), ('awnG', 'awnW'), ('awnB', 'awnW')

# --- era 0: colonial 1800-1899
R['r1_e0_a'] = lambda: hut(1); R['r1_e0_b'] = lambda: cottage(2, 'cream'); R['r1_e0_c'] = lambda: cottage(5, 'sand', shutter='shblue', porch=False); R['r1_e0_d'] = lambda: hut(6)
R['r2_e0_a'] = lambda: block(11, 1, 2, 'cream', 'terra', 'stone', 'shgreen', .5, trees=1); R['r2_e0_b'] = lambda: block(12, 1, 3, 'rose', 'terra', None, 'shblue', .5, trees=1)
R['r3_e0_a'] = lambda: courtyard(13, 'cream', 3); R['r3_e0_b'] = lambda: courtyard(14, 'butter', 3, shutter='shblue')
R['c1_e0_a'] = lambda: block(21, 1, 1, 'stone', 'terra', shop=AW1, trees=1); R['c1_e0_b'] = lambda: block(22, 1, 2, 'cream', 'terra', shop=AW2, shutter='shgreen', trees=1)
R['c1_e0_c'] = lambda: block(25, 1, 2, 'ochre', 'flat', 'stone', shop=AW3, shutter='shblue', trees=1); R['c1_e0_d'] = lambda: market(26); R['r1_e0_e'] = lambda: cottage(7, 'white', 'thatch', 'shgreen'); R['r1_e0_f'] = lambda: cottage(8, 'butter', 'terradk', 'shbrown', floors=2)
R['c2_e0_a'] = lambda: courtyard(23, 'white', 2, shutter='shblue'); R['c2_e0_b'] = lambda: block(24, 1, 3, 'butter', 'terra', 'stone', 'shgreen', .6, AW1, trees=1)
R['i1_e0_a'] = lambda: factory(31, 1, 'wood', 'gable', 0, metal='rust'); R['i1_e0_b'] = lambda: factory(32, 1, 'stone', 'gable', 1, metal='terra')
R['i2_e0_a'] = lambda: factory(33, 2, 'brick', 'gable', 1, tower=True, floors=2); R['i2_e0_b'] = lambda: factory(34, 2, 'stone', 'gable', 1, metal='slate')
# --- era 1: 1900-1949
R['r1_e1_a'] = lambda: cottage(41, 'sky', 'terra', 'trim'); R['r1_e1_b'] = lambda: cottage(42, 'butter', 'greenroof', 'shgreen'); R['r1_e1_c'] = lambda: cottage(43, 'coral', 'terra', 'shgreen', floors=2)
R['r2_e1_a'] = lambda: block(51, 1, 3, 'mint', 'flat', balcony=.5, trees=1, bands='trim'); R['r2_e1_b'] = lambda: block(52, 1, 4, 'butter', 'terra', balcony=.4, shutter='shgreen', trees=1)
R['r3_e1_a'] = lambda: block(53, 2, 6, 'coral', 'flat', 'stone', balcony=.35, bands='trim', trees=5); R['r3_e1_b'] = lambda: courtyard(54, 'cream', 6)
R['c1_e1_a'] = lambda: block(61, 1, 2, 'ochre', 'flat', shop=AW1, trees=1, signs=['shblue']); R['c1_e1_b'] = lambda: block(62, 1, 2, 'brick', 'flat', shop=AW3, trees=1, signs=['shgreen'])
R['c2_e1_a'] = lambda: block(63, 2, 4, 'butter', 'flat', 'stone', shop=AW1, trees=4, bands='trim', signs=['neonA']); R['c2_e1_b'] = lambda: block(64, 2, 4, 'brick', 'flat', 'stone', shop=AW2, trees=4, signs=['shblue'])
R['c3_e1_a'] = lambda: block(65, 2, 0, 'cream', 'spire', 'stone', shop=(), trees=4, setback=[(1, 5), (.72, 5), (.48, 3)], ww=.05, pitch=.115); R['c3_e1_b'] = lambda: block(66, 2, 0, 'sand', 'flat', 'stone', shop=AW1, trees=4, setback=[(1, 6), (.7, 4)], pitch=.12)
R['i1_e1_a'] = lambda: factory(71, 1, 'brick', 'saw', 1); R['i1_e1_b'] = lambda: factory(72, 1, 'brickdk', 'gable', 0)
R['i2_e1_a'] = lambda: factory(73, 2, 'brick', 'saw', 2, floors=2); R['i2_e1_b'] = lambda: factory(74, 2, 'brickdk', 'gable', 1, tower=True, floors=3)
R['i3_e1_a'] = lambda: factory(75, 3, 'brick', 'saw', 3, floors=3, tower=True)
# --- era 2: 1950-1999
R['r1_e2_a'] = lambda: cottage(81, 'white', 'terra', None, True, modern=True); R['r1_e2_b'] = lambda: cottage(82, 'cream', 'terra', 'shbrown', floors=2, modern=True); R['r1_e2_c'] = lambda: cottage(83, 'mint', 'rooflight', None, modern=True)
R['r2_e2_a'] = lambda: block(91, 1, 5, 'white', 'flat', balcony=.8, trees=1, trim='trim'); R['r2_e2_b'] = lambda: block(92, 1, 5, 'sand', 'flat', balcony=.6, trees=1, bands='trim')
R['r3_e2_a'] = lambda: slab(93, 11); R['r3_e2_b'] = lambda: block(94, 2, 13, 'cream', 'flat', 'concrete', balcony=.55, trees=5, inset=.3, bands='trim'); 
R['c1_e2_a'] = lambda: block(101, 1, 2, 'white', 'flat', shop=AW3, trees=1, signs=['neonA'], cornice=False); R['c1_e2_b'] = lambda: block(102, 1, 2, 'ochre', 'flat', shop=AW1, trees=1, signs=['neonB'])
R['c2_e2_a'] = lambda: block(103, 2, 6, 'concrete', 'flat', 'white', shop=(), trees=4, ww=.1, pitch=.125, signs=['neonB']); R['c2_e2_b'] = lambda: block(104, 2, 5, 'white', 'flat', shop=AW1, trees=4, bands='sky', ww=.1, pitch=.13)
R['c3_e2_a'] = lambda: glasstower(105, 16, crown='step'); R['c3_e2_b'] = lambda: block(106, 2, 15, 'concrete', 'flat', 'concretedk', shop=(), trees=4, ww=.075, wh=.12, pitch=.1, inset=.26, trim=None)
R['i1_e2_a'] = lambda: factory(111, 1, 'white', 'flat', 0, 1); R['i1_e2_b'] = lambda: factory(112, 1, 'zinc', 'gable', 0, metal='greenroof')
R['i2_e2_a'] = lambda: factory(113, 2, 'concrete', 'saw', 1, 2, band='red'); R['i2_e2_b'] = lambda: factory(114, 2, 'zinc', 'gable', 1, 1, metal='redroof', band='red')
R['i3_e2_a'] = lambda: factory(115, 3, 'concrete', 'flat', 3, 3, floors=3, band='red')
# --- era 3: 2000-2049
R['r1_e3_a'] = lambda: villa_modern(121); R['r1_e3_b'] = lambda: cottage(122, 'purewhite', 'terra', None, True, 2, modern=True); R['r1_e3_c'] = lambda: villa_modern(123, 'sand')
R['r2_e3_a'] = lambda: block(131, 1, 6, 'purewhite', 'flat', balcony=.9, trees=1, solar=True, ww=.08); R['r2_e3_b'] = lambda: block(132, 1, 5, 'purewhite', 'flat', 'stone', balcony=.8, trees=1, garden=True, ww=.08)
R['r3_e3_a'] = lambda: glasstower(133, 18, round_=True, frame_='purewhite'); R['r3_e3_b'] = lambda: block(134, 2, 17, 'purewhite', 'flat', 'stone', balcony=.75, trees=5, inset=.32, garden=True, ww=.08)
R['c1_e3_a'] = lambda: block(141, 1, 2, 'purewhite', 'flat', shop=('awnB',), trees=1, ww=.1, solar=True, signs=['neonB']); R['c1_e3_b'] = lambda: block(142, 1, 3, 'concrete', 'flat', shop=('awnY', 'awnW'), trees=1, ww=.09, signs=['neonA'])
R['c2_e3_a'] = lambda: glasstower(143, 6, crown='flat', frame_='purewhite'); R['c2_e3_b'] = lambda: block(144, 2, 5, 'purewhite', 'flat', shop=(), trees=4, ww=.11, pitch=.13, solar=True, kind='c', trim=None)
R['c3_e3_a'] = lambda: glasstower(145, 22, crown='step'); R['c3_e3_b'] = lambda: glasstower(146, 24, round_=True, crown='taper')
R['i1_e3_a'] = lambda: factory(151, 1, 'purewhite', 'solar', 0, 1); R['i1_e3_b'] = lambda: factory(152, 1, 'steel', 'flat', 0, 0)
R['i2_e3_a'] = lambda: factory(153, 2, 'purewhite', 'solar', 0, 2, floors=2); R['i2_e3_b'] = lambda: factory(154, 2, 'steel', 'flat', 1, 1, band='blue')
R['i3_e3_a'] = lambda: factory(155, 3, 'purewhite', 'solar', 1, 3, floors=3, band='blue')
# --- era 4: 2050+
R['r1_e4_a'] = lambda: villa_modern(161, 'purewhite', True); R['r1_e4_b'] = lambda: villa_modern(162, 'mint', True)
R['r2_e4_a'] = lambda: terraces(171, 3, 1); R['r2_e4_b'] = lambda: block(172, 1, 6, 'purewhite', 'flat', balcony=.6, trees=1, garden=True, greens=4, kind='t', trim=None, sill=False) if False else terraces(173, 4, 1)
R['r3_e4_a'] = lambda: shell(174, 20); R['r3_e4_b'] = lambda: glasstower(175, 18, green=True, kind='t', frame_='purewhite')
R['c1_e4_a'] = lambda: block(181, 1, 3, 'purewhite', 'flat', shop=(), trees=1, garden=True, ww=.1, kind='t', trim=None, signs=['neonB']); R['c1_e4_b'] = lambda: terraces(182, 2, 1)
R['c2_e4_a'] = lambda: terraces(183, 4, 2); R['c2_e4_b'] = lambda: glasstower(184, 9, round_=True, kind='t', frame_='purewhite', green=True)
R['c3_e4_a'] = lambda: glasstower(185, 27, round_=True, kind='t', frame_='purewhite', crown='taper', green=True); R['c3_e4_b'] = lambda: shell(186, 25)
R['i1_e4_a'] = lambda: factory(191, 1, 'purewhite', 'solar', 0, 1); R['i2_e4_a'] = lambda: factory(193, 2, 'purewhite', 'solar', 0, 2, floors=2); R['i3_e4_a'] = lambda: factory(195, 3, 'purewhite', 'solar', 0, 3, floors=2)
# --- farms and raw industry
R['a_e0_a'] = lambda: farm(201, 'crop3'); R['a_e0_b'] = lambda: farm(202, 'crop1'); R['a_e0_c'] = lambda: orchard(203); R['a_e0_d'] = lambda: farm(204, 'crop2', False)
R['a_e2_a'] = lambda: farm(211, 'crop3', True, True); R['a_e2_b'] = lambda: farm(212, 'crop2', True, True); R['a_e2_c'] = lambda: orchard(213, 'citrus'); R['a_e2_d'] = lambda: farm(214, 'crop1', False)
R['sawmill'] = lambda: sawmill(221); R['mine_old'] = lambda: mine(222); R['mine_new'] = lambda: mine(223, True)
# --- civic
R['governor'] = governor; R['capitol'] = capitol; R['church'] = church
R['school_s'] = lambda: school(231); R['school_b'] = lambda: school(232, True); R['school_m'] = lambda: school(233, True, True)
R['clinic_s'] = lambda: clinic(241); R['hospital'] = lambda: clinic(242, True); R['police_s'] = lambda: police(251); R['police_m'] = lambda: police(252, True); R['fire_s'] = lambda: fire(261); R['fire_m'] = lambda: fire(262, True)
R['plaza'] = lambda: plaza(271); R['garden'] = lambda: garden(272); R['park'] = lambda: bigpark(273); R['monument'] = lambda: monument(274); R['lighthouse'] = lighthouse
R['well'] = lambda: well(281); R['watertower'] = lambda: tower_water(282); R['waterworks'] = lambda: waterworks(283)
R['coal'] = lambda: coalplant(291); R['oil'] = lambda: oilplant(292); R['wind'] = lambda: windturbine(293); R['solarfarm'] = lambda: solarfarm(294); R['geothermal'] = lambda: geothermal(295); R['pole_x'] = lambda: pole(1, 'x'); R['pole_y'] = lambda: pole(1, 'y')
for k in range(6): R[f'blades_{k}'] = (lambda k=k: blades(k / 6 * 2 * math.pi / 3))
for e in range(3):
    for q in range(4): R[f'port_{e}_{q}'] = (lambda e=e, q=q: quay(300 + e, e, q))
for e in range(2):
    for q in range(4): R[f'wharf_{e}_{q}'] = (lambda e=e, q=q: wharf(310 + e, q, bool(e)))
for e in (1, 2, 3): R[f'resort_{e}'] = (lambda e=e: resort(320 + e, e))
R['airfield'] = lambda: airfield(330)
for n in (1, 2, 3):
    for st in (0, 1): R[f'build_o{n}_{st}'] = (lambda n=n, st=st: scaffold(340 + n, n, st, False)); R[f'build_m{n}_{st}'] = (lambda n=n, st=st: scaffold(350 + n, n, st, True))
for e in range(3):
    for ax in 'xy': R[f'bridge_{e}_{ax}'] = (lambda e=e, ax=ax: bridge(e, ax))
# --- nature
for i in range(5): R[f'jungle_{i}'] = (lambda i=i: jungle(400 + i))
for i in range(3): R[f'palm_{i}'] = (lambda i=i: jungle(410 + i, 1, 'palm')); R[f'pine_{i}'] = (lambda i=i: jungle(420 + i, 1, 'pine')); R[f'mixed_{i}'] = (lambda i=i: jungle(430 + i, 1, 'mixed')); R[f'scrub_{i}'] = (lambda i=i: jungle(440 + i, 1, 'scrub')); R[f'rock_{i}'] = (lambda i=i: rocks(450 + i)); R[f'searock_{i}'] = (lambda i=i: rocks(460 + i, True))

# --- movers: rendered at fixed headings, anchored at their centre
MOV = {}
for k in ('cart', 'carriage', 'vintage', 'oldtruck', 'carR', 'carB', 'carW', 'carY', 'bus', 'truck', 'pod', 'podvan'):
    for q in range(4): MOV[f'v_{k}_{q}'] = (lambda k=k, q=q: vehicle(k, q * math.pi / 2) + (.2,), 0)
for k in ('galleon', 'steamer', 'container', 'cruise', 'sailboat', 'fishing', 'dory', 'yacht'):
    for q in range(8): MOV[f's_{k}_{q}'] = (lambda k=k, q=q: boat(k, q * math.pi / 4), 1)
for k in ('prop', 'jet'):
    for q in range(8): MOV[f'p_{k}_{q}'] = (lambda k=k, q=q: aircraft(k, q * math.pi / 4) + (.4,), 2)


def render_mover(s, m, rad, H, out, spp=36):
    o = m.build(); bpy.data.objects['Catch'].hide_render = True; px = rad * 128 / math.sqrt(2) * 1.05 + 8
    x0, x1, y0, y1 = -px, px, -px * .5 - ZPX * H - 6, px * .5 + 8
    s.cycles.samples = spp; set_night(s, False); frame(s, x0, y0, x1, y1); s.render.filepath = out + '_d.png'; bpy.ops.render.render(write_still=True); meta = {'frame': [x0, y0], 'mover': True}
    if any(n in EMIT for n in m.names): set_night(s, True); frame(s, x0, y0, x1, y1, .5); s.render.filepath = out + '_n.png'; bpy.ops.render.render(write_still=True); set_night(s, False); meta['night'] = True
    bpy.data.objects.remove(o, do_unlink=True); return meta


if __name__ == '__main__':
    out = sys.argv[1]; pre = sys.argv[2:]; os.makedirs(out + '/raw', exist_ok=True); s = reset(); t0 = time.time(); done = 0
    names = [n for n in list(R) + list(MOV) if not pre or any(n.startswith(p) for p in pre)]
    for n in names:
        mp = f'{out}/raw/{n}.json'
        if os.path.exists(mp) and not pre: continue
        t = time.time(); f = f'{out}/raw/{n}'
        if n in R:
            m, w, d, H = R[n](); nat = n.split('_')[0] in ('jungle', 'palm', 'pine', 'mixed', 'scrub', 'rock', 'searock')
            meta = render_sprite(s, m, w, d, H, f, 40, True, not n.startswith('blades')); meta.update(w=w, d=d)
        else:
            m, rad, H = MOV[n][0](); meta = render_mover(s, m, rad, H, f)
        json.dump(meta, open(mp, 'w')); done += 1
        print(f'{n:14s} {len(m.f):6d} faces {time.time() - t:5.1f}s  total {time.time() - t0:6.0f}s  {done}/{len(names)}', flush=True)
