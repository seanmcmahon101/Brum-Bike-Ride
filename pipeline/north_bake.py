"""python pipeline/north_bake.py [--out folder] [--data folder] [--work folder] [--tiles] [i,j ...]   data/north/land.pkl (north_land.py) -> public/north/: every real house, shop, tree and street of the north as rows for the kits, tile by tile. Format: dev/NORTH-DATA.md. 1:1: footprints, eaves and ridges are the surveyed ones."""
import io, struct, heapq, collections, multiprocessing as mp, mapbox_earcut as earcut
from north_land import *
T=240; PK=WORK/"rows.pkl"; r2=lambda v:round(float(v),2)
PLACES=[("Aston",52.5035,-1.8830),("Nechells",52.4985,-1.8650),("Gosta Green",52.4865,-1.8870),("Gravelly Hill",52.5130,-1.8580),("Salford",52.5095,-1.8650),("Stockland Green",52.5235,-1.8560),("Erdington",52.5245,-1.8385),("Tyburn",52.5130,-1.8330),("Chester Road",52.5345,-1.8310),("Wylde Green",52.5455,-1.8260),("Maney",52.5575,-1.8230),("Sutton Coldfield",52.5640,-1.8230),("Boldmere",52.5430,-1.8420),("Walmley",52.5450,-1.8020),("Ladywood",52.4795,-1.9215),("Brindleyplace",52.4785,-1.9130),("Jewellery Quarter",52.4870,-1.9125),("Five Ways",52.4725,-1.9175),("Edgbaston",52.4700,-1.9235),("Lee Bank",52.4715,-1.9045),("Birches Green",52.5165,-1.8240),("Bromford",52.5100,-1.8280)]
PLACES=[(n,*game(a,b)) for n,a,b in PLACES]; district=lambda x,z: min(PLACES,key=lambda p:(p[1]-x)**2+(p[2]-z)**2)[0]
class Land:
    def __init__(s,d): s.__dict__.update(d)
    def y(s,x,z):
        a=np.clip((np.asarray(x,float)-s.X0)/3,0,s.NX-1e-4); b=np.clip((np.asarray(z,float)-s.Z0)/3,0,s.NZ-1e-4); i=a.astype(int); j=b.astype(int); u=a-i; v=b-j; G=s.G; p,q,r,t=G[j,i],G[j,i+1],G[j+1,i],G[j+1,i+1]; return np.where(u>v,p+u*(q-p)+v*(t-q),p+v*(r-p)+u*(t-r))
def apart(B,h,X0,Z0):
    """Rows of houses that the map has as one long building, two storeys high: cut into houses of about 5.9 m. Only in the new pieces."""
    out=[]
    for p,id,t in B:
        q=[]; c=p.centroid
        if t["building"] in("yes","residential","house","terrace","semidetached_house") and 125<p.area<900 and not any(k in t for k in("shop","office","amenity","name")) and (num(t.get("building:levels")) or 2)<3 and extra(c.x,c.y):
            m=np.array(p.minimum_rotated_rectangle.exterior.coords)[:4]; a,b=m[1]-m[0],m[2]-m[1]; m0=m[0]
            if np.hypot(*a)<np.hypot(*b): m0,a,b=m[1],b,-a
            l,w=np.hypot(*a),np.hypot(*b)
            if l>16.5 and 5.5<w<14 and p.area>.6*l*w:
                x0,z0,x1,z1=p.bounds; x,z=np.meshgrid(np.arange(x0+.5,x1),np.arange(z0+.5,z1)); s=np.stack([x.ravel(),z.ravel()],1); s=s[shapely.contains_xy(p.buffer(-1),s[:,0],s[:,1])]; v=h[np.clip((s[:,1]-Z0).astype(int),0,h.shape[0]-1),np.clip((s[:,0]-X0).astype(int),0,h.shape[1]-1)] if len(s) else np.zeros(1)
                if 3.4<np.median(v)<7.8:
                    n=max(2,round(l/5.9))
                    for k in range(n):
                        g=max(polys(p.intersection(Polygon([m0+a*k/n-b*.1,m0+a*(k+1)/n-b*.1,m0+a*(k+1)/n+b*1.1,m0+a*k/n+b*1.1]))),key=lambda g:g.area,default=None)
                        if g is not None and g.area>20: q.append((shapely.geometry.polygon.orient(g),id*64+k,{**t,"building":"terrace"}))
        out+=q or [(p,id,t)]
    say("rows cut into houses:",len(out)-len(B),"more buildings"); return out
