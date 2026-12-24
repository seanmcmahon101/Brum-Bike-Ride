// What the big buildings are written into: one store of quads for walls and one for everything else, each a single draw call, and the two materials that wear them.
import * as THREE from 'three';
import { COMMON, SUNNY, commonUniforms, wallMaterial, plainWalls } from '../facade.js'; import { standIn } from '../paint.js';
import { BRICKS } from './big-ads.js';
const V = 256;   // vertices in a page: 64 quads
const WALL = [['position', Float32Array, 3], ['normal', Int8Array, 4, 1], ['aW', Float32Array, 4], ['aX', Float32Array, 4], ['aY', Float32Array, 4]], TRIM = [['position', Float32Array, 3], ['normal', Int8Array, 4, 1], ['aC', Uint8Array, 4, 1], ['aD', Uint8Array, 4, 1], ['aU', Float32Array, 3]];

/** A BatchedMesh whose geometries are pages of equal size: taking and giving back costs nothing and nothing ever has to be moved. It picks the visible pages itself, nearest first. */
class Pages extends THREE.BatchedMesh {
  constructor(spec, n, mat) {
    super(n, n * V, n * V * 1.5, mat); this.spec = spec; this.n = 0; this.free = []; this.info = new Float32Array(n * 4); this.count = new Uint16Array(n); this.far = new Float32Array(n); this.sh = new Float32Array(n); this.anchor = new Float64Array(n * 2); this.order = new Int32Array(n); this.next = new Int32Array(n); this.heads = new Int32Array(129); this.sorted = 0; this.eye = new THREE.Vector3();
    this.perObjectFrustumCulled = this.sortObjects = false; this.frustumCulled = false; this._geometryInitialized = true; this.castShadow = this.receiveShadow = true; this.size(n);
  }
  get max() { return this.count.length; }
  size(n) {
    const old = this.geometry, g = new THREE.BufferGeometry(), ix = new Uint32Array(n * V * 1.5); for (let q = 0, j = 0; q < n * V; q += 4) { ix[j++] = q; ix[j++] = q + 1; ix[j++] = q + 2; ix[j++] = q; ix[j++] = q + 2; ix[j++] = q + 3; }
    this.a = this.spec.map(([name, T, s, norm]) => { const d = new T(n * V * s), o = old.getAttribute(name); if (o) d.set(o.array); g.setAttribute(name, new THREE.BufferAttribute(d, s, !!norm)); return d; }); const I = new THREE.BufferAttribute(ix, 1); I.onUpload(function () { this.array = new Uint32Array(0); }); g.setIndex(I); /* never read again: 10 MB */ old.dispose(); this.geometry = g;
  }
  grow() { const n = Math.ceil(this.max * 1.5), more = (o, s = 1) => { const d = new o.constructor(n * s); d.set(o); return d; }; this.info = more(this.info, 4); for (const k of ['count', 'far', 'sh', 'order', 'next']) this[k] = more(this[k]); this.anchor = more(this.anchor, 2); this.setInstanceCount(n); this.size(n); }
  take(x, z, ox, oz) { let p = this.free.pop(); if (p === undefined) { if (this.n >= this.max) this.grow(); p = this.n++; this.order[p] = p; } this.anchor[p * 2] = x; this.anchor[p * 2 + 1] = z; this.count[p] = 0; this.place(p, ox, oz); return p; }
  give(p) { this.count[p] = 0; this.free.push(p); }
  place(p, ox, oz) { const m = this._matricesTexture, d = m.image.data, o = p * 16; d.fill(0, o, o + 16); d[o] = d[o + 5] = d[o + 10] = d[o + 15] = 1; d[o + 12] = this.anchor[p * 2] - ox; d[o + 14] = this.anchor[p * 2 + 1] - oz; m.needsUpdate = true; }
  origin(ox, oz) { for (let p = 0; p < this.n; p++) this.place(p, ox, oz); this.sorted = 0; }
  /** Pages in rings of 6 m round the eye, once in a while: what stands in front is painted first. */
  sort() {
    const { heads, next, info, order, n } = this, M = this._matricesTexture.image.data, e = this.eye; heads.fill(-1); for (let p = 0; p < n; p++) { const x = info[p * 4] + M[p * 16 + 12] - e.x, z = info[p * 4 + 2] + M[p * 16 + 14] - e.z, b = Math.min(127, Math.max(0, Math.sqrt(x * x + z * z) - info[p * 4 + 3]) / 6 | 0); next[p] = heads[b]; heads[b] = p; }
    let k = 0; for (let b = 0; b < 128; b++) for (let p = heads[b]; p >= 0; p = next[p]) order[k++] = p;
  }
  pick(camera, shadow) {
    mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld); frustum.setFromProjectionMatrix(mat, camera.coordinateSystem, camera.reversedDepth); const F = frustum.planes, { info, count, order, n, eye } = this, M = this._matricesTexture.image.data, S = this._multiDrawStarts, C = this._multiDrawCounts, I = this._indirectTexture.image.data, lim = shadow ? this.sh : this.far; let k = 0;
    out: for (let i = 0; i < n; i++) { const p = order[i], c = count[p]; if (!c) continue; const x = info[p * 4] + M[p * 16 + 12], y = info[p * 4 + 1], z = info[p * 4 + 2] + M[p * 16 + 14], r = info[p * 4 + 3], dx = x - eye.x, dz = z - eye.z, f = lim[p] + r; if (dx * dx + dz * dz > f * f) continue; for (let j = 0; j < 6; j++) { const q = F[j]; if (q.normal.x * x + q.normal.y * y + q.normal.z * z + q.constant < -r) continue out; } S[k] = p * V * 6; C[k] = c / 4 * 6; I[k++] = p; }
    this._indirectTexture.needsUpdate = true; this._multiDrawCount = k; this._multiDrawBytesPerElement = 4;
  }
  onBeforeRender(r, s, camera) { this.eye.setFromMatrixPosition(camera.matrixWorld).sub(this.parent.position); if (--this.sorted < 0) { this.sort(); this.sorted = 15; } this.pick(camera, false); }
  onBeforeShadow(r, o, c, shadowCamera) { this.pick(shadowCamera, true); }
}
const mat = new THREE.Matrix4(), frustum = new THREE.Frustum();

