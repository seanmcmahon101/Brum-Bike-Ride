"""OpenStreetMap for the slice -> data/osm/map.json (ODbL)."""
import json, sys, time, urllib.request, urllib.parse, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from area import *
import pyproj; pyproj.network.set_network_enabled(True)
t = pyproj.Transformer.from_crs(27700, 4326, always_xy=True)
c = [t.transform(e, n) for e in (E0-60, E1+60) for n in (N0-60, N1+60)]
w, e = min(p[0] for p in c), max(p[0] for p in c); s, n = min(p[1] for p in c), max(p[1] for p in c)
bb = f"{s:.6f},{w:.6f},{n:.6f},{e:.6f}"; print("bbox", bb)
q = f'[out:json][timeout:40][bbox:{bb}];(way["building"];way["building:part"];relation["building"];relation["building:part"];way["highway"];relation["highway"]["type"="multipolygon"];way["railway"];way["waterway"];nwr["natural"];nwr["leisure"];nwr["landuse"];nwr["amenity"="fountain"];nwr["place"="square"];way["barrier"];node["highway"];node["amenity"];node["shop"];node["tourism"];node["historic"];node["man_made"];way["man_made"];node["barrier"];node["railway"];way["water"];way["area:highway"];);out body geom;'
out = pathlib.Path("data/osm/map.json")
for i in range(5):
    for h in ("overpass-api.de", "overpass.private.coffee", "overpass.kumi.systems"):
        try:
            r = urllib.request.Request(f"https://{h}/api/interpreter", urllib.parse.urlencode({"data": q}).encode(), {"User-Agent": "city-slice-builder/1.0"})
            d = json.load(urllib.request.urlopen(r, timeout=45))
            if d.get("remark"): print(d["remark"])
            if len(d["elements"]) > 500:
                out.write_text(json.dumps(d), encoding="utf8"); print(h, len(d["elements"])); sys.exit()
        except Exception as x: print(h, repr(x)[:110], flush=True)
    time.sleep(4 * 2**i)
sys.exit("no server answered")
