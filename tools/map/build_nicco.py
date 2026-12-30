"""Extends the surveyed corridor from Technopolis to Nicco Park and writes src/tracks/data/nicco-park.js.

    python tools/map/build_nicco.py sector-v.json

sector-v.json is an Overpass API dump of the area (22.560,88.405,22.592,88.446) made with:
    [out:json];(way(BBOX);node(BBOX)[highway];);out body geom;

Map data (c) OpenStreetMap contributors, Open Database Licence. https://www.openstreetmap.org/copyright

The first part of the route stays exactly as build_map.py made it. This script reads that file, carries the
survey's arc length on from its last points and says which of its entries at the open end are superseded.
Local frame: metres, x east, z south, origin at Biswa Bangla Gate.
"""
import json, math, random, re, sys
from pathlib import Path
import numpy as np

sys.stdout.reconfigure(encoding='utf8')

DATA = Path(__file__).resolve().parents[2] / 'src/tracks/data'
HALF = 8.0       # half width of a carriageway in the game
MIN_SEP = 18.8   # least distance between the two carriageway centre-lines
CUT = 6085       # survey metres at which the new axis takes over from the old one

data = json.load(open(sys.argv[1], encoding='utf8'))['elements']
old = json.loads(re.sub(r'^  (\w+): ', r'"\1": ', (DATA / 'new-town.js').read_text(encoding='utf8').split('export default ')[1].strip().rstrip(';'), flags=re.M).replace(',\n}', '\n}'))
LAT0, LON0 = 22.5786345, 88.47181
C = math.cos(math.radians(LAT0))
xz = lambda p: ((p['lon'] - LON0) * 111320 * C, -(p['lat'] - LAT0) * 110740)
ways = {e['id']: e for e in data if e['type'] == 'way' and 'geometry' in e}
geo = lambda i, rev=False: [xz(p) for p in ways[i]['geometry']][::-1 if rev else 1]
step01 = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))


def join(*lists):
    out = []
    for g in lists:
        for p in g:
            if not out or math.dist(out[-1], p) > 0.5:
                out.append(tuple(p))
    return out


