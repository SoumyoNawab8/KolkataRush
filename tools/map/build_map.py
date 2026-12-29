"""Turns an OpenStreetMap extract of New Town and Sector V into src/tracks/data/new-town.js.

    python tools/map/build_map.py corridor.json

corridor.json is an Overpass API dump of the area (22.568,88.430,22.612,88.482) made with:
    [out:json];(way(BBOX);node(BBOX)[highway];relation(BBOX)[natural];relation(BBOX)[building];);out body geom;

Map data (c) OpenStreetMap contributors, Open Database Licence. https://www.openstreetmap.org/copyright

Local frame: metres, x east, z south, origin at Biswa Bangla Gate.
"""
import json, math, random, sys
from pathlib import Path
import numpy as np

sys.stdout.reconfigure(encoding='utf8')

HALF = 8.0          # half width of a carriageway in the game (the real one is a little narrower)
MIN_SEP = 18.8      # least distance between the two carriageway centre-lines
OUT = Path(__file__).resolve().parents[2] / 'src/tracks/data/new-town.js'

data = json.load(open(sys.argv[1], encoding='utf8'))['elements']
LAT0, LON0 = 22.5786345, 88.47181
C = math.cos(math.radians(LAT0))
xz = lambda p: ((p['lon'] - LON0) * 111320 * C, -(p['lat'] - LAT0) * 110740)
ways = {e['id']: e for e in data if e['type'] == 'way'}
geo = lambda i, rev=False: [xz(p) for p in ways[i]['geometry']][::-1 if rev else 1]


def join(*lists):
    out = []
    for g in lists:
        for p in g:
            if not out or math.dist(out[-1], p) > 0.5:
                out.append(p)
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


step01 = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ------------------------------------------------------------------ the two carriageways
# Southbound Biswa Bangla Sarani, the right turn under the gate, then westbound to Sector V.
corner = []
A, B, M = np.array([-.354, .935]), np.array([-.974, -.225]), np.array([3.5, 10.6])
R = 34
for i in range(9):  # tidy circular arc between the two legs
    a0 = M - A * 29.6
    n = np.array([-A[1], A[0]])
    th = math.radians(82) * i / 8
    corner.append(tuple(a0 + n * R * (1 - math.cos(th)) + A * R * math.sin(th)))
P = join([p for p in geo(1130864661) if p[1] > -2430], geo(237852524), geo(656982222), [p for p in geo(190303282) if p[1] < -110], corner,
         [p for p in geo(656884462) if p[0] < -120], geo(656884461), geo(1029986488), geo(1029986487), geo(1133680970), geo(325486003),
         geo(158016219), geo(158016215), geo(1388154779), geo(663488441), geo(1499877178), [p for p in geo(158016220) if p[0] > -3482],
         [(-3509, -213), (-3546, -237), (-3585, -255)], geo(1216156368), geo(158016217))
O = join([p for p in geo(51765313, True) if p[1] > -2430], geo(1088044616, True), geo(656982214, True), geo(656982217, True), geo(1174786709, True),
         geo(656884459, True), geo(656884460, True), geo(1029986490, True), geo(1029986489, True), geo(310458361, True), geo(1137238269, True),
         geo(158016210, True), geo(158016218, True), geo(158016224, True), geo(158016212, True))
p, s = resample(P, 5)
p = smooth(p, 9)
T, N = frame(p)
S = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
Od, _ = resample(O, 2)
v6 = [resample(geo(535333494), 4)[0], resample(geo(610018735), 4)[0]]


def lateral(line, i, reach=40):
    d = line - p[i]
    al = np.abs(d @ T[i])
    lat = d @ N[i]
    ok = (al < 6) & (np.abs(lat) < reach + 30)
    return lat[ok][np.abs(lat[ok]).argmin()] if ok.any() else np.nan


def fill(a):
    ok = ~np.isnan(a)
    return np.interp(np.arange(len(a)), np.flatnonzero(ok), a[ok])


