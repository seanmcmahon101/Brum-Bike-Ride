// The back extensions of houses: outriggers, kitchens, lean-tos, conservatories. Thousands of them, each a dozen quads, so neighbours share their pages.
// Walls stand on the footprint, the lowest eaves at e, the highest roof at r. One plane or two over the whole outline: that fits any shape.
import { rng } from '../signs.js';
import { tris, cut, area } from './big-shape.js';
import { G, WHITE, off, one, deep } from './big-shop.js';
import { rowOf, addRow, fr, gnd, seg, pic } from './big-build.js';
const { max, min, abs, round, floor, hypot } = Math;

// the bricks of houses.js, by age, greyed as it greys its back walls
const BRICKS = { vic: [0xb0674b, 0xa65a43, 0x9c5140, 0x8a4a40, 0xb87455, 0x7d5148, 0xa9634c, 0xbd9d78], inter: [0xa0604b, 0x8f5545, 0xa86c52, 0x84524a, 0x9a6650, 0xb07a5c, 0x7b4f48], post: [0xa87c62, 0xb7977a, 0x946354, 0xa5735c, 0x856659, 0xbca184, 0x9c5f4e], new: [0xa8634e, 0xb67a60, 0xc4a988, 0x935648, 0xa58f80, 0xb98b6c] };
const RENDER = [0xeae6dc, 0xe8dfc8, 0xe2d8bf, 0xd9cfb9, 0xcfc8ba], PAINT = [0xece9e1, 0xebe3cb, 0xe9dfc4, 0xc3ced2, 0xd8cdb8, 0xc9d6c4], DASH = [0xc9bda5, 0xb8ae9c, 0xd6cdba, 0xa99e8a], WOOD = [0x8a7458, 0x5a5e60, 0x9aa49a, 0x3f4a50], PIPE = [0x2a2c2e, 0x2a2c2e, 0xd8d8d4, 0x5a5e60];
const SLATE = [0x5c6470, 0x666a72, 0x545a62, 0x5a5e66], CLAY = [0x8a5640, 0x9c6547, 0x744c3a, 0x805a45], TILE = [0x7d7267, 0x756355, 0x6b5247, 0x6b6c6e], FELT = [0x4a4b4c, 0x55534e, 0x6a6864, 0x3e4042];
const grey = (h, k) => { const c = [h >> 16, h >> 8 & 255, h & 255], g = c[0] * .3 + c[1] * .5 + c[2] * .2; return c.reduce((a, v) => a << 8 | min(255, round(v + (g - v) * k)), 0); };
/** what the walls are made of; the number is how unlikely it is at each age: vic, inter, post, new */
export const SKINS = { brick: [0, 0, 0, 0], newbrick: [1.2, 1.2, 1, .8], painted: [1.7, 1.6, 1.6, 2], render: [1.9, 1.4, 1.3, 1], dash: [2.8, 1.6, 1.5, 3], boards: [3.6, 3.2, 2.4, 1.6] };
const AGE = { vic: 0, inter: 1, post: 2, new: 3 };

/** the shape of the roof: one of flat, out (falls away from the house), left, right (falls sideways), gable, glass */
export function shape(b, against) {
  const { it, E } = b, r = rng(it.s * 11 + 3), P = b.P; for (const e of E) { const x = (e.ax + e.bx) / 2, z = (e.az + e.bz) / 2; e.at = against.some(([a, c]) => { const X = c[0] - a[0], Z = c[1] - a[1], l = X * X + Z * Z || 1, k = ((x - a[0]) * X + (z - a[1]) * Z) / l; return k > -.05 && k < 1.05 && hypot(x - a[0] - X * k, z - a[1] - Z * k) < .1 && abs(e.dx * X + e.dz * Z) > .9 * Math.sqrt(l); }); }
  const long = L => L.reduce((a, e) => e.L > a.L ? e : a), at = E.filter(e => e.at); b.main = long(at.length ? at : E); const m = b.main, ext = (x, z) => { let a = 1e9, c = -1e9; for (const p of P) { const t = p[0] * x + p[1] * z; a = min(a, t); c = max(c, t); } return [a, c]; };
  const e = b.e = max(2.1, it.e), top = b.r = max(it.r, e + .02), H = b.H = top - e, O = ext(-m.nx, -m.nz), S = ext(m.dx, m.dz), D = max(.5, O[1] - O[0]), W = max(.5, S[1] - S[0]), A = abs(area(P)); b.O = O; b.Sx = S;
  if (H <= .35) { b.form = 'flat'; return; }
  const so = H / D, ss = H / W, sg = H / (W / 2), ok = (s, a, c) => s >= a && s <= c, C = []; if (it.fl < 2 && e < 2.9 && A > 5 && A < 26 && so < .7 && P.length < 9 && r() < (it.age === 'vic' ? .07 : .15)) { b.form = 'glass'; return; }
  if (ok(so, .1, 1)) C.push('out', ...(D < W * 1.1 ? ['out', 'out'] : [])); if (ok(ss, .2, 1.05)) C.push(it.s & 1 ? 'left' : 'right', ...(D > W ? [it.s & 1 ? 'left' : 'right'] : [])); if (ok(sg, .42, 1.25)) C.push('gable', ...(D > W * .9 ? ['gable'] : []));
  b.form = C.length ? one(r, C) : so < .1 ? 'out' : so < ss ? 'out' : 'left';     // left, right: which side is the high one
}

