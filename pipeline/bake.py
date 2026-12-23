"""data/ -> public/world/: everything the game loads. Units are metres, x east, z south, y up."""
import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent))
from common import *
import time, math, zlib, shapely, mapbox_earcut as earcut, scipy.ndimage as nd
from shapely import Polygon, MultiPolygon, LineString, MultiLineString, Point, STRtree, box
from shapely.ops import unary_union, linemerge
from PIL import ImageDraw
T0=time.time(); say=lambda *a: print(f"{time.time()-T0:5.1f}s", *a, flush=True)
OUT=pathlib.Path("public/world"); OUT.mkdir(parents=True, exist_ok=True)
AREA=box(X0,Z0,X0+W,Z0+H); CORE=box(-420,-420,470,420)
rnd=lambda *k: zlib.crc32(repr(k).encode())/2**32
D=osm()
tags=lambda e:e.get("tags",{})
def polys(g): return [p for p in getattr(g,"geoms",[g]) if p.geom_type=="Polygon" and p.area>.05] if not g.is_empty else []
def lines(g): return [p for p in getattr(g,"geoms",[g]) if p.geom_type=="LineString" and p.length>.05] if not g.is_empty else []
def area_of(e):
    """OSM way or multipolygon relation -> shapely geometry."""
    if e["type"]=="way":
        p=xy(e["geometry"]); return shapely.make_valid(Polygon(p)) if len(p)>3 and p[0]==p[-1] else None
    if e["type"]=="relation":
        o=[LineString(xy(m["geometry"])) for m in e["members"] if m.get("geometry") and m["role"]!="inner" and len(m["geometry"])>1]
        i=[LineString(xy(m["geometry"])) for m in e["members"] if m.get("geometry") and m["role"]=="inner" and len(m["geometry"])>1]
        if not o: return None
        a=unary_union(list(shapely.polygonize(o).geoms))
        return a.difference(unary_union(list(shapely.polygonize(i).geoms))) if i else a
num=lambda s,d=None: float(m.group()) if (m:=__import__("re").search(r"\d+(\.\d+)?",str(s or ""))) else d
PT={id(e):xy([e])[0] for e in D if e["type"]=="node"}

# ---------------------------------------------------------------- heights
ground,last,first=lidar("ground"),lidar("last"),lidar("first")
med=nd.median_filter(ground,9); ground=np.where(abs(ground-med)>2.5,med,ground)
ground=np.where(ground<112,nd.percentile_filter(ground,80,25),ground)
top=nd.grey_closing(last,size=(3,3))
yy,xx=np.mgrid[0:H,0:W]
def raster(geom,scale=1,out=None,v=1):
    im=out or Image.new("L",(W*scale,H*scale)); d=ImageDraw.Draw(im)
    for p in (polys(geom) if not isinstance(geom,list) else [q for g in geom for q in polys(g)]):
        d.polygon([((x-X0)*scale-.5,(z-Z0)*scale-.5) for x,z in p.exterior.coords],fill=v)
        for h in p.interiors: d.polygon([((x-X0)*scale-.5,(z-Z0)*scale-.5) for x,z in h.coords],fill=0)
    return im

# ---------------------------------------------------------------- roads
WID=dict(trunk=7.2,trunk_link=4.6,primary=7.5,secondary=7.4,tertiary=7.4,unclassified=6.6,residential=6,living_street=5.6,service=4.2,construction=0)
hw=[]
for e in D:
    g=tags(e); k=g.get("highway")
    if e["type"]!="way" or not k or len(e["geometry"])<2: continue
    hw.append((e,g,k,LineString(xy(e["geometry"]))))
under=lambda g: g.get("tunnel") in("yes","building_passage") or num(g.get("layer"),0)*(-1 if str(g.get("layer","")).startswith("-") else 1)<0 or g.get("indoor")=="yes" or g.get("covered")=="yes" or num(g.get("level"),0)!=0
road,paint,bridge=[],[],[]
for e,g,k,l in hw:
    if k not in WID or under(g) or not WID[k] or g.get("area")=="yes": continue
    if k=="service" and g.get("service") in("parking_aisle","drive-through"): continue
    one=g.get("oneway")=="yes"; n=num(g.get("lanes")); w=num(g.get("width")) or (n*3.1+.7 if n else WID[k]*(.62 if one and k not in("trunk","trunk_link","service","living_street") else 1))
    w=min(max(w,3.4),14); road.append((e,g,k,l,w,one))
    if g.get("bridge"): bridge.append(l.buffer(w/2+2,cap_style="flat"))
if bridge:                                     # decks: the road is on top of what the ground model shows
    m=np.array(raster(bridge))>0; ground=np.where(m,np.clip(nd.median_filter(last,5),ground,ground+9),ground)