/** Writes quads into pages. Whoever opens it gets the pages it used in `pages`. */
class Pen {
  constructor(store) { this.store = store; this.p = -1; this.n = 0; }
  open(pages, x, z, ox, oz, far = 1e5, shadow = 1e5) { this.pages = pages; this.ax = x; this.az = z; this.ox = ox; this.oz = oz; this.far = far; this.shadow = shadow; this.p = -1; this.quads = 0; return this; }
  room() { if (this.p < 0 || this.n + 4 > this.end) { this.close(); const p = this.p = this.store.take(this.ax, this.az, this.ox, this.oz); this.pages.push(p); this.store.far[p] = this.far; this.store.sh[p] = this.shadow; this.n = this.from = this.done = p * V; this.end = this.n + V; this.x0 = this.y0 = this.z0 = 1e9; this.x1 = this.y1 = this.z1 = -1e9; } }
  box3(x, y, z) { if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y; if (z < this.z0) this.z0 = z; if (z > this.z1) this.z1 = z; }
  /** Makes visible what has been written so far; more may follow in the same page. */
  close() { const { store, p, n } = this; if (p < 0 || n === this.done) return; const i = store.info, a = this.done, X = this.x1 - this.x0, Y = this.y1 - this.y0, Z = this.z1 - this.z0; i[p * 4] = (this.x0 + this.x1) / 2; i[p * 4 + 1] = (this.y0 + this.y1) / 2; i[p * 4 + 2] = (this.z0 + this.z1) / 2; i[p * 4 + 3] = Math.sqrt(X * X + Y * Y + Z * Z) / 2; store.count[p] = n - this.from; this.quads += (n - a) / 4; for (const k in store.geometry.attributes) { const t = store.geometry.attributes[k]; t.addUpdateRange(a * t.itemSize, (n - a) * t.itemSize); t.needsUpdate = true; } this.done = n; }
}
/** Walls: corners { x, z, u (metres along, from the left), g (ground there), nx, nz }. */
export class Walls extends Pen {
  v(p, y, base, X, Y, row) { const [P, N, A, C, D] = this.store.a, n = this.n++; P[n * 3] = p.x; P[n * 3 + 1] = y; P[n * 3 + 2] = p.z; N[n * 4] = Math.round(p.nx * 127); N[n * 4 + 1] = 0; N[n * 4 + 2] = Math.round(p.nz * 127); A[n * 4] = p.u; A[n * 4 + 1] = y - base; A[n * 4 + 2] = y - p.g; A[n * 4 + 3] = row; C[n * 4] = X[0]; C[n * 4 + 1] = X[1]; C[n * 4 + 2] = X[2]; C[n * 4 + 3] = X[3]; D[n * 4] = Y[0]; D[n * 4 + 1] = Y[1]; D[n * 4 + 2] = Y[2]; D[n * 4 + 3] = Y[3]; this.box3(p.x, y, p.z); }
  /** from a (left) to b (right), between y0 and y1; the tops may differ */
  put(a, b, y0, y1, base, X, Y, row, y1b = y1, y0b = y0) { if (y1 - y0 < .003 && y1b - y0b < .003) return; this.room(); this.v(a, y0, base, X, Y, row); this.v(b, y0b, base, X, Y, row); this.v(b, y1b, base, X, Y, row); this.v(a, y1, base, X, Y, row); }
}
/** Everything that is not a flat wall. Same calls as the Trim of the city centre, so its shopfronts and pipes can be drawn with it. Frames: u right along the wall, h up, d out. */
export class Trim extends Pen {
  g = 0;
  v(p, nx, ny, nz, col, code, col2, ch, u, v) { const [P, N, C, D, U] = this.store.a, n = this.n++; P[n * 3] = p[0]; P[n * 3 + 1] = p[1]; P[n * 3 + 2] = p[2]; N[n * 4] = Math.round(nx * 127); N[n * 4 + 1] = Math.round(ny * 127); N[n * 4 + 2] = Math.round(nz * 127); C[n * 4] = col >> 16; C[n * 4 + 1] = col >> 8 & 255; C[n * 4 + 2] = col & 255; C[n * 4 + 3] = code; D[n * 4] = col2 >> 16; D[n * 4 + 1] = col2 >> 8 & 255; D[n * 4 + 2] = col2 & 255; D[n * 4 + 3] = ch; U[n * 3] = u; U[n * 3 + 1] = v; U[n * 3 + 2] = p[1] - this.g; this.box3(p[0], p[1], p[2]); }
  world(a, b, c, d, col, code, col2 = 0, s = null) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-6) return; this.room(); nx /= l; ny /= l; nz /= l;
    const ch = s ? s.ch : 0, u0 = s ? s.u0 : 0, u1 = s ? s.u1 : 0, v0 = s ? s.v0 : 0, v1 = s ? s.v1 : 0; this.v(a, nx, ny, nz, col, code, col2, ch, u0, v1); this.v(b, nx, ny, nz, col, code, col2, ch, u1, v1); this.v(c, nx, ny, nz, col, code, col2, ch, u1, v0); this.v(d, nx, ny, nz, col, code, col2, ch, u0, v0);
  }
  at(F, p) { return [F.x + F.rx * p[0] + F.nx * p[2], F.y + p[1], F.z + F.rz * p[0] + F.nz * p[2]]; }
  quad(F, a, b, c, d, col, code, col2, s) { this.world(this.at(F, a), this.at(F, b), this.at(F, c), this.at(F, d), col, code, col2, s); }
  face(F, u0, u1, h0, h1, d, col, code, col2, s) { if (u1 - u0 > .004 && h1 - h0 > .004) this.quad(F, [u0, h0, d], [u1, h0, d], [u1, h1, d], [u0, h1, d], col, code, col2, s); }
  side(F, u, dir, h0, h1, d0, d1, col, code, col2, s) { if (dir > 0) this.quad(F, [u, h0, d1], [u, h0, d0], [u, h1, d0], [u, h1, d1], col, code, col2, s); else this.quad(F, [u, h0, d0], [u, h0, d1], [u, h1, d1], [u, h1, d0], col, code, col2, s); }
  box(F, u0, u1, h0, h1, d0, d1, col, code, faces = 'flrt') {
    for (const f of faces) if (f === 'f') this.face(F, u0, u1, h0, h1, d1, col, code); else if (f === 'k') this.quad(F, [u1, h0, d0], [u0, h0, d0], [u0, h1, d0], [u1, h1, d0], col, code); else if (f === 'l') this.side(F, u0, -1, h0, h1, d0, d1, col, code); else if (f === 'r') this.side(F, u1, 1, h0, h1, d0, d1, col, code); else if (f === 't') this.quad(F, [u0, h1, d1], [u1, h1, d1], [u1, h1, d0], [u0, h1, d0], col, code);
    if (h0 > 1.5 || faces.includes('b')) this.quad(F, [u0, h0, d0], [u1, h0, d0], [u1, h0, d1], [u0, h0, d1], col, code);
  }
  /** a standing drum or cone */
  drum(F, u, d, r0, r1, h0, h1, col, code, n = 8, lid = false) { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, A = Math.sin(a), B = Math.sin(b), c = Math.cos(a), e = Math.cos(b); this.quad(F, [u + A * r0, h0, d + c * r0], [u + B * r0, h0, d + e * r0], [u + B * r1, h1, d + e * r1], [u + A * r1, h1, d + c * r1], col, code); if (lid) this.quad(F, [u + A * r1, h1, d + c * r1], [u + B * r1, h1, d + e * r1], [u, h1, d], [u, h1, d], col, code); } }
}
export const store = (kind, n, m) => new Pages(kind === 'wall' ? WALL : TRIM, n, m);

