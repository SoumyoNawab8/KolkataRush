"""Models twigs, fronds and grasses leaf by leaf, renders them and writes src/world/foliage.data.js.

    blender -b -P tools/blender/build_foliage.py

Every tile is a square picture of one spray of a tree that grows along the route, seen flat on. The trees themselves
(build_models.py) are clad in hundreds of these. Colour and cover are stored side by side, so that the colour of the
leaves carries on under their cut edges.
"""
import base64, math, os, random, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from kit import lin

bpy.ops.wm.read_factory_settings(use_empty=True)
sin, cos, pi, tau = math.sin, math.cos, math.pi, math.tau
SIZE = 512
sc = bpy.context.scene


class Spray:
    def __init__(self, seed):
        self.r = random.Random(seed)
        self.v, self.f, self.c = [], [], []

    def tone(self, col, spread=.16):
        r = self.r
        k = 1 + r.uniform(-spread, spread)
        w = r.uniform(-spread, spread) * .5
        c = lin(col)
        return (c[0] * k * (1 + w), c[1] * k, c[2] * k * (1 - w))

    def leaf(self, p, ang, length, width, col, z=None, fold=.25, curl=.3, shape='oval', wave=0, seg=7, rib=1.35, roll=0):
        """A blade from p in direction ang (0 = up the picture), folded along the midrib and curling back at its tip."""
        r = self.r
        z = r.uniform(0, .12) if z is None else z
        c = self.tone(col)
        d, s = Vector((sin(ang), cos(ang), 0)), Vector((cos(ang), -sin(ang), 0))
        o = len(self.v)
        for i in range(seg + 1):
            t = i / seg
            w = {'oval': sin(pi * min(1, t * .98 + .02)) ** .75, 'lance': (sin(pi * t ** .8)) ** .9, 'egg': sin(pi * t ** .72) ** .8, 'round': (1 - (2 * t - 1) ** 2) ** .5, 'blade': (1 - t) ** .7, 'strap': min(1, t * 9) * (1 - t) ** .35}[shape] * width / 2
            off = sin(t * pi * 3.2 + r.random()) * wave * width
            bend = -curl * length * t * t
            mid = Vector(p) + d * length * t * (1 - .12 * curl * t) + s * off
            for e, h in ((-1, fold), (0, 0), (1, fold)):
                q = mid + s * e * w * cos(roll)
                self.v.append((q.x, q.y, z + bend + h * w + e * w * sin(roll)))
                k = (rib if e == 0 else 1) * (.86 + .28 * t)
                self.c.append(tuple(x * k for x in c))
        for i in range(seg):
            for e in (0, 1):
                a = o + i * 3 + e
                self.f.append((a, a + 1, a + 4, a + 3))

    def stem(self, pts, r0, r1, col='#6b5a3c', z=.02):
        c = lin(col)
        o = len(self.v)
        P = [Vector((x, y, 0)) for x, y in pts]
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            n = Vector((t.y, -t.x, 0))
            w = r0 + (r1 - r0) * i / (len(P) - 1)
            for e, h in ((-1, 0), (0, w), (1, 0)):
                q = p + n * w * e
                self.v.append((q.x, q.y, z + h))
                self.c.append(c)
        for i in range(len(P) - 1):
            for e in (0, 1):
                a = o + i * 3 + e
                self.f.append((a, a + 1, a + 4, a + 3))

    def pinnate(self, p, ang, length, pairs, leaflet, col, bend=0, droop=.2, shape='oval', stem='#7d8a45', wave=0, tip=True):
        """A feather of leaflets."""
        pts, a, q = [p], ang, Vector((*p, 0))
        n = pairs + 1
        z = self.r.uniform(0, .1)
        for i in range(n):
            q = q + Vector((sin(a), cos(a), 0)) * length / n
            a += bend / n
            pts.append((q.x, q.y))
            if i < pairs:
                k = sin(pi * (.18 + .7 * i / pairs)) ** .6
                for e in (-1, 1):
                    self.leaf((q.x, q.y, 0), a + e * self.r.uniform(1.05, 1.3), leaflet[0] * k, leaflet[1] * k, col, z=z + .02, fold=.2, curl=droop, shape=shape, seg=4, wave=wave)
        if tip: self.leaf((q.x, q.y, 0), a, leaflet[0], leaflet[1], col, z=z + .02, seg=4)
        self.stem(pts, .004, .002, stem, z=z + .015)

    def flower(self, p, size, col, petals=5, z=.2, eye='#ffd23a', cup=.5):
        for i in range(petals):
            self.leaf((*p, 0), i * tau / petals + self.r.uniform(-.2, .2), size, size * .8, col, z=z, fold=.3, curl=-cup * .4, shape='round', seg=4, rib=.8)
        self.leaf((p[0], p[1] - size * .12, 0), 0, size * .3, size * .22, eye, z=z + .05, shape='round', seg=3, rib=1)

    def build(self):
        me = bpy.data.meshes.new('spray')
        me.from_pydata(self.v, [], self.f)
        a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.c_[np.array(self.c, 'f4'), np.ones(len(self.c), 'f4')].ravel())
        for p in me.polygons: p.use_smooth = True
        me.materials.append(MAT)
        o = bpy.data.objects.new('spray', me)
        sc.collection.objects.link(o)
        return o


