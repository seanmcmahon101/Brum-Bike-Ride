"""After bake.py: paving that nobody uses becomes lawns, street trees and planted beds.   python pipeline/green.py
Reads the plain city from data/plain (copied from public/world the first time; delete that folder after a new bake), writes mask.png, things.json (trees), ground-a.webp (blue = grass) and beds.json to public/world, so it can be run again and again.
Real footpaths, squares, shopfronts, stops and crossings stay clear. Where the grass goes is inferred, not surveyed. Needs numpy and Pillow only."""
import json, math, pathlib, shutil, numpy as np
from PIL import Image, ImageDraw
IN, OUT = pathlib.Path("data/plain"), pathlib.Path("public/world"); IN.mkdir(exist_ok=True)
for f in ("mask.png", "things.json", "ground-a.webp"):
    if not (IN/f).exists(): shutil.copy(OUT/f, IN/f)
X0, Z0, W, H = -720, -600, 1440, 1200; rng = np.random.default_rng(12)
mask = np.array(Image.open(IN/"mask.png").convert("L")); T = json.load(open(IN/"things.json")); N = json.load(open(OUT/"names.json"))
A = np.array(Image.open(IN/"ground-a.webp").convert("RGB")); B = np.array(Image.open(OUT/"ground-b.webp").convert("RGB")); C = np.array(Image.open(OUT/"ground-c.webp").convert("RGB"))

def dist(src, R=16.):
    """Metres to the nearest true cell, up to R."""
    K = int(R*2); far = K+1; h, w = src.shape; g = np.where(src, 0, far).astype("f4")
    for i in range(1, h): np.minimum(g[i], g[i-1]+1, out=g[i])
    for i in range(h-2, -1, -1): np.minimum(g[i], g[i+1]+1, out=g[i])
    g = np.minimum(g, far)**2; d = g.copy()
    for k in range(1, K+1):
        np.minimum(d[:, k:], g[:, :-k]+k*k, out=d[:, k:]); np.minimum(d[:, :-k], g[:, k:]+k*k, out=d[:, :-k])
    return np.sqrt(d)/2
def drawn(f):
    im = Image.new("1", (W*2, H*2)); f(ImageDraw.Draw(im)); return np.array(im)
px = lambda x, z: ((x-X0)*2, (z-Z0)*2)
def strokes(ls): return drawn(lambda d: [d.line([px(*p) for p in l], fill=1, width=1) for l in ls])
def dots(ps): return drawn(lambda d: [d.point(px(*p[:2]), fill=1) for p in ps])
flat = lambda l: list(zip(l[::2], l[1::2]))
at = lambda a, x, z: a[min(max(int((z-Z0)*2), 0), H*2-1), min(max(int((x-X0)*2), 0), W*2-1)]

# footpaths of the map. OSM degrees become metres with a linear fit, pinned on the trees that both lists share.
O = json.load(open("data/osm/map.json", encoding="utf8"))["elements"]; tag = lambda e: e.get("tags", {})
raw = np.array([(e["lon"], e["lat"]) for e in O if e["type"] == "node" and tag(e).get("natural") == "tree"]); TR = np.array([t[:2] for t in T["points"]["trees"]])
F = lambda q: np.c_[np.ones(len(q)), (q[:, 0]+1.9)*67850, (52.4804-q[:, 1])*111250]; M = np.array([[0, 0], [1, 0], [0, 1.]])
P = F(raw)[:, 1:]; D = (TR[None]-P[:, None]).reshape(-1, 2); D = D[(abs(D) < 80).all(1)]; h, a, b = np.histogram2d(*D.T, bins=160, range=[[-80, 80]]*2); k = np.unravel_index(h.argmax(), h.shape); M[0] = a[k[0]]+.5, b[k[1]]+.5; print("offset", M[0], "votes", h.max())
for r in (3, 2, 1, .5, .3, .3):
    P = F(raw)@M; D = np.hypot(P[:, None, 0]-TR[:, 0], P[:, None, 1]-TR[:, 1]); j = D.argmin(1); ok = D.min(1) < r
    M = np.linalg.lstsq(F(raw[ok]), TR[j[ok]], rcond=None)[0]
