// Shops: what stands over them (UPPERS) and the fronts themselves (FRONTS). All sizes are real: a door is 1.98 m, a fascia .5 to .75, a window what a joiner of its day made.
import * as THREE from 'three';
import { TRADES } from './big-pics.js';
export const G = 13, DARK = 0x222427, STEEL = 0x8c9296, WHITE = 0xe9e8e2, STONE = 0xb9ab92;
const c0 = new THREE.Color(), { max, min, round, abs, sin, cos } = Math;
export const lin = h => (c0.setHex(h), [c0.r, c0.g, c0.b]), deep = (h, k) => { const c = v => Math.min(255, v * k | 0); return c(h >> 16) << 16 | c(h >> 8 & 255) << 8 | c(h & 255); }, one = (R, a) => a[R() * a.length | 0];
/** a colour a little off, as no two batches of brick are the same */
export const off = (R, h, k = .09) => { const m = 1 + (R() - .5) * 2 * k, t = (R() - .5) * k; return [16, 8, 0].reduce((a, s, i) => a | max(0, min(255, (h >> s & 255) * m * (1 + (i ? i === 1 ? 0 : -t : t)))) << s, 0); };

/** signs that have had some summers */
const dull = h => { const v = [h >> 16, h >> 8 & 255, h & 255], g = v[0] * .3 + v[1] * .59 + v[2] * .11; return v.reduce((a, c) => a << 8 | round(c + (g - c) * .2), 0); };

