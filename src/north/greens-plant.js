// Which tree stands where, from arithmetic only: the drawing (greens.js), the solid trunks and the check for variety all ask here.
import { random } from './greens-paint.js';
import { KINDS, MODELS, FIRST } from './greens-grow.js';

const { PI, sin, cos, sqrt, min, max, abs, floor, round, hypot } = Math, mix = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => min(max(x, a), b);
const hash = (a, b, c) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return (n ^ n >>> 16) >>> 0; }, unit = (a, b, c) => hash(a, b, c) / 4294967296;
/** soft noise of the place, 0..1, so that a wood changes its trees over a hundred metres and not at the border of a tile */
const patch = (x, z, s) => { const i = floor(x), j = floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(unit(i, j, s), unit(i + 1, j, s), a), mix(unit(i, j + 1, s), unit(i + 1, j + 1, s), a), b); };

// words in the data -> kinds here; the first that fits
const WORDS = [['pollard', 'pollarded lime'], ['mountain ash', 'rowan'], ['rowan', 'rowan'], ['sorbus', 'rowan'], ['young', 'young'], ['stake', 'young'], ['chestnut', 'horse chestnut'], ['plane', 'plane'], ['lime', 'lime'], ['oak', 'oak'], ['sycamore', 'sycamore'], ['birch', 'silver birch'], ['cherry', 'cherry'], ['plum', 'cherry'], ['maple', 'maple'], ['beech', 'copper beech'], ['holly', 'holly'], ['yew', 'yew'], ['pine', 'scots pine'], ['leyland', 'leylandii'], ['lawson', 'lawson cypress'], ['cypress', 'lawson cypress'], ['willow', 'willow'], ['poplar', 'poplar'], ['magnolia', 'magnolia'], ['monkey', 'monkey puzzle'], ['puzzle', 'monkey puzzle'], ['ash', 'ash'], ['hazel', 'hazel'], ['bramble', 'bramble'], ['bracken', 'bracken']], known = new Map();
const word = f => { let k = known.get(f); if (k === undefined) { const l = f.toLowerCase(); k = WORDS.find(w => l.includes(w[0]))?.[1] ?? ''; known.set(f, k); } return k; };
// what grows how high when nobody says: [kind, share] per band of height
const BANDS = [
  [4.2, [['young', 22], ['cherry', 16], ['rowan', 8], ['magnolia', 14], ['holly', 10], ['lawson cypress', 12], ['maple', 8], ['yew', 5], ['silver birch', 5]]],
  [7, [['cherry', 24], ['rowan', 15], ['maple', 10], ['silver birch', 13], ['holly', 9], ['lawson cypress', 10], ['leylandii', 6], ['magnolia', 5], ['yew', 5], ['pollarded lime', 3]]],
  [10.5, [['silver birch', 17], ['maple', 13], ['cherry', 13], ['leylandii', 9], ['lawson cypress', 9], ['rowan', 6], ['lime', 6], ['sycamore', 6], ['ash', 6], ['oak', 4], ['yew', 4], ['willow', 3], ['holly', 3], ['monkey puzzle', 1]]],
  [15, [['lime', 15], ['sycamore', 14], ['silver birch', 11], ['ash', 11], ['oak', 10], ['horse chestnut', 9], ['maple', 5], ['copper beech', 6], ['scots pine', 6], ['willow', 4], ['leylandii', 5], ['plane', 3], ['monkey puzzle', 1]]],
  [99, [['lime', 21], ['oak', 16], ['sycamore', 15], ['plane', 12], ['horse chestnut', 11], ['ash', 11], ['copper beech', 7], ['scots pine', 4], ['poplar', 3]]],
];
const draw = (l, r) => { let t = 0; for (const [, w] of l) t += w; t *= r; for (const [k, w] of l) if ((t -= w) < 0) return k; return l[0][0]; };

