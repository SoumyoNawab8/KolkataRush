"""Models the traffic of Kolkata and writes src/vehicle/vehicles.data.js.

    blender -b -P tools/blender/build_vehicles.py                    build and export everything
    blender -b -P tools/blender/build_vehicles.py -- shots <folder>  also render each vehicle from the front and the back

The yellow Ambassador, the tall yellow cab and its private twin, the blue state bus, a tourist coach, the maroon
minibus and the green and yellow auto-rickshaw. Everything is modelled from scratch after what drives there; lettering and number
plates are invented. Metres, z forwards, y up, x to the driver's left (which is where the doors of a bus are).
"""
import bisect, math, os, sys
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import *

bpy.ops.wm.read_factory_settings(use_empty=True)
sin, cos, pi = math.sin, math.cos, math.pi
CHROME, GLASS, BLACK, TYRE, SILVER = '#d3d8dc', '#10161d', '#101113', '#141517', '#a9afb3'
LAMP, TAIL, AMBER, LED = '#fff2cf', '#d61408', '#ef8a1a', '#ff9a1f'
OUT = []
FAR = False  # building the plain version that is drawn at a distance


class Model(Model):
    """Kit model that leaves out whatever is too thin to be seen from sixty metres when FAR is set."""
    def __init__(self, name): super().__init__(name + '_far' if FAR else name)

    def tube(self, pts, r, col, seg=8, **k):
        if not FAR: return super().tube(pts, r, col, seg=seg, **k)
        if (max(r) if isinstance(r, list) else r) > .021: super().tube(pts, r, col, seg=min(seg, 6), **k)

    def beam(self, a, b, w, *k, **kw):
        if not FAR or w > .03: super().beam(a, b, w, *k, **kw)

    def box(self, w, h, d, col, *k, **kw):
        if FAR:
            if sorted((w, h, d))[1] < .045: return
            kw.pop('bevel', None)
        super().box(w, h, d, col, *k, **kw)


def fit(m, z, y=()):
    """Moves the finished body onto published measurements: z and y are (from, to) pairs, straight lines between them.
    Pairs either side of an axle that move together carry the wheel along without squashing it."""
    def to(knots, v):
        for (a, p), (b, q) in zip(knots, knots[1:]):
            if v <= b or (b, q) == knots[-1]: return p + (v - a) * (q - p) / (b - a)
    for p in m.v:
        p.z = to(z, p.z)
        if y: p.y = to(y, p.y)


# ---------------------------------------------------------------- tools

def curve(*pts):
    """Smooth function through (x, y) points that never overshoots them."""
    X, Y = [p[0] for p in pts], [p[1] for p in pts]
    n = len(X)
    d = [(Y[i + 1] - Y[i]) / (X[i + 1] - X[i]) for i in range(n - 1)]
    t = [d[0]] + [0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) for i in range(1, n - 1)] + [d[-1]]

    def f(x):
        if x <= X[0]: return Y[0]
        if x >= X[-1]: return Y[-1]
        i = bisect.bisect_right(X, x) - 1
        h = X[i + 1] - X[i]
        u = (x - X[i]) / h
        return (1 + 2 * u) * (1 - u) ** 2 * Y[i] + u * (1 - u) ** 2 * h * t[i] + u * u * (3 - 2 * u) * Y[i + 1] + u * u * (u - 1) * h * t[i + 1]
    return f


def face(m, pts, col, out, mat='paint', smooth=True):
    """Polygon turned to look along `out`, without repeated corners."""
    q = []
    for p in map(Vector, pts):
        if not q or (p - q[-1]).length > 1e-4: q.append(p)
    if len(q) > 1 and (q[0] - q[-1]).length < 1e-4: q.pop()
    if len(q) < 3: return
    n = Vector((0, 0, 0))
    for i in range(1, len(q) - 1): n += (q[i] - q[0]).cross(q[i + 1] - q[0])
    if n.length < 1e-7: return
    m.poly(q if n.dot(Vector(out)) > 0 else q[::-1], col, mat, smooth=smooth)


def shell(m, n, k, at, cell, core, sides=(1, -1), smooth=True):
    """Skin of n by k points, given for the driver's left and mirrored. core(p): a point inside, to tell the outside from."""
    for s in sides:
        P = [[Vector((v[0] * s, v[1], v[2])) for v in (at(i, j) for j in range(k))] for i in range(n)]
        for i in range(n - 1):
            for j in range(k - 1):
                c = cell(i, j, s)
                if c is None: continue
                col, mat = c if isinstance(c, tuple) else (c, 'paint')
                q = [P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]]
                mid = sum(q, Vector((0, 0, 0))) / 4
                face(m, q, col, mid - Vector(core(mid)), mat, smooth)


def wheel(m, x, z, r, w, hub='#c9cdd0', cap=.5, seg=18, y=None):
    """Tyre with a rounded shoulder, a rim and a hubcap on the outside."""
    y = r if y is None else y
    s = 1 if x > 0 else -1
    if FAR: seg = 10
    ring = lambda rr, xx: [(x + s * xx, y + rr * cos(a), z + rr * sin(a)) for a in [i / seg * math.tau for i in range(seg)]]
    prof = [(r * .62, -w / 2, TYRE), (r * .95, -w / 2, TYRE), (r, -w * .3, TYRE), (r, w * .3, TYRE), (r * .95, w / 2, TYRE), (r * .68, w / 2, TYRE), (r * .64, w * .36, hub), (r * cap, w * .34, hub), (r * cap * .7, w * .52, hub), (0.001, w * .58, hub)]
    if FAR: prof = [prof[0], prof[2], prof[3], prof[5], (r * .62, w * .4, hub), prof[-1]]
    for (r0, x0, _), (r1, x1, c) in zip(prof, prof[1:]):
        a, b = ring(r0, x0), ring(r1, x1)
        for i in range(seg):
            q = [a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]]
            mid = sum(map(Vector, q), Vector((0, 0, 0))) / 4
            out = mid - Vector((x, y, z)) if c == TYRE and r1 >= r * .9 else Vector((s if x1 > 0 or c != TYRE else -s, 0, 0))
            face(m, q, c, out)


def disc(m, c, r, col, out, mat='paint', seg=16, squash=1.0):
    if FAR: seg = 8
    out = Vector(out).normalized()
    a = out.cross(Vector((0, 1, 0))).normalized()
    b = a.cross(out)
    face(m, [Vector(c) + a * r * cos(t) + b * r * squash * sin(t) for t in [i / seg * math.tau for i in range(seg)]], col, out, mat, False)


def ring(m, c, r, t, col, out, seg=18, squash=1.0):
    out = Vector(out).normalized()
    a = out.cross(Vector((0, 1, 0))).normalized()
    b = a.cross(out)
    m.tube([Vector(c) + a * r * cos(q) + b * r * squash * sin(q) for q in [i / seg * math.tau for i in range(seg + 1)]], t, col, seg=5)


def lamp(m, c, r, out, rim=CHROME, col=LAMP, deep=.06):
    """Round lamp: bowl, bright ring, lit lens."""
    out = Vector(out).normalized()
    c = Vector(c)
    m.tube([c - out * deep, c], [r * .8, r * 1.02], rim, seg=16)
    ring(m, c, r, r * .13, rim, out)
    disc(m, c + out * .008, r * .93, col, out, 'glow')


_fonts = {}


def text(m, s, high, at, right, col, up=(0, 1, 0), mat='paint', wide=None, font=None):
    """Lettering as flat faces, centred on `at`. right: the reading direction."""
    if FAR and mat != 'glow' and high < .15: return
    c = bpy.data.curves.new('t', 'FONT')
    c.body, c.size, c.align_x, c.align_y, c.resolution_u, c.fill_mode = s, 1, 'CENTER', 'CENTER', 1 if FAR else 2, 'FRONT'
    if font:
        if font not in _fonts: _fonts[font] = bpy.data.fonts.load(font)
        c.font = _fonts[font]
    o = bpy.data.objects.new('t', c)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = o.to_mesh()
    xs, ys = [v.co.x for v in me.vertices], [v.co.y for v in me.vertices]
    k = high / (max(ys) - min(ys))
    kx = min(k, wide / (max(xs) - min(xs))) if wide else k
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    right, up, at = Vector(right).normalized(), Vector(up).normalized(), Vector(at)
    out = right.cross(up)
    for p in me.polygons:
        face(m, [at + right * (me.vertices[i].co.x - cx) * kx + up * (me.vertices[i].co.y - cy) * k for i in p.vertices], col, out, mat, False)
    o.to_mesh_clear()
    bpy.data.objects.remove(o, do_unlink=True)


BENGALI = 'C:/Windows/Fonts/Nirmala.ttc'
BENGALI = BENGALI if os.path.exists(BENGALI) else None


