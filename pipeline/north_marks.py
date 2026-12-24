"""data/north -> src/north/marks-net.js: the streets of the north with what the map knows of their paint: lanes, limits, bus and cycle lanes, turn lanes, crossings, lights. Run it from the project's root after north_bake.py, whose tiles say where the shops and stops are."""
import sys, gzip; sys.path.insert(0,'pipeline')
from north_land import *
import struct
from types import SimpleNamespace as NS
L=pickle.load(open(WORK/'land.pkl','rb')); road=L['road'] if isinstance(L,dict) else L.road
D={(e['type'],e['id']):e for e in load()}
KL=dict(motorway=5,trunk=4,primary=4,secondary=3,tertiary=2,unclassified=2,residential=1,living_street=1,service=0)
# shops and stops stand in the tiles
shops=[]; stops=[]
for i,j in TL:
    b=gzip.open(f'{OUT}/t/{i}_{j}.binz').read(); h=json.loads(b[4:4+struct.unpack('<I',b[:4])[0]]); X,Z=-720+240*i,-600+240*j
    shops+=[Polygon([(a+X,b+Z) for a,b in zip(o['p'][::2],o['p'][1::2])]) for o in h.get('big',[]) if o['k'] in('shop','pub')]; stops+=[(x+X,z+Z) for x,z,*_ in h['things'].get('stop',[])]
ST=STRtree(shops); AR=AREA.buffer(60)
q=lambda p:(round(p[0]*10),round(p[1]*10)); ways=[]; use={}
for r in road:
    if r['k']=='service' or r['parking'] or r['drive'] or not r['l'].intersects(AR): continue
    P=[]; [P.append(q(p)) for p in r['l'].coords if not P or q(p)!=P[-1]]
    if len(P)<2: continue
    ways.append((r,P)); [use.__setitem__(p,use.get(p,0)+(2 if i in(0,len(P)-1) else 1)) for i,p in enumerate(P)]
TURN={'left':1,'through':2,'right':4,'slight_left':1,'slight_right':4,'merge_to_left':8,'merge_to_right':16,'none':0,'':0}
turns=lambda s:[sum(TURN.get(k,0) for k in a.split(';')) for a in s.split('|')] if s else 0
out=[]; names=[]
for r,P in ways:
    t=D[('way',r['id'])].get('tags',{}); base=r['k'].replace('_link',''); c=KL.get(base,2); cyc=lambda *k:any(t.get(a) in('lane','opposite_lane') for a in k)
    fl=(1 if t.get('junction') in('roundabout','circular') else 0)|(2 if r['k'].endswith('_link') else 0)|(4 if t.get('lanes:psv')=='1' or t.get('lanes:psv:conditional') or t.get('cycleway:left')=='share_busway' else 0)|(8 if cyc('cycleway','cycleway:both','cycleway:left') else 0)|(16 if cyc('cycleway','cycleway:both','cycleway:right') else 0)|(32 if t.get('lane_markings')=='no' else 0)
    sp=int(num(t.get('maxspeed'),0) or 0); nf=int(num(t.get('lanes:forward'),0) or 0); nb=int(num(t.get('lanes:backward'),0) or 0); n=int(r['lanes'] or 0)
    m=max(1,int(r['l'].length/8)); near=sum(len(ST.query(r['l'].interpolate((k+.5)/m,normalized=True).buffer(14),predicate='intersects'))>2 for k in range(m))/m
    if near>.35: fl|=64
    nm=r['name'] or r['ref']; 
    if nm not in names: names.append(nm)
    tf=turns(t.get('turn:lanes') or t.get('turn:lanes:forward')); tb=turns(t.get('turn:lanes:backward')); a=0
    for i in range(1,len(P)):
        if i==len(P)-1 or use[P[i]]>1:
            S=P[a:i+1]; a=i; d=[*S[0]]
            for u,v in zip(S,S[1:]): d+=[v[0]-u[0],v[1]-u[1]]
            row=[names.index(nm),c,round(r['w']*100),int(r['one']),n,nf,nb,sp,fl,d]
            if tf or tb: row+=[tf,tb]
            out.append(row)
# points: [kind, x, z, direction]   1 lights, 2 crossing with lights, 3 zebra, 4 crossing without, 5 mini roundabout, 6 turning circle, 7 stop sign, 8 bus stop
pts=[]; on={p for _,P in ways for p in P}
for (ty,_),e in D.items():
    t=e.get('tags',{}); h=t.get('highway')
    if ty!='node' or h not in('traffic_signals','crossing','mini_roundabout','turning_circle','stop'): continue
    p=q(xy([e])[0])
    if p not in on: continue
    k=dict(traffic_signals=1,mini_roundabout=5,turning_circle=6,stop=7).get(h) or (2 if t.get('crossing')=='traffic_signals' else 3 if 'zebra' in(t.get('crossing'),t.get('crossing_ref')) or t.get('crossing')=='marked' else 4)
    s=dict(forward=1,backward=-1).get(t.get('traffic_signals:direction') or t.get('direction'),0); tac=1 if t.get('tactile_paving')=='yes' else 0; isl=1 if t.get('crossing:island')=='yes' else 0
    if h=='traffic_signals' and t.get('crossing')=='traffic_signals': pts.append([2,*p,0,tac,isl])
    pts.append([k,*p,s,tac,isl])
for x,z in stops: pts.append([8,round(x*10),round(z*10)])
js=json.dumps(dict(n=names,w=out,p=pts),separators=(',',':'),ensure_ascii=False)
open('src/north/marks-net.js','w',encoding='utf8',newline='\n').write("// Made from the map by pipeline/north_marks.py, do not edit: the streets outside the centre and what is known of their paint. OpenStreetMap contributors, ODbL.\n// w: [name, class 1 street .. 4 main road, 5 motorway, width in cm, oneway, lanes, forward, backward, mph, flags (1 roundabout 2 slip 4 bus lane 8 cycle lane left 16 right 32 bare 64 shops), [x, z, dx, dz, ...] in dm, turn lanes forward, backward (1 left 2 ahead 4 right)]\n// p: [1 lights 2 crossing with lights 3 zebra 4 plain crossing 5 mini roundabout 6 turning circle 7 stop sign 8 bus stop, x, z in dm, direction, tactile, island]\nexport default JSON.parse('"+js.replace('\\','\\\\').replace("'","\\'")+"');\n")
from collections import Counter
print(len(out),'pieces',len(names),'names',Counter(p[0] for p in pts),len(js)//1024,'KB',Counter(r[1] for r in out),sum(1 for r in out if r[8]&64),'with shops',sum(1 for r in out if r[8]&4),'bus',sum(1 for r in out if r[8]&24),'cycle')