def material():
    m = bpy.data.materials.new('leaf')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, add = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeMixShader')
    dif, tra, att = n.new('ShaderNodeBsdfPrincipled'), n.new('ShaderNodeBsdfTranslucent'), n.new('ShaderNodeVertexColor')
    att.layer_name = 'Color'
    dif.inputs['Roughness'].default_value = .55
    dif.inputs['Specular IOR Level'].default_value = .25
    add.inputs[0].default_value = .25
    l.new(att.outputs[0], dif.inputs['Base Color'])
    l.new(att.outputs[0], tra.inputs['Color'])
    l.new(dif.outputs[0], add.inputs[1]); l.new(tra.outputs[0], add.inputs[2]); l.new(add.outputs[0], out.inputs[0])
    return m


MAT = material()
DEEP, MID, FRESH, OLIVE, YOUNG = '#3d6420', '#557d2a', '#7ba23a', '#66752c', '#9db84c'


def rain(s):  # Samanea saman: shade trees of the avenue
    r = s.r
    s.stem([(.0, -.5), (.02, -.25), (-.02, .0), (.03, .25), (.0, .42)], .012, .004)
    for i in range(15):
        t = i / 14
        y = -.42 + .8 * t
        e = -1 if i % 2 else 1
        a = e * r.uniform(.75, 1.45) * (1 - .45 * t)
        for k in range(2): s.pinnate((0, y + r.uniform(-.03, .03)), a + r.uniform(-.35, .35), r.uniform(.3, .44), 7, (.072, .04), r.choice([MID, DEEP, MID, FRESH]), bend=-e * .5, shape='oval')
    s.pinnate((0, .3), .1, .2, 5, (.06, .034), FRESH)


def broad(s):  # Kadam: large glossy leaves
    r = s.r
    s.stem([(0, -.5), (.03, -.2), (0, .1), (.02, .3)], .016, .006)
    for i in range(30):
        t = i / 29
        a = i * 2.4 + r.uniform(-.3, .3)
        y = -.34 + .62 * t
        s.leaf((r.uniform(-.05, .05), y, 0), a, r.uniform(.2, .31), r.uniform(.105, .15), r.choice([DEEP, MID, MID, FRESH, OLIVE]), z=.02 + .12 * t, shape='egg', curl=r.uniform(.2, .6), fold=.35, rib=1.6)
    for a in (-.5, .1, .6): s.leaf((0, .26, 0), a, .18, .08, YOUNG, z=.2, shape='egg')


