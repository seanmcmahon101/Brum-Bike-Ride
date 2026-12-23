"""python pipeline/gentle.py [--fresh] [--dry]   After level.py and green.py: no pavement, square or road in the centre may look like a cliff.
Looks at all ground that is DRAWN, also where one cannot ride (level.py shut steep pavement instead of mending it, and so its own check never saw it again).
Moves the land as little as it can until paving and roads climb no more than LIMIT. The steep parts of Victoria Square are flights of steps: they are cut out of the ground mesh and listed in steps.json, and src/steps.js builds real steps there.
tests/pavements.test.mjs checks the result. Starts from the copies in data/plain, so it is safe to run again; --fresh takes new copies, after level.py or bake.py has run."""
import json, gzip, sys, numpy as np, pathlib
from PIL import Image
W="public/world/"; M=json.load(open(W+"meta.json")); X0,Z0,NX,NZ,BASE=(M[k] for k in("x0","z0","nx","nz","base")); LIMIT,GRASS=.083,.26   # along the grid; .083 both ways is 11.7 % across
plain={k:pathlib.Path("data/plain/"+k) for k in("height.binz","ground.binz")}
for k,f in plain.items():
    if "--fresh" in sys.argv or not f.exists(): f.write_bytes(pathlib.Path(W+k).read_bytes())
H0=np.frombuffer(gzip.decompress(plain["height.binz"].read_bytes()),"<u2").reshape(NZ+1,NX+1)/500.; H=H0.copy()
gb=gzip.decompress(plain["ground.binz"].read_bytes()); n=M["verts"]; qx=np.frombuffer(gb,"<u4",n)/50; qz=np.frombuffer(gb,"<u4",n,n*4)/50; cl=np.frombuffer(gb,"u1",n,n*8); tri=np.frombuffer(gb,"<u4",offset=n*9+(4-n%4)%4).reshape(-1,3)
A,C=(np.array(Image.open(W+f"ground-{k}.webp").convert("RGB")) for k in "ac")
tx,tz=qx[tri],qz[tri]; cx,cz=tx.mean(1),tz.mean(1); area=abs((tx[:,1]-tx[:,0])*(tz[:,2]-tz[:,0])-(tz[:,1]-tz[:,0])*(tx[:,2]-tx[:,0]))/2
px,pz=np.minimum((cx*2).astype(int),NX*6-1),np.minimum((cz*2).astype(int),NZ*6-1); grass=(A[pz,px,2]>127)&(cl[tri[:,0]]==1); water=(C[pz,px,1]>127)&(cl[tri[:,0]]==1); i,j=np.minimum((cx/3).astype(int),NX-1),np.minimum((cz/3).astype(int),NZ-1); upper=(cx/3-i)>(cz/3-j)   # which half of its cell a triangle lies in
gx,gz=cx+X0,cz+Z0; vic=(gx>-192.5)&(gx<-108)&(gz>52)&(gz<132)
def slope(H): a,b,c,d=H[j,i],H[j,i+1],H[j+1,i],H[j+1,i+1]; return np.hypot(np.where(upper,b-a,d-c),np.where(upper,d-b,c-a))/3
painted=(C[pz,px,0]>127)&(cl[tri[:,0]]==1)
hard=~grass&~water; s0=slope(H); steps=hard&(cl[tri[:,0]]==1)&((vic&(s0>.115))|(painted&(s0>.15)&vic))
key=(qz*50).round().astype(np.int64)*10**6+(qx*50).round().astype(np.int64); steps&=~np.isin(key[tri],key[cl==0]).any(1)   # not at a kerb: the kerbstones are found from the mesh
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
t=np.flatnonzero(steps); _,lab=connected_components(coo_matrix((np.ones(3*len(t)),(np.repeat(np.arange(len(t)),3),np.unique(key[tri[t]],return_inverse=True)[1].ravel())),(len(t),3*len(t))).tocsr()@coo_matrix((np.ones(3*len(t)),(np.repeat(np.arange(len(t)),3),np.unique(key[tri[t]],return_inverse=True)[1].ravel())),(len(t),3*len(t))).T,directed=False)
steps[t[np.bincount(lab,area[t])[lab]<25]]=False                         # a few steep metres are no flight of steps: those are levelled
kerb=np.isin(key[tri],key[cl==0]).any(1); ek=np.sort(np.stack([key[tri],np.roll(key[tri],-1,1)],2),2); eid=np.unique(ek.reshape(-1,2),axis=0,return_inverse=True)[1].reshape(-1,3)
for _ in range(4):                                                       # fill notches: paving with steps on two sides belongs to the flight
    c=np.bincount(eid[steps].ravel(),minlength=eid.max()+1); steps|=hard&vic&~kerb&(cl[tri[:,0]]==1)&((c[eid]>0).sum(1)>=2)
