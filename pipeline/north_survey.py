"""What the 1:1 test measures against -> tests/survey.json: real buildings straight from the raw street data and the raw laser heights, and true distances on the globe (WGS84) between them, not by way of anything the bake made."""
import json,glob,random
from north_land import lidar,area_of,X0,Z0,W,H
from north_area import *
import numpy as np, shapely, pyproj
from shapely.geometry import Point,box
geod=pyproj.Geod(ellps="WGS84"); random.seed(11); T=set(tiles()); seen={}
for f in sorted(DATA.glob("osm/*.json")):
    for e in json.load(open(f,encoding="utf8"))["elements"]:
        if "building" in e.get("tags",{}) and e["type"]=="way" and e.get("geometry") and len(e["geometry"])>4: seen[e["id"]]=e
top,low=lidar("last"),lidar("ground"); by={}
for id,e in seen.items():
    p=area_of(e)
    if p is None or p.geom_type!="Polygon" or p.area<30 or p.interiors: continue
    c=p.centroid; t=(int((c.x+720)//240),int((c.y+600)//240))
    if t in T and box(-720+t[0]*240+3,-600+t[1]*240+3,-480+t[0]*240-3,-360+t[1]*240-3).contains(p): by.setdefault(t,[]).append((id,e,p))
out=[]
for t in sorted(by):
    for id,e,p in random.sample(by[t],min(4,len(by[t]))):
        x0,z0,x1,z1=p.bounds; q=p.buffer(-1); P=[(x,z) for x in np.arange(x0+.5,x1) for z in np.arange(z0+.5,z1) if q.contains(Point(x,z))]; h=None
        if len(P)>15:
            i=np.array(P); a=top[(i[:,1]-Z0).astype(int),(i[:,0]-X0).astype(int)]; r=p.buffer(4).difference(p.buffer(1.5)); R=[(x,z) for x in np.arange(x0-4,x1+4) for z in np.arange(z0-4,z1+4) if r.contains(Point(x,z))]; j=np.array(R); g=low[np.clip((j[:,1]-Z0).astype(int),0,H-1),np.clip((j[:,0]-X0).astype(int),0,W-1)]
            if not np.isnan(a).any() and not np.isnan(g).all(): h=[round(float(v),2) for v in(np.percentile(a,50)-np.nanmedian(g),np.percentile(a,95)-np.nanmedian(g))]
        G=e["geometry"][:-1]; ll=[sum(v[k] for v in G)/len(G) for k in("lat","lon")]; x,z=game(*ll); m2=abs(geod.polygon_area_perimeter([v["lon"] for v in G],[v["lat"] for v in G])[0])
        out.append(dict(id=id,k=e["tags"]["building"],p=[round(float(v),2) for c in list(p.exterior.coords)[:-1] for v in c],m2=round(m2,2),h=h,ll=ll,at=[round(float(x),2),round(float(z),2)]))
far=[]
for _ in range(400): a,b=random.sample(range(len(out)),2); far.append([a,b,round(geod.inv(out[a]["ll"][1],out[a]["ll"][0],out[b]["ll"][1],out[b]["ll"][0])[2],2)])
for b in out: del b["ll"]
json.dump(dict(note="Buildings (c) OpenStreetMap contributors, ODbL. Heights: Environment Agency LIDAR, Open Government Licence.",buildings=out,far=far),open(folder("--survey","NORTH_SURVEY","tests/survey.json"),"w"),separators=(",",":")); print(len(out),"buildings",sum(b["h"] is not None for b in out),"with heights")
