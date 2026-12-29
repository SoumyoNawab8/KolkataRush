"""Spectators for the roadside: five people in the clothes of a Kolkata street, two levels of detail each.
Run: blender -b -P tools/blender/build_people.py

Built standing with the arms out, facing the game's +z. The game's vertex shader bends them at SHOULDER and ELBOW
(see src/world/crowd.js), so those measures must match. What a polygon is made of is kept in the whole part of its u:
0 skin, 1 first garment, 2 second garment, 3 hair, 4 shoes, 5 trim, 6 face (the whole part of v picks the face)."""
import math, os, random, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import export

SHOULDER, ELBOW = (.185, 1.40), .28  # x and height of the joint, length of the upper arm
ARM = Vector((.94, 0, -.342)).normalized()
SKIN, ONE, TWO, HAIR, SHOE, TRIM, FACE = range(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = bpy.context.scene.collection
sin, cos, pi = math.sin, math.cos, math.pi


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mesh(v, f, name='p'):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in v], [], f)
    me.update()
    o = bpy.data.objects.new(name, me)
    COL.objects.link(o)
    return o


def loft(rings, seg=20):
    """rings: (centre, across, deep) with two radius vectors each; closed at both ends."""
    v, f = [], []
    for c, a, d in rings:
        for k in range(seg):
            t = k / seg * 2 * pi
            v.append(Vector(c) + Vector(a) * cos(t) + Vector(d) * sin(t))
    n = len(rings)
    for i in range(n - 1):
        for k in range(seg):
            q = (k + 1) % seg
            f.append((i * seg + k, i * seg + q, (i + 1) * seg + q, (i + 1) * seg + k))
    f += [tuple(reversed(range(seg))), tuple(range((n - 1) * seg, n * seg))]
    return v, f


def column(rows, seg=28):
    """Upright shape from (z, x, y, half width, half depth) rows."""
    return loft([((x, y, z), (w, 0, 0), (0, d, 0)) for z, x, y, w, d in rows], seg)


def tube(pts, radii, seg=14):
    r = []
    for i, p in enumerate(pts):
        d = (Vector(pts[min(i + 1, len(pts) - 1)]) - Vector(pts[max(0, i - 1)])).normalized()
        a = d.cross(Vector((0, 1, 0)))
        a = a.normalized() if a.length > .1 else Vector((1, 0, 0))
        b = d.cross(a).normalized()
        w, h = radii[i] if isinstance(radii[i], tuple) else (radii[i], radii[i])
        r.append((p, a * w, b * h))
    return loft(r, seg)


def ball(c, r, seg=20, rows=12):
    v, f = [], []
    for i in range(rows + 1):
        t = i / rows * pi
        for k in range(seg):
            a = k / seg * 2 * pi
            v.append((c[0] + r[0] * sin(t) * cos(a), c[1] + r[1] * sin(t) * sin(a), c[2] - r[2] * cos(t)))
    for i in range(rows):
        for k in range(seg):
            q = (k + 1) % seg
            f.append((i * seg + k, i * seg + q, (i + 1) * seg + q, (i + 1) * seg + k))
    return v, f