ground=nd.gaussian_filter(ground,1.6)
CELL=3; NX,NZ=W//CELL,H//CELL
gx=np.clip(np.arange(NX+1)*CELL,0,W-1); gz=np.clip(np.arange(NZ+1)*CELL,0,H-1); HG=ground[np.ix_(gz,gx)].astype("f4")
BASE=float(np.floor(HG.min()))
def hgt(x,z):
    x=np.clip((np.asarray(x,float)-X0)/CELL,0,NX-1e-4); z=np.clip((np.asarray(z,float)-Z0)/CELL,0,NZ-1e-4); i=x.astype(int); j=z.astype(int); u=x-i; v=z-j
    a,b,c,d=HG[j,i],HG[j,i+1],HG[j+1,i],HG[j+1,i+1]
    return np.where(u>v,a+u*(b-a)+v*(d-b),a+v*(c-a)+u*(d-c))
say("ground",HG.min(),HG.max(),"roads",len(road))

# ---------------------------------------------------------------- buildings
raw=[]
for e in D:
    g=tags(e); k=g.get("building")
    if not k or k in("no","bridge","roof","canopy","construction") or g.get("location")=="underground" or str(g.get("layer","")).startswith("-"): continue
    a=area_of(e)
    if a is None or a.area<14: continue
    a=a.intersection(AREA)
    if a.area>14: raw.append([a.buffer(0),e["id"],g])
NAMES=json.load(open("pipeline/overrides.json",encoding="utf8")); raw.sort(key=lambda r:(not (NAMES.get(str(r[1])) or {}).get("first"),-r[0].area))
kept=[]
for a,i,g in raw:
    t=STRtree([k[0] for k in kept]) if kept else None
    if t is not None:
        near=[kept[j][0] for j in t.query(a)]
        if near:
            u=unary_union(near); 
            if a.intersection(u).area>.6*a.area: continue
            a=a.difference(u.buffer(.02))
    a=a.simplify(.12)
    for p in polys(a):
        if p.area>14: kept.append((p,i,g))
say("buildings",len(raw),"kept",len(kept))
def cells(p):
    x0,z0,x1,z1=p.bounds; i0,j0=max(int(x0-X0),0),max(int(z0-Z0),0); i1,j1=min(int(x1-X0)+2,W),min(int(z1-Z0)+2,H)
    im=Image.new("L",(i1-i0,j1-j0)); d=ImageDraw.Draw(im); d.polygon([(x-X0-i0-.5,z-Z0-j0-.5) for x,z in p.exterior.coords],fill=1)
    for h in p.interiors: d.polygon([(x-X0-i0-.5,z-Z0-j0-.5) for x,z in h.coords],fill=0)
    return np.array(im)>0,i0,j0
def vec(m,i0,j0):
    """Pixel mask -> smooth polygon."""
    b=[]
    for j in range(m.shape[0]):
        r=np.flatnonzero(np.diff(np.concatenate(([0],m[j].astype("i1"),[0]))))
        b+=[box(X0+i0+a,Z0+j0+j,X0+i0+c,Z0+j0+j+1) for a,c in zip(r[::2],r[1::2])]
    return unary_union(b).buffer(1.1,join_style="mitre").buffer(-1.1,join_style="mitre").simplify(1.5)
def levels(h,m,depth=0):
    """Split a roof into plateaus: [(mask, height)], each standing on the one before."""
    v=h[m]; lo=float(np.percentile(v,50))
    if m.sum()<110 or depth>2 or v.std()<2.2: return lo,[]
    s=np.sort(v); n=len(s); c=np.cumsum(s); k=np.arange(1,n); a=c[:-1]/k; b=(c[-1]-c[:-1])/(n-k); j=int(np.argmax(k*(n-k)*(b-a)**2)); t=s[j]
    if b[j]-a[j]<4.5: return lo,[]
    hi=nd.binary_opening(m&(h>t),iterations=2); hi=nd.binary_dilation(hi,iterations=1)&m; lab,q=nd.label(hi); kids=[]
    for r in range(1,q+1):
        mm=lab==r
        if mm.sum()>max(45,.03*m.sum()): kids.append(mm)
    if not kids: return lo,[]
    low=m&~np.any(kids,axis=0)
    if low.sum()<max(30,.05*m.sum()): return lo,[]
    return float(np.median(h[low])),[(mm,)+levels(h,mm,depth+1) for mm in kids]
blds=[]; solids=[]
def style_of(i,g,p,h):
    o=NAMES.get(str(i)) or {}
    if "style" in o: return o["style"]
    m=(g.get("building:material","")+g.get("building:facade:material","")).lower(); k=g["building"]; r=rnd(i); c=p.representative_point(); old=-330<c.x<215 and -330<c.y<175
    if k in("parking",) or g.get("amenity")=="parking" or "Car Park" in g.get("name","") or "NCP" in g.get("name",""): return "carpark"
    if "glass" in m: return "glass"
    if "brick" in m: return "brick" if h<24 else "newbrick"
    if "stone" in m: return "stone"
    if g.get("listed_status") or g.get("heritage") or g.get("HE_ref") or k in("heritage","church"): return "stone" if r<.45 else "terracotta" if r<.7 else "brick"
    if h>46: return "glass" if r<.62 else "concrete"
    if h>30: return "glass" if r<.4 else "concrete" if r<.65 else "newbrick"
    if p.area>2600: return "newbrick" if r<.4 else "concrete" if r<.7 else "glass"
    if old: return "stone" if r<.42 else "brick" if r<.7 else "terracotta" if r<.86 else "concrete"
    return "brick" if r<.5 else "newbrick" if r<.68 else "stone" if r<.8 else "concrete"