// ---- what stands over a shop. b brick [scan, colours], tr dressings, fr window frames, w half width, s sill and h head above the floor, rise of the arch (over 1: pointed), g glazing, d dressing, l lights, bay = metres per window,
// fin/pan covering and its colour (big-base.js), top: eaves | parapet | gable | shaped | step, x extras (big-build.js)
const RED = [0x835648, 0x754c42, 0x8e6350, 0x684640, 0x7e5a50], DUN = [0x6e4e42, 0x7a5546, 0x5f4a42], RUST = [0x7c5e50, 0x866a58, 0x6e544a, 0x8a6452, 0x927660], BUFF = [0xb99f78, 0xa98c68, 0xc4ac84], SAND = [0xc0a883, 0xb09a78, 0xa89272], CREAM = [0xe4dcc6, 0xe9e4d6, 0xd8d2c0, 0xdcd0b0], WOOD = [0x2b2420, 0x33291f, 0x1f1d1c, 0x4a3524];
export const UPPERS = {
  stone: { age: 'vic', b: [2, RED], tr: [0xc4b698, 0xb8a888], fr: [WHITE, 0x5a2f28], w: .5, s: .75, h: 2.45, rise: 0, g: 1, d: 3, str: 1, bay: 2.3, top: 'eaves', corb: 1 },
  bands: { age: 'vic', b: [2, RED], tr: [0xb8a888], fr: [WHITE, 0x3f4a42], w: .5, s: .75, h: 2.4, rise: .45, g: 0, d: 0, bay: 2.1, fin: 7, pan: [0x3a3c46, 0xb49a6c], top: 'eaves', corb: 1 },
  oriel: { age: 'vic', b: [1, RED], tr: [0xc4b698, WHITE], fr: [WHITE, 0x7a2a24], w: .46, s: .8, h: 2.35, rise: 0, g: 2, d: 1, bay: 2.4, top: 'gable', x: ['oriel'], corb: 1 },
  terra: { age: 'vic', b: [1, [0x92604f, 0x9a6853]], tr: [0xb0664a, 0xa85c44], fr: [WHITE, 0x2f3a36], w: .55, s: .7, h: 2.5, rise: .95, g: 1, d: 5, str: 1, bay: 2.2, top: 'parapet', x: ['urns'], quoin: 1 },
  stucco: { age: 'vic', b: [-1, CREAM], tr: [0xd8d0bc, 0xe8e2d2, 0xb8b4a8], fr: [WHITE, 0x22262a], w: .5, s: .7, h: 2.45, rise: 0, g: 1, d: 4, str: 1, bay: 2.2, top: 'parapet', roll: 1 },
  shaped: { age: 'vic', b: [2, RED], tr: [0xc4b698, 0xb09a78], fr: [WHITE], w: 1.15, s: .8, h: 2.4, rise: .2, g: 1, d: 2, l: 3, bay: 5, top: 'shaped', str: 1, quoin: 1 },
  plain: { age: 'vic', b: [2, DUN], tr: [0x8a8478, 0xa89a80], fr: [WHITE, 0xd8d8d4], w: .48, s: .8, h: 2.3, rise: .22, g: 1, d: 0, bay: 2.5, top: 'eaves' },
  pilaster: { age: 'vic', b: [2, RED], tr: [0xc0b090, 0xd2c8b0], fr: [WHITE, 0x4a2a22], w: .85, s: .75, h: 2.45, rise: .25, g: 1, d: 2, l: 2, bay: 3.2, top: 'parapet', x: ['pilasters', 'pediment'] },
  painted: { age: 'vic', b: [2, [0xd8d2c4, 0xa8b4b0, 0xc8b8a8, 0x8a9aa0, 0xe0d0a8]], tr: [WHITE, 0x3a3e42], fr: [WHITE, 0x22262a], w: .5, s: .8, h: 2.3, rise: .3, g: 4, d: 2, bay: 2.3, top: 'eaves' },
  tudor: { age: 'inter', b: [-1, CREAM], tr: [0x3a2c22], fr: [WHITE, 0x2b2420], w: .95, s: .85, h: 2.15, rise: 0, g: 5, d: 9, l: 2, bay: 2.9, fin: 6, pan: WOOD, top: 'gable', x: ['barge'] },
  tudorbay: { age: 'inter', b: [-1, CREAM], tr: [0x3a2c22], fr: [WHITE, 0x4a3524], w: .6, s: .9, h: 2.1, rise: 0, g: 5, d: 9, bay: 2.4, fin: 6, pan: WOOD, top: 'eaves', x: ['oriel', 'jetty'] },
  georgian: { age: 'inter', b: [1, RUST], tr: [WHITE, 0xc8bca0], fr: [WHITE], w: .5, s: .75, h: 2.3, rise: 0, g: 3, d: 1, bay: 2.1, quoin: 1, top: 'eaves', x: ['dentils'] },
  deco: { age: 'inter', b: [-1, [0xe6e0d0, 0xdcd8cc, 0xe8dcc0]], tr: [0x3f6a62, 0x2f4a6a, 0xd8d2c0], fr: [0x3a5a52, WHITE, 0x2a3a4a], w: 1.2, s: .95, h: 2.25, rise: 0, g: 4, d: 9, l: 3, bay: 3.6, top: 'step', x: ['fins'] },
  faience: { age: 'inter', b: [-1, [0xddd4bc, 0xc8d0c0, 0xe2d8c4]], tr: [0x3a6a5a, 0x7a3428, 0x2f4a6a], fr: [0x3a4a44, WHITE], w: .9, s: .85, h: 2.3, rise: 0, g: 5, d: 9, l: 2, bay: 2.9, fin: 10, pan: [0x3a7a64, 0x9a3a2a, 0x2f4f7a, 0x1f2224], top: 'step' },
  crittall: { age: 'inter', b: [1, RUST], tr: [0xb8b0a0, 0x8a4a38], fr: [WHITE, 0x3a4a44], w: 1.25, s: .9, h: 2.2, rise: 0, g: 5, d: 1, l: 1, bay: 3.8, top: 'parapet', x: ['soldier'] },
  rough: { age: 'inter', b: [-1, CREAM], tr: [0x9a5a44, 0xb8b0a0], fr: [WHITE], w: .8, s: .85, h: 2.2, rise: 0, g: 4, d: 0, l: 2, bay: 2.8, fin: 3, top: 'eaves', x: ['oriel'], hung: 1 },
  infill: { age: 'post', b: [4, [0xa8a69c, 0x9c9a92]], tr: [0xb8b6ac], fr: [0xd8dad8, 0x8a9094], w: 1.35, s: .85, h: 2.3, rise: 0, g: 4, d: 9, l: 1, bay: 3, fin: 12, pan: [0x3f7a8a, 0xc8a040, 0x8a3a30, 0x4a6a4a, 0x6a8ab0, 0xd8d8d0], top: 'parapet', x: ['frame'] },
  picture: { age: 'post', b: [1, BUFF], tr: [WHITE, 0xd0d0c8], fr: [WHITE], w: 1.05, s: .85, h: 2.2, rise: 0, g: 4, d: 2, bay: 3.1, top: 'eaves' },
  hung: { age: 'post', b: [1, RUST], tr: [0xc8c8c0], fr: [WHITE], w: .95, s: .9, h: 2.2, rise: 0, g: 4, d: 9, bay: 2.9, fin: 11, pan: [0x7a5044, 0x62483f, 0x86604f], top: 'eaves' },
  spar: { age: 'post', b: [-1, [0xb4ae9e, 0xa8a498, 0xc4bca8]], tr: [WHITE, 0x9a9a92], fr: [WHITE], w: .95, s: .9, h: 2.2, rise: 0, g: 4, d: 1, bay: 2.7, fin: 3, top: 'parapet' },
  slabs: { age: 'post', b: [0, [0x6e5a4e, 0x7e6a5a, 0x8a5a4a]], tr: [0xb0ada2, 0xc4c2b8], fr: [WHITE, 0xc8cccc], w: 1.1, s: .9, h: 2.25, rise: 0, g: 4, d: 9, bay: 2.8, fin: 5, top: 'parapet' },
  ribs: { age: 'post', b: [4, [0xb0aea4, 0xc0beb4]], tr: [0xc8c6bc], fr: [0x9aa0a2, 0x3a3e42], k: 3, w: .14, s: .8, h: 2.35, g: 1, d: 0, bay: 1.25, pan: [0x3a5a6a, 0x4a4f52, 0x6a7a5a, 0x8a5a3a], top: 'parapet' },
  strip: { age: 'post', b: [1, [0x8a5a48, 0x9a6a54]], tr: [0xd0cec4], fr: [WHITE, 0x7a7f82], k: 1, s: .95, h: 2.2, g: 2, d: 0, bay: 2.6, top: 'parapet', x: ['slabline'] },
  tall: { age: 'new', b: [0, [0xa8604a, 0x7a706a, 0x4f4644]], tr: [0x3a3c40], fr: [0x2c2e32, 0x54585a], k: 4, w: .62, s: .1, h: 2.4, g: 2, d: 0, l: 1, bay: 2.2, pan: [0x3a3c40, 0x8a7a5a], top: 'parapet' },
  panels: { age: 'new', b: [-1, [0xc8c6c0, 0x8a9094, 0xd8d4ca]], tr: [0x9a9c9e], fr: [0x2c2e32], w: .95, s: .45, h: 2.35, rise: 0, g: 2, d: 9, bay: 2.8, fin: 9, pan: [0xb8683a, 0x3a5a6a, 0x5a5e62, 0xc89a3a], top: 'parapet' },
  juliet: { age: 'new', b: [1, SAND], tr: [WHITE, 0x8a8478], fr: [0x3a3c40, WHITE], w: .8, s: .08, h: 2.2, rise: 0, g: 2, d: 0, bay: 2.7, top: 'eaves', x: ['juliets'] },
  render: { age: 'new', b: [-1, [0xe4e2da, 0xd0ccc0]], tr: [0x9a9c9e], fr: [0x3a3c40], w: .9, s: .7, h: 2.2, rise: 0, g: 2, d: 9, bay: 2.9, fin: 4, mix: 1, pan: [0x9a6a42], top: 'parapet' },
};
export const UPPER = Object.keys(UPPERS);