function prep(b, K, others, touch) {
  if (b.S) return b; const { it, E } = b, R = rng((it.hs ?? it.s) * 7 + 5), r = rng(it.s * 13 + 1), age = AGE[it.age] === undefined ? 'post' : it.age, y = it.y; b.rs = r(); touch(b, others);
  let lo = it.lo ?? y; for (const q of E) { q.ga = K.NW.ground(q.ax + b.X, q.az + b.Z); q.gb = K.NW.ground(q.bx + b.X, q.bz + b.Z); lo = min(lo, q.ga); } b.foot = min(lo, y) - .3; b.gm = y;
  if (b.form === 'left' || b.form === 'right') { // the high side of a lean-to stands against the neighbour's, if there is one
    let s = 0; for (const e of E) if (!e.at) s += e.cov * (e.nx * b.main.dx + e.nz * b.main.dz); if (abs(s) > .8) b.form = s < 0 ? 'left' : 'right'; }
  // it.wall is the house's own back wall as it averages on screen (houses.js), and a scan here averages to 1: so it goes in as it is.
  // neighbours were built by one hand: the brick goes by the place, the shade by the house
  const cell = rng((floor((b.X + b.x) / 55) * 73 + floor((b.Z + b.z) / 55) * 179 + 1e6) % 65521 + 7), base = it.wall ?? deep(grey(BRICKS[age][cell() * BRICKS[age].length | 0], .3), .86), lay = age === 'vic' ? one(cell, [1, 2, 2, 0]) : one(cell, [2, 0, 1]), k = b.skin, glass = b.form === 'glass', big = it.fl > 1;
  const br = glass ? [-1, 0xe6e6e2] : k === 'brick' ? [lay, off(R, base, it.wall === undefined ? .06 : .025)] : k === 'newbrick' ? [one(r, [0, 1]), off(r, deep(grey(one(r, BRICKS.new), .3), .88), .06)] : [k === 'painted' ? lay : -1, off(r, one(r, { painted: PAINT, render: RENDER, dash: DASH, boards: WOOD }[k]), .06)], old = k === 'brick' && age === 'vic';
  const fr_ = r() < .75 ? WHITE : one(r, [0x3a3e43, 0x5a3a26, 0x2f4a3a]), stone = one(r, [0xa8a090, 0xb8b0a0, 0xc8c4b8]); b.n = b.e > 4.4 ? max(2, round(b.e / 2.75)) : 1; b.fh = min(b.e / b.n, 2.8); const hd = min(2.1, b.fh - .22);
  b.S = glass ? { br, trc: 0xe6e6e2, frc: 0xeeeeea, w: .43, s: .62, h: min(b.e - .16, 2.3), g: 0, d: 0, l: 1 } : { br, trc: k === 'render' || k === 'boards' ? WHITE : stone, frc: fr_, w: .42 + r() * .22, s: big && b.fh < 2.3 ? .7 : .95, h: hd, g: old ? 1 : one(r, [0, 1, 4, 4]), d: old ? one(r, [0, 1]) : 1, l: r() < .25 ? 2 : 1, rise: old && r() < .5 ? .16 : 0, fin: k === 'dash' ? 3 : k === 'boards' ? 4 : 0 };
  // the roof
  const s = b.form === 'flat' ? 0 : b.H / (b.form === 'gable' ? (b.Sx[1] - b.Sx[0]) / 2 : b.form === 'out' || glass ? b.O[1] - b.O[0] : b.Sx[1] - b.Sx[0]); b.tan = s; b.cov = glass ? [32, one(r, [0x9ab0b8, 0xb8c4c4, 0xa8b0a4])] : s < .24 ? [15, one(r, FELT)] : s < .36 ? [24, off(r, one(r, TILE), .1)] : age === 'vic' && r() < .75 ? [6, off(r, one(R, SLATE), .08)] : age === 'inter' && r() < .7 ? [23, off(r, one(R, CLAY), .08)] : [24, off(r, one(R, TILE), .08)];
  const { O, Sx, H, main: m } = b, mid = (Sx[0] + Sx[1]) / 2, half = (Sx[1] - Sx[0]) / 2 || 1, dep = O[1] - O[0] || 1, wide = half * 2, f = b.form; b.mid = mid;
  // the wall against the house looks at it, so away from the house is against its normal
  b.at = f === 'flat' ? () => 0 : f === 'gable' ? (x, z) => H * max(0, 1 - abs(x * m.dx + z * m.dz - mid) / half) : f === 'left' ? (x, z) => H * (Sx[1] - x * m.dx - z * m.dz) / wide : f === 'right' ? (x, z) => H * (x * m.dx + z * m.dz - Sx[0]) / wide : (x, z) => H * (O[1] + x * m.nx + z * m.nz) / dep;
  // door and windows: on the free walls, the door on the longest
  const free = E.filter(e => !e.at && e.L > 1.2 && e.cov < e.L * .25).sort((p, q) => q.L - p.L); for (const e of E) { e.door = 0; e.win = 0; } b.pipe = PIPE[r() * 4 | 0];
  if (glass) for (const e of free) e.win = max(1, round(e.L / .98)); else for (const [i, e] of free.entries()) if (i < 3) { if (!i && e.L > 1.5) e.door = r() < .5 ? -1 : 1; const l = e.L - (e.door ? 1.2 : 0); if (l > 1.45 && (i < 1 || r() < (i < 2 ? .75 : .3))) e.win = min(3, max(1, floor(l / 3.1 + .35))); }
  if (glass && free[0]) free[0].door = 1; b.dk = one(r, [5, 5, 4, 6, 8, 5, 17, 25]); b.free = free; return b;
}
export const ready = prep;

