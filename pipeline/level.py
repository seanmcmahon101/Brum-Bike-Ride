"""python pipeline/level.py   Last step after bake.py: takes the lumps out of the streets.
The survey has no ground under buildings, cuttings and building sites, so the baked heights guess there, and blurring let those guesses tilt the pavements beside them.
Here the roads (which the survey sees well) hold the land in place, buildings hold nothing, and no pavement or road may be steeper than a real one. Real drops (underpasses, the railway) become one short wall.
Reads the baked originals in data/baked, writes public/world/{height.binz, buildings.json, mask.png}. Needs only numpy and Pillow."""
import json, gzip, time, sys, numpy as np
from PIL import Image, ImageDraw
T0=time.time(); say=lambda *a: print(f"{time.time()-T0:5.1f}s",*a,flush=True)
SRC,OUT="data/baked/","public/world/"
M=json.load(open(OUT+"meta.json")); X0,Z0,W,H,C,NX,NZ,BASE=(M[k] for k in("x0","z0","w","h","cell","nx","nz","base"))
HG=np.frombuffer(gzip.decompress(open(SRC+"height.binz","rb").read()),"<u2").reshape(NZ+1,NX+1)/500.
B=json.load(open(SRC+"buildings.json")); mask=np.array(Image.open(SRC+"mask.png").convert("L")); things=json.load(open(SRC+"things.json"))
PAVE,ROAD,STEEP=.075,.08,.36                   # slope limits along the grid

# ---- what is where, half a metre a pixel: 0 road, 1 raised (paving, grass), 9 nothing drawn (buildings)
gb=gzip.decompress(open(OUT+"ground.binz","rb").read()); n=M["verts"]; qx=np.frombuffer(gb,"<u4",n)/50; qz=np.frombuffer(gb,"<u4",n,n*4)/50; cl=np.frombuffer(gb,"u1",n,n*8); tri=np.frombuffer(gb,"<u4",M["tris"],n*9+(4-n%4)%4).reshape(-1,3)
im=Image.new("L",(W*2,H*2),9); d=ImageDraw.Draw(im); P=np.stack([qx*2-.5,qz*2-.5],-1)[tri].reshape(-1,6).tolist(); c0=cl[tri[:,0]].tolist()
for p,c in zip(P,c0): d.polygon(p,fill=c)
kind=np.array(im)
hoard=Image.new("L",(W*2,H*2)); d=ImageDraw.Draw(hoard)
for b in things["bars"]:
    if b["k"]==3: d.polygon([((x-X0)*2,(z-Z0)*2) for x,z in zip(b["p"][::2],b["p"][1::2])],fill=1)
