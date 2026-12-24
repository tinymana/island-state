"""Island State sprite kit: tiny modelling + rendering layer on top of Blender (bpy).

Everything is modelled in *game* space: gx runs down-right on screen, gy runs
down-left, z is up, one unit is one map tile. The camera is a true 2:1
dimetric, 128 px per tile at 1x.
"""
import bpy, math, random
from mathutils import Matrix, Vector

TILE = 128
PPU = TILE / math.sqrt(2)          # pixels per world unit across the view plane
ZPX = PPU * math.cos(math.radians(30))  # pixels per unit of height

# ---------------------------------------------------------------- materials
MATS = {}
EMIT = {}   # material name -> (color, strength) used only in the night pass


def _nodes(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    return m, nt, b


def mat(name, col, rough=0.8, metal=0.0, vary=0.12, scale=9.0, tex=None, col2=None,
        emit=None, spec=0.4, bump=0.0, tw=0.06, th=0.03):
    """Create (once) a named material. col is sRGB 0-255."""
    m, nt, b = _nodes(name)
    L = nt.links
    lin = lambda c: tuple(((v / 255) / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in c) + (1,)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if 'Specular IOR Level' in b.inputs:
        b.inputs['Specular IOR Level'].default_value = spec
    base = nt.nodes.new('ShaderNodeRGB'); base.outputs[0].default_value = lin(col)
    out = base.outputs[0]
    if tex in ('brick', 'tile', 'plank', 'corr', 'slab'):
        uv = nt.nodes.new('ShaderNodeUVMap')
        br = nt.nodes.new('ShaderNodeTexBrick')
        c2 = col2 or tuple(max(0, int(v * 0.78)) for v in col)
        br.inputs['Color1'].default_value = lin(col)
        br.inputs['Color2'].default_value = lin(c2)
        mort = {'brick': 0.72, 'tile': 0.42, 'plank': 0.5, 'corr': 0.62, 'slab': 0.8}[tex]
        br.inputs['Mortar'].default_value = lin(tuple(int(v * mort) for v in col))
        br.inputs['Scale'].default_value = 1.0
        br.inputs['Brick Width'].default_value = tw
        br.inputs['Row Height'].default_value = th
        br.inputs['Mortar Size'].default_value = min(tw, th) * 0.13
        br.inputs['Mortar Smooth'].default_value = 0.3
        br.inputs['Bias'].default_value = -0.1
        if tex in ('corr', 'plank'):
            br.offset = 0.0
        L.new(uv.outputs[0], br.inputs['Vector'])
        out = br.outputs['Color']
    if vary > 0:
        tc = nt.nodes.new('ShaderNodeTexCoord')
        nz = nt.nodes.new('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = scale
        nz.inputs['Detail'].default_value = 5
        L.new(tc.outputs['Object'], nz.inputs['Vector'])
        mr = nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value = 0.3; mr.inputs['From Max'].default_value = 0.7
        mr.inputs['To Min'].default_value = 1 - vary; mr.inputs['To Max'].default_value = 1 + vary * 0.6
        L.new(nz.outputs[0], mr.inputs['Value'])
        mx = nt.nodes.new('ShaderNodeVectorMath'); mx.operation = 'SCALE'
        L.new(out, mx.inputs[0]); L.new(mr.outputs[0], mx.inputs['Scale'])
        out = mx.outputs[0]
    L.new(out, b.inputs['Base Color'])
    if emit:
        EMIT[name] = emit
        b.inputs['Emission Color'].default_value = lin(emit[0])
        b.inputs['Emission Strength'].default_value = 0
    MATS[name] = m
    return m


def make_materials():
    MATS.clear(); EMIT.clear()
    W = lambda n, c, **k: mat(n, c, **k)
    # walls
    W('cream', (238, 222, 188)); W('white', (240, 238, 230), vary=.06); W('ochre', (226, 178, 104))
    W('coral', (228, 142, 112)); W('sky', (150, 190, 204)); W('mint', (166, 204, 176)); W('sand', (214, 190, 146))
    W('rose', (222, 164, 150)); W('butter', (242, 214, 138))
    W('stone', (186, 172, 146), tex='brick', tw=.075, th=.04, vary=.2); W('stonedk', (128, 120, 108), tex='brick', tw=.08, th=.045, vary=.2)
    W('marble', (236, 230, 214), vary=.06); W('concrete', (182, 180, 172), vary=.1); W('concretedk', (128, 128, 126))
    W('brick', (168, 84, 60), tex='brick', tw=.05, th=.02, vary=.16); W('brickdk', (128, 62, 46), tex='brick', tw=.05, th=.02, vary=.16)
    W('wood', (164, 116, 72), tex='plank', tw=2.0, th=.03, vary=.18); W('wooddk', (100, 68, 44), tex='plank', tw=2.0, th=.03, vary=.18)
    W('plankdeck', (156, 122, 84), tex='plank', tw=.05, th=1.0, vary=.2)
    # roofs
    W('terra', (214, 92, 52), tex='tile', col2=(184, 68, 38), tw=.03, th=.045, vary=.18)
    W('terradk', (178, 74, 44), tex='tile', col2=(150, 56, 34), tw=.03, th=.045, vary=.2)
    W('thatch', (196, 164, 98), tex='tile', col2=(166, 134, 74), tw=.02, th=.05, vary=.25)
    W('slate', (92, 104, 118), tex='tile', tw=.035, th=.04, vary=.15); W('zinc', (150, 162, 168), tex='corr', tw=.028, th=4, metal=.3, rough=.45, vary=.12)
    W('rust', (158, 96, 64), tex='corr', tw=.028, th=4, metal=.2, rough=.6, vary=.25); W('roofgrey', (138, 138, 134), vary=.14)
    W('rooflight', (208, 206, 196), vary=.08); W('redroof', (196, 50, 38), tex='corr', tw=.03, th=4, vary=.1); W('greenroof', (60, 128, 110), tex='corr', tw=.03, th=4, vary=.12)
    # trims
    W('trim', (246, 242, 230), vary=.03); W('shgreen', (48, 104, 84), vary=.05); W('shblue', (44, 92, 134), vary=.05)
    W('shbrown', (96, 58, 36), vary=.08); W('door', (88, 50, 30), vary=.08); W('iron', (44, 48, 54), rough=.5, metal=.5, vary=.05)
    W('steel', (176, 184, 190), rough=.35, metal=.7, vary=.05); W('gold', (236, 176, 52), rough=.25, metal=.85, vary=.05)
    W('red', (206, 44, 34), rough=.5, vary=.06); W('craneR', (208, 66, 36), rough=.5, vary=.05); W('yellow', (240, 182, 40), rough=.5, vary=.05)
    W('blue', (40, 92, 168), rough=.5, vary=.05); W('navy', (24, 44, 78), rough=.5, vary=.05); W('green', (52, 132, 74), rough=.6, vary=.05)
    W('orange', (232, 120, 40), rough=.5, vary=.05); W('teal', (36, 140, 144), rough=.5, vary=.05); W('black', (28, 30, 34), rough=.5, vary=.05)
    W('purewhite', (250, 250, 248), rough=.45, vary=.02); W('sail', (240, 228, 200), vary=.1); W('hull', (86, 54, 34), tex='plank', tw=2, th=.03, vary=.2)
    # ground
    W('pave', (206, 194, 170), tex='slab', tw=.09, th=.09, vary=.1); W('paveg', (176, 174, 166), tex='slab', tw=.12, th=.12, vary=.1)
    W('lawn', (112, 152, 58), vary=.2, scale=14); W('soil', (134, 96, 60), vary=.2); W('gravel', (166, 154, 134), vary=.22, scale=30)
    W('asphalt', (78, 80, 84), vary=.12, scale=20); W('dirt', (178, 142, 98), vary=.2, scale=18); W('beach', (240, 216, 160), vary=.08, scale=20)
    W('crop1', (150, 172, 52), vary=.22, scale=30); W('crop2', (88, 142, 52), vary=.22, scale=30); W('crop3', (222, 186, 72), vary=.18, scale=30)
    W('water', (38, 158, 188), rough=.06, vary=.1, scale=16, spec=.8); W('coal', (40, 40, 44), vary=.3, scale=30); W('ore', (170, 122, 74), vary=.25, scale=16)
    W('orewall', (146, 104, 66), vary=.3, scale=10)
    # rock and plants
    W('rock', (134, 122, 108), vary=.34, scale=6); W('rockdk', (100, 92, 84), vary=.34, scale=7); W('rocklt', (164, 150, 130), vary=.3, scale=6)
    W('trunk', (142, 108, 74), vary=.2, scale=20); W('trunkdk', (92, 68, 48), vary=.2, scale=20)
    W('leafA', (88, 146, 46), vary=.1); W('leafB', (116, 172, 54), vary=.1); W('leafC', (60, 118, 42), vary=.1); W('leafD', (150, 194, 68), vary=.1)
    W('leafin', (28, 60, 26), vary=.1); W('palmA', (92, 150, 44), vary=.08); W('palmB', (128, 176, 56), vary=.08); W('palmC', (62, 118, 40), vary=.08)
    W('pineA', (46, 98, 58), vary=.1); W('pineB', (66, 122, 66), vary=.1); W('bougA', (222, 62, 134), vary=.08); W('bougB', (242, 104, 164), vary=.08)
    W('flowY', (246, 200, 60), vary=.05); W('flowR', (222, 60, 50), vary=.05)
    # glass and light
    warm = (255, 196, 110); cool = (214, 232, 255)
    W('gOff', (46, 66, 80), rough=.12, vary=.05, spec=.9); W('gWarm', (50, 68, 80), rough=.12, vary=.05, spec=.9, emit=(warm, 2.6))
    W('gCool', (50, 74, 92), rough=.1, vary=.05, spec=.9, emit=(cool, 1.7))
    W('cOff2', (84, 146, 178), rough=.12, metal=.55, vary=.06, spec=.9); W('cOff3', (62, 122, 156), rough=.12, metal=.55, vary=.06, spec=.9)
    W('cOff', (46, 104, 140), rough=.12, metal=.55, vary=.06, spec=.9); W('cWarm', (50, 108, 142), rough=.12, metal=.55, vary=.06, spec=.9, emit=(warm, 1.7))
    W('cCool', (54, 114, 146), rough=.12, metal=.55, vary=.06, spec=.9, emit=(cool, 1.3))
    W('tOff', (70, 150, 160), rough=.12, metal=.5, vary=.06, spec=.9); W('tCool', (74, 156, 164), rough=.12, metal=.5, vary=.06, emit=((170, 255, 240), 1.4))
    W('lamp', (255, 240, 210), emit=((255, 206, 130), 26)); W('beacon', (255, 120, 90), emit=((255, 60, 40), 30))
    W('neonA', (240, 90, 130), emit=((255, 70, 140), 7)); W('neonB', (90, 220, 230), emit=((60, 220, 255), 7)); W('solar', (30, 52, 98), rough=.15, metal=.4, tex='slab', tw=.05, th=.05, vary=.05, spec=.9)
    W('lens', (255, 244, 200), rough=.1, emit=((255, 230, 160), 40)); W('fireglow', (255, 150, 60), emit=((255, 120, 40), 8))
    W('awnR', (206, 52, 42), vary=.04); W('awnW', (246, 240, 226), vary=.04); W('awnG', (40, 116, 88), vary=.04); W('awnB', (44, 98, 156), vary=.04); W('awnY', (238, 176, 56), vary=.04)
    W('skin', (176, 120, 84), vary=.03); W('horse', (110, 68, 42), vary=.08)


# ---------------------------------------------------------------- mesh builder
class Mesh:
    def __init__(s):
        s.v = []; s.f = []; s.uv = []; s.m = []; s.sm = []; s.names = []; s.tf = None

    def mi(s, name):
        if name not in s.names: s.names.append(name)
        return s.names.index(name)

    def face(s, pts, mat, uv=None, smooth=False):
        i = len(s.v)
        if s.tf: pts = [s.tf(p) for p in pts]
        s.v += [(p[0], -p[1], p[2]) for p in pts]
        s.f.append(tuple(range(i, i + len(pts))))
        if uv is None:
            uv = s._autouv(pts)
        s.uv += uv; s.m.append(s.mi(mat)); s.sm.append(smooth)

    @staticmethod
    def _autouv(pts):
        a, b, c = Vector(pts[0]), Vector(pts[1]), Vector(pts[2])
        n = (b - a).cross(c - a)
        if n.length < 1e-9: return [(0, 0)] * len(pts)
        n.normalize()
        if abs(n.z) > .97: return [(p[0], p[1]) for p in pts]
        h = Vector((-n.y, n.x, 0)).normalized()   # horizontal direction in the plane
        up = n.cross(h)
        if up.z < 0: up = -up
        return [(Vector(p).dot(h), Vector(p).dot(up)) for p in pts]

    def box(s, x, y, z, w, d, h, mat, top=None, bottom=False):
        x1, y1, z1 = x + w, y + d, z + h
        f = s.face
        f([(x1, y, z), (x1, y1, z), (x1, y1, z1), (x1, y, z1)], mat)
        f([(x, y1, z), (x1, y1, z), (x1, y1, z1), (x, y1, z1)], mat)
        f([(x, y, z), (x, y1, z), (x, y1, z1), (x, y, z1)], mat)
        f([(x, y, z), (x1, y, z), (x1, y, z1), (x, y, z1)], mat)
        f([(x, y, z1), (x1, y, z1), (x1, y1, z1), (x, y1, z1)], top or mat)
        if bottom: f([(x, y, z), (x1, y, z), (x1, y1, z), (x, y1, z)], mat)

    def hip(s, x, y, z, w, d, h, mat, over=.04, eave='trim'):
        x -= over; y -= over; w += 2 * over; d += 2 * over
        x1, y1 = x + w, y + d
        if eave: s.box(x, y, z - .018, w, d, .018, eave, bottom=True)
        r = min(w, d) / 2
        if w >= d: a, b = (x + r, y + d / 2, z + h), (x1 - r, y + d / 2, z + h)
        else: a, b = (x + w / 2, y + r, z + h), (x + w / 2, y1 - r, z + h)
        if w >= d:
            s.face([(x, y1, z), (x1, y1, z), b, a], mat); s.face([(x, y, z), (x1, y, z), b, a], mat)
            s.face([(x1, y, z), (x1, y1, z), b], mat); s.face([(x, y, z), (x, y1, z), a], mat)
        else:
            s.face([(x1, y, z), (x1, y1, z), b, a], mat); s.face([(x, y, z), (x, y1, z), b, a], mat)
            s.face([(x, y1, z), (x1, y1, z), b], mat); s.face([(x, y, z), (x1, y, z), a], mat)

    def gable(s, x, y, z, w, d, h, mat, wall, axis='x', over=.03):
        """axis = direction the ridge runs."""
        x1, y1 = x + w, y + d; o = over
        if axis == 'x':
            m = y + d / 2; k = h * o / (d / 2)
            s.face([(x1, y, z), (x1, y1, z), (x1, m, z + h)], wall); s.face([(x, y, z), (x, y1, z), (x, m, z + h)], wall)
            for yy, sg in ((y1 + o, 1), (y - o, -1)):
                s.face([(x - o, yy, z - k), (x1 + o, yy, z - k), (x1 + o, m, z + h), (x - o, m, z + h)], mat)
                s.face([(x1 + o, yy, z - k), (x1 + o, m, z + h), (x1 + o, m, z + h - .02), (x1 + o, yy, z - k - .02)], 'trim')
        else:
            m = x + w / 2; k = h * o / (w / 2)
            s.face([(x, y1, z), (x1, y1, z), (m, y1, z + h)], wall); s.face([(x, y, z), (x1, y, z), (m, y, z + h)], wall)
            for xx in (x1 + o, x - o):
                s.face([(xx, y - o, z - k), (xx, y1 + o, z - k), (m, y1 + o, z + h), (m, y - o, z + h)], mat)
                s.face([(xx, y1 + o, z - k), (m, y1 + o, z + h), (m, y1 + o, z + h - .02), (xx, y1 + o, z - k - .02)], 'trim')

    def cyl(s, cx, cy, z, r, h, mat, n=20, r2=None, cap=None, smooth=True):
        r2 = r if r2 is None else r2
        c = [(math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)) for i in range(n)]
        for i in range(n):
            a, b = c[i], c[(i + 1) % n]
            u0, u1 = i / n * 2 * math.pi * r, (i + 1) / n * 2 * math.pi * r
            p = [(cx + a[0] * r, cy + a[1] * r, z), (cx + b[0] * r, cy + b[1] * r, z), (cx + b[0] * r2, cy + b[1] * r2, z + h), (cx + a[0] * r2, cy + a[1] * r2, z + h)]
            if r2 < 1e-6: s.face(p[:3], mat, [(u0, 0), (u1, 0), ((u0 + u1) / 2, h)], False)
            else: s.face(p, mat, [(u0, 0), (u1, 0), (u1, h), (u0, h)], False)
        if r2 > 1e-6: s.face([(cx + a[0] * r2, cy + a[1] * r2, z + h) for a in c], cap or mat)

    def dome(s, cx, cy, z, r, h, mat, n=20, k=7, frac=1.0):
        for j in range(k):
            t0, t1 = j / k * math.pi / 2 * frac, (j + 1) / k * math.pi / 2 * frac
            s.cyl(cx, cy, z + math.sin(t0) * h, r * math.cos(t0), (math.sin(t1) - math.sin(t0)) * h, mat, n, max(0, r * math.cos(t1)) if j < k - 1 or frac < 1 else 0)

    def beam(s, a, b, t, mat):
        """Square strut between two points."""
        A, B = Vector(a), Vector(b); d = B - A
        if d.length < 1e-6: return
        u = d.cross(Vector((0, 0, 1)));
        if u.length < 1e-4: u = Vector((1, 0, 0))
        u.normalize(); w = d.cross(u).normalized(); u *= t / 2; w *= t / 2
        q = [(u + w), (u - w), (-u - w), (-u + w)]
        for i in range(4):
            p, r = q[i], q[(i + 1) % 4]
            s.face([tuple(A + p), tuple(A + r), tuple(B + r), tuple(B + p)], mat)
        s.face([tuple(B + p) for p in q], mat)

    def blob(s, cx, cy, cz, r, rz, mats, rng, n=110, leaf=.045, inner='leafin'):
        """Leafy volume: dark core plus a shell of leaf cards."""
        for j in range(4):
            t0, t1 = -math.pi / 2 + j * math.pi / 4, -math.pi / 2 + (j + 1) * math.pi / 4
            for i in range(8):
                a0, a1 = i * math.pi / 4, (i + 1) * math.pi / 4
                P = lambda t, a: (cx + r * .8 * math.cos(t) * math.cos(a), cy + r * .8 * math.cos(t) * math.sin(a), cz + rz * .8 * math.sin(t))
                s.face([P(t0, a0), P(t0, a1), P(t1, a1), P(t1, a0)], inner)
        for _ in range(n):
            u = rng.uniform(-.45, 1); a = rng.uniform(0, 2 * math.pi); q = math.sqrt(max(0, 1 - u * u)); k = rng.uniform(.82, 1.08)
            N = Vector((q * math.cos(a), q * math.sin(a), u)); C = Vector((cx, cy, cz)) + Vector((N.x * r, N.y * r, N.z * rz)) * k
            N = (N + Vector((rng.uniform(-.6, .6), rng.uniform(-.6, .6), rng.uniform(-.2, .7)))).normalized()
            t = N.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), .3))).normalized(); b = N.cross(t)
            l = leaf * rng.uniform(.7, 1.3); w = l * .62
            idx = min(len(mats) - 1, int(max(0, (u + .45) / 1.45 * len(mats) + rng.uniform(-.8, .8))))
            s.face([tuple(C - t * l), tuple(C - b * w), tuple(C + t * l), tuple(C + b * w)], mats[idx], [(0, 0)] * 4)

    def build(s, name='sprite'):
        me = bpy.data.meshes.new(name)
        me.from_pydata(s.v, [], s.f)
        for n in s.names: me.materials.append(MATS[n])
        me.polygons.foreach_set('material_index', s.m)
        uvl = me.uv_layers.new(name='UVMap')
        uvl.data.foreach_set('uv', [c for uv in s.uv for c in uv])
        me.update()
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
        return o


