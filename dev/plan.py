# python dev/plan.py out.png   The riding map from above, with trees (dark green) and planted beds (pink)
import numpy as np, json, sys; from PIL import Image, ImageDraw
m = np.array(Image.open('public/world/mask.png').convert('L')); im = Image.fromarray(np.array([[40,40,46],[90,90,95],[205,200,185],[90,160,70],[150,130,170],[60,110,160]], 'u1')[np.minimum(m, 5)]); d = ImageDraw.Draw(im)
for l, c in ((json.load(open('public/world/things.json'))['points']['trees'], (20,90,20)), (json.load(open('public/world/beds.json')), (220,60,160))):
    for x, z, *_ in l: a, b = (x+720)*2, (z+600)*2; d.ellipse((a-4, b-4, a+4, b+4), fill=c)
im.resize((1920, 1600), Image.LANCZOS).save(sys.argv[1])