def fuse(shapes, voxel=.009, passes=6, warp=None):
    """Welds closed shapes into one smooth skin."""
    v, f = [], []
    for sv, sf in shapes:
        o = len(v)
        v += sv
        f += [tuple(i + o for i in q) for q in sf]
    o = mesh(v, f)
    m = o.modifiers.new('r', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', voxel
    if passes:
        m = o.modifiers.new('s', 'SMOOTH')
        m.factor, m.iterations = .5, passes
    bake(o)
    if warp:
        for p in o.data.vertices:
            p.co = Vector(warp(p.co.copy(), p.normal.copy()))
        o.data.update()
    return o


def bake(o):
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    o.data = me


def thin(o, tris):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris:
        m = o.modifiers.new('d', 'DECIMATE')
        m.ratio, m.use_collapse_triangulate = tris / n, True
        bake(o)
    return o


def sheet(rows, thick=.008):
    """A strip of cloth from rows of points, given a little body."""
    n = len(rows[0])
    v = [Vector(p) for r in rows for p in r]
    f = [(i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k) for i in range(len(rows) - 1) for k in range(n - 1)]
    o = mesh(v, f)
    m = o.modifiers.new('t', 'SOLIDIFY')
    m.thickness, m.offset = thick, 0
    bake(o)
    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.to_mesh(o.data)
    b.free()
    return o


def fold(k, amp, top, foot, seed=0, front=0.0):
    """Cloth hanging in folds: nothing at 'top', deep at 'foot'. front: extra pleats down the middle of the front."""
    def f(p, n):
        a = math.atan2(p.x, -p.y)
        h = smooth(top, foot, p.z)
        w = noise.noise(Vector((sin(a) * 2 + seed, cos(a) * 2, p.z * 1.5)))
        d = amp * h * (sin(a * k + w * 4 + seed) + .5 * w)
        d += front * h * math.exp(-(a / .38) ** 2) * (.6 + sin(a * 34))
        side = Vector((p.x, p.y, 0))
        return p + (side.normalized() if side.length > .01 else side) * d
    return f


def wrinkle(amp, size=9.0, seed=0):
    """Creases of a worn shirt: short, slanting, deepest at the waist."""
    def f(p, n):
        q = Vector((p.x * size, p.y * size, p.z * size * 1.9 + abs(p.x) * size * .8 + seed))
        return p + n * amp * (noise.noise(q) + .5 * noise.noise(q * 2.3)) * (.6 + .8 * smooth(.35, 0, abs(p.z - 1.03)))
    return f


def strip(on, xs, zs, thick=.004):
    """A band sewn on the front of a garment."""
    tree = BVHTree.FromPolygons([p.co.copy() for p in on.data.vertices], [tuple(q.vertices) for q in on.data.polygons])
    rows = []
    for z in zs:
        rows.append([Vector((x, tree.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0].y - .003, z)) for x in xs])
    return sheet(rows, thick)


# ------------------------------------------------------------------ the parts of a body

def g2(x, sx, z, sz):
    return math.exp(-(x / sx) ** 2 - (z / sz) ** 2)


def face_shape(p, soft):
    """Turns an egg into a head. soft: 0 a man's features, 1 a woman's."""
    x, y, z = p
    low = max(0, (1.595 - z) / .118)
    if low > .7:  # a chin has some width
        z += .118 * .30 * (low - .7) ** 1.5
    x *= 1 - (.30 + .06 * soft) * low ** 1.6
    if y > 0:
        y *= 1 - .24 * smooth(.2, .9, low)
    else:
        y *= 1 - .07 * smooth(.55, 1, low)
        front = smooth(0, -.05, y)
        n = smooth(1.612, 1.571, z) * smooth(1.558, 1.566, z)
        d = (.030 - .007 * soft) * n * math.exp(-(x / (.0085 + .0055 * n)) ** 2)
        d += .006 * math.exp(-(x / .008) ** 2) * smooth(1.63, 1.61, z) * smooth(1.565, 1.6, z)
        ax = abs(x)
        d -= .013 * g2(ax - .030, .016, z - 1.606, .0115)
        d += .005 * g2(ax - .030, .010, z - 1.605, .0065)
        d += (.0045 - .003 * soft) * g2(ax - .026, .024, z - 1.624, .006)
        d += .005 * g2(ax - .040, .018, z - 1.573, .016)
        d += .0088 * g2(x, .020, z - 1.541, .0042) + .0094 * g2(x, .017, z - 1.5315, .0045)
        d -= .0035 * g2(x, .021, z - 1.5365, .0018) + .003 * g2(x, .02, z - 1.519, .005)
        d += (.012 - .004 * soft) * g2(x, .019, z - 1.503, .012)
        y -= d * front
    return Vector((x, y, z))


def head(soft, tris):
    v, f = ball((0, .006, 1.595), (.0735, .093, .118), 96, 72)
    o = mesh([face_shape(p, soft) for p in v], f)
    parts = [thin(o, int(tris * .72))]
    for s in (-1, 1):
        v, f = ball((s * .0745, .014, 1.588), (.0065, .017, .030), 10, 8)
        parts.append(mesh([(p[0] + s * .006 * smooth(.0, .03, p[1]), p[1], p[2]) for p in v], f))
    parts.append(thin(fuse([column([(1.40, 0, .012, .070, .060), (1.46, 0, .014, .053, .053), (1.52, 0, .016, .050, .052), (1.56, 0, .016, .046, .048)], 18)], .01, 2), int(tris * .12)))
    return parts