# ---------------------------------------------------------------- plants
LEAF = ['leafC', 'leafA', 'leafB', 'leafD']


def palm(m, x, y, h, rng, z=0, r=.24, fronds=11):
    lean = rng.uniform(0, 2 * math.pi); L = h * rng.uniform(.05, .22); px, py = x, y; seg = 6; pr = .017
    for i in range(seg):
        t = (i + 1) / seg; nx, ny = x + math.cos(lean) * L * t * t, y + math.sin(lean) * L * t * t
        m.beam((px, py, z + h * i / seg), (nx, ny, z + h * t), pr * 2 * (1 - .45 * t), 'trunk'); px, py = nx, ny
    top = z + h
    for k in range(fronds):
        a = 2 * math.pi * k / fronds + rng.uniform(-.25, .25); ln = r * rng.uniform(.85, 1.15); lift = rng.uniform(.25, .85); n = 7
        pts = [];
        for i in range(n + 1):
            t = i / n; pts.append((px + math.cos(a) * ln * t, py + math.sin(a) * ln * t, top + ln * (lift * t - (lift + .55) * t * t)))
        mt = rng.choice(['palmA', 'palmB', 'palmA', 'palmC'])
        sx, sy = -math.sin(a), math.cos(a)
        for i in range(n):
            t = (i + .5) / n; w = .07 * math.sin(math.pi * min(1, t * .8 + .2)) * r / .24 + .006
            p, q = pts[i], pts[i + 1]
            for sg in (1, -1):
                m.face([p, q, (q[0] + sx * sg * w + math.cos(a) * .02, q[1] + sy * sg * w + math.sin(a) * .02, q[2] - w * .55), (p[0] + sx * sg * w * .9 + math.cos(a) * .012, p[1] + sy * sg * w * .9 + math.sin(a) * .012, p[2] - w * .6)][:4], mt, [(0, 0)] * 4)
    for _ in range(3):
        a = rng.uniform(0, 6.28); m.dome(px + math.cos(a) * .018, py + math.sin(a) * .018, top - .02, .012, .012, 'trunkdk', 5, 2)


