"""Models the landmarks and street furniture of the New Town corridor and writes src/world/models.data.js.

    blender -b -P tools/blender/build_models.py            build and export everything
    blender -b -P tools/blender/build_models.py -- shots   also render a preview of each model

Proportions and colours follow what is standing there; everything is modelled from scratch.
"""
import math, os, random, sys
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import *

bpy.ops.wm.read_factory_settings(use_empty=True)
BLUE, WHITE, CREAM, STONE, DARK, STEEL = '#1f62b8', '#eef1f2', '#e6dcc4', '#8d8a86', '#22262b', '#b9c0c6'
PEACH, CONC, GRANITE = '#dba786', '#b4aea2', '#7d6f68'
sin, cos, pi = math.sin, math.cos, math.pi
OUT = []
T = 28.0  # metres covered by one facade texture


def add(m, *a, **k): OUT.append(m.done(*a, **k))


def wall(m, a, b, y0, y1, mat, col='#ffffff', u0=0.0, y0b=None, y1b=None):
    """Curtain wall between two plan points (outside is on the right hand side going from a to b), UVs in facade tiles."""
    L = math.dist(a, b)
    y0b, y1b = y0 if y0b is None else y0b, y1 if y1b is None else y1b
    m.poly([(a[0], y0, a[1]), (b[0], y0b, b[1]), (b[0], y1b, b[1]), (a[0], y1, a[1])], col, mat,
           uv=[(u0, y0 / T), (u0 + L / T, y0b / T), (u0 + L / T, y1b / T), (u0, y1 / T)])


def prism(m, plan, y0, y1, mat, col='#ffffff', roof='#8f8b85'):
    u = 0
    for i, a in enumerate(plan):
        b = plan[(i + 1) % len(plan)]
        wall(m, a, b, y0, y1, mat, col, u)
        u += math.dist(a, b) / T
    m.poly([(x, y1, z) for x, z in plan], roof)


# ---------------------------------------------------------------- Biswa Bangla Gate
def gate():
    m = Model('gate')
    H = 55
    for sg in (1, -1):
        pts, rs = [], []
        for i in range(57):
            t = -1.03 + 2.06 * i / 56
            pts.append((36 * t, H * (1 - t * t), 32 * t * sg))
            rs.append(1.25 + 1.35 * abs(t) ** 1.6)
        m.tube(pts, rs, '#eceae4', seg=16, scale=(1, 1))
        for i in range(2, 56, 3):  # weld seams of the steel tube
            a, b = Vector(pts[i]), Vector(pts[i + 1])
            m.tube([a, a + (b - a).normalized() * .16], rs[i] * 1.018, '#c3c2bd', seg=16)
    for x in (-36, 36):
        for z in (-32, 32):
            m.box(7.4, 1.1, 7.4, '#a49c90', x, -.4, z, yaw=pi / 4, bevel=.25)
            m.box(5.8, 1.5, 5.8, '#c9c2b4', x, .6, z, yaw=pi / 4, bevel=.3)
    # Ring gallery: tubular segmented belly, glass band, white parapet.
    R, r = 30.0, 21.5
    seg = 96
    belly = [(r, 25.2), (r + .3, 24.2), (r + 2.2, 23.3), ((R + r) / 2, 23.0), (R - 2.2, 23.3), (R - .3, 24.2), (R + .1, 25.2)]
    m.lathe(belly, CREAM, seg)
    m.lathe([(R + .1, 25.2), (R + .45, 25.3), (R + .45, 25.9), (R + .15, 26.0)], WHITE, seg)
    m.lathe([(R + .15, 26.0), (R + .4, 28.6)], '#6fb3ad', seg, 'facadeRing')
    m.lathe([(R + .4, 28.6), (R + .9, 28.7), (R + .9, 29.7), (R + .3, 29.9), (R - 3, 30.4), (r + 2, 30.4), (r - .2, 29.9), (r - .6, 29.2), (r - .6, 28.7), (r, 28.6)], WHITE, seg)
    m.lathe([(r, 28.6), (r, 25.2)], '#6fb3ad', seg, 'facadeRing')
    for i in range(seg):
        a = i / seg * math.tau
        s, c = sin(a), cos(a)
        rib = [(q * s, y - .04, q * c) for q, y in belly]
        for p, q in zip(rib, rib[1:]): m.beam(p, q, .16, '#b5aa92', h=.12)
        if i % 2 == 0:
            m.beam(((R + .3) * s, 26, (R + .3) * c), ((R + .55) * s, 28.6, (R + .55) * c), .09, WHITE)
            m.beam(((r - .1) * s, 25.2, (r - .1) * c), ((r - .1) * s, 28.6, (r - .1) * c), .09, WHITE)
    m.lathe([(R + .5, 25.22), (R + .56, 25.3)], '#bfe4ff', seg, 'glow')
    m.lathe([(R + .95, 28.8), (R + .97, 28.95)], '#fff0cf', seg, 'glow')
    # Struts and hangers tie the ring to the legs.
    for sx in (-1, 1):
        for sz in (-1, 1):
            leg = lambda y: (sx * 36 * math.sqrt(1 - y / H), y, sz * 32 * math.sqrt(1 - y / H))
            a = math.atan2(sx * 36, sz * 32)
            for d in (-.2, -.07, .07, .2):
                e = a + d
                m.tube([leg(34 + 14 * abs(d)), ((R - .4) * sin(e), 29.9, (R - .4) * cos(e))], .22, WHITE, seg=8)
                m.tube([leg(17 + 9 * abs(d)), ((R - 1.4) * sin(e * 1), 23.6, (R - 1.4) * cos(e))], .28, WHITE, seg=8)
            for d in (-.34, -.12, .12, .34):
                m.tube([leg(45), ((r + 1) * sin(a + d), 30.3, (r + 1) * cos(a + d))], .07, '#cfd3d6', seg=5)
    # Lift tower and the stair that winds round it.
    X, Z = 20.5, 16.5
    m.box(5.2, 30.6, 5.2, '#a9adb0', X, 0, Z, yaw=.68, cut=5)
    for y in range(2, 30, 3): m.box(5.32, .12, 5.32, '#7d8286', X, y, Z, yaw=.68)
    m.box(2.2, 26, .2, '#6fb3ad', X + 2.65 * sin(.68), 1, Z + 2.65 * cos(.68), 'glass', yaw=.68)
    n = 150
    for i in range(n):
        a, y = i / n * 5 * math.tau, i / n * 24.6
        a1 = a + .19
        p = lambda q, b, h: (X + q * sin(b), h, Z + q * cos(b))
        m.poly([p(3.8, a, y), p(5.9, a, y), p(5.9, a1, y), p(3.8, a1, y)], CREAM)
        m.poly([p(3.8, a1, y - .22), p(5.9, a1, y - .22), p(5.9, a, y - .22), p(3.8, a, y - .22)], '#c7bca4')
        m.poly([p(5.9, a, y - .3), p(5.9, a1, y - .3), p(5.9, a1, y + 1.05), p(5.9, a, y + 1.05)], CREAM)
        if i % 5 == 0: m.beam(p(5.95, a, y - .3), p(6.5, a, y + 1.2), .1, WHITE)
    m.box(15, 3.4, 9, '#d9d2c2', X + 1, 0, Z + 5, yaw=.68, bevel=.15)
    m.box(15.8, .4, 9.8, WHITE, X + 1, 3.4, Z + 5, yaw=.68)
    add(m, ao=.75, dist=9, samples=32)