// ---- fronts
/** The whole look of one shop. t trade, u-width decides nothing here; all choices come from the seed. */
export function shopLook(R, trade, name, front, gf, atlas) {
  const t = TRADES[trade], [paint, fascia, text] = one(R, t.pal).map((h, i) => i < 2 ? dull(h) : h), trad = front === 'trad' || front === 'arcade' || front === 'tile', shut = front === 'shut' || front === 'board'; let hi = min(gf - .06, trad ? 3.45 + R() * .15 : 3.2 + R() * .35), fh = front === 'box' ? .72 : front === 'grand' ? .5 : trad ? .52 : .5 + R() * .16; const lo = max(2.12, hi - fh);
  hi = min(hi, gf - .02); const metal = one(R, [0xb8bcbe, 0xb8bcbe, 0x4a3a2c, 0xe4e4e0, 0x2a2c2e]), fr = trad || front === 'panel' ? R() < .65 ? paint : 0xe4decf : front === 'lobby' ? 0x9a8a5a : metal, cool = ['phones', 'vape', 'chemist', 'grocer', 'wash', 'kebab', 'pound'].includes(trade);
  const f = { trade, name, front, paint, fascia: R() < .12 ? off(R, 0xd8d4c8) : off(R, fascia, .05), text, icon: atlas.icon[t.icon], lo, hi, head: lo - .05, side: R() < .36 ? 0 : R() < .5 ? -1 : 1, stall: trad ? .5 + R() * .15 : front === 'grand' ? .08 : one(R, [.12, .3, .45]), trans: lo > 2.6 && (trad || R() < .5) ? 2.12 : 9, mull: trad ? .95 + R() * .3 : front === 'arcade' ? .8 : 1.5 + R() * .9, deep: front === 'grand' || front === 'frost' ? .1 : R() < .5 ? .75 : .15, film: R() < .55 && t.film.includes(5) ? one(R, [0, 0, 3]) : one(R, t.film), fr, z: front === 'box' ? .3 : front === 'grand' ? .08 : .14 + R() * .06, seed: R(), v: R() * 8 | 0, extra: R(), hang: R(), awn: R(), alarm: R(), show: t.show, room: t.room, warm: cool ? [.95, 1.02, 1.06] : trade === 'empty' ? [.4, .4, .4] : [1.06, .9, .68], ink: lin(trade === 'empty' ? one(R, [0x2f8f83, 0xb8452e, 0xe8e6e0]) : front === 'wrap' ? fascia : 0xffffff) };
  { const lum = h => (h >> 16) * .3 + (h >> 8 & 255) * .59 + (h & 255) * .11, a = lum(f.fascia); if (abs(a - lum(text)) < 70) f.text = a > 120 ? off(R, 0x26282e) : 0xf4efe2; }   // it must be readable
  if (front === 'arcade') { f.mull = .85; f.trans = 9; } if (front === 'frost') { f.film = one(R, [2, 6]); f.trans = 9; } if (front === 'grand') f.trans = 9; if (shut) f.show = 14; if (front === 'wrap') f.film = 5; return f;
}
/** Its design row for the wall shader; blind = no door in it. */
export const shopRow = (f, blind = false) => [...lin(f.paint), f.room, 0, 0, 0, f.show, ...lin(f.front === 'shut' ? 0x8c9092 : f.fr), f.front === 'shut' ? 2 : f.front === 'trad' || f.front === 'tile' ? 0 : 1, blind ? 2 : f.side, f.stall, f.trans, f.mull, ...f.warm, f.deep, f.seed, f.film, 2, 0, f.head, .5, 0, 0, ...f.ink, 0];

