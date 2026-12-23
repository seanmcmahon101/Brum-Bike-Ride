"""Smooth tram lines (the map draws curves with few points) -> tram.json runs and things.json rails. Also called by hand after bake.py."""
import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent))
import json, numpy as np
from area import *
X0,Z0,W,H=E0-ORIGIN[0],ORIGIN[1]-N1,E1-E0,N1-N0; O=pathlib.Path("public/world")
def smooth(p,n=3):
    p=np.array(p).reshape(-1,2)
    d=np.hypot(*np.diff(p,axis=0).T); keep=[0]+[i+1 for i in range(len(d)) if d[i]>.4]; p=p[keep]
    q=[p[0]]                                                   # long straights stay straight: only the last 5 m before a bend are rounded
    for a,b in zip(p,p[1:]):
        L=np.hypot(*(b-a)); m=max(2,int(np.ceil(L/10))) if L>12 else 1
        q+= [a+(b-a)*min(max(t,0),1) for t in ([5/L,1-5/L] if L>12 else [])]+[b]
    p=np.array(q)
    for _ in range(n): a,b=p[:-1],p[1:]; p=np.concatenate([p[:1],np.stack([.75*a+.25*b,.25*a+.75*b],1).reshape(-1,2),p[-1:]])
    d=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(p,axis=0).T))]); t=np.linspace(0,d[-1],max(2,int(d[-1]/1.5))); return np.stack([np.interp(t,d,p[:,0]),np.interp(t,d,p[:,1])],1)
t=json.load(open(O/"tram.json")); raw=t.get("raw") or t["runs"]; runs=[smooth(r) for r in raw]
t["raw"]=raw; t["runs"]=[[round(float(v),2) for v in r.ravel()] for r in runs]; json.dump(t,open(O/"tram.json","w"),separators=(",",":"))
th=json.load(open(O/"things.json")); rails=[]
for r in runs:
    ok=(r[:,0]>X0+1)&(r[:,0]<X0+W-1)&(r[:,1]>Z0+1)&(r[:,1]<Z0+H-1); s=None
    for i,k in enumerate([*ok,False]):
        if k and s is None: s=i
        if not k and s is not None:
            if i-s>3: rails.append([round(float(v),2) for v in r[s:i].ravel()])
            s=None
th["rails"]=rails; json.dump(th,open(O/"things.json","w"),separators=(",",":")); print(len(runs),"runs",len(rails),"rails",(O/"tram.json").stat().st_size)
