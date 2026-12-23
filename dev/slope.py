"""python dev/slope.py [height file] [out.png]   How steep is the ground people see? Slope map of every pavement, road and square (steps and blocked ground apart)."""
import sys, gzip, json, numpy as np
from PIL import Image
f=sys.argv[1] if len(sys.argv)>1 else "public/world/height.binz"; M=json.load(open("public/world/meta.json"))
H=np.frombuffer(gzip.decompress(open(f,"rb").read()),"<u2").reshape(M["nz"]+1,M["nx"]+1)/500
mask=np.array(Image.open("public/world/mask.png").convert("L")); h,w=mask.shape
x=(np.arange(w)+.5)/2/3; z=(np.arange(h)+.5)/2/3; i=x.astype(int); j=z.astype(int); u=(x-i)[None]; v=(z-j)[:,None]
g=lambda a,b:H[np.ix_(j+b,i+a)]
A,B,C,D=g(0,0),g(1,0),g(0,1),g(1,1); up=u>v
s=np.hypot(np.where(up,B-A,D-C),np.where(up,D-B,C-A))/3
names={1:"road",2:"paving",3:"grass",4:"steps",0:"blocked"}
for k,n in names.items():
    q=s[mask==k]; print(f"{n:8} {q.size/4:9.0f} m2  median {np.median(q)*100:4.1f}%  p95 {np.percentile(q,95)*100:5.1f}%  p99 {np.percentile(q,99)*100:5.1f}%  over 8%: {(q>.08).sum()/4:7.0f}  over 12%: {(q>.12).sum()/4:7.0f}  over 20%: {(q>.2).sum()/4:7.0f}  over 40%: {(q>.4).sum()/4:6.0f}")
if __name__=="__main__":
    c=np.stack([np.clip(s*900,0,255),np.where(s<.08,120,60)*np.ones_like(s),np.full_like(s,60)],-1); c[mask==0]*=.35; c[mask==4]=(60,90,255); c[mask==1]*=.8
    Image.fromarray(c.astype("u1")).save(sys.argv[2] if len(sys.argv)>2 else "dev/out/slope.png")
    # worst spots on paving, 30 m apart
    p=np.where((mask==2),s,0); from_=[]
    k=12; P=p[:h//k*k,:w//k*k].reshape(h//k,k,w//k,k); m=(P>.12).sum((1,3)); o=np.dstack(np.unravel_index(np.argsort(-m,axis=None),m.shape))[0]
    for a,b in o:
        q=((b+.5)*k/2+M["x0"],(a+.5)*k/2+M["z0"])
        if abs(q[0])>470 or abs(q[1])>430 or any(np.hypot(q[0]-r[0],q[1]-r[1])<30 for r in from_): continue
        from_.append(q); print(f"{q[0]:.0f},{q[1]:.0f}:{m[a,b]/4:.0f}m2/{P[a,:,b].max()*100:.0f}%",end="  ")
        if len(from_)>40: break