# ---------------------------------------------------------------- metro
def pier():
    """Origin at the soffit of the viaduct; the shaft runs down through the ground."""
    m = Model('pier')
    m.lathe([(1.02, -16), (1.02, -3.4), (1.1, -2.7), (1.42, -1.7), (1.95, -.9), (2.25, -.55), (2.3, -.3), (2.3, -.2)], CONC, 28)
    m.cyl(2.3, 2.3, .01, CONC, 0, -.2, 0, 28)
    for x in (-1.5, 1.5): m.box(.8, .22, .8, '#55524d', x, -.2, 0)
    m.tube([(1.08, -16, .3), (1.08, -3, .3), (1.6, -1.6, .3), (2.1, -.8, .3)], .09, DARK, seg=6)
    add(m, ao=.6, dist=5)
    m = Model('pier_base')
    m.lathe([(1.45, -.6), (1.45, 1.15), (1.36, 1.25), (1.02, 1.3)], GRANITE, 28)
    m.lathe([(1.47, .32), (1.47, .52)], '#a08f86', 28)
    m.lathe([(1.04, 1.9), (1.05, 1.9), (1.05, 2.7), (1.04, 2.7)], BLUE, 28)
    add(m, ao=.6, dist=3)


def rails(m, L, y):
    for x in (-3.0, -1.55, 1.55, 3.0): m.beam((x, y, -L / 2), (x, y, L / 2), .14, '#6d655e', 'metal')