/** The walls' design rows (8 texels each), handed out and taken back. */
export class Rows {
  constructor(n) { this.n = 0; this.max = n; this.free = []; this.d = new Float32Array(n * 32); this.t = new THREE.DataTexture(this.d, 32, n / 4, THREE.RGBAFormat, THREE.FloatType); this.t.needsUpdate = true; }
  add(r) { if (r.length !== 32) throw Error('design row has ' + r.length); let i = this.free.pop(); if (i === undefined) { if (this.n >= this.max) return 0; i = this.n++; } this.d.set(r, i * 32); this.t.addUpdateRange(i * 32, 32); this.t.needsUpdate = true; return i; }
  give(i) { this.free.push(i); }
}

// ---- materials. The pages move with the origin, so the shaders work in metres from the page's own corner (always the same place in the world) and get the eye in those metres.
const CALM = [/return min\(textureGrad\(uWall, q, dx \* k, dy \* k\)\.rgb \/ uAvg\[int\(layer\)\], vec3\(2\.4\)\);/, 'vec3 c = min(textureGrad(uWall, q, dx * k, dy * k).rgb / uAvg[int(layer)], vec3(2.4)); float f = smoothstep(.005, .026, max(length(dx), length(dy))); n *= 1. - f; return mix(c, vec3(1.), f * .93);'];   // from afar a scan repeats like corduroy: it calms down to its mean
const place = s => { if (!CALM[0].test(s.fragmentShader)) console.warn('big: scan() in facade.js has changed'); s.fragmentShader = s.fragmentShader.replace(...CALM); s.vertexShader = 'flat varying vec3 vEye;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  { mat4 mv = modelViewMatrix;
  #ifdef USE_BATCHING
    mv = mv * batchingMatrix;
  #endif
    vEye = -(transpose(mat3(mv)) * mv[3].xyz); }`); s.fragmentShader = 'flat varying vec3 vEye;\n' + s.fragmentShader.replaceAll('cameraPosition', 'vEye'); };

// what a wall may be covered with, over its scan. fin: 1 upright profiled sheet, 2 lying sheet, 3 pebbledash, 4 weatherboard, 5 floor slabs that show, 6 half timber, 7 bands of blue brick, 8 brick diamonds, 9 flat panels, 10 glazed tiles, 11 hung clay tiles, 12 coloured panels under the windows
const FINISH = /* glsl */`
  float pl = mod(a5.z, 10.); if (pl > .6 && type != 5 && hg < pl + .2) { // a plinth: engineering brick on brick, dark paint on render
    float k = ed(hg - pl, px.y) * (1. - tm); bool bk = lay > -.5 && lay < 2.5; vec3 bb = bk ? vec3(.034, .035, .041) * (.7 + .6 * bh) * (1. + mo * .7) : tint * .3 * (.85 + .3 * fine); gC = mix(gC, bb, k); gR = mix(gR, bk ? .45 : .6, k); gC *= 1. - .45 * ln(hg - pl, .01, px.y); gN.y += .6 * ln(hg - pl + .03, .025, px.y); }
  if (type == 7) { // an old advertisement: gone where a brick has shed its face
    float ci = floor(vY.y + .5), pw = vY.z, wr = fract(pw), qx = mod(floor(ci / 3.), 4.), qy = floor(ci / 12.); int pa = int(pw), ch = int(mod(ci, 3.)); vec2 uv = vec2(U / L, 1. - V / fh); if (uv.y > 0. && uv.y < 1.) {
      vec2 k = vec2(.25 / L, -.25 / fh); vec3 m = textureGrad(uAds, (vec2(qx, qy) + clamp(uv, .01, .99)) * .25, gx * k, gy * k).rgb; float v = ch == 0 ? m.r : ch == 1 ? m.g : m.b, g = smoothstep(.12, .34, v), l = smoothstep(.62, .84, v), st2 = bh * .5 + vn(vec2(Uw * 1.3, vP.y) + seed * 7.) * .62; float a = g * smoothstep(wr - .2, wr + .16, st2) * (1. - mo * .4) * (.95 - wr * .35);
      vec3 pc = mix(AG[pa], AL[pa], l) * (.8 + .25 * fine) * (.86 + .28 * bh); gC = mix(gC, pc, a); } }
  if (vY.z > .01 && type != 7 && type != 5) { // ivy, up from the ground
    vec2 q = vec2(Uw, vP.y); float reach = vY.z * 13. * (.05 + vn(vec2(Uw * .24, seed * 9.)) * 1.3), cell = 13., m = reach - hg + (vn(q * 1.1) - .5) * 2.6 + (vn(q * 3.7) - .5) * 1.1; vec2 g = q * cell; g.x += .5 * mod(floor(g.y), 2.); vec2 o = vec2(h2(floor(g)), h2(floor(g) + 9.)), l = fract(g) - .5 - (o - .5) * .5; float nr = smoothstep(.09, .03, pm), leaf = 1. - smoothstep(.3, .56, abs(l.x) * .9 + abs(l.y + abs(l.x) * .4)), k = mix(smoothstep(-.25, .35, m), smoothstep(-.1, .1, m + (leaf - .62) * .7 + step(1.1, m) * .5), nr);
    vec3 gr = mix(vec3(.018, .04, .012), vec3(.075, .125, .03), mix(.45, leaf * (.45 + .55 * o.x), nr)) * (.45 + .5 * vn(q * .8 + 3.) + .65 * vn(q * .27)); gC = mix(gC, gr, k); gR = mix(gR, .55, k); gN = normalize(mix(gN, vec3((o - .5) * 1.1 * nr + l * .9 * nr, .8), k)); gA *= 1. - .35 * k * (1. - leaf); if (k > .5) hole = false; }
  if (fin > .5 && type != 5) {
    vec2 b2 = vec2(0.); float y1 = vP.y, ys = V - max(fl, 0.) * fh, cl = smoothstep(.1, .025, pm), hw = max(bay * .5, .8); vec3 k0 = gC;
    if (fin < 1.5) { float f = fract(U / .2), s = step(.1, f) * step(f, .22) - step(.55, f) * step(f, .67); b2.x = s * .75 * cl; gC *= 1. - .2 * cl * step(.67, f) - .12 * ln(fract(U) - .5, .006, px.x); gC *= 1. - .25 * smoothstep(.6, 1., drip) * smoothstep(5., 0., hg); gR = .48; gN = vec3(0., 0., 1.); SHEETS }
    else if (fin < 2.5) { float f = fract(y1 / .18), s = step(.08, f) * step(f, .22) - step(.6, f) * step(f, .74); b2.y = s * .7 * cl; gC *= 1. - .22 * cl * step(.74, f); gC *= 1. - .35 * ln(fract(U / 6.) - .5, .0015, px.x / 6.); gR = .45; gN = vec3(0., 0., 1.); SHEETS }
    else if (fin < 3.5) { vec2 q = vec2(U, y1) * 62.; float a = h2(floor(q)), n1 = smoothstep(.03, .008, pm); gC *= mix(1., .72 + .56 * a, n1); gC = mix(gC, gC * vec3(.8, .66, .5) * 1.1, n1 * step(.8, h2(floor(q) + 7.))); b2 = (vec2(h2(floor(q) + 3.), h2(floor(q) + 11.)) - .5) * 1.1 * n1; gC *= 1. - .2 * smoothstep(.55, .9, big); }
    else if (fin < 4.5) { float r = y1 / .15, f = fract(r); gC *= (.86 + .24 * h2(vec2(floor(r), floor(U / 3.3 + floor(r) * .37)))) * (1. - .55 * ln(f - .06, .05, px.y / .15)); b2.y = -.18 * cl; gR = .7; }
    else if (fin < 5.5) { float k = ed(ys - .24, px.y); gC = mix(gC, trim * (.8 + .3 * fine) * (1. - .3 * drip), k); b2.y = ln(ys - .24, .012, px.y); gA *= 1. - .25 * ed(abs(ys - fh + .06) - .06, px.y); float w = ln(mod(U - mg, max(bay * 2., 4.)) - .11, .11, px.x) * step(.01, bay); gC = mix(gC, trim * (.78 + .3 * fine), w); }
    else if (fin < 6.5) {
      float m = floor(seed * 3.), c = 1e3, w = .075, yy = ys / fh, dr = V > fh * nS ? 1. : 0.; vec2 q = vec2(U, ys); float st = m < .5 ? .42 : m < 1.5 ? .95 : .6, cx = (fract(U / st) - .5) * st; c = min(c, abs(cx) - w * (m < .5 ? 1. : .9)); c = min(c, abs(ys - .1) - .1); c = min(c, abs(ys - fh * .4) - .07); c = min(c, abs(ys - fh + .05) - .07);
      if (m > .5 && m < 1.5) { float s = mod(floor(U / st), 2.) < .5 ? 1. : -1., hh = ys < fh * .4 ? fh * .2 : fh * .7, yy2 = (ys - hh) / (ys < fh * .4 ? .2 * fh : .3 * fh), a = abs(cx * s / (st * .5) - yy2) * st * .3; if (ys < fh * .4 || h2(vec2(floor(U / st), 3.)) < .4) c = min(c, a - .055); }
      float k = ed(c, pm); vec3 wood = pcol * (.7 + .5 * vn(vec2(U * 9., y1 * 9.)) + .3 * fine); gC = mix(gC * (.93 + .1 * fine), wood, k); gC *= 1. - .3 * smoothstep(.05, 0., c) * (1. - k) * cl; gR = mix(gR, .72, k); gN = mix(gN, vec3(0., 0., 1.), k); }
    else if (fin < 7.5) { float c = floor(y1 / .075), m = mod(c, 13.), k = m < 2. || m > 3.5 && m < 4.5 ? 1. : 0.; gC = mix(gC, pcol * (.7 + 1.1 * dot(gC, vec3(.4))), k * (1. - tm) * .9); }
    else if (fin < 8.5) { vec2 q = floor(vec2(U / .1125, y1 / .075)); float a = mod(abs(mod(q.x, 20.) - 10.) + abs(mod(q.y, 20.) - 10.), 10.); gC = mix(gC, pcol * (.7 + dot(gC, vec3(.4))), step(a, .9) * (1. - tm) * .85); }
    else if (fin < 9.5) { vec2 g = vec2(U / 1.2, ys / (fh * .5)); vec2 i2 = floor(g); float h = h2(i2 + floor(V / fh) * 7. + seed * 50.); gC = mix(gC, pcol, step(h2(vec2(floor((U - mg) / max(bay * .5, 1.2)), seed * 90.)), .22)); gC *= .93 + .12 * h2(i2 + 3. + seed * 9.); gC *= 1. - .6 * max(ln(fract(g.x + .5) - .5, .005, px.x / 1.2), ln(fract(g.y + .5) - .5, .007, px.y / (fh * .5))); gR = .42; gN = vec3((h - .5) * .012, 0., 1.); }
    else if (fin < 10.5) { vec2 g = vec2(U / .3, y1 / .2); float h = h2(floor(g)); float ex = abs(fract((U - mg) / max(bay, 1.)) - .5); gC = mix(gC, pcol, step(.42, ex) * step(.01, bay) + step(fh * nS - .1, V) * step(V, fh * nS + .15)); gC *= .93 + .12 * h; gC *= 1. - .3 * max(ln(fract(g.x + .5) - .5, .008, px.x / .3), ln(fract(g.y + .5) - .5, .01, px.y / .2)); gR = .22; gN = normalize(vec3((h - .5) * .02, (h2(floor(g) + 5.) - .5) * .02, 1.)); }
    else if (fin < 11.5) { float r = floor(y1 / .1), h = h2(vec2(floor(U / .165 + mod(r, 2.) * .5), r)); gC = mix(gC, pcol * (.62 + .7 * h) * (.8 + .3 * fine), 1. - tm); float f = fract(y1 / .1); gC *= 1. - (1. - tm) * (.6 * ln(f - .06, .08, px.y / .1) + .35 * ln(fract(U / .165 + mod(r, 2.) * .5) - .5, .02, px.x / .165) * cl); b2.y = -.2 * cl; }
    else if (bay > .01) { float k = ed(abs(x) - bay * .5 + .2, px.x) * ed(ys - H.y, px.y) * ed(.3 - ys, px.y); if (V > fh * nS) k = 0.; gC = mix(gC, pcol * (.88 + .16 * h2(vec2(bi, fl))) * (1. - .2 * drip), k); gR = mix(gR, .4, k); gN = mix(gN, vec3(0., 0., 1.), k); gC *= 1. - .5 * ln(abs(x), .006, px.x) * k; }
    gC = mix(gC, k0, hole ? min(tm, 1.) * step(fin, 11.5) * step(fin, 8.5) * step(5.5, fin) : 0.); gN = normalize(gN + vec3(b2, 0.));
  }
  if (!hole) return;

  // ---- the hole`;
