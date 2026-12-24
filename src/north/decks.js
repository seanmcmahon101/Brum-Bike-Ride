// Bridges and railways: concrete viaducts on piers (Spaghetti Junction), plate girder bridges, footbridges, the walls of short bridges the land carries itself, and the tracks. Lengths, widths and heights are the surveyed ones; only what holds them up is made up here.
// Items: { kind: 'deck', k: 0 road 1 rail 2 footbridge 3 carried by the land, w, p: [x, y, z, ...] world, x, y, z, s } and { kind: 'rail', p: [x, z, ...], x, y, z, s }.
import * as THREE from 'three';
import { cityLight } from '../world.js';
const { min, max, abs, hypot, round, floor, ceil, sign, PI, sin, cos } = Math, clamp = (v, a, b) => min(max(v, a), b), mix = (a, b, t) => a + (b - a) * t;
const CONC = 0, ROAD = 1, STEEL = 2, BRICK = 3, STONES = 4, TRACK = 5, DARK = 6, ZINC = 7;                          // what the shader paints
const PALE = 0xb8b3a7, OLD = 0xa39e92, BEAM = 0x6b706c, BLUE = 0x55565a, RED = 0xb58a78, PAINTS = [0x3d5a4a, 0x5a2f2c, 0x59636a, 0x2f4358, 0x6d6a5c, 0x33393b], NEAR = 230, SPAN = 18.3;   // 60 feet: the usual bay of the Midland Links
const hash = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };

/** A line of points [x, y, z] with, at each, the way along (d), the mitred right-hand side (r) and the metres so far (s). */
function frames(P) {
  const q = P.filter((p, i) => !i || hypot(p[0] - P[i - 1][0], p[2] - P[i - 1][2]) > .05), n = q.length, F = []; let s = 0; if (n < 2) return null;
  const way = i => { const a = q[i], b = q[i + 1], x = b[0] - a[0], z = b[2] - a[2], l = hypot(x, z); return [x / l, z / l]; };
  for (let i = 0; i < n; i++) { const a = way(max(i - 1, 0)), b = way(min(i, n - 2)); let x = a[0] + b[0], z = a[1] + b[1]; const l = hypot(x, z) || 1; x /= l; z /= l; const m = 1 / max(x * a[0] + z * a[1], .7); if (i) s += hypot(q[i][0] - q[i - 1][0], q[i][2] - q[i - 1][2]); F.push({ x: q[i][0], y: q[i][1], z: q[i][2], dx: x, dz: z, rx: -z * m, rz: x * m, s }); }
  return F;
}
const at = (F, s) => { let i = 1; while (i < F.length - 1 && F[i].s < s) i++; const a = F[i - 1], b = F[i], t = clamp((s - a.s) / (b.s - a.s), 0, 1), l = hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l; return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t), dx, dz, rx: -dz, rz: dx, s }; };
/** The same line with a point at least every `step` metres. */
const fine = (P, step) => { const o = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = max(1, ceil(hypot(b[0] - a[0], b[2] - a[2]) / step)); for (let k = 1; k <= n; k++) o.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n), mix(a[2], b[2], k / n)]); } return o; };