/** Everything about one tree: { kind, m (skeleton), x, z, y, h, yaw, sx, sy, flip, lx, lz (lean), c (leaf colour), dens, lod, wa, wp (its own bulge), dark, r (crown), foot (solid radius or 0) } */
export function choose(x, z, h, form, s, deep = 0, wide = 1) {
  const R = random(hash(round(x * 20), round(z * 20), s | 0)), kind = word(form || '') || draw((BANDS.find(b => h < b[0]) ?? BANDS[4])[1], R()), K = KINDS[kind], at = FIRST[kind];
  // Of the skeletons that suit this height, neighbours take different ones: they are dealt out by place, not by chance, and the next round is mirrored.
  const deal = floor(x / 9.6) + 2 * floor(z / 9.6); let m = at, off = 9; for (let i = 0; i < K.n; i++) { const k = at + ((deal + i) % K.n + K.n) % K.n, e = max(abs(Math.log(h / MODELS[k].h)), .47); if (e < off) { off = e; m = k; } }
  const M = MODELS[m], sy = h / M.h, stiff = M.make || M.under ? .4 : 1, sx = sy ** .85 * mix(.86, 1.15, R()) * wide;
  const tilt = (R() < .13 ? .085 : .032) * stiff * (M.stake ? 1.4 : 1), a = R() * 2 * PI, t = M.tint[min(floor(R() ** (kind === 'cherry' || kind === 'lawson cypress' || kind === 'maple' ? 1.05 : 1.2) * M.tint.length), M.tint.length - 1)], l = mix(.84, 1.17, R()), warm = mix(-.11, .07, R());
  return { kind, m, x, z, y: 0, h, yaw: R() * 2 * PI, sx, sy, flip: (floor(deal / K.n) & 1) === 1, lx: cos(a) * tilt * R(), lz: sin(a) * tilt * R(), c: [t[0] * l * (1 + warm), t[1] * l, t[2] * l * (1 - warm * .8)], dens: mix(M.dens[0], M.dens[1], R()), lod: clamp(sqrt(11 / h), .85, 1.9) * (M.under ? 1.35 : 1 + .75 * deep), wa: mix(.03, .15, R()) * stiff, wp: R() * 6.28, dark: deep, r: (M.rx ?? M.r) * sx * 1.25, foot: M.under ? 0 : max(M.solid ? M.solid * sx : M.r0 * sx * (M.stems ? 2 : 1.12) + .04, .12) };
}