const SHEETS = `if (bay < .01) { float bs = floor(h1(seed * 91.) * 7.), up = fh * max(nS, 1.) - V, k = bs < 1. ? ed(up - 1.3, px.y) : bs < 2. ? max(ed(abs(up - 1.9) - .22, px.y), ed(abs(up - 2.6) - .1, px.y)) : bs < 3. ? ed(-(up - fh * .5), px.y) : bs < 4. ? step(.72, h2(vec2(floor(Uw / 6.), seed * 90.))) : bs < 5. ? ed(up - .55, px.y) : 0.; k *= step(0., up) ; gC = mix(gC, pcol * (gC / max(tint, vec3(.03))), k); gC *= 1. - .4 * ln((fract(Uw / 6.) - .5) * 6., .02, px.x); gC = mix(gC, vec3(.2, .13, .08), .35 * smoothstep(.62, .95, vn(vec2(Uw * 1.7, vP.y * .4))) * smoothstep(1.4, .1, hg)); }`;
/** The wall shader of the centre with suburban coverings, pointed arches and our own window displays. */
export function wallPaint(ctx, scans, rows, show, pics, ads, errors) {
  const m = wallMaterial(ctx, scans, rows.t, show, pics), before = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    before(s); place(s); s.uniforms.uAds = { value: ads }; let f = s.fragmentShader; const swap = (a, b) => { if (!f.includes(a)) { errors?.push('big walls: facade.js no longer has: ' + a.slice(0, 60)); return; } f = f.replace(a, () => b); };
    swap('#define DT(i) texelFetch(uD, ivec2(i, row), 0)', '#define DT(i) texelFetch(uD, ivec2(i + (row & 3) * 8, row >> 2), 0)');
    swap('lay = a0.w, size = a1.w', 'fin = floor(max(a0.w, 0.) / 16.), lay = a0.w < 0. || mod(a0.w, 16.) > 14.5 ? -1. : mod(a0.w, 16.), size = a1.w');
    swap('if (sk < .5) { float a = ed(abs(sd', 'if (sk > 8.5) { } else if (sk < .5) { float a = ed(abs(sd');
    // our own bricks in place of the scans, streaks only here and there, and walls that carry an advertisement (7) or windows of which many are blocked (8)
    swap('void build() {', BRICKS + 'uniform sampler2D uAds; const vec3 AG[8] = vec3[8](vec3(.62, .56, .42), vec3(.1, .17, .3), vec3(.05, .13, .09), vec3(.26, .05, .04), vec3(.035, .035, .04), vec3(.5, .33, .1), vec3(.55, .54, .5), vec3(.22, .36, .42)), AL[8] = vec3[8](vec3(.04, .05, .1), vec3(.72, .7, .62), vec3(.7, .64, .42), vec3(.72, .6, .3), vec3(.7, .69, .64), vec3(.3, .03, .03), vec3(.05, .05, .055), vec3(.75, .7, .55));\nvoid build() {');
    swap('int type = int(vX.w + .5) & 15, row', 'int typ0 = int(vX.w + .5) & 15, type = typ0 == 8 ? 1 : typ0, row');
    swap('if (lay > -.5) { c = scan(lay, vec2(U + seed * 13., vP.y), gx, gy, size, nn);', 'float mo = 0., bh = .5, Uw = dot(vP, T); if (lay > -.5 && lay < 2.5) c = bricks(vec2(Uw, vP.y), gx, gy, int(lay + .5), nn, mo, bh); else if (lay > -.5) { c = scan(lay, vec2(U + seed * 13., vP.y), gx, gy, size, nn);');
    swap('c *= tint; c = mix(c, trim', 'if (lay > -.5 && lay < 2.5) { c = laid(c, tint, int(lay + .5), mo); float r = h2(floor(vec2(Uw / 1.8, vP.y / 1.05) + seed * 7.)); c *= r > .955 ? vec3(1.16, 1.08, 1.) : r < .03 ? vec3(.84, .86, .9) : vec3(1.); } else c *= tint; c = mix(c, trim');
    swap('float drip = vn(vec2(U * 5.3, vP.y * .32) + seed * 11.);', 'float drip = vn(vec2(Uw * 3.1, vP.y * .3) + seed * 11.) * smoothstep(.45, .85, vn(vec2(Uw * .31, vP.y * .07) + seed * 5.));');
    swap('float big = vn(vec2(U, vP.y) * .23 + seed * 91.), mid = vn(vec2(U * 1.9, vP.y * .55) + seed * 37.)', 'float U0 = dot(vP, T), big = vn(vec2(U0, vP.y) * .23 + seed * 91.), mid = vn(vec2(U0 * 1.1, vP.y * .7) + seed * 37.)');
    swap('  vec3 rn; float t = trace(p, e, H, dep, rn);', `  if (typ0 == 8) { float hk = h1(hb * 97.3 + rs), lim = .3 + .55 * h1(rs * 17.3); if (hk < lim) { // somebody saved on window tax, or on windows
    vec3 f; vec2 n2 = vec2(0.); if (hk < lim * .66) { float m2, b2; f = bricks(vec2(Uw + .07, vP.y + .03), gx, gy, 0, n2, m2, b2); f = laid(f, a0.rgb * mix(vec3(.74, .78, .86), vec3(1.3, 1.16, 1.), h1(hb * 31.7)), 0, m2); } else if (hk < lim * .84) f = vec3(.5, .47, .42) * (.8 + .25 * fine); else { f = vec3(.3, .21, .13) * (.6 + .7 * vn(vec2(p.x * 30., p.y * 1.3))) * (1. - .5 * ln(fract(p.x / .6 + .5) - .5, .012, px.x / .6)); }
    float lit2 = sunny ? ed(sdH(p + st * .07, H), pm + .01) : 1.; gC = mix(gC, f * (1. - .35 * smoothstep(.07, .0, -sd)), cov); gN = normalize(mix(gN, vec3(n2 * .85, 1.), cov)); gS = mix(gS, lit2, cov); return; } }
  vec3 rn; float t = trace(p, e, H, dep, rn);`);
    // curtains: no two flats bought theirs in the same shop
    swap('if (content == 0 && hs1 < blind) {', 'if (content == 0 && type == 1 && a5.z > 9.) { float hq = h1(id * 411. + 3.); if (hq < .5) bc = (hq < .1 ? vec3(.3, .1, .08) : hq < .17 ? vec3(.09, .15, .24) : hq < .24 ? vec3(.14, .2, .12) : hq < .32 ? vec3(.45, .32, .14) : hq < .4 ? vec3(.3, .27, .24) : vec3(.55, .42, .4)) * (.7 + .5 * hs3); blind = max(blind, .58); }\n      if (content == 0 && hs1 < blind) {');
    // a rise higher than half the width is a pointed arch
    swap('float d = max(abs(p.x) - H.x, H.y - p.y);', 'float d = max(abs(p.x) - H.x, H.y - p.y); if (H.w > H.x * 1.05) { float ys = H.z - H.w, R = (H.x * H.x + H.w * H.w) / (2. * H.x); return p.y > ys ? max(d, length(vec2(abs(p.x) + R - H.x, p.y - ys)) - R) : d; }');
    swap('else if (H.w > .01) { float R = (H.x * H.x', 'else if (H.w > H.x * 1.05) { float a = 0., b = t; vec2 q = p + e * t; if (q.y > H.z - H.w && sdH(q, H) > 0.) { for (int i = 0; i < 7; i++) { float c = (a + b) * .5; if (sdH(p + e * c, H) > 0.) b = c; else a = c; } t = a; q = p + e * t; n = normalize(vec3(-sign(q.x) * .8, -.6, 0.)); } }\n  else if (H.w > .01) { float R = (H.x * H.x');
    swap('if (a1.w < 14.5 &&', 'if (a1.w < 31.5 &&'); swap('1. - v)) / 4., gx / vec2(16., -8.2), gy / vec2(16., -8.2))', '1. - v)) / vec2(4., 8.), gx / vec2(16., -16.4), gy / vec2(16., -16.4))');
    swap('if (!hole) return;\n\n  // ---- the hole', FINISH.trimStart().replaceAll('SHEETS', SHEETS)); s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'north-big-wall7'; const plain = plainWalls(ctx.phone); delete m.userData.light; return standIn(m, (f, cut) => { f = plain(f, cut); return ctx.phone ? f : cut(f, FINISH.trimStart().slice(0, 40), '  if (!hole) return;\n\n  // ---- the hole'); });
}

