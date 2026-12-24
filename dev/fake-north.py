"""Invented tiles in the format of dev/NORTH-DATA.md, to test the streaming without the real data: .venv/Scripts/python dev/fake-north.py  ->  public/north-fake/  (choose it with ?north=fake)
Forty tiles north of the centre and twelve round (5200, -9200): hills, a bent grid of streets, houses with plots, a parade, a church, towers, sheds, a wood and a pond."""
import gzip, io, json, math, pathlib, struct, time, zlib, numpy as np, shapely, mapbox_earcut as earcut
from shapely import Polygon, LineString, Point, STRtree, box
from shapely.ops import unary_union
from PIL import Image, ImageDraw
T0 = time.time(); say = lambda *a: print(f"{time.time()-T0:5.1f}s", *a, flush=True)
OUT = pathlib.Path("public/north-fake"); (OUT/"t").mkdir(parents=True, exist_ok=True)
T, X0, Z0 = 240, -720, -600
TILES = [(i, j) for j in range(-10, 0) for i in range(2, 6)] + [(i, j) for j in range(-37, -34) for i in range(23, 27)]
rnd = lambda *k: zlib.crc32(repr(k).encode())/2**32
polys = lambda g: [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > .05] if not g.is_empty else []

# ---- heights: rolling hills that meet the centre at its edge
C = np.frombuffer(gzip.decompress(open("public/world/height.binz", "rb").read()), "u2").reshape(401, 481)/500
def centre(x, z):
    a = np.clip((x-X0)/3, 0, 480-1e-6); b = np.clip((z-Z0)/3, 0, 400-1e-6); i = a.astype(int); j = b.astype(int); u = a-i; v = b-j; p, q, r, s = C[j, i], C[j, i+1], C[j+1, i], C[j+1, i+1]
    return np.where(u > v, p+u*(q-p)+v*(s-q), p+v*(r-p)+u*(s-r))
def height(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float); d = np.hypot(np.maximum(np.maximum(X0-x, 0), x-720), np.maximum(np.maximum(Z0-z, 0), z-600)); t = np.clip(d/520, 0, 1); s = t*t*(3-2*t)
    return centre(x, z)*(1-s) + s*(14+9*np.sin(x/330+.6)+8*np.sin(z/290+1)+2*np.sin((x+z)/97)-13*np.exp(-((z+1700)/300)**2)+12*np.clip(-z/9000, 0, 1))

# ---- streets
LAND = unary_union([box(X0+i*T, Z0+j*T, X0+i*T+T, Z0+j*T+T) for i, j in TILES]); streets = []      # [name, class, width, line]
def add(name, c, w, pts):
    for l in shapely.get_parts(LineString(pts).intersection(LAND.buffer(30))):
        if l.geom_type == "LineString" and l.length > 12: streets.append([name, c, w, l])
row = np.array(Image.open("public/world/mask.png"))[5] == 1; e = np.flatnonzero(np.diff(np.r_[0, row.astype(int), 0])); doors = [((a+b)/4+X0, (b-a)/2) for a, b in zip(e[::2], e[1::2]) if b-a > 8]       # where the centre's roads reach its edge
across = lambda m, x: 150*m + 12*math.sin(x/130+m*2)
for k in range(-3, 48):
    main = k in (2, 39)
    for zs in (range(-3100, -735, 12), range(-9600, -8600, 12)): add(f"Avenue {k}", 4 if main else 1, 9.4 if main else 6.2, [(130*k+14*math.sin(z/140+k), z) for z in zs])
for m in range(-64, -4): add(f"Street {-m}", 2 if m % 4 == 0 else 1, 7.4 if m % 4 == 0 else 6, [(x, across(m, x)) for x in range(-400, 6200, 12)])
for x, w in doors:
    if -230 < x < 710: add("Link", 2, min(max(w, 5), 10), [(x, -599), (x, across(-5, x))])