S=["brick","stone","terracotta","concrete","glass","newbrick","carpark","discs","library","mirror","rotunda","blank"]
def emit(p,y0,y1,st,seed,fh,gy,i,roof=None,child=False):
    for q in polys(p):
        q=shapely.orient_polygons(q) if hasattr(shapely,"orient_polygons") else shapely.geometry.polygon.orient(q)
        r=[[round(float(v),2) for v in xz] for ring in [q.exterior,*q.interiors] for xz in list(ring.coords)[:-1]]
        n=[len(ring.coords)-1 for ring in [q.exterior,*q.interiors]]
        blds.append(dict(p=[v for xz in r for v in xz],n=n,y0=round(y0,2),y1=round(y1,2),s=S.index(st),r=round(seed,4),f=round(fh,2),g=round(gy,2),**({"m":roof} if roof else {}),**({"k":1} if child else {})))
hole=[]
for p,i,g in kept:
    m,i0,j0=cells(p)
    if m.sum()<8: continue
    per=np.array(p.exterior.segmentize(3).coords); pg=hgt(per[:,0],per[:,1]); gy=float(np.percentile(pg,35)); y0=float(pg.min())-1
    h=top[j0:j0+m.shape[0],i0:i0+m.shape[1]]-gy; o=NAMES.get(str(i)) or {}
    ref=num(g.get("height")) or (num(g.get("building:levels"))*3.6+1 if g.get("building:levels") else None)
    base,kids=levels(h,m)
    if base<3 and not kids:                     # not there when the plane flew
        base=o.get("h") or ref or 0
        if base<2.4: base=3.2
    if "h" in o: base,kids=o["h"],[]
    if "discs_from_x" in o:                     # Selfridges is the east end of a longer building
        x=o["discs_from_x"]; a,b=p.intersection(box(X0,Z0,x,Z0+H)),p.intersection(box(x,Z0,X0+W,Z0+H)); t=max([base]+[k[1] for k in kids]); solids.append(p)
        emit(a,y0,gy+t-3,o["style"],.4,4.4,gy,i); emit(b,y0,gy+t,"discs",.4,4.4,gy,i); continue
    if base<2.6 and kids:                       # a yard: only what stands around it is building
        yard=True; tall=max(k[1] for k in kids)
    else: yard=False; tall=max([base]+[k[1] for k in kids]+[x[1] for k in kids for x in k[2]])
    st=style_of(i,g,p,tall); old=st in("brick","stone","terracotta"); lv=num(g.get("building:levels")); fh=3.5 if not old else 3.9
    if lv and lv>2: fh=min(max((tall-4.6)/(lv-1),2.9),4.6)
    seed=rnd(i,"s")
    inner=h[nd.binary_erosion(m,iterations=3)]; pitched=old and not kids and inner.size>20 and base<30 and np.percentile(inner,85)-np.percentile(h[m&~nd.binary_erosion(m,iterations=2)],40)>1.6
    if not yard:
        if pitched:
            e=float(np.percentile(h[m&~nd.binary_erosion(m,iterations=2)],45)); r=min(max(np.percentile(inner,85)-e,1.8),5); emit(p,y0,gy+max(e,3.5),st,seed,fh,gy,i,roof=round(float(r),2))
        else: emit(p,y0,gy+base,st,seed,fh,gy,i,roof=o.get("roof"))
        solids.append(p)
    def walk(ks,b):
        for mm,hh,more in ks:
            q=vec(mm,i0,j0).intersection(p.buffer(-.25))
            if hh-b>1.5 and q.area>25: emit(q,gy+b-.05 if not yard or b>3 else y0,gy+hh,st,seed,fh,gy,i,child=not(yard and b<3)); 
            if yard and b<3: solids.extend(polys(q))
            walk(more,hh)
    walk(kids,base)
PARTS=json.load(open("pipeline/parts.json")); lib=[]
for e in D:
    q=PARTS.get(str(e["id"])) if e["type"]=="way" else None
    if q: lib.append((area_of(e),q))
if lib:
    c=lib[0][0].centroid; gy=float(hgt(c.x,c.y))
    for a,(lo,hi,st) in lib: emit(a,gy+lo-(2 if lo==0 else 0),gy+hi,st,.5,4.2,gy,0,child=lo>0); solids.extend(polys(a) if lo<1 else [])
solid=unary_union([s.buffer(.01) for s in solids]); shapely.prepare(solid)
say("prisms",len(blds),{s:sum(b["s"]==k for b in blds) for k,s in enumerate(S)})

