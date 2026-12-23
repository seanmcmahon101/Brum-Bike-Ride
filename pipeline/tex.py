"""data/scans -> public/tex: small webp pictures, colour and normal."""
from PIL import Image; import pathlib,shutil
O=pathlib.Path("public/tex")
for w in "asphalt_02 red_brick_03 large_red_bricks brick_wall_006 sandstone_blocks_08 concrete_wall_008 pavement_03 concrete_pavers brick_pavement_02 leafy_grass cobblestone_floor_08 large_square_pattern_01 granite_tile roof_slates_02 stone_tiles_02 grass_path_2".split():
    for s,q in (("c",78),("n",80)): Image.open(f"data/scans/{w}.{s}.jpg").convert("RGB").resize((1024,1024)).save(O/f"{w}.{s}.webp",quality=q,method=4)
shutil.copy("data/scans/sky.hdr",O/"sky.hdr")
fs=sorted(O.glob("*.c.webp")); im=Image.new("RGB",(8*200,2*200))
for i,f in enumerate(fs): im.paste(Image.open(f).resize((200,200)),(i%8*200,i//8*200))
im.save("data/tex.png"); print([f.name[:-7] for f in fs],sum(f.stat().st_size for f in O.iterdir())//1024,"kB")