def station():
    """20 m bay of an elevated station. Origin on the track deck, trains run along z."""
    m = Model('station')
    L = 20
    F, C = -6.6, -.9   # concourse floor and platform-level slab
    m.box(3.1, 1.6, 2.6, CONC, 0, F - 1.6, 0)
    for s in (-1, 1):
        q = [(1.5 * s, F - 1.6), (8.6 * s, F - .75), (8.6 * s, F), (1.5 * s, F)]
        q = q if s > 0 else q[::-1]
        for z, f in ((1.1, 1), (-1.1, -1)):
            p = [(x, y, z) for x, y in q]
            m.poly(p if f > 0 else p[::-1], CONC)
        lo = [(1.5 * s, F - 1.6), (8.6 * s, F - .75)]
        p = [(lo[0][0], lo[0][1], 1.1), (lo[0][0], lo[0][1], -1.1), (lo[1][0], lo[1][1], -1.1), (lo[1][0], lo[1][1], 1.1)]
        m.poly(p if s > 0 else p[::-1], CONC)
    m.box(18.4, .55, L, '#c4bdb0', 0, F, 0)
    for s in (-1, 1):
        X = 9.2 * s
        m.box(.5, .9, L, PEACH, X, F - .1, 0, bevel=.08)
        m.box(.3, 1.0, L, '#cfc8ba', X, F + .8, 0)
        for k in range(5):  # white jali screens between posts
            z = -8 + k * 4
            m.box(.42, 5.1, .5, PEACH, X, F + .6, z - 2 + .25)
            m.box(.06, 2.7, 3.4, '#39424a', X - .16 * s, F + 1.9, z + .1)
            for j in range(9): m.beam((X, F + 1.8, z - 1.6 + j * .42), (X, F + 4.7, z - 1.6 + j * .42), .1, WHITE)
            for j in range(5):
                m.beam((X, F + 1.8 + j * .72, z - 1.6), (X, F + 2.5 + j * .5, z + 1.8), .07, WHITE)
                m.beam((X, F + 2.5 + j * .5, z - 1.6), (X, F + 1.8 + j * .72, z + 1.8), .07, WHITE)
        m.box(.7, 1.15, L, PEACH, X, C - .45, 0, bevel=.1)
        m.box(.72, .16, L, '#b5563f', X, C - .1, 0)
        m.box(4.7, .35, L, '#c9c2b4', 6.6 * s, 1.0, 0)
        m.box(.3, 1.9, L, '#bdb6a9', 4.35 * s, C, 0)
        m.box(.24, 1.25, L, WHITE, 9.0 * s, 1.3, 0)
        m.box(.26, .22, L, BLUE, 9.0 * s, 2.5, 0)
        m.box(.5, .02, L, '#e0b020', 4.7 * s, 1.36, 0)
        for z in (-6.6, 0, 6.6):
            m.tube([(8.7 * s, 1.3, z), (8.7 * s, 5.6, z), (8.2 * s, 6.6, z), (4 * s, 7.8, z), (0, 8.2, z)], .16, WHITE, seg=6)
            m.beam((8.6 * s, 4.4, z), (6 * s, 7.1, z), .13, WHITE)
        m.box(.5, .12, L * .9, '#f7f2df', 6.4 * s, 6.7, 0, 'glow')
    m.box(18.4, .6, L, '#bab3a6', 0, C - .55, 0)
    arc = [(10.4 * sin(a), 8.35 - 10.4 * .24 * (1 - cos(a)) * 2.3) for a in [i / 12 * pi - pi / 2 for i in range(13)]]
    up = [[(x, y, z) for x, y in arc] for z in (-L / 2, L / 2)]
    m.grid(up, '#c7d0d4')
    m.grid([[(x, y - .18, z) for x, y, z in r] for r in up], '#e4e6e3', flip=True)
    for x, y in (arc[0], arc[-1]): m.box(.3, .5, L, BLUE, x, y - .4, 0)
    rails(m, L, .2)
    for z in (-6, 6): m.box(12, .1, .25, '#fff3d6', 0, F - .02, z, 'glow')
    add(m, ao=.8, dist=5)

    m = Model('station_end')  # gable that closes the platform hall and the concourse
    m.box(18.4, 4.9, .3, '#d8cfc0', 0, F + .5, -.15)
    m.box(18.8, 1.1, .5, PEACH, 0, C - .45, -.1)
    for i in range(7): m.box(1.7, 2.4, .1, '#39424a', -7.2 + i * 2.4, F + 1.7, .05)
    for i in range(12):
        x0, x1 = arc[i], arc[i + 1]
        if abs(x0[0] + x1[0]) / 2 > 4.4: m.poly([(x0[0], 5.2, 0), (x1[0], 5.2, 0), (x1[0], x1[1], 0), (x0[0], x0[1], 0)], '#aebfc7')
    add(m, ao=.6, dist=4)

    m = Model('station_entry')  # stair and lift block beside the road; front faces +z
    m.box(7, 6.6, 9, '#d9cfbe', 0, 0, 0, bevel=.15, cut=2)
    m.box(7.3, .7, 9.3, PEACH, 0, 6.3, 0, bevel=.1)
    m.box(4.6, 3.2, .3, DARK, 0, .1, 4.42)
    m.box(5.8, .3, 2.6, BLUE, 0, 3.5, 5.4)
    m.box(5.2, .06, 2, '#fff2d2', 0, 3.44, 5.4, 'glow')
    for x in (-2.7, 2.7): m.cyl(.09, .09, 3.5, WHITE, x, 0, 6.5, 8)
    for i in range(4): m.box(5.4, .15, 1.6 - i * .35, '#a29c92', 0, i * .15, 5.1 - i * .17)
    for s in (-1, 1):
        for z in (-3, 0, 3): m.box(.1, 3, 1.8, '#4a565e', 3.5 * s, 2, z)
    add(m, ao=.7, dist=4)