def krishna(s):  # Delonix regia in bloom
    r = s.r
    s.stem([(0, -.5), (.02, 0), (0, .3)], .012, .005)
    for i in range(16):
        t = i / 15
        e = -1 if i % 2 else 1
        s.pinnate((0, -.42 + .75 * t), e * r.uniform(.6, 1.5) * (1 - .4 * t), r.uniform(.34, .46), 13, (.055, .013), r.choice([MID, FRESH, FRESH]), bend=-e * .5)
    for i in range(34):
        a, d = r.uniform(0, tau), abs(r.gauss(0, .2))
        s.flower((min(.42, max(-.42, sin(a) * d * 1.3)), .1 + cos(a) * d), r.uniform(.045, .066), r.choice(['#d8230f', '#e63a12', '#c21a10', '#f04a18']), z=r.uniform(.14, .26), eye='#f6b12a')


def debdaru(s):  # Polyalthia longifolia: long hanging leaves with waved edges
    r = s.r
    for x in (-.22, 0, .22):
        s.stem([(x, .5), (x + .02, .1), (x * 1.1, -.36)], .007, .003)
        for i in range(17):
            t = i / 16
            e = -1 if i % 2 else 1
            s.leaf((x, .46 - .72 * t, 0), pi - e * r.uniform(.35, .75), r.uniform(.2, .27), .042, r.choice([DEEP, MID, MID, '#6d9a35']), shape='lance', wave=.35, curl=.3, z=r.uniform(0, .14), rib=1.5, seg=9)


def chhatim(s):  # Alstonia: whorls of seven
    r = s.r
    s.stem([(0, -.5), (0, 0), (.04, .3)], .014, .006)
    for x, y, k in ((0, .16, 1), (-.23, -.02, .85), (.24, .0, .85), (-.08, -.24, .8), (.17, -.25, .75), (-.26, .26, .7), (.27, .28, .7)):
        s.stem([(0, y - .2), (x * .6, y - .08), (x, y)], .007, .004)
        n = 7
        for i in range(n * 2):
            s.leaf((x, y, 0), i * tau / n + r.uniform(-.15, .15), .19 * k * (1 if i < n else .7), .058 * k, r.choice([DEEP, MID, MID, FRESH]) if i < n else FRESH, z=.05 + (.06 if i >= n else 0) + r.uniform(0, .04), shape='egg', curl=.5, rib=1.9)


def neem(s):
    r = s.r
    s.stem([(0, -.5), (-.03, -.1), (.02, .3)], .011, .004)
    for i in range(20):
        t = i / 19
        e = -1 if i % 2 else 1
        s.pinnate((0, -.4 + .74 * t), e * r.uniform(.5, 1.6) * (1 - .5 * t), r.uniform(.28, .4), 7, (.1, .025), r.choice([MID, DEEP, FRESH, '#6f8f2d']), bend=e * .7, shape='lance', wave=.12, droop=.5)


def frond(s, pairs, wid, col, stem, lean, ragged):
    """One palm leaf, foot at the bottom. Drawn as wide as the tile; the model stretches it to its true shape."""
    r = s.r
    s.stem([(0, -.5), (0, 0), (0, .49)], .022, .004, stem, z=.05)
    for i in range(pairs):
        t = (i + .5) / pairs
        k = sin(pi * (.13 + .83 * t)) ** .55
        for e in (-1, 1):
            if r.random() < ragged: continue
            s.leaf((0, -.5 + .97 * t, 0), e * (lean - .45 * t + r.uniform(-.09, .09)), .49 * k / max(.55, sin(lean - .45 * t)) * r.uniform(.9, 1), wid, r.choice(col), shape='strap', fold=.4, curl=r.uniform(.05, .35), z=.04 + r.uniform(-.02, .02), seg=6, rib=1.3)


def bougain(s):
    r = s.r
    for i in range(6): s.stem([(0, -.5), (r.uniform(-.2, .2), -.1), (r.uniform(-.4, .4), r.uniform(.1, .42))], .007, .003)
    for i in range(60):
        a, d = r.uniform(0, tau), r.uniform(0, .4)
        s.leaf((sin(a) * d, cos(a) * d - .05, 0), r.uniform(0, tau), .085, .05, r.choice([MID, DEEP, FRESH]), shape='egg', z=r.uniform(0, .08))
    for i in range(95):
        a, d = r.uniform(0, tau), r.uniform(0, 1) ** .6 * .4
        s.flower((sin(a) * d, cos(a) * d), r.uniform(.036, .05), r.choice(['#c81d78', '#d8308c', '#b3146a', '#e255a4']), petals=3, z=r.uniform(.08, .22), eye='#f7efd2')