/** Quads in two lists: what one sees from afar, and what only counts near by. Measured from (ox, oz). */
class Heap {
  constructor() { this.size(20000); this.far = []; this.near = []; }
  size(n) { const old = this.p, on = this.n, ou = this.u, oc = this.c; this.max = n; this.p = new Float32Array(n * 3); this.n = new Int8Array(n * 4); this.u = new Float32Array(n * 2); this.c = new Uint8Array(n * 4); if (old) { this.p.set(old); this.n.set(on); this.u.set(ou); this.c.set(oc); } }
  start(x, z) { this.ox = x; this.oz = z; this.v = 0; this.far.length = this.near.length = 0; this.hi = -1e9; this.lo = 1e9; }
  /** a b / c d: seen from outside, a and b nearer, c behind a, d behind b. t: u and v of a, b, c, d */
  quad(a, b, c, d, t, code, col, far) {
    if (this.v + 4 > this.max) this.size(this.max * 2); const v = this.v, { p, n, u } = this, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = 127 / (hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l;
    for (let k = 0; k < 4; k++) { const q = k === 0 ? a : k === 1 ? b : k === 2 ? c : d, i = v + k; p[i * 3] = q[0] - this.ox; p[i * 3 + 1] = q[1]; p[i * 3 + 2] = q[2] - this.oz; n[i * 4] = nx; n[i * 4 + 1] = ny; n[i * 4 + 2] = nz; u[i * 2] = t[k * 2]; u[i * 2 + 1] = t[k * 2 + 1]; this.c[i * 4] = col >> 16; this.c[i * 4 + 1] = col >> 8 & 255; this.c[i * 4 + 2] = col & 255; this.c[i * 4 + 3] = code; if (q[1] > this.hi) this.hi = q[1]; if (q[1] < this.lo) this.lo = q[1]; }
    (far ? this.far : this.near).push(v, v + 1, v + 2, v + 1, v + 3, v + 2); this.v += 4;
  }
  /** One edge of a cross-section, pulled along the line: from (o0, h0) to (o1, h1), o to the right, h up; clockwise as you look along. */
  strip(F, o0, h0, o1, h1, code, col, far = true) { const up = abs(h1 - h0) > abs(o1 - o0), v0 = up ? h0 : o0, v1 = up ? h1 : o1, P = (f, o, h) => [f.x + f.rx * o, f.y + h, f.z + f.rz * o]; let a = P(F[0], o0, h0), b = P(F[0], o1, h1); for (let i = 1; i < F.length; i++) { const c = P(F[i], o0, h0), d = P(F[i], o1, h1); this.quad(a, b, c, d, [F[i - 1].s, v0, F[i - 1].s, v1, F[i].s, v0, F[i].s, v1], code, col, far); a = c; b = d; } }
  section(F, pts, code, col, far = true) { for (let i = 1; i < pts.length; i++) this.strip(F, ...pts[i - 1], ...pts[i], code, col, far); }
  /** A bar along the line: middle o, half as wide as hw, from h0 to h1. */
  bar(F, o, hw, h0, h1, code, col, far = true) { this.section(F, [[o - hw, h0], [o - hw, h1], [o + hw, h1], [o + hw, h0], [o - hw, h0]], code, col, far); }
  /** A block: hl along (dx, dz), hw to the side. */
  box(x, z, dx, dz, hl, hw, y0, y1, code, col, far = true, y2 = y1) { const c = (a, b, y) => [x + dx * hl * a - dz * hw * b, y, z + dz * hl * a + dx * hw * b], k = (a, b, w) => { const L = w ? hl : hw; this.quad(a[0], a[1], b[0], b[1], [-L, y0, L, y0, -L, y1, L, y1], code, col, far); }, A = c(-1, -1, y0), B = c(-1, 1, y0), C = c(1, 1, y0), D = c(1, -1, y0), a = c(-1, -1, y1), b = c(-1, 1, y1), e = c(1, 1, y2), d = c(1, -1, y2);
    k([A, B], [a, b], 0); k([B, C], [b, e], 1); k([C, D], [e, d], 0); k([D, A], [d, a], 1); this.quad(a, b, d, e, [-hl, -hw, -hl, hw, hl, -hw, hl, hw], code, col, far); this.quad(B, A, C, D, [-hl, hw, -hl, -hw, hl, hw, hl, -hw], code, col, far); }
  post(x, z, r, y0, y1, code, col, far = true, n = 10) { for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, A = [x + cos(b) * r, y0, z + sin(b) * r], B = [x + cos(a) * r, y0, z + sin(a) * r]; this.quad(A, B, [A[0], y1, A[2]], [B[0], y1, B[2]], [b * r, y0, a * r, y0, b * r, y1, a * r, y1], code, col, far); } }
  mesh() { const g = new THREE.BufferGeometry(), v = this.v, I = new Uint32Array(this.far.length + this.near.length); I.set(this.far); I.set(this.near, this.far.length); g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, v * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.u.slice(0, v * 2), 2)); g.setAttribute('aC', new THREE.BufferAttribute(this.c.slice(0, v * 4), 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return { g, far: this.far.length, all: I.length }; }
}

async function paint(ctx) {
  const [conc, brick, tar] = await Promise.all(['concrete_wall_008', 'red_brick_03', 'asphalt_02'].map(f => ctx.load(f + '.c.webp', true))), m = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tConc: { value: conc }, tBrick: { value: brick }, tTar: { value: tar } });
    s.vertexShader = 'attribute vec4 aC; varying vec4 vC; varying vec2 vM; varying vec3 vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = aC; vM = uv; vAt = position;');
    s.fragmentShader = `uniform sampler2D tConc, tBrick, tTar; varying vec4 vC; varying vec2 vM; varying vec3 vAt; float gR, gM;
float hs(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + 1.), f.x), f.y); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 scan(sampler2D t, vec2 p) { return texture2D(t, p).rgb / max(textureLod(t, p, 12.).rgb, .02); }
float line(float x, float w) { float f = max(fwidth(x), 1e-4); return clamp((w - abs(x)) / f + .5, 0., 1.) * min(1., 2. * w / f); }
` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{ int k = int(vC.a + .5); vec3 c = lin(vC.rgb / 255.); vec2 p = vM; gR = .92; gM = 0.; float wide = max(fwidth(vAt.x), fwidth(vAt.z));
  if (k == ${CONC}) { c *= mix(vec3(1.), scan(tConc, p / 2.7), .75); float run = ns(vec2(p.x * 1.7, p.y * .11 + 3.)) * ns(vec2(p.x * .31, 7.)); c *= 1. - .55 * smoothstep(.28, .7, run); c *= .86 + .28 * ns(p * .4); }
  else if (k == ${ROAD}) { float n = floor(vC.r + .5), lw = vC.g / 50., hw = vC.b / 20., o = p.y + n * lw * .5, i = clamp(floor(o / lw + .5), 1., n - 1.); c = vec3(.068) * scan(tTar, p / 2.2) * (.85 + .3 * ns(vec2(p.x * .05, p.y * 1.3))); float q = fract(o / lw); c *= 1. - .16 * exp(-pow((abs(q - .5) - .25) * 7., 2.)) * step(0., o) * step(o, n * lw);
    float w = 0.; if (n > 1.5) w = line(o - i * lw, .06) * step(fract(p.x / 9.), .24); w = max(w, line(abs(p.y) - n * lw * .5 - .1, .075)); c = mix(c, vec3(.62), w * (.72 + .25 * ns(p * 9.))); c *= mix(.72, 1., smoothstep(0., .5, hw - abs(p.y))); gR = .88; }
  else if (k == ${STEEL}) { float r = smoothstep(.6, .95, ns(p * vec2(.7, 2.)) * .5 + ns(p * vec2(23., 9.)) * .3 + ns(p * 61.) * .2) * .7; c *= .88 + .2 * ns(p * vec2(1.3, .5)); c = mix(c, vec3(.16, .07, .03), r * .75); gR = .55 + .35 * r; }
  else if (k == ${BRICK}) { vec3 b = scan(tBrick, p / 1.9); c *= mix(vec3(1.), vC.r > vC.b * 1.2 ? b : vec3(dot(b, vec3(.333))), .85); c *= .82 + .3 * ns(p * .5); c *= 1. - .3 * smoothstep(.4, .75, ns(vec2(p.x * 1.1, p.y * .12))); }
  else if (k == ${STONES} || k == ${TRACK}) { vec2 g = vAt.xz * 17.; float near = clamp(1.6 - wide * 14., 0., 1.), st = mix(.55, ns(g) * .6 + hs(floor(g * 1.3)) * .5, near); c *= .5 + st; c *= .85 + .3 * ns(vAt.xz * .35);
    if (k == ${TRACK}) { float a = abs(fract(p.x / .65) - .5) * .65, f = max(fwidth(p.x), 1e-4), t = mix(clamp((.13 - a) / f + .5, 0., 1.), .4, smoothstep(.25, .6, f)) * step(abs(p.y), 1.25); c = mix(c, vec3(.30, .285, .26) * (.75 + .4 * ns(p * vec2(9., 3.))), t); c = mix(c, vec3(.13, .07, .04), .55 * exp(-pow((abs(p.y) - .75) * 6., 2.))); } gR = 1.; }
  else if (k == ${DARK}) { gR = 1.; }
  else { c *= .9 + .2 * ns(p * 3.); gR = .42; gM = .55; }
  diffuseColor.rgb = c; }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gR;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = gM;');
  }; m.customProgramCacheKey = () => 'decks'; return cityLight(m, ctx.NW);
}