def deck():
    """16 m of the coffered station deck that Ring Road traffic passes under at Nabadiganta. x is measured from the lane axis."""
    m = Model('deck')
    X0, X1, Y, L = -14, 33, 6.3, 16
    m.box(X1 - X0, .5, L, '#a9a498', (X0 + X1) / 2, Y + 1.3, 0)
    for k in range(4): m.box(X1 - X0, 1.3, .55, CONC, (X0 + X1) / 2, Y, -6 + k * 4)
    n = 12
    for k in range(n): m.box(.5, 1.05, L, '#b0aa9e', X0 + (k + .5) * (X1 - X0) / n, Y + .25, 0)
    for x in (X0, X1): m.box(.6, 2.3, L, PEACH, x, Y - .1, 0, bevel=.1)
    for x in (-11.4, 9.5, 30.4):
        m.box(1.25, Y + .2, 1.25, '#c9c3b7', x, 0, 0, bevel=.1, cut=2)
        for i in range(5): m.box(1.29, .4, 1.29, BLUE if i % 2 else WHITE, x, -.1 + i * .4, 0)
        m.box(2.4, .6, 2.4, CONC, x, Y - .5, 0, bevel=.25)
    for x in (-5.5, 5.5, 13.5, 24.5): m.box(.22, .1, 1.5, '#fff4dc', x, Y - .06, 0, 'glow')
    add(m, ao=.85, dist=5)


# ---------------------------------------------------------------- Eco Park gate 1 and Technopolis
def ecopark():
    """Copper-clad wedge of the ticket hall; +z faces the road."""
    m = Model('ecopark')
    cop, cop2 = '#8a5236', '#6f3f29'
    W, D = 30, 12
    h = lambda x: 4.4 + (x + W / 2) / W * 5.4
    n = 20
    for i in range(n):
        a, b = -W / 2 + i * W / n, -W / 2 + (i + 1) * W / n
        c = cop if i % 2 else cop2
        lo = 3.3 if 3 <= i < 17 else 0
        m.poly([(a, lo, D / 2), (b, lo, D / 2), (b, h(b), D / 2 + .9), (a, h(a), D / 2 + .9)], c, 'metal')
        m.poly([(b, 0, -D / 2), (a, 0, -D / 2), (a, h(a) - .6, -D / 2), (b, h(b) - .6, -D / 2)], c, 'metal')
        m.poly([(a, h(a), D / 2 + .9), (b, h(b), D / 2 + .9), (b, h(b) - .6, -D / 2), (a, h(a) - .6, -D / 2)], '#5d3a2a', 'metal')
        m.beam((a, lo, D / 2 + .03), (a, h(a), D / 2 + .93), .07, '#4b2a1b')
    for x, s in ((-W / 2, -1), (W / 2, 1)):
        p = [(x, 0, D / 2), (x, 0, -D / 2), (x, h(x) - .6, -D / 2), (x, h(x), D / 2 + .9)]
        m.poly(p if s > 0 else p[::-1], cop2, 'metal')
    m.box(21, 3.3, .1, '#20303a', 0, 0, D / 2 - 1.6)
    m.poly([(-10.5, 3.3, D / 2), (10.5, 3.3, D / 2), (10.5, 3.3, D / 2 - 1.6), (-10.5, 3.3, D / 2 - 1.6)][::-1], '#ffe7bd', 'glow')
    for i in range(8):
        m.box(.12, 3.3, .14, '#d9dcdd', -10.5 + i * 3, 0, D / 2 - 1.5)
        if i < 7: m.box(2.6, 1.0, .1, '#ffdf9e', -9 + i * 3, 1.1, D / 2 - 1.54, 'glow')
    m.box(24, .2, 7, '#b9ac97', 0, -.05, D / 2 + 2)
    for i in range(6): m.cyl(.09, .09, 1, STEEL, -10 + i * 4, .1, D / 2 + 4.6, 8, 'metal')
    m.beam((-10, 1, D / 2 + 4.6), (10, 1, D / 2 + 4.6), .07, STEEL, 'metal')
    m.tube([(14 + 1.3 * sin(a) * (1 - .3 * cos(a)), 6.4 + 1.6 * cos(a), D / 2 + 1.05) for a in [i / 14 * math.tau for i in range(15)]], .13, '#7bc043', seg=6)
    add(m, ao=.6, dist=5)


