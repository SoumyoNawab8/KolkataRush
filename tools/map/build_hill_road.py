"""Turns mapped Hill Cart Road into the race track of map 2 (src/tracks/hillCartRoad.data.js).

  python tools/map/build_hill_road.py overpass.json

overpass.json: an Overpass answer (out geom) with the ways named below. Map data (c) OpenStreetMap contributors, ODbL.

The road is eight metres of hairpins in life and has to be fun at a hundred: so it is drawn to a smaller scale, bends
tighter than a racing car can take are opened out, and at Batasia the road takes the full circle that only the railway
takes there. The stretch below Ghum leaves out some fifteen kilometres between Margaret's Hope and Jorebungalow.
"""
import json, math, sys
import numpy as np

SCALE = 0.70
TIGHTEST = 30.0  # metres, the smallest radius left in the road
STEP = 4.0
LAT, LON = 27.0083, 88.2535  # Ghum station

ways = {e['id']: e['geometry'] for e in json.load(open(sys.argv[1], encoding='utf8'))['elements'] if e['type'] == 'way'}

def way(i):
    return [((p['lon'] - LON) * 111320 * math.cos(math.radians(27)) * SCALE, -(p['lat'] - LAT) * 110800 * SCALE) for p in ways[i]]

def cut(points, a, b):
    """The stretch between the points nearest to a and b (metres east and south of Ghum, unscaled), in that order."""
    near = lambda q: min(range(len(points)), key=lambda i: math.dist(points[i], (q[0] * SCALE, q[1] * SCALE)))
    i, j = near(a), near(b)
    return points[i:j + 1] if i < j else points[j:i + 1][::-1]

def resample(p, step=STEP):
    p = np.asarray(p, float)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    keep = np.concatenate([[True], np.diff(s) > 1e-6])
    p, s = p[keep], s[keep]
    n = max(2, round(s[-1] / step) + 1)
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], 1)

def curvature(p):
    h = np.unwrap(np.arctan2(np.gradient(p[:, 0]), np.gradient(p[:, 1])))
    d = np.hypot(np.gradient(p[:, 0]), np.gradient(p[:, 1]))
    return np.gradient(h) / d

def open_out(p, radius=TIGHTEST):
    """Relaxes the line wherever it bends more sharply than radius, until nothing does."""
    p = resample(p)
    for _ in range(3):
        p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
    for k in range(6000):
        c = np.abs(curvature(p))
        c = np.maximum(c, np.maximum(np.roll(c, 1), np.roll(c, -1)))
        bad = c > 1 / radius
        if not bad[2:-2].any():
            break
        w = np.convolve(bad.astype(float), np.ones(9) / 9, 'same')[1:-1, None]
        p[1:-1] += w * 0.5 * ((p[:-2] + p[2:]) / 2 - p[1:-1])
        if k % 10 == 9:
            p = resample(p)
    return resample(p)

def heading(p, end=False):
    d = p[-1] - p[-3] if end else p[2] - p[0]
    return math.atan2(d[0], d[1])

def join(a, b, gap):
    """b moved so that it goes on where a stops, gap metres further along."""
    h = heading(a, True)
    return b + (a[-1] + gap * np.array([math.sin(h), math.cos(h)]) - b[0])

# From below Margaret's Deck, up the switchbacks of the tea gardens.
tea = np.array(cut(way(636628544), (4500, 8830), (4621, 8231)) + cut(way(69233437), (4610, 8213), (3509, 6778)))
# Into Ghum along the crest.
crest = np.array(cut(way(69233363), (749, 752), (599, 8)) + cut(way(327732015), (599, 8), (81, 1)))
town = way(350291476)
west = np.array(cut(town, (48, -11), (-463, -776)))
north = np.array(cut(town, (-516, -1019), (892, -3179)))

below = open_out(np.concatenate([tea, join(tea, crest, 40)]))
upper = open_out(np.concatenate([below[-12:], west - west[0] + below[-1] + np.array([-20, 0])]))[8:]
below = below[:-4]

# Batasia: round to the right and down, one and a third times, the second time outside the first.
R0, GROW, SWEEP = 40.0, 18.0, math.radians(452)
h0 = heading(upper, True)
right = np.array([-math.cos(h0), math.sin(h0)])
ahead = np.array([math.sin(h0), math.cos(h0)])
lead = upper[-1] + ahead * 46
upper = np.concatenate([upper, [upper[-1] + ahead * d for d in range(4, 46, 4)]])
centre = lead + right * R0
a0 = math.atan2(-right[0], -right[1])
loop = []
for a in np.linspace(0, SWEEP, 110):
    r = R0 + GROW * a / (2 * math.pi)
    loop.append(centre + r * np.array([math.sin(a0 - a), math.cos(a0 - a)]))
loop = np.array(loop)
rest = open_out(np.concatenate([loop[-14:], join(loop, north, 30)]))
rest = rest[np.argmin(np.hypot(*(rest - loop[-1]).T)) + 1:]
line = np.concatenate([below, upper, loop, rest])
# One light pass over the seams.
line = resample(line, 3.0)
for _ in range(14):
    line[1:-1] = (line[:-2] + 2 * line[1:-1] + line[2:]) / 4
ghum = below[-1]
line -= ghum
s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
near = lambda q: float(s[np.argmin(np.hypot(*(line - (np.asarray(q) - ghum)).T))])
marks = dict(ghum=near(ghum), loopIn=near(loop[0]), loopOut=near(loop[-1]), end=float(s[-1]))
# Where the road passes under itself.
i0, i1 = np.searchsorted(s, marks['loopIn'] - 110), np.searchsorted(s, marks['loopIn'] + 60)
j0, j1 = np.searchsorted(s, marks['loopIn'] + 200), np.searchsorted(s, marks['loopOut'] + 40)
d = np.hypot(line[i0:i1, None, 0] - line[None, j0:j1, 0], line[i0:i1, None, 1] - line[None, j0:j1, 1])
i, j = np.unravel_index(d.argmin(), d.shape)
marks['over'], marks['under'] = float(s[i0 + i]), float(s[j0 + j])
marks['garden'] = [round(float(v), 1) for v in centre - ghum]
k = curvature(line)
print({a: (b if isinstance(b, list) else round(b)) for a, b in marks.items()}, 'tightest', round(1 / np.abs(k[3:-3]).max(), 1), 'gap at crossing', round(d.min(), 1))
pick = line[::3]
out = ','.join(f'[{x:.1f},{z:.1f}]' for x, z in pick)
marks = {a: (b if isinstance(b, list) else round(b, 1)) for a, b in marks.items()}
open('src/tracks/hillCartRoad.data.js', 'w', newline='\n').write(
    '// Made by tools/map/build_hill_road.py. Map data (c) OpenStreetMap contributors, ODbL.\n'
    '// x east, z south, metres from Ghum station, every nine metres in the direction of the race.\n'
    f'export const LINE = [{out}];\nexport const MARKS = {json.dumps(marks)};\n')