def grass(s, n, h, cols, plume=False):
    r = s.r
    for i in range(n):
        x = r.gauss(0, .13)
        lean = r.gauss(0, .28) + x * 1.3
        s.leaf((x, -.5, 0), lean, h * r.uniform(.45, 1), .017, r.choice(cols), shape='blade', curl=0, wave=.5, z=r.uniform(0, .2), seg=7, rib=1.15)
    if plume:
        for i in range(11):
            x, a = r.gauss(0, .1), r.gauss(0, .12)
            top = r.uniform(.55, .72)
            s.stem([(x, -.5), (x + sin(a) * top, -.5 + top)], .003, .002, '#b0a468', z=.21)
            for j in range(26):
                t = j / 25
                e = -1 if j % 2 else 1
                s.leaf((x + sin(a) * (top + .24 * t - .02), -.5 + top + .24 * t - .02, 0), a + e * r.uniform(.2, .5), .075 * (1.1 - .6 * t), .012, r.choice(['#efe9dc', '#e3dac6', '#f5f1e8']), z=.22, shape='lance', seg=3)


def banana(s):
    r = s.r
    s.stem([(0, -.5), (0, 0), (0, .49)], .016, .004, '#a9bd62', z=.05)
    for i in range(44):
        t = i / 43
        k = sin(pi * (.06 + .9 * t)) ** .5
        for e in (-1, 1): s.leaf((0, -.4 + .86 * t, 0), e * (1.35 - .35 * t + r.uniform(-.05, .05)), .3 * k, .034 if r.random() < .85 else .02, r.choice(['#6d9a2f', '#7fae38', '#5f8b2a']), shape='strap', fold=.1, curl=.15, z=.04, seg=4, rib=1.1)


def litter(s):  # what a tree drops on the pavement
    r = s.r
    for i in range(120):
        a, d = r.uniform(0, tau), r.random() ** .7 * .46
        s.leaf((sin(a) * d, cos(a) * d, 0), r.uniform(0, tau), r.uniform(.022, .05), r.uniform(.012, .026), r.choice(['#8a6a30', '#6e4d23', '#a88a3a', '#7a7a30', '#5c4320', '#b59a48']), z=r.uniform(0, .02), shape='egg', seg=4, curl=.2)


TILES = [
    ('leafRain', rain), ('leafBroad', broad), ('leafKrishna', krishna), ('leafDebdaru', debdaru),
    ('leafChhatim', chhatim), ('leafNeem', neem),
    ('frondRoyal', lambda s: frond(s, 46, .021, [MID, DEEP, FRESH, '#64902f'], '#9aa857', 1.05, .02)),
    ('frondDate', lambda s: frond(s, 40, .02, ['#6f8a52', '#5e7a48', '#83995c'], '#a39a62', .85, .05)),
    ('bougainvillea', bougain),
    ('blades', lambda s: grass(s, 150, .85, ['#7e8a3c', '#94934a', '#6b8033', '#b0a45e', '#5f7a2c'])),
    ('kash', lambda s: grass(s, 80, .66, ['#8f9450', '#a59f5c', '#7a8740'], True)),
    ('banana', banana), ('litter', litter),
    ('leafShrub', lambda s: [s.leaf((s.r.gauss(0, .16), s.r.gauss(-.02, .16), 0), s.r.uniform(0, tau), s.r.uniform(.09, .14), s.r.uniform(.045, .065), s.r.choice([DEEP, MID, FRESH, MID]), shape='egg', z=s.r.uniform(0, .25), rib=1.5) for _ in range(150)]),
]


