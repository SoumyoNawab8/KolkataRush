"""Small modelling toolkit used by build_models.py. Coordinates are the game's: metres, x right, y up, z towards the viewer."""
import math, random
import bpy, bmesh
from mathutils import Matrix, Vector


def lin(hexcol):
    v = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v)


V = lambda *a: Vector(a)
MATS = {}


def material(name):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.use_backface_culling = False
        MATS[name] = m
    return MATS[name]


class Model:
    """Collects polygons with a material slot, a colour and optional UVs, then becomes one Blender object."""

    def __init__(self, name):
        self.name, self.v, self.f = name, [], []
        self.m = Matrix.Identity(4)

    def poly(self, pts, col='#ffffff', mat='paint', uv=None, nor=None, smooth=False):
        i = len(self.v)
        self.v += [self.m @ Vector(p) for p in pts]
        self.f.append((list(range(i, i + len(pts))), col, mat, uv, nor, smooth))

    def grid(self, rows, col, mat='paint', closed=False, smooth=True, flip=False):
        """Quads between equal-length rings of points."""
        for a, b in zip(rows, rows[1:]):
            n = len(a)
            for k in range(n if closed else n - 1):
                q = [a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]]
                self.poly(q[::-1] if flip else q, col, mat, smooth=smooth)

    def box(self, w, h, d, col, x=0, y=0, z=0, mat='paint', yaw=0, bevel=0, cut=0):
        """Centred on x/z, standing on y. bevel chamfers the vertical edges and top; cut splits long faces for baked shading."""
        c, s = math.cos(yaw), math.sin(yaw)
        at = lambda p: (x + p[0] * c + p[2] * s, y + p[1], z - p[0] * s + p[2] * c)
        w2, d2, b = w / 2, d / 2, min(bevel, w / 3, d / 3, h / 2)
        if b:
            ring = lambda e, yy: [(w2 - e, yy, d2 - e - b), (w2 - e - b, yy, d2 - e), (-w2 + e + b, yy, d2 - e), (-w2 + e, yy, d2 - e - b), (-w2 + e, yy, -d2 + e + b), (-w2 + e + b, yy, -d2 + e), (w2 - e - b, yy, -d2 + e), (w2 - e, yy, -d2 + e + b)]
        else:
            ring = lambda e, yy: [(w2, yy, d2), (-w2, yy, d2), (-w2, yy, -d2), (w2, yy, -d2)]
        n = max(1, int(h / cut)) if cut else 1
        hs = [h - b if i == n else h * i / n for i in range(n + 1)]
        rows = [[at(p) for p in ring(0, yy)] for yy in hs]
        if b: rows.append([at(p) for p in ring(b, h)])
        self.grid(rows, col, mat, closed=True, smooth=False, flip=True)
        self.poly(rows[-1][::-1], col, mat)
        self.poly(rows[0], col, mat)

    def tube(self, pts, r, col, seg=8, mat='paint', cap=False, scale=None, smooth=True):
        """Round (or flattened) pipe through points; r is a number or one radius per point."""
        P = [Vector(p) for p in pts]
        rs = r if isinstance(r, (list, tuple)) else [r] * len(P)
        rows, side = [], None
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            ref = side if side is not None else (Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((1, 0, 0)))
            n = t.cross(ref).normalized()
            side = n.cross(t).normalized()
            k = scale or (1, 1)
            rows.append([p + (n * math.cos(a) * k[0] + side * math.sin(a) * k[1]) * rs[i] for a in [j / seg * math.tau for j in range(seg)]])
        self.grid(rows, col, mat, closed=True, smooth=smooth, flip=True)
        if cap:
            self.poly(rows[-1][::-1], col, mat)
            self.poly(rows[0], col, mat)

    def cyl(self, r0, r1, h, col, x=0, y=0, z=0, seg=16, mat='paint', cap=True):
        """r0 at the bottom, r1 at the top, standing on y."""
        ring = lambda r, yy: [(x + r * math.sin(a), yy, z + r * math.cos(a)) for a in [j / seg * math.tau for j in range(seg)]]
        self.grid([ring(r0, y), ring(r1, y + h)], col, mat, closed=True, smooth=seg > 8)
        if cap:
            if r1 > .01: self.poly(ring(r1, y + h), col, mat)
            self.poly(ring(r0, y)[::-1], col, mat)

    def lathe(self, prof, col, seg=64, mat='paint', a0=0, a1=math.tau, smooth=True):
        full = abs(a1 - a0 - math.tau) < 1e-6
        n = seg if full else seg + 1
        ring = lambda r, y: [(r * math.sin(a), y, r * math.cos(a)) for a in [a0 + (a1 - a0) * j / seg for j in range(n)]]
        self.grid([ring(*p) for p in prof], col, mat, closed=full, smooth=smooth)

    def beam(self, a, b, w, col, mat='paint', h=None):
        """Square bar between two points."""
        a, b = Vector(a), Vector(b)
        t = (b - a).normalized()
        n = t.cross(Vector((0, 1, 0)) if abs(t.y) < .95 else Vector((1, 0, 0))).normalized()
        u = n.cross(t)
        q = lambda p: [p + n * w / 2 * i + u * (h or w) / 2 * j for i, j in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
        self.grid([q(a), q(b)], col, mat, closed=True, smooth=False, flip=True)

    def done(self, ao=None, dist=6.0, samples=48):
        """Creates the object and, when ao is set, bakes ambient occlusion into its vertex colours."""
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([(p.x, -p.z, p.y) for p in self.v], [], [f[0] for f in self.f])
        slots = []
        for f in self.f:
            if f[2] not in slots:
                slots.append(f[2])
                me.materials.append(material(f[2]))
        col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        uvl = me.uv_layers.new(name='UVMap')
        normals, custom = [], False
        for p, f in zip(me.polygons, self.f):
            p.material_index = slots.index(f[2])
            p.use_smooth = f[5] or f[4] is not None
            for k, li in enumerate(p.loop_indices):
                c = f[1][k] if isinstance(f[1], list) else f[1]
                col.data[li].color = (*(lin(c) if isinstance(c, str) else c), 1)
                if f[3]: uvl.data[li].uv = f[3][k]
                if f[4]:
                    custom = True
                    n = (self.m.to_3x3() @ Vector(f[4][k])).normalized()
                    normals.append((n.x, -n.z, n.y))
                else: normals.append((0, 0, 0))
        me.validate(clean_customdata=False)
        o = bpy.data.objects.new(self.name, me)
        bpy.context.collection.objects.link(o)
        if custom: me.normals_split_custom_set(normals)
        else:
            bm = bmesh.new()
            bm.from_mesh(me)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
            for e in bm.edges:
                if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(38): e.smooth = False
            bm.to_mesh(me)
            bm.free()
        me.color_attributes.active_color = me.color_attributes['Color']
        if ao: bake_ao(o, ao, dist, samples)
        print('  %-18s %6d faces' % (self.name, len(me.polygons)))
        return o


def bake_ao(o, strength, dist, samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.device = 'CPU'
    if sc.world is None: sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = dist
    me = o.data
    a = me.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = a
    others = [x for x in bpy.context.collection.objects if x is not o]
    for x in others: x.hide_render = True
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    # A ground plane, so the undersides and feet of things darken as they should.
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, -.05))
    ground = bpy.context.active_object
    ground.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    bpy.data.objects.remove(ground, do_unlink=True)
    for x in others: x.hide_render = False
    col, ao = me.color_attributes['Color'], me.color_attributes['AO']
    glow = {i for i, m in enumerate(me.materials) if m.name in ('glow', 'glass') or m.name.startswith(('sig', 'facade'))}
    for p in me.polygons:
        if p.material_index in glow: continue
        for li in p.loop_indices:
            k = 1 - strength * (1 - min(1, ao.data[li].color[0]))
            c = col.data[li].color
            col.data[li].color = (c[0] * k, c[1] * k, c[2] * k, 1)
    me.color_attributes.remove(me.color_attributes['AO'])
    me.color_attributes.active_color = me.color_attributes['Color']