via = fill(np.array([np.mean([lateral(l, i, 90) for l in v6]) for i in range(len(p))]))
sep = fill(np.array([lateral(Od, i) for i in range(len(p))]))
iGate = int(((p - [-2, -3]) ** 2).sum(1).argmin())
g = np.abs(S - S[iGate])
sep[S > S[-1] - 420] = 19
sep = np.where(via > 0, np.minimum(sep, np.maximum(via - 11, MIN_SEP)), sep)
sep = np.clip(sep, MIN_SEP, 30)
sep = smooth(sep, 25)
sep = sep + (MIN_SEP - sep) * (1 - step01(35, 120, g))
sep = np.maximum(sep, MIN_SEP)
axis = p + N * (sep / 2)[:, None]

# Flyovers: the canal bridge near Nazrul Tirtha and the long bridge into Sector V.
x = p[:, 0]
west = S > S[iGate]
y = np.zeros(len(p))
y += west * 5.6 * (step01(1080, 1240, -x) - step01(1410, 1550, -x))
y += west * 6.6 * (step01(2560, 2730, -x) - step01(3020, 3170, -x))

# ------------------------------------------------------------------ metro viaduct
lat = via.copy()
cross = (S > 1290) & (S < 1540) | (S > 2560) & (S < 2790) | (S > 5890)
left = (lat < 0) & ~cross
right = (lat > 0) & ~cross
lat[left] = np.minimum(lat[left], -11.6)
lat[right] = np.maximum(lat[right], sep[right] + 11.2)
near = (g > 260) | (S < S[iGate] - 210)
metro = [tuple(p[i] + N[i] * lat[i]) for i in range(len(p)) if near[i] and S[i] < S[iGate] - 150]
mid = [q for q in ((v6[0][i] + v6[1][((v6[1] - v6[0][i]) ** 2).sum(1).argmin()]) / 2 for i in range(len(v6[0]))) if -230 < q[0] < 200 and -210 < q[1] < 40]
if math.dist(mid[0], metro[-1]) > math.dist(mid[-1], metro[-1]):
    mid = mid[::-1]
metro = join(metro, [tuple(q) for q in mid], [tuple(p[i] + N[i] * lat[i]) for i in range(len(p)) if S[i] > S[iGate] + 270])
metro, ms = resample(smooth(resample(metro, 5)[0], 13), 10)
mi = [((p - q) ** 2).sum(1).argmin() for q in metro]
line2 = [q for q in resample(geo(535333438), 12)[0] if np.hypot(*(p - q).T).min() < 760]

STN = {'Siksha Tirtha': 1548570335, 'Biswa Bangla Convention Centre': 1548570334, 'Nazrul Tirtha': 1548568214, 'Nabadiganta': 1548568213}
BN = {'Siksha Tirtha': 'শিক্ষা তীর্থ', 'Biswa Bangla Convention Centre': 'বিশ্ব বাংলা কনভেনশন সেন্টার', 'Nazrul Tirtha': 'নজরুল তীর্থ', 'Nabadiganta': 'নবদিগন্ত'}
stations = []
for name, i in STN.items():
    c = np.mean(geo(i)[:-1], axis=0)
    k = ((metro - c) ** 2).sum(1).argmin()
    stations.append({'en': name, 'bn': BN[name], 'm': round(float(ms[k])), 's': round(float(S[mi[k]]))})

# Track deck height: lifted over the stations' concourses, and kept high past Nabadiganta where the line crosses over the road.
rail = np.array([9.4 + 0.62 * y[i] for i in mi])
for st in stations:
    last = st['en'] == 'Nabadiganta'
    d = np.abs(ms - st['m'])
    up = 1 - step01(90, 330, np.where(last & (ms > st['m']), 0, d))
    rail = np.maximum(rail, rail + (15.3 if last else 13.4) * up - rail * up)
rail = smooth(rail, 9)

# ------------------------------------------------------------------ buildings
road = np.r_[p, p + N * sep[:, None]]
rnd = random.Random(700156)
DROP = {535333485, 906869324, 193309444, 535333493, 535333498, 535333501}
buildings, far = [], []


