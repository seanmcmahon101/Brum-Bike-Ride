// Building with walls, windows, buttresses, roofs, battlements and spires, on top of the landmarks' Mould. Everything is drawn twice by the same plan: near with holes, mullions and mouldings, far as flat faces of the same colours.
// Plan: x right, z towards you, in the building's own turned frame; heights are the game's own (y0 = the building's zero is taken off here). A wall runs from p to q with its outside on the left as you walk: seen from outside it goes from left to right.
import { arched, arc, rectUp } from '../landmarks/kit.js';
import { surround, cornice } from '../landmarks/orders.js';
const PI = Math.PI, OCT = { a0: PI / 8, a1: PI / 8 + 2 * PI, crease: 20 }, { cos, sin, max, min, hypot, atan2, round } = Math;
export { arched, arc, rectUp, surround, cornice, OCT, PI };
export const rect = (x0, z0, x1, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], circle = (x, y, r, n = 16) => Array.from({ length: n }, (_, i) => [x + cos(i * 2 * PI / n) * r, y + sin(i * 2 * PI / n) * r]);

export class Mason {
  /** look: { mat, wall, dress, dressMat, roof, roofTone } */
  constructor(S, yaw, y0, low, look) { Object.assign(this, { S, yaw, y0, low, near: S.near, c: cos(yaw), s: sin(yaw), mat: 'stone', dressMat: 'plain', roof: 'slate', roofTone: [.12, .125, .135], glassTone: [1, 1, 1], ...look }); this.at(); }
  at(x = 0, z = 0, a = 0) { this.S.at(this.c * x + this.s * z, -this.y0, -this.s * x + this.c * z, this.yaw + a); return this; }
  run(p, q) { const dx = q[0] - p[0], dz = q[1] - p[1]; this.at(p[0], p[1], atan2(-dz, dx)); return hypot(dx, dz); }
  get W() { return this.S[this.mat].tone(...this.wall); }
  get D() { return this.S[this.dressMat].tone(...this.dress); }
  get R() { return this.S[this.roof].tone(...this.roofTone); }
  get G() { return this.S.glass.tone(...this.glassTone); }

