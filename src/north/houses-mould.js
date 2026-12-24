// The mould the houses are cast in. Everything is 1:1: a house measures exactly what its item says. Every vertex knows how much of a house's extra width,
// depth, eaves and ridge it takes (k), so the parts move apart while doors, windows, bricks and tiles keep their real size: only plain wall and roof grow.
import * as THREE from 'three';
const { PI, sin, cos, hypot, min, max, abs } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;

// what a face is made of (houses-shade.js draws them)
export const WA = 0, WB = 1, BR = 2, ROOF = 3, PANE = 4, DOOR = 5, PAINT = 6, PLATE = 7, FELT = 8, SOLAR = 9;     // PANE and DOOR + 6: the same in a side or back wall
// tones of PAINT
export const WOOD = 0, PIPE = 1, STONE = 2, DOORC = 3, WHITE = 4, LEAD = 5, POT = 6, POT2 = 7, IRON = 8, ALARM = 9, CONC = 10, BLACK = 11, ALU = 12, FRAME = 13, OAK = 14, GREEN = 15;
// what a window is for
export const PLAIN = 0, LIGHT = 1, FROST = 2, STAIR = 3, PATIO = 5, FAN = 7, LEFT = 8, RIGHT = 9, VELUX = 10, GLASS = 11;
// what stands over a window
export const NONE = 0, LINTEL = 1, SOLDIER = 2, ARCH = 3, ROUND = 4, KEY = 5, BAND = 6, SLIM = 7;
// options of a household: what the numbers in its row of the data texture choose
export const PORCH = 0, STACK = 1, AERIAL = 2, DISH = 3, TOP = 4, REAR = 5, SIDE = 6, SMALL = 7, ENDS = 8, EXTRA = 9;

