// Old advertisements painted on side walls, and some newer scrawl: forty-eight of them in one picture, sixteen in each of red, green and blue. Half bright = the ground, bright = the letters: the wall shader gives each its colours, its wear and the brick under it.
import * as THREE from 'three';
import { once } from '../slim.js';
const ADS = [   // layout, then lines: small | BIG | BIG | small.  0 painted ground, 1 letters on the bare brick, 2 a panel in a frame, 3 bands, 4 scrawl
  [0, 'Hobday’s', 'PALE', 'ALE', 'stands up by itself'], [2, 'Blenkin’s', 'LIVER', 'SALTS', 'you will know about it'], [1, 'the original', 'OWD TOM’S', 'TWIST', 'tobacco, mostly'], [3, 'fresh daily-ish', 'PIKELETS', '', 'from the hatch'],
  [0, 'Mithers & Son', 'REMOVALS', '', 'only ever dropped the one'], [2, 'drink', 'TANSY’S', 'TEA', 'strong enough to argue'], [1, 'Grumble & Co', 'COAL', 'MERCHANTS', 'delivered, eventually'], [3, 'The Aston Hinge Co.', 'HINGES', '', 'open · close · creak'],
  [0, 'by the yard', 'BREAD', 'PUDDING', 'also useful as a doorstop'], [2, 'Puddifoot’s', 'BOOTS', '', 'both feet catered for'], [1, 'good dry', 'STABLES', 'TO LET', 'horse not included'], [3, 'Sprogg’s', 'BICYCLES', '', 'uphill models by request'],
  [0, 'Wednesday’s', 'MILK', '', 'sold Thursdays'], [2, 'honeycomb', 'TRIPE', '', 'ask inside, if you must'], [1, 'Parkes', 'PIANOS', '', 'tuned · moved · regretted'], [3, 'no lumps since 1911', 'YOLK’S', 'CUSTARD', ''],
  [0, 'Sneyd’s', 'SNUFF', '', 'bless you'], [2, 'Anvil & Daughter', 'IRON', 'MONGERS', 'if it’s heavy, we have it'], [1, 'fingers extra', 'MANGLES', 'MENDED', ''], [3, 'Capper’s', 'HATS', '', 'for heads'],
  [0, 'Golden Hill', 'FLOUR', '', 'self-raising · self-satisfied'], [2, 'the drink you chew', 'BEEFISH', '', 'puts hairs on it'], [1, 'Two Bob', 'TAILORS', '', 'trousers while you wait: bring spare'], [3, 'Aston to Gas Street', 'CANAL', 'CARRIERS', 'no rush'],
  [1, '', 'COMMIT', 'NO NUISANCE', 'by order'], [0, 'fourpence', 'HOT BATHS', '', 'towel by arrangement'], [2, 'Madame Tring', 'CORSETS', '', 'breathe in'], [0, 'Gosling’s', 'PAINT', '', 'this wall took nine gallons'],
  [3, 'every night but Sunday', 'DANCING', '', 'proper shoes'], [2, 'The Regal-ish', 'PICTURE', 'HOUSE', 'now showing: the end'], [0, 'Onions & Sons', 'SAUSAGES', '', 'best not ask'], [1, 'Brum’s own', 'BOSTIN', 'ALES', 'on draught & on trust'],
  [2, 'established 1887', 'SHUT', '1931', 'thank you for your custom'], [0, 'soap · string', 'LAMP OIL', '', 'matches sold separately'], [1, 'umbrellas', 'RE-COVERED', '', 'also recovered'], [3, 'finest mixed', 'PIGEON', 'CORN', 'they never complain'],
  [2, 'cycle to', 'SUTTON', '', 'it is further than you think'], [0, 'Stickley’s', 'GLUE', '', 'we stuck at it'], [3, 'Lefty Hodgetts', 'SAW MILL', '', 'seven fingers’ experience'], [1, 'pearl · bone · brass', 'BUTTONS', '', 'by the ton'],
  [0, 'made here, heard there', 'WHISTLES', '', ''], [2, 'sharp practice since 1848', 'PEN NIBS', '', ''], [3, 'contains fruit', 'PLUM JAM', '', ''], [1, 'brass', 'BEDSTEADS', '', 'knobs & all'],
  [1, 'respectable', 'LODGINGS', '', 'clean enough'], [4, 'KEV WOZ', '', '', ''], [4, 'BAB', '', '', ''], [4, 'yampy', '', '', '']];