/** Trim codes: 0-6 a wall scan at its true size, 7 stone, 11 striped cloth, 12 cloth, 13 gloss paint, 14 metal, 15 felt, 16 lead, 17 matt panel, 20 lettering, 21 pictures of the centre, 22 lamp,
 *  23 plain clay tiles, 24 concrete tiles, 26 corrugated sheet, 27 standing seams, 28 old timber, 29 glazed tiles, 30 render, 31 our own pictures, 32 dark glass, 33 plastic light box, 34 weatherboard */
export function trimPaint(ctx, scans, sign, art, pics) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, shadowSide: THREE.DoubleSide }), uni = { ...commonUniforms(ctx, scans), uSign: { value: sign }, uArt: { value: art }, uPics: { value: pics } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni); s.vertexShader = 'attribute vec4 aC, aD; attribute vec3 aU; varying vec3 vP, vNw, vU; flat varying vec4 vC, vD;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNw = normal; vU = aU; vC = aC; vD = aD;');
    s.fragmentShader = COMMON + BRICKS + `varying vec3 vP, vNw, vU; flat varying vec4 vC, vD; uniform sampler2D uSign, uArt, uPics;
float ln(float d, float w, float p) { return min(clamp(.5 - (abs(d) - w) / p, 0., 1.), min(1., 2. * w / p)); }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 N = normalize(vNw), T = abs(N.y) > .98 ? vec3(1., 0., 0.) : normalize(vec3(N.z, 0., -N.x)), B = cross(N, T); vec2 q = vec2(dot(vP, T), dot(vP, B)), gx = dFdx(q), gy = dFdy(q), nn = vec2(0.), px = max(abs(gx) + abs(gy), vec2(.0008)); int code = int(vC.a * 255. + .5), ch = int(vD.a * 255. + .5); vec3 c = pow(vC.rgb, vec3(2.2)), c2 = pow(vD.rgb, vec3(2.2)), gGlow = vec3(0.); float gR = .85, gM = 0., gS = 1.;
        float mid = vn(q * vec2(1.7, .6) + 5.), low = vn(q * .21 + 3.), fine = grain(q, gx, gy), pm = max(px.x, px.y);
        if (code < 3) { float mo, bh; vec3 f = bricks(q, gx, gy, code, nn, mo, bh); c = laid(f, c, code, mo) * mix(.8, 1.06, mid); }
        else if (code < 7) { float sz = code == 0 ? 1.05 : code == 1 ? .9 : code == 2 ? 2.925 : code == 3 ? 2. : code == 6 ? 5.6 : 2.5; c *= scan(float(code), q, gx, gy, sz, nn) * mix(.72, 1.08, mid); if (code == 6) { gR = .6; c = mix(c, vec3(.17, .18, .1) * (.6 + fine), smoothstep(.55, .85, low) * .4 * vn(q * 7.)); } }
        else if (code == 7) { c *= (.86 + .2 * fine) * mix(.7, 1.05, mid); if (N.y < -.5) c *= .75; }
        else if (code == 11) { float f = fract(vU.x), e = clamp(fwidth(vU.x), .001, .5); c = mix(c, c2, smoothstep(.5 - e, .5 + e, abs(f - .5) * 2.)) * (.88 + .12 * fine) * (.86 + .2 * mid); gR = .95; }
        else if (code == 12) { c *= (.92 + .1 * fine) * (.86 + .18 * mid); gR = .95; }
        else if (code == 13) { gR = .34; c *= .92 + .12 * mid; }
        else if (code == 14) { gR = .38; gM = .75; }
        else if (code == 15) { // felt in strips, patched, with puddles and moss
          float w = max(fwidth(q.x), fwidth(q.y)), pale = smoothstep(.12, .2, c.r), nr = 1. - smoothstep(.12, .5, w), a = pale > .5 ? 1.9 : 1.02; vec2 r = pale > .5 ? q.yx : q; float n = floor(r.x / a), f = abs(fract(r.x / a) - .5) * a, e = fract(sin(n * 91.7) * 4375.5), lap = abs(fract(r.y / 8. + e) - .5) * 8., seam = (1. - smoothstep(.02, .05 + w, min(a * .5 - f, 4. - lap))) * nr, lo = vn(q * .11 + 7.) * .65 + vn(q * .43) * .35, pond = smoothstep(.56, .74, lo + (fine - .5) * .06), rim = smoothstep(.46, .56, lo) - pond;
          vec2 p = floor(q / 3.7), g = abs(fract(q / 3.7) - .5); float pt = step(.86, h2(p)) * step(max(g.x, g.y * 1.4), .33); c *= (.8 + .22 * mix(.5, e, nr)) * (.84 + .32 * fine) * mix(1., .78, pond) * mix(1.02, .8, vn(q * .035)); c = mix(c, c * vec3(1.12, 1.16, .84), max(rim, 0.) * .3); c = mix(c, vec3(dot(c, vec3(.333))) * mix(1.5, .7, pale), pt * .55); c *= 1. - .34 * seam; gR = mix(.96, .5, pond * .6); }
        else if (code == 16) { c *= mix(.75, 1.1, mid); float r = abs(fract(q.x / .6) - .5); c *= 1. - .3 * smoothstep(.04, .0, r); gR = .55; }
        else if (code == 17) { c *= mix(.86, 1.04, mid); gR = .6; }
        else if (code == 20) { vec3 m = texture2D(uSign, vU.xy).rgb; float k = ch == 0 ? m.r : ch == 1 ? m.g : m.b; c = mix(c * (.92 + .12 * mid), c2, k); gR = mix(.34, .5, k); gGlow = c2 * k * .04; }
        else if (code == 33) { vec3 m = texture2D(uSign, vU.xy).rgb; float k = ch == 0 ? m.r : ch == 1 ? m.g : m.b; c = mix(c, c2, k) * (.94 + .1 * mid); gR = .22; gGlow = c * .1; }
        else if (code == 21) { vec4 m = texture2D(uArt, vU.xy); vec3 w = vec3(1.); if (ch < 7) { w = scan(float(ch), q, gx, gy, ch == 0 ? 1.05 : ch == 1 ? .9 : ch == 2 ? 2.925 : 2.5, nn); c *= w; gR = .8; } else gR = .5; c = mix(c, m.rgb * mix(vec3(1.), w, .45), m.a * (ch < 7 ? .93 : 1.)) * (.9 + .12 * mid); }
        else if (code == 31) { vec4 m = texture2D(uPics, vU.xy); c = mix(c, m.rgb, m.a) * (.86 + .16 * mid); gR = .45; }
        else if (code == 22) { gGlow = c * 1.5; c *= .3; }
        else if (code == 23) { float r = floor(q.y / .1), cx = q.x / .165 + mod(r, 2.) * .5, h = h2(vec2(floor(cx), r)), nr = smoothstep(.09, .03, pm); c *= mix(1., .62 + .62 * h, mix(.35, 1., nr)) * (.85 + .25 * fine); c *= 1. - .5 * ln(fract(q.y / .1) - .05, .06, px.y / .1) - .3 * nr * ln(fract(cx) - .5, .02, px.x / .165); c = mix(c, vec3(.2, .19, .11) * (.6 + fine), smoothstep(.5, .8, low) * .5 * vn(q * 6.)); nn.y = -.12 * nr; }
        else if (code == 24) { float r = floor(q.y / .345), f = fract(q.x / .15), nr = smoothstep(.1, .03, pm), h = h2(vec2(floor(q.x / .3), r)); c *= (.86 + .2 * mix(.5, h, nr)) * (.86 + .22 * fine); nn.x = cos(f * 6.283) * .55 * nr; c *= 1. - .45 * ln(fract(q.y / .345) - .03, .035, px.y / .345); c *= mix(1., .84 + .16 * sin(f * 6.283), nr); c = mix(c, vec3(.18, .19, .1) * (.6 + fine), smoothstep(.45, .8, low) * .55 * vn(q * 5.)); }
        else if (code == 26) { float f = fract(q.x / .146), nr = smoothstep(.09, .025, pm); nn.x = cos(f * 6.283) * .7 * nr; c *= (.84 + .22 * fine) * mix(.72, 1.1, mid) * mix(1., .86 + .14 * sin(f * 6.283), nr); c *= 1. - .4 * ln(fract(q.y / 1.8) - .5, .008, px.y / 1.8); vec2 s = floor(vec2(q.x / 1.02, q.y / 1.8)); if (h2(s + 11.) < float(ch) / 255.) c = mix(c, vec3(.42, .44, .36), .8); c = mix(c, vec3(.21, .2, .12), smoothstep(.5, .85, vn(q * vec2(.9, .24))) * .45); gR = .8; }
        else if (code == 27) { float f = abs(fract(q.x / .4) - .5) * .4; float r = ln(f - .19, .014, px.x); c *= (1. - .35 * r) * mix(.88, 1.05, mid); nn.x = r * .6 * sign(fract(q.x / .4) - .5); gR = .5; vec2 s = vec2(floor(q.x / 1.2), 0.); if (h2(s + 5.) < float(ch) / 255.) c = mix(c, vec3(.5, .53, .54), .8); }
        else if (code == 28) { c *= (.7 + .5 * vn(q * vec2(9., 9.))) * (.8 + .4 * fine); gR = .8; }
        else if (code == 29) { vec2 g = q / vec2(.152, .076); g.x += mod(floor(g.y), 2.) * .5; float h = h2(floor(g)); c *= .82 + .3 * h; c = mix(c, c2, max(ln(fract(g.x) - .5, .5, px.x / .152) * 0., max(ln(abs(fract(g.x) - .5) - .5, .014, px.x / .152), ln(abs(fract(g.y) - .5) - .5, .028, px.y / .076))) * .8); gR = .16; nn = vec2(h - .5, h2(floor(g) + 5.) - .5) * .05; }
        else if (code == 30) { c *= (.88 + .16 * fine) * mix(.8, 1.05, mid) * (1. - .25 * smoothstep(.6, .9, vn(q * vec2(4., .3)))); gR = .93; }
        else if (code == 32) { gR = .07; c *= .8 + .3 * h2(floor(q / 1.2)); }
        else if (code == 34) { float r = q.y / .15; c *= (.84 + .26 * h2(vec2(floor(r), floor(q.x / 3.3)))) * (1. - .5 * ln(fract(r) - .06, .05, px.y / .15)); gR = .7; }
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(N + (T * nn.x + B * nn.y) * .8, 0.)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = gGlow;')
      .replace('#include <lights_fragment_begin>', SUNNY).replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse += material.diffuseContribution * vec3(1., .91, .79) * (.2 * (1. - N.y) + .16 * max(dot(-N, uSun), 0.) * step(abs(N.y), .5));');
    place(s);
  };
  m.customProgramCacheKey = () => 'north-big-trim3'; return m;
}