# ---------------------------------------------------------------- vegetation

def limb(m, pts, rs, tone, seg, girth=1.0):
    """A round branch in the 'bark' material. UVs run once or more around it and in metres along it."""
    P = [Vector(p) for p in pts]
    rows, side, run = [], None, 0
    around = max(1, round(rs[0] * math.tau / girth))
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        ref = side if side is not None else (Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((1, 0, 0)))
        n = t.cross(ref).normalized()
        side = n.cross(t).normalized()
        if i: run += (p - P[i - 1]).length
        ring = [(p + (n * math.cos(a) + side * math.sin(a)) * rs[i], n * math.cos(a) + side * math.sin(a)) for a in [j / seg * math.tau for j in range(seg + 1)]]
        rows.append((ring, run, tone(i / (len(P) - 1)) if callable(tone) else tone))
    for (r0, v0, c0), (r1, v1, c1) in zip(rows, rows[1:]):
        for j in range(seg):
            u0, u1 = j / seg * around, (j + 1) / seg * around
            q = [(r0[j], u0, v0, c0), (r1[j], u0, v1, c1), (r1[j + 1], u1, v1, c1), (r0[j + 1], u1, v0, c0)]
            if (q[1][0][0] - q[0][0][0]).cross(q[3][0][0] - q[0][0][0]).dot(q[0][0][1]) < 0: q.reverse()
            m.poly([k[0][0] for k in q], [k[3] for k in q], 'bark', uv=[(k[1], k[2] / 1.6) for k in q], nor=[k[0][1] for k in q])