def technopolis():
    """Two blue curtain-wall slabs with a dark split between them; +z faces the road, x runs along it."""
    m = Model('technopolis')
    H1, H2 = 62, 54
    teal, purple = '#c4e0e6', '#b4bce0'
    L = [(-40, 21), (-7, 24), (-4, -22), (-40, -22)]
    # Left slab leans over towards its neighbour along a canted parting edge.
    top = [(-40, 21), (-1.5, 24.6), (-1.5, -22), (-40, -22)]
    lift = lambda p, y: (p[0], y, p[1])
    for i in range(4):
        a, b, c, d = L[i], L[(i + 1) % 4], top[(i + 1) % 4], top[i]
        w = math.dist(a, b) / T
        k = 8
        for j in range(k):
            f, g = j / k, (j + 1) / k
            mix = lambda p, q, e: (p[0] + (q[0] - p[0]) * e, 5.6 + (H1 - 5.6) * e, p[1] + (q[1] - p[1]) * e)
            y0, y1 = 5.6 + (H1 - 5.6) * f, 5.6 + (H1 - 5.6) * g
            m.poly([mix(a, d, f), mix(b, c, f), mix(b, c, g), mix(a, d, g)], teal, 'facade_blueGlass', uv=[(i * .7, y0 / T), (i * .7 + w, y0 / T), (i * .7 + w, y1 / T), (i * .7, y1 / T)])
    m.poly([lift(p, H1) for p in top], '#9b9a97')
    for a, b in zip(top, top[1:] + top[:1]): m.beam(lift(a, H1 + .5), lift(b, H1 + .5), .6, '#d7dcdf', h=1.4)
    R = [(3.5, 19), (40, 15), (40, -20), (3.5, -20)]
    prism(m, R, 14, H2, 'facade_blueGlass', purple)
    prism(m, [(4.5, 17), (39, 13.6), (39, -19), (4.5, -19)], 5.6, 14, 'facade_blueGlass', '#7a8198')
    for a, b in zip(R, R[1:] + R[:1]): m.beam(lift(a, H2 + .4), lift(b, H2 + .4), .5, '#d7dcdf', h=1.2)
    m.box(9, 66, 36, '#14171b', -.2, 0, -3, cut=8)
    m.box(12, 5, 14, '#c9ccce', 0, 64, -8)
    for y in range(8, 64, 4): m.box(6, .25, .3, '#39414a', .4, y, 15.1)
    # Podium, lobby, canopy on V-shaped columns and the projecting steel frame.
    prism(m, [(-41, 25), (41, 20), (41, -23), (-41, -23)], 0, 5.6, 'facade_bronzeGlass', '#a7b4bd', '#aaa59b')
    m.beam((-41, 5.6, 25), (41, 5.6, 20), .8, WHITE, h=1.0)
    m.box(30, .7, 10, WHITE, -2, 6.2, 28, bevel=.12)
    m.box(29, .1, 9, '#ffe9c2', -2, 6.1, 28, 'glow')
    for x in (-14, -5, 4, 11):
        for s in (-1, 1): m.tube([(x, 0, 31), (x + 1.9 * s, 6.2, 31)], .22, WHITE, seg=10)
    for i in range(6): m.box(34 - i * 1.2, .18, 1.1, '#bdb7ab', -2, i * .18 - .2, 34 - i * .8)
    for x in (-40.6, -2.4):
        m.box(.7, 44, .7, '#d3d8db', x, 5.6, 27.4, 'metal')
        for y in (18, 31, 44): m.beam((x, y, 27.4), (x, y, 22), .4, '#d3d8db', 'metal')
    for y in (18, 31, 44, 49.4): m.beam((-40.6, y, 27.4), (-2.4, y, 27.4), .6, '#d3d8db', 'metal')
    m.beam((-7.2, 6, 24.2), (-1.7, H1, 24.9), .18, '#7fd0ff', 'glow')
    m.beam((3.4, 14, 19.2), (3.4, H2, 19.2), .16, '#7fd0ff', 'glow')
    add(m, ao=.6, dist=12, samples=32)


def hotel():
    """Glass tower with coloured fins, one of the landmarks beside the convention centre."""
    m = Model('fin_tower')
    prism(m, [(-17, 11), (17, 11), (17, -11), (-17, -11)], 0, 58, 'facade_tealGlass', '#dfeae8')
    for i in range(18):
        x = -16.5 + i * 33 / 17
        y0 = 8 + (i * 7) % 11
        h = min(18 + 32 * abs(sin(i * 1.9 + .4)), 56 - y0)
        m.box(.25, h, .9, ('#c9d43a', '#4fae58', '#e7e24c', '#2f8f63')[i % 4], x, y0, 11.4)
    m.box(36, 1.1, 24, WHITE, 0, 58, 0)
    m.box(14, 5, 10, '#d3d6d6', -5, 59, 0)
    prism(m, [(-23, 16), (23, 16), (23, -14), (-23, -14)], 0, 7, 'facade_bronzeGlass', '#cfd6d8')
    m.box(47, .8, 31, WHITE, 0, 7, 1)
    add(m, ao=.5, dist=8, samples=24)


