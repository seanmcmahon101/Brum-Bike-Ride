"""The blocks that Overpass would not give -> data/north/osm/<n>.json from Geofabrik's daily file of the West Midlands (OpenStreetMap, ODbL), in the same shape as an Overpass answer with `out geom`. Reads the PBF format itself: numpy and zlib only."""
import json, struct, sys, zlib, pathlib, numpy as np
from north_area import *
SRC = sys.argv[1]; out = pathlib.Path("data/north/osm"); left = [b for b in {(i//4, j//4) for i, j in tiles()} if not (out/f"{b[0]}_{b[1]}.json").exists()] if len(sys.argv) < 3 else [tuple(map(int, a.split(","))) for a in sys.argv[2:]]; print("blocks", left)
def var(b, i):
    r = s = 0
    while True:
        c = b[i]; i += 1; r |= (c & 127) << s; s += 7
        if c < 128: return r, i
def fields(b):
    i, n = 0, len(b)
    while i < n:
        k, i = var(b, i); w = k & 7
        if w == 0: v, i = var(b, i)
        elif w == 2: l, i = var(b, i); v = b[i:i+l]; i += l
        elif w == 1: v = b[i:i+8]; i += 8
        else: v = b[i:i+4]; i += 4
        yield k >> 3, v
def packed(b, signed=False):
    """a run of varints, all at once"""
    if not len(b): return np.zeros(0, "i8")
    a = np.frombuffer(b, "u1"); end = np.flatnonzero(a < 128); start = np.concatenate([[0], end[:-1]+1]); sh = np.arange(len(a))-np.repeat(start, end-start+1); v = np.add.reduceat((a & 127).astype("u8") << (7*sh).astype("u8"), start)
    return ((v >> np.uint64(1)).astype("i8") ^ -(v & np.uint64(1)).astype("i8")) if signed else v.astype("i8")
def blocks():
    with open(SRC, "rb") as f:
        while (h := f.read(4)):
            head = dict(fields(f.read(struct.unpack(">I", h)[0]))); blob = dict(fields(f.read(head[3])))
            if head[1] == b"OSMData": yield zlib.decompress(blob[3]) if 3 in blob else blob[1]
KEYS = dict(w={"building", "building:part", "highway", "railway", "waterway", "natural", "leisure", "landuse", "barrier", "amenity", "shop", "man_made", "bridge"}, n={"natural", "leisure", "landuse", "highway", "amenity", "shop", "man_made", "barrier", "power", "addr:housenumber"}, r={"building", "natural", "leisure", "landuse"})
want = lambda t, k: any(q in t for q in KEYS[k]) or t.get("place") == "square" or k == "r" and "highway" in t and t.get("type") == "multipolygon"
P, ids, lats, lons, tagged, ways, rels = [], [], [], [], [], {}, {}
for raw in blocks():
    B = list(fields(raw)); S = [v for k, v in fields(next(v for k, v in B if k == 1)) if k == 1]; o = {k: v for k, v in B if k in (17, 19, 20)}; g, la0, lo0 = o.get(17, 100), o.get(19, 0), o.get(20, 0); tx = lambda i: S[i].decode("utf8")
    for k, grp in B:
        if k != 2: continue
        for n, v in fields(grp):
            if n == 2:                                                    # dense nodes
                d = dict(fields(v)); i = np.cumsum(packed(d[1], True)); la = (la0+g*np.cumsum(packed(d[8], True)))*1e-9; lo = (lo0+g*np.cumsum(packed(d[9], True)))*1e-9; ids.append(i); lats.append(la); lons.append(lo)
                if 10 in d:
                    kv = packed(d[10]).tolist(); p = q = 0
                    while p < len(kv):
                        if kv[p] == 0: q += 1; p += 1; continue
                        t = {}
                        while kv[p]: t[tx(kv[p])] = tx(kv[p+1]); p += 2
                        if want(t, "n"): tagged.append(dict(type="node", id=int(i[q]), lat=round(float(la[q]), 7), lon=round(float(lo[q]), 7), tags=t))
                        q += 1; p += 1
            elif n == 3: d = dict(fields(v)); ways[d[1]] = (np.cumsum(packed(d.get(8, b""), True)), {tx(a): tx(b) for a, b in zip(packed(d.get(2, b"")).tolist(), packed(d.get(3, b"")).tolist())})
            elif n == 4:
                d = dict(fields(v)); t = {tx(a): tx(b) for a, b in zip(packed(d.get(2, b"")).tolist(), packed(d.get(3, b"")).tolist())}
                if want(t, "r"): rels[d[1]] = (t, [tx(a) for a in packed(d.get(8, b"")).tolist()], np.cumsum(packed(d.get(9, b""), True)).tolist(), packed(d.get(10, b"")).tolist())
ids, lats, lons = map(np.concatenate, (ids, lats, lons)); o = np.argsort(ids); ids, lats, lons = ids[o], lats[o], lons[o]; print(len(ids), "nodes", len(ways), "ways", len(rels), "relations", flush=True)
def geom(refs): k = np.clip(np.searchsorted(ids, refs), 0, len(ids)-1); k = k[ids[k] == refs]; return lats[k], lons[k]
shape = lambda g: [dict(lat=round(float(a), 7), lon=round(float(b), 7)) for a, b in zip(*g)]
boxes = {}
for b in left:
    x0, z0 = -720+b[0]*960-40, -600+b[1]*960-40; c = [to_deg.transform(ORIGIN[0]+x, ORIGIN[1]-z) for x in (x0, x0+1040) for z in (z0, z0+1040)]; boxes[b] = (min(p[1] for p in c), min(p[0] for p in c), max(p[1] for p in c), max(p[0] for p in c))
hit = lambda g, q: len(g[0]) and bool(((g[0] >= q[0]) & (g[0] <= q[2]) & (g[1] >= q[1]) & (g[1] <= q[3])).any()); got = {b: [] for b in left}
for e in tagged:
    for b, q in boxes.items():
        if q[0] <= e["lat"] <= q[2] and q[1] <= e["lon"] <= q[3]: got[b].append(e)
big = (min(q[0] for q in boxes.values()), min(q[1] for q in boxes.values()), max(q[2] for q in boxes.values()), max(q[3] for q in boxes.values())); G = {}
def of(i):
    if i not in G: G[i] = geom(ways[i][0]) if i in ways else (np.zeros(0), np.zeros(0))
    return G[i]
for i, (r, t) in ways.items():
    if not want(t, "w"): continue
    g = geom(r)
    if hit(g, big):
        for b, q in boxes.items():
            if hit(g, q): got[b].append(dict(type="way", id=i, tags=t, geometry=shape(g)))
for i, (t, roles, m, ty) in rels.items():
    m = [(a, r) for a, r, y in zip(m, roles, ty) if y == 1]; near = [b for b, q in boxes.items() if any(hit(of(a), q) for a, _ in m)]
    if near: e = dict(type="relation", id=i, tags=t, members=[dict(type="way", ref=a, role=r, geometry=shape(of(a))) for a, r in m]); [got[b].append(e) for b in near]
for b, l in got.items(): (pathlib.Path(sys.argv[0]).parent.parent/out/f"{b[0]}_{b[1]}.json").write_text(json.dumps(dict(elements=l)), encoding="utf-8") if len(sys.argv) < 3 else pathlib.Path(f"data/north/part/check_{b[0]}_{b[1]}.json").write_text(json.dumps(dict(elements=l)), encoding="utf-8"); print(b, len(l), "things")