def hair(soft, kind, tris):
    """A cap grown out of the head, cut along the hairline."""
    v, f = ball((0, .010, 1.601), (.0825, .1005, .1245), 72, 54)
    out = []
    for p in v:
        q = face_shape(p, soft) if p[1] > -.03 else Vector(p)
        k = noise.noise(Vector((q.x * 60, q.y * 24, q.z * 30))) * .004
        if kind == 'man' and q.y < 0 and q.z > 1.66:
            k += .007  # brushed up in front
        if kind == 'man' and q.z > 1.62:
            # Thick on top, combed over from a parting on one side, in separate locks.
            top = smooth(1.62, 1.69, q.z)
            k += top * (.010 + .007 * sin(q.x * 150 + q.y * 55 + 3 * noise.noise(q * 25)) - .010 * g2(q.x - .035, .006, 0, 1))
        elif kind != 'man' and q.z > 1.62:
            k += .006 - .008 * g2(q.x, .004, 0, 1) + .0025 * sin(q.x * 260)  # a parting in the middle, combed back
        out.append(q * 1 + Vector((q.x, q.y, q.z - 1.6)).normalized() * k)

    def line(x, y):
        front = 1.652 + (.010 if kind != 'man' else 0) - .25 * max(0, abs(x) - .045)
        side = 1.598 if kind == 'man' else 1.60
        back = 1.515
        a = smooth(-.062, -.035, y)
        b = smooth(.02, .06, y)
        return (front * (1 - a) + side * a) * (1 - b) + back * b
    keep = [q for q in f if max(out[i].z - line(out[i].x, out[i].y) for i in q) > 0]
    skull = Vector((0, .006, 1.595))
    for i in {i for q in keep for i in q}:
        p = out[i]
        h = p.z - line(p.x, p.y)
        if h < 0:
            p.z -= h
        # Thin at the edge, so that it grows out of the skin.
        out[i] = skull + (p - skull) * (1 - .085 * smooth(.022, 0, h))
    o = mesh(out, keep)
    parts = [thin(o, int(tris * .7))]
    if kind == 'bun':
        parts.append(thin(fuse([ball((0, .125, 1.575), (.052, .040, .048)), ball((0, .10, 1.58), (.03, .03, .03))], .008, 3), int(tris * .3)))
    if kind == 'braid':
        pts = [(0, .100, 1.56), (.004, .112, 1.48), (.01, .125, 1.38), (.014, .128, 1.26), (.012, .118, 1.14), (.01, .108, 1.04)]
        rs = [.030, .026, .025, .022, .018, .006]
        o = fuse([tube(pts, rs, 12)], .009, 1, lambda p, n: p + n * .005 * sin(p.z * 95 + (3.1 if p.x > 0 else 0)))
        parts.append(thin(o, int(tris * .3)))
    return parts


def arm(s, girth=1.0):
    """Bare arm with a hand: thumb forward, palm down."""
    S = Vector((SHOULDER[0], 0, SHOULDER[1]))
    at = lambda t, y=0, z=0: (lambda p: (p.x * s, p.y + y, p.z + z))(S + ARM * t)
    g = girth
    shapes = [tube([at(-.02), at(.10), at(.20), at(.28), at(.36), at(.46), at(.53)], [(.048 * g, .050 * g), (.047 * g, .046 * g), (.041 * g, .040 * g), (.038 * g, .037 * g), (.039 * g, .036 * g), (.030 * g, .026 * g), (.026 * g, .021 * g)])]
    shapes.append(tube([at(.52), at(.56), at(.60), at(.635)], [(.022, .017), (.034, .015), (.040, .014), (.036, .011)]))
    for k, l in enumerate((.070, .080, .074, .058)):
        y = -.029 + k * .0195
        shapes.append(tube([at(.62, y), at(.65, y * 1.12), at(.63 + l * .6, y * 1.16, -.004), at(.63 + l, y * 1.16, -.012)], [.0098, .0092, .0084, .0064], 8))
    shapes.append(tube([at(.55, -.022), at(.58, -.046, -.004), at(.605, -.060, -.008), at(.63, -.066, -.012)], [.014, .0125, .0105, .0075], 8))
    return fuse(shapes, .0062, 2)


