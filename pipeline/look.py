import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent))
from common import *
from collections import Counter
from PIL import ImageDraw
d=osm(); D,F,G=lidar("last"),lidar("first"),lidar("ground")
print("shapes",D.shape,"nan",[int(np.isnan(a).sum()) for a in(D,F,G)],"ground",np.nanmin(G),np.nanmax(G))
h=D-G; print("height pct",np.nanpercentile(h,[50,90,99,99.9,100]))
B=[e for e in d if "building" in e.get("tags",{}) and e["type"]=="way"]
P=[e for e in d if "building:part" in e.get("tags",{})]
print("bld",len(B),"rel",sum(e["type"]=="relation" and "building" in e["tags"] for e in d),"parts",len(P),"levels",sum("building:levels" in e["tags"] for e in B),"height",sum("height" in e["tags"] for e in B),"material",sum("building:material" in e["tags"] for e in B),"colour",sum("building:colour" in e["tags"] for e in B))
print(Counter(e["tags"]["building"] for e in B).most_common(20))
for k in("highway","natural","leisure","landuse","railway","shop","amenity","barrier","surface","man_made","tourism","historic","place"):
    print(k,Counter(e["tags"][k] for e in d if k in e.get("tags",{})).most_common(22))
import scipy.ndimage as nd
im=Image.new("L",(W,H)); dr=ImageDraw.Draw(im)
for e in B: dr.polygon([(x-X0,z-Z0) for x,z in xy(e["geometry"])],fill=1)
m=np.array(im).astype(float); t=np.nan_to_num((h>4).astype(float))
best=sorted(((t*nd.shift(m,(j,i),order=0)).sum()/m.sum(),i,j) for i in range(-4,5) for j in range(-4,5))[::-1][:3]; print("align (share,dx,dz)",best, "at 0", (t*m).sum()/m.sum())
v=np.clip(np.nan_to_num(h)*4,0,255).astype("u1"); im=Image.merge("RGB",[Image.fromarray(v)]*3); dr=ImageDraw.Draw(im)
for e in d:
    g=e.get("tags",{}); 
    if e["type"]!="way" or "geometry" not in e: continue
    p=[(x-X0,z-Z0) for x,z in xy(e["geometry"])]
    if "building" in g: dr.line(p,fill=(255,150,0))
    elif "building:part" in g: dr.line(p,fill=(255,0,255))
    elif g.get("railway")=="tram": dr.line(p,fill=(0,160,255),width=2)
    elif "highway" in g: dr.line(p,fill=(90,255,90) if g["highway"] in("footway","pedestrian","steps","path","cycleway") else (255,60,60),width=1 if g.get("tunnel") else 2)
im.save("data/look.png")
for e in d:
    g=e.get("tags",{})
    if "name" in g and ("building" in g or "building:part" in g): 
        x,z=(np.mean(xy(e["geometry"]),0) if "geometry" in e else (0,0)); 
        if g.get("height") or g.get("building:levels") or any(w in g["name"] for w in("Rotunda","Self","Library","Tower","Council","Town","Cathedral","Station","Station","Museum","Colmore")): print(e["type"][0],e["id"],g["name"][:34],int(x),int(z),{k:g[k] for k in("height","building:levels","building:material","building:colour","roof:shape") if k in g})