export async function create(ctx) {
  const { NW, camera } = ctx, group = new THREE.Group(), mat = await paint(ctx), heap = new Heap(), loads = new Map(), queue = [], cells = new Map(), plans = new WeakMap(); group.name = 'north decks'; let next = 1, building = null;
  const ground = (x, z) => NW.ground(x, z), known = (x, z) => ctx.north?.known ? ctx.north.known(x, z) : true;
  // ---- every piece of deck in a grid of 40 m, so that a pier can ask what is under and beside it
  const key = (x, z) => floor(x / 40) * 65536 + floor(z / 40);
  function note(id, d) { const p = d.p; for (let i = 0; i + 5 < p.length; i += 3) { const g = { id, k: d.k, w: d.w, d, a: [p[i], p[i + 1], p[i + 2]], b: [p[i + 3], p[i + 4], p[i + 5]] }, k = key((g.a[0] + g.b[0]) / 2, (g.a[2] + g.b[2]) / 2); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(g); } }
  function* round_(x, z) { for (let a = -40; a <= 40; a += 40) for (let b = -40; b <= 40; b += 40) { const l = cells.get(key(x + a, z + b)); if (l) yield* l; } }
  /** Distance from a place to a piece, to the right positive, and the height there. */
  const off = (g, x, z) => { const dx = g.b[0] - g.a[0], dz = g.b[2] - g.a[2], l = hypot(dx, dz) || 1, t = clamp(((x - g.a[0]) * dx + (z - g.a[2]) * dz) / (l * l), 0, 1), ex = x - g.a[0] - dx * t, ez = z - g.a[2] - dz * t; return { d: hypot(ex, ez), y: mix(g.a[1], g.b[1], t), dx: dx / l, dz: dz / l }; };
  /** May a pier of radius r stand here? Never in a road, a canal or through another deck; pass 0 also keeps out of what is blocked. */
  function free(x, z, r, y, pass) {
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]]) { const X = x + a * (r + .5), Z = z + b * (r + .5); if (!known(X, Z)) return false; const s = NW.surface(X, Z); if (s === 1 || s === 5 || s === 4 || s === 0 && !pass) return false; }
    const g = ground(x, z); for (const q of round_(x, z)) { const o = off(q, x, z); if (o.d < q.w / 2 + r + .4 && o.y < y - .6 && (q.k === 3 || o.y > g - 1)) return false; } return true;
  }
  /** What holds a deck up: { x, z, dx, dz, y, cols: [offset], r, reach } */
  function piers(F, w, deep, k) {
    const L = F.at(-1).s, out = []; if (L < 9) return out; const bay = k === 1 ? 17 : k === 2 ? 16 : SPAN, n = max(1, round(L / bay)), step = L / n, h = w / 2, r = k === 0 ? w > 13 ? .6 : w < 9 ? .75 : .55 : k === 1 ? .7 : .24;
    const own = k ? [[0]] : w < 9 ? [[0], [-h + 1, h - 1]] : w < 13 ? [[-h + 2, h - 2]] : [[-h + 2.2, 0, h - 2.2], [-h + 2.2, h - 2.2]], wide = k ? [] : [1.4, 3, 5, 7].map(e => [-h - e, h + e]), one = k ? [] : [[0], [-h + 2], [h - 2]];
    for (let i = 0; i < n; i++) { let hit = null; if (k && n === 1 && L < 24) break; for (let pass = 0; pass < 2 && !hit; pass++) for (const set of [own, wide, one]) { for (const cols of set) { for (const ds of [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6, 7.5, -7.5]) { const s = (i + .5) * step + ds; if (s < 1.5 || s > L - 1.5) continue; const f = at(F, s), top = f.y - deep; if (top - ground(f.x, f.z) < 1.9) continue; if (cols.every(o => { const x = f.x + f.rx * o, z = f.z + f.rz * o; return top - ground(x, z) > 1.2 && free(x, z, r, f.y, pass); })) { hit = { ...f, cols, r, reach: k ? h * .8 : cols.length > 1 ? max(h - .4, abs(cols[0]) + r + .25) : h - .5 }; break; } } if (hit) break; } if (hit) break; } if (hit) out.push(hit); } return out;
  }
  /** Everything about an item that the drawing and the solid things must agree on. */
  function plan(o) {
    let q = plans.get(o); if (q) return q; q = { cols: [], ends: [] }; plans.set(o, q);
    if (o.kind === 'rail') {                                                // the ground is up at road level where a road is carried over the line: there the track goes straight on underneath
      const P = []; for (let i = 0; i < o.p.length; i += 2) P.push([o.p[i], 0, o.p[i + 1]]); const l = fine(P, 5), F = frames(l); if (!F) return q; const raw = F.map(f => max(ground(f.x, f.z), ground(f.x + f.rx * 1.3, f.z + f.rz * 1.3), ground(f.x - f.rx * 1.3, f.z - f.rz * 1.3))), win = (a, g) => a.map((_, i) => { let v = a[i]; for (let j = i; j >= 0 && F[i].s - F[j].s <= 17; j--) v = g(v, a[j]); for (let j = i; j < a.length && F[j].s - F[i].s <= 17; j++) v = g(v, a[j]); return v; }), low = win(win(raw, min), max), y = low.map((v, i) => i && i < low.length - 1 ? (low[i - 1] + 2 * v + low[i + 1]) / 4 : v);
      F.forEach((f, i) => { f.under = raw[i] - y[i] > 1.2; f.y = y[i] + .2; }); q.F = F; return q;
    }
    const P = []; for (let i = 0; i < o.p.length; i += 3) P.push([o.p[i], o.p[i + 1], o.p[i + 2]]); const l = fine(P, 6.1); if (o.k < 3) for (const p of l) { const g = ground(p[0], p[2]); if (g > p[1] - .06 && g < p[1] + 1.6) p[1] = g + .06; } if (o.k < 2) for (const [a, b] of [[0, 1], [l.length - 1, l.length - 2]]) { const A = l[a], B = l[b], d = hypot(A[0] - B[0], A[2] - B[2]), e = o.w * .03 / (d || 1); if (d > 1) l[a] = A.map((v, i) => v + (v - B[i]) * e); }   // the next tile goes on in a slightly other direction: overlap, or a wedge stays open
    const F = q.F = frames(l); if (!F) return q; const deep = q.deep = [1.5, 1.05, .5, 0][o.k], h = o.w / 2;
    if (o.k === 3) {                                                        // on each side the wall goes where the bank ends: the land is drawn in squares of 3 m, so its foot lies 3 to 8 m out
      const L = F.at(-1).s; for (const f of F) f.y = ground(f.x, f.z); q.out = [-1, 1].map(g => { let e = 0; for (const t of [.35, .5, .65]) { const f = at(F, L * t), G = []; for (let d = 0; d <= 8; d += .5) G.push(ground(f.x + f.rx * g * (h + d), f.z + f.rz * g * (h + d))); const low = min(...G), k = G.findIndex(v => v < low + .45); if (f.y - low > 1.3) e = max(e, k * .5); } return e ? h + clamp(e, 2, 8) : 0; }); return q;
    }
    for (const f of F) f.clear = f.y - ground(f.x, f.z); q.cols = piers(F, o.w, deep, o.k);
    // where the deck leaves the ground: a wall across, as soon as one could look underneath
    const low = deep + 1.3; for (let i = 1; i < F.length; i++) { const a = F[i - 1], b = F[i]; if (a.clear < low !== b.clear < low) { const e = at(F, mix(a.s, b.s, (low - a.clear) / (b.clear - a.clear))); e.g = ground(e.x, e.z); if (known(e.x, e.z)) q.ends.push(e); } } q.low = low; q.h = h; return q;
  }

  // ---- drawing
  function road(o, { F, cols, ends, low }) {
    const w = o.w, h = w / 2, wall = w > 7.9 && w < 9.2, e = wall ? .35 : .55, t = wall ? 1.05 : .28, tone = hash(round(w * 10), 3) < .5 ? PALE : OLD, tar = w - 1.6, n = w < 7.9 ? 1 : w < 9.2 ? 2 : w > 17.5 ? 5 : max(2, round((tar - 2.6) / 3.5)), lw = n === 1 ? 3.65 : min(3.65, (tar - .6) / n);
    heap.strip(F, -h + e, 0, h - e, 0, ROAD, n << 16 | round(lw * 50) << 8 | min(255, round((h - e) * 20)));
    heap.section(F, [[h - e, 0], [h - e, t], [h, t], [h, -.6], [h - .5, -.6], [h - .5, -.35], [-h + .5, -.35], [-h + .5, -.6], [-h, -.6], [-h, t], [-h + e, t], [-h + e, 0]], CONC, tone);
    const m = max(2, round((w - 2) / 2.1)); for (let i = 0; i < m; i++) { const c = mix(-h + 1.2, h - 1.2, i / (m - 1)); heap.section(F, [[c - .2, -1.5], [c - .2, -.35]], STEEL, BEAM); heap.section(F, [[c + .2, -.35], [c + .2, -1.5], [c - .2, -1.5]], STEEL, BEAM); }
    for (const g of [-1, 1]) { const c = g * (h - .28); if (!wall) { for (const y of [.55, .82, 1.1]) heap.bar(F, c, .035, y - .045, y + .045, ZINC, 0xa9adad, y > 1); for (let s = 1; s < F.at(-1).s; s += 2.4) { const f = at(F, s); heap.box(f.x + f.rx * c, f.z + f.rz * c, f.dx, f.dz, .05, .07, f.y + t, f.y + 1.1, ZINC, 0x9da1a1, false); } } }
    if (w > 9.5) for (let s = 16; s < F.at(-1).s; s += 36) { const f = at(F, s), c = h - .2, x = f.x + f.rx * c, z = f.z + f.rz * c; heap.post(x, z, .09, f.y + t, f.y + 10.2, ZINC, 0x8d9293, true, 6); heap.box(x - f.rx * 1, z - f.rz * 1, f.rx, f.rz, 1.1, .05, f.y + 10.1, f.y + 10.2, ZINC, 0x8d9293); heap.box(x - f.rx * 2.3, z - f.rz * 2.3, f.rx, f.rz, .36, .15, f.y + 10.08, f.y + 10.22, ZINC, 0x6f7475); }
    for (const p of cols) { heap.box(p.x, p.z, p.rx, p.rz, p.reach, .65, p.y - 2.6, p.y - 1.5, CONC, tone); for (const c of p.cols) { const x = p.x + p.rx * c, z = p.z + p.rz * c; heap.post(x, z, p.r, ground(x, z) - .6, p.y - 2.6, CONC, tone, true, 14); } }
    skirts(F, h - .12, .35, low, CONC, tone); for (const f of ends) heap.box(f.x, f.z, f.dx, f.dz, .3, h - .12, f.g - 1.2, f.y - .35, CONC, tone);
  }
  /** Side walls where the gap under a deck is too low to look through. */
  function skirts(F, o, top, low, code, col) { for (let i = 1; i < F.length; i++) { const a = F[i - 1], b = F[i]; if (a.clear > low && b.clear > low || max(a.clear, b.clear) < top) continue; let s0 = a.s, s1 = b.s; if (a.clear > low) s0 = mix(a.s, b.s, (a.clear - low) / (a.clear - b.clear)); if (b.clear > low) s1 = mix(a.s, b.s, (low - a.clear) / (b.clear - a.clear)); if (s1 - s0 < .05) continue; const p = at(F, s0), q = at(F, s1); for (const g of [1, -1]) { const [e, f] = g > 0 ? [q, p] : [p, q], P = (c, y) => { const x = c.x + c.rx * o * g, z = c.z + c.rz * o * g; return [x, y ?? min(ground(x, z) - 1, c.y - top), z]; }, A = P(f), B = P(e); heap.quad(A, B, P(f, f.y - top), P(e, e.y - top), [f.s, A[1], e.s, B[1], f.s, f.y, e.s, e.y], code, col, true); } } }

  /** Is there another track beside this one? Then the two share the floor and there is no girder between them. */
  function beside(o, F) { const f = F[F.length >> 1], r = [2.3, 2.3], open = [false, false]; for (const g of round_(f.x, f.z)) { if (g.k !== 1 || g.d === o) continue; const e = off(g, f.x, f.z); if (e.d < 1.5 || e.d > 5.6 || abs(e.dx * f.dx + e.dz * f.dz) < .9 || abs(e.y - f.y) > 1.5) continue; const mx = (g.a[0] + g.b[0]) / 2 - f.x, mz = (g.a[2] + g.b[2]) / 2 - f.z, i = mx * -f.dz + mz * f.dx > 0 ? 1 : 0; if (!open[i] || e.d / 2 < r[i]) r[i] = e.d / 2 + .02; open[i] = true; } return { r, open }; }
  function track(F, far = true) { heap.strip(F, -1.3, .02, 1.3, .02, TRACK, 0x665d52, far); for (const c of [-.7525, .7525]) { heap.section(F, [[c - .035, .03], [c - .035, .17]], STEEL, 0x6a4632, false); heap.strip(F, c - .035, .17, c + .035, .17, ZINC, 0xc9cccc, false); heap.section(F, [[c + .035, .17], [c + .035, .03]], STEEL, 0x6a4632, false); } }
  const wire = F => { for (const [y, t] of [[4.9, .014], [6.05, .016]]) { heap.strip(F, 0, y - t, 0, y + t, STEEL, 0x2a2c2d, false); heap.strip(F, 0, y + t, 0, y - t, STEEL, 0x2a2c2d, false); } };
  function rails(o, { F, cols, ends, low }) {
    const { r, open } = beside(o, F), L = F.at(-1).s, col = PAINTS[hash(floor(o.x / 300), floor(o.z / 300)) * PAINTS.length | 0], brick = hash(floor(o.x / 300), 7) < .65 ? BLUE : RED, f0 = F[0];
    heap.strip(F, -r[0], 0, -1.3, 0, STONES, 0x665d52); heap.strip(F, 1.3, 0, r[1], 0, STONES, 0x665d52); track(F); wire(F); heap.strip(F, r[1], -.45, -r[0], -.45, STEEL, col);
    for (const g of [0, 1]) { if (open[g]) continue; const c = (g ? 1 : -1) * r[g], q = g ? 1 : -1; heap.bar(F, c, .03, -1, .85, STEEL, col); heap.bar(F, c, .23, .82, .88, STEEL, col); heap.bar(F, c, .23, -1.05, -.99, STEEL, col); for (let s = .8; s < L; s += 1.5) { const f = at(F, s), x = f.x + f.rx * (c + q * .12), z = f.z + f.rz * (c + q * .12); heap.box(x, z, f.dx, f.dz, .012, .1, f.y - .99, f.y + .82, STEEL, col, false); } }
    const wide = (r[0] + r[1]) / 2 + (open[0] || open[1] ? .05 : .5), mid = (r[1] - r[0]) / 2; for (let s = 1.5; s < L; s += 3) { const f = at(F, s); heap.box(f.x + f.rx * mid, f.z + f.rz * mid, f.dx, f.dz, .12, (r[0] + r[1]) / 2, f.y - .85, f.y - .46, STEEL, col, false); }
    for (const p of cols) { const x = p.x + p.rx * mid, z = p.z + p.rz * mid; heap.box(x, z, p.dx, p.dz, .55, wide, ground(x, z) - 1, p.y - 1.35, BRICK, brick); heap.box(x, z, p.dx, p.dz, .7, wide + .1, p.y - 1.35, p.y - 1.05, CONC, OLD); }
    skirts(F, wide, .3, low, BRICK, brick); for (const f of ends) { heap.box(f.x + f.rx * mid, f.z + f.rz * mid, f.dx, f.dz, .5, wide, f.g - 1.2, f.y - 1.3, BRICK, brick); heap.box(f.x + f.rx * mid, f.z + f.rz * mid, f.dx, f.dz, .62, wide + .1, f.y - 1.3, f.y - 1.05, CONC, OLD); }
  }
  function foot(o, { F, cols, ends, low }) {
    const h = o.w / 2, L = F.at(-1).s, col = PAINTS[hash(round(o.x), round(o.z)) * PAINTS.length | 0], along = [F[0], F.at(-1)]; heap.strip(F, -h + .1, 0, h - .1, 0, CONC, 0x77756e); heap.strip(F, h, -.4, -h, -.4, STEEL, col);
    for (const g of [-1, 1]) { const c = g * (h - .06); heap.bar(F, c, .04, -.45, 1.3, STEEL, col); heap.bar(F, c, .075, 1.3, 1.37, STEEL, col); for (let s = .9; s < L; s += 1.8) { const f = at(F, s); heap.box(f.x + f.rx * (c + g * .07), f.z + f.rz * (c + g * .07), f.dx, f.dz, .035, .045, f.y - .4, f.y + 1.3, STEEL, col, false); } }
    for (const p of cols) { heap.box(p.x, p.z, p.rx, p.rz, h, .15, p.y - .75, p.y - .45, STEEL, col); heap.post(p.x, p.z, p.r, ground(p.x, p.z) - .5, p.y - .75, STEEL, col); }
    skirts(F, h - .08, .3, low, BRICK, RED); for (const f of ends) heap.box(f.x, f.z, f.dx, f.dz, .25, h - .08, f.g - 1, f.y - .42, BRICK, RED);
    // an end that hangs in the air stands on a pair of legs (its steps are on the map as a path of their own)
    for (const f of along) if (f.clear > low) for (const g of [-1, 1]) { const x = f.x + f.rx * g * (h - .15) , z = f.z + f.rz * g * (h - .15); if (known(x, z) && NW.surface(x, z) !== 1) heap.post(x, z, .12, ground(x, z) - .5, f.y - .4, STEEL, col, true, 8); }
  }
  /** A bridge the land carries: parapets on the land, and outside a wall with the dark way through, in front of the steep bank. */
  function carried(o, { F, out: reach }) {
    const h = o.w / 2, L = F.at(-1).s, u = hash(round(o.x), round(o.z)), brick = u < .72, code = brick ? BRICK : CONC, col = u < .4 ? BLUE : brick ? RED : PALE, steel = !brick && u > .84;
    for (const g of [-1, 1]) {
      const c = g * (h - .3); if (steel) { heap.bar(F, c, .16, -.7, .2, CONC, PALE); for (const y of [.5, .82, 1.14]) heap.bar(F, c, .035, y - .05, y + .05, ZINC, 0xa9adad); for (let s = .4; s < L; s += 2) { const f = at(F, s); heap.box(f.x + f.rx * c, f.z + f.rz * c, f.dx, f.dz, .05, .06, f.y + .2, f.y + 1.14, ZINC, 0x9da1a1, false); } } else { heap.bar(F, c, .17, -.7, 1.12, code, col); heap.bar(F, c, .22, 1.12, 1.22, CONC, OLD); for (const f of [F[0], F.at(-1)]) heap.box(f.x + f.rx * c, f.z + f.rz * c, f.dx, f.dz, .25, .24, f.y - .7, f.y + 1.32, code, col); }
      const out = reach[g > 0 ? 1 : 0]; if (!out) continue; const N = max(8, ceil(L / 1.2)), S = Array.from({ length: N + 1 }, (_, i) => { const f = at(F, L * i / N), q = i && i < N ? f : f, x = q.x + q.rx * g * out, z = q.z + q.rz * g * out; f.g = min(ground(x, z), ground(x + q.rx * g * .5, z + q.rz * g * .5)); return f; }), deepest = max(...S.map(f => f.y - f.g)); if (deepest < 1) continue;
      const P = (f, o, y) => [f.x + f.rx * g * o, y, f.z + f.rz * g * o], face = (a, b, a0, a1, b0, b1, o, code, col) => { const [p, q, p0, p1, q0, q1] = g > 0 ? [a, b, a0, a1, b0, b1] : [b, a, b0, b1, a0, a1]; heap.quad(P(p, o, p0), P(q, o, q0), P(p, o, p1), P(q, o, q1), [p.s, p0, q.s, q0, p.s, p1, q.s, q1], code, col, true); };
      const half = min(L * .3, L / 2 - 2), lowAt = min(...S.map(f => f.g)), topAt = f => f.y - .95, holds = half > .9 && at(F, L / 2).y - .95 - lowAt > 1.6, rise = brick ? min(half * .55, max(0, at(F, L / 2).y - .95 - lowAt - 1.6)) : 0, arch = f => { const t = (f.s - L / 2) / half; return topAt(f) - rise * t * t; }, inside = f => abs(f.s - L / 2) <= half + 1e-6;
      const T = [...S, ...(holds ? [L / 2 - half, L / 2 + half].map(s => { const f = at(F, s); f.g = min(ground(f.x + f.rx * g * out, f.z + f.rz * g * out), ground(f.x + f.rx * g * (out + .5), f.z + f.rz * g * (out + .5))); return f; }) : [])].sort((a, b) => a.s - b.s);
      for (let i = 1; i < T.length; i++) { const a = T[i - 1], b = T[i]; if (b.s - a.s < .01) continue; const ya = a.y + .3, yb = b.y + .3, ga = min(a.g - .7, ya - .6), gb = min(b.g - .7, yb - .6);
        if (holds && inside(a) && inside(b)) { face(a, b, arch(a), ya, arch(b), yb, out, code, col); face(a, b, ga, arch(a), gb, arch(b), out - .5, DARK, 0x08090a); const A = P(a, out, arch(a)), B = P(b, out, arch(b)), C = P(a, out - .5, arch(a)), D = P(b, out - .5, arch(b)); g < 0 ? heap.quad(A, B, C, D, [a.s, 0, b.s, 0, a.s, .5, b.s, .5], code, col, true) : heap.quad(B, A, D, C, [b.s, 0, a.s, 0, b.s, .5, a.s, .5], code, col, true); }
        else face(a, b, ga, ya, gb, yb, out, code, col); }
      if (holds) for (const [s, q] of [[L / 2 - half, 1], [L / 2 + half, -1]]) { const f = T.find(t => abs(t.s - s) < 1e-6), b = min(f.g - .7, f.y - .3), A = P(f, out, b), B = P(f, out - .5, b), C = P(f, out, arch(f)), D = P(f, out - .5, arch(f)); q * g > 0 ? heap.quad(A, B, C, D, [0, b, .5, b, 0, arch(f), .5, arch(f)], code, col, true) : heap.quad(B, A, D, C, [.5, b, 0, b, .5, arch(f), 0, arch(f)], code, col, true); }
      // the coping, the flat top behind it, and the return walls at both ends
      heap.section(F, g > 0 ? [[h - .13, .02], [out - .3, .02]] : [[-out + .3, .02], [-h + .13, .02]], STONES, 0x5f584c); const E = g > 0 ? [[out - .9, .02], [out - .9, .06], [out - .3, .06], [out - .3, .3], [out + .06, .3], [out + .06, .2]] : [[-out - .06, .2], [-out - .06, .3], [-out + .3, .3], [-out + .3, .06], [-out + .9, .06], [-out + .9, .02]]; heap.section(F, E, CONC, OLD);
      for (const [f, q] of [[S[0], -1], [S[N], 1]]) { const mid = (out + h) / 2, x = f.x + f.rx * g * mid, z = f.z + f.rz * g * mid; heap.box(x, z, f.dx, f.dz, .15, (out - h) / 2 + .1, min(f.g - .7, f.y - .5), f.y + .3, code, col); }
    }
  }
  function line(o, { F }) {
    const L = F.at(-1).s; heap.section(F, [[-3.7, -1.6], [-1.75, 0], [-1.3, 0]], STONES, 0x665d52); heap.section(F, [[1.3, 0], [1.75, 0], [3.7, -1.6]], STONES, 0x665d52); track(F);
    for (let i = 1, a = 0; i <= F.length; i++) if (i === F.length || F[i].under) { if (i - a > 1) wire(F.slice(a, i)); a = i + 1; }
    const f = F[F.length >> 1], full = [false, false]; for (const q of lines) { if (q.o === o) continue; for (const e of q.F) { const x = e.x - f.x, z = e.z - f.z, side = x * -f.dz + z * f.dx; if (abs(x * f.dx + z * f.dz) < 4 && abs(side) < 5.8) full[side > 0 ? 1 : 0] = true; } } const g = full[1] ? full[0] ? 0 : -1 : 1; if (!g) return;
    for (let s = 24; s < L; s += 48) { const f = at(F, s), n = F.find(q => q.s >= s); if (n?.under) continue; const x = f.x + f.rx * g * 2.9, z = f.z + f.rz * g * 2.9; if (NW.surface(x, z) === 1) continue; heap.box(x, z, f.dx, f.dz, .1, .1, ground(x, z) - .5, f.y + 7, ZINC, 0x8b9090); for (const [y, l] of [[6.15, 3], [5.2, 2.9]]) heap.box(x - f.rx * g * l / 2, z - f.rz * g * l / 2, f.rx, f.rz, l / 2, .03, f.y + y, f.y + y + .06, ZINC, 0x8b9090, false); }
  }
  const lines = new Set(), DRAW = [road, rails, foot, carried];

  /** Tracks side by side lie at one height, that of the highest. */
  function level(L) { const Y = L.map(e => e.F.map(f => { let y = f.y; for (const o of L) { if (o === e || f.under) continue; let b = null, d = 5.8; for (let i = 1; i < o.F.length; i++) { const p = o.F[i - 1], q = o.F[i], x = q.x - p.x, z = q.z - p.z, t = clamp(((f.x - p.x) * x + (f.z - p.z) * z) / (x * x + z * z || 1), 0, 1), D = hypot(p.x + x * t - f.x, p.z + z * t - f.z); if (D < d && !p.under && !q.under) { d = D; b = mix(p.y, q.y, t); } } if (b !== null && b < y + 1.6) y = max(y, b); } return y; })); L.forEach((e, k) => e.F.forEach((f, i) => { f.y = Y[k][i]; })); }
  /** The plans are made at once (the bike asks for them), the meshes a few per frame in update(). */
  function add(items) { const id = next++, l = { id, items, meshes: [], lines: [] }; for (const o of items) if (o.kind === 'deck') note(id, o); for (const o of items) { const q = plan(o); if (o.kind === 'rail' && q.F) { const e = { o, F: q.F }; lines.add(e); l.lines.push(e); } } level(l.lines); loads.set(id, l); queue.push({ l, i: 0 }); return id; }
  function remove(id) { const l = loads.get(id); if (!l) return; loads.delete(id); for (const e of l.lines) lines.delete(e); for (const [k, c] of cells) { const r = c.filter(g => g.id !== id); if (r.length !== c.length) r.length ? cells.set(k, r) : cells.delete(k); } for (const m of l.meshes) { group.remove(m.o); m.o.geometry.dispose(); } if (building?.l === l) building = null; const i = queue.findIndex(q => q.l === l); if (i >= 0) queue.splice(i, 1); }
  function build(ms) {
    const t0 = performance.now(); while (performance.now() - t0 < ms) {
      if (!building) { building = queue.shift() ?? null; if (!building) return; const o = building.l.items[0]; if (!o) { building = null; continue; } building.x = round(o.x / 10) * 10; building.z = round(o.z / 10) * 10; heap.start(building.x, building.z); }
      const b = building, o = b.l.items[b.i++]; if (o) { const q = plan(o); if (q.F) o.kind === 'rail' ? line(o, q) : DRAW[o.k]?.(o, q); continue; }
      if (heap.v) { const { g, far, all } = heap.mesh(), m = new THREE.Mesh(g, mat); m.position.set(b.x, 0, b.z); m.castShadow = m.receiveShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; group.add(m); b.l.meshes.push({ o: m, far, all, c: new THREE.Vector3(b.x, 0, b.z).add(g.boundingSphere.center), r: g.boundingSphere.radius }); } building = null; return;
    }
  }
  function update() { if (queue.length || building) build(1.5); const e = camera.position; for (const l of loads.values()) for (const m of l.meshes) { const d = hypot(m.c.x - e.x, m.c.z - e.z) - m.r; m.o.geometry.setDrawRange(0, d < NEAR ? m.all : m.far); m.o.castShadow = d < 160; } }
  /** Rounds [x, z, r] and lines [x1, z1, x2, z2] a bike must not go through: piers, parapets, walls. */
  function solids(items) {
    const out = [], P = (f, o) => [f.x + f.rx * o, f.z + f.rz * o], along = (F, o) => { for (let i = 1; i < F.length; i++) out.push([...P(F[i - 1], o), ...P(F[i], o)]); }, across = (f, h) => { for (let o = -h + .4; o <= h - .4; o += .8) out.push([...P(f, o), .5]); };
    for (const o of items) { const q = plan(o), F = q.F; if (!F || o.kind === 'rail') continue; const h = o.w / 2; if (o.k === 3) { const L = F.at(-1).s; for (const g of [-1, 1]) { along(F, g * (h - .3)); const w = q.out[g > 0 ? 1 : 0]; if (!w) continue; along(F, g * w); for (let s = L * .2; s < L * .8; s += .8) out.push([...P(at(F, s), g * (w - .4)), .5]); } continue; } for (const p of q.cols) for (const c of p.cols) out.push([...P(p, c), o.k === 1 ? 1 : p.r + .12]); for (const f of q.ends) across(f, h); for (let i = 1; i < F.length; i++) if (F[i].clear > .5 && F[i].clear < q.low && F[i - 1].clear < q.low) for (const g of [-1, 1]) out.push([...P(F[i - 1], g * h), ...P(F[i], g * h)]); }
    return out;
  }
  return { group, add, remove, update, solids, setOrigin() {}, whole: true, look, standing: () => [...loads.values()].flatMap(l => l.items.flatMap(o => plan(o).cols.flatMap(p => p.cols.map(c => [p.x + p.rx * c, p.z + p.rz * c])))), busy: () => queue.length + (building ? 1 : 0), stats: () => ({ loads: loads.size, meshes: group.children.length, triangles: group.children.reduce((s, m) => s + m.geometry.index.count / 3, 0) }) };
}
export const look = o => o.kind === 'rail' ? 'rail' : [o.k, o.w, o.p.length, round(o.y)].join();
export const demo = (X, Z) => { const d = (k, w, l) => ({ kind: 'deck', k, w, p: l.map((v, i) => v + (i % 3 === 0 ? X : i % 3 === 2 ? Z : 0)), x: X + l[0], y: 0, z: Z + l[2], s: 1 }), arc = (r, y0, y1, cx, cz, a0, a1) => { const o = []; for (let i = 0; i <= 40; i++) { const a = mix(a0, a1, i / 40); o.push(cx + cos(a) * r, mix(y0, y1, i / 40), cz + sin(a) * r); } return o; };
  return [d(0, 15.15, [-200, 8, -40, 0, 9, -36, 200, 9, -40]), d(0, 7.4, arc(120, 1, 15, 0, -130, 0, 2.6)), d(0, 8.6, [-60, 6, -100, -58, 6.5, 100]), d(1, 4.6, [60, 6, -60, 60, 6, 60]), d(1, 4.6, [63.6, 6, -60, 63.6, 6, 60]), d(2, 2.6, [20, 5.5, -14, 20, 5.8, 14]), { kind: 'rail', p: [X - 200, Z + 40, X + 200, Z + 44], x: X, y: 0, z: Z + 40, s: 1 }, { kind: 'rail', p: [X - 200, Z + 43.5, X + 200, Z + 47.5], x: X, y: 0, z: Z + 43, s: 2 }]; };