# ---------------------------------------------------------------- street furniture. Poles stand at the origin; +z is over the road.
def lamps():
    m = Model('lamp_tri')  # three black bowls on a blue and white pole, the New Town pattern
    m.cyl(.24, .2, .5, '#2a2d31', 0, 0, 0, 12)
    for i in range(6): m.cyl(.105 - i * .006, .1 - i * .006, 1.15, BLUE if i % 2 == 0 else WHITE, 0, .5 + i * 1.15, 0, 10, cap=False)
    for y in (2.75, 5.0, 7.3): m.cyl(.15, .15, .1, STEEL, 0, y, 0, 10, 'metal')
    for a in (0, 2.094, 4.189):
        s, c = sin(a), cos(a)
        m.tube([(0, 6.3, 0), (.42 * s, 6.55, .42 * c), (.85 * s, 7.0, .85 * c), (.92 * s, 7.45, .92 * c)], .045, BLUE, seg=6)
        m.m = Matrix.Translation((.92 * s, 7.42, .92 * c))
        m.lathe([(.05, .0), (.2, .02), (.36, .16), (.43, .36), (.4, .36), (.3, .2)], '#17191c', 14)
        m.lathe([(.38, .33), (.3, .44), (.12, .52), (.01, .54)], '#ffe9c0', 14, 'glow')
        m.m = Matrix.Identity(4)
    m.cyl(.06, .02, .9, WHITE, 0, 7.4, 0, 8)
    add(m, ao=.4, dist=1.5)

    m = Model('lamp_single')  # tapered grey pole with one long curved arm
    m.box(.5, .25, .5, '#9b968c', 0, -.05, 0)
    m.tube([(0, 0, 0), (0, 5, 0), (0, 8.2, .05), (0, 9.4, .5), (0, 9.95, 1.4), (0, 10.15, 2.6)], [.11, .09, .075, .06, .05, .045], '#8f969b', seg=10, mat='metal')
    m.box(.3, .12, .8, '#c9cdd0', 0, 10.08, 2.9, bevel=.03)
    m.box(.22, .03, .6, '#fff0cc', 0, 10.05, 2.92, 'glow')
    add(m, ao=.3, dist=1.5)

    m = Model('lamp_twin')  # LED pair for the median and the flyovers
    m.box(.5, .3, .5, '#9b968c', 0, -.05, 0)
    m.tube([(0, 0, 0), (0, 9.6, 0)], [.12, .07], '#aab0b5', seg=10, mat='metal')
    for s in (-1, 1):
        m.tube([(0, 8.7, 0), (0, 9.7, .8 * s), (0, 10.1, 2.3 * s)], .045, '#aab0b5', seg=6, mat='metal')
        m.box(.3, .1, .75, '#c9cdd0', 0, 10.05, 2.6 * s, bevel=.03)
        m.box(.22, .03, .58, '#fff6e2', 0, 10.02, 2.6 * s, 'glow')
        m.tube([(0, 7.4, 0), (0, 8.2, .35 * s), (0, 9.2, .5 * s)], .03, BLUE, seg=5)
    add(m, ao=.3, dist=1.5)

    m = Model('highmast')
    m.tube([(0, 0, 0), (0, 25, 0)], [.3, .13], '#b6bcc0', seg=12, mat='metal')
    m.lathe([(1.3, 24.6), (1.4, 24.7), (1.3, 24.8), (1.2, 24.7), (1.3, 24.6)], '#9aa1a6', 20, 'metal')
    for i in range(8):
        a = i / 8 * math.tau
        m.beam((0, 24.7, 0), (1.3 * sin(a), 24.7, 1.3 * cos(a)), .07, '#9aa1a6', 'metal')
        m.box(.55, .5, .35, '#555b60', 1.65 * sin(a), 24.35, 1.65 * cos(a), yaw=a)
        m.box(.45, .4, .04, '#fff3d8', 1.85 * sin(a), 24.4, 1.85 * cos(a), 'glow', yaw=a)
    add(m)


def signals():
    def head(m, x, y, z, horizontal=False):
        for i, k in enumerate(('sigR', 'sigA', 'sigG')):
            o = (i - 1) * .36
            X, Y = (x + o, y) if horizontal else (x, y - o)
            m.box(.36, .36, .24, '#101214', X, Y - .18, z)
            ring = [(X + .125 * cos(a), Y + .125 * sin(a), z + .125) for a in [j / 14 * math.tau for j in range(14)]]
            m.poly(ring, '#ffffff', k)
            v = [(X + .16 * cos(a), Y + .16 * sin(a)) for a in [j / 8 * pi for j in range(9)]]
            m.grid([[(p, q, z + .12) for p, q in v], [(p, q, z + .34) for p, q in v]], '#0c0d0e')
        w = (1.24, .5) if horizontal else (.5, 1.24)
        m.box(w[0], w[1], .05, '#15181b', x, y - w[1] / 2, z - .12)

    m = Model('signal_mast')  # pole at the kerb, arm reaching left over the lanes; faces +z
    m.box(.6, .3, .6, '#9b968c', 0, -.05, 0)
    for i in range(5): m.cyl(.13 - i * .004, .126 - i * .004, 1.3, BLUE if i % 2 == 0 else WHITE, 0, .2 + i * 1.3, 0, 12, cap=False)
    m.tube([(0, 6.7, 0), (-.5, 7.0, 0), (-3.5, 7.15, 0), (-7.6, 7.2, 0)], [.11, .1, .08, .06], '#d9dee1', seg=10, cap=True)
    head(m, -6.8, 6.75, .1, True)
    head(m, -3.2, 6.7, .1, True)
    head(m, 0, 3.5, .2)
    m.box(.5, .9, .3, '#8f979c', .35, 1.1, -.05)
    add(m, ao=.4, dist=1.5)

    m = Model('signal_pole')
    m.box(.5, .3, .5, '#9b968c', 0, -.05, 0)
    for i in range(4): m.cyl(.075, .075, 1, BLUE if i % 2 == 0 else WHITE, 0, .2 + i, 0, 10, cap=False)
    head(m, 0, 3.6, .16)
    add(m, ao=.4, dist=1.5)


