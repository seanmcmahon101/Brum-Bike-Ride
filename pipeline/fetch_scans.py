"""CC0 surface scans and one sky from Poly Haven -> data/scans."""
import json, pathlib, urllib.request, concurrent.futures as cf
A="https://api.polyhaven.com/"; H={"User-Agent":"city-slice-builder/1.0"}
def J(u): return json.load(urllib.request.urlopen(urllib.request.Request(A+u,headers=H),timeout=30))
have=J("assets?t=textures")
want=["asphalt_02","asphalt_04","red_brick_03","red_brick","brick_wall_006","large_red_bricks","sandstone_blocks_08","concrete_wall_008","concrete_floor_worn_001","pavement_03","concrete_pavers","brick_pavement_02","brown_mud_leaves_01","leafy_grass","aerial_grass_rock","grass_path_2","cobblestone_floor_08","large_square_pattern_01","granite_tile","grey_roof_tiles_02","roof_slates_02","stone_tiles_02"]
print("missing:",[w for w in want if w not in have])
want=[w for w in want if w in have]
def get(w):
    f=J("files/"+w); n=[]
    for k,s in (("Diffuse","c"),("nor_gl","n"),("Rough","r")):
        if k in f:
            u=f[k]["1k"]["jpg"]["url"]; b=urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=60).read()
            pathlib.Path(f"data/scans/{w}.{s}.jpg").write_bytes(b); n.append(len(b)//1024)
    return w,n,have[w].get("dimensions")
def sky():
    f=J("files/kloofendal_48d_partly_cloudy_puresky"); b=urllib.request.urlopen(urllib.request.Request(f["hdri"]["2k"]["hdr"]["url"],headers=H),timeout=90).read()
    pathlib.Path("data/scans/sky.hdr").write_bytes(b); return "sky",len(b)//1024
with cf.ThreadPoolExecutor(8) as x:
    s=x.submit(sky)
    for r in x.map(get,want): print(*r)
    print(s.result())
