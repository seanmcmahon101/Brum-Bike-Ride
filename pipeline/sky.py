"""data/scans/sky.hdr (5.3 MB) -> public/tex/sky.webp (0.1 MB): brightness up to 9 on a logarithmic scale, 8 bits a colour. src/daylight.js turns it back."""
import numpy as np
from PIL import Image
f = open('data/scans/sky.hdr', 'rb').read(); i = f.index(b'\n\n') + 2; j = f.index(b'\n', i); H, W = int(f[i:j].split()[1]), int(f[i:j].split()[3]); p = j + 1
out = np.zeros((H, W, 4), np.uint8); d = np.frombuffer(f, np.uint8)
for y in range(H):
    p += 4
    for c in range(4):
        x = 0
        while x < W:
            n = int(d[p]); p += 1
            if n > 128: out[y, x:x + n - 128, c] = d[p]; p += 1; x += n - 128
            else: out[y, x:x + n, c] = d[p:p + n]; p += n; x += n
rgb = np.minimum(out[..., :3] * np.exp2(out[..., 3:].astype(float) - 136), 9)
Image.fromarray(np.round(np.log1p(rgb * 8) / np.log1p(72) * 255).astype(np.uint8)).save('public/tex/sky.webp', quality=96, method=6)