# ---------------------------------------------------------------- surfaces
fast=unary_union([l.buffer(w/2,cap_style="round" if k!="service" else "flat") for e,g,k,l,w,one in road if k!="living_street"])
fast=fast.buffer(2.2).buffer(-4.2).buffer(2.0)     # kerb corners get a radius, slivers go
thin=unary_union([l.buffer(w/2) for e,g,k,l,w,one in road if k!="living_street"]); fast=unary_union([fast,thin]).buffer(.6).buffer(-.6)
fast=fast.difference(solid.buffer(1.5)).intersection(AREA); fast=unary_union([p for p in polys(fast) if p.area>25]).simplify(.08)
shared=[l.buffer(w/2+1) for e,g,k,l,w,one in road if k=="living_street"]
plaza,grass,water,stepz,yards=[],[],[],[],[]
for e in D:
    g=tags(e)
    if e["type"]=="node": continue
    lay=str(g.get("layer","0")).startswith("-")
    a=area_of(e) if (g.get("area")=="yes" or any(k in g for k in("landuse","leisure","natural","area:highway")) or e["type"]=="relation") else None
    if g.get("highway") in("pedestrian","footway") and not under(g):
        if a is not None: plaza.append(a)
        elif g["highway"]=="pedestrian": plaza.append(LineString(xy(e["geometry"])).buffer(num(g.get("width"),9)/2))
    if g.get("highway")=="steps" and not under(g) and e["type"]=="way": 
        stepz.append(a if a is not None else LineString(xy(e["geometry"])).buffer(min(num(g.get("width"),3.2),14)/2,cap_style="flat"))
    if a is None: continue
    if g.get("landuse") in("grass","flowerbed") or g.get("leisure") in("park","garden") or g.get("natural") in("scrub","grassland"):
        if g.get("garden:type")!="roof_garden" and not lay: grass.append(a)
    if g.get("natural")=="water" and not lay: water.append(a)
    if g.get("landuse") in("construction","brownfield"): yards.append(a)
walkways=unary_union([l.buffer(num(g.get("width"),2.6)/2) for e,g,k,l in hw if k in("footway","path","cycleway") and not under(g)])
U=lambda l: unary_union(l).intersection(AREA) if l else Polygon()
plaza,grass,water,stepz,shared,yards=map(U,(plaza,grass,water,stepz,shared,yards))
grass=grass.difference(unary_union([fast,walkways,stepz,water,plaza.difference(grass)])).difference(solid)
fast=fast.difference(stepz)
say("surfaces road",int(fast.area),"plaza",int(plaza.area),"grass",int(grass.area),"steps",int(stepz.area))

# ground mesh: grid triangles, cut along the kerb so that pavements can really stand higher
verts={}; tri=[]; V=[]
def vid(x,z,c):
    k=(round((x-X0)*50),round((z-Z0)*50),c); 
    if k not in verts: verts[k]=len(V); V.append(k)
    return verts[k]
raised=AREA.difference(fast).difference(solid.buffer(-.6)); TILE=40   # cells of 3 m -> 120 m
ranges=[]
for tj in range(0,NZ,TILE):
    for ti in range(0,NX,TILE):
        start=len(tri); R=(X0+ti*CELL,Z0+tj*CELL,X0+min(ti+TILE,NX)*CELL,Z0+min(tj+TILE,NZ)*CELL)
        i=np.arange(ti,min(ti+TILE,NX)); j=np.arange(tj,min(tj+TILE,NZ)); I,J=map(np.ravel,np.meshgrid(i,j)); x=X0+I*CELL; z=Z0+J*CELL; c=CELL
        t1=np.stack([np.stack([x,z],1),np.stack([x+c,z],1),np.stack([x+c,z+c],1),np.stack([x,z],1)],1); t2=np.stack([np.stack([x,z],1),np.stack([x+c,z+c],1),np.stack([x,z+c],1),np.stack([x,z],1)],1)
        tt=np.concatenate([t1,t2]); tp=shapely.polygons(tt)
        for cls,geo in ((0,fast),(1,raised)):
            loc=shapely.clip_by_rect(geo,*R)
            if loc.is_empty: continue
            loc=shapely.make_valid(loc); shapely.prepare(loc); full=shapely.contains_properly(loc,tp)|shapely.covers(loc,tp); part=~full&shapely.intersects(loc,tp)
            for t in tt[full]: tri.append((vid(*t[0],cls),vid(*t[2],cls),vid(*t[1],cls)))
            for q in shapely.intersection(tp[part],loc):
                for p in polys(q):
                    if p.area<.004: continue
                    rings=[np.array(r.coords)[:-1] for r in [p.exterior,*p.interiors]]; pts=np.concatenate(rings); ix=earcut.triangulate_float64(pts,np.cumsum([len(r) for r in rings]).astype("u4")).reshape(-1,3)
                    for a,b,d in ix:
                        A,B,C=pts[a],pts[b],pts[d]; s=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0])
                        if abs(s)<1e-4: continue
                        a,b,d=vid(*A,cls),vid(*B,cls),vid(*C,cls); tri.append((a,d,b) if s>0 else (a,b,d))
        if len(tri)>start: ranges.append([start*3,(len(tri)-start)*3])
