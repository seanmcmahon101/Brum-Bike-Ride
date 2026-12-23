"""Picks street-level cameras that look at the steepest paving a rider can see. Prints tour.mjs views."""
import sys, io, contextlib, numpy as np
with contextlib.redirect_stdout(io.StringIO()):
    sys.argv=[sys.argv[0]]; exec(open("dev/slope.py").read().split('if __name__')[0])
rng=np.random.default_rng(4); ok=((mask==1)|(mask==2))&(s<.1); a,b=np.nonzero(ok); q=rng.choice(len(a),14000,replace=False); a,b=a[q],b[q]
bad=np.where(((mask==2)|(mask==1))&(s>.14),np.minimum(s,.6),0.); score=np.full(len(a),-1.); best=np.zeros(len(a))
for hd in range(0,360,30):
    t=np.zeros(len(a)); clear=np.ones(len(a),bool)
    for r in np.arange(1,26,1.5):
        for off in (-22,-11,0,11,22):
            t_=np.radians(hd+off); j_=np.clip((a-np.cos(t_)*r*2).astype(int),0,h-1); i_=np.clip((b+np.sin(t_)*r*2).astype(int),0,w-1)
            t+=bad[j_,i_]*(r>3)
            if off==0 and r<14: clear&=mask[j_,i_]!=0
    t=np.where(clear,t,-1); m=t>score; score[m]=t[m]; best[m]=hd
out=[]
for k in np.argsort(-score):
    X,Z=b[k]/2+M["x0"],a[k]/2+M["z0"]
    if abs(X)>480 or abs(Z)>440 or any(np.hypot(X-p[0],Z-p[1])<65 for p in out): continue
    out.append((X,Z,best[k],score[k]))
    if len(out)==24: break
print(" ".join(f"p{i+1:02d}={x:.0f},{z:.0f},1.75,{int(d)},-6" for i,(x,z,d,_) in enumerate(out)))
