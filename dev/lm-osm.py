# lm helper: raw OSM objects near landmark coordinates
import sys; sys.path.insert(0,'pipeline')
from common import *
P={'townhall':(-234,120,30),'council':(-190,43,45),'bigbrum':(-306,-15,12),'stphilip':(88,-73,35),'bt':(-276,-338,30),'hom':(-472,125,25),'chamb':(-277,67,15),'river':(-156,85,45),'bull':(352,292,25),'stmartin':(463,398,45)}
for k,(x,z,r) in P.items():
    print('##',k)
    for e in osm():
        t=e.get('tags',{})
        if not t: continue
        g=[(e['lon'],e['lat'])] if e['type']=='node' else None
        pts=xy([e]) if e['type']=='node' else xy(e['geometry']) if 'geometry' in e else []
        if not pts: continue
        cx=sum(p[0] for p in pts)/len(pts); cz=sum(p[1] for p in pts)/len(pts)
        if abs(cx-x)<r and abs(cz-z)<r and not any(q in t for q in('shop','highway')) or (e['type']=='way' and 'building:part' in t and abs(cx-x)<r and abs(cz-z)<r):
            print(e['type'][0],e['id'],{a:b for a,b in t.items() if not a.startswith(('addr','wikidata','wikipedia','contact','source','url','website','listed','HE_ref','note'))},[(round(a,1),round(b,1)) for a,b in pts][:40])