V=np.array(V); tri=np.array(tri,"u4"); say("ground mesh",len(V),"vertices",len(tri),"triangles")
kerb=[[round(float(v),2) for xz in LineString(r.coords).segmentize(3).coords for v in xz] for p in polys(fast) for r in [p.exterior,*p.interiors]]

# ---------------------------------------------------------------- textures the ground reads (0.5 m a pixel)
Q=4
def cover(g): return nd.zoom(np.array(raster(g,Q)).astype("f4"),1,order=0).reshape(H*2,2,W*2,2).mean((1,3))
rm=np.array(raster(fast,Q))>0
sd=(nd.distance_transform_edt(rm)-nd.distance_transform_edt(~rm))/Q; sd=sd.reshape(H*2,2,W*2,2).mean((1,3))
main=[(e,g,k,l,w,one) for e,g,k,l,w,one in road if k not in("service","living_street")]
def parks(e,g,k,w): return k in("unclassified","residential") and w>=5.4 and rnd(g.get("name"),"park")<.42 and g.get("name") not in("Navigation Street","Hill Street","Bull Street")
yellow=U([l.buffer(w/2+1.4,cap_style="flat") for e,g,k,l,w,one in main if not parks(e,g,k,w)])
soft=lambda a: nd.gaussian_filter(a,.7)
sett=soft(cover(shared)); pl=soft(cover(plaza)); gr=soft(cover(grass)); stp=soft(cover(stepz)); ye=cover(yellow)
# light: how much sky each spot sees, and whether the sun reaches it
surf=np.where(np.array(raster(solid))>0,np.maximum(top,ground),ground); SUN=json.load(open("pipeline/sun.json"))
sky=np.zeros_like(surf); N=16
for a in range(N):
    dx,dz=math.cos(a*2*math.pi/N),math.sin(a*2*math.pi/N); hor=np.zeros_like(surf)
    for r in (2,4,6,9,13,18,25,34,46,62):
        s=nd.shift(surf,(-dz*r,-dx*r),order=0,mode="nearest"); hor=np.maximum(hor,(s-ground-1)/r)
    sky+=1/(1+hor**2)
sky/=N
lit=np.ones_like(surf); sx,sy,sz=SUN["dir"]; hl=math.hypot(sx,sz)
for r in np.arange(1.5,130,1.5): lit*=(nd.shift(surf,(-sz/hl*r,-sx/hl*r),order=0,mode="nearest")<ground+.3+r*sy/hl)
up=lambda a: nd.zoom(nd.gaussian_filter(a,.8),2,order=1)
pic=lambda n,q,*c: Image.merge("RGB",[Image.fromarray(np.clip(x*255,0,255).astype("u1")) for x in c]).save(OUT/n,**(dict(quality=q) if q else dict(lossless=True,quality=100)),method=6)
pic("ground-a.webp",0,sd/4+.5,pl,gr); pic("ground-b.webp",90,up(sky),up(lit),np.where(sd>0,ye,sett)); pic("ground-c.webp",0,stp,soft(cover(water)),soft(cover(yards)))
say("light and surface pictures")

# ---------------------------------------------------------------- paint, rails
def seg(l,a,b): 
    s=shapely.ops.substring(l,a,b); return [round(float(v),2) for xz in s.segmentize(1.5).coords for v in xz] if s.length>.05 else None
cross=[(Point(PT[id(e)]),tags(e)) for e in D if e["type"]=="node" and tags(e).get("highway")=="crossing"]
juncs={}
for e,g,k,l,w,one in main:
    for q in (l.coords[0],l.coords[-1]): juncs[(round(q[0],1),round(q[1],1))]=juncs.get((round(q[0],1),round(q[1],1)),0)+1
ct=STRtree([c[0] for c in cross]) ; shapely.prepare(fast)
for e,g,k,l,w,one in main:
    if l.length<9: continue
    near=[l.project(cross[j][0]) for j in ct.query(l.buffer(2)) if l.distance(cross[j][0])<2]
    a=0; ends=[juncs.get((round(q[0],1),round(q[1],1)),0) for q in (l.coords[0],l.coords[-1])]; lo=7 if ends[0]>2 else 0; hi=l.length-(7 if ends[1]>2 else 0)
    n=int(num(g.get("lanes")) or (1 if one else 2)); offs=[0] if (not one and n<=2) else [(-w/2+w*q/n) for q in range(1,n)]
    if one and n<2: offs=[]
    for o in offs:
        lo_=l.offset_curve(o) if o else l
        for L in lines(lo_):
            t=lo
            while t<hi-2:
                if all(abs(t+1-c)>6 for c in near) and fast.contains(Point(L.interpolate(min(t+1,L.length)))): 
                    s=seg(L,t,min(t+(4 if k in("secondary","trunk") else 2),L.length)); 
                    if s: paint.append((0,.1,s))
                t+=6 if k in("unclassified","residential") else 8