def resample(line, step):
    p = np.array(line, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    t = np.linspace(0, s[-1], max(2, int(round(s[-1] / step)) + 1))
    return np.c_[np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], t


def smooth(a, width):
    k = np.hanning(width | 1)
    k /= k.sum()
    pad = len(k) // 2
    f = lambda v: np.convolve(np.r_[[2 * v[0] - v[i] for i in range(pad, 0, -1)], v, [2 * v[-1] - v[-2 - i] for i in range(pad)]], k, 'valid')
    return f(a) if a.ndim == 1 else np.stack([f(a[:, i]) for i in range(a.shape[1])], 1)


def frame(p):
    t = np.gradient(p, axis=0)
    t /= np.hypot(*t.T)[:, None]
    return t, np.c_[-t[:, 1], t[:, 0]]


# ------------------------------------------------------------------ the player's carriageway
ax = np.array(old['axis'])
aT, aN = frame(ax[:, :2])
oldP = ax[:, :2] - aN * ax[:, 2:3]
tail = [tuple(q) for q, r in zip(oldP, ax[:, 4]) if 5700 < r < 6270]
first = float(ax[ax[:, 4] > 5700][0, 4])
ahead = resample(join(*[geo(i) for i in (158016217, 158016213, 158016211, 153759686, 153759679, 153759675, 1376080956, 209297292, 1128131500, 1388171019, 153756756)]), 5)[0]
P = join(tail, [q for q in ahead if (q - np.array(tail[-1])) @ np.array([-.896, -.444]) > 8])
p, _ = resample(P, 5)
p = smooth(p, 9)
# The bend beside the canal is drawn with corners in the map; the road itself sweeps round.
soft = smooth(p, 27)
mid = int(((p - [-3965, -462]) ** 2).sum(1).argmin())
w = 1 - step01(9, 26, np.abs(np.arange(len(p)) - mid))
p = p + (soft - p) * w[:, None]
T, N = frame(p)
S = first + np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
S += float(np.interp(6200, ax[:, 4], ax[:, 4]) - S[((p - [np.interp(6200, ax[:, 4], oldP[:, 0]), np.interp(6200, ax[:, 4], oldP[:, 1])]) ** 2).sum(1).argmin()])
at = lambda x, z: float(S[((p - [x, z]) ** 2).sum(1).argmin()])

BEND = at(-3965, -462)        # left turn at the canal
RISE, TOP0 = at(-4413, -211), at(-4560, -112)
TOP1, FALL = at(-4690, -30), at(-4905, 106)
CROSS0, CROSS1 = at(-4975, 156), at(-5058, 300)  # the metro crosses from the left kerb to the median
GATE = at(-5304.6, 803.6)     # opposite the entrance of Nicco Park
END = GATE + 330
print('bend %.0f flyover %.0f..%.0f..%.0f..%.0f metro crosses %.0f..%.0f gate %.0f end %.0f' % (BEND, RISE, TOP0, TOP1, FALL, CROSS0, CROSS1, GATE, END))
keep = S < END + 3
p, T, N, S = p[keep], T[keep], N[keep], S[keep]

# The grass strip is wide wherever the viaduct stands in it.
sep = MIN_SEP + 5.2 * step01(CUT, 6170, S) * (1 - step01(BEND - 130, BEND - 40, S)) + 1.1 * step01(BEND - 40, BEND + 40, S) * (1 - step01(RISE - 60, RISE, S)) + 5.4 * step01(FALL + 20, CROSS1 - 30, S)
axis = p + N * (sep / 2)[:, None]
y = 8.2 * step01(RISE, TOP0, S) * (1 - step01(TOP1, FALL, S))


def nearest(q):
    d = ((p - q) ** 2).sum(1)
    k = int(d.argmin())
    return k, float((np.asarray(q) - p[k]) @ N[k])


# ------------------------------------------------------------------ metro viaducts
def between(a, b, step=5):
    """Middle of a pair of tracks mapped as two ways."""
    a, b = resample(a, step)[0], resample(b, 2)[0]
    return np.array([(q + b[((b - q) ** 2).sum(1).argmin()]) / 2 for q in a])


orange = between(geo(535333494), geo(610018735))
om = np.array(old['metro'])
turn = next(i for i, q in enumerate(om) if q[0] < -3530)
lat = np.where(S < BEND, 12.1, -12.2)
lat = np.where((S > RISE - 30) & (S < CROSS0), -14.2, lat)
lat = lat + (12.1 + 14.2) * step01(CROSS0, CROSS1, S) * (S >= CROSS0) + (S >= CROSS0) * (-14.2 - lat)
lat = np.where(S >= CROSS0, -14.2 + 26.3 * step01(CROSS0, CROSS1, S), lat)
corner = [tuple(q) for q in orange if BEND - 50 < S[nearest(q)[0]] < BEND + 115 and q[0] < -3890 and nearest(q)[1] < -9]
corner = sorted(corner, key=lambda q: -q[0])
line = join([tuple(q[:2]) for q in om[turn - 8:turn + 1]],
            [tuple(p[i] + N[i] * lat[i]) for i in range(len(p)) if 6190 < S[i] < BEND - 75], corner,
            [tuple(p[i] + N[i] * lat[i]) for i in range(len(p)) if S[i] > BEND + 150])
line = smooth(resample(line, 5)[0], 17)
metro, ms = resample(line, 10)
mi = np.array([nearest(q)[0] for q in metro])
k0 = float(om[turn, 2])
rail = 10.4 + (k0 - 10.4) * (1 - step01(6150, 6330, S[mi]))

green = join([tuple(q) for q in between(geo(535333438), geo(610018741))], [tuple(q) for q in between(geo(535333527), geo(610018750))])
green = resample(green, 6)[0]
moved = []
for q in green:
    k, la = nearest(q)
    if np.hypot(*(q - p[k])) < 60 and la > 0 and BEND + 20 < S[k] < TOP1:
        want = sep[k] + 13.6
        g = step01(BEND + 20, BEND + 110, S[k]) * (1 - step01(TOP0 + 60, TOP1, S[k]))
        q = q + N[k] * max(0, want - la) * g
    if np.hypot(*(p - q).T).min() < 640: moved.append(tuple(q))
line2, gs = resample(smooth(resample(moved, 6)[0], 13), 12)


def station(track, run, x, z, en, bn):
    k = int(((track - [x, z]) ** 2).sum(1).argmin())
    return {'en': en, 'bn': bn, 'm': round(float(run[k])), 's': round(float(S[nearest(track[k])[0]]))}


stations = [station(metro, ms, -4290, -305, 'IT Centre', 'আইটি সেন্টার'), station(metro, ms, -5210, 612, 'Nalbon', 'নলবন')]
stations2 = [station(line2, gs, -4375, -270, 'Salt Lake Sector V', 'সল্টলেক সেক্টর ৫')]
for st in stations:
    up = 1 - step01(90, 300, np.abs(ms - st['m']))
    rail = np.maximum(rail, rail + (13.6 - rail) * up)
rail = smooth(rail, 9)
up = 1 - step01(90, 300, np.abs(gs - stations2[0]['m']))
rail2 = smooth(9.8 + 3.8 * up, 9)

# ------------------------------------------------------------------ what of the old survey is superseded
ROAD = np.r_[p, p + N * sep[:, None]]
clear = lambda q: float(np.hypot(*(ROAD - q).T).min())
beyond = lambda q: S[nearest(q)[0]] > 6384
drop = {'roads': [], 'buildings': [], 'far': []}
for i, r in enumerate(old['roads']):
    g = np.array(r[1:]).reshape(-1, 2) / 10
    if np.mean([beyond(q) for q in g]) > .5: drop['roads'].append(i)
for i, b in enumerate(old['buildings']):
    g = np.cumsum(np.array(b[3:]).reshape(-1, 2) / 10, axis=0)
    if beyond(g.mean(0)) or min(clear(q) for q in g) < HALF + 3: drop['buildings'].append(i)
for i, b in enumerate(old['far']):
    if beyond(np.array(b[3:5], float)): drop['far'].append(i)

# ------------------------------------------------------------------ buildings
rnd = random.Random(700091)


def simplify(g):
    g = [q for i, q in enumerate(g) if math.dist(q, g[i - 1]) > 0.35]
    out = []
    for i, q in enumerate(g):
        a, b = g[i - 1], g[(i + 1) % len(g)]
        u, v = np.subtract(q, a), np.subtract(b, q)
        if abs(u[0] * v[1] - u[1] * v[0]) > 0.035 * np.hypot(*u) * np.hypot(*v): out.append(q)
    return out


def area(g):
    g = np.array(g)
    h = np.roll(g, -1, 0)
    return float((g[:, 0] * h[:, 1] - h[:, 0] * g[:, 1]).sum() / 2)


def obb(g):
    g = np.array(g)
    best = None
    for i in range(len(g)):
        e = g[i] - g[i - 1]
        a = math.atan2(e[1], e[0])
        r = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
        q = g @ r.T
        lo, hi = q.min(0), q.max(0)
        size = hi - lo
        if best is None or size[0] * size[1] < best[0]: best = (size[0] * size[1], r.T @ ((lo + hi) / 2), size, a)
    return best[1:]


def dress(a, s, la, t):
    """Storeys and facade style as Street View shows each side: low plastered blocks across the canal, offices on the left."""
    hit = t.get('building:levels')
    if la > 0:  # Salt Lake: two to four storeys everywhere, the state's housing blocks four or five
        f, st = (rnd.randint(2, 3), rnd.choice([0, 6, 7, 0])) if a < 240 else (rnd.randint(3, 4), rnd.choice([0, 6, 7])) if a < 900 else (rnd.randint(3, 5), rnd.choice([6, 7, 2]))
    elif s < BEND: f, st = (rnd.randint(3, 4), rnd.choice([0, 6, 7])) if a < 420 else (5, 7)
    elif s < TOP1 + 60 and la < -190 and a > 420: f, st = rnd.choice([7, 9, 11, 13, 16]), rnd.choice([3, 4, 5, 3, 2])
    elif s < TOP1 + 60: f, st = (rnd.randint(1, 2), 6) if a < 200 else (rnd.randint(4, 5), 7)
    else: f, st = (1, 6) if a < 200 else (rnd.randint(2, 3), rnd.choice([6, 7]))
    if hit:
        try: f = max(1, round(float(hit)))
        except ValueError: pass
    return f, st


# Drawn as models of their own: the metro stations, and the ticket halls of the park.
OWN = lambda t: 'Sector V)' in t.get('name', '') or t.get('railway') or t.get('public_transport')
buildings, far = [], []
rails = np.r_[metro, line2]
for e in data:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'building' not in t or OWN(t) or len(e.get('geometry', [])) < 4: continue
    g = simplify([xz(q) for q in e['geometry'][:-1]])
    if len(g) < 3: continue
    a = area(g)
    if a < 0: g, a = g[::-1], -a
    c = np.mean(g, axis=0)
    if a < 14 or clear(c) > 900: continue
    k, la = nearest(c)
    if S[k] <= 6384: continue
    edge = min(clear(q) for q in g)
    if edge < HALF + 3 or min(float(np.hypot(*(rails - q).T).min()) for q in g) < 6: continue
    f, st = dress(a, S[k], la, t)
    if edge < (150 if la > 0 else 230) and not (a < 40 and edge > 90):
        b = [int(S[k]), f, st, round(g[0][0] * 10), round(g[0][1] * 10)]
        for u, v in zip(g, g[1:]): b += [round(v[0] * 10) - round(u[0] * 10), round(v[1] * 10) - round(u[1] * 10)]
        buildings.append(b)
    elif a > 420 or (a > 120 and rnd.random() < (.3 if edge < 420 else .1)):
        m, size, ang = obb(g)
        far.append([int(S[k]), f, st, round(m[0]), round(m[1]), round(size[0]), round(size[1]), round(math.degrees(ang))])

# ------------------------------------------------------------------ other roads, stops
WIDTH = {'primary': 11, 'secondary': 10, 'tertiary': 9, 'residential': 6, 'unclassified': 6.5, 'living_street': 5, 'service': 5, 'primary_link': 7, 'secondary_link': 7}
main = {158016217, 158016213, 158016211, 153759686, 153759679, 153759675, 1376080956, 209297292, 1128131500, 1388171019, 153756756, 158016214, 153759682,
        153759683, 1409753157, 153802895, 1388743055, 1039055571, 153756754, 209297293,
        1038675267, 1038675265, 1038675266, 1039055569, 1039055570, 1468139953, 689658355, 1287595822, 1086890950, 1086890949,
        194451510, 194451512}  # the last two: the forecourt of the park, drawn with its entrance
roads, opens = [], {'L': [], 'R': []}
for e in data:
    t = e.get('tags', {})
    wide = 7 if e['id'] in (1086890948, 194451513) else WIDTH.get(t.get('highway'))  # those two: the slip road along the park
    if e['type'] != 'way' or not wide or e['id'] in main or t.get('tunnel') or 'geometry' not in e: continue
    if t.get('service') in ('parking_aisle', 'driveway') and len(e['geometry']) < 6: continue
    g, _ = resample([xz(q) for q in e['geometry']], 14)
    d = np.array([clear(q) for q in g])
    if d.min() > 260 or np.mean([beyond(q) for q in g]) <= .5: continue
    # Lanes between the houses of Salt Lake, behind the first rows, are never seen.
    if d.min() > 130 and nearest(g[int(d.argmin())])[1] > 0: continue
    run = []
    for q, dd in zip(g, d):
        if dd < 290: run.append(q)
        elif len(run) > 1: break
    if len(run) < 2: continue
    fixed = []
    k0, k1 = nearest(run[0])[0], nearest(run[-1])[0]
    span = np.hypot(*(run[-1] - run[0]))
    for q in run:
        k, la = nearest(q)
        lo, hi = -(HALF + 5.6 + wide / 2), sep[k] + HALF + 5.6 + wide / 2
        if abs(float((run[-1] - run[0]) @ T[k])) > .8 * span and lo < la < hi:
            q = p[k] + N[k] * (lo if la < sep[k] / 2 else hi)
        fixed.append(q)
    roads.append([wide * 10] + [round(v * 10) for q in fixed for v in q])
    if wide >= 6 or t.get('highway') == 'service' and len(e['geometry']) > 4:
        for q0, q1 in zip(g, g[1:]):
            for tt in np.linspace(0, 1, 5):
                q = q0 + (q1 - q0) * tt
                k, la = nearest(q)
                if y[k] > .1 or abs(float((q1 - q0) @ T[k])) > .75 * np.hypot(*(q1 - q0)): continue
                if abs(la + HALF + 2) < 3.4: opens['L'].append((S[k], wide))
                if abs(la - sep[k] - HALF - 2) < 3.4: opens['R'].append((S[k], wide))


def cluster(l):
    out = []
    for q, wide in sorted(l):
        if out and q - out[-1][1] < 16: out[-1][1] = max(q, out[-1][1]); out[-1][2] = max(wide, out[-1][2])
        else: out.append([q, q, wide])
    return [[round((a + b) / 2), round(min((b - a) / 2 + wide / 2 + 2, 16))] for a, b, wide in out if a > 6384]


opens = {k: cluster(v) for k, v in opens.items()}
signals = [round(at(-5049, 282)), round(at(-5140, 468))]  # where Street View shows posts with lights
stops = []
for e in data:
    if e['type'] == 'node' and e.get('tags', {}).get('highway') == 'bus_stop':
        q = np.array(xz(e))
        k, la = nearest(q)
        if S[k] > 6384 and np.hypot(*(p[k] - q)) < 60 and y[k] < .1: stops.append([round(float(S[k])), 'L' if la < sep[k] / 2 else 'R'])

# ------------------------------------------------------------------ water and green space
def clip(poly, lo, hi):
    for ax_, lim, sign in ((0, lo[0], 1), (0, hi[0], -1), (1, lo[1], 1), (1, hi[1], -1)):
        out = []
        for i, b in enumerate(poly):
            a = poly[i - 1]
            ia, ib = (a[ax_] - lim) * sign >= 0, (b[ax_] - lim) * sign >= 0
            if ia != ib:
                f = (lim - a[ax_]) / (b[ax_] - a[ax_])
                out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
            if ib: out.append(tuple(b))
        poly = out
        if not poly: return []
    return poly


lo, hi = p.min(0) - 700, p.max(0) + 700
flat = lambda g: [round(v * 10) for q in simplify(g) for v in q]
known = {(round(np.mean(f[0::2]) / 30), round(np.mean(f[1::2]) / 30)) for f in old['water'] + old['parks']}
water, parks = [], []
EDGE = HALF + 6.5
for e in data:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'geometry' not in e or e['geometry'][0] != e['geometry'][-1]: continue
    kind = 'w' if t.get('natural') == 'water' else 'p' if t.get('leisure') in ('park', 'garden', 'water_park') or t.get('landuse') in ('grass', 'forest', 'recreation_ground') or t.get('natural') == 'wood' else None
    if not kind: continue
    g = clip([xz(q) for q in e['geometry'][:-1]], lo, hi)
    if len(g) < 3 or abs(area(g)) < 500: continue
    if min(clear(q) for q in g) > (520 if kind == 'w' else 300): continue
    f = flat(g)
    if (round(np.mean(f[0::2]) / 30), round(np.mean(f[1::2]) / 30)) in known: continue
    if kind == 'w':
        # The game's road is wider than the real one: hold the bank back from its far edge.
        g = [tuple(q) for q in resample(g + [g[0]], 14)[0][:-1]]
        for i, q in enumerate(g):
            k, la = nearest(q)
            if np.hypot(*(np.array(q) - p[k])) < 90 and -EDGE - 4 < la < sep[k] + EDGE + 11: g[i] = tuple(p[k] + N[k] * (sep[k] + EDGE + 11 if la > 0 else -EDGE - 4))
        f = [round(v * 10) for q in g for v in q]
    (water if kind == 'w' else parks).append(f)

# One axis control point every 30 m, closer round the bend.
pick = sorted({i for i in range(0, len(p), 6)} | {i for i in range(len(p)) if abs(S[i] - BEND) < 110 and i % 2 == 0} | {len(p) - 1})
pick = [i for i in pick if S[i] > CUT]
doc = {
    'cut': CUT, 'finishS': round(GATE),
    'marks': {'bend': round(BEND), 'rise': round(RISE), 'top0': round(TOP0), 'top1': round(TOP1), 'fall': round(FALL), 'cross0': round(CROSS0), 'cross1': round(CROSS1), 'end': round(float(S[-1]))},
    'axis': [[round(float(v), 1) for v in (*axis[i], sep[i] / 2, y[i], S[i])] for i in pick],
    'metroFrom': turn - 8, 'metro': [[round(float(a), 1), round(float(b), 1), round(float(h), 1)] for (a, b), h in zip(metro, rail)],
    'line2': [[round(float(a), 1), round(float(b), 1), round(float(h), 1)] for (a, b), h in zip(line2, rail2)],
    'stations': stations, 'stations2': stations2, 'signals': signals, 'stops': sorted(stops), 'opens': opens, 'drop': drop,
    'roads': roads, 'water': water, 'parks': parks, 'far': far, 'buildings': buildings,
}
body = ',\n'.join(f'  {k}: {json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in doc.items())
out = DATA / 'nicco-park.js'
out.write_text('// Generated by tools/map/build_nicco.py. Do not edit by hand.\n'
               '// Map data (c) OpenStreetMap contributors, available under the Open Database Licence (openstreetmap.org/copyright).\n'
               f'export default {{\n{body},\n}};\n', encoding='utf8')
print(f'{out.name}: {out.stat().st_size // 1024} KB, ends {S[-1]:.0f} m, finish {GATE:.0f}')
print('near', len(buildings), 'far', len(far), 'roads', len(roads), 'drop', {k: len(v) for k, v in drop.items()}, 'opens', opens)
print('signals', signals, 'stops', stops, stations, stations2, 'water', len(water), 'parks', len(parks))
bend = np.abs(np.gradient(np.unwrap(np.arctan2(T[:, 0], T[:, 1])), S))
print('tightest radius %.0f at %.0f' % (1 / bend.max(), S[bend.argmax()]))
print('metro over the road at', sorted({int(S[nearest(q)[0]]) // 20 * 20 for q in metro if abs(nearest(q)[1]) < 9}))