def simplify(g):
    g = [q for i, q in enumerate(g) if math.dist(q, g[i - 1]) > 0.35]
    out = []
    for i, q in enumerate(g):
        a, b = g[i - 1], g[(i + 1) % len(g)]
        u, v = np.subtract(q, a), np.subtract(b, q)
        if abs(u[0] * v[1] - u[1] * v[0]) > 0.035 * np.hypot(*u) * np.hypot(*v):
            out.append(q)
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
        w = hi - lo
        if best is None or w[0] * w[1] < best[0]:
            best = (w[0] * w[1], r.T @ ((lo + hi) / 2), w, a)
    return best[1:]


def dress(a, c, t, near):
    """Height in storeys and facade style, from tags where mapped, otherwise from size and district."""
    r = rnd.random()
    sectorV, hit = c[0] < -2700, t.get('building:levels')
    office = t.get('building') in ('office', 'commercial', 'retail') or t.get('office')
    if a < 70: f, st = rnd.randint(1, 2), 6
    elif a < 260: f, st = rnd.randint(2, 5), rnd.choice([0, 1, 2, 0])
    elif a < 1100:
        f, st = rnd.choice([5, 7, 9, 11, 13, 15]), rnd.choice([0, 0, 2, 1])
    elif a < 3200: f, st = rnd.choice([6, 9, 12, 14]), rnd.choice([2, 0, 3, 4])
    else: f, st = rnd.randint(4, 6), rnd.choice([4, 2, 3])
    if sectorV and a > 420: f, st = rnd.choice([7, 9, 11, 13, 16]), rnd.choice([3, 4, 5, 3, 2])
    if office and a > 260: st = rnd.choice([3, 4, 5])
    if hit:
        try: f = max(1, round(float(hit)))
        except ValueError: pass
    if t.get('height'):
        try: f = max(1, round(float(t['height'].split()[0]) / 3.5))
        except ValueError: pass
    return f, st


NAMED = {'HIDCO Bhaban': (8, 3), 'Biswa Bangla Convention Centre': (6, 4), 'Novotel': (4, 2), 'Holiday Inn Express': (11, 3), 'Swapno Bhor': (2, 2), 'Ruchi Sheraton': (4, 0)}
seen = 0
for e in data:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'building' not in t or e['id'] in DROP or len(e['geometry']) < 4:
        continue
    g = simplify([xz(q) for q in e['geometry'][:-1]])
    if len(g) < 3: continue
    a = area(g)
    if a < 0: g, a = g[::-1], -a
    c = np.mean(g, axis=0)
    if a < 14: continue
    d = float(np.hypot(*(road - c).T).min())
    if d > 1350: continue
    seen += 1
    edge = min(float(np.hypot(*(road - q).T).min()) for q in g)
    rail_gap = min(float(np.hypot(*(metro - q).T).min()) for q in g)
    if edge < HALF + 3 or (rail_gap < 6.5) or math.hypot(*c) < 58: continue
    k = int(((p - c) ** 2).sum(1).argmin())
    f, st = NAMED.get(t.get('name'), None) or dress(a, c, t, d < 330)
    if edge < 330 and not (a < 40 and d > 150):
        b = [int(S[k]), f, st, round(g[0][0] * 10), round(g[0][1] * 10)]
        for u, v in zip(g, g[1:]):
            b += [round(v[0] * 10) - round(u[0] * 10), round(v[1] * 10) - round(u[1] * 10)]
        buildings.append(b)
    elif a > 420 or (a > 120 and rnd.random() < (0.4 if d < 700 else 0.16)):
        c, w, ang = obb(g)
        far.append([int(S[k]), f, st, round(c[0]), round(c[1]), round(w[0]), round(w[1]), round(math.degrees(ang))])

# ------------------------------------------------------------------ other roads, junctions and signals
WIDTH = {'primary': 11, 'secondary': 10, 'tertiary': 9, 'residential': 6, 'unclassified': 6.5, 'living_street': 5, 'service': 5, 'primary_link': 7, 'secondary_link': 7}
main = {1130864661, 237852524, 656982222, 190303282, 656884462, 656884461, 1029986488, 1029986487, 1133680970, 325486003, 158016219, 158016215, 1388154779,
        663488441, 1499877178, 158016220, 51765313, 1088044616, 656982214, 656982217, 1174786709, 656884459, 656884460, 1029986490, 1029986489, 310458361,
        1137238269, 158016210, 158016218, 158016224, 158016212, 1216156368, 158016217, 1218503837, 1515822346, 1174786713, 1174786710, 1174786715, 1174786708, 1174786711, 1174786707, 1174786714}