def skeleton(rnd, p, d, length, r, level, sp, out, tips):
    """A branch and everything that grows from it. out: (points, radii, level); tips: (place, direction) for the leaves."""
    pts, rs = [Vector(p)], [r]
    n = 6 if level == 0 else 5 if level == 1 else 4
    d = Vector(d).normalized()
    wander, lift = sp['wander'][min(level, len(sp['wander']) - 1)], sp['lift'][min(level, len(sp['lift']) - 1)]
    taper = .30 if level == 0 else .72
    for i in range(n):
        d = (d + Vector((rnd.uniform(-1, 1) * wander, lift / n + rnd.uniform(-1, 1) * wander * .4, rnd.uniform(-1, 1) * wander))).normalized()
        pts.append(pts[-1] + d * length / n)
        rs.append(r * (1 - taper * (i + 1) / n))
    if level == 0: rs[0] = r * 1.55; rs[1] = r * 1.08  # roots spread at the foot
    out.append((pts, rs, level))
    last = level >= sp['levels']
    if last or level >= sp['levels'] - 1:
        for i in range(1 if last else 2, n + 1):
            tips.append((pts[i], (pts[i] - pts[i - 1]).normalized()))
    if last: return
    kids = sp['kids'][level]
    a0 = rnd.uniform(0, math.tau)
    start = sp['start'][level]
    for k in range(kids):
        f = start + (1 - start) * (k + .5 * rnd.random()) / max(1, kids - .5)
        x = min(n - .001, f * n)
        i = int(x)
        q = pts[i].lerp(pts[i + 1], x - i)
        ax = (pts[i + 1] - pts[i]).normalized()
        s = Matrix.Rotation(a0 + k * 2.39996 + rnd.uniform(-.35, .35), 3, ax) @ ax.orthogonal().normalized()
        ang = sp['angle'][level] * rnd.uniform(.8, 1.2) * (1.12 - .35 * f)
        nd = ax * math.cos(ang) + s * math.sin(ang)
        skeleton(rnd, q, nd, length * sp['ratio'][level] * rnd.uniform(.8, 1.12) * (1.25 - .5 * f), (rs[i] + (rs[i + 1] - rs[i]) * (x - i)) * sp['thin'][level], level + 1, sp, out, tips)


def twig(m, p, d, size, rnd, core, reach, mat, stretch=1.0, hang=0.0):
    """One picture of a spray, its foot on the branch and lying along it; shaded as part of the whole crown."""
    d = (d + Vector((rnd.gauss(0, .38), rnd.gauss(.05, .3) - hang, rnd.gauss(0, .38)))).normalized()
    side = Matrix.Rotation(rnd.uniform(0, math.pi), 3, d) @ d.orthogonal().normalized()
    a = Vector(p) - d * size * .12
    b = a + d * size * stretch
    pts = [a - side * size / 2, a + side * size / 2, b + side * size / 2, b - side * size / 2]
    face = side.cross(d).normalized()
    nor, tone = [], []
    warm = rnd.uniform(.9, 1.1)
    for q in pts:
        o = q - core
        k = Vector((o.x / reach.x, o.y / reach.y, o.z / reach.z))
        f = face if face.dot(o) > 0 else -face
        nor.append((o.normalized() * .72 + Vector((0, .34, 0)) + f * .30).normalized())
        v = min(1, max(0, k.length)) ** 1.5 * .60 + .40 * min(1, max(0, k.y * .5 + .5))
        v = .30 + .70 * v
        tone.append((v * warm, v, v * (2 - warm) * .97))
    m.poly(pts, tone, mat, uv=[(0, 0), (1, 0), (1, 1), (0, 1)], nor=nor)


