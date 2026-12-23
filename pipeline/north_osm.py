"""OpenStreetMap for the north -> data/north/osm/<n>.json, a block of 4 x 4 tiles each (ODbL). Skips what is there."""
import json, sys, time, urllib.request, urllib.parse, pathlib
from north_area import *
blocks = {}
for i, j in tiles(): blocks.setdefault((i//4, j//4), []).append((i, j))
out = pathlib.Path("data/north/osm"); left = [b for b in blocks if not (out/f"{b[0]}_{b[1]}.json").exists()]; print(len(blocks), "blocks,", len(left), "to fetch", flush=True); hosts = ["overpass-api.de", "overpass.private.coffee", "overpass.kumi.systems"]
for turn in range(6):
    for b in list(left):
        x0, z0 = -720+b[0]*960-40, -600+b[1]*960-40; c = [to_deg.transform(ORIGIN[0]+x, ORIGIN[1]-z) for x in (x0, x0+1040) for z in (z0, z0+1040)]
        bb = f"{min(p[1] for p in c):.6f},{min(p[0] for p in c):.6f},{max(p[1] for p in c):.6f},{max(p[0] for p in c):.6f}"
        q = f'[out:json][timeout:60][bbox:{bb}];(way["building"];way["building:part"];relation["building"];way["highway"];relation["highway"]["type"="multipolygon"];way["railway"];way["waterway"];nwr["natural"];nwr["leisure"];nwr["landuse"];nwr["place"="square"];way["barrier"];node["highway"];node["amenity"];node["shop"];way["amenity"];way["shop"];node["man_made"];way["man_made"];node["barrier"];node["power"];way["bridge"];node["addr:housenumber"];);out geom;'
        h = hosts[0]
        try:
            r = urllib.request.Request(f"https://{h}/api/interpreter", urllib.parse.urlencode({"data": q}).encode(), {"User-Agent": "city-slice-builder/1.0"}); s = urllib.request.urlopen(r, timeout=80).read(); d = json.loads(s)
            if d.get("remark") or len(d["elements"]) < 20: raise ValueError(str(d.get("remark"))[:100] + f" {len(d['elements'])}")
            (out/f"{b[0]}_{b[1]}.json").write_bytes(s); left.remove(b); print(b, len(d["elements"]), len(s)//1024, "KB", flush=True); time.sleep(1.5)
        except Exception as x: print(b, h, repr(x)[:110], flush=True); hosts.append(hosts.pop(0)); time.sleep(4+3*turn)
    if not left: break
print("missing", left)
