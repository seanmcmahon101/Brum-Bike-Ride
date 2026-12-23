"""Street -> postal district (from the postcodes of the buildings along it), and outlines of named squares -> public/world/places.json"""
import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent))
from common import *
import re
from collections import Counter
from shapely import Polygon, LineString, MultiLineString, Point, STRtree
d=osm(); tags=lambda e:e.get("tags",{}); pc=[]
for e in d:
    m=re.match(r"(B\d{1,2})\s?\d",tags(e).get("addr:postcode",""))
    if m:
        q=xy([e])[0] if e["type"]=="node" else tuple(np.mean(xy(e["geometry"]),0)) if "geometry" in e else None
        if q is not None: pc.append((Point(q),m.group(1),tags(e).get("addr:street")))
n=json.load(open("public/world/names.json",encoding="utf8")); t=STRtree([p[0] for p in pc]); out={}
for s,ls in n["streets"].items():
    g=MultiLineString([list(zip(l[::2],l[1::2])) for l in ls if len(l)>3]); own=[p[1] for p in pc if p[2]==s]
    near=own or [pc[j][1] for j in t.query(g.buffer(30))]
    if near: out[s]=Counter(near).most_common(1)[0][0]
sq=[]
for e in d:
    g=tags(e)
    if g.get("name") and (g.get("highway")=="pedestrian" and g.get("area")=="yes" or g.get("place")=="square" or g.get("leisure") in("park","garden") and e["type"]=="way") and "geometry" in e and len(e["geometry"])>3:
        p=Polygon(xy(e["geometry"])).buffer(0)
        if p.area>300: sq.append([g["name"],[round(float(v),1) for q in p.simplify(1).geoms[0].exterior.coords if 0] if p.geom_type!="Polygon" else [round(float(v),1) for q in p.simplify(1).exterior.coords for v in q]])
json.dump(dict(district=out,squares=[s for s in sq if s[1]]),open("public/world/places.json","w",encoding="utf8"),ensure_ascii=False)
print(len(pc),{k:out.get(k) for k in("New Street","Colmore Row","Corporation Street","Temple Row","Church Street","Stephenson Street","Bull Street","Waterloo Street")},[s[0] for s in sq])