const convex = P => { for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 1e-4) return false; } return true; };
/** an outline in as few quads as is easy */
function quads(P) {
  if (convex(P)) { const o = []; for (let i = 1; i + 1 < P.length; i += 2) o.push(i + 2 < P.length ? [P[0], P[i], P[i + 1], P[i + 2]] : [P[0], P[i], P[i + 1]]); return o; }
  const T = tris(P), o = []; while (T.length) { const t = T.pop(); let q = t; for (let j = T.length - 1; j >= 0 && q === t; j--) for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], u = T[j]; if (!u.includes(a) || !u.includes(b)) continue; const c = u.find(p => p !== a && p !== b), Q = [a, c, b, t[(i + 2) % 3]]; if (c && convex(Q)) { q = Q; T.splice(j, 1); break; } } o.push(q); } return o;
}

/** walls, roof, fascias, door: seen from everywhere */
export function body(b, W, T, K) {
  const { it, E, S, form } = b, y = it.y, top = y + b.e, m = b.main, row = addRow(b, K, rowOf(S, b.fh, b.rs)), P = b.P, h = b.at; T.g = y;
  const wall = (e, u0, u1, win, bay) => { // straight pieces under the slope
    const us = [u0]; if (form === 'gable') { const p = (e.ax * m.dx + e.az * m.dz) - b.mid, k = e.dx * m.dx + e.dz * m.dz, u = -p / k; if (abs(k) > .01 && u > u0 + .05 && u < u1 - .05) us.push(u); } us.push(u1); const H = us.map(u => form === 'flat' ? e.at || e.cov > e.L * .7 ? b.H - .01 : 0 : max(0, h(e.ax + e.dx * u, e.az + e.dz * u))), type = win ? 1 : 0;
    const each = (a, c, cb) => { for (const q of e.runs) { const s = max(a, q.u0), t = min(c, q.u1); if (t - s > .01) cb(s, t, q.c); } };
    for (let i = 0; i + 1 < us.length; i++) { const at = u => H[i] + (H[i + 1] - H[i]) * (u - us[i]) / (us[i + 1] - us[i]); if (us.length === 2 || !win) each(us[i], us[i + 1], (s, t, c) => { const a = at(s), d = at(t); let y0 = b.foot; if (c >= 0) { y0 = max(y0, min(y + c - .4, top + min(a, d) - .06)); } seg(b, W, e, s, t, y0, top, y, row, c < 0 ? type : 0, c < 0 ? bay : 0, b.fh, b.n, a, d); }); else seg(b, W, e, us[i], us[i + 1], top, top, y, row, 0, 0, b.fh, b.n, H[i], H[i + 1]); }
    if (us.length > 2 && win) seg(b, W, e, u0, u1, b.foot, top, y, row, 1, bay, b.fh, b.n); };
  for (const e of E) { const D = form !== 'glass' && e.door && e.win ? 1.2 : 0, a = D && e.door < 0 ? D : 0, c = e.L - (D && e.door > 0 ? D : 0); if (D) wall(e, a ? 0 : c, a ? D : e.L, 0, 0); wall(e, a, c, e.win, e.win ? (c - a) / e.win : 0);
    if (e.door) { const u = e.du = form === 'glass' ? (floor(e.win / 2) + .5) * e.L / e.win : e.door < 0 ? .62 : e.L - .62, F = b.doorF = { ...fr(b, e, u), y: max(gnd(e, u), y - .3) + .04 }, dh = b.dh = min(2, y + b.e - F.y - .08); if (form === 'glass') T.face(F, -.4, .4, .02, dh, .03, 0x9ab0b8, 32); else pic(T, F, K, 'door', b.dk, -.4, .4, 0, dh, .055); } }
  const [code, col] = b.cov, lay = (Q, hh) => { for (const q of quads(Q)) { const w = q.map(p => [p[0], hh(p[0], p[1]), p[1]]); T.world(w[0], w[1], w[2], w[3] || w[2], col, code); } };
  if (form === 'flat') { // felt on a board that stands out a little
    const n = P.length, o = P.map((p, i) => { const c = E[i], a = E[(i + n - 1) % n], q = 1 + a.nx * c.nx + a.nz * c.nz, k = .045 / max(.35, q), A = a.at ? 0 : k, B = c.at ? 0 : k; return [p[0] + a.nx * A + c.nx * B, p[1] + a.nz * A + c.nz * B]; }); lay(o, () => y + b.r);
    for (const e of E) { if (e.at || e.cov > e.L * .7) continue; const a = o[e.i], c = o[(e.i + 1) % n]; T.world([a[0], top - .06, a[1]], [c[0], top - .06, c[1]], [c[0], y + b.r, c[1]], [a[0], y + b.r, a[1]], S.br[1] === 0 ? WHITE : b.pipe === 0x2a2c2e ? 0xe2e2de : b.pipe, G); }
  } else {
    const up = (x, z) => top + max(0, h(x, z)); if (form === 'gable') for (const s of [1, -1]) for (const Q of cut(P, m.dx * b.mid, m.dz * b.mid, m.dx * s, m.dz * s)) lay(Q, up); else lay(P, up);
    b.low = []; for (const e of E) { const a = h(e.ax, e.az), c = h(e.bx, e.bz); if (e.at || e.cov > e.L * .5 || max(a, c) > b.H * .12 + .02) continue; const F = fr(b, e, 0, b.e), d = -.16 * b.tan; b.low.push(e); T.quad(F, [0, a + d, .16], [e.L, c + d, .16], [e.L, c, 0], [0, a, 0], col, code); T.quad(F, [0, a + d - .13, .16], [e.L, c + d - .13, .16], [e.L, c + d, .16], [0, a + d, .16], form === 'glass' ? WHITE : b.pipe === 0xd8d8d4 ? WHITE : 0xd8d8d4, G); }
  }
}