cw=0
for pt,g in cross:
    best=None
    for r in main:
        d=r[3].distance(pt)
        if d<1.2 and (best is None or d<best[0]): best=(d,r)
    if not best: continue
    e,_,k,l,w,one=best[1]; t=l.project(pt); a,b=l.interpolate(max(t-1,0)),l.interpolate(min(t+1,l.length)); dx,dz=b.x-a.x,b.y-a.y; n=math.hypot(dx,dz)
    if n<.5: continue
    dx/=n; dz/=n; cw+=1; zebra="zebra" in (g.get("crossing","")+g.get("crossing:markings","")+g.get("crossing_ref","")); sig="signals" in g.get("crossing","") or g.get("crossing:signals")=="yes"
    half=w/2+4
    across=LineString([(pt.x-dz*-half,pt.y-dx*half),(pt.x+dz*-half,pt.y+dx*half)]).intersection(fast); across=min(lines(across),key=lambda q:q.distance(pt),default=None)
    if across is None or across.length>18 or across.length<2.5: continue
    if zebra:
        t=.35
        while t<across.length-.3:
            c=across.interpolate(t); paint.append((0,.5,[round(float(v),2) for v in(c.x-dx*1.4,c.y-dz*1.4,c.x,c.y,c.x+dx*1.4,c.y+dz*1.4)])); t+=1.05
    elif sig:
        for s in(-1.5,1.5):
            t=.2
            while t<across.length-.1:
                c=across.interpolate(t); paint.append((0,.13,[round(float(v),2) for v in(c.x+dx*(s-.07),c.y+dz*(s-.07),c.x+dx*(s+.07),c.y+dz*(s+.07))])); t+=.42
        for s in(-3.2,3.2):
            q=lines(shapely.affinity.translate(across,dx*s,dz*s).intersection(fast.buffer(-.7))); 
            if q and one is False:
                h=q[0]; hs=shapely.ops.substring(h,0,.47,normalized=True) if s<0 else shapely.ops.substring(h,.53,1,normalized=True)
                paint.append((0,.28,[round(float(v),2) for c in hs.segmentize(1.5).coords for v in c]))
            elif q and s<0: paint.append((0,.28,[round(float(v),2) for c in q[0].segmentize(1.5).coords for v in c]))
trams=[LineString(xy(e["geometry"])) for e in D if e["type"]=="way" and tags(e).get("railway")=="tram" and tags(e).get("service") not in("crossover","siding")]
rails=[[round(float(v),2) for xz in LineString(L).segmentize(2).coords for v in xz] for t in trams for L in lines(t.intersection(AREA.buffer(-1)))]
tm=linemerge(MultiLineString(trams)); tm=sorted(lines(tm),key=lambda l:-l.length); say("tram runs",[int(t.length) for t in tm[:8]],[tuple(map(int,t.coords[0]+t.coords[-1])) for t in tm[:6]])
stops=[PT[id(e)] for e in D if e["type"]=="node" and tags(e).get("railway") in("tram_stop","stop") and (tags(e).get("tram")=="yes" or tags(e).get("railway")=="tram_stop")]
json.dump(dict(runs=[[round(float(v),2) for xz in t.simplify(.03).coords for v in xz] for t in tm if t.length>60],stops=[[round(a,1),round(b,1)] for a,b in stops]),open(OUT/"tram.json","w"))
say("paint",len(paint),"crossings",cw,"rails",len(rails))

# ---------------------------------------------------------------- things
taken=unary_union([fast,solid.buffer(.6)]); shapely.prepare(taken); shapely.prepare(AREA)
P=lambda *k: [(PT[id(e)],tags(e)) for e in D if e["type"]=="node" and any(tags(e).get(a) in b for a,b in k)]
free=lambda q,t=None: AREA.contains(Point(q)) and not (t or taken).contains(Point(q))
canopy=nd.maximum_filter(first,5)-ground
def tree(q):
    i,j=int(q[0]-X0),int(q[1]-Z0); return float(np.clip(canopy[j,i],5,19)) if 0<=i<W and 0<=j<H else 7
R1=lambda q: [round(float(v),2) for v in q]
trees=[R1((*q,tree(q))) for q,g in P(("natural",("tree",))) if free(q,solid)]
def facing(q):
    """Quarter turn towards the nearest road."""
    a=shapely.ops.nearest_points(fast,Point(q))[0]; return math.atan2(a.x-q[0],a.y-q[1])
pts=dict(trees=trees)
for n,k in dict(bollard=[("barrier",("bollard",))],bench=[("amenity",("bench",))],bin=[("amenity",("waste_basket",))],phone=[("man_made",("telephone_box",)),("amenity",("telephone",))],post=[("amenity",("post_box",))],stand=[("amenity",("bicycle_parking",))],stop=[("highway",("bus_stop",))],signal=[("highway",("traffic_signals",))],cabinet=[("man_made",("street_cabinet",))],statue=[("artwork_type",("statue","bust")),("memorial",("statue",))]).items():
    l=[]
    for q,g in P(*k):
        if n=="signal":
            c=shapely.ops.nearest_points(fast.boundary,Point(q))[0]; v=np.array([c.x-q[0],c.y-q[1]]); d=np.linalg.norm(v)
            if d<.3 or d>12: continue
            q=tuple(np.array(q)+v/d*(d+.55))
        if not free(q): continue
        l.append(R1((*q,num(g.get("direction"),None) is not None and math.pi-math.radians(num(g.get("direction"))) or facing(q))))
    pts[n]=l