const line = (v, o) => { const q = (v - o) / 240; return abs(q - round(q)) < .002; };   // the borders of the tiles: a wood cut off there goes on behind them
/** All that grows in a wood: a hem of low trees and bushes along its real edges, tall trees with closed crowns inside. */
export function fill({ p, s }) {
  const N = p.length / 2, E = [], out = []; let A = 0, P = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; if (N < 3) return out;
  for (let i = 0; i < N; i++) { const ax = p[i * 2], az = p[i * 2 + 1], k = (i + 1) % N * 2, bx = p[k], bz = p[k + 1], l = hypot(bx - ax, bz - az); A += (ax - p[0]) * (bz - p[1]) - (bx - p[0]) * (az - p[1]); x0 = min(x0, ax); x1 = max(x1, ax); z0 = min(z0, az); z1 = max(z1, az); if (l > .01 && !(ax === bx && line(ax, -720)) && !(az === bz && line(az, -600))) { E.push(ax, az, bx, bz, l); P += l; } }
  A = abs(A) / 2; const bank = A < P * 6.5, hem = bank ? 5 : 9;
  const inside = (x, z) => { let c = false; for (let i = 0, j = N - 1; i < N; j = i++) { const zi = p[i * 2 + 1], zj = p[j * 2 + 1]; if (zi > z !== zj > z && x < (p[j * 2] - p[i * 2]) * (z - zi) / (zj - zi) + p[i * 2]) c = !c; } return c; };
  const depth = (x, z) => { let d = 1e9; for (let i = 0; i < E.length; i += 5) { const ax = E[i], az = E[i + 1], bx = E[i + 2] - ax, bz = E[i + 3] - az, t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0, 1), u = x - ax - bx * t, v = z - az - bz * t, q = u * u + v * v; if (q < d) d = q; } return sqrt(d); };
  // One wood gets at most about 460 trees and 340 bushes. When that is not enough they stand further apart and are wider.
  const e0 = bank ? 4.4 : 5.4, i0 = 9.4, k = max(1, sqrt((min(P * hem, A) / e0 ** 2 + max(A - P * hem, 0) / i0 ** 2) / 460)), wide = min(sqrt(k), 1.35), tree = (x, z, h, f, q, deep) => { const t = choose(x, z, h, f, q, deep, wide); out.push(t); };
  const grid = (g, salt, f) => { for (let j = floor(z0 / g); j <= z1 / g; j++) for (let i = floor(x0 / g); i <= x1 / g; i++) { const a = hash(i, j, salt), x = (i + .5 + ((a & 1023) / 1023 - .5) * .8) * g, z = (j + .5 + ((a >>> 10 & 1023) / 1023 - .5) * .8) * g; if (x > x0 && x < x1 && z > z0 && z < z1 && inside(x, z)) f(x, z, a >>> 20, depth(x, z)); } };
  const sort = (x, z, r, edge) => { const a = patch(x / 130, z / 130, 7), b = patch(x / 60, z / 60, 11); if (bank) return r < .24 ? 'maple' : r < .44 ? 'ash' : r < .6 ? 'silver birch' : r < .72 ? 'sycamore' : r < .82 ? 'cherry' : r < .92 ? 'oak' : 'poplar'; if (a > .68 && b > .4) return r < .7 ? 'scots pine' : r < .88 ? 'silver birch' : 'oak'; if (a < .36) return r < .5 ? 'silver birch' : r < .84 ? 'oak' : r < .93 ? 'rowan' : 'holly'; return r < .4 ? 'oak' : r < .6 ? 'sycamore' : r < .74 ? 'ash' : r < .84 ? 'silver birch' : r < .9 ? 'horse chestnut' : edge ? 'holly' : 'copper beech'; };
  grid(e0 * k, 31, (x, z, q, d) => { if (d < 1.1 || d > hem) return; const r = unit(q, round(x), 5), low = d < 3.6, f = sort(x, z, r, true); tree(x, z, f === 'holly' ? 4 + 3 * unit(q, 3, 1) : (bank ? mix(5, 10.5, unit(q, 1, 9)) : low ? mix(6, 10, unit(q, 1, 9)) : mix(9, 15.5, unit(q, 1, 9))), f, q, .25); });
  grid(i0 * k, 37, (x, z, q, d) => { if (d <= hem) return; const f = sort(x, z, unit(q, round(z), 6), false); tree(x, z, f === 'holly' || f === 'rowan' ? mix(5, 8, unit(q, 2, 2)) : mix(13.5, 20.5, patch(x / 45, z / 45, 3)) * mix(.88, 1.1, unit(q, 2, 9)), f, q, 1); });
  const bush = (x, z, q, deep) => { const r = unit(q, round(x * 3), round(z * 3)), heath = patch(x / 40, z / 40, 21), f = heath > .58 ? (r < .7 ? 'bracken' : r < .88 ? 'bramble' : 'hazel') : r < .42 ? 'bramble' : r < .78 ? 'hazel' : r < .88 ? 'holly' : 'bracken', v = unit(q, 8, 8); tree(x, z, f === 'bramble' ? mix(.7, 1.4, v) : f === 'bracken' ? mix(.8, 1.4, v) : f === 'holly' ? mix(1.8, 3.6, v) : mix(2, 4.4, v), f, q, deep); };
  const b = max(1, (P / 3 + A / 110) / 340); for (let i = 0; i < E.length; i += 5) { const [ax, az, bx, bz, l] = E.slice(i, i + 5), n = round(l / (3 * b)); for (let j = 0; j < n; j++) { const q = hash(round(ax * 4) + j, round(az * 4), 77), t = (j + .2 + .6 * (q & 255) / 255) / n, o = .7 + 2.6 * (q >>> 8 & 255) / 255, x = mix(ax, bx, t), z = mix(az, bz, t), nx = (bz - az) / l * o, nz = -(bx - ax) / l * o; if (inside(x + nx, z + nz)) bush(x + nx, z + nz, q >>> 16, .15); else if (inside(x - nx, z - nz)) bush(x - nx, z - nz, q >>> 16, .15); } }
  grid(sqrt(110 * b), 41, (x, z, q, d) => { if (d > 3.5) bush(x, z, q, .8); });
  return out;
}
/** An item (or any other thing with the kind 'tree' or 'wood') -> the trees it stands for */
export const plant = o => o.kind === 'wood' ? fill(o) : [choose(o.x, o.z, clamp(o.h || 8, 3, 28), o.form, o.s)];
/** Trunks a bike must not go through: [[x, z, r], ...] in the world */
export function solids(items) { const out = []; for (const o of items) if (o.kind === 'wood' || o.kind === 'tree') for (const t of plant(o)) if (t.foot) out.push([t.x, t.z, t.foot]); return out; }
const say = t => `${t.kind}/${t.m}${t.flip ? 'm' : ''} yaw${round(t.yaw * 6)} wide${round(t.sx / t.sy * 12)} high${round(t.h * 2)} lean${round(t.lx * 60)},${round(t.lz * 60)} leaf${t.c.map(v => round(v * 250))} full${round(t.dens * 20)} bulge${round(t.wa * 30)},${round(t.wp)}`;
export const look = o => o.kind === 'wood' ? 'wood ' + fill(o).slice(0, 12).map(say).join(' | ') : say(plant(o)[0]);