roads, opens = [], {'L': [], 'R': []}
for e in data:
    t = e.get('tags', {})
    w = WIDTH.get(t.get('highway'))
    if e['type'] != 'way' or not w or e['id'] in main or t.get('tunnel') or t.get('bridge'): continue
    if t.get('service') in ('parking_aisle', 'driveway') and len(e['geometry']) < 6: continue
    g, _ = resample([xz(q) for q in e['geometry']], 14)
    d = np.array([np.hypot(*(road - q).T).min() for q in g])
    if d.min() > 300: continue
    run = []
    for q, dd in zip(g, d):
        if dd < 330: run.append(q)
        elif len(run) > 1: break
    if len(run) < 2: continue
    # Roads that hug the main carriageway would fight with its footpath, so they are moved out a little.
    fixed = []
    for q in run:
        k = int(((p - q) ** 2).sum(1).argmin())
        la = float((q - p[k]) @ N[k])
        lim_l, lim_r = -(HALF + 5.6 + w / 2), sep[k] + HALF + 5.6 + w / 2
        along = abs(float((run[-1] - run[0]) @ T[k])) > 0.8 * np.hypot(*(run[-1] - run[0]))
        if along and lim_l < la < lim_r:
            la = lim_l if la < sep[k] / 2 else lim_r
            q = p[k] + N[k] * la
        fixed.append(q)
    roads.append([w * 10] + [round(v * 10) for q in fixed for v in q])
    if w >= 6 or t.get('highway') == 'service' and len(e['geometry']) > 4:
        for q0, q1 in zip(g, g[1:]):
            for tt in np.linspace(0, 1, 5):
                q = q0 + (q1 - q0) * tt
                k = int(((p - q) ** 2).sum(1).argmin())
                la = float((q - p[k]) @ N[k])
                if y[k] > 0.1 or abs(float((q1 - q0) @ T[k])) > 0.75 * np.hypot(*(q1 - q0)): continue
                if abs(la + HALF + 2) < 3.4: opens['L'].append((S[k], w))
                if abs(la - sep[k] - HALF - 2) < 3.4: opens['R'].append((S[k], w))


def cluster(l):
    out = []
    for q, w in sorted(l):
        if out and q - out[-1][1] < 16: out[-1][1] = max(q, out[-1][1]); out[-1][2] = max(w, out[-1][2])
        else: out.append([q, q, w])
    return [[round((a + b) / 2), round(min((b - a) / 2 + w / 2 + 2, 16))] for a, b, w in out]


opens = {k: cluster(v) for k, v in opens.items()}
# OSM has no signal nodes here. Street View shows them wherever a road crosses both carriageways, at Siksha Tirtha and at the gate.
signals = []
for q in sorted([a for a, w in opens['L'] if any(abs(a - b) < 26 for b, _ in opens['R'])] + [1050, round(float(S[iGate])) - 52]):
    if not signals or q - signals[-1] > 240: signals.append(q)
stops = []
for e in data:
    if e['type'] == 'node' and e.get('tags', {}).get('highway') == 'bus_stop':
        q = np.array(xz(e)); k = int(((p - q) ** 2).sum(1).argmin()); la = float((q - p[k]) @ N[k])
        if np.hypot(*(p[k] - q)) < 60 and y[k] < 0.1: stops.append([round(float(S[k])), 'L' if la < sep[k] / 2 else 'R'])

# ------------------------------------------------------------------ water and green space
def clip(poly, lo, hi):
    for ax, lim, sign in ((0, lo[0], 1), (0, hi[0], -1), (1, lo[1], 1), (1, hi[1], -1)):
        out = []
        for i, b in enumerate(poly):
            a = poly[i - 1]
            ia, ib = (a[ax] - lim) * sign >= 0, (b[ax] - lim) * sign >= 0
            if ia != ib:
                f = (lim - a[ax]) / (b[ax] - a[ax]); out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
            if ib: out.append(tuple(b))
        poly = out
        if not poly: return []
    return poly


