"""OSM -> src/roads.json, the road graph for traffic.js. Run from the project folder: .venv/Scripts/python -B dev/roads.py
{ n: [x,z,...] nodes, e: [[from, to, width, oneway, lanes, bus, name, [x,z,... between the nodes]]], c: [[x, z, kind]] crossings (1 signals, 2 zebra), names }  all in decimetres"""
import sys, json, collections
sys.path.insert(0, "pipeline"); sys.dont_write_bytecode = True
from common import *
WID = dict(trunk=7.2, trunk_link=4.6, primary=7.5, secondary=7.4, secondary_link=7.4, tertiary=7.4, tertiary_link=7.4, unclassified=6.6, residential=6)   # as in bake.py
def num(s, d=None):
    try: return float(str(s).split(";")[0])
    except ValueError: return d
lay = lambda g: num(g.get("layer"), 0) or 0
under = lambda g: g.get("tunnel") in ("yes", "building_passage") or lay(g) < 0 or g.get("covered") == "yes" or g.get("indoor") == "yes"
D = osm(); ways = []; use = collections.Counter(); at = {}
inside = lambda p: abs(p[0]) < 716 and abs(p[1]) < 596
for e in D:
    g = e.get("tags", {}); k = g.get("highway")
    if e["type"] != "way" or k not in WID or under(g) or g.get("access") in ("private", "no") and g.get("bus") != "yes": continue
    p = xy(e["geometry"]); ids = e["nodes"]; one = g.get("oneway") in ("yes", "-1") or g.get("junction") == "roundabout"
    if g.get("oneway") == "-1": p = p[::-1]; ids = ids[::-1]
    n = num(g.get("lanes")); w = num(g.get("width")) or (n * 3.1 + .7 if n else WID[k] * (.62 if one and k not in ("trunk", "trunk_link") else 1)); w = min(max(w, 3.4), 14)
    busonly = g.get("access") == "no" or g.get("motor_vehicle") in ("no", "permit", "private", "destination")
    ways.append((ids, p, w, one, int(n or (1 if one and w < 6 else 2)), busonly, g.get("name", "")))
    for i, q in zip(ids, p): use[i] += 1; at[i] = q
    use[ids[0]] += 1; use[ids[-1]] += 1
nid, N, E, names = {}, [], [], []
def node(i):
    if i not in nid: nid[i] = len(N) // 2; N.extend(round(v * 10) for v in at[i])
    return nid[i]
for ids, p, w, one, n, bus, name in ways:
    if name not in names: names.append(name)
    run = []
    def flush():
        if len(run) > 1: E.append([node(run[0][0]), node(run[-1][0]), round(w * 10), int(one), n, int(bus), names.index(name), [round(v * 10) for i, q in run[1:-1] for v in q]])
    for i, q in zip(ids, p):
        if not inside(q): flush(); run = []; continue
        run.append((i, q))
        if use[i] > 1 and len(run) > 1: flush(); run = [(i, q)]
    flush()
C = []
for e in D:
    g = e.get("tags", {})
    if e["type"] == "node" and g.get("highway") == "crossing" and e["id"] in at and inside(at[e["id"]]):
        s = g.get("crossing", "") + g.get("crossing:markings", "") + g.get("crossing_ref", ""); C.append([*(round(v * 10) for v in at[e["id"]]), 1 if "signals" in s or g.get("crossing:signals") == "yes" else 2 if "zebra" in s else 0])
json.dump(dict(n=N, e=E, c=[c for c in C if c[2]], names=names), open("src/roads.json", "w", encoding="utf8"), separators=(",", ":"), ensure_ascii=False)
print("nodes", len(N) // 2, "edges", len(E), "crossings", collections.Counter(c[2] for c in C), pathlib.Path("src/roads.json").stat().st_size, "bytes")