site=np.array(hoard)>0; say("classes",{k:int((kind==k).sum()//4) for k in(0,1,9)},"sites",site.sum()//4)
def per_node(a):
    """share of true pixels in the 3 m square round each grid node"""
    p=np.pad(a.astype("f4"),3,mode="edge")[:,:]; q=np.cumsum(np.cumsum(np.pad(p,((1,0),(1,0))),0),1); i=np.arange(NZ+1)*6; j=np.arange(NX+1)*6
    return (q[np.ix_(i+6,j+6)]-q[np.ix_(i,j+6)]-q[np.ix_(i+6,j)]+q[np.ix_(i,j)])/36
def per_cell(a): return a.reshape(NZ,6,NX,6).mean((1,3))
road,raised,solid,sites=per_node(kind==0),per_node(kind==1),per_node(kind==9),per_node(site)
steps=per_node(mask==4); water=per_node(mask==5); grass=per_node(mask==3)

# ---- the survey itself, unblurred
raw=np.array(Image.open("data/lidar/ground.tif")).astype("f4")[:H,:W]-BASE
from numpy.lib.stride_tricks import sliding_window_view as win
q=np.pad(raw,4,mode="reflect"); med=np.concatenate([np.median(win(q[k:min(k+100,H)+8],(9,9)).reshape(-1,W,81),-1) for k in range(0,H,100)]); raw=np.where(abs(raw-med)>2.5,med,raw)
q=np.pad(raw,1,mode="edge"); gi,gj=np.clip(np.arange(NZ+1)*C,0,H-1),np.clip(np.arange(NX+1)*C,0,W-1)
cen=np.median(win(q,(3,3)).reshape(H,W,9),-1); D=cen[np.ix_(gi,gj)]; D=np.where(abs(D-HG)>1.6,HG,D) if "--raw" not in sys.argv else D    # bridge decks and mended holes are only in the baked heights
g=np.pad(cen,1,mode="edge"); jump=np.maximum(abs(g[2:,1:-1]-g[:-2,1:-1]),abs(g[1:-1,2:]-g[1:-1,:-2])); say("survey")

# ---- edges between neighbouring nodes: right, down, and both diagonals
N=(NZ+1)*(NX+1); ids=np.arange(N).reshape(NZ+1,NX+1); E=[(ids[:,:-1],ids[:,1:],3.),(ids[:-1],ids[1:],3.),(ids[:-1,:-1],ids[1:,1:],4.243),(ids[:-1,1:],ids[1:,:-1],4.243)]
I=np.concatenate([e[0].ravel() for e in E]); J=np.concatenate([e[1].ravel() for e in E]); Ln=np.concatenate([np.full(e[0].size,e[2]) for e in E])
cellroad,cellopen,cellstep,cellwater=per_cell(kind==0),per_cell(kind!=9),per_cell(mask==4),per_cell(mask==5)
def edge_of_cells(c):
    """the largest value among the cells an edge touches"""
    p=np.pad(c,1); return np.concatenate([np.maximum(p[:-1,1:-1],p[1:,1:-1]).ravel(),np.maximum(p[1:-1,:-1],p[1:-1,1:]).ravel(),c.ravel(),c.ravel()])
eo,es,er=edge_of_cells(cellopen),edge_of_cells(cellstep),edge_of_cells(cellroad)
f=lambda a: a.ravel()
wdata=np.maximum(f(road)*1.,f(raised)*.05); wdata=np.where(f(sites)>.3,.004,wdata); wdata=np.where(f(solid)>.65,0,wdata); wdata=np.where(f(water)>.12,.3,wdata); wdata=np.maximum(wdata,1e-5)
gx_,gz_=np.meshgrid(np.arange(NX+1)*C+X0,np.arange(NZ+1)*C+Z0); vic=f((gx_>-190)&(gx_<-108)&(gz_>52)&(gz_<132)); wdata=np.where(vic&(f(solid)<.5),np.where(f(steps)>.02,4.,2.),wdata)      # the steps in Victoria Square are real and famous; lone flights elsewhere go with the street
open_=eo>.02; lim=np.where(er>.3,ROAD,PAVE)*Ln; lim=np.where(es>.04,.42*Ln,lim); lim=np.where(vic[I]&vic[J]&(np.maximum(f(road)[I],f(road)[J])<.05),.42*Ln,lim); lim=np.where(open_,lim,1e3)
wet=(f(water)>.12)&~vic; lim=np.where(wet[I]&wet[J],.003*Ln,lim)                 # water lies flat
# Underpass ramps lead into tunnels that the game does not have, and narrow pits lead nowhere: anything lower than the land on both sides within 40 m holds nothing, so the street closes over it.
def ext(a,k,fn,fill): return fn(win(np.pad(a,k,constant_values=fill),(2*k+1,2*k+1)),(2,3))
seen=(solid<.65)&(water<.05); K=7; high=ext(np.where(seen,D,-1e3),K,np.max,-1e3); closed=ext(np.where(seen,high,1e3),K,np.min,1e3); sunk=seen&(steps<.02)&(closed-D>.9)&(closed<900)
sunk=ext(sunk.astype("f4"),1,np.max,0)>0; sunk&=steps<.02; sunk&=~vic.reshape(sunk.shape); wdata=np.where(f(sunk),1e-5,wdata); say("nodes closed over",int(sunk.sum()),"of them road",int((sunk&(road>.4)).sum()))
def solve(cut,outer=70,inner=14,h=None):
    """Nearest land to the survey that is smooth and nowhere too steep. cut: edges that are walls."""
    keep=~cut; I_,J_,L_=I[keep],J[keep],lim[keep]; ls=np.where(open_[keep],.25,.05)*(3/Ln[keep])**2; tight=L_<900; rho=2.; It,Jt,Lt=I_[tight],J_[tight],L_[tight]; D_=f(D)
    diag=wdata+np.bincount(I_,ls,N)+np.bincount(J_,ls,N)+rho*(np.bincount(It,minlength=N)+np.bincount(Jt,minlength=N))
    def A(x): y=wdata*x; t=ls*(x[I_]-x[J_]); y+=np.bincount(I_,t,N)-np.bincount(J_,t,N); t=rho*(x[It]-x[Jt]); return y+np.bincount(It,t,N)-np.bincount(Jt,t,N)
    x=D_.copy() if h is None else h.copy(); u=np.zeros(It.size)
    for k in range(outer):
        dx=x[It]-x[Jt]; z=np.clip(dx+u,-Lt,Lt); u+=dx-z; t=rho*(z-u); b=wdata*D_+np.bincount(It,t,N)-np.bincount(Jt,t,N)
        r=b-A(x); p=(s:=r/diag).copy(); rs=r@s
        for _ in range(inner*(8 if k==0 else 1)):
            Ap=A(p); a=rs/(p@Ap+1e-30); x+=a*p; r-=a*Ap; s=r/diag; rn=r@s; p=s+rn/(rs+1e-30)*p; rs=rn
    over=abs(x[It]-x[Jt])-Lt; say("  solved: steepest excess",round(float(over.max()),2),"m; edges 5 cm over",int((over>.05).sum())); return x
none=np.zeros(I.size,bool); h=solve(none,40)
off=np.where((f(road)>.4)&~f(sunk),abs(h-f(D)),0); say("road nodes moved more than 0.6 m without walls:",int((off>.6).sum()))
# The only real drops left are the canal banks: let the land break there, in one cell.
def grow(a,k):
    p=np.pad(a,k); return win(p,(2*k+1,2*k+1)).any((2,3))
low=grow(water>.3,2).ravel(); fd=f(D); cut=(low[I]&low[J])&(abs(fd[I]-fd[J])>.75*Ln/3)&(es<.04)
cut&=(np.maximum(f(road)[I],f(road)[J])>.02)|(np.maximum(f(water)[I],f(water)[J])>.02)|(abs(fd[I]-fd[J])>1.3)
cut&=wet[I]!=wet[J]; cut&=~(f(sunk)[I]|f(sunk)[J]); say("wall edges",int(cut.sum())); h=solve(cut,110); off2=np.where((f(road)>.4)&~f(sunk),abs(h-fd),0); say("road nodes moved more than 0.6 m now:",int((off2>.6).sum()))
h=h.reshape(NZ+1,NX+1); h=np.clip(h,8.9-8.4,None) if h.min()<.5 else h

# ---- heights at any point, as the game reads them
def at(G,x,z):
    a=np.clip((np.asarray(x,float)-X0)/C,0,NX-1e-4); b=np.clip((np.asarray(z,float)-Z0)/C,0,NZ-1e-4); i=a.astype(int); j=b.astype(int); u=a-i; v=b-j; p,q,r,s=G[j,i],G[j,i+1],G[j+1,i],G[j+1,i+1]
    return np.where(u>v,p+u*(q-p)+v*(s-q),p+v*(r-p)+u*(s-r))
# ---- buildings follow: feet below the lowest ground around them, low ones keep their height above the street
moved={}
for b in B:
    if b.get("k"): continue
    p=np.array(b["p"][:b["n"][0]*2]).reshape(-1,2); q=np.concatenate([p+(np.roll(p,-1,0)-p)*t for t in(0,.33,.67)]); new,old=at(h,*q.T),at(HG,*q.T); g=float(np.median(new)); up=float(np.median(new-old)); moved[b["g"],b["r"]]=(g+BASE,up,float(new.min())+BASE)
feet=lifted=0
for b in B:
    m=moved.get((b["g"],b["r"]))
    if m is None:
        p=np.array(b["p"][:b["n"][0]*2]).reshape(-1,2); y=at(h,*p.T)+BASE; m=(float(np.median(y)),0.,float(y.min()))
    g,up,lo=m; tall=b["y1"]-b["g"]; lift=up if tall<9 or b["y1"]+min(up,0)-g<4 else 0.
    if not b.get("k"): b["y0"]=round(min(b["y0"],lo-1),2); feet+=1
    elif lift: b["y0"]=round(b["y0"]+lift,2)
    if lift: b["y1"]=round(b["y1"]+lift,2); lifted+=1
    b["g"]=round(g,2)
say("buildings",feet,"kept their height above a moved street:",lifted)
# ---- where one can ride: what was shut only because it was steep opens again, and the new walls are shut
hh,ww=mask.shape; xs=(np.arange(ww)+.5)/2/C; zs=(np.arange(hh)+.5)/2/C; i=xs.astype(int); j=zs.astype(int); u=(xs-i)[None]; v=(zs-j)[:,None]
def slope(G): a,b,c,e=(G[np.ix_(j+q,i+p)] for p,q in((0,0),(1,0),(0,1),(1,1))); s=u>v; return np.hypot(np.where(s,b-a,e-c),np.where(s,e-b,c-a))/C
raw_blur=raw; gy,gx=np.gradient(HG_1:=at(HG,*np.meshgrid(np.arange(W)+X0,np.arange(H)+Z0))); was=grow(np.hypot(gx,gy)>.3,2).repeat(2,0).repeat(2,1)
solidpx=Image.new("L",(ww,hh)); d=ImageDraw.Draw(solidpx); px=lambda p:[((x-X0)*2,(z-Z0)*2) for x,z in zip(p[::2],p[1::2])]
for b in things["bars"]: d.line(px(b["p"]),fill=1,width=2)
for c in things["points"]["car"]:
    a,e=np.sin(c[2]),np.cos(c[2]); d.polygon(px([w for A_,B_ in((2.1,.85),(2.1,-.85),(-2.1,-.85),(-2.1,.85)) for w in(c[0]+a*A_-e*B_,c[1]+e*A_+a*B_)]),fill=1)
for n_,r in dict(trees=.3,phone=.5,post=.35,statue=.9,signal=.15,lamp=.15,bin=.3,cabinet=.5).items():
    for q in things["points"][n_]: d.ellipse(((q[0]-r-X0)*2-.5,(q[1]-r-Z0)*2-.5,(q[0]+r-X0)*2,(q[1]+r-Z0)*2),fill=1)
new=mask.copy(); shut=(mask==0)&was&(np.array(solidpx)==0)&(kind!=9)&~site; shut[:4]=shut[-4:]=0; shut[:,:4]=shut[:,-4:]=0
near=np.where(kind==0,1,2); g3=mask.copy()
for _ in range(24):                          # grass spreads back into the banks it was cut from, paving into paving
    q=np.pad(g3,1); best=np.maximum.reduce([q[2:,1:-1],q[:-2,1:-1],q[1:-1,2:],q[1:-1,:-2]]); g3=np.where((g3==0)&shut&(kind==1)&((best==2)|(best==3)),best,g3)
new=np.where(shut,np.where(kind==0,1,np.where(g3==3,3,2)),new); s1=slope(h); new=np.where((s1>STEEP)&(new!=4)&(new!=5),0,new)
xm,zm=np.meshgrid(xs*C+X0,zs*C+Z0); new=np.where((new==2)&(s1>.17)&(xm>-190)&(xm<-108)&(zm>52)&(zm<132),4,new)   # that square falls in steps all along
new=np.where((new==4)&~grow(s1>.15,2),2,new)                     # steps that hardly climb any more are paving, also under the wheels
say("opened",int(((mask==0)&(new!=0)).sum()//4),"m2, shut",int(((mask!=0)&(new==0)).sum()//4),"m2")
if "--dump" in sys.argv: np.save(sys.argv[sys.argv.index("--dump")+1],dict(h=h,D=D,kind=kind,new=new,cut=cut,I=I,J=J,sunk=sunk,off=off2.reshape(h.shape)),allow_pickle=True)
if "--dry" not in sys.argv:
    open(OUT+"height.binz","wb").write(gzip.compress(np.round(h*500).astype("<u2").tobytes(),9)); json.dump(B,open(OUT+"buildings.json","w"),separators=(",",":")); Image.fromarray(new.astype("u1")).save(OUT+"mask.png",optimize=True); say("written")