def setup():
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 48
    sc.cycles.use_denoising = False
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    sc.view_settings.view_transform = 'Raw'
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .85
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 1.1
    sun.angle = .5
    so = bpy.data.objects.new('sun', sun)
    so.rotation_euler = (-.5, .35, 0)
    sc.collection.objects.link(so)
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = 1
    co = bpy.data.objects.new('cam', cam)
    co.location = (0, 0, 3)
    sc.collection.objects.link(co)
    sc.camera = co


def dilate(rgb, a):
    """Spreads the colour of the leaves over the empty pixels around them."""
    c, w = rgb * a[..., None], a.copy()
    out, have = np.where(a[..., None] > .5, rgb, 0), a > .5
    for step in (1, 2, 4, 8, 16, 32, 64):
        cc, ww = np.zeros_like(c), np.zeros_like(w)
        for dx, dy in ((0, 0), (step, 0), (-step, 0), (0, step), (0, -step)):
            cc += np.roll(c, (dy, dx), (0, 1)); ww += np.roll(w, (dy, dx), (0, 1))
        fill = (~have) & (ww > .02)
        out[fill] = cc[fill] / ww[fill][:, None]
        have |= fill
        c, w = cc / 5, ww / 5
    out[~have] = rgb[a > .5].mean(0)
    return out


setup()
cols = 4
rows = math.ceil(len(TILES) / cols)
sheet = np.zeros((rows * SIZE, cols * SIZE * 2, 3), 'f4')
tmp = os.path.join(bpy.app.tempdir, 'tile.exr')
for i, (name, paint) in enumerate(TILES):
    s = Spray(100 + i * 7)
    paint(s)
    o = s.build()
    sc.render.filepath = tmp
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(tmp)
    px = np.array(im.pixels[:], 'f4').reshape(SIZE, SIZE, 4)
    bpy.data.images.remove(im)
    a = px[..., 3]
    rgb = px[..., :3] / np.maximum(a, 1e-3)[..., None]
    edge = np.minimum(np.arange(SIZE), np.arange(SIZE)[::-1])
    a = a * np.clip(np.minimum(edge[None], edge[:, None]) / 3, 0, 1) if not name.startswith(('blades', 'kash', 'frond', 'banana')) else a * np.clip(edge[None] / 3, 0, 1)
    rgb = np.clip(dilate(rgb, a), 0, 1)
    rgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - .055)
    y, x = (rows - 1 - i // cols) * SIZE, (i % cols) * SIZE
    sheet[y:y + SIZE, x:x + SIZE] = rgb
    sheet[y:y + SIZE, cols * SIZE + x:cols * SIZE + x + SIZE] = a[..., None]
    print('  %-14s cover %.2f  mean %s' % (name, a.mean(), np.round(rgb[a > .5].mean(0), 2)))
    bpy.data.objects.remove(o, do_unlink=True)

img = bpy.data.images.new('sheet', sheet.shape[1], sheet.shape[0])
img.colorspace_settings.name = 'Non-Color'
img.pixels.foreach_set(np.concatenate([sheet, np.ones((*sheet.shape[:2], 1), 'f4')], 2).ravel())
sc.render.image_settings.file_format = 'WEBP'
sc.render.image_settings.color_mode = 'RGB'
sc.render.image_settings.quality = 82
path = os.path.join(bpy.app.tempdir, 'sheet.webp')
img.save_render(path, scene=sc)
raw = open(path, 'rb').read()
if '--' in sys.argv: open(sys.argv[sys.argv.index('--') + 1], 'wb').write(raw)
with open(os.path.join(ROOT, 'src/world/foliage.data.js'), 'w', encoding='utf8') as f:
    f.write('// Generated by tools/blender/build_foliage.py. Left half: colour. Right half: cover. Do not edit by hand.\n')
    f.write('export const size = %d, cols = %d;\n' % (SIZE, cols))
    f.write('export const names = %s;\n' % [n for n, _ in TILES])
    f.write("export const data = 'data:image/webp;base64,%s';\n" % base64.b64encode(raw).decode())
print('foliage.data.js: %d tiles, %d KB' % (len(TILES), len(raw) // 1024))
