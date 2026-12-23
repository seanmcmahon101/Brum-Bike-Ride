"""The ride north: which 240 m tiles we build, and the way through them. Game metres: x east, z south, origin as in area.py."""
import sys, pathlib, math, functools, numpy as np; sys.path.insert(0, str(pathlib.Path(__file__).parent))
from area import ORIGIN
import pyproj, shapely
to_bng = pyproj.Transformer.from_crs(4326, 27700, always_xy=True); to_deg = pyproj.Transformer.from_crs(27700, 4326, always_xy=True)
def game(lat, lon): e, n = to_bng.transform(lon, lat); return e-ORIGIN[0], ORIGIN[1]-n
# town, Aston Road, Aston, Salford Circus, Gravelly Hill, Six Ways, Erdington High Street, Sutton Road, Chester Road, Wylde Green, Sutton, Town Gate
WAY = [(52.4850,-1.8915),(52.4900,-1.8868),(52.4945,-1.8840),(52.5000,-1.8790),(52.5095,-1.8650),(52.5150,-1.8525),(52.5215,-1.8440),(52.5245,-1.8375),(52.5320,-1.8325),(52.5360,-1.8325),(52.5455,-1.8230),(52.5560,-1.8235),(52.5625,-1.8225),(52.5665,-1.8250)]
LINE = shapely.LineString([game(*p) for p in WAY]); T = 240
def tiles(reach=430):
    """Every tile the ride comes near to, without the centre's."""
    z = LINE.buffer(reach).union(shapely.Point(game(52.5245,-1.8385)).buffer(620)).union(shapely.Point(game(52.5635,-1.8240)).buffer(650)); a, b, c, d = z.bounds
    return [(i, j) for i in range(math.floor((a+720)/T), math.floor((c+720)/T)+1) for j in range(math.floor((b+600)/T), math.floor((d+600)/T)+1) if not (0 <= i < 6 and 0 <= j < 5) and z.intersects(shapely.box(-720+i*T, -600+j*T, -480+i*T, -360+j*T))]
if __name__ == "__main__":
    t = tiles(); print(len(t), "tiles", round(len(t)*T*T/1e6, 1), "km2; way", round(LINE.length), "m"); I = [p[0] for p in t]; J = [p[1] for p in t]
    for j in range(min(J), max(J)+1): print(f"{j:4d} " + "".join("#" if (i, j) in set(t) else "." for i in range(min(I+[0]), max(I)+1)))