lamps=[R1((*PT[id(e)],facing(PT[id(e)]))) for e in D if tags(e).get("highway")=="street_lamp" and e["type"]=="node" and free(PT[id(e)])]
for e,g,k,l,w,one in main+[r for r in road if r[2]=="living_street"]:
    t=9; s=1
    while t<l.length-6:
        a,b=l.interpolate(t-.5),l.interpolate(t+.5); s=-s
        q=(a.x-(b.y-a.y)*s*(w/2+.75),a.y+(b.x-a.x)*s*(w/2+.75))
        if free(q) and all((q[0]-o[0])**2+(q[1]-o[1])**2>19**2 for o in lamps): lamps.append(R1((*q,facing(q) if k!="living_street" else math.atan2(a.x-q[0],a.y-q[1]))))
        t+=15
pts["lamp"]=lamps
cars=[]; block=[c[0].buffer(9) for c in cross]+[Point(q).buffer(9) for q,n in juncs.items() if n>2]+[Point(q).buffer(14) for q,g in P(("highway",("bus_stop",)))]+[l.buffer(3) for l in trams]; block=unary_union(block); shapely.prepare(block); inner=fast.buffer(-.15); shapely.prepare(inner)
for e,g,k,l,w,one in main:
    if not parks(e,g,k,w): continue
    for s in ((-1,1) if w>8 else (-1,)):
        t=5
        while t<l.length-4:
            a,b=l.interpolate(t-1),l.interpolate(t+1); u=((b.x-a.x)/2,(b.y-a.y)/2); m_=l.interpolate(t); r=rnd(e["id"],s,round(t,1))
            c=(m_.x-u[1]*s*(w/2-1.1),m_.y+u[0]*s*(w/2-1.1))
            foot=Polygon([(c[0]+u[0]*A-u[1]*B,c[1]+u[1]*A+u[0]*B) for A,B in((2.2,.9),(2.2,-.9),(-2.2,-.9),(-2.2,.9))])
            if r<.62 and not block.contains(Point(c)) and inner.contains(foot): cars.append(R1((*c,math.atan2(u[0],u[1])+(math.pi if s>0 and not one else 0),r/.62)))
            t+=5.6
pts["car"]=cars; say("things",{k:len(v) for k,v in pts.items()})

# walls, fences, hoardings
bars=[]
for e in D:
    g=tags(e); k=g.get("barrier")
    if e["type"]=="way" and k in("fence","wall","retaining_wall","hedge","guard_rail") and len(e["geometry"])>1:
        for l in lines(LineString(xy(e["geometry"])).intersection(AREA.difference(fast).difference(solid))):
            if l.length>1.5: bars.append(dict(k={"fence":0,"guard_rail":0,"hedge":2}.get(k,1),h=min(num(g.get("height"),1.1 if k!="wall" else 1.3),3),p=[round(float(v),2) for xz in l.segmentize(3).coords for v in xz]))
for p in polys(yards.buffer(-.4).difference(fast.buffer(1.5)).difference(solid.buffer(.5)).difference(plaza)):
    if p.area>250:
        for l in lines(p.simplify(.6).exterior.intersection(AREA.buffer(-2))): bars.append(dict(k=3,h=2.4,p=[round(float(v),2) for xz in l.segmentize(3).coords for v in xz]))

# shops: a sign on the wall that faces the street
NAMECOUNT=json.load(open("pipeline/shopkinds.json")); kinds={v:k for k,vs in NAMECOUNT.items() for v in vs}; order=list(NAMECOUNT)
walls=[]; owner=[]
for n,p in enumerate(solids):
    r=list(shapely.geometry.polygon.orient(p).exterior.coords)
    for a,b in zip(r,r[1:]):
        if math.dist(a,b)>3.2: walls.append(LineString([a,b])); owner.append(n)
wt=STRtree(walls); openair=unary_union([fast,plaza,shared,walkways]); shapely.prepare(openair); used={}; shops=[]
for e in D:
    g=tags(e); k=g.get("shop") or g.get("amenity")
    if k not in kinds or num(g.get("level"),0)>0 or str(g.get("level","")).startswith("-"): continue
    q=PT[id(e)] if e["type"]=="node" else tuple(np.mean(xy(e["geometry"]),0)) if e["type"]=="way" else None
    if q is None: continue
    best=None
    for j in wt.query(Point(q).buffer(22)):
        w=walls[j]; d=w.distance(Point(q)); (x1,z1),(x2,z2)=w.coords; L=w.length; nx,nz=(z2-z1)/L,-(x2-x1)/L
        t=min(max(w.project(Point(q)),2.3),L-2.3) if L>4.6 else L/2; c=w.interpolate(t)
        if solid.contains(Point(c.x+nx*1.6,c.y+nz*1.6)): continue
        if not openair.intersects(Point(c.x+nx*3,c.y+nz*3).buffer(3)): continue
        if best is None or d<best[0]: best=(d,j,t,L,c,nx,nz)
    if not best: continue
    d,j,t,L,c,nx,nz=best; wide=min(5.4,L-.5)
    if any(abs(t-o)<wide+.3 for o in used.get(j,[])): continue
    used.setdefault(j,[]).append(t); shops.append(R1((c.x,c.y,nx,nz,wide))+[order.index(kinds[k]),int(rnd(e["id"])*999)])