print("trees matched", int(ok.sum()), "of", len(raw), "rest error m", round(float(D.min(1)[ok].mean()), 3)); assert ok.sum() > 400
xy = lambda e: [tuple(p) for p in (F(np.array([(g["lon"], g["lat"]) for g in e["geometry"]]))@M)]
under = lambda g: str(g.get("layer", "0")).startswith("-") or g.get("tunnel") or g.get("indoor") == "yes"
foot = [xy(e) for e in O if e["type"] == "way" and tag(e).get("highway") in ("footway", "path", "cycleway", "steps", "pedestrian", "living_street", "service") and not under(tag(e))]

pave = mask == 2; road = mask == 1; hard = mask == 0
plaza, sett, yard = A[..., 1] > 70, (B[..., 2] > 70) & (A[..., 0] < 128), C[..., 2] > 70
pt = T["points"]; busy = [p for k in ("bench", "bin", "phone", "post", "stand", "stop", "signal", "cabinet", "statue", "lamp", "bollard") for p in pt[k]]
dRoad, dHard, dFoot = dist(road), dist(hard), dist(strokes(foot+[flat(w) for w in T["ways"]]+[flat(r) for r in T["rails"]])); dStop = dist(dots(pt["stop"]+pt["stand"])); dShop = dist(dots([(s[0]+s[2]*2, s[1]+s[3]*2) for s in T["shops"]]+[(0, 0)])); dBusy = dist(dots(busy)); dRail = dist(strokes([flat(r) for r in T["rails"]]))
dPlaza = dist(plaza | sett | yard)
edge = np.zeros_like(pave); edge[8:-8, 8:-8] = 1
free = pave & edge & (dRoad > 3.4) & (dHard > 2.6) & (dFoot > 1.5) & (dStop > 4) & (dShop > 5) & (dBusy > .9) & (dPlaza > 1.5) & (dRail > 3)
r = 2.5; core = dist(~free) > r; lawn = (dist(core) <= r) & free          # round corners, no slivers