def tree(m, x, y, h, rng, mats=LEAF, z=0, spread=1.0, n=95):
    r = h * .3 * spread; m.cyl(x, y, z, .02, h * .5, 'trunkdk', 6, .012)
    k = rng.randint(4, 6)
    for i in range(k):
        a = 2 * math.pi * i / k + rng.uniform(-.4, .4); d = r * rng.uniform(.45, .75)
        m.blob(x + math.cos(a) * d, y + math.sin(a) * d, z + h * rng.uniform(.5, .66), r * rng.uniform(.6, .75), r * rng.uniform(.5, .62), mats, rng, n)
    m.blob(x, y, z + h * .78, r * .78, r * .6, mats, rng, int(n * 1.2))


def pine(m, x, y, h, rng, z=0):
    m.cyl(x, y, z, .018, h * .3, 'trunkdk', 6, .012)
    for j in range(5):
        t = j / 5; rr = h * .24 * (1 - t * .82); zz = z + h * (.2 + t * .72)
        for i in range(16):
            a = 2 * math.pi * (i + rng.random() * .5) / 16; q = rr * rng.uniform(.85, 1.1); w = rr * .3
            c, s_ = math.cos(a), math.sin(a)
            m.face([(x, y, zz + h * .17), (x + c * q - s_ * w, y + s_ * q + c * w, zz - .01), (x + c * q * 1.08, y + s_ * q * 1.08, zz - .025), (x + c * q + s_ * w, y + s_ * q - c * w, zz)], rng.choice(['pineA', 'pineB']), [(0, 0)] * 4)