lo, hi = p.min(0) - 900, p.max(0) + 900
rel = next(e for e in data if e['type'] == 'relation' and e['id'] == 7072029)
parts = [[xz(q) for q in m['geometry']] for m in rel['members'] if m.get('role') == 'outer' and 'geometry' in m]
ring = parts.pop(0)
while parts:
    k = min(range(len(parts)), key=lambda i: min(math.dist(ring[-1], parts[i][0]), math.dist(ring[-1], parts[i][-1])))
    q = parts.pop(k)
    if math.dist(ring[-1], q[0]) > 5 and math.dist(ring[-1], q[-1]) > 5: break
    ring += q if math.dist(ring[-1], q[0]) < math.dist(ring[-1], q[-1]) else q[::-1]
flat = lambda g, st=9: [round(v * 10) for q in (simplify(g)) for v in q]
water = [flat(ring)]
parks = []
for e in data:
    t = e.get('tags', {})
    if e['type'] != 'way' or e['geometry'][0] != e['geometry'][-1]: continue
    kind = 'w' if t.get('natural') == 'water' else 'p' if t.get('leisure') in ('park', 'garden') or t.get('landuse') in ('grass', 'forest', 'recreation_ground') or t.get('natural') == 'wood' else None
    if not kind: continue
    g = clip([xz(q) for q in e['geometry'][:-1]], lo, hi)
    if len(g) < 3 or abs(area(g)) < 900: continue
    if min(np.hypot(*(road - q).T).min() for q in g) > (520 if kind == 'w' else 300): continue
    (water if kind == 'w' else parks).append(flat(g))
canals = []
for i, w in ((92642054, 16), (237789687, 15), (454630784, 26)):
    g = [q for q in resample(geo(i), 20)[0] if np.hypot(*(road - q).T).min() < 560]
    canals.append([w] + [round(float(v)) for q in g for v in q])

st = 6  # one axis control point every 30 m, closer around the gate
keep = sorted({i for i in range(0, len(p), st)} | {i for i in range(iGate - 14, iGate + 15, 2)} | {len(p) - 1})
startS = float(S[((p - [96, -1872]) ** 2).sum(1).argmin()])
finishS = float(S[((p - [-3438, -178]) ** 2).sum(1).argmin()])
doc = {
    'axis': [[round(float(v), 1) for v in (*axis[i], sep[i] / 2, y[i], S[i])] for i in keep],
    'gate': [0, 0], 'startS': round(startS), 'finishS': round(finishS),
    'metro': [[round(float(a), 1), round(float(b), 1), round(float(h), 1)] for (a, b), h in zip(metro, rail)],
    'line2': [[round(float(a)), round(float(b))] for a, b in line2],
    'stations': stations, 'signals': signals, 'stops': sorted(stops), 'opens': opens,
    'roads': roads, 'water': water, 'canals': canals, 'parks': parks, 'far': far, 'buildings': buildings,
}
OUT.parent.mkdir(parents=True, exist_ok=True)
body = ',\n'.join(f'  {k}: {json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in doc.items())
OUT.write_text('// Generated by tools/map/build_map.py. Do not edit by hand.\n'
               '// Map data (c) OpenStreetMap contributors, available under the Open Database Licence (openstreetmap.org/copyright).\n'
               f'export default {{\n{body},\n}};\n', encoding='utf8')
print(f'{OUT.name}: {OUT.stat().st_size // 1024} KB, length {S[-1]:.0f} m, gate {S[iGate]:.0f}, race {startS:.0f}..{finishS:.0f}')
print('seen', seen, 'near', len(buildings), 'far', len(far), 'roads', len(roads), 'opens', opens)
print('signals', signals, 'stops', stops, 'stations', stations, 'water', len(water), 'parks', len(parks))
k = np.abs(np.gradient(np.unwrap(np.arctan2(T[:, 0], T[:, 1])), S)); print('tightest radius', 1 / k.max(), 'at', S[k.argmax()])
