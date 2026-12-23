"""Which real building is each block? Joins data/osm/map.json to public/world/buildings.json and writes src/identity.json. Needs only numpy.
src/brum.js turns those facts into a look. Run it again after a bake:  python pipeline/identity.py [--list]"""
import json, math, re, sys, pathlib, numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from area import *
def bng(lat, lon):
    """WGS84 -> British National Grid: Helmert shift then Airy transverse Mercator. Good to about 3 m here; the rest is fitted below."""
    a, b = 6378137., 6356752.3142; f, l = np.radians(lat), np.radians(lon); e2 = 1-b*b/a/a; v = a/np.sqrt(1-e2*np.sin(f)**2)
    x, y, z = v*np.cos(f)*np.cos(l), v*np.cos(f)*np.sin(l), v*(1-e2)*np.sin(f); s = 20.4894e-6; r = lambda q: math.radians(q/3600); rx, ry, rz = r(-.1502), r(-.2470), r(-.8421)
    x, y, z = -446.448+(1+s)*x-rz*y+ry*z, 125.157+rz*x+(1+s)*y-rx*z, -542.060-ry*x+rx*y+(1+s)*z
    a, b = 6377563.396, 6356256.909; e2 = 1-b*b/a/a; p = np.hypot(x, y); f = np.arctan2(z, p*(1-e2))
    for _ in range(6): f = np.arctan2(z+e2*a/np.sqrt(1-e2*np.sin(f)**2)*np.sin(f), p)
    l = np.arctan2(y, x); F0 = .9996012717; f0, l0 = math.radians(49), math.radians(-2); n = (a-b)/(a+b); S, C, T = np.sin(f), np.cos(f), np.tan(f)
    v = a*F0/np.sqrt(1-e2*S*S); rho = a*F0*(1-e2)*(1-e2*S*S)**-1.5; h2 = v/rho-1; d, u = f-f0, f+f0
    M = b*F0*((1+n+1.25*n**2+1.25*n**3)*d-(3*n+3*n**2+21/8*n**3)*np.sin(d)*np.cos(u)+(15/8*n**2+15/8*n**3)*np.sin(2*d)*np.cos(2*u)-35/24*n**3*np.sin(3*d)*np.cos(3*u)); q = l-l0
    N = M-100000+v/2*S*C*q**2+v/24*S*C**3*(5-T**2+9*h2)*q**4; E = 400000+v*C*q+v/6*C**3*(v/rho-T**2)*q**3
    return E-ORIGIN[0], ORIGIN[1]-N
def ring(g): x, z = bng(np.array([p["lat"] for p in g]), np.array([p["lon"] for p in g])); return np.stack([x, z], 1)
def inside(P, q):
    A, B = P, np.roll(P, -1, 0); c = (A[:, 1] > q[1]) != (B[:, 1] > q[1]); A, B = A[c], B[c]; return bool((q[0] < A[:, 0]+(q[1]-A[:, 1])/(B[:, 1]-A[:, 1])*(B[:, 0]-A[:, 0])).sum() % 2)
def area(P): x, z = P.T; return abs((x*np.roll(z, -1)-np.roll(x, -1)*z).sum())/2
def spots(b):
    """A few points well inside a block."""
    P = np.array(b["p"]).reshape(-1, 2); R = []; o = 0
    for n in b["n"]: R.append(P[o:o+n]); o += n
    lo, hi = R[0].min(0), R[0].max(0); q = [(lo[0]+(hi[0]-lo[0])*(i+.5)/7, lo[1]+(hi[1]-lo[1])*(j+.5)/7) for i in range(7) for j in range(7)]
    return [p for p in q if inside(R[0], p) and not any(inside(h, p) for h in R[1:])] or [tuple(R[0].mean(0))], R[0]