/** For the bench: an avenue of big trees on both pavements, gardens with small ones behind, a park and a wood. */
export function demo(X, Z) {
  const out = [], R = random(9), u16 = () => R() * 65536 | 0, tree = (x, z, h, form = '') => out.push({ kind: 'tree', x: X + x, y: 0, z: Z + z, h, form, s: u16() });
  const AVENUE = ['lime', 'lime', 'lime', 'plane', 'lime', 'horse chestnut', 'lime', 'sycamore', 'lime', 'oak'];
  for (const side of [-1, 1]) for (let i = 0, x = -146 + side * 3; x < 150; i++, x += 9.5 + 3 * R()) { if (R() < .06) continue; const gap = R() < .12; tree(x, side * 4.55, gap ? 3.4 + R() * 1.2 : 13 + 6.5 * R(), gap ? 'young' : x > 70 ? (i % 2 ? 'plane' : '') : AVENUE[R() * 10 | 0]); }
  for (const side of [-1, 1]) for (let x = -148; x < 150; x += 7.2) { if (side > 0 && x > 40) continue; if (side < 0 && x < -60) continue; if (R() < .62) tree(x + R() * 4, side * mix(8.2, 11.5, R()), 3 + 3.6 * R() ** 1.4); if (R() < .72) tree(x + R() * 5, side * mix(25, 44, R()), 3.4 + 9 * R() ** 1.6); }
  // the park: south of the street, east end
  for (let i = 0; i < 46; i++) { const x = 48 + 96 * R(), z = 14 + 92 * R(); if (out.some(o => hypot(o.x - X - x, o.z - Z - z) < 7)) continue; tree(x, z, 8 + 14 * R(), ['', '', '', 'copper beech', 'willow', 'scots pine', 'monkey puzzle', 'oak'][R() * 8 | 0]); }
  // one of each, in a row, behind the park
  Object.keys(KINDS).filter(k => !KINDS[k].under).forEach((k, i) => tree(-140 + i * 13, 128, min(MODELS[FIRST[k]].h, 20), k));
  out.push({ kind: 'wood', p: [-150, -13, -112, -11.5, -74, -14, -66, -40, -70, -88, -96, -120, -150, -124].map((v, i) => v + (i % 2 ? Z : X)), s: 12 });
  return out;
}
