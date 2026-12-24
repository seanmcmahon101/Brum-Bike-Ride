"""OpenStreetMap for the north -> data/north/osm/<n>.json, a block of 4 x 4 tiles each, asked for in quarters and joined (ODbL). Skips what is there."""
import json, sys, time, urllib.request, urllib.parse, pathlib
from north_area import *
blocks = {}
for i, j in tiles(): blocks.setdefault((i//4, j//4), []).append((i, j))
out = pathlib.Path("data/north/osm"); left = [b for b in blocks if not (out/f"{b[0]}_{b[1]}.json").exists()]; print(len(blocks), "blocks,", len(left), "to fetch", flush=True); hosts = ["overpass-api.de", "overpass.private.coffee", "overpass.kumi.systems"]

def ask(b, a, c_, turn):
    f = out.parent/"part"/f"{b[0]}_{b[1]}_{a}{c_}.json"; f.parent.mkdir(exist_ok=True)
    if f.exists(): return True
    x0, z0 = -720+b[0]*960-40+a*520, -600+b[1]*960-40+c_*520; c = [to_deg.transform(ORIGIN[0]+x, ORIGIN[1]-z) for x in (x0, x0+520) for z in (z0, z0+520)]
    bb = f"{min(p[1] for p in c):.6f},{min(p[0] for p in c):.6f},{max(p[1] for p in c):.6f},{max(p[0] for p in c):.6f}"
    q = f'[out:json][timeout:60][bbox:{bb}];(way["building"];way["building:part"];relation["building"];way["highway"];relation["highway"]["type"="multipolygon"];way["railway"];way["waterway"];nwr["natural"];nwr["leisure"];nwr["landuse"];nwr["place"="square"];way["barrier"];node["highway"];node["amenity"];node["shop"];way["amenity"];way["shop"];node["man_made"];way["man_made"];node["barrier"];node["power"];way["bridge"];node["addr:housenumber"];);out geom;'
    try:
        r = urllib.request.Request(f"https://{hosts[0]}/api/interpreter", urllib.parse.urlencode({"data": q}).encode(), {"User-Agent": "city-slice-builder/1.0"}); s = urllib.request.urlopen(r, timeout=80).read(); d = json.loads(s)
        if d.get("remark") or not d["elements"]: raise ValueError(str(d.get("remark"))[:100])
        f.write_bytes(s); print(b, a, c_, len(s)//1024, "KB", flush=True); time.sleep(2); return True
    except Exception as x: print(b, a, c_, hosts[0], repr(x)[:110], flush=True); hosts.append(hosts.pop(0)); time.sleep(5+5*turn); return False
for turn in range(8):
    for b in list(left):
        if all([ask(b, a, c, turn) for a in (0, 1) for c in (0, 1)]):
            seen = {}
            for a in (0, 1):
                for c in (0, 1):
                    for e in json.loads((out.parent/"part"/f"{b[0]}_{b[1]}_{a}{c}.json").read_bytes())["elements"]: seen[e["type"], e["id"]] = e
            (out/f"{b[0]}_{b[1]}.json").write_text(json.dumps({"elements": list(seen.values())}), encoding="utf-8"); left.remove(b); print(b, "joined", len(seen), flush=True)
    if not left: break
print("missing", left)
