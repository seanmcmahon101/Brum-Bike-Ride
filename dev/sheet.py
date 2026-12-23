# python dev/sheet.py out.jpg cols width a.jpg b.jpg ...   pictures side by side, with names
import sys; from PIL import Image, ImageDraw; from pathlib import Path
o, c, w, *f = sys.argv[1:]; c, w = int(c), int(w); P = [Image.open(x).convert('RGB') for x in f]; h = round(w * P[0].height / P[0].width); S = Image.new('RGB', (c * w, -(-len(P) // c) * h)); d = ImageDraw.Draw(S)
for i, (p, n) in enumerate(zip(P, f)): x, y = i % c * w, i // c * h; S.paste(p.resize((w, h), Image.LANCZOS), (x, y)); d.rectangle((x, y, x + 9 * len(Path(n).stem), y + 14), fill=0); d.text((x + 3, y + 1), Path(n).stem, fill=(255, 255, 0))
S.save(o, quality=88)