def sleeve(s, length, r0, r1, seed=0):
    S = Vector((SHOULDER[0], 0, SHOULDER[1]))
    n = 10
    pts, rs = [], []
    for i in range(n + 1):
        t = -.11 + (length + .11) * i / n
        p = S + ARM * t
        slump = .030 * smooth(.02, -.10, t)  # the seam sinks into the slope of the shoulder
        pts.append((p.x * s, p.y, p.z - slump - .004))
        r = r0 + (r1 - r0) * max(0, t) / length
        rs.append((r * (.62 + .38 * smooth(-.10, .05, t)), r * (.70 + .30 * smooth(-.10, .05, t))))
    return tube(pts, rs, 18)


def leg(s, hem=.075, bare=False):
    r = [.080, .084, .073, .060, .063, .058, hem]
    return tube([(s * .085, .0, .93), (s * .090, -.002, .80), (s * .093, -.004, .62), (s * .095, -.004, .48), (s * .096, .006, .34), (s * .098, .010, .20), (s * .10, .012, .055)], r, 18)


def shoe(s, sandal=False):
    h = .062 if not sandal else .034
    return fuse([loft([((s * .102, .062, h * .5), (.030, 0, 0), (0, 0, h * .45)), ((s * .102, .03, h * .6), (.036, 0, 0), (0, 0, h * .62)), ((s * .105, -.05, h * .52), (.040, 0, 0), (0, 0, h * .52)),
                       ((s * .108, -.13, h * .42), (.043, 0, 0), (0, 0, h * .42)), ((s * .108, -.19, h * .34), (.030, 0, 0), (0, 0, h * .3))], 14)], .009, 2)


TORSO = [(1.05, 0, .002, .152, .104), (1.16, 0, -.002, .160, .112), (1.27, 0, -.004, .174, .116), (1.35, 0, 0, .184, .104), (1.395, 0, .006, .178, .086), (1.425, 0, .010, .150, .074), (1.450, 0, .013, .100, .066), (1.472, 0, .014, .064, .058)]
SLIM = [(1.05, 0, .002, .126, .092), (1.13, 0, -.002, .132, .094), (1.21, 0, -.010, .146, .112), (1.265, 0, -.016, .150, .122), (1.33, 0, -.004, .152, .100), (1.385, 0, .006, .152, .080), (1.415, 0, .010, .130, .070), (1.442, 0, .013, .086, .062), (1.464, 0, .014, .058, .054)]


def man_shirt():
    body = [(.79, 0, .004, .194, .134), (.92, 0, .002, .186, .130), (1.0, 0, -.006, .168, .122)] + TORSO
    top = fuse([column(body), sleeve(1, .235, .068, .068), sleeve(-1, .235, .068, .068)], .010, 5, wrinkle(.007))
    placket = strip(top, (-.014, 0, .014), [1.44 - .064 * i for i in range(11)])
    collar = [sheet([[(s * .012, -.066, 1.448), (s * .030, -.086, 1.405)], [(s * .042, -.052, 1.468), (s * .060, -.076, 1.428)], [(s * .064, -.006, 1.482), (s * .080, -.010, 1.446)], [(s * .040, .062, 1.488), (s * .048, .078, 1.45)], [(0, .076, 1.49), (0, .092, 1.452)]], .006) for s in (-1, 1)]
    pocket = strip(top, (.055, .085, .118), (1.305, 1.27, 1.235))
    legs = fuse([leg(1), leg(-1), column([(.82, 0, .004, .135, .100), (.95, 0, .004, .140, .100)])], .011, 4, wrinkle(.006, 7, 4))
    return [(ONE, top, 900), (ONE, placket, 40), (ONE, pocket, 12), *[(ONE, c, 40) for c in collar], (TWO, legs, 520)], dict(soft=0, hair='man', face=1)


