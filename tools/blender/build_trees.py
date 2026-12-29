"""Grows the trees, palms, shrubs and grasses of New Town and writes src/world/trees.data.js.

    blender -b -P tools/blender/build_trees.py

Species are the ones the avenue is planted with. Leaves are the pictures made by build_foliage.py.
"""
import math, os, random, sys
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import *

bpy.ops.wm.read_factory_settings(use_empty=True)
OUT = []
sin, cos = math.sin, math.cos
LIME, BRICK = '#e9e5da', '#b4513b'

# height m, trunk: share of the height before the crown, girth: radius m. One entry per level of branching in the lists.
RAIN = dict(height=12, trunk=.40, girth=.30, levels=3, kids=[6, 5, 3], start=[.58, .28, .35], angle=[1.02, .72, .7], ratio=[1.12, .56, .5], thin=[.62, .6, .55],
            wander=[.05, .13, .16, .18], lift=[.1, .06, .08, .1], size=1.75, cards=560, far=150, leaf=['leafRain'], bark='#8b8071')
NEEM = dict(height=10, trunk=.42, girth=.25, levels=3, kids=[7, 5, 3], start=[.5, .25, .35], angle=[.86, .75, .7], ratio=[.88, .55, .5], thin=[.6, .6, .55],
            wander=[.07, .15, .17, .2], lift=[.1, .2, .1, .0], size=1.55, cards=520, far=140, leaf=['leafNeem'], bark='#7d6f60', hang=.15)
KADAM = dict(height=11.5, trunk=.80, girth=.24, levels=2, kids=[15, 5], start=[.30, .3], angle=[1.28, .7], ratio=[.40, .5], thin=[.38, .6],
             wander=[.02, .09, .14], lift=[.05, .10, .1], size=1.45, cards=430, far=120, leaf=['leafBroad'], bark='#86796a')
GULMOHAR = dict(height=8.6, trunk=.42, girth=.26, levels=3, kids=[6, 5, 3], start=[.55, .3, .35], angle=[1.12, .68, .7], ratio=[1.2, .54, .5], thin=[.62, .6, .55],
                wander=[.08, .14, .16, .16], lift=[.1, -.02, .06, .1], size=1.6, cards=470, far=130, leaf=['leafKrishna', 'leafKrishna', 'leafRain'], bark='#988c7d')
CHHATIM = dict(height=10.5, trunk=.80, girth=.22, levels=2, kids=[17, 4], start=[.28, .35], angle=[1.12, .7], ratio=[.34, .55], thin=[.4, .6],
               wander=[.02, .08, .14], lift=[.05, .18, .15], size=1.35, cards=420, far=110, leaf=['leafChhatim'], bark='#a09887')
SMALL = dict(height=5.4, trunk=.40, girth=.12, levels=2, kids=[7, 4], start=[.5, .3], angle=[.9, .75], ratio=[.85, .55], thin=[.6, .6],
             wander=[.09, .16, .18], lift=[.1, .2, .1], size=1.15, cards=260, far=80, leaf=['leafNeem', 'leafRain'], bark='#7a6a59')

OUT += tree('rain_tree', 3, RAIN, LIME)
OUT += tree('rain_tree2', 12, {**RAIN, 'height': 10, 'kids': [5, 5, 3], 'angle': [.9, .75, .7], 'cards': 500}, LIME)
OUT += tree('neem', 8, NEEM, LIME)
OUT += tree('kadam', 19, KADAM, LIME)
OUT += tree('gulmohar', 7, GULMOHAR, LIME)
OUT += tree('chhatim', 31, CHHATIM, BRICK)
OUT += tree('small_tree', 23, SMALL)

