"""Environment Agency 1 m LiDAR composites -> data/lidar/*.tif (Open Government Licence v3)."""
import sys, pathlib, urllib.request, concurrent.futures as cf
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from area import *
S = "https://environment.data.gov.uk/spatialdata/"
L = {"last": ("lidar-composite-digital-surface-model-last-return-dsm-1m", "9ba4d5ac-d596-445a-9056-dae3ddec0178__Lidar_Composite_Elevation_LZ_DSM_1m"),
     "first": ("lidar-composite-digital-surface-model-first-return-dsm-1m", "df4e3ec3-315e-48aa-aaaf-b5ae74d7b2bb__Lidar_Composite_Elevation_FZ_DSM_1m"),
     "ground": ("lidar-composite-digital-terrain-model-dtm-1m", "13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m")}
def get(k):
    s, c = L[k]
    u = f"{S}{s}/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId={c}&format=image/tiff&subset=E({E0},{E1})&subset=N({N0},{N1})"
    b = urllib.request.urlopen(u, timeout=90).read(); assert b[:2] in (b"MM", b"II"), b[:300]
    pathlib.Path(f"data/lidar/{k}.tif").write_bytes(b); return k, len(b)
with cf.ThreadPoolExecutor() as x:
    for r in x.map(get, L): print(*r)