/** The board with the name. Letters are never stretched: the rest of the board is filled. */
export function board(T, F, a, b, lo, hi, z, back, f, code = 20, at = 0) {
  if (hi - lo < .1 || b - a < .3) return; const s = f.name, tw = min((b - a) * .94, (hi - lo - .03) * s.asp), th = tw / s.asp, m = (lo + hi) / 2, c = max(a + tw / 2 + .02, min(b - tw / 2 - .02, (a + b) / 2 + at * (b - a - tw) / 2)), fill = code === 33 ? 33 : G, blank = { ch: 0, u0: .9999, u1: .9999, v0: .9999, v1: .9999 };
  T.face(F, c - tw / 2, c + tw / 2, m - th / 2, m + th / 2, z, back, code, f.text, s); T.face(F, a, b, m + th / 2, hi, z, back, fill, back, blank); T.face(F, a, b, lo, m - th / 2, z, back, fill, back, blank); T.face(F, a, c - tw / 2, m - th / 2, m + th / 2, z, back, fill, back, blank); T.face(F, c + tw / 2, b, m - th / 2, m + th / 2, z, back, fill, back, blank);
}
export function awning(T, F, a, b, z, y0, drop, out, c1, c2) {
  const n = max(2, round((b - a) / .6)), G1 = c1 === c2 ? 12 : 11, y1 = y0 - drop, up = { ch: 0, u0: 0, u1: n, v0: 0, v1: 0 }, bk = { ...up, u0: n, u1: 0 }, d = deep(c1, .6), e = deep(c2, .6); T.quad(F, [a, y1, out], [b, y1, out], [b, y0, z], [a, y0, z], c1, G1, c2, up); T.quad(F, [a, y0 - .02, z], [b, y0 - .02, z], [b, y1 - .02, out], [a, y1 - .02, out], d, G1, e, up); T.quad(F, [a, y1 - .2, out], [b, y1 - .2, out], [b, y1, out], [a, y1, out], c1, G1, c2, up); T.quad(F, [b, y1 - .2, out - .01], [a, y1 - .2, out - .01], [a, y1, out - .01], [b, y1, out - .01], d, G1, e, bk); for (const u of [a + .05, b - .05]) T.box(F, u - .012, u + .012, y1 - .02, y1 + .01, z, out, STEEL, 14, 'flrt');
}
const pic = (T, F, P, n, i, a, b, y0, y1, d, tint = 0xffffff) => T.face(F, a, b, y0, y1, d, tint, 31, 0, P.at(n, i));
/** What must be there from afar: fascia with name, pilasters, awning, canopy. F at the pavement in the middle of the shop, w wide; dl, dr = how far the pavement falls at the ends. */
export function shopBody(T, F, w, f, dl, dr, P) {
  const h = w / 2, { front, paint, lo, hi, z, v } = f, old = front === 'trad' || front === 'arcade', pw = old ? .24 : front === 'tile' ? .3 : .12, tile = one(() => v / 8, [0x1f4a3a, 0x7a1f1c, 0xe4e0d2, 0x2a4a6a, 0xd8c890, 0x3a2a22, 0x5a8a7a, 0xe8e4da]), code = front === 'tile' ? 29 : G, col = front === 'tile' ? tile : front === 'slab' ? 0xa8a69c : paint, c2 = 0xc8c0b0;
  for (const [a, b, d] of [[-h, -h + pw, dl], [h - pw, h, dr]]) { T.g = F.y - d; T.box(F, a, b, -d - .15, old ? hi : lo, 0, z - .04, col, front === 'slab' ? 4 : code, 'flr'); } T.g = F.y;
  const a = -h + (old ? pw : 0), b = h - (old ? pw : 0), at = f.extra < .2 ? -1 : f.extra > .9 ? 1 : 0;
  if (front === 'box') { T.box(F, a, b, lo, hi, 0, z, f.fascia, 33, 'lrtb'); board(T, F, a, b, lo, hi, z, f.fascia, f, 33, at); }
  else if (front === 'grand') { board(T, F, a + .1, b - .1, lo, hi, z, f.fascia, f, 20, at); T.box(F, a, b, lo, hi, 0, z - .01, f.fascia, 17, 'lrtb'); }
  else if (front === 'banner') { T.box(F, a, b, lo, hi, 0, z - .03, deep(paint, .8), G, 'flrtb'); board(T, F, a + .15, b - .15 - f.hang * .4, lo + .03, hi - .03, z, f.fascia, f, 20, at); }
  else { T.box(F, a, b, lo, hi, 0, z, f.fascia, G, 'lrtb'); board(T, F, a, b, lo, hi, z, f.fascia, f, 20, at); }
  if (old) { T.box(F, -h - .03, h + .03, hi, hi + .09, 0, z + .16, paint, G, 'flrtb'); T.box(F, -h, h, hi + .09, hi + .13, 0, z + .1, 0x8a9094, 16, 'flrt'); }
  if (front === 'slab') { T.box(F, -h, h, hi, hi + .16, 0, 1.05, 0xb0aea4, 4, 'flrtb'); }
  if (f.awn < (old || front === 'stall' ? .42 : .2) && front !== 'shut' && front !== 'board' && front !== 'slab' || front === 'stall') { const c = one(() => (f.awn * 97) % 1, [0x8a2b22, 0x1f4a3a, 0x24406a, 0xc88a24, 0x2f6f6a, 0xb8482a, 0x3a5a2a, paint]); awning(T, F, a + .08, b - .08, z, lo + .01, .45, 1.1 + f.extra * .4, c, f.hang < .55 ? 0xe9e4d8 : c); }
  if (front === 'shut') pic(T, F, P, 'wide', [0, 1, 0, 2, 6, 5, 3, 0][v], -h + pw, h - pw, .0, lo, .12);
  if (front === 'board') { const n = max(2, round((w - pw * 2) / 1.22)), q = (w - pw * 2) / n; for (let i = 0; i < n; i++) pic(T, F, P, 'door', i === (v % n) ? 23 : 22, -h + pw + i * q, -h + pw + (i + 1) * q, .02, lo, .08 + (i % 2) * .018, i % 2 ? 0xe0e0e0 : 0xffffff); }
  if (front === 'half') { const y = 1.75 + f.extra * .5; pic(T, F, P, 'wide', [0, 3, 0, 2, 0, 1, 0, 0][v], -h + pw, h - pw, y, lo, .1); }
  if (front === 'wrap') { const y = f.extra < .5 ? 1.05 : .75, L = f.side < 0 ? -h + 1.25 : -h + pw, M = f.side > 0 ? h - 1.25 : h - pw; if (f.side) { T.face(F, L, M, .05, y, .06, f.fascia, 17); T.face(F, L, M, lo - .42, lo, .06, f.fascia, 17); for (let u = L + .2, i = v; u < M - .75; u += 1.05 + f.hang * .4, i++) pic(T, F, P, 'bill', i % 8, u, u + .72, y + .15, y + 1.05, .062); } }
}
/** What only matters from near by. */
export function shopNear(T, F, w, f, dl, dr, P, room) {
  const h = w / 2, { front, paint, lo, hi, z, v } = f, old = front === 'trad' || front === 'arcade', dk = deep(paint, .7), shut = front === 'shut' || front === 'board';
  if (old) for (const [a, b, d] of [[-h, -h + .24, dl], [h - .24, h, dr]]) { T.box(F, a - .02, b + .02, -d - .1, .26 - min(d, 0), 0, z, dk, G); T.box(F, a + .05, b - .05, .45, lo - .35, z - .04, z - .015, dk, G); T.box(F, a - .02, b + .02, lo - .2, lo - .08, 0, z + .04, paint, G); T.box(F, a - .01, b + .01, lo, hi, 0, z + .1, paint, G, 'flrb'); T.box(F, a + .05, b - .05, hi - .4, hi - .05, z + .1, z + .15, dk, G); if (v % 2) T.quad(F, [a - .02, hi + .09, z + .18], [b + .02, hi + .09, z + .18], [(a + b) / 2, hi + .34, z + .1], [(a + b) / 2, hi + .34, z + .1], paint, G); }
  // the joinery stands out from the glass: a stallriser with its sill, posts, a transom; the doorway is a hole between them
  if (!shut && front !== 'arcade' && front !== 'wrap') { const c = f.fr, m = f.side ? f.side * (h - .72) : 0, stall = max(.1, f.stall), wood = old || front === 'panel', d = wood ? .1 : .075, e0 = -h + (old ? .24 : .12), e1 = -e0; for (const [a, b] of [[e0, m - .56], [m + .56, e1]]) { if (b - a < .25) continue;
      if (front !== 'tile') T.box(F, a, b, -max(dl, dr, 0) - .1, stall - .03, .025, d, front === 'lobby' ? 0x2a2624 : paint, front === 'slab' ? 29 : G, 'fr'); T.box(F, a, b, stall - .03, stall + .03, .025, d + .06, wood ? c : 0xb8bcbe, wood ? G : 14, 'flrt'); if (wood && stall > .35) for (let u = a + .12, n = max(1, round((b - a) / .9)), q = (b - a - .12) / n; n--; u += q) T.box(F, u, u + q - .12, .12, stall - .13, d, d + .02, dk, G, 'f');
      for (const u of [a, b - .06]) T.box(F, u, u + .06, stall, lo - .04, .025, d, c, G, 'flr'); if (f.trans < 8) T.box(F, a, b, f.trans - .03, f.trans + .04, .025, d, c, G, 'ftb'); }
    T.box(F, m - .56, m + .56, -.12, .025, 0, .2, 0x8f8c84, 4, 'ft'); }
  if (front === 'arcade') { const n = max(2, round((w - .5) / .85)), q = (w - .5) / n; for (let i = 0; i < n; i++) { const a = -h + .25 + i * q, m = a + q / 2, r = q / 2 - .03; for (let s = 0; s < 6; s++) { const A = s / 6 * 3.1416, B = (s + 1) / 6 * 3.1416; T.quad(F, [m - cos(A) * r, lo - r - .02 + sin(A) * r, .07], [m - cos(B) * r, lo - r - .02 + sin(B) * r, .07], [m - cos(B) * (q / 2), lo, .07], [m - cos(A) * (q / 2), lo, .07], f.fr, G); } if (i) T.box(F, a - .03, a + .03, f.stall, lo, .03, .1, f.fr, G); } }
  if (front === 'tile' && f.side) { const a = f.side < 0 ? -h + 1.3 : -h + .3, b = f.side > 0 ? h - 1.3 : h - .3; T.box(F, a, b, -max(dl, dr, 0) - .1, f.stall, .02, .06, f.v % 2 ? 0xe4e0d2 : 0x1f4a3a, 29, 'ft'); T.box(F, a, b, f.stall, f.stall + .05, .02, .12, 0xd8d4c8, 7); }
  if (front === 'lobby') { T.box(F, -h + .1, h - .1, lo - .46, lo - .02, .02, .07, 0xc8b88a, G); for (let u = -h + .4; u < h - .3; u += .42) T.box(F, u - .012, u + .012, lo - .44, lo - .04, .07, .085, 0x6a5a34, 14, 'f'); T.box(F, -h + .1, h - .1, lo - .5, lo - .46, .02, .11, 0xb8a060, 14); T.box(F, -h + .1, h - .1, f.stall - .03, f.stall + .02, .02, .08, 0xb8a060, 14); }
  if (front === 'slab') for (let u = -h + .9; u < h - .3; u += 1.8) T.quad(F, [u - .12, hi - .012, .4], [u + .12, hi - .012, .4], [u + .12, hi - .012, .64], [u - .12, hi - .012, .64], 0xfff0d0, 22);
  if (front === 'panel') { for (let u = -h + .7; u < h - .4; u += max(1.1, (w - 1.4) / 3)) { T.box(F, u - .01, u + .01, hi + .04, hi + .06, z - .02, z + .4, DARK, 14); T.box(F, u - .07, u + .07, hi - .06, hi + .05, z + .32, z + .46, DARK, 14); } }
  if (['half', 'box', 'shut', 'alu', 'wrap'].includes(front) && (front !== 'alu' || v < 4)) { T.box(F, -h + .1, h - .1, lo - .2, lo, .02, front === 'box' ? .2 : z + .06, front === 'shut' ? 0x7d8387 : STEEL, G, 'flrb'); for (const u of [-h + .1, h - .16]) T.box(F, u, u + .06, -.1, lo - .2, .02, .13, 0x7d8387, 14); }
  if (front === 'stall') { const L = f.side < 0 ? -h + 1.35 : -h + .2, M = f.side > 0 ? h - 1.35 : f.side ? h - .2 : -.7, food = f.trade === 'florist' ? [4, 4] : f.trade === 'hardware' || f.trade === 'pound' || f.trade === 'pets' ? [5, 5] : [0, 1, 2, 3]; let k = v; for (let u = L; u + .9 < M + .05; u += .96) { const s = P.at('crate', food[k++ % food.length]); T.quad(F, [u, .55, .98], [u + .92, .55, .98], [u + .92, .85, .3], [u, .85, .3], 0xffffff, 31, 0, s); T.quad(F, [u, .42, .98], [u + .92, .42, .98], [u + .92, .55, .98], [u, .55, .98], 0x6a4a2c, 28); T.box(F, u, u + .92, .02, .42, .35, .9, 0x3a6a3a, 17, 'flr'); } }
  if (f.hang < .4 && !shut) { const u = f.side > 0 ? -h + .18 : h - .18, r = .58, y = min(lo, room - .75), d = .3; if (front === 'box' || front === 'wrap' || front === 'half') { T.box(F, u - .06, u + .06, y, y + r, d, d + r, f.fascia, 33); for (const q of [1, -1]) T.side(F, u + .061 * q, q, y + .02, y + r - .02, d + .02, d + r - .02, f.fascia, 33, f.text, f.icon); T.box(F, u - .02, u + .02, y + .1, y + .14, 0, d, DARK, 14, 'flrt'); T.box(F, u - .02, u + .02, y + .44, y + .48, 0, d, DARK, 14, 'flrt'); } else { T.box(F, u - .025, u + .025, y, y + r, d, d + r, f.fascia, G); for (const q of [1, -1]) T.side(F, u + .027 * q, q, y + .02, y + r - .02, d + .02, d + r - .02, f.fascia, 20, f.text, f.icon); T.box(F, u - .014, u + .014, y + r + .04, y + r + .07, 0, d + r + .06, 0x1a1a1a, 14, 'flrt'); } }
  if (f.trade === 'barber' && !shut) { const u = f.side < 0 ? -h + 1.2 : h - 1.2; T.box(F, u - .06, u + .06, 1.55, 2.15, .15, .27, 0xf0f0ec, G); for (let i = 0; i < 5; i++) T.quad(F, [u - .062, 1.58 + i * .11, .272], [u + .062, 1.64 + i * .11, .272], [u + .062, 1.69 + i * .11, .272], [u - .062, 1.63 + i * .11, .272], i % 2 ? 0x2a4a9a : 0xc8282a, G); }
  if (f.trade === 'pawn') for (const [x, y] of [[-.13, .1], [.13, .1], [0, -.12]]) T.drum(F, h - .3 + x, .5, .09, .09, hi + .3 + y, hi + .46 + y, 0xc8a040, 14, 6, true);
  if (f.trade === 'empty' || f.awn > .93) { const u = -h + w * (.25 + f.extra * .5); T.box(F, u - .3, u + .3, min(hi + .25, room), min(hi + .85, room + .6), 0, .03, 0xffffff, G, 'lrtb'); pic(T, F, P, 'note', 10 + v % 2, u - .3, u + .3, min(hi + .25, room), min(hi + .85, room + .6), .032); }
  // letterbox-height odds and ends: opening hours, a bin of leaflets, a camera
  if (front === 'frost') pic(T, F, P, 'note', 15, f.side < 0 ? -h + 1.25 : h - 1.4, f.side < 0 ? -h + 1.4 : h - 1.25, 1.3, 1.5, .1);
}
export const FRONT = ['trad', 'alu', 'box', 'tile', 'half', 'banner', 'panel', 'stall', 'arcade', 'lobby', 'slab', 'grand', 'frost', 'wrap', 'shut', 'board'];
