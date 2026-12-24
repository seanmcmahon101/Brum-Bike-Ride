"""python pipeline/north_land.py [--data folder] [--work folder]   Map data and laser heights of the north -> data/north/land.pkl: heights that no pavement turns into a cliff, surfaces, roads, bridges. Then run north_bake.py.
Everything is in game metres, 1:1: x east, z south, origin and zero height as in the centre."""
import json, glob, time, pickle, gzip, re, zlib, math
from north_area import *
from PIL import Image, ImageDraw
import scipy.ndimage as nd
from shapely import Polygon, LineString, Point, STRtree, box
import shapely.ops
from shapely.ops import unary_union
T0=time.time(); say=lambda *a: print(f"{time.time()-T0:5.0f}s", *a, flush=True)
rnd=lambda *k: zlib.crc32(repr(k).encode())/2**32; BASE=103.
TL=tiles(); I0,I1=min(t[0] for t in TL),max(t[0] for t in TL)+1; J0,J1=min(t[1] for t in TL),max(t[1] for t in TL)+1; X0,Z0=-720+I0*240,-600+J0*240; W,H=(I1-I0)*240,(J1-J0)*240
AREA=unary_union([box(-720+i*240,-600+j*240,-480+i*240,-360+j*240) for i,j in TL]); CENTRE=box(-720,-600,720,600)
def polys(g): return [] if g is None or g.is_empty else [p for p in getattr(g,"geoms",[g]) if p.geom_type=="Polygon" and p.area>.05]
def lines(g): return [] if g is None or g.is_empty else [p for p in getattr(g,"geoms",[g]) if p.geom_type=="LineString" and p.length>.05]
def xy(g): e,n=to_bng.transform([p["lon"] for p in g],[p["lat"] for p in g]); return np.round(np.stack([np.array(e)-ORIGIN[0],ORIGIN[1]-np.array(n)],1),3)
def area_of(e):
    if e["type"]=="way": p=xy(e["geometry"]); return shapely.make_valid(Polygon(p)) if len(p)>3 and (p[0]==p[-1]).all() else None
    if e["type"]=="relation":
        r=[[LineString(xy(m["geometry"])) for m in e["members"] if m.get("geometry") and len(m["geometry"])>1 and (m["role"]=="inner")==q] for q in(False,True)]
        if not r[0]: return None
        a=unary_union(list(shapely.polygonize(r[0]).geoms)); return a.difference(unary_union(list(shapely.polygonize(r[1]).geoms))) if r[1] else a
num=lambda s,d=None: float(m.group()) if (m:=re.search(r"\d+(\.\d+)?",str(s or ""))) else d
def load():
    D={}
    for f in sorted(DATA.glob("osm/*.json")):
        for e in json.load(open(f,encoding="utf8"))["elements"]: D[(e["type"],e["id"])]=e
    return list(D.values())
def lidar(k):
    """1 m to a pixel, the whole area, north at the top."""
    o=np.full((H,W),np.nan,"f4")
    for f in map(str,DATA.glob(f"lidar/{k}_*.tif")):
        a,b=map(int,re.findall(r"_(-?\d+)",f)[-2:]); q=np.array(Image.open(f)).astype("f4")[:1020,:1020]; q[(q<-50)|(q>500)]=np.nan; x,z=-720+a*960-X0,-600+b*960-Z0; u,v=max(0,x),max(0,z); u1,v1=min(W,x+960),min(H,z+960)
        if u1>u and v1>v: o[v:v1,u:u1]=q[30+v-z:30+v1-z,30+u-x:30+u1-x]
    return o
def fill(a):
    m=np.isnan(a)
    if m.any() and not m.all(): i=nd.distance_transform_edt(m,return_distances=False,return_indices=True); a=a[tuple(i)]
    return a
def raster(geoms,v=1,im=None,scale=1):
    im=im or Image.new("L",(W*scale,H*scale)); d=ImageDraw.Draw(im); f=lambda c:[((x-X0)*scale-.5,(z-Z0)*scale-.5) for x,z in c]
    for p in (q for g in geoms for q in polys(g)):
        if p.interiors:
            x0,z0,x1,z1=p.bounds; ox,oz=int((x0-X0)*scale)-2,int((z0-Z0)*scale)-2; t=Image.new("1",(int((x1-x0)*scale)+5,int((z1-z0)*scale)+5)); dd=ImageDraw.Draw(t); g=lambda c:[(x-ox,z-oz) for x,z in f(c)]; dd.polygon(g(p.exterior.coords),fill=1)
            for h in p.interiors: dd.polygon(g(h.coords),fill=0)
            im.paste(v,(ox,oz),t)
        else: d.polygon(f(p.exterior.coords),fill=v)
    return im
# ---- the land as heights every 3 m: steepness, and the level of the water
def corners(c):
    """the nodes of these cells"""
    n=np.zeros((c.shape[0]+1,c.shape[1]+1),bool); n[:-1,:-1]|=c; n[1:,:-1]|=c; n[:-1,1:]|=c; n[1:,1:]|=c; return n
