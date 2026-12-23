import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent))
from common import *
from PIL import ImageDraw
import shapely
from shapely import Polygon,Point
O=pathlib.Path("public/world"); a=np.array(Image.open(O/"ground-a.webp"))/255.; b=np.array(Image.open(O/"ground-b.webp"))/255.; c=np.array(Image.open(O/"ground-c.webp"))/255.
road=(a[...,0]>.5); col=np.where(road[...,None],[.3,.3,.33],[.62,.6,.57]); col=col*(1-a[...,1:2]*(~road)[...,None])+np.array([.8,.7,.6])*a[...,1:2]*(~road)[...,None]
col=col*(1-a[...,2:3])+np.array([.3,.6,.25])*a[...,2:3]; col=col*(1-c[...,1:2])+np.array([.2,.4,.8])*c[...,1:2]; col=col*(1-c[...,0:1])+np.array([1,.3,.9])*c[...,0:1]
col*= (.35+.65*b[...,0:1])*(.6+.4*b[...,1:2]); im=Image.fromarray((np.clip(col*1.3,0,1)*255).astype("u1")); d=ImageDraw.Draw(im)
B=json.load(open(O/"buildings.json")); C=["#a33","#dcb","#d74","#999","#7ab","#b86","#666","#22f","#fc0","#fff","#fff","#eee"]
T=json.load(open(O/"things.json"))
for q in B:
    p=[((q["p"][i]-X0)*2,(q["p"][i+1]-Z0)*2) for i in range(0,2*q["n"][0],2)]; d.polygon(p,fill=C[q["s"]],outline="#000")
f=lambda p:[((p[i]-X0)*2,(p[i+1]-Z0)*2) for i in range(0,len(p),2)]
for col,w,p in T["paint"]: d.line(f(p),fill="#fff",width=1)
for r in T["rails"]: d.line(f(r),fill="#08f")
for r in T["ways"]: d.line(f(r),fill="#0a0")
for k,cl,r in(("trees","#0f0",3),("lamp","#ff0",2),("signal","#f00",2),("car","#0ff",3),("statue","#f0f",4)):
    for t in T["points"][k]: x,y=(t[0]-X0)*2,(t[1]-Z0)*2; d.ellipse((x-r,y-r,x+r,y+r),fill=cl)
for s in T["shops"]: x,y=(s[0]-X0)*2,(s[1]-Z0)*2; d.line((x,y,x+s[2]*8,y+s[3]*8),fill="#f0f",width=2)
im.save("data/check.webp"); im.crop((900,600,2300,1800)).save("data/check-core.webp")
for n,x,z in(("rotunda",313,248),("grand central",76,330),("selfridges",480,300),("bullring w",330,380),("council",-185,40),("bt",-276,-338),("library",-600,120),("townhall",-234,120),("cathedral",88,-73),("museum",-305,-15),("103cr",-95,-45)):
    print(n,[(i,q["s"],q["g"],q["y1"]-q["g"],round(Polygon(list(zip(q["p"][0:2*q["n"][0]:2],q["p"][1:2*q["n"][0]:2]))).area)) for i,q in enumerate(B) if Polygon(list(zip(q["p"][0:2*q["n"][0]:2],q["p"][1:2*q["n"][0]:2]))).buffer(0).contains(Point(x,z))])
    for e in osm():
        g=e.get("tags",{})
        if "building" in g and e["type"]=="way":
            p=Polygon(xy(e["geometry"])).buffer(0)
            if p.contains(Point(x,z)): print("   ",e["id"],g.get("name"),g["building"],round(p.area),g.get("layer"))
