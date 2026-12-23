// Mason's tools for the landmarks: a Mould collects triangles (mouldings, lathes, blocks, arches) in a turned local frame; materials are weathered stone, bronze, water.
import * as THREE from 'three';
import { cityLight } from '../world.js';
const { ShapeUtils, Vector2 } = THREE, PI = Math.PI;
export class Mould {
  constructor(n = 9000) { this.n = 0; this.m = 0; this.P = new Float32Array(n * 3); this.N = new Int8Array(n * 4); this.U = new Float32Array(n * 2); this.C = new Uint8ClampedArray(n * 4); this.I = new Uint32Array(n * 3); this.at(0, 0, 0, 0); this.tone(1); }
  /** Local frame: origin, yaw (local +z faces sin(yaw), cos(yaw); +x is to the right when you look at that face), scale. */
  at(x, y, z, yaw = 0, s = 1) { this.x = x; this.y = y; this.z = z; this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.k = s; return this; }
  /** Vertex tint; a is free for the material (gilding, foam, glazing). */
  tone(r, g = r, b = r, a = 1) { this.t = [r * 255, g * 255, b * 255, a * 255]; return this; }
  v(x, y, z, nx, ny, nz, u, w) {
    let i = this.n++; if (i * 3 + 3 > this.P.length) for (const [k, T] of [['P', Float32Array], ['N', Int8Array], ['U', Float32Array], ['C', Uint8ClampedArray]]) { const o = this[k]; (this[k] = new T(o.length * 2)).set(o); }
    const { c, s, k, P, N, U, C, t } = this; P[i * 3] = this.x + (x * c + z * s) * k; P[i * 3 + 1] = this.y + y * k; P[i * 3 + 2] = this.z + (z * c - x * s) * k; N[i * 4] = (nx * c + nz * s) * 127; N[i * 4 + 1] = ny * 127; N[i * 4 + 2] = (nz * c - nx * s) * 127; U[i * 2] = u; U[i * 2 + 1] = w; C[i * 4] = t[0]; C[i * 4 + 1] = t[1]; C[i * 4 + 2] = t[2]; C[i * 4 + 3] = t[3]; return i;
  }
  tri(a, b, c) { let m = this.m; if (m + 3 > this.I.length) { const o = this.I; (this.I = new Uint32Array(o.length * 2)).set(o); } this.I[m] = a; this.I[m + 1] = b; this.I[m + 2] = c; this.m = m + 3; }
  /** Flat four-corner face, anticlockwise from outside; texture runs in metres. */
  quad(a, b, c, d, u0, v0) {
    const px = c[0] - a[0], py = c[1] - a[1], pz = c[2] - a[2], qx = d[0] - b[0], qy = d[1] - b[1], qz = d[2] - b[2]; let nx = py * qz - pz * qy, ny = pz * qx - px * qz, nz = px * qy - py * qx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    const flat = Math.abs(ny) > .8, h = Math.hypot(nx, nz) || 1, tx = nz / h, tz = -nx / h, e = p => flat ? this.v(p[0], p[1], p[2], nx, ny, nz, p[0], p[2]) : this.v(p[0], p[1], p[2], nx, ny, nz, p[0] * tx + p[2] * tz + (u0 || 0), p[1] + (v0 || 0)); const i = e(a), j = e(b), k = e(c), m = e(d); this.tri(i, j, k); this.tri(i, k, m);
  }
  /** Sloping plane a b (eaves) c d (ridge); texture u runs along the eaves, v up the slope. */
  plane(a, b, c, d) { const n0 = this.n; this.quad(a, b, c, d); const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...e); [a, b, c, d].forEach((p, i) => { const q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], u = (q[0] * e[0] + q[1] * e[1] + q[2] * e[2]) / l; this.U[(n0 + i) * 2] = u; this.U[(n0 + i) * 2 + 1] = Math.sqrt(Math.max(0, q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - u * u)); }); return this; }
  /** Glazing: outline in the wall plane; uv counts panes of px x py metres from (ox, oy). kind 0 lead, .5 wood, 1 plain */
  pane(o, z, px = .5, py = .6, kind = .5, ox = o[0][0], oy = o[0][1]) { const n0 = this.n, t = this.t; this.t = [t[0], t[1], t[2], kind * 255]; this.poly(o, [], (x, y) => [x, y, z], [0, 0, 1]); for (let i = n0; i < this.n; i++) { this.U[i * 2] = (this.U[i * 2] - ox) / px; this.U[i * 2 + 1] = (this.U[i * 2 + 1] - oy) / py; } this.t = t; return this; }
  /** Picture from the decor sheet on a quad. */
  decal(a, b, c, d, [u0, v0, u1, v1]) { const n0 = this.n; this.quad(a, b, c, d); [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach((q, i) => { this.U[(n0 + i) * 2] = q[0]; this.U[(n0 + i) * 2 + 1] = q[1]; }); return this; }
  /** Stand on a wall that runs from p to q (outside on the left of travel): x along it from 0, z outwards. Returns its length. */
  along(p, q, y = 0) { const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); this.at(p[0], y, p[1], Math.atan2(-dz / l, dx / l)); return l; }
  /** Box; skip lists faces to leave out: l r b t k(back) f(front). */
  box(x0, y0, z0, x1, y1, z1, skip = '') { const A = [x0, y0, z1], B = [x1, y0, z1], C = [x1, y1, z1], D = [x0, y1, z1], E = [x0, y0, z0], F = [x1, y0, z0], G = [x1, y1, z0], H = [x0, y1, z0], q = (k, ...p) => skip.includes(k) || this.quad(...p); q('f', A, B, C, D); q('r', B, F, G, C); q('l', E, A, D, H); q('k', F, E, H, G); q('t', D, C, G, H); q('b', E, F, B, A); return this; }
  /** A sheet of rows x cols points. Edges sharper than `crease` stay sharp. ring: last column joins the first. */
  grid(rows, cols, f, { crease = 38, ring = false, us, vs, tone } = {}) {
    const X = new Float32Array(rows * cols * 3), Q = (rows - 1) * (cols - 1), F = new Float32Array(Q * 3), ok = new Uint8Array(Q), cc = Math.cos(crease * PI / 180), W = cols - 1; for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const p = f(i, j), k = (i * cols + j) * 3; X[k] = p[0]; X[k + 1] = p[1]; X[k + 2] = p[2]; }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < W; j++) { const a = (i * cols + j) * 3, b = a + 3, d = a + cols * 3, c = d + 3, px = X[c] - X[a], py = X[c + 1] - X[a + 1], pz = X[c + 2] - X[a + 2], qx = X[d] - X[b], qy = X[d + 1] - X[b + 1], qz = X[d + 2] - X[b + 2], nx = py * qz - pz * qy, ny = pz * qx - px * qz, nz = px * qy - py * qx, l = Math.hypot(nx, ny, nz), k = i * W + j; if (l > 1e-8) { ok[k] = 1; F[k * 3] = nx / l; F[k * 3 + 1] = ny / l; F[k * 3 + 2] = nz / l; } }
    let U = us, V = vs; if (!U) { U = [0]; const r = Math.min(rows - 1, rows >> 1); for (let j = 1; j < cols; j++) { const a = (r * cols + j - 1) * 3; U.push(U[j - 1] + Math.hypot(X[a + 3] - X[a], X[a + 4] - X[a + 1], X[a + 5] - X[a + 2])); } } if (!V) { V = [X[1]]; for (let i = 1; i < rows; i++) { const a = (i - 1) * cols * 3, b = a + cols * 3; V.push(V[i - 1] + Math.hypot(X[b] - X[a], X[b + 1] - X[a + 1], X[b + 2] - X[a + 2])); } }
    const made = new Map(), base = this.t;
    const corner = (i, j, k) => { const nx = F[k * 3], ny = F[k * 3 + 1], nz = F[k * 3 + 2]; let sx = 0, sy = 0, sz = 0; for (let a = -1; a < 1; a++) for (let b = -1; b < 1; b++) { const r = i + a; let c = j + b; if (r < 0 || r >= rows - 1) continue; if (c < 0 || c >= W) { if (!ring) continue; c = (c + W) % W; } const q = r * W + c; if (!ok[q]) continue; const x = F[q * 3], y = F[q * 3 + 1], z = F[q * 3 + 2]; if (x * nx + y * ny + z * nz >= cc) { sx += x; sy += y; sz += z; } }
      const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l; const key = i * cols + j, old = made.get(key); if (old) for (let e = 0; e < old.length; e += 4) if (old[e + 1] * sx + old[e + 2] * sy + old[e + 3] * sz > .9995) return old[e]; if (tone) { const t = tone(i, j); this.t = [base[0] * t, base[1] * t, base[2] * t, base[3]]; } const p = key * 3, id = this.v(X[p], X[p + 1], X[p + 2], sx, sy, sz, U[j], V[i]); old ? old.push(id, sx, sy, sz) : made.set(key, [id, sx, sy, sz]); return id; };
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < W; j++) { const k = i * W + j; if (!ok[k]) continue; const a = corner(i, j, k), b = corner(i, j + 1, k), c = corner(i + 1, j + 1, k), d = corner(i + 1, j, k); this.tri(a, b, c); this.tri(a, c, d); } this.t = base; return this;
  }
  /** Turned work: profile [[radius, y], ...] from the bottom up. */
  lathe(prof, seg = 16, { x = 0, z = 0, a0 = 0, a1 = 2 * PI, crease = 38, ...o } = {}) { return this.grid(prof.length, seg + 1, (i, j) => { const a = a0 + (a1 - a0) * j / seg, r = prof[i][0]; return [x + Math.sin(a) * r, prof[i][1], z + Math.cos(a) * r]; }, { crease, ring: a1 - a0 > 6.28, ...o }); }
  /** Moulding: profile [[out, y], ...] from the bottom up, along a plan path [[x, z], ...] that runs left to right seen from outside. */
  sweep(path, prof, { closed = false, ...o } = {}) { const M = mitres(path, closed), n = path.length; return this.grid(prof.length, closed ? n + 1 : n, (i, j) => { const q = path[j % n], m = M[j % n]; return [q[0] + m[0] * prof[i][0], prof[i][1], q[1] + m[1] * prof[i][0]]; }, { ring: closed, ...o }); }
  /** Moulding along a path in the wall plane: [[x, y], ...]; profile [[off to the path's left, z], ...] */
  trim(path, prof, { closed = false, ...o } = {}) { const M = mitres(path, closed), n = path.length; return this.grid(prof.length, closed ? n + 1 : n, (i, j) => { const q = path[j % n], m = M[j % n]; return [q[0] + m[0] * prof[i][0], q[1] + m[1] * prof[i][0], prof[i][1]]; }, { ring: closed, ...o }); }
  /** Flat shape with holes; put(x, y) gives the place, n the normal. */
  poly(shape, holes, put, n) { const A = shape.map(p => new Vector2(...p)), H = holes.map(h => h.map(p => new Vector2(...p))); const T = ShapeUtils.triangulateShape(A, H), all = [...shape, ...holes.flat()], id = all.map(p => { const q = put(p[0], p[1]); return this.v(q[0], q[1], q[2], n[0], n[1], n[2], p[0], p[1]); }); const cr = (a, b, c) => { const p = put(...all[a]), q = put(...all[b]), r = put(...all[c]), ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2]; return (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]; }; for (const [a, b, c] of T) cr(a, b, c) > 0 ? this.tri(id[a], id[b], id[c]) : this.tri(id[a], id[c], id[b]); return this; }
  /** Wall face at depth z with holes; the holes get sides that go back to z1. */
  wall(shape, holes, z, z1 = z) { this.poly(shape, holes, (x, y) => [x, y, z], [0, 0, 1]); if (z1 !== z) { const t = this.t; this.tone(.8 * t[0] / 255, .8 * t[1] / 255, .8 * t[2] / 255, t[3] / 255); for (const h of holes) this.reveal(h, z, z1); this.t = t; } return this; }
  reveal(h, z, z1) { const p = ShapeUtils.area(h.map(q => new Vector2(...q))) > 0 ? [...h].reverse() : h, n = p.length; return this.grid(2, n + 1, (i, j) => [p[j % n][0], p[j % n][1], i ? z : z1], { ring: true, vs: [0, Math.abs(z - z1)] }); }
  floor(shape, y, holes = [], up = 1) { return this.poly(shape, holes, (x, z) => [x, y, z], [0, up, 0]); }
  /** A dressed stone: outline in the wall plane, edges bevelled by b, standing h proud of depth z. */
  stone(o, z, h = .07, b = .035) { const p = ShapeUtils.area(o.map(q => new Vector2(...q))) < 0 ? [...o].reverse() : o, n = p.length, M = mitres(p, true), q = p.map((v, i) => [v[0] + M[i][0] * b, v[1] + M[i][1] * b]); for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad([...p[i], z], [...p[j], z], [...q[j], z + h], [...q[i], z + h]); } return n === 4 ? (this.quad(...q.map(v => [...v, z + h])), this) : this.poly(q, [], (x, y) => [x, y, z + h], [0, 0, 1]); }
  /** Adds a finished part { p, n, a? (tone), ao? (goes to alpha), i } turned by yaw (and tilted by a matrix). */
  put(g, x, y, z, yaw = 0, s = 1, tilt) { const o = [this.x, this.y, this.z, this.c, this.s, this.k], e = tilt || new THREE.Matrix4().makeRotationY(yaw), m = e.elements, b = this.n, t = this.t; for (let i = 0; i < g.p.length; i += 3) { const [X, Y, Z] = [g.p[i] * s, g.p[i + 1] * s, g.p[i + 2] * s], [a, c, d] = [g.n[i], g.n[i + 1], g.n[i + 2]], q = g.a ? g.a[i / 3] : 1; this.t = [t[0] * q, t[1] * q, t[2] * q, g.ao ? g.ao[i / 3] * 255 : t[3]]; this.v(x + m[0] * X + m[4] * Y + m[8] * Z, y + m[1] * X + m[5] * Y + m[9] * Z, z + m[2] * X + m[6] * Y + m[10] * Z, m[0] * a + m[4] * c + m[8] * d, m[1] * a + m[5] * c + m[9] * d, m[2] * a + m[6] * c + m[10] * d, g.u ? g.u[i / 3 * 2] : X, g.u ? g.u[i / 3 * 2 + 1] : Y); } for (let i = 0; i < g.i.length; i += 3) this.tri(b + g.i[i], b + g.i[i + 1], b + g.i[i + 2]); this.t = t;[this.x, this.y, this.z, this.c, this.s, this.k] = o; return this; }
  /** What has been collected, as a part for put(). */
  part() { const n = this.n, p = this.P.slice(0, n * 3), N = new Float32Array(n * 3), a = new Float32Array(n); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) N[i * 3 + k] = this.N[i * 4 + k] / 127; a[i] = this.C[i * 4] / 255; } return { p, n: N, a, u: this.U.slice(0, n * 2), i: this.I.slice(0, this.m) }; }
  geometry() { const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.U.slice(0, n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(this.C.slice(0, n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(this.I.subarray(0, this.m)) : this.I.slice(0, this.m), 1)); g.computeBoundingSphere(); return g; }
  mesh(mat, { cast = true, receive = true } = {}) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; return m; }
}
/** For each point of a path: how far to go sideways (to the left of travel) for one unit of offset. */
export function mitres(p, closed) { const n = p.length, L = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; }; return p.map((q, i) => { const a = i || closed ? L(p[(i + n - 1) % n], q) : null, b = i < n - 1 || closed ? L(q, p[(i + 1) % n]) : null; if (!a) return b; if (!b) return a; const x = a[0] + b[0], y = a[1] + b[1], k = 2 / Math.max(x * x + y * y, .4); return [x * k, y * k]; }); }
export const rect = (x0, z0, x1, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];                     // plan: runs with the outside on its left (z towards you)
export const rectUp = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Opening with a round (or, k > 1, pointed) head. */
export function arched(cx, y0, w, ys, n = 10, k = 1) { const r = w / 2, o = [[cx - r, y0], [cx + r, y0]]; if (k === 1) for (let i = 0; i <= n; i++) { const a = PI * i / n; o.push([cx + Math.cos(a) * r, ys + Math.sin(a) * r]); } else { const R = w * k * .5 + w * .5 * (k - 1), c = R - r, t = Math.acos(c / R); for (let i = 0; i <= n / 2; i++) { const a = t * i / (n / 2); o.push([cx - c + Math.cos(a) * R, ys + Math.sin(a) * R]); } for (let i = n / 2 - 1; i >= 0; i--) { const a = t * i / (n / 2); o.push([cx + c - Math.cos(a) * R, ys + Math.sin(a) * R]); } } return o; }
export const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });

const NOISE = `float lh(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float ln2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y); }\n`;
/** World position and normal for a material's own weathering. */
function worldly(s) { s.vertexShader = 'varying vec3 vLw; varying vec3 vLn;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 lp = vec4(transformed, 1.); vec3 ln = objectNormal;
  #ifdef USE_INSTANCING
    lp = instanceMatrix * lp; ln = mat3(instanceMatrix) * ln;
  #endif
  vLw = (modelMatrix * lp).xyz; vLn = normalize(mat3(modelMatrix) * ln); }`); s.fragmentShader = 'varying vec3 vLw; varying vec3 vLn;\n' + NOISE + s.fragmentShader; }
export const time = { value: 0 };
export async function materials(ctx) {
  const { W, load } = ctx, L = f => load(f + '.c.webp', true), N = f => load(f + '.n.webp'); const [sc, sn, rc, rn] = await Promise.all([L('sandstone_blocks_08'), N('sandstone_blocks_08'), L('roof_slates_02'), N('roof_slates_02')]); for (const t of [sc, sn]) t.repeat.set(1 / 3, 1 / 3); for (const t of [rc, rn]) t.repeat.set(1 / 2.4, 1 / 2.4);
  /** Ashlar. joints: how strongly the blocks show; grime: soot and streaks. */
  const stone = (tint, { joints = .8, grime = .3, rough = .9, moss = .25, side = THREE.FrontSide, map = sc, normalMap = sn, avg = .36, bump = .8 } = {}) => {
    const m = new THREE.MeshStandardMaterial({ map, normalMap, vertexColors: true, roughness: rough, side, normalScale: new THREE.Vector2(bump, bump) }), u = { uTint: { value: new THREE.Color(tint) }, uSt: { value: new THREE.Vector4(joints, grime, moss, avg) } };
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u); worldly(s); s.fragmentShader = 'uniform vec3 uTint; uniform vec4 uSt;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec3 tx = texture2D(map, vMapUv).rgb; float lu = dot(tx, vec3(.3, .5, .2)) / uSt.w; vec3 st = uTint * mix(1., lu, uSt.x);
      vec2 wp = vec2(vLw.x * .8 + vLw.z * .6, vLw.y); float n1 = ln2(wp * .31), n2 = ln2(wp * vec2(2.3, .16) + 7.), n3 = ln2(wp * 5.3), n4 = ln2(wp * 41.);
      float up = smoothstep(.45, .9, vLn.y), soot = uSt.y * (smoothstep(.42, .95, n2) * .75 * (1. - up) + smoothstep(.5, .9, n1) * .55 + smoothstep(.55, .95, n3) * .22 + smoothstep(0., -.8, vLn.y) * .3);
      st *= mix(vec3(1.), vec3(.94, 1., 1.07), n1 * .5 - .25) * (.93 + .14 * n4); st = mix(st, st * vec3(.34, .33, .34), clamp(soot, 0., .85)); st = mix(st, vec3(.2, .205, .15) * (.7 + .6 * n3), up * uSt.z * (.45 + .75 * n1)); diffuseColor.rgb = st;`); };
    m.customProgramCacheKey = () => 'lmstone' + side; return cityLight(m, W);
  };
  /** Cast bronze: dark brown, worn bright on the high places (vertex alpha unused), verdigris where rain runs and lies. */
  const bronze = ({ base = 0x4a3526, green = .5, rough = .42, metal = .82, rust = 0 } = {}) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, color: base }), u = { uB: { value: new THREE.Vector4(green, rust, 0, 0) } };
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u); worldly(s); s.fragmentShader = 'uniform vec4 uB; float gPat;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      { float ao = vColor.a; diffuseColor.rgb *= vColor.rgb; vec2 wp = vec2(vLw.x * .8 + vLw.z * .6, vLw.y); float n1 = ln2(wp * 3.1 + vLw.z), n2 = ln2(wp * vec2(9., 1.1) + 3.), n3 = ln2(vLw.xz * 13. + vLw.y * 7.);
      if (uB.y > .5) { gPat = clamp(.35 + n3 * .6 + n1 * .4, 0., 1.); diffuseColor.rgb = mix(vec3(.105, .042, .024), vec3(.27, .115, .055), n1 * .55 + n3 * .45) * mix(1., .55, smoothstep(.55, .85, n2)); diffuseColor.rgb *= .35 + .65 * ao; }
      else { gPat = clamp(uB.x * (smoothstep(.95, .45, ao) * .55 + smoothstep(.5, .85, n2) * .5 + max(vLn.y, 0.) * .45 * n1 + smoothstep(.6, .9, n1) * .35), 0., .92); diffuseColor.rgb = mix(diffuseColor.rgb * (.8 + .4 * n3), vec3(.13, .2, .165) * (.75 + .5 * n1), gPat); diffuseColor.rgb *= .3 + .7 * ao; } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .92, gPat);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1. - gPat * .9);').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= vColor.a; reflectedLight.indirectSpecular *= vColor.a * vColor.a;'); };
    m.customProgramCacheKey = () => 'lmbronze'; return cityLight(m, W); };
  /** Marble or stone figures: no joints, dirt in the hollows. */
  const carved = (tint, grime = .6) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72 }), u = { uTint: { value: new THREE.Color(tint) }, uG: { value: grime } }; m.onBeforeCompile = s => { Object.assign(s.uniforms, u); worldly(s); s.fragmentShader = 'uniform vec3 uTint; uniform float uG;\n' + s.fragmentShader.replace('#include <color_fragment>', `{ float ao = vColor.a; vec2 wp = vec2(vLw.x * .8 + vLw.z * .6, vLw.y); float n1 = ln2(wp * 2.3 + vLw.z), n2 = ln2(wp * vec2(7., .8)), n3 = ln2(wp * 37.); float d = uG * clamp(smoothstep(1., .35, ao) * .9 + smoothstep(.5, .9, n2) * .4 + n1 * .25 - .1, 0., 1.); diffuseColor.rgb = uTint * vColor.rgb * (.92 + .16 * n3) * mix(vec3(1.), vec3(.3, .29, .27), d) * (.45 + .55 * ao); }`); }; m.customProgramCacheKey = () => 'lmcarved'; return cityLight(m, W); };
  const granite = (tint, rough = .35) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough }), u = { uTint: { value: new THREE.Color(tint) } }; m.onBeforeCompile = s => { Object.assign(s.uniforms, u); worldly(s); s.fragmentShader = 'uniform vec3 uTint;\n' + s.fragmentShader.replace('#include <map_fragment>', `{ vec3 a = abs(vLn); vec2 q = a.y > .7 ? vLw.xz : a.x > a.z ? vLw.zy : vLw.xy; float f = clamp(1.4 - length(fwidth(q)) * 90., 0., 1.), g = ln2(q * 150.), h = ln2(q * 260. + 9.), n1 = ln2(q * .9), n2 = ln2(q * vec2(5., .4)); vec3 c = uTint * mix(1., .6 + .8 * g, f); c = mix(c, vec3(.03), f * smoothstep(.72, .8, h) * .8); c = mix(c, vec3(.75, .7, .66), f * smoothstep(.78, .85, g) * .5); diffuseColor.rgb = c * (1. - .35 * smoothstep(.5, .95, n2) - .15 * n1); }`); }; m.customProgramCacheKey = () => 'lmgranite'; return cityLight(m, W); };
  // Glass: dark, mirrors the sky; vertex alpha < 1 draws leading in small panes
  const glass = new THREE.MeshStandardMaterial({ color: 0x47545a, roughness: .12, metalness: .8, vertexColors: true }); glass.onBeforeCompile = s => { s.vertexShader = 'varying vec2 vGu; varying float vGa;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGu = uv; vGa = color.a;'); s.fragmentShader = 'varying vec2 vGu; varying float vGa; float gLead;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p = vGu, f = abs(fract(p) - .5), w = fwidth(p) * .7; float wood = step(.25, vGa), b = mix(.045, .05, wood), l = max(smoothstep(.5 - b - w.x, .5 - b + w.x, f.x), smoothstep(.5 - b * .8 - w.y, .5 - b * .8 + w.y, f.y)); gLead = step(vGa, .75) * mix(l, b * 3.6, clamp(max(w.x, w.y) * 2.2 - .5, 0., 1.)); float pane = lh(floor(p)); diffuseColor.rgb = mix(diffuseColor.rgb * (.7 + .8 * pane), mix(vec3(.03), vec3(.5, .48, .44), wood), gLead); }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .7, gLead) + .05;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1. - gLead);'); }; glass.defines = { USE_UV: '' }; cityLight(glass, W);
  /** Water: color.r foam, color.g depth/darkness, color.b 1 = falling sheet. uv in metres, v runs downstream. */
  const water = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .06, metalness: 0, envMapIntensity: 1.15 }); water.defines = { USE_UV: '' }; water.onBeforeCompile = s => { s.uniforms.uT = time; worldly(s); s.vertexShader = 'varying vec2 vWu;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWu = uv;'); s.fragmentShader = 'uniform float uT; varying vec2 vWu; float gF; vec2 gW;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      {
        // Pools use world coordinates, with two crossing sets of short wind ripples.
        // Over each lip the water accelerates down the curved mesh's flow coordinates.
        float fall = vColor.b, t = uT;
        vec2 p = vLw.xz, uv = vWu;
        float ripple = ln2(p * vec2(3., 6.) + vec2(.6, -1.2) * t);
        float chop = ln2(p * vec2(12., 7.) + vec2(-1.5, .53) * t + ripple);
        float streak = ln2(vec2(uv.x * 8. + .5 * ripple, uv.y * 2.8 - t * 5.));
        float strand = ln2(vec2(uv.x * 27. + streak, uv.y * 7. - t * 15.));
        vec2 flow = mix(p * 31. + t * vec2(.8, -1.2), uv * vec2(43., 17.) - vec2(0., t * 35.), fall);
        float bubbles = mix(ln2(flow), .5, smoothstep(.45, 1.6, length(fwidth(flow))));
        float foam = smoothstep(.83, 1.14, .42 * ripple + .38 * chop + .20 * bubbles + .8 * vColor.r);
        float sheet = smoothstep(.24, .8, .34 * streak + .38 * strand + .28 * bubbles);
        gF = mix(foam, .12 + .76 * sheet, fall);
        gW = mix((vec2(ripple, chop) - .5) * (.24 + vColor.r * .58),
                 vec2((strand - .5) * .92, (bubbles - .5) * .56), fall);
        gW += (bubbles - .5) * .25 * gF;
        vec3 deep = mix(vec3(.052, .114, .106), vec3(.009, .036, .04), vColor.g);
        vec3 froth = vec3(.77, .85, .86) * (.69 + .58 * bubbles);
        diffuseColor.rgb = mix(deep, froth, gF);
      }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.085, .55, gF);')
        .replace('#include <normal_fragment_maps>', `{
          vec3 tilt = abs(vLn.y) > .5 ? vec3(gW.x, 0., gW.y) : vec3(gW.x * vLn.z, gW.y, -gW.x * vLn.x);
          normal = normalize((viewMatrix * vec4(vLn + tilt, 0.)).xyz);
        }`);
  };
  water.customProgramCacheKey = () => 'lmwater'; cityLight(water, W);
  const slate = stone(0x5d6167, { map: rc, normalMap: rn, avg: .3, joints: .8, grime: .3, moss: .12, rough: .8 }), lead = stone(0x7d848a, { joints: .12, grime: .55, moss: .0, rough: .55, bump: .05 });
  return { stone, bronze, carved, granite, glass, water, slate, lead };
}
/** The sculpted people and beasts (see dev/lm-figures.mjs): name -> part for Mould.put. */
export async function figures() {
  const b = await new Response((await fetch(new URL('./figures.binz', import.meta.url))).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n, F = {};
  for (const k in H) { const h = H[k], q = new Uint16Array(b, o + h.p, h.nv * 3), m = new Int8Array(b, o + h.n, h.nv * 4), e = new Uint8Array(b, o + h.n, h.nv * 4), p = new Float32Array(h.nv * 3), N = new Float32Array(h.nv * 3), a = new Float32Array(h.nv); for (let i = 0; i < h.nv; i++) { for (let c = 0; c < 3; c++) { p[i * 3 + c] = h.lo[c] + q[i * 3 + c] / 65535 * (h.hi[c] - h.lo[c]); N[i * 3 + c] = m[i * 4 + c] / 127; } a[i] = e[i * 4 + 3] / 255; } F[k] = { p, n: N, ao: a, i: new Uint16Array(b, o + h.i, h.ni), lo: h.lo, hi: h.hi }; }
  return F;
}
/** A flat x, z list as points that run with the outside on the left. */
export function outline(p) { const o = []; let a = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; a += p[i] * p[j + 1] - p[j] * p[i + 1]; o.push([p[i], p[i + 1]]); } return a > 0 ? o.reverse() : o; }
/** One landmark: a Mould per material, made when first used, and turned into meshes at the end. */
export function site(mats) { const S = { M: {} }; for (const k in mats) if (mats[k].isMaterial) Object.defineProperty(S, k, { get: () => S.M[k] ||= new Mould(4000).at(...(S.pos || [0, 0, 0, 0])) }); S.at = (...a) => { S.pos = a; for (const k in S.M) S.M[k].at(...a); return S; }; S.done = (group, opt = {}) => { for (const k in S.M) if (S.M[k].m) { const m = S.M[k].mesh(mats[k], opt[k]); m.name = k; group.add(m); } }; return S; }
