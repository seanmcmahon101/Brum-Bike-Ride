"""Heights for the north -> data/north/lidar/{ground,last,first}_<a>_<b>.tif, a block of 4 x 4 tiles (960 m and 30 m round it) each, 1 m a pixel. Environment Agency LiDAR composites, Open Government Licence v3. Skips what is there."""
import sys, time, urllib.request, pathlib, concurrent.futures as cf
from north_area import *
import re; src = (pathlib.Path(__file__).parent/"fetch_lidar.py").read_text(encoding="utf8"); L = dict((k, (a, b)) for k, a, b in re.findall(r'"(\w+)": \("([^"]+)", "([^"]+)"\)', src)); S = "https://environment.data.gov.uk/spatialdata/"; R = 30
out = pathlib.Path("data/north/lidar"); out.mkdir(parents=True, exist_ok=True); jobs = [(k, *b) for b in sorted({(i//4, j//4) for i, j in tiles()}) for k in L]
def get(q):
    k, a, b = q; f = out/f"{k}_{a}_{b}.tif"
    if f.exists(): return
    e, n = ORIGIN[0]-720+a*960, ORIGIN[1]+600-b*960; s, c = L[k]; u = f"{S}{s}/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId={c}&format=image/tiff&subset=E({e-R},{e+960+R})&subset=N({n-960-R},{n+R})"
    for t in range(5):
        try:
            d = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "city-slice-builder/1.0"}), timeout=90).read(); assert d[:2] in (b"MM", b"II"), d[:200]; f.write_bytes(d); print(f.name, len(d)//1024, "KB", flush=True); return
        except Exception as x: print(f.name, repr(x)[:120], flush=True); time.sleep(20+15*t)
with cf.ThreadPoolExecutor(1) as x: list(x.map(get, jobs))
print("missing", [q for q in jobs if not (out/f"{q[0]}_{q[1]}_{q[2]}.tif").exists()])