for light in (False, True):
    rnd = random.Random(5)
    tag = '.lod' if light else ''
    m = Model('debdaru' + tag)  # mast tree: a narrow spire of hanging leaves
    limb(m, [(0, -.1, 0), (.03, 3, 0), (0, 6.5, .03), (0, 10.4, 0)], [.17, .12, .07, .02], lin('#7d7061'), 5 if light else 8)
    n, big = (60, 1.7) if light else (210, 1)
    for i in range(n):
        k = i / n
        y, r = 1.5 + 8.9 * k, (1.15 * (1 - k) ** .75 + .12) * min(1, .45 + k * 5)
        a = i * 2.39996
        d = Vector((sin(a), -1.5, cos(a))).normalized()
        q = Vector((r * .35 * sin(a), y + .35, r * .35 * cos(a)))
        s = 1.25 * (1 - .45 * k) * big
        side = Vector((cos(a), 0, -sin(a)))
        b = q + d * s
        o = Vector((sin(a), .25, cos(a))).normalized()
        t0, t1 = .42 + .2 * k, .82 + .18 * k
        m.poly([b - side * s / 2, b + side * s / 2, q + side * s / 2, q - side * s / 2], [(t1,) * 3, (t1,) * 3, (t0,) * 3, (t0,) * 3], 'leafDebdaru', uv=[(0, 0), (1, 0), (1, 1), (0, 1)], nor=[(o - side * .5).normalized(), (o + side * .5).normalized()] * 2)
    OUT.append(m.done())

    seg, fseg = (6, 4) if light else (14, 8)
    m = Model('royal_palm' + tag)
    ring = lambda t: tuple(c * (.80 + .20 * (int(t * 40) % 2)) for c in lin('#c3bbad'))
    prof = [(-.1, .34), (.5, .27), (1.6, .25), (3.2, .285), (4.6, .27), (6, .23), (7.4, .165)]
    limb(m, [(0, y, 0) for y, _ in prof], [r for _, r in prof], ring, seg)
    limb(m, [(0, 0, 0), (0, 1.2, 0)], [.35, .275], lin(LIME), seg)
    limb(m, [(0, 7.3, 0), (0, 7.9, 0), (0, 8.6, 0), (0, 9.1, 0)], [.18, .195, .15, .06], lin('#86a552'), seg)
    fronds(m, (0, 8.8, 0), 9 if light else 17, 3.9, 1.7, rnd, rise=.22, droop=1.75, segs=fseg)
    OUT.append(m.done())
    m = Model('date_palm' + tag)
    pts = [(.5 * (y / 5.5) ** 2, y, 0) for y in (-.1, 1, 2, 3, 4, 5, 5.6)]
    limb(m, pts, [.27, .24, .26, .24, .26, .25, .30], lin('#86735c'), seg)
    if not light:  # stubs of old leaves
        for i in range(70):
            y = 1.2 + 4.3 * i / 70
            a = i * 2.39996
            c = Vector((.5 * (y / 5.5) ** 2, y, 0))
            o = Vector((sin(a), .9, cos(a))).normalized()
            limb(m, [c + o * .18, c + o * .42], [.055, .02], lin('#6d5a44'), 3)
    fronds(m, pts[-1], 14 if light else 34, 3.0, 1.0, rnd, rise=-.18, droop=1.25, segs=fseg - 2, mat='frondDate')
    OUT.append(m.done())
    m = Model('coconut' + tag)
    pts = [(1.5 * (y / 11) ** 2, y, .2 * sin(y * .4)) for y in (-.1, 1, 3, 5, 7, 9, 11)]
    limb(m, pts, [.27, .20, .17, .155, .15, .14, .13], lambda t: tuple(c * (.8 + .2 * (int(t * 50) % 2)) for c in lin('#a0937f')), seg)
    fronds(m, pts[-1], 11 if light else 21, 4.4, 1.75, rnd, rise=0, droop=2.0, segs=fseg, twist=.8)
    if not light:
        for i in range(9):
            a = i * 2.2
            c = Vector((pts[-1][0] + .27 * sin(a), 10.62 - .16 * (i % 3), pts[-1][2] + .27 * cos(a)))
            limb(m, [c - Vector((0, .15, 0)), c - Vector((0, .07, 0)), c + Vector((0, .07, 0)), c + Vector((0, .16, 0))], [.03, .12, .115, .02], lin('#8d9a3c'), 6)
    OUT.append(m.done())

rnd = random.Random(9)
m = Model('banana')
for x, z, h in ((0, 0, 2.3), (.55, .25, 1.7), (-.4, .4, 1.3)):
    limb(m, [(x, -.05, z), (x, h * .6, z), (x, h, z)], [.12, .09, .05], lin('#a3a866'), 6)
    fronds(m, (x, h * .96, z), 7, 2.1 * h / 2.3 + .3, .95, rnd, rise=.45, droop=1.5, segs=5, mat='banana')
OUT.append(m.done())
m = Model('shrub')
bush(m, 30, 1.5, 1.05, .85, rnd, ['leafShrub'])
OUT.append(m.done())
m = Model('flower_shrub')
bush(m, 30, 1.5, 1.1, .9, rnd, ['bougainvillea'])
OUT.append(m.done())
m = Model('grass')
tuft(m, 4, .22, .95, .42, 'blades', rnd)
OUT.append(m.done())
m = Model('kash')
tuft(m, 5, .35, 1.5, 1.75, 'kash', rnd)
OUT.append(m.done())
export(OUT, os.path.join(HERE, '..', '..', 'src', 'world', 'trees.data.js'), 'build_trees.py')