  // ---- openings: each draws itself on the wall plane of the present frame and gives back its hole (near only)
  gothic(x, y, w, ys, { lights = 2, k = 1.25, z = 0, frame = .16, rose = true, sill = true } = {}) {
    const o = arched(x, y, w, ys, this.near ? 10 : 4, k), D = this.D; if (!this.near) { D.poly(arched(x, y - .15, w + .4, ys, 4, k), [], (a, b) => [a, b, z + .03], [0, 0, 1]); this.G.pane(o, z + .06, w / lights, .5, 0); return null; }
    surround(D, o, z, { w: frame, d: .09 }); this.G.pane(o, z - .28, .28, .38, 0); const n = lights, lw = w / n, top = max(...o.map(p => p[1])), pr = r => [[-r, z - .27], [-r * .5, z - .16], [r * .5, z - .16], [r, z - .27]], yl = n > 1 ? ys - lw * .25 : ys; if (sill) D.box(x - w / 2 - .2, y - .16, z, x + w / 2 + .2, y, z + .16, 'k');
    if (n > 1) { for (let i = 1; i < n; i++) D.box(x - w / 2 + i * lw - .05, y, z - .27, x - w / 2 + i * lw + .05, yl + lw * .55, z - .15, 'kbt'); for (let i = 0; i < n; i++) D.trim(arched(x - w / 2 + (i + .5) * lw, y, lw, yl, 6, k).slice(2).reverse(), pr(.05), { crease: 60 }); if (rose) { const cy = (yl + lw * .95 + top) / 2 + .02 * w, r = min(w * .2, (top - yl) * .24); D.trim(circle(x, cy, r, 12).reverse(), pr(.05), { closed: true, crease: 60 }); if (n > 3) for (const e of [-1, 1]) D.trim(circle(x + e * w * .23, yl + lw * 1.15, r * .6, 10).reverse(), pr(.04), { closed: true, crease: 60 }); } }
    return o;
  }
  round(x, y, r, { z = 0, frame = .2 } = {}) { const o = circle(x, y, r, this.near ? 18 : 10); if (!this.near) { this.D.poly(circle(x, y, r + .2, 10), [], (a, b) => [a, b, z + .03], [0, 0, 1]); this.G.pane(o, z + .06, .4, .4, 0); return null; } surround(this.D, o, z, { w: frame, d: .1, foot: false }); this.G.pane(o, z - .25, .3, .3, 0); return o; }
  /** Square window. bars: panes across and up. lintel: a stone head, key a keystone. */
  square(x, y, w, h, { z = 0, bars = [2, 3], kind = .5, frame = .12, sill = true, lintel = true, key = false, cut = .16, arch = 0, proud = .06 } = {}) {
    const o = arch ? segment(x, y, w, h, arch, this.near ? 6 : 3) : rectUp(x - w / 2, y, x + w / 2, y + h), D = this.D; if (!this.near) { if (frame || lintel) D.poly(rectUp(x - w / 2 - frame, y - (sill ? .12 : 0), x + w / 2 + frame, y + h + (lintel ? .25 : 0)), [], (a, b) => [a, b, z + .02], [0, 0, 1]); this.G.pane(o, z + .05, w / bars[0], h / bars[1], kind); return null; }
    if (frame) surround(D, o, z, { w: frame, d: proud }); if (lintel) D.box(x - w / 2 - .16, y + h + (arch || 0), z, x + w / 2 + .16, y + h + .26, z + proud, 'k'); if (sill) D.box(x - w / 2 - .14, y - .13, z, x + w / 2 + .14, y, z + .13, 'k'); if (key) D.box(x - .13, y + h - .05, z, x + .13, y + h + .4, z + proud + .07, 'k'); this.G.pane(o, z - cut, w / bars[0], h / bars[1], kind); return o;
  }
  door(x, y, w, ys, { k = 1.2, z = 0, tone = [.05, .025, .015], arch = true, deep = .35, frame = .3 } = {}) { const o = arch ? arched(x, y, w, ys, this.near ? 10 : 4, k) : rectUp(x - w / 2, y, x + w / 2, ys); if (!this.near) { this.S.plain.tone(...tone).poly(o, [], (a, b) => [a, b, z + .04], [0, 0, 1]); return null; } if (frame) surround(this.D, o, z, { w: frame, d: .16 }); const P = this.S.plain.tone(...tone); P.poly(o, [], (a, b) => [a, b, z - deep], [0, 0, 1]); P.tone(tone[0] * .4, tone[1] * .4, tone[2] * .4); P.box(x - .015, y, z - deep, x + .015, arch ? ys + w * .5 : ys, z - deep + .015, 'k'); for (const h of [.5, 1.7]) P.box(x - w / 2 + .1, y + h, z - deep, x + w / 2 - .1, y + h + .07, z - deep + .03, 'k'); return o; }
  louvre(x, y, w, ys, { z = 0, k = 1.25, frame = .15 } = {}) { const o = arched(x, y, w, ys, this.near ? 8 : 4, k); this.S.louvre.tone(.2, .19, .17).poly(o, [], (a, b) => [a, b, z + (this.near ? -.2 : .05)], [0, 0, 1]); if (!this.near) return null; if (frame) surround(this.D, o, z, { w: frame, d: .08 }); return o; }