def tree(name, seed, sp, foot=None):
    """The full tree, and '<name>.lod' for the middle distance: the same skeleton with fewer, larger sprays."""
    made = []
    for light in (False, True):
        rnd = random.Random(seed)
        m = Model(name + ('.lod' if light else ''))
        out, tips = [], []
        H = sp['height']
        skeleton(rnd, (0, -.12, 0), (rnd.uniform(-.07, .07), 1, rnd.uniform(-.07, .07)), H * sp['trunk'], sp['girth'], 0, sp, out, tips)
        bark = lin(sp.get('bark', '#8a7a68'))
        for pts, rs, level in out:
            if level > (1 if light else 2): continue
            seg = (5, 3, 3)[level] if light else (10, 7, 4)[level]
            if light and level: pts, rs = pts[::2] + ([pts[-1]] if len(pts) % 2 == 0 else []), rs[::2] + ([rs[-1]] if len(rs) % 2 == 0 else [])
            shade = lambda t, level=level: tuple(c * ((.72 + .28 * min(1, t * 3)) if level == 0 else .85 - .15 * t) for c in bark)
            limb(m, pts, rs, shade, seg)
        if foot:  # lime-washed or painted foot, a habit of Kolkata's road departments
            pts, rs = out[0][0], out[0][1]
            top = 1.15
            k = min(1, top / max(.1, (pts[1] - pts[0]).length))
            limb(m, [pts[0], pts[0].lerp(pts[1], k)], [rs[0] * 1.03, (rs[0] + (rs[1] - rs[0]) * k) * 1.03], lin(foot), 5 if light else 10)
        c = sum((t[0] for t in tips), Vector()) / len(tips)
        lo = Vector([min(t[0][i] for t in tips) for i in range(3)])
        hi = Vector([max(t[0][i] for t in tips) for i in range(3)])
        reach = Vector([max(.8, (hi[i] - lo[i]) / 2 + sp['size'] * .5) for i in range(3)])
        core = Vector((c.x, lo.y + (hi.y - lo.y) * .36, c.z))
        count, size = (sp['far'], sp['size'] * 1.72) if light else (sp['cards'], sp['size'])
        rnd = random.Random(seed + 5)
        order = tips[:]
        rnd.shuffle(order)
        for i in range(count):
            p, d = order[i % len(order)]
            out_ = (p - core).normalized()
            q = p + Vector((rnd.gauss(0, 1), rnd.gauss(0, .7), rnd.gauss(0, 1))) * size * .16
            twig(m, q, (d + out_ * .6).normalized(), size * rnd.uniform(.78, 1.2), rnd, core, reach, rnd.choice(sp['leaf']), hang=sp.get('hang', 0))
        made.append(m.done())
    return made


def fronds(m, top, count, length, width, rnd, rise=.5, droop=1.5, segs=7, mat='frondRoyal', twist=.35):
    """Palm leaves: folded strips that arch out from the crown, their two halves hanging from the rib."""
    top = Vector(top)
    for i in range(count):
        a = i * 2.39996 + rnd.uniform(-.2, .2)
        k = i / max(1, count - 1)
        L = length * rnd.uniform(.88, 1.1)
        pitch = 1.4 - k * 1.45 * (1 - rise) - rnd.uniform(0, .25)
        out, side = Vector((math.sin(a), 0, math.cos(a))), Vector((math.cos(a), 0, -math.sin(a)))
        p, line = top.copy(), []
        roll = rnd.uniform(-twist, twist)
        for j in range(segs + 1):
            line.append((p.copy(), pitch, roll * j / segs))
            pitch -= droop / segs * (.5 + 1.0 * j / segs)
            p = p + (out * math.cos(pitch) + Vector((0, math.sin(pitch), 0))) * L / segs
        dead = 1 if k < .82 else rnd.uniform(.72, .95)
        for j in range(segs):
            (p0, e0, r0), (p1, e1, r1) = line[j], line[j + 1]
            for sd in (-1, 1):
                def frame(e, r):
                    up = Vector((0, 1, 0)) * math.cos(e) - out * math.sin(e)
                    return side * math.cos(r) + up * math.sin(r), up * math.cos(r) - side * math.sin(r)
                def edge(q, e, r, v):
                    s, u = frame(e, r)
                    return q + s * sd * width / 2 * .88 - u * width * (.14 + .16 * v)
                def nrm(e, r):
                    s, u = frame(e, r)
                    return (u + s * sd * .45 + Vector((0, .25, 0))).normalized()
                v0, v1 = j / segs, (j + 1) / segs
                tone = lambda v: tuple(x * (.50 + .50 * v) * dead for x in (1.0 if dead == 1 else 1.25, 1, .9 if dead == 1 else .7))
                pts = [p0, edge(p0, e0, r0, v0), edge(p1, e1, r1, v1), p1]
                m.poly(pts, [tone(v0), tone(v0), tone(v1), tone(v1)], mat, uv=[(.5, v0), (.5 + sd * .5, v0), (.5 + sd * .5, v1), (.5, v1)], nor=[nrm(e0, r0), nrm(e0, r0), nrm(e1, r1), nrm(e1, r1)])


