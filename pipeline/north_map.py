"""The paper map of the north for the big and the little map -> public/north/map/<a>_<b>.webp (960 m squares, 1200 pixels, in the colours of src/hud.js) and names.json: { have: [[a, b]], names: [[street, x, z, angle, longest piece, whole length]] }"""
import pickle,sys,json,math,pathlib,multiprocessing as mp
from north_land import *
S=960; PX=1200; K=PX*2/S; OUT=pathlib.Path("public/north/map")
STYLE=dict(big="#c3c0b8",home="#c9a493"); INK="#8c8375"
def start():
    global D,TR; D=pickle.load(open("data/north/land.pkl","rb")); TR={k:(P:=polys(D[k]),STRtree(P)) for k in("fast","hard","green","water")}; TR["B"]=([b[0] for b in D["B"]],STRtree([b[0] for b in D["B"]])); TR["rail"]=(D["rail"],STRtree(D["rail"])); TR["deck"]=(D["deck"],STRtree([q["l"] for q in D["deck"]]))
def square(ab):
    a,b=ab; x0,z0=-720+a*S,-600+b*S; R=box(x0,z0,x0+S,z0+S); im=Image.new("RGB",(PX*2,PX*2),"#e6e2d6"); d=ImageDraw.Draw(im); f=lambda c:[((q[0]-x0)*K,(q[1]-z0)*K) for q in c]
    for k,col in(("green","#b2c996"),("hard","#f1e2c8"),("water","#86b2cd"),("fast","#ffffff"),("B",STYLE["home"])):
        P,t=TR[k]
        for i in t.query(R):
            for p in polys(shapely.make_valid(P[i]).intersection(R.buffer(4))):
                if p.interiors:
                    m=Image.new("1",im.size); e=ImageDraw.Draw(m); e.polygon(f(p.exterior.coords),fill=1); [e.polygon(f(h.coords),fill=0) for h in p.interiors]; im.paste(STYLE["big"] if k=="B" and P[i].area>200 else col,mask=m)
                else: d.polygon(f(p.exterior.coords),fill=STYLE["big"] if k=="B" and P[i].area>200 else col)
                if k=="B": d.line(f(p.exterior.coords),fill=INK,width=1)
    P,t=TR["rail"]
    for i in t.query(R): 
        for l in lines(P[i].intersection(R.buffer(4))): d.line(f(l.coords),fill="#77736b",width=4)
    P,t=TR["deck"]
    for i in t.query(R):
        q=P[i]; c=f([(x,z) for x,_,z in q["p"]]); w=max(3,int(q["w"]*K)); d.line(c,fill="#8c8375",width=w+4,joint="curve"); d.line(c,fill="#a9a49a" if q["k"]==1 else "#ffffff",width=w,joint="curve")
    im.resize((PX,PX),Image.LANCZOS).save(OUT/f"{a}_{b}.webp",quality=82,method=5); return ab
if __name__=="__main__":
    OUT.mkdir(parents=True,exist_ok=True); [q.unlink() for q in OUT.glob("*.webp")]; T_=sorted({(i//4,j//4) for i,j in tiles()})
    with mp.Pool(4,start) as p: done=p.map(square,T_)
    d=pickle.load(open("data/north/land.pkl","rb")); by={}
    for r in d["road"]:
        if r["name"] and not r["drive"]: by.setdefault(r["name"],[]).append(r["l"])
    out=[]
    for n,ls in by.items():
        L=0; best=None                                                    # a name can belong to streets far apart: one label for each cluster
        for g in polys(unary_union([l.buffer(60) for l in ls])):
            q=[l for l in ls if g.intersects(l)]; m=shapely.line_merge(shapely.union_all(q)); best=max(((math.dist(c[k],c[k+1]),c[k],c[k+1]) for l in lines(m.simplify(4)) for c in[list(l.coords)] for k in range(len(c)-1)),default=None)
            if best:
                w,p,q_=best; a=math.atan2(q_[1]-p[1],q_[0]-p[0]); a=a-math.pi if a>math.pi/2 else a+math.pi if a<=-math.pi/2 else a; x,z=(p[0]+q_[0])/2,(p[1]+q_[1])/2
                if not(-720<x<720 and -600<z<600): out.append([n,round(x),round(z),round(a,3),round(w),round(sum(l.length for l in q))])
    json.dump(dict(have=done,names=sorted(out,key=lambda q:-q[5])),open(OUT/"names.json","w",encoding="utf8"),separators=(",",":"),ensure_ascii=False); print(len(done),"squares",len(out),"names",sum(f.stat().st_size for f in OUT.iterdir())//1024,"KB")