def man_tee():
    body = [(.85, 0, .004, .188, .130), (.93, 0, .002, .180, .126), (1.0, 0, -.002, .162, .114)] + TORSO
    top = fuse([column(body), sleeve(1, .19, .068, .070), sleeve(-1, .19, .068, .070)], .010, 5, wrinkle(.006, 8, 9))
    legs = fuse([leg(1, .066), leg(-1, .066), column([(.82, 0, .004, .135, .100), (.95, 0, .004, .140, .100)])], .011, 4, wrinkle(.008, 9, 2))
    return [(ONE, top, 900), (TWO, legs, 560)], dict(soft=.25, hair='man', face=0)


def man_kurta():
    body = [(.52, 0, .002, .215, .150), (.70, 0, .002, .202, .142), (.86, 0, .004, .186, .130), (1.0, 0, -.004, .166, .120)] + TORSO
    top = fuse([column(body), sleeve(1, .47, .068, .050), sleeve(-1, .47, .068, .050)], .010, 5, lambda p, n: wrinkle(.006, 8, 1)(fold(9, .011, .98, .52, 2)(p, n), n))
    band = strip(top, (-.020, 0, .020), [1.45 - .042 * i for i in range(9)], .005)
    neck = fuse([column([(1.445, 0, .012, .066, .062), (1.478, 0, .014, .060, .057)], 20)], .007, 1)
    legs = fuse([leg(1, .058), leg(-1, .058)], .011, 4, wrinkle(.010, 10, 6))
    return [(ONE, top, 1250), (TRIM, band, 30), (TRIM, neck, 60), (TWO, legs, 260)], dict(soft=0, hair='man', face=2)


def around(a, z, grow=.012):
    """Point on the outside of a dressed woman's body: a = 0 in front, a quarter turn to her left."""
    rows = [(.05, .21, .19), (.45, .185, .160), (.75, .178, .142), (.90, .172, .130), (1.05, .134, .102), (1.13, .138, .104), (1.21, .152, .122), (1.265, .156, .134), (1.33, .160, .112), (1.40, .150, .092), (1.45, .11, .08), (1.6, .10, .07)]
    for (z0, w0, d0), (z1, w1, d1) in zip(rows, rows[1:]):
        if z <= z1:
            t = max(0, (z - z0) / (z1 - z0))
            w, d = w0 + (w1 - w0) * t, d0 + (d1 - d0) * t
            break
    return Vector((sin(a) * (w + grow), -cos(a) * (d + grow), z))


def woman_sari():
    blouse = fuse([column([(1.0, 0, .002, .124, .092)] + SLIM), sleeve(1, .17, .054, .050), sleeve(-1, .17, .054, .050)], .009, 4, wrinkle(.003))
    skirt = fuse([column([(.03, 0, .0, .205, .185), (.25, 0, .0, .195, .172), (.50, 0, .002, .182, .156), (.75, 0, .004, .176, .140), (.90, 0, .004, .170, .128), (1.02, 0, .002, .140, .106), (1.06, 0, .002, .132, .100)])], .010, 4, fold(11, .010, 1.0, .05, 3, .016))
    hem = fuse([column([(.022, 0, 0, .211, .191), (.085, 0, 0, .209, .188)])], .010, 1, fold(11, .010, 1.0, .05, 3, .016))
    # The free end: from the right hip across the breast, over the left shoulder, and down the back.
    path = [(-1.5, .93, .9), (-1.0, .98, .95), (-.5, 1.06, 1.0), (0, 1.17, 1.0), (.45, 1.28, .95), (.80, 1.385, .7)]
    rows, edge = [], []
    for i, (a, z, w) in enumerate(path):
        half = .155 * w * (1 - .35 * i / len(path))
        r = [around(a + (k / 5 - .5) * -.30, z + (k / 5 - .5) * 2 * half * .92, .014 + .006 * sin(k * 2.4 + i)) for k in range(6)]
        rows.append(r)
    over = [Vector((.150 - .024 * k + .045, .010 + .004 * k, 1.452 + .004 * sin(k * 2.1) - .055 * smooth(.09, .16, .150 - .024 * k + .045))) for k in range(6)]
    rows.append(over)
    for j, z in enumerate((1.36, 1.22, 1.06, .90, .74, .60)):
        rows.append([Vector((.180 - .037 * k + .012, .112 + .030 * smooth(1.3, .9, z) + .010 * sin(k * 2.2 + j * .3) + .012, z)) for k in range(6)])
    pallu = sheet(rows, .007)
    for r in rows:
        edge.append([r[0] + (r[0] - r[1]) * .14, r[0], r[0] + (r[1] - r[0]) * .30])
    edge = [[p + Vector((0, 0, 0)) for p in r] for r in edge]
    for r, q in zip(edge, rows):
        out = Vector((q[0].x, q[0].y, 0)).normalized() * .006
        for i in range(3):
            r[i] = r[i] + out
    border = sheet(edge, .006)
    tail = sheet([[p + Vector((0, .006, 0)) for p in rows[-1]], [p + Vector((0, .008, -.07)) for p in rows[-1]]], .007)
    return [(TWO, blouse, 420), (ONE, skirt, 760), (TRIM, hem, 180), (ONE, pallu, 260), (TRIM, border, 130), (TRIM, tail, 40)], dict(soft=1, hair='bun', face=3, slim=.86)