D = json.load(open("data/osm/map.json", encoding="utf8"))["elements"]; B = json.load(open("public/world/buildings.json")); O = []
for e in D:
    g = e.get("tags", {})
    if g.get("building") in (None, "no", "roof", "canopy") and "building:part" not in g: continue
    L = [e["geometry"]] if e["type"] == "way" else [m["geometry"] for m in e.get("members", []) if m.get("geometry") and m["role"] != "inner"]
    if e["type"] == "relation" and len(L) > 1:                    # outer ways of a multipolygon: chain them
        key = lambda p: (p["lat"], p["lon"]); rs = []; L = [list(l) for l in L]
        while L:
            r = L.pop(0)
            while key(r[0]) != key(r[-1]):
                k = next((i for i, l in enumerate(L) if key(r[-1]) in (key(l[0]), key(l[-1]))), None)
                if k is None: break
                l = L.pop(k); r += (l if key(l[0]) == key(r[-1]) else l[::-1])[1:]
            rs.append(r)
        L = rs
    for l in L:
        if len(l) > 3: P = ring(l); O.append((e, g, P, area(P)))
# the last few metres: median shift between corners that belong together
C = np.concatenate([o[2] for o in O]); K = np.concatenate([np.array(b["p"]).reshape(-1, 2) for b in B if not b.get("k")]); S = np.zeros(2)
for reach in (8, 3, 1.2):
    d = []
    for c in K[::7]:
        v = C+S-c; r = np.hypot(*v.T); i = r.argmin()
        if r[i] < reach: d.append(v[i])
    S -= np.median(np.array(d), 0)
num = lambda s: float(m.group()) if (m := re.search(r"\d+(\.\d+)?", str(s or ""))) else 0
out = []; streets = [""]; box = [(o[2]+S).min(0).tolist()+(o[2]+S).max(0).tolist() for o in O]
for i, b in enumerate(B):
    q, R = spots(b); best = None
    for o, (x0, z0, x1, z1) in zip(O, box):
        k = sum(x0 < x < x1 and z0 < z < z1 and inside(o[2]+S, (x, z)) for x, z in q)
        if k and (best is None or (k > best[0]*1.15 or k > best[0]*.85 and o[3] < best[1][3])): best = (k, o)
    if not best: out.append(0); continue
    e, g, _, a = best[1]; y = re.search(r"1[5-9]\d\d|20\d\d", g.get("start_date", "")); listed = any(g.get(k) for k in ("listed_status", "heritage", "HE_ref")) or g.get("building") == "heritage"
    k = g.get("building"); use = 1 if k in ("apartments", "residential", "house", "terrace") or "building:flats" in g else 2 if k in ("church", "cathedral", "chapel") or g.get("amenity") == "place_of_worship" else 3 if k in ("industrial", "factory", "warehouse") else 0; st = g.get("addr:street", "").split(";")[0]
    if st not in streets: streets.append(st)
    out.append([e["id"], int(y.group()) if y else 0, int(listed), int(num(g.get("building:levels"))), num(g.get("height")), use, streets.index(st)]); b["_"] = (g, a, best[0]/len(q))
json.dump(dict(streets=streets, of=out), open("src/identity.json", "w"), separators=(",", ":")); print("shift", S.round(2), "blocks", len(B), "without a building", out.count(0), "dated", sum(bool(o and o[1]) for o in out), "listed", sum(bool(o and o[2]) for o in out))
if "--list" in sys.argv:
    M = json.load(open("public/world/meta.json"))["styles"]
    for i, (b, o) in enumerate(zip(B, out)):
        if b.get("k"): continue
        P = np.array(b["p"]).reshape(-1, 2)[:b["n"][0]]; c = P.mean(0); top = max([q["y1"] for q, u in zip(B, out) if u and o and u[0] == o[0]] or [b["y1"]]); g = b.get("_", ({}, 0, 0))[0]
        print(i, o and o[0], g.get("name", "-")[:34], "|", g.get("addr:street", "")[:22], g.get("addr:housenumber", ""), "|", g.get("building", ""), o and o[1:], M[b["s"]], f"({c[0]:.0f},{c[1]:.0f}) {area(P):.0f}m2 h{b['y1']-b['g']:.0f} top{top-b['g']:.0f}", sep=" ")