def relax(G,w,ex,ez,hot,C=48):
    """Moves the nodes with weight as little as possible until no edge is steeper than ex, ez allow: square after square, and again those whose neighbours moved."""
    G=G.copy(); NZ,NX=hot.shape; A={(a,b) for a in range(0,NZ,C) for b in range(0,NX,C) if hot[a:a+C,b:b+C].any()}; todo=set(A)
    for r in range(600):
        nxt=set(); worst=0
        for a0,b0 in todo:
            v=np.s_[a0:a0+C+1,b0:b0+C+1]; g=G[v].copy(); q=w[v]; e1=ex[a0:a0+C+1,b0:b0+C]*3; e2=ez[a0:a0+C,b0:b0+C+1]*3; big=0
            for turn in range(12):
                P=np.zeros_like(g); N=np.zeros_like(g); top=0
                for e,a,b in((e1,np.s_[:,:-1],np.s_[:,1:]),(e2,np.s_[:-1],np.s_[1:])):
                    d=g[b]-g[a]; o=d-np.clip(d,-e,e); o[abs(o)<.002]=0; t=q[a]+q[b]; o=np.where(t>0,o/np.maximum(t,1),0); top=max(top,float(abs(o).max())); P[a]+=o*q[a]; P[b]-=o*q[b]; N[a]+=o!=0; N[b]+=o!=0
                if turn==0: big=top
                if top<.003: break
                g+=P/np.maximum(N,1)*1.35
            worst=max(worst,big)
            if big>=.003: G[v]=g; nxt|={(a0+x,b0+y) for x in(-C,0,C) for y in(-C,0,C)}&A
        if r%40==0: say("levelling",r,len(todo),"squares",round(worst,3))
        todo=nxt
        if not todo: break
    return G
def bend(G,w,R,most=.07):
    """No bumps in a road: from one 3 m square to the next the slope of a carriageway (nodes R) changes by no more than `most`. At 18 m/s a wheel leaves the ground from about .12 over 4 m."""
    G=G.copy(); s_=np.s_; tri=[(s_[:,:-2],s_[:,1:-1],s_[:,2:],3.),(s_[:-2],s_[1:-1],s_[2:],3.),(s_[:-2,:-2],s_[1:-1,1:-1],s_[2:,2:],4.243),(s_[:-2,2:],s_[1:-1,1:-1],s_[2:,:-2],4.243)]; at=np.flatnonzero(R); idx=np.zeros(G.shape,int); idx.ravel()[at]=np.arange(len(at)); T=[]
    for a,b,c,l in tri: m=R[a]&R[b]&R[c]; T.append((idx[a][m],idx[b][m],idx[c][m],l*most))
    hot=np.zeros(G.shape); f=G.ravel()[at]
    for a,b,c,e in T: hot.ravel()[at[b[abs(f[a]-2*f[b]+f[c])>e+.02]]]=1
    hot=np.minimum(nd.gaussian_filter(nd.maximum_filter(hot,9),2),1)*R*(w>0); G+=hot*(nd.gaussian_filter(np.where(R,G,0),3)/np.maximum(nd.gaussian_filter(R.astype("f8"),3),1e-6)-G)      # where it is worst, first rolled smooth; then exactly
    g=G.ravel()[at]; q=w.ravel()[at]; n0=None
    for r in range(120):
        P=np.zeros(g.size); N=np.zeros(g.size); big=0; n=0
        for a,b,c,e in T:
            d=g[a]-2*g[b]+g[c]; k=np.flatnonzero(abs(d)>e+.004)
            if not len(k): continue
            a,b,c,d=a[k],b[k],c[k],d[k]; o=d-np.clip(d,-e,e); t=q[a]+4*q[b]+q[c]; o=np.where(t>0,o/np.maximum(t,1),0); n+=len(k); big=max(big,float(abs(o).max()))
            for i,f in((a,-1),(b,2),(c,-1)): P+=np.bincount(i,f*o*q[i],g.size); N+=np.bincount(i,(q[i]>0)*1.,g.size)
        n0=n if n0 is None else n0
        if big<.002: break
        g+=P/np.maximum(N,1)*1.3
    say("bumps in the roads:",n0,"before,",n,"after",r,"rounds"); G.ravel()[at]=g; return G
def still_height(h):
    """The height of still water among laser heights along a canal: water is the one height that comes up again and again, bridges and banks are scattered."""
    h=np.asarray(h); h=h[np.isfinite(h)]
    if len(h)<8: return float(np.percentile(h,30)) if len(h) else None
    b=np.round(h/.05).astype(int); n=nd.uniform_filter1d(np.bincount(b-b.min()).astype("f8"),3,mode="constant"); k=(int(n.argmax())+b.min())*.05; return float(np.median(h[abs(h-k)<.11]))