/** pipes, frames, a step, boards on the gable: only from close by */
export function near(b, T) {
  const { it, E, form, main: m } = b, y = it.y, r = rng(it.s * 5 + 9), old = b.pipe; T.g = y; if (b.doorF) { const F = b.doorF; T.box(F, -.46, .46, -.12, b.dh + .06, 0, .035, form === 'glass' ? WHITE : b.S.frc, G, 'flrt'); T.box(F, -.5, .5, -.3, -.0, 0, .32, 0x9a978f, 4, 'flrt'); if (r() < .5 && form !== 'glass') { const x = b.dh; T.box(F, -.08, .08, x + .12, x + .3, 0, .13, 0x2a2c2e, G, 'flr'); } }
  const pipe = (e, u, h0, h1, w, d, c) => T.box(fr(b, e, u), -w / 2, w / 2, h0, h1, d, d + w, c, G, 'flr'); const low = form === 'flat' ? b.free.slice(0, 1) : b.low.slice(0, 2);
  for (const [i, e] of low.entries()) { const out = form === 'flat' ? .05 : .16, h = b.e - .16 * b.tan; if (form !== 'flat') T.box(fr(b, e, 0, 0), -.05, e.L + .05, h - .11, h - .01, out, out + .1, old, G, 'ftlr'); if (!i) { const u = e.door < 0 || e.door === 0 && r() < .5 ? e.L - .12 : .12; pipe(e, u, gnd(e, u) - y - .05, form === 'flat' ? b.r - .12 : h - .1, .07, .03, old); } }
  if (form === 'glass') { // glazing bars down the slope
    const h = b.at, n = min(7, round((b.Sx[1] - b.Sx[0]) / .75)); for (let i = 1; i < n; i++) { const t = b.Sx[0] + (b.Sx[1] - b.Sx[0]) * i / n; let a = 1e9, c = -1e9; for (const e of E) { const p = e.ax * m.dx + e.az * m.dz - t, q = e.bx * m.dx + e.bz * m.dz - t; if (p * q > 0 || p === q) continue; const k = p / (p - q), o = -(m.nx * (e.ax + e.dx * e.L * k) + m.nz * (e.az + e.dz * e.L * k)); a = min(a, o); c = max(c, o); } if (c - a < .4) continue; const at = (o, w) => { const x = m.dx * (t + w) - m.nx * o, z = m.dz * (t + w) - m.nz * o; return [x, y + b.e + max(0, h(x, z)) + .03, z]; }; T.world(at(c, -.03), at(c, .03), at(a, .03), at(a, -.03), WHITE, G); }
    return; }
  const big = E.filter(e => !e.at && e.cov < .3 && e.L > 1.2); if (big.length && b.n > 1 && r() < .7 || big.length && r() < .2) { const e = big[big.length - 1], u = e.L * (r() < .5 ? .1 : .9), t = b.e + b.at(e.ax + e.dx * u, e.az + e.dz * u); if (!(e.door && abs(u - e.du) < .6)) pipe(e, u, gnd(e, u) - y - .05, min(b.r + .02, t + .5), .11, .04, r() < .6 ? 0x2a2c2e : 0x8a8c8c); }
  if (b.free.length && r() < .55) { const e = b.free[0], u = e.door < 0 ? 1.32 : e.L - 1.32; if (e.L > 1.7) T.box(fr(b, e, u, 0), -.11, .11, 1.75, 1.97, 0, .16, 0xd2d4d0, 17, 'flrt'); }
  if (form !== 'flat') for (const e of E) { // boards along the slopes
    if (e.at || e.cov > .3 || b.low.includes(e)) continue; const us = [0], k = e.dx * m.dx + e.dz * m.dz, u = (b.mid - e.ax * m.dx - e.az * m.dz) / k; if (form === 'gable' && abs(k) > .01 && u > .05 && u < e.L - .05) us.push(u); us.push(e.L); const F = fr(b, e, 0, b.e), c = b.S.trc === WHITE || r() < .6 ? WHITE : deep(b.S.br[1], .8); for (let i = 0; i + 1 < us.length; i++) { const a = us[i], d = us[i + 1], p = b.at(e.ax + e.dx * a, e.az + e.dz * a), q = b.at(e.ax + e.dx * d, e.az + e.dz * d); if (abs(p - q) < .02 && form === 'gable') continue; T.quad(F, [a, p - .13, .05], [d, q - .13, .05], [d, q + .015, .05], [a, p + .015, .05], c, G); T.quad(F, [a, p + .015, .05], [d, q + .015, .05], [d, q + .015, -.02], [a, p + .015, -.02], c, G); } }
}