def booth():
    m = Model('booth')  # New Town Traffic Guard kiosk
    m.box(2.6, .25, 2.6, '#a9a498', 0, -.05, 0)
    m.box(2.2, 1.05, 2.2, BLUE, 0, .2, 0, bevel=.05)
    m.box(2.1, 1.25, 2.1, '#27343d', 0, 1.25, 0)
    for x in (-1.05, 1.05):
        for z in (-1.05, 1.05): m.box(.12, 1.3, .12, WHITE, x, 1.22, z)
    m.box(2.24, .45, 2.24, WHITE, 0, 2.5, 0)
    m.box(2.8, .14, 2.8, BLUE, 0, 2.95, 0, bevel=.04)
    m.box(1.2, .06, 1.2, '#fff3d6', 0, 2.44, 0, 'glow')
    add(m, ao=.6, dist=2)

    m = Model('booth_tall')  # two-storey police post at the gate
    m.box(4, 3, 4, WHITE, 0, 0, 0, cut=1)
    m.box(4.1, .9, 4.1, BLUE, 0, 0, 0)
    m.box(1, 2.1, .1, '#2a3a5c', .8, .1, 2.02)
    m.box(4.8, .2, 4.8, BLUE, 0, 3, 0)
    m.box(3.6, .9, 3.6, WHITE, 0, 3.2, 0)
    m.box(3.5, 1.3, 3.5, '#2b3b45', 0, 4.1, 0)
    for x in (-1.75, 0, 1.75):
        for z in (-1.75, 1.75): m.box(.14, 1.35, .14, WHITE, x, 4.08, z)
    m.box(4.6, .22, 4.6, BLUE, 0, 5.4, 0)
    m.box(2, .06, 2, '#fff3d6', 0, 5.36, 0, 'glow')
    for s in (-1, 1): m.beam((2.35 * s, 3.2, -2.3), (2.35 * s, 3.2, 2.3), .06, WHITE)
    add(m, ao=.6, dist=3)


def barriers():
    m = Model('fence')  # 3 m of white bar railing with blue posts, along x
    steel, post = '#d3d5d2', '#3a78b8'
    for x in (-1.5,): m.box(.16, 1.25, .16, post, x, 0, 0, bevel=.02)
    for y in (.22, 1.02): m.beam((-1.5, y, 0), (1.5, y, 0), .05, steel)
    for i in range(11): m.beam((-1.23 + i * .25, .2, 0), (-1.23 + i * .25, 1.12, 0), .028, steel)
    add(m)
    m = Model('balustrade')  # moulded concrete balustrade, 3 m along x
    m.box(3, .2, .3, '#dedbd3', 0, 0, 0)
    m.box(3, .16, .32, '#e8e5de', 0, .84, 0, bevel=.03)
    m.box(.34, 1.1, .36, '#e8e5de', -1.5, 0, 0, bevel=.04)
    for i in range(7):
        m.m = Matrix.Translation((-1.13 + i * .37, .2, 0))
        m.lathe([(.06, 0), (.1, .16), (.045, .34), (.045, .42), (.07, .64)], '#e3e0d8', 7)
    m.m = Matrix.Identity(4)
    add(m, ao=.5, dist=1)
    m = Model('barricade')
    for x in (-1, 1):
        m.beam((x, 0, -.35), (x, 1.25, 0), .06, WHITE)
        m.beam((x, 0, .35), (x, 1.25, 0), .06, WHITE)
    for i in range(3):
        for k in range(5): m.box(.42, .24, .04, BLUE if (k + i) % 2 else WHITE, -.84 + k * .42, .3 + i * .33, 0)
    for x in (-.7, .7): m.cyl(.06, .06, .05, '#e8a21c', x, 1.24, 0, 8)
    add(m)