def plate(m, s, at, right, bg='#f2c21b', fg='#141414', w=.5, h=.13):
    """Number plate. Yellow for hire, white for a private car."""
    right, at = Vector(right), Vector(at)
    up = Vector((0, 1, 0))
    out = right.cross(up)
    q = lambda k: [at + right * w / 2 * k * i + up * h / 2 * k * j for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    face(m, [p + out * .004 for p in q(1.06)], '#18191b', out, smooth=False)
    face(m, [p + out * .008 for p in q(1)], bg, out, smooth=False)
    text(m, s, h * .55, at + out * .012, right, fg, wide=w * .9)


# ---------------------------------------------------------------- cars

FRONT, BACK, LEFT, RIGHT = (1, 0, 0), (-1, 0, 0), (0, 0, -1), (0, 0, 1)  # reading directions on the four sides


def car(m, c, paint):
    """Body of a car from its curves: a lower shell with real wheel arches, and a glasshouse of rounded rings. Returns the side surface."""
    z0, z1 = c['z']
    stations = {round(z0 + (z1 - z0) * i / 26, 3) for i in range(27)}
    for zw, r in c['wheels']:
        stations = {z for z in stations if abs(z - zw) > r + .03}
        stations |= {round(zw + r * cos(i / 10 * pi), 4) for i in range(11)}
    for e in (z0, z1): stations |= {round(e - (.04 if e > 0 else -.04), 3), round(e - (.12 if e > 0 else -.12), 3)}
    Z = sorted(stations)
    hw, sho, mid, sill, bulge = (c[k] for k in ('half', 'shoulder', 'centre', 'sill', 'bulge'))

    def arch(z):
        for zw, r in c['wheels']:
            if abs(z - zw) < r: return c['axle'] + math.sqrt(max(0, r * r - (z - zw) ** 2)) * c.get('flat', 1)
        return 0

    def side(z, v, out=0):
        """Point of the flank; v runs from the sill (0) to the shoulder (1)."""
        lo, hi = sill(z), sho(z)
        y = min(hi, max(lo + (hi - lo) * v, arch(z)))
        return Vector((hw(z) * bulge((y - lo) / (hi - lo)) + out, y, z))

    sv, du = c['v'], c['u']

    def at(i, j):
        z = Z[i]
        if j < len(sv): return side(z, sv[j])
        u = du[j - len(sv)]
        e = side(z, 1)
        return (e.x * (1 - u), e.y + (mid(z) - e.y) * c['deck'](u) + c.get('wing', lambda z, u: 0)(z, u), z)

    band = c.get('band')
    n, k = len(Z), len(sv) + len(du)

    def cell(i, j, s):
        zm = (Z[i] + Z[i + 1]) / 2
        if j < len(sv) - 1 and band and band[0] <= (sv[j] + sv[j + 1]) / 2 <= band[1] and band[2] < zm < band[3]: return band[4]
        if j >= len(sv) and c['cabin'][0] + .1 < zm < c['cabin'][1] - .1 and du[j - len(sv)] > .25: return None  # under the glasshouse
        return c['cell'](zm, j / (k - 1), s) or paint if 'cell' in c else paint
    shell(m, n, k, at, cell, lambda p: (0, .55, max(z0 + .5, min(z1 - .5, p.z))))
    for i, out in ((0, -1), (n - 1, 1)):
        edge = [Vector(at(i, j)) for j in range(k)]
        face(m, edge + [Vector((-p.x, p.y, p.z)) for p in reversed(edge)], c.get('nose', paint), (0, 0, out))
    # Dark wells and underside, so that nobody sees through the arches.
    for s in (-1, 1):
        x = hw(0) - .24
        face(m, [(s * x, .26, z0 + .42), (s * x, .26, z1 - .42), (s * x, .8, z1 - .2), (s * x, .8, z0 + .2)], BLACK, (s, 0, 0), smooth=False)
    face(m, [(-hw(0) * .7, .27, z0 + .42), (hw(0) * .7, .27, z0 + .42), (hw(0) * .7, .27, z1 - .42), (-hw(0) * .7, .27, z1 - .42)], BLACK, (0, -1, 0), smooth=False)
    for zw, r in c['wheels']:
        for s in (-1, 1):
            lip = [side(zw + r * cos(i / 12 * pi), 0, .004) for i in range(13)]
            m.tube([(p.x * s, p.y, p.z) for p in lip], .013, c.get('lip', paint), seg=5)
        for s in (-1, 1): wheel(m, s * (hw(zw) - c['tread'] * .52), zw, c['axle'], c['tread'], *c.get('hub', ()))

    # Glasshouse: rings from the waist to the crown. Every ring has the same stops, so pillars run straight.
    stops, tags, levels = c['stops'], c['tags'], c['levels']
    y_, f_, r_, w_ = (c['house'][q] for q in ('y', 'front', 'rear', 'half'))

    def house(i, j, out=0):
        t = levels[j]
        px, pz = stops[i]
        f, r, w = f_(t), r_(t), w_(t)
        return Vector((px * (w + out), y_(t), (f + r) / 2 + pz * ((f - r) / 2 + out)))

    lo, hi = c['pane']

    def pane(i, j, s):
        glass = tags[i] != 'pillar' and lo <= levels[j] and levels[j + 1] <= hi
        return GLASS if glass else c.get('pillar', paint) if lo <= levels[j] and levels[j + 1] <= hi else c.get('roof', paint)
    ym = y_(.4)
    shell(m, len(stops), len(levels), house, pane, lambda p: (0, ym - .1, max(r_(0) + .5, min(f_(0) - .5, p.z))))
    # Frame round every pane.
    jl, jh = levels.index(lo), levels.index(hi)
    runs = []
    for i, t in enumerate(tags):
        if t == 'pillar': continue
        if runs and runs[-1][0] == t and runs[-1][2] == i: runs[-1][2] = i + 1
        else: runs.append([t, i, i + 1])
    tone, thick = c['frame']
    for s in (1, -1):
        for t, a, b in runs:
            if t == 'back': a, b = b, a  # open towards the middle, where the mirrored half joins on
            step = 1 if b > a else -1
            loop = [house(i, jl, .004) for i in range(a, b + step, step)] + [house(b, j, .004) for j in range(jl + 1, jh + 1)] + [house(i, jh, .004) for i in range(b - step, a - step, -step)]
            if t not in ('screen', 'back'): loop += [house(a, j, .004) for j in range(jh - 1, jl - 1, -1)]
            m.tube([(p.x * s, p.y, p.z) for p in loop], thick, tone, seg=4)
    return side, house


def seam(m, side, z, v0, v1, slant=0.0, col='#3a2c08', w=.007):
    """Gap of a door, laid on the flank."""
    if FAR: return
    for s in (-1, 1):
        for i in range(6):
            a, b = (v0 + (v1 - v0) * k / 6 for k in (i, i + 1))
            p, q = side(z + slant * a, a, .003), side(z + slant * b, b, .003)
            face(m, [(p.x * s, p.y, p.z - w), (p.x * s, p.y, p.z + w), (q.x * s, q.y, q.z + w), (q.x * s, q.y, q.z - w)], col, (s, 0, 0), smooth=False)


STOPS = lambda b0, b1, c0: [(0, 1), (.34, .995), (.66, .98), (.86, .945), (.955, .86), (.99, .74), (1, .4), (1, b0), (1, b1), (1, (b1 + c0) / 2), (.992, c0), (.965, c0 - .16 if c0 > -.75 else -.86), (.87, -.945), (.66, -.978), (.32, -.996), (0, -1)]


def ambassador():
    """Hindustan Ambassador: pontoon wings, a bonnet with a ridge down the middle, chrome everywhere, TAXI on the roof."""
    m = Model('ambassador')
    yellow, blue = '#eba712', '#182a63'
    c = dict(
        z=(-2.13, 2.08), axle=.325, tread=.17, wheels=[(1.27, .375), (-1.19, .355)],
        half=curve((-2.13, .64), (-2.05, .72), (-1.8, .785), (-1.2, .838), (-.5, .81), (.5, .815), (1.3, .828), (1.75, .81), (1.97, .765), (2.05, .72), (2.08, .67)),
        shoulder=curve((-2.13, .72), (-1.95, .82), (-1.4, .905), (-.7, .935), (.5, .945), (1.1, .95), (1.6, .93), (1.9, .885), (2.03, .83), (2.08, .77)),
        centre=curve((-2.13, .74), (-2.0, .87), (-1.7, .99), (-1.3, 1.055), (-.6, 1.05), (.7, 1.075), (1.2, 1.06), (1.65, 1.02), (1.92, .94), (2.04, .85), (2.08, .78)),
        sill=curve((-2.13, .40), (-1.8, .33), (0, .27), (1.7, .33), (2.08, .40)),
        bulge=curve((0, .925), (.2, .975), (.5, 1), (.75, .99), (.92, .955), (1, .91)),
        v=[0, .13, .3, .48, .64, .72, .86, .93, 1], u=[.05, .13, .24, .36, .52, .7, .86, 1],
        deck=curve((0, 0), (.13, .16), (.36, .55), (.7, .9), (1, 1)),
        # The wings stand proud of the bonnet and of the boot.
        wing=lambda z, u: .045 * math.exp(-((u - .1) / .09) ** 2) * min(1, max(0, (abs(z + .1) - .8) * 2)) * (1 if abs(z) < 1.9 else .4),
        band=(.72, .86, -1.99, 1.9, blue), cabin=(-1.5, .98),
        stops=STOPS(.13, .05, -.6), tags=['screen', 'screen', 'screen', 'pillar', 'pillar', 'front', 'front', 'pillar', 'rear', 'rear', 'pillar', 'pillar', 'pillar', 'back', 'back'],
        levels=[0, .12, .34, .56, .78, .86, .92, .96, .985, 1],
        house=dict(y=curve((0, .93), (.12, 1.03), (.56, 1.29), (.78, 1.425), (.86, 1.475), (.92, 1.518), (.96, 1.55), (.985, 1.57), (1, 1.578)),
                   front=curve((0, .99), (.12, .9), (.56, .6), (.78, .46), (.86, .4), (.92, .31), (.96, .16), (.985, -.03), (1, -.3)),
                   rear=curve((0, -1.52), (.12, -1.455), (.34, -1.375), (.56, -1.255), (.78, -1.075), (.86, -.975), (.92, -.85), (.96, -.7), (.985, -.52), (1, -.32)),
                   half=curve((0, .765), (.12, .735), (.56, .652), (.78, .6), (.86, .57), (.92, .51), (.96, .4), (.985, .24), (1, 0))),
        pane=(.12, .78), frame=('#1b1c1e', .012), hub=('#a4a8a8', .36))
    side, house = car(m, c, yellow)

    for z, sl in ((.66, 0), (-.13, 0), (-.93, .1)): seam(m, side, z, .02, 1, sl)
    for z in (.0, -.79):
        for s in (-1, 1):
            p = side(z, .9, .02)
            m.tube([(p.x * s, p.y, z - .06), (p.x * s + s * .012, p.y, z), (p.x * s, p.y, z + .06)], .011, CHROME, seg=5)
    # Vent panes in the front doors, wipers, mirrors.
    for s in (-1, 1):
        a, b = house(5, 1, .006), house(6, 4, .006)
        m.beam((a.x * s, a.y, a.z - .2), (b.x * s, b.y, b.z + .06), .014, CHROME)
        p, q = Vector((s * .16 - .1, 1.09, .95)), Vector((s * .16 + .16, 1.31, .635))
        m.beam(p, q, .012, BLACK)
        m.beam((s * .7, 1.0, .74), (s * .84, 1.09, .76), .016, CHROME)
        m.box(.15, .095, .05, '#2b2d30', s * .88, 1.075, .76, bevel=.02)
        g0, g1 = house(10, 1, .007), house(10, 4, .007)  # quarter light at the back of the rear door
        m.beam((g0.x * s, g0.y, g0.z + .2), (g1.x * s, g1.y, g1.z + .13), .014, CHROME)
    # Crease of the bonnet with its chrome spear and badge.
    top = c['centre']
    m.tube([(0, top(z) - .006, z) for z in (.99, 1.2, 1.4, 1.6, 1.8, 1.95)], [.012, .02, .024, .024, .02, .01], yellow, seg=6)
    m.tube([(0, top(z) + .016, z) for z in (1.5, 1.6, 1.75, 1.86)], [.004, .012, .015, .006], CHROME, seg=6, cap=True)
    m.box(.05, .045, .012, CHROME, 0, .80, 2.075, bevel=.006)
    # Nose: a wide slatted grille, arched along the top, between big round lamps; amber lamps beside its foot.
    deep = lambda x: 2.112 - .1 * abs(x / .6) ** 2.4
    crown = lambda x: .755 - .055 * abs(x / .47) ** 2.2
    foot = lambda x: .515 + .02 * abs(x / .47) ** 4
    xs = [-.47 + .94 * i / 14 for i in range(15)]
    for a, b in zip(xs, xs[1:]): face(m, [(a, foot(a), deep(a)), (b, foot(b), deep(b)), (b, crown(b), deep(b)), (a, crown(a), deep(a))], '#15171a', (0, 0, 1), smooth=False)
    m.tube([(x, foot(x), deep(x)) for x in xs] + [(x, crown(x), deep(x)) for x in xs[::-1]] + [(xs[0], foot(xs[0]), deep(xs[0]))], .017, CHROME, seg=6)
    for i in range(8):
        y = .54 + i * .025
        row = [x for x in xs[::2] if crown(x) > y + .008]
        if i == 4: m.tube([(x, y + .003, deep(x) + .002) for x in xs if crown(x) > y], .019, yellow, seg=6)  # painted bar between the two banks of slats
        else: m.tube([(x, y, deep(x) + .008) for x in row], .0085, CHROME, seg=4)
    for s in (-1, 1):
        m.tube([(s * .625, .755, 1.8), (s * .625, .765, 2.06)], [.125, .13], yellow, seg=18)
        lamp(m, (s * .625, .765, 2.078), .117, (s * .05, 0, 1), deep=.03)
        lamp(m, (s * .595, .56, 2.1), .05, (s * .1, 0, 1), col=AMBER, deep=.06)
        p = side(1.36, .92, .008)
        m.box(.02, .03, .06, AMBER, s * p.x, p.y, 1.36, 'glow')
    # Valance under the bumper: recess for the plate, two louvres and a chrome lip.
    m.grid([[(x, y, z - .3 * abs(x / .74) ** 3) for x in (-.74, -.62, -.4, 0, .4, .62, .74)] for y, z in ((.27, 1.95), (.31, 2.07), (.45, 2.1))], yellow, flip=True)
    for s in (-1, 1):
        for y in (.31, .34, .37): m.box(.09, .014, .012, '#15161a', s * .4, y, 2.103)
    m.tube([(-.42, .265, 2.1), (-.36, .25, 2.17), (0, .245, 2.19), (.36, .25, 2.17), (.42, .265, 2.1)], .02, CHROME, seg=6, cap=True)
    # Bumpers with overriders.
    for z, d in ((2.2, 1), (-2.24, -1)):
        bar = [(x, .43, z - d * .2 * abs(x / .82) ** 3) for x in (-.83, -.74, -.5, -.25, 0, .25, .5, .74, .83)]
        m.tube(bar, .06, CHROME, seg=8, cap=True)
        for s in (-1, 1):
            m.box(.075, .17, .07, '#1a1b1d', s * .44, .355, z + d * .03, bevel=.02)
            m.beam((s * .44, .43, z), (s * .44, .43, z - d * .2), .05, '#2a2c2f')
    plate(m, 'WB 04 G 3127', (0, .345, 2.235), FRONT)
    plate(m, 'WB 04 G 3127', (0, .60, -2.15), BACK, w=.46)
    # Tail: upright lamps at the corners, boot handle and seam.
    for s in (-1, 1):
        m.box(.1, .24, .07, CHROME, s * .54, .53, -2.13, bevel=.02)
        for y, col in ((.555, TAIL), (.655, AMBER)): m.box(.07, .085, .01, col, s * .54, y, -2.168, 'glow')
    m.beam((-.1, .82, -2.095), (.1, .82, -2.095), .022, CHROME)
    m.tube([(x, c['centre'](z) * (1 - .035 * (x / .52) ** 2) + .001, z) for x, z in [(-.55, -1.55), (-.54, -1.9), (-.48, -2.07)]], .005, '#6d5010', seg=3)
    m.tube([(x, c['centre'](z) * (1 - .035 * (x / .52) ** 2) + .001, z) for x, z in [(.55, -1.55), (.54, -1.9), (.48, -2.07)]], .005, '#6d5010', seg=3)
    # Roof sign and aerial, and what the law wants written on the doors.
    m.box(.5, .03, .14, '#1b1c1e', 0, 1.572, -.12)
    m.box(.54, .11, .12, '#f0b31b', 0, 1.6, -.12, bevel=.03)
    text(m, 'TAXI', .08, (0, 1.652, -.0595), FRONT, '#b3201a', wide=.4)
    text(m, 'TAXI', .08, (0, 1.652, -.1805), BACK, '#b3201a', wide=.4)
    m.tube([(.62, 1.0, .86), (.66, 1.75, .66)], .004, '#c8ccd0', seg=3)
    for s, r in ((1, LEFT), (-1, RIGHT)):
        # The red ring with TAXI on the rear door, the owner's lettering on the stripe and the wing.
        p = side(-.42, .5, .012)
        ring(m, (p.x * s, p.y, -.42), .115, .008, '#b3201a', (s, .04, 0), 20)
        text(m, 'TAXI', .055, (p.x * s, p.y, -.42), r, '#b3201a', wide=.17)
        p = side(-.42, .79, .008)
        text(m, 'WB 04 G 3127', .038, (p.x * s, p.y, -.42), r, '#eef0ee', wide=.4)
        p = side(.3, .56, .01)
        text(m, 'NO REFUSAL', .05, (p.x * s, p.y, .3), r, blue, wide=.5)
        p = side(1.62, .79, .008)
        text(m, 'Ma Tara', .038, (p.x * s, p.y, 1.62), r, '#eef0ee', wide=.22)
    # Published length is 4.325 m over the bumpers on a wheelbase of 2.464 m: take up the difference in the overhangs.
    front, rear = max(p.z for p in m.v), min(p.z for p in m.v)
    for p in m.v:
        if p.z > 1.62: p.z = 1.62 + (p.z - 1.62) * (2.165 - 1.62) / (front - 1.62)
        if p.z < -1.55: p.z = -1.55 + (p.z + 1.55) * (2.16 - 1.55) / (-rear - 1.55)
    OUT.append(m.done(.5, .5))


def tallboy(taxi):
    """Tall five-door hatchback: as a yellow cab with a skyline along its doors, or white for the game to paint."""
    m = Model('cab' if taxi else 'hatch')
    paint = '#f2b411' if taxi else '#ffffff'
    dark = '#17181a'
    c = dict(
        z=(-1.80, 1.80), axle=.29, tread=.17, wheels=[(1.2, .335), (-1.2, .335)],
        half=curve((-1.8, .70), (-1.7, .775), (-1.3, .81), (0, .81), (1.1, .81), (1.5, .79), (1.72, .735), (1.8, .64)),
        shoulder=curve((-1.8, .93), (-1.2, .98), (0, .96), (.9, .955), (1.3, .945), (1.6, .915), (1.74, .87), (1.8, .80)),
        centre=curve((-1.8, .95), (-1.2, 1.0), (0, 1.0), (.9, 1.055), (1.3, 1.045), (1.6, 1.0), (1.74, .93), (1.8, .83)),
        sill=curve((-1.8, .30), (0, .22), (1.8, .26)),
        bulge=curve((0, .94), (.2, .985), (.5, 1), (.7, .99), (.88, .97), (1, .93)),
        v=[0, .1, .2, .4, .58, .72, .8, .9, 1], u=[.06, .15, .3, .5, .75, 1],
        deck=curve((0, 0), (.15, .35), (.5, .8), (1, 1)),
        band=(0, .11, -1.5, 1.5, dark), cabin=(-1.79, 1.0),
        stops=STOPS(.09, .02, -.62), tags=['screen', 'screen', 'screen', 'pillar', 'pillar', 'front', 'front', 'pillar', 'rear', 'rear', 'pillar', 'pillar', 'back', 'back', 'back'],
        levels=[0, .08, .34, .6, .84, .91, .95, .98, 1],
        house=dict(y=curve((0, .95), (.08, 1.02), (.6, 1.34), (.84, 1.505), (.91, 1.57), (.95, 1.605), (.98, 1.63), (1, 1.64)),
                   front=curve((0, 1.08), (.08, 1.0), (.6, .72), (.84, .56), (.91, .46), (.95, .3), (.98, .02), (1, -.45)),
                   rear=curve((0, -1.79), (.08, -1.785), (.6, -1.72), (.84, -1.66), (.91, -1.59), (.95, -1.46), (.98, -1.15), (1, -.5)),
                   half=curve((0, .775), (.08, .765), (.6, .70), (.84, .655), (.91, .615), (.95, .54), (.98, .34), (1, 0))),
        pane=(.08, .84), frame=('#0d0e10', .009), pillar=dark, hub=('#b4babf', .55), lip=dark)
    side, house = car(m, c, paint)
    line = '#5a4208' if taxi else '#8b8d90'
    for z, sl in ((.78, -.05), (-.1, 0), (-.93, .06)): seam(m, side, z, .06, 1, sl, line)
    for z in (.02, -.8):
        for s in (-1, 1):
            p = side(z, .82, .018)
            m.box(.02, .028, .15, '#24262a' if taxi else '#dfe1e3', p.x * s, p.y, z, bevel=.006)
    for s in (-1, 1):
        m.beam((s * .74, 1.05, .83), (s * .86, 1.07, .83), .03, dark)
        m.box(.15, .12, .08, BLACK if taxi else paint, s * .9, 1.02, .84, bevel=.025)
        face(m, [(s * .9 - .06, 1.035, .798), (s * .9 + .06, 1.035, .798), (s * .9 + .06, 1.125, .798), (s * .9 - .06, 1.125, .798)], '#8fa3b0', (0, 0, -1), smooth=False)
        m.beam((s * .2 - .16, 1.045, 1.045), (s * .2 + .2, 1.13, .935), .012, BLACK)
        # Roof rails.
        m.tube([(s * .56, 1.57, .36), (s * .575, 1.625, .24), (s * .575, 1.635, -1.2), (s * .55, 1.58, -1.4)], .014, dark if taxi else '#b9bec2', seg=5)
        # Tall headlamps wrapped round the corners, fog lamps, tall red lamps up the back pillars.
        on = lambda z, v, o=.012: Vector((side(z, v, o).x * s, side(z, v).y + .004, z + (.02 if z > 1.7 else 0)))
        zs, vs = (1.45, 1.55, 1.64, 1.71, 1.76, 1.8), (.76, .87, .98)
        for za, zb in zip(zs, zs[1:]):
            for v0, v1 in zip(vs, vs[1:]):
                dip = lambda z, v: v + (.1 if z < 1.5 and v < .8 else 0)
                face(m, [on(za, dip(za, v0)), on(zb, v0), on(zb, v1), on(za, v1)], '#cfd5d9', (s * .6, .1, 1))
        disc(m, on(1.765, .87, .03) + Vector((0, 0, .02)), .062, LAMP, (s * .75, .1, 1), 'glow')
        disc(m, on(1.62, .88, .026), .04, AMBER, (s * 1, .1, .5), 'glow', seg=10)
        for j, col in ((0, '#d9dcdc'), (1, TAIL), (2, '#a80f0c'), (3, TAIL)):
            q = [house(i, j + e, .014) for i, e in ((11, 0), (12, 0), (12, 1), (11, 1))]
            face(m, [(p.x * s, p.y, p.z) for p in q], col, (s * .5, 0, -1), 'glow', smooth=False)
        m.box(.24, .022, .012, '#a3130f', s * .5, .5, -1.838)  # reflector in the bumper
        disc(m, (s * .56, .4, 1.795), .045, LAMP, (0, 0, 1), 'glow', seg=12)
    # Grille, bumpers and hatch.
    m.box(1.0, .1, .03, dark, 0, .72, 1.79, bevel=.01)
    m.box(.96, .014, .035, '#c4cacf', 0, .745, 1.795)
    m.box(.96, .014, .035, '#c4cacf', 0, .785, 1.795)
    disc(m, (0, .77, 1.816), .045, '#dfe3e5', (0, 0, 1), seg=12)
    m.box(1.15, .17, .05, dark, 0, .33, 1.782, bevel=.015)
    for y in (.39, .43): m.box(.9, .012, .06, '#3b3e42', 0, y, 1.784)
    m.box(1.42, .22, .09, paint, 0, .38, -1.785, bevel=.04)
    m.box(1.1, .07, .08, dark, 0, .3, -1.775)
    m.box(.78, .075, .03, dark, 0, .84, -1.81, bevel=.015)
    m.tube([(-.52, .9, -1.808), (-.5, .53, -1.812), (.5, .53, -1.812), (.52, .9, -1.808)], .005, line, seg=3)
    m.beam((-.02, 1.08, -1.80), (.34, 1.14, -1.79), .012, BLACK)
    bg = '#f2c21b' if taxi else '#f1f1ec'
    n = 'WB 25 K 8806' if taxi else 'WB 26 T 4419'
    plate(m, n, (0, .47, 1.808), FRONT, bg)
    plate(m, n, (0, .73, -1.812), BACK, bg)
    if taxi:
        m.box(.5, .13, .15, '#f7f5ee', 0, 1.645, -.2, bevel=.02)
        # Slatted carrier on the roof, the name of the hailing app across the back window.
        for z in (-1.3, -1.12, -.94, -.76, -.58): m.beam((-.58, 1.665, z), (.58, 1.665, z), .035, '#8a6b45')
        for x in (-.4, 0, .4): m.beam((x, 1.68, -1.36), (x, 1.68, -.52), .022, '#2a2c2f')
        disc(m, (.02, 1.17, -1.80), .03, '#e8722a', (0, 0, -1), seg=10)
        text(m, 'yatri shathi', .07, (-.24, 1.17, -1.80), BACK, '#f4f5f2', (0, 1, .1), wide=.4)
        text(m, 'TAXI', .085, (0, 1.712, -.1245), FRONT, '#c0251c', wide=.4)
        text(m, 'TAXI', .085, (0, 1.712, -.2755), BACK, '#c0251c', wide=.4)
        # The dome of the Victoria Memorial, the great bridge and a tram, cut out in black along the doors.
        for s, r in ((1, LEFT), (-1, RIGHT)):
            k = -1 if s > 0 else 1

            def cut(pts, z, y0=.0, h=1.0):
                q = [side(z + k * px, .3 + (y0 + py * h) * .4, .006) for px, py in pts]
                face(m, [(p.x * s, p.y, p.z) for p in q], '#15161a', (s, 0, 0), smooth=False)
            for a, b, h in ((-.34, .34, .25), (-.34, -.24, .42), (.24, .34, .42), (-.13, .13, .45)): cut([(a, 0), (b, 0), (b, h), (a, h)], -.42)
            cut([(.12 * cos(t), .45 + .42 * sin(t)) for t in [i / 10 * pi for i in range(11)]], -.42)
            cut([(-.008, .85), (.008, .85), (.004, 1.08), (-.004, 1.08)], -.42)
            for x in (-.29, .29): cut([(x + .05 * cos(t), .42 + .16 * sin(t)) for t in [i / 6 * pi for i in range(7)]], -.42)
            for x in (-.2, .2): cut([(x - .025, 0), (x + .025, 0), (x + .018, 1), (x - .018, 1)], .38)
            cut([(-.42, .12), (.42, .12), (.42, .2), (-.42, .2)], .38)
            cut([(-.2, .97), (.2, .97), (.2, 1.03), (-.2, 1.03)], .38)
            for x0, x1 in ((-.42, -.2), (.42, .2), (0, -.2), (0, .2)): cut([(x0 - .008, .2), (x0 + .008, .2), (x1 + .008, .98), (x1 - .008, .98)], .38)
            p = side(-.02, .84, .007)
            text(m, 'YATRI SHATHI', .06, (p.x * s, p.y, .42), r, '#17181b', wide=.52)
    # Published: 3.655 long, 1.62 wide, 1.675 high over the rails, wheelbase 2.435.
    lo, hi = min(p.z for p in m.v), max(p.z for p in m.v)
    fit(m, [(lo, -1.8275), (-1.54, -1.5575), (-.86, -.8775), (.86, .8775), (1.54, 1.5575), (hi, 1.8275)], [(0, 0), (.9, .9), (1.647, 1.675), (2, 2.04)])
    OUT.append(m.done(.5, .5))


# ---------------------------------------------------------------- buses

def coach(name, hz, high, tones, axles, openings, doors, dress):
    """Box-bodied bus. openings: (z0, z1) of the side windows; doors: (z0, z1) on the driver's left."""
    m = Model(name)
    body, low, stripe, roof, rail = (tones[k] for k in ('body', 'low', 'stripe', 'roof', 'rail'))
    HX, r0 = 1.23, .3
    R, arch = axles[0][1], axles[0][1] + .1
    bottom, top = tones.get('sill', 1.43), high - tones.get('head', .76)  # of the side windows
    levels = [.36, .62, .98, bottom - .16, bottom - .09, bottom, (bottom + top) / 2, top, top + .06, high - .36, high - .2, high - .1, high - .04, high]
    zs = {-hz + r0, hz - r0}
    for a, b in openings + doors: zs |= {a, b}
    for zw, _ in axles: zs |= {round(zw + arch * cos(i / 8 * pi), 4) for i in range(9)}
    zs = sorted((z for z in zs if abs(z) <= hz - r0 + 1e-6), reverse=True)
    corner = [(HX - r0 + r0 * sin(t), hz - r0 + r0 * cos(t)) for t in [i / 5 * pi / 2 for i in range(6)]]
    plan = [(x, hz + .05 * (1 - (x / .95) ** 2)) for x in (0, .32, .64)] + corner + [(HX, z) for z in zs[1:-1]] + [(x, -z) for x, z in reversed(corner)] + [(x, -hz) for x in (.64, .32, 0)]
    tuck = curve((0, 1), (high - .36, 1), (high - .2, .975), (high - .1, .92), (high - .04, .76), (high, 0))
    long = curve((0, 1), (high - .36, 1), (high - .2, .993), (high - .1, .975), (high - .04, .93), (high, .7))
    lean = curve((0, 0), (1.3, 0), (high - .7, -.16), (high, -.24))

    def at(i, j):
        x, z = plan[i]
        y = levels[j]
        if y < 1.2 and abs(x - HX) < 1e-6:
            for zw, _ in axles:
                if abs(z - zw) < arch: y = max(y, R + math.sqrt(arch ** 2 - (z - zw) ** 2))
        z *= long(y)
        if z > hz - .9: z += lean(y) * (z - hz + .9) / .9
        return x * tuck(y), y, z

    def cell(i, j, s):
        (x0, za), (x1, zb) = plan[i], plan[i + 1]
        y, z = (levels[j] + levels[j + 1]) / 2, (za + zb) / 2
        flank = abs(x0 - HX) < 1e-6 and abs(x1 - HX) < 1e-6
        front, back = za > hz - r0 - 1e-6 and not flank, zb < -hz + r0 + 1e-6 and not flank
        if flank and s > 0 and any(a <= z <= b for a, b in doors) and y < top: return '#1a2026' if y > .62 else '#0f1113'
        if front:
            if bottom - .16 < y < top + .05 and x0 < HX - .02: return GLASS
            if top < y < high - .36: return '#111316'
        if back and bottom < y < top and x0 < .9: return GLASS
        if flank and bottom < y < top and any(a <= z <= b for a, b in openings): return GLASS
        if bottom - .16 < y < bottom - .09: return stripe
        if bottom < y < top + .06: return rail
        if y > top: return roof if y > high - .36 else tones.get('cant', body)
        return low if y < bottom - .16 else body
    shell(m, len(plan), len(levels), at, cell, lambda p: (0, min(high - .5, max(.6, p.y)), max(-hz + 1, min(hz - 1, p.z))))
    face(m, [(-HX * .97, .37, -hz + .1), (HX * .97, .37, -hz + .1), (HX * .97, .37, hz - .1), (-HX * .97, .37, hz - .1)], BLACK, (0, -1, 0), smooth=False)
    for s in (-1, 1): face(m, [(s * .72, .3, -hz + .2), (s * .72, .3, hz - .2), (s * .72, 1.2, hz - .2), (s * .72, 1.2, -hz + .2)], BLACK, (s, 0, 0), smooth=False)
    for zw, r in axles:
        for s in (-1, 1):
            wheel(m, s * (HX - .17), zw, r, .27, tones.get('hub', '#8d9296'), .42, 20)
            for i in range(6): m.tube([(s * (HX - .055), r + .13 * cos(i * pi / 3), zw + .13 * sin(i * pi / 3)), (s * (HX - .03), r + .13 * cos(i * pi / 3), zw + .13 * sin(i * pi / 3))], .016, '#55595c', seg=4, cap=True)
            m.tube([(s * (HX + .008), R + arch * sin(i / 12 * pi), zw + arch * cos(i / 12 * pi)) for i in range(13)], .022, '#1b1c1e', seg=4)
    # Window frames of aluminium: outline, a sliding sash and a guard bar.
    alu = tones.get('alu', '#b4babd')
    X = HX + .008
    for s in (-1, 1):
        for a, b in openings:
            if s > 0 and any(a < d1 and b > d0 for d0, d1 in doors): continue
            if FAR: m.beam((s * X, bottom, a), (s * X, top, a), .07, alu)
            for p, q in (((a, bottom), (b, bottom)), ((a, top), (b, top)), ((a, bottom), (a, top)), ((b, bottom), (b, top)), (((a + b) / 2, bottom), ((a + b) / 2, top)), ((a, top - .26), (b, top - .26))):
                m.beam((s * X, p[1], p[0]), (s * X, q[1], q[0]), .028, alu)
            for y in tones.get('bars', ()): m.beam((s * (X + .02), y, a), (s * (X + .02), y, b), .016, '#8f979b')
        m.beam((s * X, high - .34, -hz + .32), (s * X, high - .34, hz - .4), .03, alu)
    for a, b in doors:
        mid = (a + b) / 2
        for p, q in ((a, mid), (mid, b)):
            for y0, y1 in ((.62, bottom - .07), (bottom + .03, top - .06)):
                face(m, [(X + .004, y0, p + .06), (X + .004, y0, q - .06), (X + .004, y1, q - .06), (X + .004, y1, p + .06)], '#33434c', (1, 0, 0), smooth=False)
            m.tube([(X + .035, .85, (p + q) / 2), (X + .035, 1.6, (p + q) / 2)], .013, '#e8c02a', seg=5)
        for z in (a, mid, b): m.beam((X, .42, z), (X, top, z), .04, '#22262a')
        m.beam((X, top, a), (X, top, b), .05, '#22262a')
        m.box(.2, .05, b - a, '#6d7276', HX + .02, .37, mid)
    dress(m, dict(hz=hz, high=high, top=top, bottom=bottom, HX=HX, X=X, z=lambda y: hz + .05 + lean(y)))
    OUT.append(m.done(.55, .9))


def mirrors(m, b, tone=BLACK, out=.42):
    """Long arms from the corners of the roof, a big glass on each."""
    z = b['hz'] - .1
    for s in (-1, 1):
        x = s * (b['HX'] + .2)
        m.tube([(s * (b['HX'] - .12), b['top'] + .1, z), (x, b['top'] + .12, z + out * .8), (x, b['top'] - .12, z + out)], .022, tone, seg=6)
        m.box(.24, .44, .09, tone, x, b['top'] - .56, z + out, bevel=.03)
        face(m, [(x - .095, b['top'] - .52, z + out - .049), (x + .095, b['top'] - .52, z + out - .049), (x + .095, b['top'] - .17, z + out - .049), (x - .095, b['top'] - .17, z + out - .049)], '#93a7b3', (0, 0, -1), smooth=False)


def bigbus(tourist=False):
    """The royal blue city bus of the state: a screen from side to side, amber destination board, twin round lamps.
    As a tourist coach it is turquoise with a yellow and orange swoosh and one door, and waits beside the park."""
    route, place, name = ('', 'TOURIST', 'BARISHAN') if tourist else ('215A', 'KARUNAMOYEE', 'PARIBAHAN')
    number = 'WB 73 E 2290' if tourist else 'WB 04 J 1184'
    slat, pod = ('#1d7f86', '#e4e6e4') if tourist else ('#3f73c4', '#2a62b8')
    def dress(m, b):
        z, hz, X, top, high = b['z'], b['hz'], b['X'], b['top'], b['high']
        # Pillar down the middle of the screen, black rim, two long wipers.
        m.beam((0, 1.3, z(1.3) + .012), (0, top + .02, z(top) + .012), .035, BLACK)
        for s in (-1, 1):
            m.beam((s * .12, 1.33, z(1.3) + .03), (s * .75, 1.95, z(1.95) + .012), .02, BLACK)
            m.beam((s * .3, 1.42, z(1.4) + .035), (s * .85, 1.38, z(1.4) + .0), .014, BLACK)
        # Lit board.
        y = (top + high - .36) / 2 + .02
        up = Vector((0, 1, -.13)).normalized()
        zb = z(y) + .012
        face(m, [(-.98, y - .15, zb - .012), (.98, y - .15, zb - .012), (.98, y + .15, zb - .05), (-.98, y + .15, zb - .05)], '#0a0b0c', (0, 0, 1), smooth=False)
        if route: text(m, route, .19, (-.72, y, zb + .012), FRONT, LED, up, 'glow', wide=.42)
        text(m, place, .15, (.24 if route else 0, y, zb + .012), FRONT, LED, up, 'glow', wide=1.36)
        # Nose: black band with the maker's badge, tapering grille of three openings, dark swept lamp clusters, painted bumper.
        f = hz + .055
        fz = lambda x: hz + .05 * (1 - (x / .95) ** 2) if abs(x) < .93 else hz - .3 + math.sqrt(max(0, .09 - (abs(x) - .93) ** 2))
        skin = tones['low']

        def plane(pts, col, out=.008, mat='paint'):  # flat piece wrapped round the bowed nose
            face(m, [(x, y, fz(x) + out) for x, y in pts], col, (0, 0, 1), mat, False)
        for x0, x1 in ((-1.12, -.93), (-.93, -.5), (-.5, 0), (0, .5), (.5, .93), (.93, 1.12)):
            low = lambda x: 1.12 + .1 * min(1, abs(x) / 1.1) ** 3
            plane([(x0, low(x0)), (x1, low(x1)), (x1, 1.345), (x0, 1.345)], '#101214')
        ring(m, (0, 1.275, f + .012), .05, .009, CHROME, (0, 0, 1), 16)
        text(m, 'A', .05, (0, 1.275, f + .012), FRONT, CHROME)
        text(m, 'ASHOKA LEYLINE', .05, (0, 1.175, f + .012), FRONT, '#e4e7e8', wide=.72)
        for (y0, y1, w0, w1) in ((.965, 1.05, .56, .60), (.70, .925, .44, .55), (.60, .66, .38, .43)):
            for e in (-1, 1): plane([(0, y0), (e * w0, y0), (e * w1, y1), (0, y1)], '#0d0f11', .012)
        for i in range(5): m.box(.9, .012, .02, '#2c3033', 0, .725 + i * .04, f + .008)
        for s in (-1, 1):
            m.beam((s * .66, .58, fz(.66) + .012), (s * .7, 1.1, fz(.7) + .012), .03, skin)
            shape = [(.72, .79), (.92, .75), (1.1, .80), (1.155, .93), (1.0, .945), (.8, .90)]
            face(m, [(s * x, y, fz(x) + .02) for x, y in shape], '#0f1114', (s * .3, 0, 1), smooth=False)
            for x, rr, col in ((.8, .042, LAMP), (.91, .055, LAMP), (1.03, .05, LAMP)): lamp(m, (s * x, .845, fz(x) + .035), rr, (s * (x - .7), 0, 1), rim='#8d9499', col=col, deep=.02)
            disc(m, (s * 1.13, .885, fz(1.13) + .05), .028, AMBER, (s, 0, .6), 'glow', 10)
            disc(m, (s * .82, .47, f + .035), .05, '#121417', (0, 0, 1), seg=12)
        if not tourist: text(m, 'P.D.', .1, (.84, 1.03, fz(.84) + .02), (1, 0, -.1), '#f2f4f3')
        m.box(2.3, .3, .16, skin, 0, .36, hz - .03, bevel=.06)
        m.box(1.5, .035, .02, '#101214', 0, .385, f + .0)
        for s in (-1, 1):
            if not tourist:  # white oval with the badge of the corporation
                z0 = -1.25 if s > 0 else .1
                face(m, [(s * (X + .006), 1.02 + .13 * sin(a), z0 + .21 * cos(a)) for a in [i / 20 * math.tau for i in range(20)]], '#f2f4f3', (s, 0, 0), smooth=False)
                text(m, 'WBTS', .09, (s * (X + .012), 1.02, z0), LEFT if s > 0 else RIGHT, '#1b4fae', wide=.3)
            if tourist:
                for a, col in ((-1.95, '#f2c12e'), (-1.45, '#e8702a'), (-.95, '#15181b')): face(m, [(s * (X + .005), .46, a), (s * (X + .005), .46, a + .42), (s * (X + .005), 1.26, a + 2.3), (s * (X + .005), 1.26, a + 1.7)], col, (s, 0, 0), smooth=False)
                text(m, name, .34, (s * (X + .012), .92, -.55), LEFT if s > 0 else RIGHT, '#fff1cf', wide=2.1)
            else: text(m, name, .15, (s * (X + .004), 1.13, -4.0 if s > 0 else -.9), LEFT if s > 0 else RIGHT, '#f4f5f2', wide=1.3)
            if BENGALI and not tourist: text(m, 'কলকাতা', .2, (s * (X + .004), 1.12, 1.55), LEFT if s > 0 else RIGHT, '#f6c62e', wide=.9, font=BENGALI)
            m.box(.012, .07, .16, AMBER, s * (X + .002), 1.18, 3.5, 'glow')
        plate(m, number, (0, .5, hz + .068), FRONT, w=.62, h=.14)
        mirrors(m, b)
        # Roof: air intake, hatches, and a pod over the back.
        m.box(1.5, .17, 2.3, pod, 0, high - .05, -2.2, bevel=.06)
        for q in (-3.0, -2.4, -1.8, -1.3): m.box(1.1, .012, .32, '#1a2c4c', 0, high + .122, q)
        for q in (.3, 2.4): m.box(.72, .06, .72, '#dfe3e5', 0, high - .02, q, bevel=.03)
        # Back: engine louvres, lamps, plate, route number in the window.
        r = -hz - .006
        m.box(1.5, .5, .02, '#16181b', 0, .66, r, bevel=.0)
        for i in range(8): m.box(1.44, .025, .04, slat, 0, .69 + i * .058, r - .008)
        m.box(2.24, .22, .1, '#1b1d20', 0, .36, -hz + .0, bevel=.04)
        for s in (-1, 1):
            for y, col in ((.74, AMBER), (.89, TAIL), (1.04, TAIL)):
                ring(m, (s * .86, y, r - .004), .062, .009, CHROME, (0, 0, -1), 14)
                disc(m, (s * .86, y, r - .006), .058, col, (0, 0, -1), 'glow', 14)
        plate(m, number, (0, 1.38 - .13, r), BACK, w=.56, h=.13)
        if route: text(m, route, .22, (.55, top - .2, r - .006), BACK, LED, mat='glow', wide=.5)
        text(m, 'STOP', .11, (-.55, 1.19, r - .012), BACK, '#f4f5f2')
    gaps = [(3.62, 4.72), (2.5, 3.5), (1.4, 2.4), (.86, 1.3), (-.5, .76), (-1.62, -.62), (-2.74, -1.74), (-3.86, -2.86), (-4.86, -3.98)]
    blue = '#1f57c2'
    tones = dict(body=blue, low=blue, stripe='#f0a81c', roof='#2a62c4', rail='#15181b', cant=blue)
    if tourist: tones = dict(body='#1fa3ad', low='#1c97a3', stripe='#f0b41c', roof='#25a9b2', rail='#15181b', cant='#1fa3ad')
    coach('coach' if tourist else 'bus', 5.2, 3.12, tones, [(2.62, .48), (-2.66, .48)], gaps, [(3.62, 4.72)] if tourist else [(3.62, 4.72), (-.5, .76)], dress)


def minibus(blue=False):
    """Kolkata's private buses, their noses painted by hand: the maroon minibus with a yellow route board, and the longer
    sky-blue bus with an orange one. Heights on the nose are measured from Street View against the width of the body."""
    skin, dark, belt = ('#2f86cf', '#1f64a6', '#e8962b') if blue else ('#97242a', '#6a2023', '#edb92a')
    number = 'WB 25 D 3317' if blue else 'WB 11 C 5062'
    GOLD, TEAL, RED, WHITE, INK = '#efb92b', '#1d8d8c', '#c4262a', '#f1eee2', '#1a1512'

    def dress(m, b):
        hz, X, top, high = b['hz'], b['X'], b['top'], b['high']
        lean = lambda y: b['z'](y) - hz - .05
        bow = lambda x: hz + .05 * (1 - (x / .95) ** 2) if abs(x) < .93 else hz - .3 + math.sqrt(max(0, .09 - (abs(x) - .93) ** 2))
        on = lambda x, y, out=.014: Vector((x, y, bow(x) + lean(y) + out))
        breaks = [-1.16, -1.05, -.93, -.64, -.32, 0, .32, .64, .93, 1.05, 1.16]

        def tile(x0, x1, y0, y1, col, out=.014, mat='paint'):  # flat colour wrapped round the bowed nose
            xs = [x0] + [x for x in breaks if x0 < x < x1] + [x1]
            for p, q in zip(xs, xs[1:]): face(m, [on(p, y0, out), on(q, y0, out), on(q, y1, out), on(p, y1, out)], col, (0, 0, 1), mat, False)

        def leaves(x0, x1, y, h, cols, step, out=.02):  # painted scrolls: a row of leaves, turned one up, one down
            if FAR: return
            n = max(1, round((x1 - x0) / step))
            for i in range(n):
                x, d, t = x0 + (i + .5) * (x1 - x0) / n, 1 if i % 2 else -1, step * .46
                face(m, [on(x - t, y - d * h * .4, out), on(x, y - h * .16, out), on(x + t, y + d * h * .4, out), on(x, y + h * .3, out)], cols[i % len(cols)], (0, 0, 1), smooth=False)

        # Skirt and three grilles one above the other, lamps in chrome frames beside them.
        tile(-1.16, 1.16, .56, .98, skin)
        for w, y0, y1, n, back, bar in ((.50, .63, .79, 4, '#2a0d0e', RED if not blue else '#3f7fb8'), (.70, .81, .97, 4, '#3a2a0d', GOLD), (1.12, .99, 1.18, 5, '#0c3436', TEAL)):
            tile(-w, w, y0, y1, back, .02)
            for i in range(n):
                y = y0 + (i + .5) * (y1 - y0) / n
                tile(-w, w, y - .013, y + .013, bar, .034)
        disc(m, on(0, 1.0, .05), .085, CHROME, (0, 0, 1), seg=16)
        disc(m, on(0, 1.0, .056), .062, '#3a4144', (0, 0, 1), seg=16)
        for s in (-1, 1):
            x0, x1 = sorted((s * .79, s * 1.12))
            tile(x0, x1, .67, .96, '#b9bfc1', .022)
            tile(x0 + .035, x1 - .035, .705, .925, LAMP, .036, 'glow')
            x0, x1 = sorted((s * 1.02, s * 1.14))
            tile(x0, x1, 1.25, 1.35, AMBER, .034, 'glow')
        # Yellow panel with red flames and the name of the chassis; flowered band; bare metal below the screen.
        tile(-1.16, 1.16, 1.19, 1.42, GOLD, .018)
        for s in (-1, 1): leaves(*sorted((s * .5, s * 1.0)), 1.305, .2, [RED, '#2d8a4b', RED], .17, .026)
        tile(-.47, .47, 1.215, 1.30, INK, .024)
        text(m, 'ASHOKA LEYLINE', .055, on(0, 1.258, .034), FRONT, WHITE, wide=.86)
        text(m, 'BS  LYNK  VI', .075, on(0, 1.355, .034), FRONT, '#1f7f4a', wide=.8)
        tile(-1.16, 1.16, 1.43, 1.575, TEAL if not blue else '#c4262a', .02)
        leaves(-1.1, 1.1, 1.50, .11, [RED if not blue else GOLD, WHITE, GOLD, '#3a78c0'], .13, .028)
        tile(-1.16, 1.16, 1.58, 1.76, '#8d9492', .016)
        for y in (1.60, 1.67, 1.74): tile(-1.12, 1.12, y - .008, y + .008, skin, .024)
        # Screen in two halves behind a gilded pillar, a green blind, marigolds, wipers.
        tile(-1.0, 1.0, top - .13, top + .04, '#2c7553', .016)
        m.beam(on(0, 1.76, .02), on(0, top + .05, .02), .05, GOLD)
        for y in (1.84, 2.02, 2.2): disc(m, on(0, y, .05), .035, RED, (0, 0, 1), seg=8)
        if not FAR:
            for s in (-1, 1):
                for k in range(3):
                    for i in range(7):
                        t = i / 6
                        disc(m, on(s * (.1 + (k + t) * .28), top - .15 - .09 * sin(pi * t), .022), .017, '#e8801e', (0, 0, 1), seg=6)
        for s in (-1, 1):
            m.beam(on(s * .55, 1.74, .035), on(s * .42, 2.24, .025), .018, BLACK)
            # Posts up the corners in bands of colour.
            for i in range(9 if not FAR else 1):
                h = (top - 1.58) / (9 if not FAR else 1)
                m.box(.055, h, .055, [RED, GOLD, WHITE, TEAL][i % 4], s * 1.1, 1.58 + i * h, bow(1.1) + lean(1.58 + i * h) + .02)
        # Garland of leaves over the screen, destination in a raised crest, scrolls either side.
        tile(-1.12, 1.12, top + .05, top + .19, GOLD, .02)
        leaves(-1.08, 1.08, top + .12, .11, [RED, '#2d6fb5', WHITE, '#2d8a4b'], .14, .028)
        zc = b['z'](high) - .1
        m.box(1.34, .37, .2, dark, 0, high - .27, zc, bevel=.03)
        zf = zc + .1
        face(m, [(-.62, high - .22, zf + .006), (.62, high - .22, zf + .006), (.62, high + .05, zf + .006), (-.62, high + .05, zf + .006)], GOLD, (0, 0, 1), smooth=False)
        face(m, [(-.57, high - .18, zf + .012), (.57, high - .18, zf + .012), (.57, high + .01, zf + .012), (-.57, high + .01, zf + .012)], '#d8d596', (0, 0, 1), smooth=False)
        dest = ('করুণাময়ী', 'KARUNAMOYEE') if blue else ('নলবন', 'NALBAN')
        text(m, dest[0] if BENGALI else dest[1], .13, (0, high - .085, zf + .02), FRONT, '#8c1b1b', wide=1.0, font=BENGALI)
        # Bumper: a painted board with the speed limit, four short guard posts on it.
        m.box(2.36, .33, .1, '#79b6d3', 0, .23, hz + .1, bevel=.02)
        zb = hz + .152
        face(m, [(-1.13, .25, zb), (1.13, .25, zb), (1.13, .34, zb), (-1.13, .34, zb)], GOLD, (0, 0, 1), smooth=False)
        if not FAR:
            for i in range(16): face(m, [(-1.1 + i * .14, .255, zb + .003), (-1.02 + i * .14, .255, zb + .003), (-1.06 + i * .14, .335, zb + .003)], [RED, '#2d8a4b', '#2d6fb5'][i % 3], (0, 0, 1), smooth=False)
        for s, t in ((-1, 'SPEED'), (1, '40 KM')):
            face(m, [(s * .82 - .29, .36, zb), (s * .82 + .29, .36, zb), (s * .82 + .29, .54, zb), (s * .82 - .29, .54, zb)], WHITE, (0, 0, 1), smooth=False)
            text(m, t, .13, (s * .82, .45, zb + .006), FRONT, RED, wide=.5)
            for x, col in ((.53, '#e2722a'), (.98, WHITE)): m.tube([(s * x, .52, hz + .15), (s * x, .92, hz + .15)], .02, col, seg=6, cap=True)
        plate(m, number, (0, .43, zb), FRONT, w=.6, h=.15)
        mirrors(m, b, dark, .3)

        # Flanks: the route in dark letters on the painted board, scrolls along its upper edge.
        front = hz - .35
        for s in (-1, 1):
            r, x = LEFT if s > 0 else RIGHT, s * (X + .004)
            z0, z1 = -hz + .3, (door[0] - .08 if s > 0 else front)
            quad = lambda a, c, y0, y1, col, o=0: face(m, [(x + s * o, y0, a), (x + s * o, y0, c), (x + s * o, y1, c), (x + s * o, y1, a)], col, (s, 0, 0), smooth=False)
            quad(z0, z1, 1.06, 1.42, belt)
            for y in (1.06, 1.42): quad(z0, z1, y - .012, y + .012, RED if blue else INK, .004)
            if not FAR:
                for i in range(int((z1 - z0) / .2)):
                    a = z0 + i * .2
                    face(m, [(x + s * .004, 1.45, a), (x + s * .004, 1.48, a + .1), (x + s * .004, 1.45, a + .2), (x + s * .004, 1.52, a + .1)], [WHITE, GOLD, RED, '#2d8a4b'][i % 4], (s, 0, 0), smooth=False)
            x = s * (X + .012)
            mid, w = (z0 + z1) / 2, (z1 - z0) * .3
            names = ('করুণাময়ী', 'হাওড়া', '215') if blue else ('নলবন', 'হাওড়া', '\u09bfম\u09bfন')  # Blender does not shape Bengali: no conjuncts, and the i-sign typed before its letter
            if not BENGALI: names = ('KARUNAMOYEE', 'HOWRAH', '215') if blue else ('NALBAN', 'HOWRAH', 'MINI')
            ahead = -1 if s > 0 else 1  # which way the lettering runs along z
            text(m, names[0], .23, (x, 1.24, mid - ahead * w), r, INK, wide=w * 1.15, font=BENGALI)
            text(m, names[1], .23, (x, 1.24, mid + ahead * w), r, INK, wide=w * 1.0, font=BENGALI)
            quad(mid - .3, mid + .3, 1.10, 1.38, WHITE, .006)
            text(m, names[2], .2, (x + s * .012, 1.24, mid), r, RED, wide=.5, font=BENGALI)
            for z in (mid - w * 1.62, mid + w * 1.62):
                disc(m, (x, 1.24, z), .1, RED, (s, 0, 0), seg=8)
                disc(m, (x + s * .004, 1.24, z), .04, GOLD, (s, 0, 0), seg=8)
            if not blue: m.beam((s * (X + .002), .76, z0), (s * (X + .002), .76, axles[1][0] - .56), .03, GOLD)
            m.box(.3, .36, .02, '#2a2b2d', s * .98, .1, axles[1][0] - .56)  # mud flap

        # Back: barred window with a white diamond, painted board, square lamps.
        k = -hz - .008
        wall = lambda x0, x1, y0, y1, col, o=0: face(m, [(x0, y0, k - o), (x1, y0, k - o), (x1, y1, k - o), (x0, y1, k - o)], col, (0, 0, -1), smooth=False)
        for i in range(9): m.beam((-.8 + i * .2, 1.62, k - .012), (-.8 + i * .2, top, k - .012), .018, '#17181a')
        c = (1.62 + top) / 2
        for w, h in ((.55, .34), (.3, .18)):
            m.tube([(-w, c, k - .03), (0, c + h, k - .03), (w, c, k - .03), (0, c - h, k - .03), (-w, c, k - .03)], .013, '#d9dcda', seg=4)
        wall(-.92, .92, 1.06, 1.42, belt)
        text(m, 'HORN PLEASE', .15, (0, 1.24, k - .008), BACK, RED, wide=1.2)
        for s in (-1, 1):
            leaf = [(s * .72, 1.24), (s * .8, 1.34), (s * .88, 1.24), (s * .8, 1.14)]
            face(m, [(x, y, k - .006) for x, y in leaf], '#2d8a4b', (0, 0, -1), smooth=False)
            wall(*sorted((s * .7, s * .92)), .82, 1.02, '#17181a')
            wall(*sorted((s * .72, s * .80)), .85, .99, TAIL, .006) if FAR else face(m, [(s * .8, .85, k - .006), (s * .72, .85, k - .006), (s * .72, .99, k - .006), (s * .8, .99, k - .006)], TAIL, (0, 0, -1), 'glow', False)
            face(m, [(s * .9, .85, k - .006), (s * .82, .85, k - .006), (s * .82, .99, k - .006), (s * .9, .99, k - .006)], AMBER, (0, 0, -1), 'glow', False)
        plate(m, number, (0, .9, k), BACK, w=.56, h=.14)
        m.box(2.2, .2, .1, dark, 0, .42, -hz - .05, bevel=.03)

    tones = dict(body=skin, low=skin, stripe=skin, roof='#3f93d6' if blue else '#7b2328', rail=dark if blue else '#7b2328', cant=skin, alu='#c8ccca' if blue else '#8d8f8c', bars=(1.78, 1.94), hub='#7d8285' if blue else '#a33a2c', sill=1.6, head=.46)
    if blue:
        door, axles = (3.12, 4.02), [(2.5, .46), (-1.95, .46)]
        coach('private', 4.5, 2.86, tones, axles, [door] + [(2.98 - i * .89 - .77, 2.98 - i * .89) for i in range(8)], [door], dress)
    else:
        door, axles = (2.05, 2.95), [(1.62, .42), (-1.95, .42)]
        coach('minibus', 3.55, 2.86, tones, axles, [door, (1.1, 1.95), (.2, 1.0), (-.7, .1), (-1.6, -.8), (-2.55, -1.7), (-3.15, -2.65)], [door], dress)


# ---------------------------------------------------------------- auto-rickshaw

AUTO_TALL = [(0, 0), (1.0, 1.0), (1.758, 1.70), (2, 1.94)]


def auto():
    """Three-wheeled auto: green tub and nose, black ribbed face, yellow canvas hood on a thin black frame."""
    m = Model('auto')
    green, deep, canvas = '#12803f', '#0c5f2d', '#f2bf17'
    # Nose: narrow at the foot, full width at the dash, with a black ribbed panel down the middle.
    levels = [.30, .38, .52, .68, .84, .96, 1.0]
    wide = curve((.30, .30), (.38, .38), (.52, .475), (.68, .545), (.84, .58), (1.0, .585))
    reach = curve((.30, 1.02), (.38, 1.08), (.52, 1.13), (.68, 1.135), (.84, 1.09), (1.0, 1.0))
    turn = [0, .1, .2, .34, .5, .66, .82, .93, 1]

    def nose(i, j, out=0):
        y, a = levels[j], turn[i] * pi / 2
        return Vector(((wide(y) + out) * sin(a) ** .8, y, .42 + (reach(y) - .42 + out) * cos(a) ** .62 if turn[i] < 1 else .42))
    shell(m, len(turn), len(levels), nose, lambda i, j, s: canvas if j >= 4 else green, lambda p: (0, p.y, .3))
    # Black ribbed tongue down the middle with the badge at its head, number plate on the yellow band, small and square lamps.
    tongue = [(.50, .15), (.60, .125), (.70, .10), (.78, .085), (.835, .08)]
    for (y0, w0), (y1, w1) in zip(tongue, tongue[1:]):
        for a, b in ((-1, 0), (0, 1)): face(m, [(a * w0, y0, reach(y0) + (.03 if a == 0 else .012)), (b * w0, y0, reach(y0) + (.03 if b == 0 else .012)), (b * w1, y1, reach(y1) + (.03 if b == 0 else .012)), (a * w1, y1, reach(y1) + (.03 if a == 0 else .012))], '#17181a', (0, 0, 1))
    for i in range(6):
        y = .53 + i * .035
        m.tube([(-.1, y, reach(y) + .018), (0, y, reach(y) + .036), (.1, y, reach(y) + .018)], .007, '#33373a', seg=4)
    m.box(.085, .06, .012, '#17181a', 0, .775, reach(.8) + .034, bevel=.012)
    text(m, 'RE', .032, (0, .805, reach(.8) + .05), FRONT, '#e4e7e8')
    plate(m, 'WB 05 7341', (0, .925, reach(.9) + .02), FRONT, w=.26, h=.1)
    for s in (-1, 1):
        lamp(m, (s * .17, .81, reach(.81) + .004), .026, (s * .2, 0, 1), deep=.02)
        p = [nose(i, 4, .014) for i in (4, 5)]
        a, b = Vector((p[0].x * s, 0, p[0].z)), Vector((p[1].x * s, 0, p[1].z))
        o = Vector((s * .75, 0, 1))
        face(m, [a + Vector((0, .755, 0)), b + Vector((0, .755, 0)), b + Vector((0, .835, 0)), a + Vector((0, .835, 0))], '#26282a', o, smooth=False)
        k = o.normalized() * .008
        q, w = a.lerp(b, .08), a.lerp(b, .92)
        face(m, [q + k + Vector((0, .765, 0)), w + k + Vector((0, .765, 0)), w + k + Vector((0, .825, 0)), q + k + Vector((0, .825, 0))], AMBER, o, 'glow', False)
    text(m, 'CNG', .1, (.33, .68, reach(.68) - .045), (1, 0, -.38), '#f2f4f0', wide=.2)
    face(m, [(wide(1) * sin(t * pi / 2) ** .8 * s, 1.0, .42 + (reach(1) - .42) * max(0, cos(t * pi / 2)) ** .62) for s, ts in ((1, turn), (-1, turn[-2::-1])) for t in ts], '#1c1d1f', (0, 1, 0), smooth=False)
    # Steering column wheel, mudguard and lamp.
    wheel_z = 1.03
    for s in (-1, 1): m.beam((s * .085, .2, wheel_z), (s * .085, .5, wheel_z - .04), .03, '#6f7579')
    wheel(m, .001, wheel_z, .205, .105, '#9aa0a4', .5, 18)
    wheel(m, -.001, wheel_z, .205, .1, '#9aa0a4', .5, 18)
    guard = [[(x, .205 + (.268 - .03 * (x / .1) ** 2) * sin(a), wheel_z + .268 * cos(a)) for x in (-.1, -.05, 0, .05, .1)] for a in [(-.05 + i / 10 * .95) * pi for i in range(11)]]
    for a, b in zip(guard, guard[1:]):
        for k in range(4):
            q = [a[k], a[k + 1], b[k + 1], b[k]]
            c = sum(map(Vector, q), Vector((0, 0, 0))) / 4
            face(m, q, green, c - Vector((0, .205, wheel_z)))
            face(m, q, BLACK, Vector((0, .205, wheel_z)) - c)
    m.tube([(0, .60, 1.1), (0, .60, 1.235)], [.11, .125], green, seg=16)
    lamp(m, (0, .60, 1.25), .105, (0, -.02, 1), deep=.03)
    m.tube([(-.15, .52, 1.2), (-.125, .7, 1.29), (0, .755, 1.31), (.125, .7, 1.29), (.15, .52, 1.2)], .01, CHROME, seg=5)
    for s in (-1, 1):
        # Two chrome bars wrapped round the mudguard and a hoop over the lamp.
        for y in (.44, .485): m.tube([(0, y, 1.33), (s * .09, y, 1.31), (s * .135, y, 1.22), (s * .13, y, 1.08)], .011, CHROME, seg=5)
    m.box(.2, .3, .012, '#1b1c1e', 0, .12, .79)  # mud flap

    # Windscreen between thin black posts, a yellow border round it, wiper.
    F = lambda x, t, o=0: Vector((x * (1 - .085 * t), 1.0 + .56 * t, .985 - .25 * t + .05 * (1 - (x / .56) ** 2) + o))
    xs = [-.52, -.3, 0, .3, .52]
    for a, b in zip(xs, xs[1:]): face(m, [F(a, .1), F(b, .1), F(b, .92), F(a, .92)], '#26333b', (0, .3, 1))
    for t0, t1 in ((0, .1), (.92, 1.06)):
        for a, b in zip([-.58] + xs[1:-1] + [.58], xs[1:-1] + [.58, .58]):
            if a < b: face(m, [F(a, t0), F(b, t0), F(b, t1), F(a, t1)], canvas, (0, .3, 1))
    for s in (-1, 1):
        face(m, [F(s * .52, .05), F(s * .585, .05), F(s * .585, 1), F(s * .52, 1)], canvas, (0, .3, 1), smooth=False)
        m.tube([F(s * .52, t, .012) for t in (.1, .5, .92)], .013, BLACK, seg=5)
    for t in (.1, .92): m.tube([F(x, t, .012) for x in xs], .013, BLACK, seg=5)
    m.beam(F(.05, .1, .03), F(-.24, .62, .03), .014, BLACK)
    m.tube([F(.27, t, .012) for t in (.1, .5, .92)], .009, BLACK, seg=4)
    m.tube([F(x, 1.03, .035) for x in (-.56, -.3, 0, .3, .56)], .028, canvas, seg=6)  # lip above the screen
    for s in (-1, 1):  # mirrors on short stalks
        m.beam((s * .56, 1.05, .93), (s * .7, 1.14, .96), .012, BLACK)
        m.box(.12, .09, .03, BLACK, s * .74, 1.1, .96, bevel=.01)

    # Canvas hood: arched over the cabin, down the back and round the rear quarters.
    arc = [(-1, -.17), (-1, -.05), (-.95, .02), (-.8, .075), (-.45, .115), (0, .13), (.45, .115), (.8, .075), (.95, .02), (1, -.05), (1, -.17)]
    zs = [.82, .74, .5, .18, -.2, -.6, -.95, -1.14, -1.22, -1.25]
    halfw = curve((-1.25, .585), (-1.1, .625), (-.4, .645), (.4, .635), (.82, .575))
    lift = curve((-1.25, 1.50), (-1.14, 1.565), (-.9, 1.605), (-.2, 1.615), (.5, 1.60), (.82, 1.55))
    sag = lambda i: -.012 if i % 2 else 0
    rows = [[Vector((x * halfw(z), lift(z) + y + (sag(i) if abs(x) < .9 else 0), z)) for x, y in arc] for i, z in enumerate(zs)]
    for a, b in zip(rows, rows[1:]):
        for k in range(len(arc) - 1):
            q = [a[k], a[k + 1], b[k + 1], b[k]]
            c = sum(q, Vector((0, 0, 0))) / 4
            face(m, q, canvas, c - Vector((0, 1.3, c.z)))
            face(m, q, '#3a3320', Vector((0, 1.3, c.z)) - c)
    for z in (.5, -.2, -.95): m.tube([Vector((x * (halfw(z) + .004), lift(z) + y + .004, z)) for x, y in arc], .009, '#c99a10', seg=4)
    face(m, rows[-1], canvas, (0, 0, -1), smooth=False)
    face(m, [(-.575, 1.5, .8)] + [p + Vector((0, 0, .004)) for p in rows[0][1:-1]] + [(.575, 1.5, .8)], canvas, (0, 0, 1), smooth=False)
    # Back: canvas with a small window, green engine lid, lamps, guards.
    B = lambda x, y, o=0: Vector((x, y, -1.25 - .035 * (1.5 - y) / .55 - o))
    for (x0, x1, y0, y1) in ((-.585, -.27, .96, 1.5), (.27, .585, .96, 1.5), (-.27, .27, .96, 1.18), (-.27, .27, 1.4, 1.5)): face(m, [B(x0, y0), B(x1, y0), B(x1, y1), B(x0, y1)], canvas, (0, 0, -1), smooth=False)
    face(m, [B(-.27, 1.18), B(.27, 1.18), B(.27, 1.4), B(-.27, 1.4)], '#2d3a40', (0, 0, -1), smooth=False)
    m.tube([B(-.27, 1.18, .006), B(.27, 1.18, .006), B(.27, 1.4, .006), B(-.27, 1.4, .006), B(-.27, 1.18, .006)], .01, BLACK, seg=4)
    for s in (-1, 1):
        for z0, z1, y0 in ((-1.27, -.95, .96), (-.95, -.66, .96)):
            f = lambda z: s * (halfw(z) + .0)
            face(m, [(f(z0), y0, z0), (f(z1), y0, z1), (f(z1), 1.52 if z1 > -1 else 1.45, z1), (f(z0), 1.45 if z0 < -1 else 1.52, z0)], canvas, (s, 0, 0), smooth=False)
            face(m, [(f(z0) * .985, y0, z0), (f(z1) * .985, y0, z1), (f(z1) * .985, 1.52, z1), (f(z0) * .985, 1.45, z0)], '#3a3320', (-s, 0, 0), smooth=False)

    # Tub: flanks swelling over the back wheels, low sills at the doors.
    Z = sorted({round(-.93 + .27 * cos(i / 8 * pi), 4) for i in range(9)} | {-1.28, -1.24, -.6, -.5, -.42})
    top = curve((-1.28, .97), (-.7, .97), (-.55, .84), (-.42, .52))
    fat = curve((-1.28, .59), (-1.15, .635), (-.8, .65), (-.42, .63))

    def tub(i, j):
        z = Z[i]
        a = .22 + math.sqrt(max(0, .27 ** 2 - (z + .93) ** 2)) if abs(z + .93) < .27 else 0
        y = max(.31 + (top(z) - .31) * j / 5, a)
        return Vector((fat(z) * (1 - .05 * abs(j / 5 - .55)), y, z))
    shell(m, len(Z), 6, tub, lambda i, j, s: green, lambda p: (0, p.y, p.z))
    for s in (-1, 1):
        m.tube([(s * .628, .22 + .27 * sin(q), -.93 + .27 * cos(q)) for q in [.36 + i / 10 * (pi - .72) for i in range(11)]], .014, deep, seg=5)
        m.box(.05, .13, 1.0, green, s * .6, .31, .1, bevel=.015)
        m.box(.012, .035, .98, canvas, s * .628, .37, .1)
        wheel(m, s * .555, -.93, .215, .125, '#9aa0a4', .5, 18)
        # Posts and rails of the open sides.
        m.tube([(s * .6, .42, .18), (s * .61, 1.0, .2), (s * .625, 1.56, .2)], .014, BLACK, seg=5)
        m.tube([(s * .6, .95, .42), (s * .612, .93, .2)], .012, BLACK, seg=5)
        m.tube([(s * .628, 1.0, -.66), (s * .635, 1.5, -.66)], .014, BLACK, seg=5)
    m.tube([(-.61, .72, .2), (-.625, .72, -.45)], .013, SILVER, seg=5)  # the driver's right is closed by a bar
    face(m, [(-.6, .335, -1.2), (.6, .335, -1.2), (.6, .335, .6), (-.6, .335, .6)], '#2a2b2d', (0, 1, 0), smooth=False)
    face(m, [(-.6, .32, -1.2), (.6, .32, -1.2), (.55, .32, .8), (-.55, .32, .8)], BLACK, (0, -1, 0), smooth=False)
    face(m, [(-.58, .31, -1.28), (.58, .31, -1.28), (.58, .97, -1.28), (-.58, .97, -1.28)], green, (0, 0, -1), smooth=False)
    m.box(.62, .3, .02, '#17181a', 0, .56, -1.29)
    for i in range(7): m.box(.58, .014, .03, '#3a3e41', 0, .59 + i * .038, -1.292)
    plate(m, 'WB 05 7341', (0, .47, -1.292), BACK, w=.34, h=.1)
    text(m, 'AUTO', .07, (-.4, .9, -1.29), BACK, '#f6f4ea')
    for s in (-1, 1):
        m.box(.1, .16, .025, '#26282a', s * .47, .6, -1.292, bevel=.01)
        for y, col in ((.615, AMBER), (.685, TAIL)): m.box(.08, .055, .01, col, s * .47, y, -1.308, 'glow')
        for y in (.66, .74, .82): m.tube([(s * (fat(z) + .004), y, z) for z in (-1.24, -1.0, -.75)], .008, deep, seg=4)
        m.tube([(s * .655, .5, -.68), (s * .672, .505, -.93), (s * .66, .5, -1.2), (s * .6, .5, -1.32)], .018, CHROME, seg=6)
        m.tube([(s * .6, .33, -1.12), (s * .6, .36, -1.33), (s * .34, .36, -1.36), (s * .34, .52, -1.34), (s * .57, .52, -1.32)], .017, CHROME, seg=6)
    # Inside: benches of black rexine, bulkhead, handlebar.
    m.box(1.1, .2, .42, '#1b1c1e', 0, .5, -.72, bevel=.05)
    m.box(1.12, .46, .1, '#222326', 0, .66, -.98, bevel=.04)
    m.box(1.1, .17, .3, green, 0, .335, -.74)
    m.box(.56, .12, .32, '#1b1c1e', 0, .58, .12, bevel=.04)
    m.box(.5, .25, .28, deep, 0, .335, .12)
    m.box(1.14, .3, .035, green, 0, .335, -.1)
    m.box(.5, .3, .06, '#222326', 0, .78, -.06, bevel=.02)
    m.tube([(0, .5, .82), (0, 1.0, .66)], .025, '#33363a', seg=6)
    m.tube([(-.3, 1.0, .56), (-.12, 1.03, .66), (.12, 1.03, .66), (.3, 1.0, .56)], .015, '#2b2d30', seg=6)
    # Published: 2.635 long, 1.30 wide, 1.70 high, wheelbase 2.0.
    lo, hi = min(p.z for p in m.v), max(p.z for p in m.v)
    fit(m, [(lo, -1.28), (-1.16, -1.18), (-.7, -.72), (.8, .82), (1.24, 1.26), (hi, 1.355)], AUTO_TALL)
    OUT.append(m.done(.5, .5))

    # The man who drives it, on his own so that a parked auto can stand empty.
    m = Model('auto_driver')
    shirt, skin, trousers = '#a88b57', '#6e4530', '#3a3b40'
    m.tube([(0, .7, .12), (0, .84, .1), (0, 1.02, .1), (0, 1.14, .11), (0, 1.19, .115)], [.15, .165, .185, .15, .06], shirt, seg=12, scale=(1, .66), cap=True)
    m.tube([(0, 1.17, .12), (0, 1.24, .13)], .05, skin, seg=8)
    rows = [[(0 + r * sin(a), 1.33 + y, .14 + r * 1.12 * cos(a)) for a in [i / 12 * math.tau for i in range(12)]] for r, y in ((.03, -.115), (.075, -.08), (.09, -.01), (.088, .04), (.065, .085), (.01, .105))]
    for k, (a, b) in enumerate(zip(rows, rows[1:])):
        for i in range(12):
            q = [a[i], a[(i + 1) % 12], b[(i + 1) % 12], b[i]]
            c = sum(map(Vector, q), Vector((0, 0, 0))) / 4
            face(m, q, '#141210' if k > 2 or (k > 0 and c.z < .15) else skin, c - Vector((0, 1.33, .14)))
    for s in (-1, 1):
        m.tube([(s * .16, 1.1, .12), (s * .27, .95, .24), (s * .29, .99, .42)], [.055, .045, .038], shirt, seg=8)
        m.tube([(s * .29, .99, .42), (s * .29, 1.01, .55)], [.034, .03], skin, seg=8, cap=True)
        m.tube([(s * .08, .74, .14), (s * .13, .74, .46), (s * .13, .4, .5)], [.085, .07, .055], trousers, seg=8)
        m.box(.09, .06, .22, '#4a3423', s * .13, .345, .55, bevel=.02)
    fit(m, [(-1, -1), (1, 1)], AUTO_TALL)  # sits under the same hood
    OUT.append(m.done(.5, .5))


for f in (ambassador, lambda: tallboy(True), lambda: tallboy(False), bigbus, minibus, lambda: minibus(True), auto):
    for FAR in (False, True): f()
FAR = False
bigbus(True)  # the coaches only stand by the park
export(OUT, os.path.join(HERE, '..', '..', 'src', 'vehicle', 'vehicles.data.js'), 'build_vehicles.py')

if 'shots' in sys.argv:
    out = sys.argv[-1]
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'VERTEX'
    sc.display.shading.show_backface_culling = True
    sc.render.resolution_x, sc.render.resolution_y = 760, 520
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    bpy.context.collection.objects.link(cam)
    sc.camera = cam
    for o in OUT:
        for x in OUT: x.hide_render = x is not o
        bb = [Vector(c) for c in o.bound_box]
        lo, hi = (Vector([f(c[i] for c in bb) for i in range(3)]) for f in (min, max))
        c, r = (lo + hi) / 2, (hi - lo).length / 2
        # Blender's -y is the front of the vehicle, +x its left side.
        for tag, d in (('front', (.75, -1, .38)), ('back', (-.75, 1, .38)), ('left', (1, -.04, .06))):
            d = Vector(d).normalized()
            cam.location = c + d * r * 3.0
            cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = os.path.join(out, '%s_%s.png' % (o.name, tag))
            bpy.ops.render.render(write_still=True)
