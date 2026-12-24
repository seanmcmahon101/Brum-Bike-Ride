"""The wide country round the north -> public/north/land.binz: laser heights every 50 m (data/north/coarse.tif) and what covers the ground (OpenStreetMap land use, data/north/wide.json; ODbL)."""
import struct, urllib.request, urllib.parse
from north_land import *
E0,N1,C=402000,302000,50; a=np.array(Image.open("data/north/coarse.tif")).astype("f4"); a[(a<-50)|(a>500)]=np.nan; a=fill(a); nz_,nx_=a.shape
f=pathlib.Path("data/north/wide.json")
if not f.exists():
    q=[to_deg.transform(x,y) for x in(E0,E0+C*nx_) for y in(N1-C*nz_,N1)]; bb=f"{min(p[1] for p in q):.5f},{min(p[0] for p in q):.5f},{max(p[1] for p in q):.5f},{max(p[0] for p in q):.5f}"
    q=f'[out:json][timeout:120][bbox:{bb}];(way["landuse"~"^(industrial|retail|commercial|forest|farmland|meadow|recreation_ground|cemetery)$"];wr["natural"~"^(wood|water|heath|scrub|grassland)$"];wr["leisure"~"^(park|golf_course|nature_reserve)$"];way["landuse"="residential"];);out geom;'
    for t in range(12):
        h=["overpass-api.de","overpass.private.coffee","overpass.kumi.systems"][t%3]
        try: s=urllib.request.urlopen(urllib.request.Request(f"https://{h}/api/interpreter",urllib.parse.urlencode({"data":q}).encode(),{"User-Agent":"city-slice-builder/1.0"}),timeout=150).read(); assert len(json.loads(s)["elements"])>200; f.write_bytes(s); print(len(s)//1024,"KB"); break
        except Exception as x: print(h,repr(x)[:100],flush=True); time.sleep(15+10*t)
x0,z0=E0-ORIGIN[0],ORIGIN[1]-N1; nx,nz=nx_-1,nz_-1; x0+=C/2; z0+=C/2; H=a-BASE; S=2; im=Image.new("L",(nx*S,nz*S),0); d=ImageDraw.Draw(im)     # a pixel of the picture is the middle of its square
order=[("residential",1),("park",0),("golf_course",0),("nature_reserve",0),("industrial",2),("commercial",2),("retail",2),("forest",3),("wood",3),("water",4)]; el=json.load(open(f,encoding="utf8"))["elements"]
for k,v in order:
    for e in el:
        t=e.get("tags",{})
        if k in(t.get("landuse"),t.get("natural"),t.get("leisure")):
            for p in polys(area_of(e)): d.polygon([((x-x0)/C*S-.5,(z-z0)/C*S-.5) for x,z in p.exterior.coords],fill=v)
q=np.array(im).reshape(nz,S,nx,S).transpose(0,2,1,3).reshape(nz,nx,-1); cover=np.array([[np.bincount(c,minlength=5).argmax() for c in r] for r in q]).astype("u1"); cx,cz=np.meshgrid(x0+C*(np.arange(nx)+.5),z0+C*(np.arange(nz)+.5)); cover[(np.hypot(cx,cz)<1900)&(cover<3)]=5
own=set(tiles())|{(i,j) for i in range(6) for j in range(5)}; ti,tj=np.floor((cx+720)/240).astype(int),np.floor((cz+600)/240).astype(int); cover[np.array([[(a,b) in own for a,b in zip(r,s)] for r,s in zip(ti,tj)])]=9
h=json.dumps(dict(x0=x0,z0=z0,cell=C,nx=nx,nz=nz)).encode(); h+=b" "*(-len(h)%4); pathlib.Path("public/north/land.binz").write_bytes(gzip.compress(struct.pack("<I",len(h))+h+np.round((H+50)*200).clip(0,65535).astype("<u2").tobytes()+cover.tobytes(),9)); print("wide",nx,nz,"heights",H.min(),H.max(),"cover",np.bincount(cover.ravel()))