def roadside():
    m = Model('billboard')  # 12 x 6 m hoarding on a braced steel frame; panel itself is added in the game
    for x in (-5, -1.7, 1.7, 5):
        m.beam((x, 0, -.35), (x, 13, -.35), .22, '#7c8388', 'metal')
        m.beam((x, 0, -2.6), (x, 11, -.45), .14, '#7c8388', 'metal')
        m.beam((x, 4.5, -.35), (x, 4.5, -1.75), .1, '#7c8388', 'metal')
    for y in (3, 6.4, 9.7, 12.9): m.beam((-6, y, -.3), (6, y, -.3), .16, '#7c8388', 'metal')
    m.box(12.4, .16, 1.1, '#6a7176', 0, 6.1, .3)
    for x in (-4.2, -1.4, 1.4, 4.2):
        m.tube([(x, 6.2, .7), (x, 5.9, 1.6), (x, 6.2, 1.9)], .04, DARK, seg=5)
        m.box(.5, .12, .25, '#fff0cc', x, 6.2, 1.9, 'glow')
    add(m)

    m = Model('sculpture')  # bundle of white rods tipped with dishes on the traffic island
    rnd = random.Random(4)
    m.lathe([(3.4, 0), (3.4, .5), (3.1, .7), (0, .75)], '#d8d4ca', 32)
    for i in range(22):
        a = i * 2.39996
        r0, r1 = .25 + .05 * (i % 5), 1.1 + 2.3 * (i / 22) ** .6
        h = 10.5 - 3.6 * (i / 22) + rnd.uniform(-.5, .5)
        p = [(r * sin(a + k * .5), .6 + h * k, r * cos(a + k * .5)) for k, r in ((0, r0 + .6), (.3, r0 + .15), (.6, r0 + .35 * r1), (1, r1))]
        m.tube(p, [.09, .08, .07, .055], WHITE, seg=6)
        m.m = Matrix.Translation(p[-1])
        m.lathe([(.04, 0), (.3, .1), (.42, .26), (.3, .14), (.01, .08)], '#f4f4ef', 12)
        m.m = Matrix.Identity(4)
    add(m, ao=.5, dist=2)

    m = Model('bus_shelter')  # steel shelter with a wavy blue back panel, open to +z
    for x in (-3.4, 0, 3.4): m.tube([(x, 0, -.8), (x, 2.5, -.8), (x, 2.95, -.3), (x, 3.05, .9)], .07, STEEL, seg=8, mat='metal')
    m.grid([[(x, 2.98 + .16 * sin(z * 2.2 + 1), z) for x in (-4, 4)] for z in [-1.1 + i * .3 for i in range(9)]], '#dfe5e8', 'metal')
    m.grid([[(x, 2.93 + .16 * sin(z * 2.2 + 1), z) for x in (-4, 4)] for z in [-1.1 + i * .3 for i in range(9)]], '#c5ccd0', 'metal', flip=True)
    w = [-3.3 + i * .33 for i in range(21)]
    m.grid([[(x, .5, -.78) for x in w], [(x, 1.5 + .28 * sin(x * 1.6), -.78) for x in w]], BLUE)
    m.grid([[(x, 1.5 + .28 * sin(x * 1.6), -.78) for x in w], [(x, 2.3, -.78) for x in w]], '#cfe3f2')
    m.box(5.8, .08, .45, '#9ca3a8', 0, .5, -.35, 'metal')
    for x in (-2.4, 0, 2.4): m.box(.08, .5, .35, '#6d7479', x, 0, -.35)
    m.box(7, .05, .15, '#fff3dc', 0, 2.8, 0, 'glow')
    m.box(8.4, .14, 2.6, '#aaa498', 0, -.08, 0)
    add(m, ao=.5, dist=2)

    m = Model('subway')  # mouth of the pedestrian underpass: arched translucent roof on steel hoops
    for i in range(8):
        z = -5.5 + i * 1.6
        h = 1 - .035 * i
        m.tube([(2.3 * cos(a), 1.1 + 2.3 * h * sin(a), z) for a in [k / 10 * pi for k in range(11)]], .06, WHITE, seg=6)
    m.grid([[(2.34 * cos(k / 10 * pi), 1.1 + 2.34 * (1 - .035 * i) * sin(k / 10 * pi), -5.5 + i * 1.6) for k in range(11)] for i in range(8)], '#9fd3c6', 'glass')
    for s in (-1, 1): m.box(.3, 1.1, 11.6, '#d2c8b6', 2.3 * s, 0, .1, bevel=.04)
    m.box(4.6, 2.6, .3, '#39424a', 0, 0, -5.6)
    m.box(4.3, .1, 11, '#5b5850', 0, 0, .1)
    m.box(.3, .08, 9, '#fff3d6', 0, 3.1, 0, 'glow')
    add(m, ao=.6, dist=3)

    m = Model('water_tank')
    for a in (0, 1.57, 3.14, 4.71): m.beam((.9 * sin(a), 0, .9 * cos(a)), (.8 * sin(a), 1.6, .8 * cos(a)), .12, '#8c8a85')
    m.cyl(1.05, 1.05, 1.5, '#1d2023', 0, 1.6, 0, 14)
    m.cyl(1.05, .35, .45, '#1d2023', 0, 3.1, 0, 14)
    add(m)


for f in (gate, pier, station, deck, ecopark, technopolis, hotel, lamps, signals, booth, barriers, roadside): f()
export(OUT, os.path.join(HERE, '..', '..', 'src', 'world', 'models.data.js'))

if 'shots' in sys.argv:
    out = sys.argv[-1]
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'VERTEX'
    sc.display.shading.show_backface_culling = True
    sc.render.resolution_x = sc.render.resolution_y = 420
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.clip_end = 2000
    bpy.context.collection.objects.link(cam)
    sc.camera = cam
    for o in OUT:
        for x in OUT: x.hide_render = x is not o
        bb = [Vector(c) for c in o.bound_box]
        lo, hi = Vector([min(c[i] for c in bb) for i in range(3)]), Vector([max(c[i] for c in bb) for i in range(3)])
        c, r = (lo + hi) / 2, (hi - lo).length / 2
        d = Vector((.55, -1, .32)).normalized()
        cam.location = c + d * r * 3.1
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out, o.name + '.png')
        bpy.ops.render.render(write_still=True)