export class Mould {
  constructor(p, L) { Object.assign(this, { W: p.W, D: p.D, E: p.E, R: p.R, F: p.fh ?? 2.6, L, semi: !!p.semi }); const g = p.wing?.w ?? 0; this.bw = p.semi ? p.W - 2 * g : p.W - g; this.mid = p.semi ? 0 : -g / 2; this.p = []; this.nn = []; this.k = []; this.m = []; this.u = []; this.i = []; }
  code = 0; tone = 0; slot = 0; mask = 255; h = 0; mir = 1; f = null; ux = 0; eav = 0; bk = false;
  use(code, tone = 0) { this.code = code; this.tone = tone; return this; }
  /** only there when the household's option `slot` is one of `vals` (0-7) */
  opt(slot, vals, fn) { const a = this.slot, b = this.mask; this.slot = slot; this.mask = [].concat(vals).reduce((s, v) => s | 1 << v, 0); fn(); this.slot = a; this.mask = b; }
  /** a household. Its x counts from the middle of its own front; the left one of a pair is the mirror image of the right one */
  unit(h, ux, mir, fn) { const o = [this.h, this.ux, this.mir]; this.h = h; this.ux = ux; this.mir = mir; fn(); [this.h, this.ux, this.mir] = o; }
  /** a frame: x to the right, z out of the wall. rigid: 0 stretches with the house, 1 moves as one piece, 2 only upright parts stretch */
  at(x, y, z, yaw, fn, rigid = 1, ke = null) {
    const o = this.f, c = cos(yaw), s = sin(yaw), g = o ? { x: o.x + o.c * x + o.s * z, y: o.y + y, z: o.z - o.s * x + o.c * z, c: o.c * c - o.s * s, s: o.s * c + o.c * s } : { x, y, z, c, s };
    if (o?.rig) { g.rig = ke !== null ? 1 : o.rig; g.kx = o.kx; g.kz = o.kz; g.ky = ke !== null ? [].concat(ke, 0).slice(0, 2) : o.ky; } else if (rigid) { g.rig = rigid; g.kx = this.kx(g.x); g.kz = clamp(g.z / this.D, -.5, .5); g.ky = ke !== null ? [].concat(ke, 0).slice(0, 2) : this.ky(g.y); }
    this.f = g; fn(); this.f = o;
  }
  /** all extra width goes into the house itself, none into the garage at its side */
  kx(x) { return clamp((x + this.ux - this.mid) / this.bw, -.5, .5); }
  ky(y) { const { E, R, F } = this, a = min(F, E - .4); if (y <= a) return [0, 0]; if (y <= E) return [(y - a) / (E - a), 0]; const t = min((y - E) / (R - E), 1); return [1 - t, t]; }
  /** a point: y may be a number or [y, share of the eaves' rise, share of the ridge's rise] */
  pt([x, y, z]) {
    const f = this.f; let k = null; if (Array.isArray(y)) { k = [y[1], y[2] ?? 0]; y = y[0]; }
    if (!f) return [x, y, z, this.kx(x), clamp(z / this.D, -.5, .5), ...(k ?? this.ky(y))];
    const X = f.x + f.c * x + f.s * z, Y = f.y + y, Z = f.z - f.s * x + f.c * z; return [X, Y, Z, f.rig ? f.kx : this.kx(X), f.rig ? f.kz : clamp(Z / this.D, -.5, .5), ...(k ?? (f.rig === 1 ? f.ky : this.ky(Y)))];
  }
  dir([a, b, c]) { const f = this.f; return f ? [f.c * a + f.s * c, b, -f.s * a + f.c * c] : [a, b, c]; }
  vert(q, n, u = 0, v = 0, a = 0, b = 0) {
    const s = this.mir; this.p.push(s * (q[0] + this.ux), q[1], q[2]); this.nn.push(s * n[0], n[1], n[2]); this.k.push(s * q[3], q[4], q[5], q[6]); this.m.push(this.code, this.tone, this.slot | this.h << 4, this.mask); this.u.push(u, v, a, b); return this.p.length / 3 - 1;
  }
  /** a flat convex face, counter-clockwise from outside */
  poly(pts, uv = null) { this.face(pts.map(p => this.pt(p)), uv); }
  face(q, uv = null) {
    let a = 0, b = 0, c = 0; for (let i = 0; i < q.length; i++) { const p = q[i], r = q[(i + 1) % q.length]; a += (p[1] - r[1]) * (p[2] + r[2]); b += (p[2] - r[2]) * (p[0] + r[0]); c += (p[0] - r[0]) * (p[1] + r[1]); }
    const l = hypot(a, b, c); if (l < 1e-7) return; const n = [a / l, b / l, c / l], w = this.eav, o = this.p.length / 3; q.forEach((p, i) => uv ? this.vert(p, n, ...uv[i]) : this.vert(p, n, 0, 0, w, 0)); for (let i = 2; i < q.length; i++) this.i.push(o, o + i - 1, o + i);
  }
  /** a face across both halves of a pair is cut at the party wall, so each household keeps its own colours */
  both(pts) {
    const q = pts.map(p => this.pt(p)); if (!this.semi || this.mir < 0 || this.ux) return this.face(q); const was = this.h;
    for (const s of [-1, 1]) { const o = []; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], A = a[0] * s, B = b[0] * s; if (A >= 0) o.push(a); if (A * B < -1e-9) { const t = A / (A - B); o.push(a.map((v, j) => lerp(v, b[j], t))); } } if (o.length > 2) { this.h = s > 0 ? 1 : 0; this.face(o); } } this.h = was;
  }
  rect(x0, x1, y0, y1, z = 0) { this.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]); }
  box(x0, x1, y0, y1, z0, z1, on = 'flrt') {
    for (const f of on) this.poly(f === 'f' ? [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] : f === 'k' ? [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]] : f === 'l' ? [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]] : f === 'r' ? [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]] : f === 't' ? [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]] : [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
  }
  /** pull a profile of [out, up] points along a line; every end keeps to its own end of the house */
  sweep(a, b, out, prof, caps = false) {
    const A = this.pt(a), B = this.pt(b), o = this.dir(out), P = (q, [d, u]) => [q[0] + o[0] * d, q[1] + u, q[2] + o[2] * d, ...q.slice(3)], flip = o[0] * (B[2] - A[2]) - o[2] * (B[0] - A[0]) > 0;
    for (let i = 0; i + 1 < prof.length; i++) { const q = [P(A, prof[i]), P(B, prof[i]), P(B, prof[i + 1]), P(A, prof[i + 1])]; this.face(flip ? q.reverse() : q); }
    if (caps && this.L > 1) for (const [q, s] of [[A, 1], [B, -1]]) { const r = prof.map(p => P(q, p)); this.face((s > 0) !== flip ? r.reverse() : r); }
  }
  /** a round thing on an upright axis: rows of [radius, height] */
  lathe(x, y, z, rows, n) { for (let j = 0; j + 1 < rows.length; j++) { const [r0, h0] = rows[j], [r1, h1] = rows[j + 1], l = hypot(h1 - h0, r0 - r1) || 1, ny = (r0 - r1) / l, nh = (h1 - h0) / l; let a = -1; for (let i = 0; i <= n; i++) { const t = i / n * 2 * PI, c = cos(t), s = sin(t), N = this.dir([c * nh, ny, s * nh]), v = this.vert(this.pt([x + c * r0, y + h0, z + s * r0]), N), w = this.vert(this.pt([x + c * r1, y + h1, z + s * r1]), N); if (i) this.i.push(a, a + 1, w, a, w, v); a = v; } } }
  /** a thin square rod */
  rod(a, b, r = .012) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d), u = abs(d[1]) > l * .8 ? [1, 0, 0] : [0, 1, 0], w = [(d[1] * u[2] - d[2] * u[1]) / l, (d[2] * u[0] - d[0] * u[2]) / l, (d[0] * u[1] - d[1] * u[0]) / l], e = [(w[1] * d[2] - w[2] * d[1]) / l, (w[2] * d[0] - w[0] * d[2]) / l, (w[0] * d[1] - w[1] * d[0]) / l], C = (p, i) => { const s = [1, -1, -1, 1][i & 3] * r, t = [1, 1, -1, -1][i & 3] * r; return [0, 1, 2].map(j => p[j] + w[j] * s + e[j] * t); }; for (let i = 0; i < 4; i++) this.poly([C(a, i), C(b, i), C(b, i + 1), C(a, i + 1)]); }

  // ---- parts of a wall (inside a wall's own frame) ----
  /** a hole in the wall: one quad, the shader makes the depth, frame, glass and the dressing round it. x = its middle, y = its foot, m = how much wall round it is drawn too */
  hole(code, tone, x, y, w, h, m = 0, mb = m, z = 0, mt = m) {
    const o = [this.code, this.tone]; this.use(code + (this.bk ? 6 : 0), tone); const uv = [[-m, -mb], [w + m, -mb], [w + m, h + mt], [-m, h + mt]];
    this.poly([[x - w / 2 - m, y - mb, z], [x + w / 2 + m, y - mb, z], [x + w / 2 + m, y + h + mt, z], [x - w / 2 - m, y + h + mt, z]], uv.map(([a, b]) => [this.mir > 0 ? a : w - a, b, w, h])); this.use(...o);
  }
  /** a window with its sill. up: in the upper wall; ke: how much of the eaves' rise it takes */
  win(x, y, w, h, { role = PLAIN, head = LINTEL, sill = STONE, up = false, ke = up ? 1 : 0, m = head === NONE ? .1 : .28, z = 0 } = {}) {
    const mt = ke === 1 ? max(0, min(m, this.E - .03 - y - h)) : m;                                 // no wall above the eaves
    this.at(x, y, z, 0, () => { this.hole(PANE, role | head << 4 | (up ? 128 : 0), 0, 0, w, h, m, m, 0, mt); if (sill !== null && this.L > 0 && role !== PATIO) { const o = [this.code, this.tone]; this.use(PAINT, sill); this.box(-w / 2 - .06, w / 2 + .06, -.075, 0, 0, .075, this.L > 1 ? 'flrtb' : 'ft'); this.use(...o); } }, 1, ke);
  }
  pipe(x, y1, { y0 = 0, hop = false, z = 0, ke = 1 } = {}) {
    if (!this.L) return; const r = .036, o = [this.code, this.tone]; this.use(PAINT, PIPE); this.at(x, 0, z, 0, () => { const a = [y0 - .3, 0], b = [y1, ke]; if (this.L > 1) { for (let i = 0; i < 5; i++) { const P = (j, y) => [cos(PI * j / 5) * r, y, .055 + sin(PI * j / 5) * r]; this.poly([P(i + 1, a), P(i, a), P(i, b), P(i + 1, b)]); } for (let y = y0 + .9; y < y1 - .3; y += 1.8) this.box(-r * 1.5, r * 1.5, [y, 0], [y + .05, 0], 0, .055 + r * 1.2); if (hop) this.box(-.13, .13, [y1 - .12, ke], [y1 + .12, ke], 0, .2, 'flrb'); } else this.box(-r, r, a, b, 0, .09, 'flr'); }, 2); this.use(...o);
  }

  // ---- roofs ----
  /** fascia, soffit and gutter along the foot of a roof; a and b on the wall's face, o = overhang */
  eaves(a, b, out, o, { gutter = true, box = .17, tone = WOOD } = {}) {
    const g = [this.code, this.tone]; this.use(PAINT, tone); this.sweep(a, b, out, this.L ? [[0, -box - .02], [o - .02, -box - .02], [o - .02, .03]] : [[o - .02, -box], [o - .02, .03]]);
    if (gutter && this.L) { this.use(PAINT, PIPE); this.sweep(a, b, out, this.L > 1 ? [[o, -.1], [o + .03, -.125], [o + .075, -.125], [o + .11, -.09], [o + .115, -.03], [o + .1, -.03], [o + .08, -.07]] : [[o, -.12], [o + .11, -.1], [o + .11, -.03]], true); } this.use(...g);
  }
  /** the board (or tiles in mortar) down the edge of a gable */
  verge(a, b, out, { d = .2, o = .06, tone = WOOD } = {}) { const g = [this.code, this.tone]; this.use(PAINT, tone); this.sweep(a, b, out, this.L ? [[-.02, -d], [o, -d], [o, .03], [-.03, .045]] : [[o, -d], [o, .02]]); this.use(...g); }
  /** the rounded tiles on a ridge or hip */
  cap(a, b, side) { if (!this.L) return; const g = [this.code, this.tone]; this.use(ROOF, 1); this.sweep(a, b, side, this.L > 1 ? [[.13, -.05], [.085, .04], [0, .075], [-.085, .04], [-.13, -.05]] : [[.13, -.06], [0, .07], [-.13, -.06]]); this.use(...g); }
  build() {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3, N = new Int8Array(n * 4), K = new Int16Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) N[i * 4 + j] = this.nn[i * 3 + j] * 127; for (let i = 0; i < n * 4; i++) K[i] = clamp(this.k[i], -2, 2) * 16383;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aK', new THREE.BufferAttribute(K, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(this.m), 4)); g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(this.u), 4)); g.setIndex(this.i); return g;
  }
}