gate = min((d[0] for d in doors if -230 < d[0] < 710), key=lambda x: abs(x-260)); way = [(gate, -598), (gate, across(-5, gate)+4)]+[(x, across(-5, x)) for x in np.linspace(gate, 260+14*math.sin(-750/140+2), 5)[1:]]+[(260+14*math.sin(z/140+2), z) for z in range(-765, -2985, -15)]      # the ride: out by a real road, then up Avenue 2
names = sorted({s[0] for s in streets}); lines = [s[3] for s in streets]
road = unary_union([s[3].buffer(s[2]/2) for s in streets]).buffer(2.4).buffer(-4.4).buffer(2).simplify(.06); shapely.prepare(road); say(len(streets), "streets;", len(doors), "roads leave the centre:", [round(d[0]) for d in doors])
steep = max(float(np.max(np.abs(np.diff(height(p[:, 0], p[:, 1]))/3))) for l in lines if len(p := np.array([l.interpolate(t).coords[0] for t in np.arange(0, l.length, 3)])) > 1); say(f"steepest street {steep*100:.1f} %")

# ---- what stands along them
solid, houses, big, plots, things, trees = [], [], [], [], {k: [] for k in ("lamp", "stop", "bin", "post", "car", "sign", "bench", "cabinet")}, []; grid = {}
def fits(p, gap=.4):
    b = p.bounds; cells = [(a, c) for a in range(int(b[0]//30), int(b[2]//30)+1) for c in range(int(b[1]//30), int(b[3]//30)+1)]
    if road.distance(p) < 1.7 or not LAND.contains(p) or any(p.distance(q) < gap-1e-3 for c in cells for q in grid.get(c, ())): return False
    for c in cells: grid.setdefault(c, []).append(p)
    solid.append(p); return True
KIND = dict(semi=(13.6, 9), terrace=(5.2, 9.5), detached=(11, 9.6), bungalow=(12, 9), maisonette=(16, 9)); pond = Point(300, -1700).buffer(26); wood = Polygon([(130, -2120), (240, -2140), (262, -2030), (150, -2010)])
def rect(x, z, yaw, w, d): u, v = (math.cos(yaw), -math.sin(yaw)), (math.sin(yaw), math.cos(yaw)); return Polygon([(x+u[0]*a+v[0]*b, z+u[1]*a+v[1]*b) for a, b in ((-w/2, d/2), (w/2, d/2), (w/2, -d/2), (-w/2, -d/2))])
for q, (name, c, w, l) in enumerate(streets):
    for side in (-1, 1):
        mode = "shop" if c == 4 and rnd(q, side) < .8 else ["semi", "terrace", "semi", "detached", "bungalow", "maisonette"][int(rnd(name, side, "k")*6)]; age = ["vic", "inter", "post", "new"][int(rnd(name, "a")*4)]; t, n = 9., 0; tight = mode in ("terrace", "shop")
        while t < l.length-9:
            wd, d = (6.4, 12) if mode == "shop" else KIND[mode]; wd *= 1 if tight else .92+.16*rnd(q, side, n); f = 3.6 if mode == "shop" else 4.7 if mode == "terrace" else 8.2+2*rnd(q, side, n, "f"); a, b = l.interpolate(t+wd/2-.5), l.interpolate(t+wd/2+.5); o = (-(b.y-a.y)*side, (b.x-a.x)*side)      # outwards from the road
            mx, mz = (a.x+b.x)/2, (a.y+b.y)/2; far = w/2+f+d/2; x, z = mx+o[0]*far, mz+o[1]*far; yaw = math.atan2(-o[0], -o[1]); p = rect(x, z, yaw, wd-.02, d); s = int(rnd(q, side, n, "s")*65535)
            if p.intersects(pond) or p.intersects(wood) or not fits(p, 0 if tight else .9): t += 4; n += 1; continue
            if mode == "shop": big.append((x, z, dict(k="shop", p=[v for xy in list(p.exterior.coords)[:-1] for v in xy], e=6.4, r=9.2, fl=2, age=age, front=[0], s=s)))
            else:
                e_, r_ = (2.7, 5.8) if mode == "bungalow" else (5.4, 8.6); houses.append([mode, x, z, yaw, wd, d, e_, r_, age, 2 if tight else 0, names.index(name), n, s])
                g = w/2+2; plots.append([mx+o[0]*g, mz+o[1]*g, yaw, wd+(0 if tight else 2.6), f-2, age, mode, s])
                if s % 3 == 0: trees.append([x+o[0]*(d/2+9), z+o[1]*(d/2+9), 5+7*rnd(s), ['', 'lime', 'silver birch', 'cherry'][s % 4], s])
            t += wd if tight else wd+2.6; n += 1
        for t in np.arange(12+13*(side > 0), l.length-8, 27):
            a, b = l.interpolate(t-.5), l.interpolate(t+.5); o = (-(b.y-a.y)*side, (b.x-a.x)*side); p = (a.x+o[0]*(w/2+.6), a.y+o[1]*(w/2+.6)); yaw = math.atan2(-o[0], -o[1])
            if road.distance(Point(p)) > .3:
                things["lamp"].append([*p, yaw]); r = rnd(q, side, t); k = "bin" if r < .06 else "post" if r < .1 else "cabinet" if r < .2 else "stop" if r < .23 else None
                if k: things[k].append([p[0]+(b.x-a.x)*3, p[1]+(b.y-a.y)*3, yaw])
            if c < 3 and rnd(q, side, t, "c") < .6: things["car"].append([a.x+o[0]*(w/2-1.1), a.y+o[1]*(w/2-1.1), math.atan2(b.x-a.x, b.y-a.y)+(math.pi if side > 0 else 0), rnd(q, t)])
for x, z, k, w, d, e_ in ((60, -1000, "church", 14, 30, 11), (455, -1430, "tower", 20, 18, 46), (560, -1300, "tower", 20, 18, 52), (70, -2480, "works", 40, 26, 7), (460, -2380, "retail", 52, 34, 7), (5230, -9080, "church", 15, 34, 12), (5000, -9330, "school", 46, 16, 8), (5560, -9000, "flats", 34, 14, 12)):
    p = next((p for r in range(0, 60, 6) for a in range(8) if fits(p := rect(x+r*math.cos(a), z+r*math.sin(a), .1, w, d), 1)), None)
    if p: big.append((p.centroid.x, p.centroid.y, dict(k=k, p=[v for xy in list(p.exterior.coords)[:-1] for v in xy], e=e_, r=e_+(0 if k in ("tower", "flats") else 5), fl=max(1, round(e_/2.9)), age="post", front=[0], s=int(rnd(x, z)*65535), name=k.title())))
S = STRtree(solid); L = STRtree(lines); say(len(houses), "houses", len(big), "others", len(trees), "trees")

def pack(head, blobs):
    out = b""; H = {}
    for k, b in blobs.items(): out += b"\0"*(-len(out) % 4); H[k] = [len(out), len(b)]; out += b
    h = json.dumps(head(H), separators=(",", ":")).encode(); h += b" "*(-len(h) % 4); return gzip.compress(struct.pack("<I", len(h))+h+out, 6)
def webp(q, *c): f = io.BytesIO(); Image.merge("RGB", [Image.fromarray(np.clip(x*255+.5, 0, 255).astype("u1")) for x in c]).save(f, "WEBP", **(dict(quality=q) if q else dict(lossless=True)), method=4); return f.getvalue()
def raster(g, x0, z0, pad=0, k=2):
    n = (T+2*pad)*k; im = Image.new("L", (n, n)); d = ImageDraw.Draw(im); m = lambda r: [((x-x0+pad)*k-.5, (z-z0+pad)*k-.5) for x, z in r.coords]
    for p in polys(g):
        d.polygon(m(p.exterior), fill=1)
        for h in p.interiors: d.polygon(m(h), fill=0)
    return np.array(im)
def soft(a, n=1):
    for _ in range(n): p = np.pad(a, 1, mode="edge"); a = (p[:-2, 1:-1]+p[2:, 1:-1]+p[1:-1, :-2]+p[1:-1, 2:]+4*a)/8
    return a

# ---- one tile
def tile(i, j):
    x0, z0 = X0+i*T, Z0+j*T; R = box(x0, z0, x0+T, z0+T); wide = R.buffer(12); fast = road.intersection(wide); sol = unary_union([solid[k] for k in S.query(wide)] or [Polygon()]); V, tri = {}, []
    def vid(x, z, c): return V.setdefault((round((x-x0)*50), round((z-z0)*50), c), len(V))
    a = np.arange(0, T, 3); I, J = map(np.ravel, np.meshgrid(a, a)); x, z = x0+I, z0+J; at = lambda *o: np.stack([np.stack([x+p, z+q], 1) for p, q in o], 1); tt = np.concatenate([at((0, 0), (3, 0), (3, 3), (0, 0)), at((0, 0), (3, 3), (0, 3), (0, 0))]).astype(float); tp = shapely.polygons(tt)
    for cls, geo in ((0, fast.intersection(R)), (1, R.difference(fast).difference(sol.buffer(-.6)))):
        geo = shapely.make_valid(geo); shapely.prepare(geo); full = shapely.covers(geo, tp); part = ~full & shapely.intersects(geo, tp)
        for t in tt[full]: tri.append((vid(*t[0], cls), vid(*t[2], cls), vid(*t[1], cls)))
        for g in shapely.intersection(tp[part], geo):
            for p in polys(g):
                rings = [np.array(r.coords)[:-1] for r in [p.exterior, *p.interiors]]; pts = np.concatenate(rings)
                for a_, b_, d_ in earcut.triangulate_float64(pts, np.cumsum([len(r) for r in rings]).astype("u4")).reshape(-1, 3):
                    A, B, D = pts[a_], pts[b_], pts[d_]; s = (B[0]-A[0])*(D[1]-A[1])-(B[1]-A[1])*(D[0]-A[0])
                    if abs(s) > 1e-4: p1, p2, p3 = vid(*A, cls), vid(*B, cls), vid(*D, cls); tri.append((p1, p3, p2) if s > 0 else (p1, p2, p3))
    v = np.array(list(V)); g = np.arange(0, T+1, 3); h = height(*np.meshgrid(x0+g, z0+g))
    rd, so = raster(fast, x0, z0), raster(sol, x0, z0); pave = raster(fast.buffer(2.1), x0, z0); water = raster(pond, x0, z0) if R.intersects(pond) else rd*0; grass = (1-pave)*(1-so)*(1-water)
    mask = np.where(so > 0, 0, np.where(rd > 0, 1, np.where(water > 0, 5, np.where(pave > 0, 2, 3)))).astype("u1")
    q = np.stack(np.meshgrid(x0+.25+np.arange(0, T, .5), z0+.25+np.arange(0, T, .5)), -1).reshape(-1, 2); pt = shapely.points(q); edge = fast.boundary; sd = np.full(len(q), 2.)
    if not edge.is_empty: shapely.prepare(edge); near = shapely.dwithin(edge, pt, 2.2); sd[near] = shapely.distance(edge, pt[near])
    sd = np.minimum(sd, 2).reshape(480, 480)*np.where(rd > 0, 1, -1); sky = 1-.75*soft(raster(sol, x0, z0, 8).astype(float), 60)[16:-16, 16:-16]; one = np.ones((480, 480)); zero = one*0
    own = lambda x, z: x0 <= x < x0+T and z0 <= z < z0+T; r2 = lambda v: round(float(v), 2); loc = lambda l: [r2(v-(z0 if k % 2 else x0)) for k, v in enumerate(l)]; flat = lambda c: [v for xy in c for v in xy]
    walls = [rect(k[1]-math.sin(k[3])*15, k[2]-math.cos(k[3])*15, k[3], k[4], .2).exterior.coords for k in houses if own(k[1], k[2]) and k[-1] % 2]
    head = lambda H: dict(b=H, houses=[[k[0], r2(k[1]-x0), r2(k[2]-z0), round(k[3], 4), r2(k[4]), *k[5:]] for k in houses if own(k[1], k[2])], big=[{**b, "p": loc(b["p"]), "y": r2(min(height(b["p"][::2], b["p"][1::2])))} for x, z, b in big if own(x, z)],
        plots=[[r2(p[0]-x0), r2(p[1]-z0), round(p[2], 4), r2(p[3]), r2(p[4]), *p[5:]] for p in plots if own(p[0], p[1])], trees=[[r2(t[0]-x0), r2(t[1]-z0), r2(t[2]), *t[3:]] for t in trees if own(t[0], t[1])], woods=[loc(flat(list(p.exterior.coords)[:-1])) for p in polys(wood.intersection(R))],
        things={k: [[r2(t[0]-x0), r2(t[1]-z0), *[round(v, 3) for v in t[2:]]] for t in l if own(t[0], t[1])] for k, l in things.items()}, lines=[["w", *loc(flat(c[2:4]))] for c in walls],
        roads=[[names.index(streets[k][0]), streets[k][1], streets[k][2], 0, loc(flat(l.coords))] for k in L.query(R) for l in shapely.get_parts(lines[k].intersection(R)) if l.geom_type == "LineString" and l.length > 1])
    d = pack(head, dict(h=np.round((h+50)*200).astype("<u2").tobytes(), qx=v[:, 0].astype("<u2").tobytes(), qz=v[:, 1].astype("<u2").tobytes(), cl=v[:, 2].astype("u1").tobytes(), ix=np.array(tri, "<u4").tobytes(), mask=mask.tobytes(), a=webp(0, sd/4+.5, zero, soft(grass.astype(float))), bb=webp(90, sky, one, zero), c=webp(0, zero, soft(water.astype(float)), zero))); (OUT/"t"/f"{i}_{j}.binz").write_bytes(d); return len(d), len(v), len(tri)
size = []
for i, j in TILES: n, v, t = tile(i, j); size.append([i, j, n])
say(len(size), "tiles,", sum(s[2] for s in size)//1024, "KB; the last has", v, "vertices", t, "triangles")

# ---- the wide country: 10 x 14 km
cell, nx, nz, lx, lz = 40, 250, 350, X0-8*T, Z0-44*T; gx, gz = np.meshgrid(lx+cell*np.arange(nx+1), lz+cell*np.arange(nz+1)); H = height(gx, gz); cx, cz = np.meshgrid(lx+cell*(np.arange(nx)+.5), lz+cell*(np.arange(nz)+.5))
f = np.sin(cx/410+1)+np.sin(cz/530)+.8*np.sin((cx-cz)/290); cover = np.select([f > 1.7, f < -1.9, (f > 1.05) & (f < 1.3), np.hypot(cx, cz) < 1700], [0, 3, 2, 5], 1).astype("u1"); cover[f < -2.55] = 4
own = set(TILES) | {(i, j) for i in range(6) for j in range(5)}; ti, tj = np.floor((cx-X0)/T).astype(int), np.floor((cz-Z0)/T).astype(int); cover[np.array([[(a, b) in own for a, b in zip(r, s)] for r, s in zip(ti, tj)])] = 9
h = json.dumps(dict(x0=lx, z0=lz, cell=cell, nx=nx, nz=nz)).encode(); h += b" "*(-len(h) % 4); (OUT/"land.binz").write_bytes(gzip.compress(struct.pack("<I", len(h))+h+np.round((H+50)*200).astype("<u2").tobytes()+cover.tobytes()))
json.dump(dict(tiles=size, streets=[[n, "Fakeley" if "Link" in n else "Testington"] for n in names], spine=[round(v, 1) for x, z in way for v in (x, z)]), open(OUT/"index.json", "w")); say("done")
