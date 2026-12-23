import sys, json, pathlib, numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from area import *
import pyproj; pyproj.network.set_network_enabled(True)
from PIL import Image
W, H = E1-E0, N1-N0
_t = pyproj.Transformer.from_crs(4326, 27700, always_xy=True)
def lidar(k):
    """1 m grid, row 0 at the north edge."""
    a = np.array(Image.open(f"data/lidar/{k}.tif")).astype("f4")[:H, :W]
    return np.where((a < -50) | (a > 500), np.nan, a)
def xy(geom):
    """OSM lon/lat list -> game x (east), z (south)."""
    e, n = _t.transform([g["lon"] for g in geom], [g["lat"] for g in geom])
    return list(zip((np.array(e)-ORIGIN[0]).tolist(), (ORIGIN[1]-np.array(n)).tolist()))
X0, Z0 = E0-ORIGIN[0], ORIGIN[1]-N1           # game coords of the raster's top-left corner
def osm(): return json.load(open("data/osm/map.json", encoding="utf8"))["elements"]