  /** A wall from p to q. open: function(L) that draws the openings and returns the holes. top: extra points over the wall, from right to left (gable). */
  wallTo(p, q, y0, y1, open, { top = [], plinth = 0, deep = .3, coping = 0 } = {}) {
    const L = this.run(p, q), H = open ? (open(L) || []).filter(Boolean) : []; this.W.wall([[0, y0], [L, y0], [L, y1], ...top.map(([u, y]) => [u * L, y]), [0, y1]], this.near ? H : [], 0, H.length ? -deep : 0);
    if (plinth) { const y = max(plinth, y0); this.W.sweep([[0, 0], [L, 0]], [[.14, y0], [.14, y - .12], [0, y + .02]]); }
    if (coping && top.length === 1) { const [u, yr] = top[0], D = this.D; if (this.near) D.trim([[-.12, y1 - .06], [u * L, yr + .1], [L + .12, y1 - .06]], [[-.16, 0], [-.13, .12], [0, .15], [.06, .1], [.07, -.35]], { crease: 30 }); else D.trim([[-.12, y1 - .06], [u * L, yr + .1], [L + .12, y1 - .06]], [[-.16, .1], [.07, .1], [.07, -.3]]); }
    return L;
  }
  /** Ground outside the present wall at x along it (d.land: heights the main thread read off the map on a grid). */
  land(x) { const g = this.lie; if (!g) return -1e9; const S = this.S.plain, X = S.x + x * S.c + S.s * .8, Z = S.z - x * S.s + S.c * .8, i = max(0, min(g.n - 2, (X - g.x) / g.d)), j = max(0, min(g.m - 2, (Z - g.z) / g.d)), a = i | 0, b = j | 0, u = i - a, v = j - b, H = (p, q) => g.h[q * g.n + p]; return (H(a, b) * (1 - u) + H(a + 1, b) * u) * (1 - v) + (H(a, b + 1) * (1 - u) + H(a + 1, b + 1) * u) * v; }
  /** Row of n openings between a and b along the wall. */
  row(n, a, b, f) { const o = [], d = (b - a) / n; for (let i = 0; i < n; i++) { const h = f(a + (i + .5) * d, i); if (h) typeof h[0]?.[0] === 'number' ? o.push(h) : o.push(...h); } return o.filter(Boolean); }
  /** Buttress in the present wall frame, in stages that step back. */
  butt(x, y0, y1, w = .6, d = .8, n = 2) { const M = this.W, D = this.D, h = (y1 - y0) / n; for (let i = 0; i < n; i++) { const a = y0 + i * h, b = a + h, o = d * (1 - i / n), o1 = i === n - 1 ? 0 : d * (1 - (i + 1) / n), yb = b - .5; M.box(x - w / 2, a, 0, x + w / 2, yb, o, 'kt' + (this.near ? 'b' : 'b')); D.quad([x - w / 2, yb, o], [x + w / 2, yb, o], [x + w / 2, b, o1], [x - w / 2, b, o1]); for (const e of [-1, 1]) M.poly([[o, yb], [o1, b], [0, b], [0, yb]], [], (z, y) => [x + e * w / 2, y, z], [e, 0, 0]); } }
  /** Plain moulded band along a closed or open plan path. */
  band(path, y, h = .3, o = .12, closed = true) { this.at(); if (this.near) this.D.sweep(path, [[0, y], [o * .7, y + .04], [o, y + h * .35], [o, y + h * .7], [0, y + h]], { closed }); else this.D.sweep(path, [[0, y], [o, y], [o, y + h], [0, y + h]], { closed }); }
  /** Battlements on a plan path: coped merlons with gaps between them, standing on a low wall. */
  battle(path, y, { h = 1, w = .85, t = .36, closed = true, low = .45, corners = true } = {}) {
    const n = path.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const p = path[i], q = path[(i + 1) % n], L = this.run(p, q), M = this.W, D = this.D, k = max(1, round((L - w) / (w * 1.75))); if (L < .4) continue; M.box(0, y, -t, L, y + low, 0, 'b'); if (this.near) D.sweep([[0, 0], [L, 0]], [[0, y - .28], [.12, y - .16], [.14, y - .04], [0, y + .06]]);
      for (let j = 0; j <= k; j++) { const c = w / 2 + j * (L - w) / k; M.box(c - w / 2, y + low, -t, c + w / 2, y + h, 0, 'bt'); if (this.near) D.box(c - w / 2 - .04, y + h, -t - .04, c + w / 2 + .04, y + h + .1, .05, 'b'); else D.quad([c - w / 2, y + h, 0], [c + w / 2, y + h, 0], [c + w / 2, y + h, -t], [c - w / 2, y + h, -t]); } }
  }
  pinnacle(x, z, y0, h, r = .32) { this.at(); const D = this.D; if (this.near) { D.lathe([[r, y0], [r, y0 + h * .4], [r * 1.35, y0 + h * .42], [r * 1.35, y0 + h * .47], [r * .85, y0 + h * .5], [r * .12, y0 + h * .93], [r * .4, y0 + h * .95], [0, y0 + h]], 4, { x, z, a0: PI / 4, a1: PI / 4 + 2 * PI, crease: 25 }); } else D.lathe([[r, y0], [r, y0 + h * .45], [0, y0 + h]], 4, { x, z, a0: PI / 4, a1: PI / 4 + 2 * PI, crease: 25 }); }
  /** Two slopes with the ridge along x (or along z). over: eaves; ends: how far the ridge ends draw in (hips). */
  gable(x0, x1, z0, z1, ye, yr, { along = 'x', over = .2, hip0 = 0, hip1 = 0, ridge = true, mid } = {}) {
    this.at(); const R = this.R, f = along === 'x' ? (a, y, b) => [a, y, b] : (a, y, b) => [b, y, a], [a0, a1, b0, b1] = along === 'x' ? [x0, x1, z0, z1] : [z0, z1, x0, x1], m = mid ?? (b0 + b1) / 2, d = (yr - ye) / (b1 - m) * over, d0 = (yr - ye) / (m - b0) * over, q = (...p) => { along === 'x' ? R.plane(...p) : R.plane(p[1], p[0], p[3], p[2]); };
    q(f(a0, ye - d, b1 + over), f(a1, ye - d, b1 + over), f(a1 - hip1, yr, m), f(a0 + hip0, yr, m)); q(f(a1, ye - d0, b0 - over), f(a0, ye - d0, b0 - over), f(a0 + hip0, yr, m), f(a1 - hip1, yr, m)); if (hip1) q(f(a1, ye - d, b1 + over), f(a1, ye - d0, b0 - over), f(a1 - hip1, yr, m), f(a1 - hip1, yr, m)); if (hip0) q(f(a0, ye - d0, b0 - over), f(a0, ye - d, b1 + over), f(a0 + hip0, yr, m), f(a0 + hip0, yr, m));
    if (ridge && this.near) { const P = this.S.plain.tone(.1, .085, .08); P.box(...(along === 'x' ? [a0 + hip0, yr - .1, m - .13, a1 - hip1, yr + .08, m + .13] : [m - .13, yr - .1, a0 + hip0, m + .13, yr + .08, a1 - hip1]), 'b'); }
  }
  /** One slope: a, b along the eaves (left to right from outside), c, d above b and a. */
  slope(a, b, c, d) { this.at(); this.R.plane(a, b, c, d); }
  flat(path, y, tone = [.13, .135, .14]) { this.at(); this.S.roof.tone(...tone).floor(path, y); }
  /** Eight-sided spire over a square of half width T. broach: its square foot runs into the octagon by half pyramids. */
  spire(cx, cz, T, y0, y1, { broach = false, tone, mat, tiers = [], rings = 0, inset = .35 } = {}) {
    this.at(cx, cz); const M = mat ? this.S[mat].tone(...(tone ?? this.dress)) : this.W, r = (broach ? T : T - inset) / cos(PI / 8), rad = y => r * (y1 - y) / (y1 - y0) + .07, P = [[rad(y0), y0]]; for (let i = 1; i <= rings; i++) { const y = y0 + (y1 - y0) * i / (rings + 1); if (this.near) P.push([rad(y), y], [rad(y) + .07, y + .02], [rad(y + .25) + .07, y + .25], [rad(y + .27), y + .27]); } P.push([.07, y1]); M.lathe(P, 8, OCT);
    if (broach) { const q = T * Math.tan(PI / 8), h = (y1 - y0) * .27, i = .67; for (let k = 0; k < 4; k++) { this.at(cx, cz, k * PI / 2); const A = [T * i, y0 + h, T * i]; const N = mat ? this.S[mat] : this.S[this.mat]; N.quad([T, y0, T], [T, y0, q], A, A); N.quad([q, y0, T], [T, y0, T], A, A); } }
    for (const [y, h, off] of tiers) for (let k = 0; k < 4; k++) { this.at(cx, cz, off + k * PI / 2); const z = rad(y) * cos(PI / 8) + .22, w = h * .22, zb = rad(y + h) * cos(PI / 8) - .1, o = arched(0, y + .15, w * 1.15, y + h * .5, 4, 1.3), M = this.D; M.wall([[-w, y], [w, y], [w, y + h * .62], [0, y + h], [-w, y + h * .62]], [], z, z); this.S.plain.tone(.02, .02, .02).poly(o, [], (a, b) => [a, b, z + .02], [0, 0, 1]); this.D; for (const e of [-1, 1]) { const f = [[e * w, y, z], [e * w, y, zb], [e * w, y + h * .62, zb], [e * w, y + h * .62, z]]; M.quad(...(e > 0 ? f : [f[1], f[0], f[3], f[2]])); const a = [e * (w + .07), y + h * .59, z + .08], b = [e * (w + .07), y + h * .59, zb], t = [0, y + h + .06, zb], u = [0, y + h + .06, z + .08]; M.quad(...(e > 0 ? [a, b, t, u] : [b, a, u, t])); } }
    this.at(cx, cz); const G = this.S.gold.tone(.6, .42, .13); G.box(-.035, y1 - .1, -.035, .035, y1 + 1.5, .035); G.box(-.36, y1 + .95, -.03, .36, y1 + 1.02, .03);
  }
  /** Square tower: four equal faces from yb to yt. face(k) draws a face's openings on its plane z = T and returns the holes; butts: angle buttresses [w, d, top]; strings: bands. */
  tower(cx, cz, T, yb, yt, face, { butts, strings = [], deep = .3 } = {}) {
    for (let k = 0; k < 4; k++) { this.at(cx, cz, k * PI / 2); const s = sin(k * PI / 2), c = cos(k * PI / 2), L = [cx - T * c + T * s, cz + T * s + T * c], R = [cx + T * c + T * s, cz - T * s + T * c]; this.wallTo(L, R, yb, yt, () => face?.(k, T), { deep }); if (butts) { const [w, d, top, n = 3] = butts; for (const x of [w / 2, 2 * T - w / 2]) { this.run(L, R); this.butt(x, yb, top, w, d, n); } } }
    for (const y of strings) this.band(rect(cx - T, cz - T, cx + T, cz + T), y);
  }
  /** Picture from the sheet, upright in the present frame. */
  pic(r, x0, y0, x1, y1, z) { this.S.sheet.tone(1).decal([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], r); }
  chimney(x, z, y0, y1, w = .9, d = .6, pots = 2) { this.at(x, z); this.W.box(-w / 2, y0, -d / 2, w / 2, y1, d / 2, 'b'); if (this.near) this.D.box(-w / 2 - .06, y1 - .3, -d / 2 - .06, w / 2 + .06, y1 - .12, d / 2 + .06); for (let i = 0; i < pots; i++) this.S.plain.tone(.38, .16, .09).lathe([[.13, y1], [.11, y1 + .5], [.14, y1 + .55]], this.near ? 8 : 4, { x: (i - (pots - 1) / 2) * w / pots, z: 0 }); }
}
/** Opening with a flat curved head that rises by a in the middle. */
export function segment(x, y, w, h, a, n = 6) { const o = [[x - w / 2, y], [x + w / 2, y]]; for (let i = 0; i <= n; i++) { const t = 1 - 2 * i / n; o.push([x + t * w / 2, y + h - a + a * (1 - t * t)]); } return o; }