def woman_kameez():
    body = [(.56, 0, .002, .200, .146), (.72, 0, .002, .186, .136), (.88, 0, .004, .170, .124), (.98, 0, .002, .144, .106)] + SLIM
    top = fuse([column(body), sleeve(1, .30, .055, .047), sleeve(-1, .30, .055, .047)], .009, 5, lambda p, n: wrinkle(.004, 8, 3)(fold(10, .012, 1.0, .56, 5)(p, n), n))
    hem = fuse([column([(.55, 0, .002, .206, .152), (.60, 0, .002, .203, .149)])], .010, 1, fold(10, .012, 1.0, .56, 5))
    legs = fuse([leg(1, .046), leg(-1, .046)], .011, 4, wrinkle(.006, 12, 7))
    # Dupatta: hangs in front over both shoulders, its ends down the back.
    half = []
    for s in (-1, 1):
        rows = []
        for a, z in ((0, 1.24), (.25, 1.285), (.52, 1.345), (.78, 1.40)):
            rows.append([around(s * a, z + (k / 3 - .5) * .10, .016 + .006 * sin(k * 2.4 + a * 5)) for k in range(4)])
        rows.append([Vector((s * (.085 + .022 * k), .012, 1.468 - .010 * k + .004 * sin(k * 2))) for k in (3, 2, 1, 0)])
        for j, z in enumerate((1.36, 1.2, 1.02, .84, .70)):
            rows.append([Vector((s * (.075 + .030 * k), .108 + .022 * smooth(1.3, .9, z) + .009 * sin(k * 2.3 + j * .4), z)) for k in (3, 2, 1, 0)])
        half.append(sheet(rows, .007))
    return [(ONE, top, 1050), (TRIM, hem, 150), (TWO, legs, 260), *[(TWO, h, 130) for h in half]], dict(soft=1, hair='braid', face=4, slim=.88)


# ------------------------------------------------------------------ putting a person together

def finish(name, pieces, seed):
    """Joins the parts, writes what each polygon is made of, and shades the hollows."""
    rnd = random.Random(seed)
    v, f, tag = [], [], []
    for part, o, face in pieces:
        me = o.data
        base = len(v)
        v += [p.co.copy() for p in me.vertices]
        for q in me.polygons:
            f.append(tuple(i + base for i in q.vertices))
            tag.append((part, face, q.normal.copy(), q.center.copy()))
    o = mesh(v, f, name)
    me = o.data
    me.materials.append(bpy.data.materials.get('person') or bpy.data.materials.new('person'))
    for q in me.polygons:
        q.use_smooth = True
    uv = me.uv_layers.new(name='UV').data
    co = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER').data
    tree = BVHTree.FromPolygons(v, f)
    dirs = []
    while len(dirs) < 40:
        d = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
        if .1 < d.length < 1:
            dirs.append(d.normalized())
    me.update()
    shade = []
    for p in me.vertices:
        n = p.normal
        hit = tot = 0
        for d in dirs:
            c = d.dot(n)
            if c < .1:
                continue
            tot += c
            if tree.ray_cast(p.co + n * .004 + d * .002, d, .28)[0] is not None:
                hit += c
        shade.append(1 - .78 * hit / max(tot, 1e-6))
    for q, (part, face, n, c) in zip(me.polygons, tag):
        planar = part == SKIN and face is not None and n.y < -.05 and c.z > 1.477 and c.y < -.012
        for li in q.loop_indices:
            p = me.vertices[me.loops[li].vertex_index].co
            if planar:
                u, w, k = .5 + p.x / .17, (p.z - 1.472) / .232, FACE
                w = min(.985, max(.015, w)) + face
            else:
                a = math.atan2(p.x, -p.y) / (2 * pi) + .5
                u, w, k = a, p.z, part
            uv[li].uv = (k + min(.985, max(.015, u)), w)
            s = shade[me.loops[li].vertex_index]
            co[li].color = (s, s, s, 1)
    return o