say("shops",len(shops),"walls",len(walls),"bars",len(bars))

# where a bike can go: 0.5 m grid, 0 blocked, 1 road, 2 paving, 3 grass, 4 steps, 5 water
im=Image.new("L",(W*2,H*2),2)
def put(g,v):
    d=ImageDraw.Draw(im)
    for p in polys(g):
        t=Image.new("1",im.size) if p.interiors else None; dd=ImageDraw.Draw(t) if t else d
        dd.polygon([((x-X0)*2-.5,(z-Z0)*2-.5) for x,z in p.exterior.coords],fill=1 if t else v)
        if t:
            for h in p.interiors: dd.polygon([((x-X0)*2-.5,(z-Z0)*2-.5) for x,z in h.coords],fill=0)
            im.paste(v,mask=t)
put(fast,1); put(grass,3); put(stepz,4)
slope=np.hypot(*np.gradient(ground)); steep=nd.zoom((nd.maximum_filter(slope,3)>.5).astype("u1"),2,order=0)
a=np.array(im); a=np.where((steep>0)&(a!=4),0,a); im=Image.fromarray(a.astype("u1"))
put(water,5); put(solid,0); d=ImageDraw.Draw(im)
for b in bars: d.line([((x-X0)*2,(z-Z0)*2) for x,z in zip(b["p"][::2],b["p"][1::2])],fill=0,width=2)
for c in cars:
    u=(math.sin(c[2]),math.cos(c[2])); put(Polygon([(c[0]+u[0]*A-u[1]*B,c[1]+u[1]*A+u[0]*B) for A,B in((2.1,.85),(2.1,-.85),(-2.1,-.85),(-2.1,.85))]),0)
for n,r in dict(trees=.3,phone=.5,post=.35,statue=.9,signal=.15,lamp=.15,bin=.3,cabinet=.5).items():
    for q in pts[n]: put(Point(q[0],q[1]).buffer(r),0)
mask=np.array(im); mask[:4]=mask[-4:]=0; mask[:,:4]=mask[:,-4:]=0
im=Image.fromarray(mask); im.save(OUT/"mask.png",optimize=True)

# lines to walk on, names of streets
sw=[]
for e,g,k,l in hw:
    if k in("footway","pedestrian") and not under(g) and g.get("area")!="yes" and g.get("footway")!="crossing": sw.append(l)
wl=[l for l in lines(linemerge(MultiLineString([s for s in sw if CORE.contains(s)]))) if l.length>38]
ways=[[round(float(v),2) for xz in l.simplify(.2).coords for v in xz] for l in wl]
strs={}
for e,g,k,l in hw:
    if g.get("name") and not under(g) and (k in WID or k=="pedestrian") : strs.setdefault(g["name"],[]).append([round(float(v),1) for xz in l.simplify(.4).coords for v in xz])
places=[[g["name"],*R1(np.mean(xy(e["geometry"]),0))] for e in D for g in [tags(e)] if e["type"]=="way" and g.get("name") and g.get("highway")=="pedestrian" and g.get("area")=="yes"]
json.dump(dict(x0=X0,z0=Z0,w=W,h=H,cell=CELL,nx=NX,nz=NZ,base=BASE,sun=SUN["dir"],turn=SUN["turn"],styles=S,ranges=ranges,verts=len(V),tris=len(tri)*3,kinds=order),open(OUT/"meta.json","w"))
json.dump(blds,open(OUT/"buildings.json","w"),separators=(",",":"))
json.dump(dict(points=pts,bars=bars,shops=shops,paint=paint,rails=rails,kerb=kerb,ways=ways),open(OUT/"things.json","w"),separators=(",",":"))
json.dump(dict(streets=strs,places=places),open(OUT/"names.json","w"),separators=(",",":"),ensure_ascii=False)
import gzip; pack=lambda n,b:(OUT/n).write_bytes(gzip.compress(b,9))      # not called .gz: some servers unpack those themselves
pack("height.binz",np.round((HG-BASE)*500).astype("<u2").tobytes())
pack("ground.binz",V[:,0].astype("<u4").tobytes()+V[:,1].astype("<u4").tobytes()+V[:,2].astype("<u1").tobytes()+b"\0"*(-len(V)%4)+tri.astype("<u4").tobytes())
say("walk lines",len(ways),"streets",len(strs),"places",len(places)); print({f.name:f.stat().st_size//1024 for f in OUT.iterdir()})