def rows():
    d=pickle.load(open(WORK/"land.pkl","rb")); L=Land(d); road,B=d["road"],d["B"]; main=[r for r in road if r["k"]!="service" and not r["moto"]]; say(len(B),"buildings")
    first,last,dtm=(fill(lidar(k))-BASE for k in("first","last","ground")); X0,Z0=d["X0"],d["Z0"]; H,W=dtm.shape
    B=apart(B,last-dtm,X0,Z0); fast,hard,water,green=(d[k] for k in("fast","hard","water","green")); water=water.union(d["quay"]); shapely.prepare(fast); solid=[b[0] for b in B]; ST=STRtree(solid); ML=[r["l"] for r in main]; MT=STRtree(ML); named=sorted({r["name"] for r in main if r["name"]}); sid={n:i for i,n in enumerate(named)}
    cen=np.array([shapely.get_coordinates(p.centroid)[0] for p in solid]); near=MT.nearest(shapely.points(cen)); foot=shapely.get_coordinates(shapely.line_interpolate_point([ML[k] for k in near],shapely.line_locate_point([ML[k] for k in near],shapely.points(cen))))
    # ---- which way a building looks, and its body: across the front u, back to front v
    works=d["L"]["works"].union(d["L"]["hardland"]); shapely.prepare(works); inworks=shapely.contains_xy(works,cen[:,0],cen[:,1]); shapely.prepare(d["L"]["works"]); factory=shapely.contains_xy(d["L"]["works"],cen[:,0],cen[:,1]); shops=[]
    ot=lambda t:t.get("shop") or (t.get("amenity") if t.get("amenity") in("restaurant","cafe","fast_food","bank","pub","bar","pharmacy","post_office","estate_agent","betting","dentist") else None) or ("office" if "office" in t else None)
    has=[[] for _ in B]
    for e in load():
        t=e.get("tags",{})
        if e["type"]=="node" and ot(t):
            q=Point(*xy([e])[0]); k=ST.query(q,predicate="intersects"); 
            if len(k): has[k[0]].append(ot(t))
            if ot(t)!="office": shops.append((q.x,q.y))
        elif e["type"]=="way" and t.get("shop") and e.get("geometry"): shops.append(tuple(xy(e["geometry"]).mean(0)))
    SH=shapely.STRtree(shapely.points(np.array(shops))); parade=np.zeros(len(B),bool)          # a building on a main or shopping street with shops all round it is a shop too, even if nobody has written that on the map
    for i,(p,id,t) in enumerate(B): r=main[near[i]]; parade[i]=t["building"]=="yes" and p.area>45 and not factory[i] and len(SH.query(p.buffer(38),predicate="intersects"))>=4 and p.distance(ML[near[i]])<r["w"]/2+9 and (r["k"] in("primary","secondary","tertiary","trunk","unclassified","living_street") or "High Street" in(r["name"] or "")) and rnd(id,"shop")<.88
    body=[]; HOME=("residential","house","detached","semidetached_house","semi","terrace","bungalow","yes","maisonette","apartments","flats")
    for i,(p,id,t) in enumerate(B):
        c=np.array(p.exterior.coords); e=np.diff(c,axis=0); l=np.hypot(*e.T); a=np.arctan2(e[:,1],e[:,0]); th=np.angle((l**1.5*np.exp(4j*a)).sum())/4; to=foot[i]-cen[i]; to=to/(np.hypot(*to) or 1); best=None
        nb=[j for j in ST.query(p.buffer(.35)) if j!=i and solid[j].distance(p)<.3 and .4<solid[j].area/p.area<2.5]
        side=[(cen[j]-cen[i])/(np.hypot(*(cen[j]-cen[i])) or 1) for j in nb]
        for q in range(4):
            f=np.array([math.cos(th+q*math.pi/2),math.sin(th+q*math.pi/2)]); s=f@to-(1.6*max(abs(f@m) for m in side) if side else 0)
            if best is None or s>best[0]: best=(s,f)
        f=best[1]; u=np.array([f[1],-f[0]]); body.append((f,u,nb))         # u: to the right when you look at the front from the street is -u; along (cos yaw, -sin yaw)
    say("fronts")
    zz=lambda a,m:a[np.clip((m[:,1]-Z0).astype(int),0,H-1),np.clip((m[:,0]-X0).astype(int),0,W-1)]
    def box_of(i):
        p=solid[i]; f,u,_=body[i]; c=np.array(p.exterior.coords); U,V=c@u,c@f; vs=np.arange(V.min()+.25,V.max(),.5)
        ls=shapely.linestrings([[f*v+u*(U.min()-1),f*v+u*(U.max()+1)] for v in vs]); cut=shapely.intersection(ls,p); b=np.array([(np.nan,np.nan) if shapely.is_empty(q) else ((g:=shapely.get_coordinates(q)@u).min(),g.max()) for q in cut]); w=shapely.length(cut); m=w>.72*np.nanmax(w)
        k=np.flatnonzero(m); runs=np.split(k,np.flatnonzero(np.diff(k)>1)+1); k=max(runs,key=len); a0,a1=np.nanmedian(b[k,0]),np.nanmedian(b[k,1]); v0,v1=vs[k[0]]-.25,min(vs[k[-1]]+.25,V.max()); return a0,a1,v0,v1
    def roof(i,a0,a1,v0,v1,flat=False):
        """eaves and ridge above the ground, from the laser points on the body; None: not there when the plane flew"""
        f,u,_=body[i]; A,Bv=np.meshgrid(np.arange(a0+.7,a1-.6,.8),np.arange(v0+.7,v1-.6,.8)); m=A.ravel()[:,None]*u+Bv.ravel()[:,None]*f
        if len(m)<6: return None
        g=float(np.median(L.y(m[:,0],m[:,1]))); h=np.maximum(zz(last,m),-99)-g; h=h[h>1.6]
        if len(h)<.5*len(m): return None
        a,b=np.percentile(h,15),np.percentile(h,85); s=(b-a)/.7; return float(a-.15*s),float(b+.15*s),float(np.percentile(h,60))
    houses,big,plots=[],[],[]; home=np.zeros(len(B),bool); dim={}
    for i,(p,id,t) in enumerate(B):
        k=t["building"]
        if k in HOME and 27<p.area<(200 if k not in("apartments","flats") else 0) and not has[i] and not parade[i] and not (inworks[i] and k=="yes") and not any(q in t for q in("shop","amenity","office")): 
            q=box_of(i); 
            if 3.2<q[1]-q[0]<17 and 3.8<q[3]-q[2]<15: home[i]=True; dim[i]=q
    say("homes",int(home.sum()))
    comp={}
    def group(i):
        g=[i]; comp[i]=g
        for k in g:
            for j in body[k][2]:
                if home[j] and j not in comp and abs(body[k][0]@body[j][0])>.94: 
                    if body[k][0]@body[j][0]<0: body[j]=(-body[j][0],-body[j][1],body[j][2]); a,b,c,e=dim[j]; dim[j]=(-b,-a,-e,-c)
                    comp[j]=g; g.append(j)
        return g
    G=[group(i) for i in range(len(B)) if home[i] and i not in comp]
    for g in G:                                                            # the row faces the street that most of it faces
        s=sum(float(body[i][0]@((foot[i]-cen[i])/(np.hypot(*(foot[i]-cen[i])) or 1))) for i in g)
        if s<0:
            for i in g: body[i]=(-body[i][0],-body[i][1],body[i][2]); a,b,c,e=dim[i]; dim[i]=(-b,-a,-e,-c)
    street=lambda i:main[near[i]]["name"] or "-"
    narrow=collections.defaultdict(list)
    for g in G:
        for i in g: narrow[street(i)].append((len(g)>2 and dim[i][1]-dim[i][0]<5.7))
    OLD=("Aston","Nechells","Gosta Green","Gravelly Hill","Erdington","Stockland Green","Sutton Coldfield","Maney","Salford"); raw=[]
    for g in G:
        i0=g[0]; st=street(i0); di=district(*cen[i0]); share=np.mean(narrow[st]); h=rnd(st,"age"); victorian=di in OLD and (share>.4 or len(g)>2 and h<.45); ws=[dim[i][1]-dim[i][0] for i in g]
        def row(kind,parts,rw,w=None):
            f,u,_=body[parts[0]]
            for i in parts[1:]: body[i]=(f,u,body[i][2]); dim[i]=box_of(i)         # measured along one and the same line
            q=[dim[i] for i in parts]; a0,a1=min(v[0] for v in q),max(v[1] for v in q); v1=float(np.median([v[3] for v in q])); v0=float(np.median([v[2] for v in q])); raw.append([kind,parts,f,u,a0,a1,v0,v1,rw,victorian,st,di])
        u=body[i0][1]; g.sort(key=lambda i:-float(cen[i]@u))                 # from the left end, seen from the street
        if len(g)==1:
            w=ws[0]; row("semi" if w>10.4 and dim[g[0]][3]-dim[g[0]][2]<w*.86 and rnd(B[i0][1],"p")<.75 else "detached",g,0)
        elif len(g)==2 and 9.4<=sum(ws)<=18.5: row("semi",g,0)
        else:
            for n,i in enumerate(g): row("terrace",[i],1 if n==0 else 3 if n==len(g)-1 else 2)
    for r in raw:                                                          # a terrace house as wide as two is two
        pass
    out=[]
    for kind,parts,f,u,a0,a1,v0,v1,rw,vic,st,di in raw:
        q=[roof(i,*dim[i]) for i in parts]; q=[x for x in q if x]; R=np.mean(q,0) if q else None; n=2 if kind=="terrace" and a1-a0>8.3 else 1; new=R is None; wide=(a1-a0)/n; D=v1-v0
        e,r=(5.1,8.2) if new else (float(R[0]),float(R[1])); e=min(max(e,2.4),10.5); r=min(max(r,e+1.5),e+max(2.2,.62*min(D,wide if kind=="detached" else D)+.6)); h=rnd(st,"age"); y=rnd(parts[0],di,"yy")
        age="new" if new or h>.93 and not vic else "vic" if vic or e>6.4 and di in OLD else ("post" if kind=="terrace" else "inter" if h<.72 else "post")
        if e<3.7 and kind in("detached","semi") and r<7: kind="bungalow" if kind=="detached" else kind
        for m in range(n):
            b1=a1-m*wide; b0=b1-wide; c=u*(b0+b1)/2+f*(v0+v1)/2; w3=rw if n==1 else (0 if False else (1 if m==0 and rw in(0,1) else 3 if m==1 and rw in(0,3) else 2)); out.append([kind,float(c[0]),float(c[1]),math.atan2(f[0],f[1]),wide,D,e,r,age,w3,st,parts,f,u,b0,b1,v1])
    say("rows",collections.Counter(o[0] for o in out),collections.Counter(o[8] for o in out))
    # numbers along the street, and the plot in front
    by=collections.defaultdict(list); merged={}
    for k,o in enumerate(out):
        i=o[11][0]; l=ML[near[i]]; s=1 if float(np.cross(np.append(l.interpolate(min(l.project(Point(foot[i]))+1,l.length)).coords[0],0)-np.append(l.interpolate(max(l.project(Point(foot[i]))-1,0)).coords[0],0),np.append(cen[i]-foot[i],0))[2])>0 else 0; by[(o[10],s)].append(k)
    num_={}
    for (st,s),ks in by.items():
        P=np.array([out[k][1:3] for k in ks]); c=P-P.mean(0); ax=np.linalg.svd(c,full_matrices=False)[2][0] if len(P)>1 else np.array([1,0]); ax=ax*np.sign(ax@np.array([1,.013]))
        for n,k in enumerate(np.array(ks)[np.argsort(c@ax)]): num_[k]=n*2+s
    pave=fast.union(hard); shapely.prepare(pave)
    for k,o in enumerate(out):
        kind,x,z,yaw,w,D,e,r,age,rw,st,parts,f,u,b0,b1,v1=o; s=zlib.crc32(repr((parts,b0>0,round(b0,1))).encode())&65535; houses.append([kind,x,z,yaw,w,D,e,r,age,rw,sid.get(st,0),num_[k],s])
        # gaps at the sides, half of them each; and how far to the pavement
        gap=[]
        for sg,b in((1,b1),(-1,b0)):
            q=u*b+f*(v1-1.5); a,c=q+u*sg*.35,q+u*sg*6; l=LineString([a,c]); j=[m for m in ST.query(l) if m not in parts]; gap.append(min(min([l.distance(Point(a))+shapely.distance(Point(a),solid[m].intersection(l)) if solid[m].intersects(l) else 9 for m in j],default=9)/2+.17,2.6 if kind!="terrace" else 0) if rw!=2 else 0)
        mid=u*(b0+b1)/2+f*v1; l=LineString([mid+f*.1,mid+f*30]); q=l.intersection(pave); F=shapely.distance(Point(mid),q) if not q.is_empty else None
        if F and .35<F<26 and not any(m not in parts for m in ST.query(LineString([mid+f*.4,mid+f*F]),predicate="intersects")):
            hi,lo=b1+gap[0],b0-gap[1]; c=u*(hi+lo)/2+f*(v1+F); plots.append([float(c[0]),float(c[1]),yaw,hi-lo,F,age,kind,s])
    say("plots",len(plots),"of",len(houses))
    KIND=dict(retail="shop",commercial="office",industrial="works",warehouse="works",factory="works",depot="works",storage_tank="works",garage="garage",garages="garage",school="school",college="school",kindergarten="school",university="civic",church="church",chapel="church",place_of_worship="church",mosque="church",temple="church",cathedral="church",apartments="flats",flats="flats",pub="pub",hotel="office",office="office",hospital="civic",civic="civic",public="civic",library="civic",supermarket="retail",maisonette="flats",service="plain",theatre="civic",community_centre="civic",parking="plain")
    boxes={}
    for i,(p,id,t) in enumerate(B):
        if home[i]: continue
        a=p.area; am=t.get("amenity",""); k=KIND.get(t["building"]); q=has[i]; road_d=float(np.hypot(*(foot[i]-cen[i])))
        if am=="place_of_worship": k="church"
        elif am=="pub" or "pub" in q and a>120: k="pub"
        elif am=="school": k="school"
        elif t.get("shop")=="supermarket": k="retail"
        elif t.get("shop") or q or parade[i]: k="shop"
        if k is None: k="garage" if a<48 else "works" if factory[i] and a>250 else ("retail" if a>900 else "office" if a>250 else "plain") if inworks[i] else "flats" if t["building"] in HOME and a<900 else "plain"
        if k=="shop" and a>900: k="retail"
        if a<18: continue
        try: b=box_of(i)
        except Exception: continue
        if b[1]-b[0]<1.6 or b[3]-b[2]<1.6: continue
        R=roof(i,*b); lv=num(t.get("building:levels")); hh=num(t.get("height"))
        if R is None: h=hh or (lv*3.1 if lv else {"garage":2.5,"shop":6.5,"flats":8.6}.get(k,5)); e,r=h,h+(1.8 if k in("shop",) else .3)
        else: e,r,m=R; e=max(e,2.1); r=max(r,e+.2)
        sq=min(b[1]-b[0],b[3]-b[2])
        if r-e>.75*sq or k in("flats","tower","office","retail","plain") and r-e>3.5: e=r=R[2] if R else r          # not a pitched roof: parts of different height
        if k=="retail" and max(e,r)>11 and a<4500 and t["building"] not in("retail","supermarket") and extra(*cen[i]): k="office"       # offices, flats and hotels with a shop in them
        if k in("flats","office","plain") and max(e,r)>24: k="tower"
        q2=p.simplify(.12); c=np.array(shapely.geometry.polygon.orient(q2,1).exterior.coords)[:-1]; f=body[i][0]; fr=[]
        for n in range(len(c)):
            m=c[(n+1)%len(c)]-c[n]; ln=float(np.hypot(*m))
            if ln<1.8: continue
            o=np.array([m[1],-m[0]])/ln; mid=(c[n]+c[(n+1)%len(c)])/2
            if q2.contains(Point(mid+o*.05)): o=-o
            if ST.query(Point(mid+o*.7),predicate="intersects").size: continue
            j=MT.nearest(Point(mid)); g=shapely.get_coordinates(ML[j].interpolate(ML[j].project(Point(mid))))[0]-mid; dl=float(np.hypot(*g)) or 1
            if o@g/dl>.6 and dl<34: fr.append(n)
        flr=max(1,round((lv or max(1,(e+.4)/3.05)))); st=street(i); old=district(*cen[i]) in OLD; h=rnd(st,"age"); age="vic" if k in("church","pub") and rnd(id)<.7 or k in("shop","school","works") and old and rnd(st,id//4)<.6 else "inter" if h<.45 else "post" if h<.85 else "new"
        g=dict(k=k,p=[v for q in c.tolist() for v in q],y=r2(min(L.y(c[:,0],c[:,1]))),e=r2(e),r=r2(max(e,r)),fl=int(flr),age=age,front=fr,s=zlib.crc32(str(id).encode())&65535)
        if t.get("name") and k in("church","school","civic","pub","tower","flats") and k!="pub" and (not extra(*cen[i]) or not any(v in t for v in("shop","office","amenity","tourism","brand","craft","leisure","healthcare")) and re.search(r"(House|Court|Tower|Heights|Mill|Works|Lofts|Place|Cube|Building|Church|Chapel|Cathedral|School|Academy|Library)$",t["name"]) and not re.search(r"Hotel|Hilton|Park Brind|Ltd|Doctor|^Dr ",t["name"])): g["name"]=t["name"][:40]
        big.append((float(cen[i][0]),float(cen[i][1]),g))
    # what a house has beyond its plain box: outriggers, kitchens, garages at the side
    body_of=collections.defaultdict(list)
    for k,o in enumerate(out):
        for i in o[11]: body_of[i].append(k)
    for i,ks in body_of.items():
        rest=solid[i].difference(unary_union([rect(out[k][1],out[k][2],out[k][3],out[k][4],out[k][5]).buffer(.12,join_style="mitre") for k in ks])).buffer(-.45,join_style="mitre").buffer(.45,join_style="mitre")
        for g in polys(rest):
            if g.area<3.5: continue
            g=shapely.geometry.polygon.orient(Polygon(g.simplify(.15).exterior),1); c=np.array(g.exterior.coords)[:-1]; q=shapely.points(g.representative_point().coords)[0]; k=min(ks,key=lambda k:rect(*out[k][1:6]).distance(q)); H_=rect(*out[k][1:6]); o=out[k]
            x0,z0,x1,z1=g.bounds; m=np.array([(a,b) for a in np.arange(x0+.4,x1,.6) for b in np.arange(z0+.4,z1,.6) if g.buffer(-.4).contains(Point(a,b))]); h=None
            if len(m)>3: gy=float(np.median(L.y(m[:,0],m[:,1]))); h=np.maximum(zz(last,m),-99)-gy; h=h[h>1.7]; h=None if len(h)<.5*len(m) else h
            e,r=(2.5,2.8) if h is None else (float(np.percentile(h,20)),float(np.percentile(h,85))); r=min(r,o[7]-.1); e=max(2.1,min(e,r-.15,o[6]+.3)); r=max(r,e+.15)
            big.append((float(q.x),float(q.y),dict(k="wing",p=[v for w in c.tolist() for v in w],y=r2(min(L.y(c[:,0],c[:,1]))),e=r2(e),r=r2(r),fl=2 if e>4.1 else 1,age=o[8],front=[],at=[n for n in range(len(c)) if H_.distance(Point((c[n]+c[(n+1)%len(c)])/2))<.35],hs=houses[k][12],s=zlib.crc32(repr((i,round(q.x,1))).encode())&65535)))
    say("others",collections.Counter(b[2]["k"] for b in big))
    # ---- trees from the first laser echo: every crown is a real one
    top=first-dtm; block=np.array(raster([p.buffer(1.4) for p in solid]+[q["l"].buffer(q["w"]/2+3) for q in d["deck"]]))>0; top=np.where(block,0,top); top[(top<0)|(top>34)|(np.array(raster([d["AREA"]]))==0)|np.isnan(lidar("first"))|np.isnan(lidar("ground"))]=0; sm=nd.gaussian_filter(top,.8); pk5=nd.maximum_filter(sm,5); pk9=nd.maximum_filter(sm,9); dens=nd.uniform_filter((top>2).astype("f4"),3)
    pk=(sm>=pk5)&(sm>2.6)&(dens>.85)&((sm<9)|(sm>=pk9)); zi,xi=np.nonzero(pk); woods=[p.simplify(.6) for p in polys(d["L"]["wood"].difference(U_([fast.buffer(1.5),hard.buffer(.8),water,unary_union([p.buffer(3) for p in solid])]))) if p.area>60]; wt=STRtree(woods) if woods else None
    xs,zs=xi+X0+.5,zi+Z0+.5; pt=shapely.points(xs,zs); ok=~shapely.contains_xy(fast.buffer(.4),xs,zs)&~shapely.contains_xy(water.buffer(.6),xs,zs)
    if wt: ok[wt.query(pt,predicate="within")[0]]=False
    trees=[[float(a),float(b),float(min(top[c,e]*1.02,28)),"",zlib.crc32(f"{a},{b}".encode())&65535] for a,b,c,e,o in zip(xs,zs,zi,xi,ok) if o]; say("trees",len(trees),"woods",len(woods))
    # ---- street furniture
    things={k:[] for k in("lamp","stop","signal","post","bin","bench","cabinet","sign","car","pole")}; D=load(); taken=[]
    def by_kerb(q,out=.55):
        """beside the kerb of the nearest road, looking at it"""
        q=np.array(q); k=MT.nearest(Point(q)); l=ML[k]; c=shapely.get_coordinates(l.interpolate(l.project(Point(q))))[0]; v=q-c; n=float(np.hypot(*v)); 
        if n>16 or n<.2: return None
        v/=n; p=c+v*(main[k]["w"]/2+out)
        for _ in range(8):
            if not fast.contains(Point(p)): break
            p=p+v*.5
        else: return None
        return None if ST.query(Point(p),predicate="intersects").size else (float(p[0]),float(p[1]),math.atan2(-v[0],-v[1]))
    for e in D:
        t=e.get("tags",{})
        if e["type"]!="node": continue
        k="stop" if t.get("highway")=="bus_stop" else "signal" if t.get("highway")=="traffic_signals" else {"post_box":"post","waste_basket":"bin","bench":"bench"}.get(t.get("amenity")) or ("cabinet" if t.get("man_made")=="street_cabinet" else None)
        if k:
            q=by_kerb(xy([e])[0]+(np.array([.3,.3]) if k=="signal" else 0),1.1 if k in("bench","stop") else .6)
            if q: things[k].append(q); taken.append(q[:2])
    cross=unary_union([Point(q).buffer(8) for q in [c for r in main for c in(r["l"].coords[0],r["l"].coords[-1])]]); shapely.prepare(cross); cell=collections.defaultdict(list)
    for r in main:
        l=r["l"]; sd=1; t=6+8*rnd(r["id"],"l"); gapl=26 if r["k"] in("primary","trunk","secondary") else 31; seen=0
        while t<l.length:
            a,b=l.interpolate(max(t-.5,0)),l.interpolate(min(t+.5,l.length)); m=np.array([b.x-a.x,b.y-a.y]); m/=np.hypot(*m) or 1; sd=-sd; q=np.array([(a.x+b.x)/2,(a.y+b.y)/2])+np.array([-m[1],m[0]])*sd*(r["w"]/2+.6); c=(int(q[0]//20),int(q[1]//20))
            if not fast.contains(Point(q)) and not ST.query(Point(q),predicate="intersects").size and all((q[0]-o[0])**2+(q[1]-o[1])**2>17**2 for i in(-1,0,1) for j in(-1,0,1) for o in cell[c[0]+i,c[1]+j]):
                cell[c].append(q); things["lamp"].append((float(q[0]),float(q[1]),math.atan2(m[1]*sd,-m[0]*sd)))
                if rnd(r["id"],round(t))<.07: things["cabinet"].append((float(q[0]+m[0]*4),float(q[1]+m[1]*4),math.atan2(m[1]*sd,-m[0]*sd)))
            t+=gapl/2 if False else gapl*.62
        if r["name"] and r["k"] in("residential","unclassified") and rnd(r["name"],"wires")<.62:       # telephone poles, along one side of the street
            sg=1 if rnd(r["name"],"side")<.5 else -1; t=11+10*rnd(r["id"],"w")
            while t<l.length-4:
                a,b=l.interpolate(t-.5),l.interpolate(t+.5); m=np.array([b.x-a.x,b.y-a.y]); m/=np.hypot(*m) or 1; q=np.array([(a.x+b.x)/2,(a.y+b.y)/2])+np.array([-m[1],m[0]])*sg*(r["w"]/2+.5)
                if not fast.contains(Point(q)) and not ST.query(Point(q),predicate="intersects").size and all((q[0]-o[0])**2+(q[1]-o[1])**2>9 for o in cell[int(q[0]//20),int(q[1]//20)]): things["pole"].append((float(q[0]),float(q[1]),math.atan2(m[1]*sg,-m[0]*sg)))
                t+=36+8*rnd(r["id"],round(t),"w")
        if r["name"] and l.length>25:
            a,b=l.interpolate(7),l.interpolate(8); m=np.array([b.x-a.x,b.y-a.y]); q=np.array([a.x,a.y])+np.array([-m[1],m[0]])*(r["w"]/2+1.7)
            if not fast.contains(Point(q)) and not ST.query(Point(q),predicate="intersects").size: things["sign"].append((float(q[0]),float(q[1]),math.atan2(m[1],-m[0]),sid[r["name"]]))
        if r["k"] in("residential","unclassified") and r["w"]>4.6 and not r["one"]:
            for sg in((-1,1) if r["w"]>=7.4 else (1,) if rnd(r["name"],"park")<.5 else (-1,)):
                t=9.; dn=rnd(r["name"],"cars")*.55+.12
                while t<l.length-9:
                    if rnd(r["id"],sg,round(t,1))<dn*(1 if sg>0 else .45):
                        a,b=l.interpolate(t-1),l.interpolate(t+1); m=np.array([b.x-a.x,b.y-a.y])/2; q=np.array([(a.x+b.x)/2,(a.y+b.y)/2])+np.array([-m[1],m[0]])*sg*(r["w"]/2-.95)
                        if not cross.contains(Point(q)): things["car"].append((float(q[0]),float(q[1]),math.atan2(m[0],m[1])+(math.pi if sg<0 else 0),round(rnd(r["id"],sg,t,"c"),3)))
                    t+=5.9
    say({k:len(v) for k,v in things.items()})
    bars=[]
    for e in D:
        t=e.get("tags",{}); k=t.get("barrier")
        if e["type"]=="way" and k in("fence","wall","retaining_wall","hedge","guard_rail") and len(e["geometry"])>1: bars+=[({"wall":"w","retaining_wall":"w","hedge":"h","guard_rail":"r"}.get(k,"f"),l) for l in lines(LineString(xy(e["geometry"])).difference(fast)) if l.length>1.5]
    # fences between back gardens, where the gardens are mapped
    gd=[q for e in D if e.get("tags",{}).get("leisure")=="garden" and e["type"]=="way" for q in polys(area_of(e)) if 20<q.area<1500]; edge=shapely.union_all([g.exterior for g in gd]) if gd else None; clear=unary_union([p.buffer(.25) for p in solid]+[pave.buffer(.3)]+[shapely.box(-1,-1,0,0)]); fr=unary_union([rect(q[0]-math.sin(q[2])*q[4]/2,q[1]-math.cos(q[2])*q[4]/2,q[2],q[3]+.6,q[4]+1) for q in plots])
    if edge is not None:
        for l in lines(shapely.line_merge(edge.difference(clear).difference(fr))): 
            if l.length>2: bars.append(("h" if rnd(round(l.length,1))<.2 else "f",l.simplify(.15)))
    tram=[l for e in D if e["type"]=="way" and e.get("tags",{}).get("railway")=="tram" and e["tags"].get("tunnel") in(None,"no") and len(e["geometry"])>1 for l in lines(LineString(xy(e["geometry"])).difference(CENTRE))]
    say("walls and fences",len(bars),"gardens",len(gd))
    # ---- the ride from town to Sutton, along real streets
    adj=collections.defaultdict(list); key=lambda c:(round(c[0],1),round(c[1],1)); PEN=dict(motorway=99,motorway_link=99,trunk_link=3,service=4)
    for r in road:
        c=[tuple(q) for q in r["l"].coords]
        for a,b in zip(c,c[1:]): w=math.dist(a,b)*PEN.get(r["k"],1 if r["k"] in("primary","secondary","tertiary","trunk") else 1.25); adj[key(a)].append((key(b),w)); adj[key(b)].append((key(a),w))
    good={key(c) for r in road if r["k"] in("primary","secondary","tertiary","trunk") for c in r["l"].coords}; seen=set(); net=set()          # the way points sit on proper streets of the largest joined-up net
    for n in adj:
        if n in seen: continue
        g=[n]; seen.add(n)
        for a in g:
            for b,w in adj[a]:
                if b not in seen: seen.add(b); g.append(b)
        if len(g)>len(net): net=set(g)
    nodes=[n for n in adj if n in net and n in good]; NP=np.array(nodes); way=[]
    vp=[nodes[int(np.argmin(((NP-np.array(game(*p)))**2).sum(1)))] for p in WAY]
    for a,b in zip(vp,vp[1:]):
        dist={a:0}; prev={}; Q=[(0,a)]
        while Q:
            c,n=heapq.heappop(Q)
            if n==b: break
            if c>dist[n]: continue
            for m,w in adj[n]:
                if c+w<dist.get(m,1e18): dist[m]=c+w; prev[m]=n; heapq.heappush(Q,(c+w,m))
        if b in prev or a==b:
            q=[b]
            while q[-1]!=a: q.append(prev[q[-1]])
            way+=q[::-1][1 if way else 0:]
        else: say("no way from",a,"to",b)
    say("the ride",round(LineString(way).length) if len(way)>1 else 0,"m")
    free=unary_union([l.buffer(1.7) for l in d["tow"]]); gate=unary_union([l.buffer(1.8) for l in d["links"]]); shapely.prepare(free); trees=[t for t in trees if not free.contains(Point(t[0],t[1]))]; bars=[(k,q) for k,l in bars for q in(lines(l.difference(gate)) if l.intersects(gate) else [l]) if q.length>.6]      # towpaths stay clear
    pickle.dump(dict(houses=houses,big=big,plots=plots,trees=trees,woods=woods,things=things,bars=bars,tram=tram,streets=[[n,district(*np.mean([shapely.get_coordinates(r["l"].centroid)[0] for r in main if r["name"]==n],0))] for n in named],sid=sid,spine=[r2(v) for q in way for v in q]),open(PK,"wb"),protocol=5); say("rows saved")
def rect(x,z,yaw,w,d): u,v=(math.cos(yaw),-math.sin(yaw)),(math.sin(yaw),math.cos(yaw)); return Polygon([(x+u[0]*a+v[0]*b,z+u[1]*a+v[1]*b) for a,b in((-w/2,d/2),(w/2,d/2),(w/2,-d/2),(-w/2,-d/2))])
# ---------------------------------------------------------------- one tile
def start():
    global L,R_,TR; d=pickle.load(open(WORK/"land.pkl","rb")); L=Land(d); R_=pickle.load(open(PK,"rb")); m=lambda f:np.load(WORK/f"{f}.npy",mmap_mode="r"); L.surf,L.base=m("surf"),m("base")
    TR=dict(solid=STRtree([b[0] for b in L.B]),road=STRtree([r["l"] for r in L.road]),bars=STRtree([b[1] for b in R_["bars"]]),deck=STRtree([q["l"] for q in L.deck])); L.parts={k:(P:=[q for q in polys(getattr(L,k))],STRtree(P)) for k in("fast","hard","water","green","quay")}
    for k in("plaza","steps","works","site","hardland","parking"): P=polys(L.L[k]); L.parts[k]=(P,STRtree(P))
def pick(k,R): P,t=L.parts[k]; q=[P[i] for i in t.query(R)]; return unary_union([shapely.make_valid(g).intersection(R) for g in q]) if q else Polygon()
def pack(head,blobs):
    out=b""; H={}
    for k,b in blobs.items(): out+=b"\0"*(-len(out)%4); H[k]=[len(out),len(b)]; out+=b
    h=json.dumps(head(H),separators=(",",":"),ensure_ascii=False).encode(); h+=b" "*(-len(h)%4); return gzip.compress(struct.pack("<I",len(h))+h+out,6)
def webp(q,*c): f=io.BytesIO(); Image.merge("RGB",[Image.fromarray(np.clip(x*255+.5,0,255).astype("u1")) for x in c]).save(f,"WEBP",**(dict(quality=q) if q else dict(lossless=True)),method=4); return f.getvalue()
def ras(g,x0,z0,pad=0,k=2,v=1,arr=None):
    n=(T+2*pad)*k; im=Image.new("L",(n,n)) if arr is None else Image.fromarray(arr); 
    for p in polys(g):
        c=lambda r:[((x-x0+pad)*k-.5,(z-z0+pad)*k-.5) for x,z in r.coords]
        if p.interiors:
            t=Image.new("1",(n,n)); d=ImageDraw.Draw(t); d.polygon(c(p.exterior),fill=1)
            for h in p.interiors: d.polygon(c(h),fill=0)
            im.paste(v,mask=t)
        else: ImageDraw.Draw(im).polygon(c(p.exterior),fill=v)
    return np.array(im)
soft=lambda a:nd.gaussian_filter(a.astype("f4"),.7)
def tile(ij):
    i,j=ij; x0,z0=-720+i*T,-600+j*T; R=box(x0,z0,x0+T,z0+T); wide=R.buffer(8); fast=pick("fast",wide); near=[int(k) for k in TR["solid"].query(wide)]; sol=unary_union([L.B[k][0] for k in near] or [Polygon()]); core=unary_union([L.B[k][0].buffer(-.6) for k in near if L.B[k][0].area>170] or [Polygon()]); V,tri={},[]
    def vid(x,z,c): return V.setdefault((round((x-x0)*50),round((z-z0)*50),c),len(V))
    a=np.arange(0,T,3); I,J=map(np.ravel,np.meshgrid(a,a)); x,z=x0+I,z0+J; at=lambda *o:np.stack([np.stack([x+p,z+q],1) for p,q in o],1); tt=np.concatenate([at((0,0),(3,0),(3,3),(0,0)),at((0,0),(3,3),(0,3),(0,0))]).astype(float); tp=shapely.polygons(tt)
    for cls,geo in((0,fast.intersection(R)),(1,R.difference(fast).difference(core))):
        geo=shapely.make_valid(geo); shapely.prepare(geo); full=shapely.covers(geo,tp); part=~full&shapely.intersects(geo,tp)
        for t in tt[full]: tri.append((vid(*t[0],cls),vid(*t[2],cls),vid(*t[1],cls)))
        for g in shapely.intersection(tp[part],geo):
            for p in polys(g):
                rings=[np.array(r.coords)[:-1] for r in[p.exterior,*p.interiors]]; pts=np.concatenate(rings)
                for a_,b_,d_ in earcut.triangulate_float64(pts,np.cumsum([len(r) for r in rings]).astype("u4")).reshape(-1,3):
                    A,B,D=pts[a_],pts[b_],pts[d_]; s=(B[0]-A[0])*(D[1]-A[1])-(B[1]-A[1])*(D[0]-A[0])
                    if abs(s)>1e-3: p1,p2,p3=vid(*A,cls),vid(*B,cls),vid(*D,cls); tri.append((p1,p3,p2) if s>0 else (p1,p2,p3))
    v=np.array(list(V)); gi,gj=(x0-L.X0)//3,(z0-L.Z0)//3; h=L.G[gj:gj+81,gi:gi+81]
    # ---- surfaces, half a metre to a pixel
    hard,water,green=(pick(k,wide) for k in("hard","water","green")); rd=ras(fast,x0,z0,4); sd=(nd.distance_transform_edt(rd)-nd.distance_transform_edt(1-rd))/2; sd=(np.clip(sd,-2,2)-.25*np.sign(sd))[8:-8,8:-8]; rd=rd[8:-8,8:-8]; hd,wa,gn=ras(hard,x0,z0),ras(water,x0,z0),ras(green,x0,z0); st=ras(pick("steps",wide),x0,z0); qy=ras(pick("quay",wide),x0,z0)*(1-rd); wk=ras(unary_union([pick("works",wide),pick("site",wide)]),x0,z0); pz=ras(pick("plaza",wide),x0,z0)*(1-qy)
    moto=unary_union([r["l"].buffer(r["w"]/2+.8) for k in TR["road"].query(wide) if (r:=L.road[k])["moto"]] or [Polygon()]).difference(unary_union([r["l"].buffer(r["w"]/2+2) for k in TR["road"].query(wide) if not (r:=L.road[k])["moto"]] or [Polygon()])); m=np.zeros((480,480),"u1"); m[gn>0]=3; m[hd>0]=2; m[qy>0]=0; m[rd>0]=1; m[(wa>0)&(rd==0)]=5; m[(st>0)&(rd==0)]=4; m[ras(moto.intersection(wide),x0,z0)>0]=0; m[ras(sol,x0,z0)>0]=0
    own=lambda x,z:x0<=x<x0+T and z0<=z<z0+T; loc=lambda l:[r2(v-(z0 if k%2 else x0)) for k,v in enumerate(l)]; flat=lambda c:[v for q in c for v in q]
    bars=[(R_["bars"][k][0],l) for k in TR["bars"].query(R) for l in lines(R_["bars"][k][1].intersection(R))]; im=Image.fromarray(m); dr=ImageDraw.Draw(im)
    for k,l in bars: dr.line([((x-x0)*2,(z-z0)*2) for x,z in l.coords],fill=0,width=2)
    th={k:[q for q in l if own(q[0],q[1])] for k,l in R_["things"].items()}; trees=[t for t in R_["trees"] if own(t[0],t[1])]
    for k,l in th.items():
        for q in l:
            if k=="car": s,c=math.sin(q[2]),math.cos(q[2]); dr.polygon([((q[0]-x0+s*a+c*b)*2,(q[1]-z0+c*a-s*b)*2) for a,b in((2.1,.85),(2.1,-.85),(-2.1,-.85),(-2.1,.85))],fill=0)
            else: w={"cabinet":.5,"stop":.3,"bench":.7}.get(k,.2)*2; dr.ellipse([(q[0]-x0)*2-w,(q[1]-z0)*2-w,(q[0]-x0)*2+w,(q[1]-z0)*2+w],fill=0)
    for t in trees: dr.ellipse([(t[0]-x0)*2-.7,(t[1]-z0)*2-.7,(t[0]-x0)*2+.7,(t[1]-z0)*2+.7],fill=0)
    m=np.array(im)
    # ---- light: how much sky, and does the sun get here
    pad=130; H,W=L.surf.shape; b0,a0=z0-L.Z0-pad,x0-L.X0-pad; ys=np.clip(np.arange(b0,b0+T+2*pad),0,H-1); xs=np.clip(np.arange(a0,a0+T+2*pad),0,W-1); su=np.array(L.surf[ys[0]:ys[-1]+1,xs[0]:xs[-1]+1])[np.ix_(ys-ys[0],xs-xs[0])]; gr=np.array(L.base[ys[0]:ys[-1]+1,xs[0]:xs[-1]+1])[np.ix_(ys-ys[0],xs-xs[0])]; C=np.s_[pad:pad+T,pad:pad+T]; g0=gr[C]
    sh=lambda dz,dx:su[pad+dz:pad+T+dz,pad+dx:pad+T+dx]; sky=np.zeros_like(g0); N=12
    for a in range(N):
        hor=np.zeros_like(g0); dx,dz=math.cos(a*2*math.pi/N),math.sin(a*2*math.pi/N)
        for r in(2,4,6,9,13,18,25,34,46,62): hor=np.maximum(hor,(sh(round(dz*r),round(dx*r))-g0-1)/r)
        sky+=1/(1+hor**2)/N
    lit=np.ones_like(g0); sx,sy,sz=SUN; hl=math.hypot(sx,sz)
    for r in np.arange(1.5,125,1.5): lit*=sh(round(sz/hl*r),round(sx/hl*r))<g0+.3+r*sy/hl
    up=lambda a:nd.zoom(nd.gaussian_filter(a,.8),2,order=1); yl=unary_union([r["l"].buffer(r["w"]/2+1.4,cap_style="flat") for k in TR["road"].query(wide) if (r:=L.road[k])["k"] in("primary","secondary","trunk","tertiary")] or [Polygon()]).intersection(wide)
    gsoft=(1-rd)*(1-hd)*(1-wa)*(1-qy)*(1-(wk>0)*(gn==0)); decks=[]
    for k in TR["deck"].query(R):                                          # kinds: 0 road, 1 rail, 2 footbridge, 3 a road carried by the land
        q=L.deck[k]; p=q["p"]; c=[own(x,z) for x,_,z in p]
        for n in range(len(p)):                                            # each piece belongs to the tile its start lies in
            if c[n] and n+1<len(p):
                if decks and decks[-1][3]==(k,n): decks[-1][2]+=[r2(p[n+1][0]-x0),r2(p[n+1][1]),r2(p[n+1][2]-z0)]; decks[-1][3]=(k,n+1)
                else: decks.append([q["k"],r2(q["w"]),[r2(v) for e in(n,n+1) for v in(p[e][0]-x0,p[e][1],p[e][2]-z0)],(k,n+1)])
    CL=dict(service=0,residential=1,living_street=1,unclassified=2,tertiary=2,secondary=3,primary=4,trunk=4,motorway=5,motorway_link=5)
    head=lambda H:dict(b=H,houses=[[q[0],r2(q[1]-x0),r2(q[2]-z0),round(q[3],4),*map(r2,q[4:8]),*q[8:]] for q in R_["houses"] if own(q[1],q[2])],big=[{**b,"p":loc(b["p"])} for x,z,b in R_["big"] if own(x,z)],plots=[[r2(q[0]-x0),r2(q[1]-z0),round(q[2],4),r2(q[3]),r2(q[4]),*q[5:]] for q in R_["plots"] if own(q[0],q[1])],
        trees=[[r2(t[0]-x0),r2(t[1]-z0),r2(t[2]),*t[3:]] for t in trees],woods=[loc(flat(list(p.exterior.coords)[:-1])) for w in R_["woods"] if w.intersects(R) for p in polys(w.intersection(R)) if p.area>30],things={k:[[r2(q[0]-x0),r2(q[1]-z0),*[round(v,3) for v in q[2:]]] for q in l] for k,l in th.items()},lines=[[k,*loc(flat(l.coords))] for k,l in bars if l.length>.6],
        roads=[[R_["sid"].get(r["name"],-1),CL.get(r["k"].replace("_link",""),2),r2(r["w"]),int(r["one"]),loc(flat(l.coords))] for k in TR["road"].query(R) if not (r:=L.road[k])["drive"] for l in lines(r["l"].intersection(R)) if l.length>1],decks=[q[:3] for q in decks],rail=[loc(flat(l.coords)) for q in L.rail if q.intersects(R) for l in lines(q.intersection(R)) if l.length>1],tram=[loc(flat(l.coords)) for q in R_["tram"] if q.intersects(R) for l in lines(q.intersection(R)) if l.length>1])
    d=pack(head,dict(h=np.round((h+50)*200).astype("<u2").tobytes(),qx=v[:,0].astype("<u2").tobytes(),qz=v[:,1].astype("<u2").tobytes(),cl=v[:,2].astype("u1").tobytes(),ix=np.array(tri,"<u4").tobytes(),mask=m.tobytes(),hard=(((rd>0)|(hd>0)|(st>0))[::2,::2]*1+(st>0)[::2,::2]).astype("u1").tobytes(),a=webp(0,sd/4+.5,soft(pz),soft(gsoft)),bb=webp(88,up(sky),up(lit),np.where(rd>0,ras(yl,x0,z0),0)),c=webp(0,soft(st*(1-rd)),soft(wa*(1-rd)),soft((wk>0)&(rd==0)&(hd==0)&(gn==0))))); (OUT/"t"/f"{i}_{j}.binz").write_bytes(d); return i,j,len(d),len(tri)
SUN=json.load(open("pipeline/sun.json"))["dir"]
if __name__=="__main__":
    a=sys.argv[1:]; only=[tuple(map(int,q.split(","))) for q in a if "," in q]
    if "--tiles" not in a:
        rows(); dt=fill(lidar("ground"))-BASE; la=fill(lidar("last"))-BASE; d=pickle.load(open(WORK/"land.pkl","rb")); s=np.array(raster([b[0] for b in d["B"]]))>0; np.save(WORK/"surf.npy",np.where(s,np.maximum(la,dt),dt).astype("f4")); np.save(WORK/"base.npy",dt.astype("f4")); del dt,la,s,d
    (OUT/"t").mkdir(parents=True,exist_ok=True); todo=only or tiles()
    if not only: [f.unlink() for f in (OUT/"t").glob("*.binz")]
    with mp.Pool(4,start) as p: done=[]; [done.append(q) for q in p.imap_unordered(tile,todo)]
    r=pickle.load(open(PK,"rb"))
    if not only: json.dump(dict(tiles=sorted(q[:3] for q in done),streets=r["streets"],spine=r["spine"],places=[[n,round(x),round(z)] for n,x,z in PLACES]),open(OUT/"index.json","w",encoding="utf8"),separators=(",",":"),ensure_ascii=False)
    say(len(done),"tiles",sum(q[2] for q in done)//1024,"KB",sum(q[3] for q in done)//len(done),"triangles each")