OUT = []
KIND = {'man_shirt': man_shirt, 'man_kurta': man_kurta, 'man_tee': man_tee, 'woman_sari': woman_sari, 'woman_kameez': woman_kameez}
for n, (name, make) in enumerate(KIND.items()):
    clothes, look = make()
    slim = look.get('slim', 1)
    full = [(p, thin(o, t), None) for p, o, t in clothes]
    arms = [thin(arm(s, slim), 330) for s in (-1, 1)]
    full += [(SKIN, a, None) for a in arms]
    full += [(SKIN, o, look['face']) for o in head(look['soft'], 1700)]
    full += [(HAIR, o, None) for o in hair(look['soft'], look['hair'], 640)]
    full += [(SHOE, thin(shoe(s, look['soft'] == 1), 70), None) for s in (-1, 1)]
    a = finish(name, full, n)
    OUT.append(a)
    lite = []
    for p, o, face in full:
        c = o.copy()
        c.data = o.data.copy()
        COL.objects.link(c)
        count = sum(len(q.vertices) - 2 for q in c.data.polygons)
        lite.append((p, thin(c, max(8, int(count * (.2 if p != SKIN else .16)))), face))
    OUT.append(finish(name + '.lod', lite, n))
    far = []
    for p, o, face in lite:
        c = o.copy()
        c.data = o.data.copy()
        COL.objects.link(c)
        count = sum(len(q.vertices) - 2 for q in c.data.polygons)
        # Collapsing alone stops at open edges, so close corners are welded together first.
        b = bmesh.new()
        b.from_mesh(c.data)
        bmesh.ops.remove_doubles(b, verts=b.verts, dist=.030 if p not in (SKIN,) else .016)
        b.to_mesh(c.data)
        b.free()
        far.append((p, thin(c, max(6, int(count * .28))), face))
    OUT.append(finish(name + '.far', far, n))
    for _, o, _ in full + lite + far:
        bpy.data.objects.remove(o)
    print(name, [sum(len(q.vertices) - 2 for q in o.data.polygons) for o in OUT[-3:]])

if '--look' in sys.argv:
    for i, o in enumerate(OUT):
        o.location = ((i // 3) * 1.6, 0 if i % 3 == 0 else 60, 0)
    sc = bpy.context.scene
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    COL.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 8.2
    cam.location, cam.rotation_euler = (3.2, -9, .9), (pi / 2, 0, 0)
    sc.camera = cam
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
    sun.data.energy, sun.rotation_euler = 4, (.9, .3, .4)
    COL.objects.link(sun)
    sc.world = bpy.data.worlds.new('w')
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.show_cavity = True
    sc.render.resolution_x, sc.render.resolution_y = 1800, 460
    out = sys.argv[sys.argv.index('--look') + 1]
    sc.render.filepath = os.path.join(out, 'people.png')
    bpy.ops.render.render(write_still=True)
    cam.data.ortho_scale, cam.location = 1.0, (0, -9, 1.55)
    sc.render.resolution_x, sc.render.resolution_y = 1800, 460
    cam.data.ortho_scale = 1.4
    for i, o in enumerate(OUT[::3]):
        o.location = (i * .3 - .6, 0, 0)
        for p in o.data.vertices:
            if abs(p.co.x) > .15: p.co.x = math.copysign(.15, p.co.x)
    for i, o in enumerate(OUT[::3]):
        o.rotation_euler = (0, 0, -.6)
        o.location.x = i * .3 - .6
    sc.display.shading.light = 'STUDIO'
    sc.render.filepath = os.path.join(out, 'faces.png')
    bpy.ops.render.render(write_still=True)
else:
    export(OUT, os.path.join(HERE, '..', '..', 'src', 'world', 'people.data.js'), 'build_people.py')