STREAM,RIVER,LAKE,CANAL=1,2,3,4
def water_levels(WL,WA,water,under,g,xs,zs,far):
    """What height the water has at each node (m, 0 = BASE) and what kind it is. Canals: one height from lock to lock, a lock is full to the height above it. Rivers and streams: level across, never rising on their way down. Lakes: one height."""
    X0,Z0=xs[0],zs[0]; shapely.prepare(under); hole=nd.uniform_filter(np.isnan(lidar("ground"))[4::8,4::8].astype("f4"),5)>.9      # no laser heights at all: there the ground is a guess
    def at(p): x,z=np.floor(p[:,0]-X0).astype(int),np.floor(p[:,1]-Z0).astype(int); ok=(x>=0)&(z>=0)&(x<g.shape[1])&(z<g.shape[0]); return np.where(ok&~hole[np.clip(z//8,0,hole.shape[0]-1),np.clip(x//8,0,hole.shape[1]-1)],g[np.clip(z,0,g.shape[0]-1),np.clip(x,0,g.shape[1]-1)],np.nan)
    def along(l,step): s=np.linspace(0,l.length,max(2,int(l.length/step)+1)); return s,shapely.get_coordinates(shapely.line_interpolate_point(l,s))
    cl=[q for q in WL if q["k"]=="canal"]; own=list(range(len(cl)))        # ---- pounds: canal joined to canal, but not through a lock
    def root(i):
        while own[i]!=i: i=own[i]
        return i
    tr=STRtree([q["l"] for q in cl]); ends=lambda q:(Point(q["l"].coords[0]),Point(q["l"].coords[-1])); touch=[{int(j) for e in ends(q) for j in tr.query(e.buffer(.3),predicate="intersects")}-{i} for i,q in enumerate(cl)]
    for i,q in enumerate(cl):
        for j in touch[i]: touch[j].add(i)
    for i,q in enumerate(cl):
        for j in touch[i]:
            if not q["lock"] and not cl[j]["lock"]: own[root(i)]=root(j)
    smp={}
    for i,q in enumerate(cl): p=along(q["l"],1)[1]; h=at(p); h[shapely.intersects_xy(under,p[:,0],p[:,1])]=np.nan; smp.setdefault(root(i),[]).append(h)
    lev={k:still_height(np.concatenate(v)) for k,v in smp.items()}; Y=np.full(len(cl),np.nan)
    for i,q in enumerate(cl):
        v=[lev[root(j)] for j in touch[i] if not cl[j]["lock"] and lev[root(j)] is not None] if q["lock"] else []; k=max(v) if v else lev[root(i)]; Y[i]=np.nan if k is None else k
        if q["lock"] and v: say("   lock at",[int(c) for c in q["l"].centroid.coords[0]],"from",round(max(v),2),"to",round(min(v),2) if len(v)>1 else "?")
    prof=[]                                                               # ---- rivers and streams, each from its spring down
    for k,win,sig,label in(("river",40,12,RIVER),("stream",12,4,STREAM)):
        for l in lines(shapely.line_merge(shapely.union_all([q["l"] for q in WL if q["k"]==k]),directed=True)):
            s,p=along(l,2); m=np.gradient(p,axis=0); m/=np.maximum(np.hypot(*m.T),1e-6)[:,None]; m=np.stack([-m[:,1],m[:,0]],1); h=np.fmin(np.fmin(at(p),at(p+m*1.5)),at(p-m*1.5)); h[shapely.intersects_xy(under,p[:,0],p[:,1])]=np.nan; ok=np.isfinite(h)
            if ok.sum()<2: continue
            h=np.interp(s,s[ok],h[ok]); h=nd.percentile_filter(h,20,size=max(3,win//2),mode="nearest"); h=nd.gaussian_filter1d(np.minimum.accumulate(h),sig/2,mode="nearest"); prof.append((label,l,s,h))
    # ---- which water is at a node: canals go over rivers
    im=None; lakes=[]; rl=U_([q["l"] for q in WL if q["k"]=="river"]); cu=U_([q["l"] for q in cl if not q["tun"]])
    for v,geo in((STREAM,[q["a"] for q in WL if q["k"]=="stream"]),(RIVER,[q["a"] for q in WL if q["k"]=="river"])): im=raster(geo,v,im)
    kinds=[CANAL if w in("canal","lock","basin") else RIVER if w=="river" else CANAL if a.intersection(cu).length>10 else RIVER if a.intersection(rl).length>10 else LAKE for a,w in WA]
    for v in(RIVER,LAKE,CANAL): im=raster([a for (a,_),k in zip(WA,kinds) if k==v],v,im)
    im=raster([q["a"] for q in cl],CANAL,im); a=np.where(np.array(raster([water.buffer(.5)]))>0,np.array(im),0); NZ,NX=len(zs)-1,len(xs)-1; cell=nd.maximum_filter(a,3)[1::3,1::3]; lab=np.zeros((NZ+1,NX+1),"u1")
    for p in(np.s_[:-1,:-1],np.s_[1:,:-1],np.s_[:-1,1:],np.s_[1:,1:]): lab[p]=np.maximum(lab[p],cell)
    T=np.full(lab.shape,np.nan); node=lambda m:(lambda j,i:(j,i,np.stack([xs[i],zs[j]],1).astype(float)))(*np.nonzero(m))
    j,i,p=node(lab==CANAL)
    if len(j) and cl:                                                     # the water a node belongs to has one height, unless its outline runs through several pounds: then the nearest canal line decides
        body=[a for (a,_),k in zip(WA,kinds) if k==CANAL]+[q["a"] for q in cl if not q["a"].is_empty]; flat=np.full(len(body),np.nan)
        for n,a in enumerate(body):
            k=tr.query(a,predicate="intersects"); v=np.array([cl[c]["l"].intersection(a).length for c in k]); y=Y[k]; ok=np.isfinite(y)&(v>0)
            if ok.any(): m=y[ok][v[ok].argmax()]; flat[n]=m if v[ok][abs(y[ok]-m)<.1].sum()>.85*v[ok].sum() else np.nan
        pt=shapely.points(p); y=flat[STRtree(body).nearest(pt)]; T[j,i]=np.where(np.isnan(y),Y[tr.nearest(pt)],y)
    for label in(RIVER,STREAM):
        P=[q for q in prof if q[0]==label]; j,i,p=node(lab==label)
        if not P or not len(j): continue
        n=STRtree([q[1] for q in P]).nearest(shapely.points(p))
        for k in np.unique(n): m=n==k; T[j[m],i[m]]=np.interp(shapely.line_locate_point(P[k][1],shapely.points(p[m])),P[k][2],P[k][3])
    La=[a for (a,_),k in zip(WA,kinds) if k==LAKE]; j,i,p=node(lab==LAKE)
    if La and len(j):
        ly=[]
        for a in La:
            b=a.buffer(-2) if a.area>200 else a; b=a if b.is_empty else b; x0,z0,x1,z1=b.bounds; x,z=np.meshgrid(np.arange(max(x0,xs[0])+.5,min(x1,xs[-1]),1),np.arange(max(z0,zs[0])+.5,min(z1,zs[-1]),1)); q=np.stack([x.ravel(),z.ravel()],1); q=q[shapely.contains_xy(b,q[:,0],q[:,1])] if len(q) else q; v=still_height(at(q)) if len(q) else None; ly.append(np.nan if v is None else v)
        T[j,i]=np.array(ly)[STRtree(La).nearest(shapely.points(p))]
    lab[np.isnan(T)]=0; return T,lab
def U_(l): l=[g for g in l if g is not None and not g.is_empty]; return unary_union(l) if l else Polygon()
def settle(pin,wet,T,fixed,ex,ez):
    """Which nodes can really have the height of the water: two that hang together by a pavement must not be further apart in height than the pavement may climb between them. Those that contradict each other most give way first, on both sides."""
    ax,az=np.minimum(ex*3,9)*.94,np.minimum(ez*3,9)*.94
    whole=lambda n:n[:-1,:-1]&n[1:,:-1]&n[:-1,1:]&n[1:,1:]
    for r in range(60):
        pin=pin&corners(wet&whole(pin|fixed)); src=pin|fixed; hi=np.where(src,T,1e3).astype("f4"); lo=np.where(src,T,-1e3).astype("f4")
        for _ in range(24):
            for f,s,u in((np.minimum,1,hi),(np.maximum,-1,lo)):
                f(u[:,1:],u[:,:-1]+s*ax,out=u[:,1:],casting="same_kind"); f(u[:,:-1],u[:,1:]+s*ax,out=u[:,:-1],casting="same_kind"); f(u[1:],u[:-1]+s*az,out=u[1:],casting="same_kind"); f(u[:-1],u[1:]+s*az,out=u[:-1],casting="same_kind")
        off=np.where(pin,np.maximum(lo-T,T-hi),0); bad=(off>.02)&(off>.6*nd.maximum_filter(off,9))
        if not bad.any(): break
        pin=pin&~bad
    say("contradictions gone after",r,"rounds"); return pin
def trim(G,water,wet,lab,WL,WA,X0,Z0):
    """Water only where the land is level; what slopes is wall (canals) or bank. Returns the water and the walls."""
    a,b,c,d=G[:-1,:-1],G[:-1,1:],G[1:,:-1],G[1:,1:]; q=np.maximum(np.maximum(lab[:-1,:-1],lab[1:,:-1]),np.maximum(lab[:-1,1:],lab[1:,1:])); tol=np.where(q==STREAM,.12,.05); out=[]
    for m,o in((np.hypot(b-a,d-b)/3>tol,((0,0),(3,0),(3,3))),(np.hypot(d-c,c-a)/3>tol,((0,0),(3,3),(0,3)))): j,i=np.nonzero(m&wet); out.append(shapely.polygons(np.stack([np.stack([X0+i*3.+p,Z0+j*3.+r],1) for p,r in o],1)))
    slope=unary_union(shapely.buffer(np.concatenate(out),.05)); slope=slope.buffer(2.5).buffer(-1.7).simplify(.4); left=U_([p for p in polys(water.difference(slope)) if p.area>12]); cu=U_([q["a"] for q in WL if q["k"]=="canal"]+[a for a,w in WA if w in("canal","lock","basin")]); gone=water.difference(left)
    say("water",int(water.area),"m2, of which",int(gone.area),"became wall or bank"); return left,U_(polys(gone.intersection(cu)))
WID=dict(motorway=11.2,motorway_link=7.2,trunk=7.6,trunk_link=5,primary=7.6,primary_link=5,secondary=7.4,secondary_link=5,tertiary=7,tertiary_link=5,unclassified=6.2,residential=5.6,living_street=5,service=3.8)
FOOT=("footway","path","cycleway","pedestrian","track","bridleway")
if __name__=="__main__":
    D=load(); tags=lambda e:e.get("tags",{}); say(len(D),"things on the map,",len(TL),"tiles")
    dtm,last=fill(lidar("ground")),lidar("last"); last=np.where(np.isnan(last),dtm,last); g=dtm; med=nd.median_filter(g[::1,::1],5); g=np.where(abs(g-med)>2.5,med,g); del med; say("heights",float(g.min()),float(g.max()))
    def at(a,p): x=np.clip((p[:,0]-X0).astype(int),0,W-1); z=np.clip((p[:,1]-Z0).astype(int),0,H-1); return a[z,x]
    road,deck,dam,rail,foot=[],[],[],[],[]
    for e in D:
        t=tags(e); k=t.get("highway")
        if e["type"]!="way" or len(e["geometry"])<2: continue
        neg=str(t.get("layer","")).startswith("-"); br=t.get("bridge") not in(None,"no"); tun=t.get("tunnel") in("yes","building_passage","covered") or t.get("indoor")=="yes"; l=LineString(xy(e["geometry"]))
        if l.length<1 or not l.intersects(AREA): continue
        if t.get("railway") in("rail","light_rail"):
            if tun: continue
            if br: deck.append(dict(k=1,l=l,w=4.6))
            else: rail.append(l)
            continue
        if k in FOOT and t.get("area")!="yes" and not tun and t.get("footway")!="crossing":
            if br:
                p=np.array(l.segmentize(2).coords)
                if np.median(at(last,p)-at(g,p))>2.5: deck.append(dict(k=2,l=l,w=2.6))
                else: foot.append((l,num(t.get("width"),2.),k))
            else: foot.append((l,num(t.get("width"),2.2 if k!="track" else 3),k))
            continue
        if k not in WID or (tun and k!="service") or t.get("area")=="yes" or t.get("service")=="drive-through": continue
        one=t.get("oneway")=="yes" or k.startswith("motorway"); n=num(t.get("lanes")); w=num(t.get("width")) or (n*(3.65 if k=="motorway" else 3.2)+(2.6 if k.startswith("motorway") else .6) if n else WID[k]*(.66 if one and not k.startswith(("motorway","trunk")) and not k.endswith("link") and k!="service" else 1)); w=min(max(w,3.2),17)
        r=dict(id=e["id"],l=l,k=k,w=w,one=one,name=t.get("name",""),ref=t.get("ref",""),lanes=n,moto=k.startswith("motorway"),parking=t.get("service")=="parking_aisle",drive=t.get("service")=="driveway")
        if br:
            p=np.array(l.segmentize(2).coords); up=np.median(at(last,p)-at(g,p))
            if r["moto"] or (up>2.5 and l.length>75): deck.append(dict(k=0,l=l,w=w+1.6,r=r)); continue
            r["dam"]=True; dam.append((l,w/2+2.6,r))
        road.append(r)
    say("roads",len(road),"decks",len(deck),"small bridges",len(dam),"paths",len(foot))
    RT=STRtree([r["l"] for r in road]); keep=[]
    for l,b,r in dam:                                                     # over another street that one rides on: a real bridge deck, and the street below stays open
        mid=l.buffer(-0) if l.length<8 else shapely.ops.substring(l,2,l.length-2); under=[road[i] for i in RT.query(mid,predicate="intersects") if road[i] is not r and not road[i]["moto"] and road[i]["k"]!="service" and not road[i].get("dam") and road[i]["l"].distance(Point(l.coords[0]))>1 and road[i]["l"].distance(Point(l.coords[-1]))>1]
        if under: deck.append(dict(k=0,l=l,w=b*2-5.2+1.6,r=r)); r["gone"]=True; print("   bridge over a street:",r["name"] or r["k"],"over",under[0]["name"] or under[0]["k"],[int(v) for v in l.centroid.coords[0]])
        else: keep.append((l,b,r))
    dam=keep; road=[r for r in road if not r.get("gone")]; ends=[Point(q) for l,_,_ in dam for q in(l.coords[0],l.coords[-1])]; RT=STRtree([r["l"] for r in road])
    own=[r["l"].buffer(r["w"]/2+3,cap_style="flat") for i in {int(i) for q in ends for i in RT.query(q.buffer(.6),predicate="intersects")} for r in[road[i]] if not r["moto"]]+[l.buffer(b+.4,cap_style="flat") for l,b,_ in dam]; cutting=unary_union([l.buffer(b+7,cap_style="flat") for l,b,_ in dam]).difference(unary_union(own)) if dam else Polygon()
    links=[LineString([(a-(c-a)/l*1.5,b-(e-b)/l*1.5),(c+(c-a)/l*1.5,e+(e-b)/l*1.5)]) for a,b,c,e in LINKS for l in[math.hypot(c-a,e-b)]]; foot+=[(l,2.8,"footway") for l in links if l.intersects(AREA)]
    canal=unary_union([LineString(xy(e["geometry"])).buffer(11) for e in D if e["type"]=="way" and e.get("tags",{}).get("waterway")=="canal" and len(e["geometry"])>1]); shapely.prepare(canal); tow=[extra(*l.interpolate(.5,normalized=True).coords[0]) and l.length>8 and l.intersection(canal).length>.7*l.length for l,_,_ in foot]
    foot=[(l,max(w,3.2) if o else w,k) for (l,w,k),o in zip(foot,tow)]; cutting=cutting.difference(unary_union([l.buffer(1.5) for l in links]))
    g0=g; under=unary_union([l.buffer(b+2) for l,b,_ in dam]) if dam else Polygon()
    if dam:                                                               # a small bridge: the road carries on level over the canal or the railway
        im=Image.new("L",(W,H)); im=raster([l.buffer(b,cap_style="flat") for l,b,_ in dam],1,im); m=np.array(im)>0; o=nd.maximum_filter(nd.median_filter(np.where(m,last,g),5),3); g=np.where(m,np.clip(o,g,g+9),g)
    for l,b,r in dam: p=np.array(l.segmentize(3).coords); deck.append(dict(k=3,l=l,w=round(b*2,2),p=np.column_stack([p[:,0],at(nd.gaussian_filter(g,1) if False else g,p)-BASE,p[:,1]]).round(2)))      # the land carries this road; the kit builds the walls and parapets at its sides
    for d in deck:
        if "p" in d: continue
        p=np.array(d["l"].segmentize(6).coords); h=np.array([np.nanpercentile(last[max(0,int(z-Z0)-2):int(z-Z0)+3,max(0,int(x-X0)-2):int(x-X0)+3],70) if 0<=x-X0<W and 0<=z-Z0<H else np.nan for x,z in p]); q=np.isnan(h)
        if q.all(): h=at(g,p)
        elif q.any(): h[q]=np.interp(np.flatnonzero(q),np.flatnonzero(~q),h[~q])
        d["p"]=np.column_stack([p[:,0],nd.gaussian_filter1d(nd.median_filter(h,5,mode="nearest"),1.5,mode="nearest")-BASE,p[:,1]]).round(2)
    # ---- buildings and surfaces
    B=[]
    for e in D:
        t=tags(e); k=t.get("building")
        if not k or k in("no","bridge","roof","canopy","construction") or t.get("location")=="underground" or str(t.get("layer","")).startswith("-") or e["type"]=="node": continue
        a=area_of(e)
        if a is None or not a.intersects(AREA): continue
        for p in polys(a.difference(CENTRE) if a.intersects(CENTRE) else a):
            if p.area>9: B.append((shapely.geometry.polygon.orient(p.buffer(0) if not p.is_valid else p),e["id"],t))
    B.sort(key=lambda b:-b[0].area); T=STRtree([b[0] for b in B]); drop=set()      # the same building drawn twice
    for i,(p,_,_) in enumerate(B):
        for j in T.query(p):
            if j<i and j not in drop and B[j][0].intersection(p).area>.6*p.area: drop.add(i); break
    B=[b for i,b in enumerate(B) if i not in drop and b[0].geom_type=="Polygon"]; solid=[b[0] for b in B]; ST=STRtree(solid); say("buildings",len(B))
    U=lambda l: unary_union(l) if l else Polygon()
    drv=[r for r in road if not r["drive"]]; fast=U([r["l"].buffer(r["w"]/2,cap_style="round" if r["k"]!="service" else "flat") for r in drv]).buffer(2.2).buffer(-4.2).buffer(2.0); fast=U([fast]+[r["l"].buffer(r["w"]/2) for r in drv]).buffer(.6).buffer(-.6)
    L=dict(park=[],lawn=[],wood=[],water=[],hardland=[],parking=[],garden=[],plaza=[],steps=[],works=[],site=[],pitch=[],grave=[],school=[],res=[])
    WL,WA=[],[]                                                           # waterways as lines, water as areas
    for e in D:
        t=tags(e)
        if e["type"]=="node" or t.get("building") : continue
        lay=str(t.get("layer","0")).startswith("-"); ww=t.get("waterway"); hwy=t.get("highway")
        if e["type"]=="way" and ww in("canal","river","stream") and len(e["geometry"])>1: WL.append(dict(l=LineString(xy(e["geometry"])),k=ww,tun=t.get("tunnel") not in(None,"no"),lock=t.get("lock")=="yes",aq=t.get("bridge") not in(None,"no"))); continue
        if hwy=="steps" and e["type"]=="way" and not lay and t.get("indoor")!="yes" and len(e["geometry"])>1: L["steps"].append(LineString(xy(e["geometry"])).buffer(min(num(t.get("width"),2),8)/2,cap_style="flat")); continue
        a=area_of(e)
        if a is None or not a.intersects(AREA): continue
        lu,le,na,am=t.get("landuse"),t.get("leisure"),t.get("natural"),t.get("amenity")
        if hwy in("pedestrian","footway") or t.get("place")=="square": L["plaza"].append(a)
        elif am=="parking" and t.get("parking") not in("multi-storey","underground"): L["parking"].append(a)
        elif le=="garden": L["garden"].append(a)
        elif na=="wood" or lu=="forest": L["wood"].append(a)
        elif na=="water" and not lay: L["water"].append(a); WA.append((a,t.get("water","")))
        elif lu=="cemetery" or am=="grave_yard": L["grave"].append(a)
        elif le in("park","nature_reserve","golf_course","common","recreation_ground") or lu in("recreation_ground","allotments","village_green","meadow","farmland"): L["park"].append(a)
        elif le in("pitch","playground","track"): L["pitch"].append(a)
        elif lu in("grass","flowerbed") or na in("scrub","grassland","heath"): L["lawn"].append(a)
        elif lu in("industrial","railway") : L["works"].append(a) if lu=="industrial" else None
        elif lu in("retail","commercial"): L["hardland"].append(a)
        elif lu in("construction","brownfield"): L["site"].append(a)
        elif am in("school","college","hospital","university") : L["school"].append(a)
        elif lu=="residential": L["res"].append(a)
    mapped=U([shapely.make_valid(a) for a in L["water"]]).buffer(.3); shapely.prepare(mapped)
    for q in WL:                                                          # a line becomes water only where nobody has drawn the water itself: a lock is 2.4 m wide, not as wide as the canal
        q["a"]=Polygon() if q["tun"] or not q["l"].intersects(AREA) else q["l"].difference(mapped).buffer(1.2 if q["lock"] else dict(canal=4.5,river=3.6,stream=1)[q["k"]],cap_style="flat"); L["water"].append(q["a"])
    L={k:U([shapely.make_valid(a) for a in v]) for k,v in L.items()}; say("land use")
    S1=U([p.buffer(.9) for p in solid]); shapely.prepare(S1); S0=U([p.buffer(.01) for p in solid]); shapely.prepare(S0)
    main=[r for r in road if r["k"] not in("service",) and not r["moto"]]
    fast=fast.union(L["parking"].buffer(-.2)).difference(S1); fast=U([p for p in polys(fast) if p.area>18]).simplify(.08).difference(CENTRE).intersection(AREA.buffer(24)).difference(cutting); say("carriageways",int(fast.area))
    # round offices, halls and shops in the new pieces the ground is paved, where the map does not say that it is anything else
    CIVIL=("office","commercial","hotel","retail","civic","public","convention_centre","concert_hall","mall","theatre","parking","train_station","hospital","university","college","government","supermarket","museum","arena","stadium")
    def high(p): x0,z0,x1,z1=p.bounds; x,z=np.meshgrid(np.arange(x0+1,x1,3),np.arange(z0+1,z1,3)); q=np.stack([x.ravel(),z.ravel()],1); q=q[shapely.contains_xy(p,q[:,0],q[:,1])] if len(q) else q; return float(np.median(at(last,q)-at(g,q))) if len(q) else 0
    court=[p for p,_,t in B if p.area>150 and extra(*p.centroid.coords[0]) and (t["building"] in CIVIL or p.area>350 and ("office" in t or "shop" in t or "amenity" in t) or t["building"]=="yes" and p.area>350 and high(p)>13)]
    court=U([p.buffer(17) for p in court]).buffer(-8).difference(U([L[k] for k in("lawn","park","garden","wood","pitch","grave","works")])).intersection(U([box(-720+i*240,-600+j*240,-480+i*240,-360+j*240) for i,j in TL if (i,j) in EXTRA])); say("forecourts",int(court.area))
    walk=U([r["l"].buffer(r["w"]/2+(2.1 if r["k"] in("residential","living_street","unclassified") else 2.8)) for r in main]+[p.buffer(3.2) for p,_,t in B if t["building"] in("retail","commercial","supermarket") or "shop" in t]); paths=U([l.buffer(w/2) for l,w,k in foot])
    g3=nd.gaussian_filter(g,2)[1::3,1::3]; q=nd.binary_opening(np.hypot(*np.gradient(g3,3.))>.2); q&=np.array(raster([L["works"],L["hardland"]]))[1::3,1::3]>0; bank=[]      # embankments in works and yards are banks with grass, not paving
    for j in np.flatnonzero(q.any(1)): r=np.flatnonzero(np.diff(np.concatenate(([0],q[j].astype("i1"),[0])))); bank+=[box(X0+a*3,Z0+j*3,X0+b*3,Z0+j*3+3) for a,b in zip(r[::2],r[1::2])]
    bank=U(bank).buffer(1.5).simplify(1.6); L["works"]=L["works"].difference(bank); L["hardland"]=L["hardland"].difference(bank); say("banks",int(bank.area))
    hard=U([walk,paths,court,L["plaza"],L["steps"],L["hardland"].difference(U([L["lawn"],L["park"],L["garden"]])),L["works"].difference(L["lawn"]),L["school"].intersection(U([p.buffer(9) for p,_,t in B if t["building"] in("school","college","hospital","university","yes")]))])
    hard=hard.difference(U([L["water"],L["wood"].difference(U([walk,paths]))])).union(L["steps"]).difference(CENTRE).difference(fast).intersection(AREA.buffer(24)).difference(cutting); hard=hard.union(U([hard,fast]).buffer(.85).buffer(-.87).difference(U([fast,L["water"],L["garden"]]).buffer(.01))).intersection(AREA.buffer(24)).difference(CENTRE).difference(cutting)      # no ribbons of grass narrower than a stride
    water=L["water"].difference(U([fast,walk,S0])).difference(CENTRE); green=U([L[k] for k in("park","lawn","wood","pitch","grave")]+[bank]).union(L["school"]).difference(U([hard,fast,water,S0])); say("pavements",int(hard.area),"green",int(green.area),"water",int(water.area))
    # ---- the land: nothing one drives or walks on may be a cliff
    wm=np.array(raster([water]))>0; g=np.where(wm,nd.percentile_filter(g,30,9),g); g=nd.gaussian_filter(g,1.6); NX,NZ=W//3,H//3; gx=np.clip(np.arange(NX+1)*3,0,W-1); gz=np.clip(np.arange(NZ+1)*3,0,H-1); G=(g[np.ix_(gz,gx)]-BASE).astype("f8"); xs,zs=X0+np.arange(NX+1)*3,Z0+np.arange(NZ+1)*3
    M=json.load(open("public/world/meta.json")); HC=np.frombuffer(gzip.decompress(open("public/world/height.binz","rb").read()),"<u2").reshape(M["nz"]+1,M["nx"]+1)/500.
    XX,ZZ=np.meshgrid(xs,zs); cx,cz=np.clip(XX,-720,720),np.clip(ZZ,-600,600); far=np.hypot(XX-cx,ZZ-cz); hc=HC[((cz+600)/3).round().astype(int),((cx+720)/3).round().astype(int)]; near=(cx>=X0)&(cx<=X0+W)&(cz>=Z0)&(cz<=Z0+H); gi=np.clip((cz-Z0)/3,0,NZ).round().astype(int),np.clip((cx-X0)/3,0,NX).round().astype(int)
    k=np.clip(1-far/60,0,1)*near; k=k*k*(3-2*k); G0=G.copy(); G=G+k*(hc-G0[gi]); G[far==0]=hc[far==0]; say("centre and north meet; they were apart by up to",round(float(abs(hc-G0)[(far==0)&near].max()),2),"m, half of it under",round(float(np.median(abs(hc-G0)[(far==0)&(near)])),2))
    fixed=(far==0); hm=np.array(raster([hard],1,raster([fast])))>0; hm=nd.binary_dilation(hm)&~(np.array(raster([cutting]))>0); c=hm.reshape(NZ,3,NX,3).any((1,3)); st=np.array(raster([L["steps"].buffer(1)]))>0; s=st.reshape(NZ,3,NX,3).any((1,3))
    lim=np.where(c,.08,np.where(s,.4,1.2)); lim[s]=np.where(c[s],.08,.4)
    aq=[q["l"].buffer(7,cap_style="flat") for q in WL if q["aq"]]; aq=np.array(raster(aq))[1::3,1::3]>0 if aq else np.zeros(c.shape,bool); lim[nd.binary_dilation(aq,iterations=3)&(lim>1)]=3; aq=corners(aq)      # beside an aqueduct it goes down like a wall
    ex=np.full((NZ+1,NX),9.); ez=np.full((NZ,NX+1),9.); ex[:-1]=lim; ex[1:]=np.minimum(ex[1:],lim); ez[:,:-1]=lim; ez[:,1:]=np.minimum(ez[:,1:],lim); before=G.copy()
    def slope(G): a,b,cc,d=G[:-1,:-1],G[:-1,1:],G[1:,:-1],G[1:,1:]; return np.maximum(np.hypot(b-a,d-b),np.hypot(d-cc,cc-a))/3
    # first the land as the streets and paths want it, then the water with its own heights, and the land fitted to it
    G=relax(G,(~fixed).astype("f8"),ex,ez,lim<1); say("streets and paths levelled")
    street=np.array(raster([fast,walk.intersection(hard)]))>0; street=nd.binary_dilation(street).reshape(NZ,3,NX,3).any((1,3)); T_,lab=water_levels(WL,WA,water,under,g0-BASE,xs,zs,far); pin=(lab>0)&~fixed
    t=np.where(pin,T_,G); dev=np.minimum(abs(G-t),abs(before-t)); pin&=~(((corners(street)&(dev>.45))|(corners(c)&(dev>1.1)))&~aq);      # on an aqueduct the towpath goes up with the water
    wet=np.array(raster([water.buffer(.5)])).reshape(NZ,3,NX,3).any((1,3)); n0=int(corners(wet).sum())
    pin=settle(pin,wet,np.where(pin,T_,G),fixed,ex,ez); G=np.where(pin,T_,G); w=(~fixed&~pin).astype("f8"); side=nd.maximum_filter(np.where(pin,T_,-1e3),5); G=np.where((w>0)&(G<side)&(G>side-1),side,G)      # nobody walks lower than the water beside them, unless it runs along an embankment
    G=relax(G,w,ex,ez,(lim<1)|wet); road_=corners(np.array(raster([fast])).reshape(NZ,3,NX,3).any((1,3)))
    for r in range(12): G=relax(bend(G,w,road_),w,ex,ez,(lim<1)|wet)
    G=relax(bend(G,w,road_),w,np.maximum(ex,.082),np.maximum(ez,.082),(lim<1)|wet)                                                     # the last word: a few hollows keep their round bottom and are 8.2 % beside it: 12 % at most across both ways
    say("water levels hold at",int((pin&corners(wet)).sum()),"of",n0,"nodes")
    water,quay=trim(G,water,wet,lab,WL,WA,X0,Z0); quay=quay.difference(U([fast,hard,S0]))
    c=c&(np.array(raster([AREA]))[1::3,1::3]>0); s0,s1=slope(before),slope(G); say("paved m2 over 12, 20, 36 %: before",[int((c&(s0>v)).sum()*9) for v in(.12,.2,.36)],"after",[int((c&(s1>v)).sum()*9) for v in(.12,.2,.36)],"land moved at most",round(float(abs(G-before).max()),1),"m")
    a_,b_,c_,d_=G[:-1,:-1],G[:-1,1:],G[1:,:-1],G[1:,1:]; near=nd.binary_dilation(hm.reshape(NZ,3,NX,3).any((1,3)),iterations=2); bad=[]      # what is still steep, at the sides of bridges, is bank and not pavement
    for m,o in((np.hypot(b_-a_,d_-b_)/3>.12,((0,0),(3,0),(3,3))),(np.hypot(d_-c_,c_-a_)/3>.12,((0,0),(3,3),(0,3)))):
        j,i=np.nonzero(m&near); bad.append(shapely.polygons(np.stack([np.stack([X0+i*3.+p,Z0+j*3.+q],1) for p,q in o],1)))
    bad=np.concatenate(bad); hit=np.zeros(len(bad),bool)
    for f in(fast,hard): shapely.prepare(f); hit|=shapely.intersects(f,bad)
    bad=unary_union(shapely.buffer(bad[hit],.3)).difference(L["steps"]); say("steep scraps taken out of road and pavement, m2",[int(bad.intersection(f).area) for f in(fast,hard)]); fast=fast.difference(bad); hard=hard.difference(bad); green=green.union(bad)
    pickle.dump(dict(links=links,tow=[f[0] for f,o in zip(foot,tow) if o]+links,G=G.astype("f4"),X0=X0,Z0=Z0,W=W,H=H,NX=NX,NZ=NZ,TL=TL,road=road,deck=deck,rail=rail,foot=foot,B=B,fast=fast,hard=hard,water=water,quay=quay,green=green,L=L,AREA=AREA),open(WORK/"land.pkl","wb"),protocol=5); say("saved")
