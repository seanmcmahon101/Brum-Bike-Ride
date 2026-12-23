import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent))
from common import *
from collections import Counter
d=osm()
G=lidar("ground"); D=lidar("last")
for e in d:
    g=e.get("tags",{}); c=None
    if e["type"]=="way" and "geometry" in e: c=np.mean(xy(e["geometry"]),0)
    if e["type"]=="node": c=xy([e])[0]
    if e["type"]=="relation":
        ms=[m for m in e["members"] if m.get("geometry")]; c=np.mean(xy(ms[0]["geometry"]),0) if ms else (0,0)
    if c is None: continue
    if e["type"]=="relation" and ("building" in g or "building:part" in g): print("REL",e["id"],g.get("name"),g.get("building"),c.round())
    if g.get("building:part"): print("PART",e["id"],g.get("name"),g.get("height"),g.get("min_height"),g.get("building:levels"),g.get("roof:shape"),c.round()) if len(sys.argv)>1 else 0
    if g.get("amenity")=="fountain" or g.get("tourism")=="artwork" and "name" in g and abs(c[0]+150)<350 and abs(c[1])<250: print("ART",e["type"][0],e["id"],g.get("name"),g.get("artwork_type"),np.round(c))
for n,x,z in (("Vic Sq",-190,85),("New St",50,130),("Rotunda",313,248),("StPhilip",88,-73),("Snow Hill",80,-300),("Library",-520,120)):
    print(n,G[int(z-Z0),int(x-X0)])
low=np.argwhere(G<95); print("low",len(low), low.mean(0)+[Z0,X0] if len(low) else "")
nm=Counter()
for e in d:
    g=e.get("tags",{})
    if g.get("highway") in("pedestrian","unclassified","residential","secondary","tertiary","trunk","living_street") and e["type"]=="way":
        for p in xy(e["geometry"]):
            if -330<p[0]<420 and -300<p[1]<300: nm[(g.get("name"),g["highway"])]+=1
print(nm.most_common(80))
