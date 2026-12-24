"""The ride north: which 240 m tiles we build, and the way through them. Game metres: x east, z south, origin as in area.py."""
import sys, os, pathlib, math, functools, numpy as np; sys.path.insert(0, str(pathlib.Path(__file__).parent))
from area import ORIGIN
import pyproj, shapely
def folder(flag, env, default):
    """--flag <path> on the command line, or the environment variable; worker processes inherit it. The flag is taken out of sys.argv."""
    if flag in sys.argv: k = sys.argv.index(flag); os.environ[env] = sys.argv[k+1]; del sys.argv[k:k+2]
    return pathlib.Path(os.environ.get(env) or default)
DATA = folder("--data", "NORTH_DATA", "data/north")              # raw sources: osm/, lidar/, coarse.tif, wide.json
WORK = folder("--work", "NORTH_WORK", DATA)                      # what the scripts hand to each other: land.pkl, rows.pkl, surf.npy, base.npy
OUT = folder("--out", "NORTH_OUT", "public/north")               # what the game loads: t/, map/, index.json, land.binz
to_bng = pyproj.Transformer.from_crs(4326, 27700, always_xy=True); to_deg = pyproj.Transformer.from_crs(27700, 4326, always_xy=True)
def game(lat, lon): e, n = to_bng.transform(lon, lat); return e-ORIGIN[0], ORIGIN[1]-n
# town, Aston Road, Aston, Salford Circus, Gravelly Hill, Six Ways, Erdington High Street, Sutton Road, Chester Road, Wylde Green, Sutton, Town Gate
WAY = [(52.4850,-1.8915),(52.4900,-1.8868),(52.4945,-1.8840),(52.5000,-1.8790),(52.5095,-1.8650),(52.5150,-1.8525),(52.5215,-1.8440),(52.5245,-1.8375),(52.5320,-1.8325),(52.5360,-1.8325),(52.5455,-1.8230),(52.5560,-1.8235),(52.5625,-1.8225),(52.5665,-1.8250)]
# Two pieces beside the ride. West of the centre: Ladywood, Brindleyplace, the canals, Five Ways and Bath Row. East of Gravelly Hill: Kingsbury Road, Inland Road, Bromford Lane and Tyburn Road. Rows of tiles: j: (first i, last i)
WEST = {0: (-3, -1), **{j: (-5, -1) for j in range(1, 5)}, 5: (-5, 2), 6: (-5, 1)}; EAST = {-16: (23, 24), -15: (20, 25), -14: (20, 25), -13: (18, 24), -12: (21, 22)}
EXTRA = {(i, j) for R in (WEST, EAST) for j, (a, b) in R.items() for i in range(a, b+1)}
extra = lambda x, z: (math.floor((x+720)/240), math.floor((z+600)/240)) in EXTRA
LINKS = [(-1476, 67, -1474, 68), (-1526, 21, -1521, 13), (-1650, -136, -1627, -149), (-1325, 183, -1333, 179), (-1144, 218, -1147, 219), (-1177, 213, -1169, 205), (-1054, 347, -1060, 352), (-1079, 359, -1067, 361), (-1115, 413, -1112, 414), (-530, 606, -526, 603), (-568, 648, -574, 655), (-661, 733, -658, 730), (-730, 800, -736, 796), (-749, 832, -757, 830), (-762, 869, -766, 881), (-797, 954, -799, 954), (-776, 904, -778, 903), (-1626, -150, -1619, -149), (-1197, 312, -1181, 298), (-1173, 375, -1167, 380), (-1296, 199, -1301, 195), (-1078, 359, -1071, 351), (-725, 794, -729, 799), (-672, 743, -667, 740), (-1309, 191, -1312, 186), (-1169, 378, -1164, 383)]      # short ways up to towpaths that otherwise can only be reached under a bridge: x, z, x, z
LINE = shapely.LineString([game(*p) for p in WAY]); T = 240
def tiles(reach=430):
    """Every tile the ride comes near to, and the pieces beside it, without the centre's."""
    z = LINE.buffer(reach).union(shapely.Point(game(52.5245,-1.8385)).buffer(620)).union(shapely.Point(game(52.5635,-1.8240)).buffer(650)); a, b, c, d = z.bounds
    return sorted(EXTRA | {(i, j) for i in range(math.floor((a+720)/T), math.floor((c+720)/T)+1) for j in range(math.floor((b+600)/T), math.floor((d+600)/T)+1) if not (0 <= i < 6 and 0 <= j < 5) and z.intersects(shapely.box(-720+i*T, -600+j*T, -480+i*T, -360+j*T))})
if __name__ == "__main__":
    t = tiles(); print(len(t), "tiles", round(len(t)*T*T/1e6, 1), "km2; way", round(LINE.length), "m"); I = [p[0] for p in t]; J = [p[1] for p in t]
    for j in range(min(J), max(J)+1): print(f"{j:4d} " + "".join("#" if (i, j) in set(t) else "." for i in range(min(I+[0]), max(I)+1)))