export const AD = ADS.length - 3, SCRAWL = 3;   // the last ones are not for walls that somebody paid for
export function ads(phone) {
  const w = 512, h = 384, z = phone ? .5 : 1, c = new OffscreenCanvas(2048 * z, 1536 * z), g = c.getContext('2d'), C = [['#800000', '#7f0000', '#f00'], ['#008000', '#007f00', '#0f0'], ['#000080', '#00007f', '#00f']], F = ['bold 100px Georgia, serif', '900 100px "Arial Black", Arial, sans-serif', 'bold 100px Rockwell, Georgia, serif', '100px Impact, "Arial Narrow", sans-serif', 'bold 100px "Franklin Gothic Medium", Arial, sans-serif'];
  g.scale(z, z); g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1536); g.globalCompositeOperation = 'lighter'; g.textAlign = 'center'; g.textBaseline = 'middle';
  ADS.forEach(([lay, a, b, d, e], i) => {
    const [ground, letter, bare] = C[i % 3], q = i / 3 | 0, x = q % 4 * w, y = (q >> 2) * h, ink = lay === 1 || lay === 4 ? bare : letter; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
    const line = (s, cy, size, font, wide = 440, bend = 0) => { if (!s) return; g.font = font.replace('100px', size + 'px'); const m = g.measureText(s).width, k = m > wide ? wide / m : Math.min(1.35, wide / m) ** .55; g.save(); g.translate(256, cy); if (bend) g.rotate(bend); g.scale(k, 1); g.fillStyle = ink; g.fillText(s, 0, 0); g.restore(); };
    if (lay === 4) { g.strokeStyle = ink; g.lineWidth = 16; g.lineCap = g.lineJoin = 'round'; g.font = 'italic 900 150px "Comic Sans MS", "Segoe Script", cursive'; g.translate(256, 200); g.rotate(-.09); g.strokeText(a, 0, 0, 430); g.restore(); return; }
    g.fillStyle = ground; if (lay === 0) g.fillRect(10, 10, 492, 364); else if (lay === 2) { g.beginPath(); g.roundRect(14, 14, 484, 356, 40); g.fill(); g.strokeStyle = letter; g.lineWidth = 7; g.beginPath(); g.roundRect(30, 30, 452, 324, 28); g.stroke(); } else if (lay === 3) g.fillRect(10, 84, 492, d ? 226 : 200);
    const f = F[(i * 7 + (i >> 2)) % F.length], two = !!d; if (two) { line(b, 146, 98, f); line(d, 246, 98, f); } else line(b, lay === 3 ? 184 : 196, 134, f); const it = 'italic 100px Georgia, serif'; g.save(); if (lay === 3) { g.fillStyle = bare; } line(a, lay === 3 ? 44 : 64, 42, i % 2 ? it : F[0], 400); line(e, lay === 3 ? 342 : 326, 34, it, 420); g.restore();
    if (lay === 0) { g.fillStyle = letter; g.fillRect(28, 28, 456, 6); g.fillRect(28, 350, 456, 6); } g.restore();
  });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; return once(t);
}

/** Bricks laid one by one, for the wall shader and for everything built of brick that stands against a wall: 0 stretcher bond in grey cement, 1 Flemish in lime, 2 English in black ash mortar. q in metres, the same place always the same brick.
 *  Returns the tone; n the rounding of the edges, mo how much of the pixel is mortar, bh a number of each brick (a half from afar). */
export const BRICKS = /* glsl */`
vec3 bricks(vec2 q, vec2 dx, vec2 dy, int bond, out vec2 n, out float mo, out float bh) {
  vec2 px = max(abs(dx) + abs(dy), vec2(.0005)); float y = q.y / .075, r = floor(y), v = (y - r - .5) * .075, nr = smoothstep(.055, .018, max(px.x * .5, px.y)), w = .1125, c, u, odd = mod(r, 2.);
  if (bond == 0) { u = q.x / .225 + .5 * odd; c = floor(u); u = (u - c - .5) * .225; }
  else if (bond == 1) { float p = q.x / .3375 + .5 * odd; c = floor(p); u = (p - c) * .3375; if (u < .225) { u -= .1125; c *= 2.; } else { u -= .28125; w = .05625; c = c * 2. + 1.; } }
  else { if (odd < .5) w = .05625; u = q.x / (w * 2.) + odd * .5; c = floor(u); u = (u - c - .5) * w * 2.; }
  float h = h2(vec2(c, r)), g = h2(vec2(c + 31., r + 7.)), ex = w - abs(u), ey = .0375 - abs(v), jx = min(clamp(.5 - (ex - .005) / px.x, 0., 1.), min(1., .01 / px.x)), jy = min(clamp(.5 - (ey - .005) / px.y, 0., 1.), min(1., .01 / px.y));
  mo = mix(.15, max(jx, jy), smoothstep(.075, .035, px.y)); bh = mix(.5, h, nr); float f = smoothstep(.012, .004, max(px.x, px.y)); n = vec2(sign(u) * smoothstep(.013, .003, ex), sign(v) * smoothstep(.012, .003, ey)) * .75 * f + (vec2(g, h2(vec2(c, r + 3.))) - .5) * .09 * nr;
  float t = 1. + (h - .5) * .42 * nr; if (bond > 0 && w < .1) t *= 1. - .3 * step(.62, g) * nr; t *= 1. + (vn(q * vec2(.8, 2.6)) - .5) * .14 + (h1(floor(q.y / .6) + 5.) - .5) * .05;
  return t * vec3(1. + (g - .5) * .1 * nr, 1., 1. - (g - .5) * .14 * nr);
}
/** brick of this colour with its mortar; a painted wall has painted joints */
vec3 laid(vec3 c, vec3 tint, int bond, float mo) { float l = dot(tint, vec3(.3, .55, .15)); vec3 m = l > .42 ? tint * .8 : mix(vec3(l), tint, bond == 0 ? .25 : .45) * (bond == 2 ? .5 : bond == 1 ? 1.7 : 1.9); return mix(c * tint * (l > .42 ? 1. : bond == 2 ? 1.06 : .9), m, mo); }
`;