def pieces(m, least):
    """Drops patches under least square metres."""
    h, w = m.shape; seen = ~m; out = np.zeros_like(m); got = []
    for s in np.flatnonzero(m):
        i, j = divmod(int(s), w)
        if seen[i, j]: continue
        q = [(i, j)]; seen[i, j] = True
        for a, b in q:
            for c, d in ((a+1, b), (a-1, b), (a, b+1), (a, b-1)):
                if 0 <= c < h and 0 <= d < w and not seen[c, d]: seen[c, d] = True; q.append((c, d))
        if len(q)/4 >= least: k = np.array(q); out[k[:, 0], k[:, 1]] = True; got.append(len(q)//4)
    return out, got
lawn, sizes = pieces(lawn, 160); print("lawns", len(sizes), "m2", sum(sizes), "largest", sorted(sizes)[-8:])

# beds: long planted strips on wide pavements, in line with the kerb, and along the edges of the lawns
dLawn = dist(lawn); depth = dist(~lawn); trees = [list(t) for t in pt["trees"]]; new, beds = [], []
class Near:
    def __init__(s, ps, c=8): s.c, s.g = c, {}; [s.add(*p[:2]) for p in ps]
    def add(s, x, z): s.g.setdefault((int(x//s.c), int(z//s.c)), []).append((x, z))
    def clear(s, x, z, r):
        n = int(r//s.c)+1; a, b = int(x//s.c), int(z//s.c)
        return all(math.hypot(x-p, z-q) > r for i in range(a-n, a+n+1) for j in range(b-n, b+n+1) for p, q in s.g.get((i, j), ()))
TN, LN, BN = Near(trees), Near(pt["lamp"]+pt["signal"]+pt["stop"]+pt["phone"]+pt["post"]), Near([])
def tree(x, z, h, gap):
    if TN.clear(x, z, gap) and LN.clear(x, z, 3.2) and at(dHard, x, z) > 2.6: TN.add(x, z); new.append([round(x, 2), round(z, 2), round(h, 2)]); return True
leafy = lambda q: math.sin(q[0]*.021+1.7*math.sin(q[1]*.013))+math.cos(q[1]*.019+.6) > .25       # some streets are planted, some are not
for L in T["kerb"]:
    p = np.array(flat(L)); run = 0.; next_ = rng.uniform(4, 14)
    for a, b in zip(p[:-1], p[1:]):
        l = float(np.hypot(*(b-a)))
        if l < .05: continue
        u = (b-a)/l
        while next_ < run+l:
            m = a+u*(next_-run); n = np.array([-u[1], u[0]]); next_ += 1.5
            if at(mask, *(m+n*1.2)) != 2: n = -n
            q = m+n*1.45
            if at(mask, *q) != 2 or at(dRoad, *q) < .9: continue
            deep = 0
            while deep < 9 and at(mask, *(m+n*(1.5+deep))) in (2, 3) : deep += .5       # how wide the pavement is here
            if not leafy(q) or deep < 3.6 or at(dPlaza, *q) < 1 or at(dRail, *q) < 3.4 or at(dStop, *q) < 9 or at(dFoot, *q) < .5: continue
            if deep >= 4.4 and at(dBusy, *q) > 3.6 and BN.clear(*q, 17) and rng.random() < .5 and all(at(mask, *(q+u*t)) == 2 and at(dRoad, *(q+u*t)) > .7 and at(dBusy, *(q+u*t)) > 1.3 and at(dFoot, *(q+u*t)) > 1.6 for t in (-3.2, -1.6, 1.6, 3.2)):
                BN.add(*q); beds.append([round(float(q[0]+n[0]*.25), 2), round(float(q[1]+n[1]*.25), 2), round(math.atan2(-u[1], u[0]), 3), 5.4, 1.3]); next_ += 4; continue
            if BN.clear(*q, 5.) and tree(*map(float, q), rng.uniform(7, 11) if deep < 5 else rng.uniform(9, 14.5), 12): next_ += 6
        run += l
kerbside = len(new); js = np.argwhere(depth > 1.3); rng.shuffle(js)
for i, j in js[:40000]:
    d = depth[i, j]; tree(j/2+X0+.25, i/2+Z0+.25, float(rng.uniform(8, 17) if d > 3 else rng.uniform(5, 10)), 13 if d < 3 else 15)
print("new trees", len(new), "by the kerb", kerbside, "beds", len(beds))

# building sites: the map's construction land. For each: where a crane, the rising concrete frame, the cabins and the heaps can stand, clear of walls, paths and roads
ys, got = pieces(yard & (mask == 2), 500); dy = dist(~ys, 40); seen = ~ys; sites = []; used = Near([])
def spot(i0, j0, need, box):
    """Deepest place still free with need metres round it."""
    q = np.where(ys[box], dy[box], 0); ij = np.argwhere(q >= need)
    for i, j in ij[np.argsort(-q[tuple(ij.T)], kind="stable")][::7]:
        x, z = (j+box[1].start)/2+X0, (i+box[0].start)/2+Z0
        if used.clear(x, z, need+taken_r(x, z)): return round(x, 1), round(z, 1), round(float(q[i, j]), 1)
R_ = []
def taken_r(x, z): return max([r for a, b, r in R_ if math.hypot(a-x, b-z) < r+16] or [0])
for s in np.argwhere(ys)[::400]:
    if seen[tuple(s)]: continue
    todo = [tuple(s)]; seen[tuple(s)] = True
    for a, b in todo:
        for c, d in ((a+1, b), (a-1, b), (a, b+1), (a, b-1)):
            if 0 <= c < H*2 and 0 <= d < W*2 and not seen[c, d]: seen[c, d] = True; todo.append((c, d))
    k = np.array(todo); box = (slice(k[:, 0].min(), k[:, 0].max()+1), slice(k[:, 1].min(), k[:, 1].max()+1)); area = len(k)/4; site = dict(area=round(area), things=[])
    c = np.cov((k-k.mean(0)).T); w, v = np.linalg.eigh(c); u = v[:, 1]; site["yaw"] = round(math.atan2(-u[0], u[1]), 3)
    for kind, need, n in (("frame", 15, 1+(area > 9000)), ("frame", 10, 0 if any(t[0] == "frame" for t in site["things"]) else 1), ("crane", 4, 1+(area > 5000)), ("cabins", 5, 1), ("heap", 4.5, min(6, int(area/900))), ("skip", 2.5, 2), ("digger", 4, 1+(area > 4000)), ("stack", 2.6, min(14, 1+int(area/600)))):
        if kind == "frame" and need == 10 and any(t[0] == "frame" for t in site["things"]): continue
        for _ in range(n):
            p = spot(0, 0, need, box)
            if not p: break
            used.add(*p[:2]); r = min(p[2], 17) if kind == "frame" else need; R_.append((p[0], p[1], r)); site["things"].append([kind, *p[:2], round(r, 1)])
    if site["things"]: sites.append(site)
json.dump(sites, open(OUT/"sites.json", "w"), separators=(",", ":")); print("sites", [(s["area"], [t[0] for t in s["things"]]) for s in sites])

# lane arrows behind the stop lines at signals: a shaft and a head made of short strokes of paint
paint = list(T["paint"]); dash = np.array([p[2][:2] for p in paint if p[1] == .13]); drawn_ = 0
for _, w, l in T["paint"]:
    if w != .28: continue
    p = np.array(flat(l)); a, b = p[0], p[-1]; L = float(np.hypot(*(b-a)))
    if L < 2.4: continue
    u = (b-a)/L; m = (a+b)/2; n = np.array([-u[1], u[0]]); q = dash[np.hypot(*(dash-m).T) < 9]
    if len(q) < 3: continue
    if (q.mean(0)-m)@n < 0: n = -n                 # n points over the crossing
    k = max(1, round(L/3.3))
    for i in range(k):
        c0 = a+(b-a)*(i+.5)/k
        for back in (7, 24):
            c = c0-n*back
            if any(at(mask, *(c+n*f+u*g)) != 1 or at(dRoad, *(c+n*f+u*g)) > 0 for f in (-2, 0, 2) for g in (-.9, 0, .9)): continue
            S = lambda o, f, t, wd: paint.append([0, wd, [round(float(v), 2) for v in (*(c+u*o+n*f), *(c+u*o+n*t))]])
            S(0, -1.9, .5, .16)
            for j in range(-3, 4): S(j*.12, .4, 1.9-abs(j)*.42, .125)
            drawn_ += 1
T["paint"] = paint; print("lane arrows", drawn_)

# write: the lawn's soft edge goes into the picture, trunks and beds into the riding map
soft = lawn.astype('f4')
for ax in (0, 1, 0, 1): soft = sum(np.roll(soft, k, ax) for k in range(-1, 2))/3        # a smooth edge: the shader finds the line where it passes a half
near = dist(lawn, 4) < 2; A2 = A.copy(); A2[..., 2] = np.where(near, np.maximum(A[..., 2], (soft*255).astype("u1")), A[..., 2])
Image.fromarray(A2).save(OUT/"ground-a.webp", lossless=True, quality=80, method=4)
m2 = np.where(lawn, 3, mask).astype("u1"); im = Image.fromarray(m2); d = ImageDraw.Draw(im)
for x, z, *_ in new: a, b = px(x, z); d.ellipse((a-.6, b-.6, a+.6, b+.6), fill=0)
for x, z, y, L, w in beds:
    c, s = math.cos(y), -math.sin(y); d.polygon([px(x+c*p*L/2-s*q*w/2, z+s*p*L/2+c*q*w/2) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))], fill=0)
for q in sites:
    for kind, x, z, r in q["things"]: r = r if kind == "frame" else {"crane": 2.6, "cabins": 4, "heap": 3, "skip": 1.6, "digger": 2.2, "stack": 1.7}[kind]; d.ellipse((*px(x-r, z-r), *px(x+r, z+r)), fill=0)
im.save(OUT/"mask.png", optimize=True)
T["points"]["trees"] = trees+new; json.dump(T, open(OUT/"things.json", "w"), separators=(",", ":")); json.dump(beds, open(OUT/"beds.json", "w"), separators=(",", ":"))