def bush(m, count, width, height, size, rnd, mats, up=.7):
    """Sprays rising from one foot."""
    core, reach = Vector((0, height * .25, 0)), Vector((width, height, width))
    for i in range(count):
        a, k = i * 2.39996, ((i + .5) / count) ** .5
        d = Vector((math.sin(a) * k, up + (1 - k) * .8, math.cos(a) * k)).normalized()
        p = Vector((math.sin(a) * k * width * .5, height * .12 + height * .45 * rnd.random() * (1 - k * .5), math.cos(a) * k * width * .5))
        twig(m, p, d, size * rnd.uniform(.8, 1.2), rnd, core, reach, rnd.choice(mats))


def tuft(m, count, spread, w, h, mat, rnd):
    """Upright blades: crossed pictures standing on the ground, lit like the ground they stand on."""
    for i in range(count):
        a, o = i * math.pi / count + rnd.uniform(-.2, .2), Vector((rnd.uniform(-1, 1), 0, rnd.uniform(-1, 1))) * spread
        s, lean = Vector((math.cos(a), 0, math.sin(a))) * w / 2, Vector((rnd.uniform(-.2, .2), 0, rnd.uniform(-.2, .2))) * h
        k = rnd.uniform(.85, 1.1)
        up = Vector((0, h * k, 0)) + lean
        n = Vector((0, 1, 0))
        m.poly([o - s, o + s, o + s + up, o - s + up], [(.45,) * 3, (.45,) * 3, (1, 1, 1), (1, 1, 1)], mat, uv=[(0, 0), (1, 0), (1, 1), (0, 1)], nor=[n] * 4)


# ---------------------------------------------------------------- export

def export(objects, path, by='build_models.py'):
    """Packs the meshes into a compact binary (16-bit positions, 8-bit normals and colours) inside a JS module."""
    import base64, json
    import numpy as np
    head, blob = {}, bytearray()

    def put(a):
        while len(blob) % 4: blob.append(0)
        o = len(blob)
        blob.extend(a.tobytes())
        return o

    for o in objects:
        me = o.data
        me.calc_loop_triangles()
        nl, nt = len(me.loops), len(me.loop_triangles)
        co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        vi = np.empty(nl, 'i4'); me.loops.foreach_get('vertex_index', vi)
        no = np.empty(nl * 3, 'f4'); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)
        uv = np.empty(nl * 2, 'f4'); me.uv_layers[0].uv.foreach_get('vector', uv); uv = uv.reshape(-1, 2)
        cl = np.empty(nl * 4, 'f4'); me.color_attributes['Color'].data.foreach_get('color', cl); cl = cl.reshape(-1, 4)[:, :3]
        tl = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3)
        tm = np.empty(nt, 'i4'); me.loop_triangles.foreach_get('material_index', tm)
        P = np.c_[co[vi, 0], co[vi, 2], -co[vi, 1]]
        N = np.c_[no[:, 0], no[:, 2], -no[:, 1]]
        lo = P.min(0); size = float((P.max(0) - lo).max()) or 1
        q = np.c_[np.rint((P - lo) / size * 65535).astype('i8'), np.rint(np.clip(N, -1, 1) * 127).astype('i8'),
                  np.rint(np.sqrt(np.clip(cl, 0, 1)) * 255).astype('i8'), np.rint(np.clip(uv, -31, 31) * 1024).astype('i8')]
        parts = []
        for k, slot in enumerate(me.materials):
            t = tl[tm == k].ravel()
            if not len(t): continue
            u, inv = np.unique(q[t], axis=0, return_inverse=True)
            inv = inv.ravel()
            idx = inv.astype('u4' if len(u) > 65535 else 'u2')
            parts.append([slot.name, len(u), len(idx), put(u[:, :3].astype('u2')), put(u[:, 3:6].astype('i1')), put(u[:, 6:9].astype('u1')), put(u[:, 9:].astype('i2')), put(idx)])
        head[o.name] = {'lo': [round(float(v), 4) for v in lo], 'size': round(size, 4), 'parts': parts}
    with open(path, 'w', encoding='utf8') as f:
        f.write('// Generated by tools/blender/%s. Do not edit by hand.\n' % by)
        f.write('export const head = ' + json.dumps(head, separators=(',', ':')) + ';\n')
        f.write("export const data = '" + base64.b64encode(bytes(blob)).decode() + "';\n")
    print('%s: %d models, %d KB, %d triangles' % (path, len(head), len(blob) // 1024, sum(p[2] for h in head.values() for p in h['parts']) // 3))