# how steep may each half cell be? The strictest of what is drawn in it, slivers apart
lim=np.full((2,NZ,NX),9.)
def tighten(sel,v): q=np.zeros((2,NZ,NX)); np.add.at(q,(upper[sel].astype(int),j[sel],i[sel]),area[sel]); lim[(q>.05)&(lim>v)]=v
tighten(grass&~vic,GRASS); tighten(hard&~steps,LIMIT)
fixed=np.zeros((NZ+1,NX+1),bool)
for a,b in zip(j[steps],i[steps]): fixed[a:a+2,b:b+2]=True          # flights of steps stay as surveyed
for a,b in zip(j[water],i[water]): fixed[a:a+2,b:b+2]=True          # the canals keep their level
U,L=lim[1],lim[0]; ex=np.full((NZ+1,NX),9.); ez=np.full((NZ,NX+1),9.)      # upper half: north edge and east edge; lower half: south edge and west edge
ex[:-1]=np.minimum(ex[:-1],U); ez[:,1:]=np.minimum(ez[:,1:],U); ex[1:]=np.minimum(ex[1:],L); ez[:,:-1]=np.minimum(ez[:,:-1],L); w=(~fixed).astype(float)
for k in range(6000):
    P=np.zeros_like(H); N=np.zeros_like(H); worst=0
    for e,a,b in((ex*3,np.s_[:,:-1],np.s_[:,1:]),(ez*3,np.s_[:-1],np.s_[1:])):
        d=H[b]-H[a]; o=d-np.clip(d,-e,e); o=np.where(abs(o)<.002,0,o); t=w[a]+w[b]; o=np.where(t>0,o/np.maximum(t,1),0); worst=max(worst,abs(o).max()); P[a]+=o*w[a]; P[b]-=o*w[b]; N[a]+=(o!=0); N[b]+=(o!=0)
    H+=P/np.maximum(N,1)*1.3
    if worst<.003: break
move=abs(H-H0); print("rounds",k+1,"left over",round(float(worst),3),"m; land moved: most",round(float(move.max()),2),"m, over 0.3 m on",int((move>.3).sum()*9),"m2")
s1=slope(H); r=lambda s,q: [round(float(area[q&(s>v)].sum()),1) for v in(.12,.2,.36)]
for name,q in dict(paving_and_roads=hard&~steps,grass=grass,steps=steps).items(): print(f"{name:17} m2 over 12, 20, 36 %: before",r(s0,q),"after",r(s1,q))
bad=np.flatnonzero(hard&~steps&(s1>.12)); seen=[]
for q in bad[np.argsort(-area[bad]*s1[bad])]:                          # what is left, worst first
    if all(np.hypot(gx[q]-a,gz[q]-b)>12 for a,b in seen):
        seen.append((gx[q],gz[q])); near=bad[np.hypot(gx[bad]-gx[q],gz[bad]-gz[q])<12]
        if len(seen)<16: print("  left at",round(gx[q]),round(gz[q]),"slope",round(float(s1[near].max()),2),"m2",round(float(area[near].sum()),1),"in the square" if vic[q] else "")
H=np.maximum(H,0); z=np.round(H*500).astype("<u2")
if "--dry" not in sys.argv:
    open(W+"height.binz","wb").write(gzip.compress(z.tobytes(),9)); json.dump(np.stack([qx[tri[steps]]*50,qz[tri[steps]]*50],2).round().astype(int).ravel().tolist(),open(W+"steps.json","w"),separators=(",",":"))   # x, z of each corner in 1/50 m from the north-west corner
    keep=tri[~steps]; open(W+"ground.binz","wb").write(gzip.compress(gb[:n*9+(4-n%4)%4]+keep.astype("<u4").tobytes(),9)); M["tris"]=int(keep.size); json.dump(M,open(W+"meta.json","w"),separators=(",",":"))
    from PIL import ImageDraw
    m=Image.open(W+"mask.png"); mode=m.mode; m=np.array(m.convert("L")); f=Image.new("L",(m.shape[1],m.shape[0])); d=ImageDraw.Draw(f)
    for t in tri[steps]: d.polygon([(qx[v]*2,qz[v]*2) for v in t],fill=1)
    m[(np.array(f)==1)&((m==1)|(m==2))]=4; Image.fromarray(m).save(W+"mask.png",optimize=True)      # one rattles down these
    Image.fromarray((((A[...,2]>127)|(C[...,1]>127))*255).astype("u1")[::2,::2]).save("data/lawn.png",optimize=True)      # lawns and water, 1 m to a pixel, for the tests: a lawn may be a bank
    def at(H,x,z): a=np.clip((np.asarray(x)-X0)/3,0,NX-1e-4); b=np.clip((np.asarray(z)-Z0)/3,0,NZ-1e-4); i=a.astype(int); j=b.astype(int); u=a-i; v=b-j; p,q,r,s=H[j,i],H[j,i+1],H[j+1,i],H[j+1,i+1]; return np.where(u>v,p+u*(q-p)+v*(s-q),p+v*(r-p)+u*(s-r))
    B=json.load(open(W+"buildings.json")); down=0
    for b in B:                                                        # walls reach below the lowest ground beside them
        p=np.array(b["p"]).reshape(-1,2); lo=float(at(H,*p.T).min())+BASE-1
        if not b.get("k") and lo<b["y0"]: b["y0"]=round(lo,2); down+=1
    json.dump(B,open(W+"buildings.json","w"),separators=(",",":")); print("steps:",int(steps.sum()),"triangles; walls made longer:",down)