def shrub(m, x, y, r, rng, mats=LEAF, z=0, n=70):
    m.blob(x, y, z + r * .55, r, r * .75, mats, rng, n, leaf=.032)


def rock(m, x, y, r, h, rng, z=0, mats=('rock', 'rockdk', 'rocklt')):
    n = rng.randint(6, 8); rings = 4; P = []
    sx, sy = rng.uniform(.8, 1.2), rng.uniform(.8, 1.2)
    for j in range(rings + 1):
        t = j / rings; ring = []
        for i in range(n):
            a = 2 * math.pi * i / n + j * .3; q = r * (1 - t ** 2.2 * .75) * rng.uniform(.78, 1.12)
            ring.append((x + math.cos(a) * q * sx, y + math.sin(a) * q * sy, z - .1 + (h + .1) * t * rng.uniform(.9, 1.06)))
        P.append(ring)
    for j in range(rings):
        for i in range(n):
            k = (i + 1) % n
            m.face([P[j][i], P[j][k], P[j + 1][k]], rng.choice(mats)); m.face([P[j][i], P[j + 1][k], P[j + 1][i]], rng.choice(mats))
    m.face(P[-1], 'rocklt')


# ---------------------------------------------------------------- scene + render
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; c = s.cycles
    c.device = 'CPU'; c.use_denoising = True; c.max_bounces = 4; c.diffuse_bounces = 2; c.glossy_bounces = 2
    c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.sample_clamp_indirect = 3
    s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'; s.render.filter_size = 1.1; s.render.threads_mode = 'AUTO'
    make_materials()
    w = bpy.data.worlds.new('W'); s.world = w; w.use_nodes = True; nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], ramp.inputs[0]); nt.links.new(ramp.outputs[0], bg.inputs[0])
    e = ramp.color_ramp.elements; e[0].position = 0.0; e[0].color = (.62, .66, .55, 1); e[1].position = .9; e[1].color = (.30, .52, .95, 1)
    k = ramp.color_ramp.elements.new(.12); k.color = (.86, .90, .95, 1)
    s['bg'] = bg.name
    L = bpy.data.lights.new('Sun', 'SUN'); L.energy = 3.9; L.angle = math.radians(1.6); L.color = (1, .93, .80)
    so = bpy.data.objects.new('Sun', L); bpy.context.collection.objects.link(so)
    # light travels toward game (+.62,-.60) i.e. screen right; elevation 52 degrees
    el = math.radians(52); d = Vector((.62, .60, 0)).normalized() * math.cos(el) + Vector((0, 0, -math.sin(el)))
    so.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.cameras.new('Cam'); cam.type = 'ORTHO'; co = bpy.data.objects.new('Cam', cam); bpy.context.collection.objects.link(co)
    co.rotation_euler = (math.radians(60), 0, math.radians(45)); s.camera = co; cam.clip_end = 400
    # shadow catcher, toggled per pass
    me = bpy.data.meshes.new('Catch'); me.from_pydata([(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [], [(0, 1, 2, 3)])
    ca = bpy.data.objects.new('Catch', me); bpy.context.collection.objects.link(ca); ca.is_shadow_catcher = True
    return s


def frame(s, x0, y0, x1, y1, scale=1.0):
    """Frame a rectangle given in sprite pixels relative to the footprint's back corner."""
    w, h = int(math.ceil(x1 - x0)), int(math.ceil(y1 - y0))
    rw, rh = max(4, int(round(w * scale))), max(4, int(round(h * scale)))
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = rw, rh, 100
    cam = s.camera; cam.data.ortho_scale = max(rw, rh) / scale / PPU
    R = Matrix.Rotation(math.radians(45), 3, 'Z') @ Matrix.Rotation(math.radians(60), 3, 'X')
    cx, cy = x0 + rw / scale / 2, y0 + rh / scale / 2
    right, up, back = R @ Vector((1, 0, 0)), R @ Vector((0, 1, 0)), R @ Vector((0, 0, 1))
    cam.location = right * (cx / PPU) - up * (cy / PPU) + back * 100
    return rw, rh


def set_night(s, on):
    bg = s.world.node_tree.nodes[s['bg']]; bg.inputs[1].default_value = 0.0 if on else .78
    bpy.data.objects['Sun'].data.energy = 0.0 if on else 3.9
    for n, (c, st) in EMIT.items():
        b = next(x for x in MATS[n].node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Emission Strength'].default_value = st if on else 0


def render_sprite(s, mesh, w, d, H, out, spp=40, night=True, shadow=True, below=26):
    """Render day / night / shadow passes. Returns frame metadata."""
    o = mesh.build(); catch = bpy.data.objects['Catch']
    x0, y0, x1, y1 = -64 * d - 40, -ZPX * H - 14, 64 * w + 40, 32 * (w + d) + below
    meta = {'frame': [x0, y0]}
    s.cycles.samples = spp; catch.hide_render = True; o.visible_camera = True
    set_night(s, False); frame(s, x0, y0, x1, y1); s.render.filepath = out + '_d.png'; bpy.ops.render.render(write_still=True)
    if night and any(n in EMIT for n in mesh.names):
        set_night(s, True); frame(s, x0, y0, x1, y1, .5); s.cycles.samples = 48; s.render.filepath = out + '_n.png'; bpy.ops.render.render(write_still=True); set_night(s, False)
        meta['night'] = True
    if shadow:
        catch.hide_render = False; o.visible_camera = False; s.cycles.samples = 12
        sx1 = x1 + 100 * min(H, 6) * .8; sy0 = -60
        frame(s, x0, sy0, sx1, y1 + 10, .5); s.render.filepath = out + '_s.png'; bpy.ops.render.render(write_still=True)
        meta['sframe'] = [x0, sy0]
    bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)
    return meta
