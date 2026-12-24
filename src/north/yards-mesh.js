// The solid part of the gardens: walls, fences, hedges, paving, lawns. One material with a stack of drawn and scanned pictures, one BatchedMesh cut in pages of equal size, so a tile that leaves gives its pages to the next one.
import * as THREE from 'three';
import { cityLight } from '../world.js';
import { once, thinStack, breathe } from '../slim.js';
import { rnd, hash, mix } from './yards-plan.js';
import { N, LIST, LAYER, BARS } from './yards-pictures.js';
export { LAYER, BARS };
const { PI, sin, cos, floor, round, abs, min, max, hypot, ceil } = Math;

export const AVG = {};
async function pictures(ctx) {
  const scans = await Promise.all(LIST.map(async l => { if (!l[4]) return null; const t = await ctx.load(l[4] + '.c.webp'), b = await createImageBitmap(t.image); t.dispose(); return b; })), D = LIST.length;
  const A = new Uint8Array(N * N * 4 * D), B = new Uint8Array(N * N * D), of = 3; await Promise.all([0, 1, 2].map(k => new Promise((ok, no) => {
    const w = new Worker(new URL('./yards-pictures.js', import.meta.url), { type: 'module' }), mine = scans.map((b, i) => i % of === k ? b : null); w.onerror = e => no(new Error('yards-pictures: ' + e.message));
    w.onmessage = ({ data: [a, b, mean] }) => { for (let i = k, q = 0; i < D; i += of, q++) { const n = N * N; A.set(a.subarray(q * n * 4, (q + 1) * n * 4), i * n * 4); B.set(b.subarray(q * n, (q + 1) * n), i * n); } Object.assign(AVG, mean); w.terminate(); ok(); }; w.postMessage([mine, k, of], mine.filter(Boolean)); })));
  const tex = (a, n, col) => { const t = once(new THREE.DataArrayTexture(...thinStack(a, n, n, D), D)); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (col) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  await breathe(); const a = tex(A, N, true); await breathe(); return [a, tex(B, N / 2, false)];
}

export const NOISE = `float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }\n`;
/** keeps the canvas opaque although edges are done with sample coverage */
export const COVER = { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
/** leaves let the sun through */
export const LEAFLIGHT = (cond, amount) => `#include <lights_fragment_begin>
  if (${cond}) { vec3 L = directLight.direction; float wr = saturate((dot(normal, L) + .4) / 1.4) - saturate(dot(normal, L)), th = pow(saturate(dot(geometryViewDir, -L)), 2.); reflectedLight.directDiffuse *= .9; reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * diffuseColor.rgb * (wr * .75 + vec3(1.2, 1.2, .55) * (.1 + .7 * th) * ${amount}); }`;

export async function stuff(ctx) {
  const [tA, tB] = await pictures(ctx), m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...COVER, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });   // the offset keeps thin paving above the land far away, where depth is coarse
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tA: { value: tA }, tB: { value: tB } });
    s.vertexShader = 'attribute vec2 aU; attribute vec4 aM, aT; varying vec2 vU; varying vec4 vM, vT; varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU; vM = aM; vT = aT; vW = (modelMatrix * batchingMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = `varying vec2 vU; varying vec4 vM, vT; varying vec3 vW; uniform sampler2DArray tA, tB; vec4 tb; int kd;\n${NOISE}` + s.fragmentShader
      .replace('#include <map_fragment>', `kd = int(vM.y * 255. + .5); float lay = floor(vM.x * 255. + .5), hgt = vM.z * 2.55, dirt = vM.w; vec4 t = texture(tA, vec3(vU, lay)); tb = texture(tB, vec3(vU, lay));
        vec3 w = mod(vW, 512.); float n1 = n3(w * vec3(1.3, .6, 1.3)), n2 = n3(w * 5.3); vec3 c = t.rgb * vT.rgb * vT.rgb;
        if (kd == 0) { float low = exp(-hgt * 6.) * (.35 + n2), str = smoothstep(.45, .8, n3(w * vec3(7., .5, 7.))) * .4; c *= .84 + .3 * n1; c = mix(c, vec3(.075, .068, .05), clamp(dirt * (low * .75 + str * .5 + smoothstep(.55, .8, n1) * .25), 0., .8)); c = mix(c, vec3(.1, .125, .035), clamp(dirt * smoothstep(.56, .78, n3(w * 2.7 + 9.)) * (.2 + .6 * smoothstep(.5, .9, vNormal.y)), 0., .6)); }
        else if (kd == 1) { c *= .8 + .36 * n1 + .1 * (n2 - .5); c = mix(c, c * .42, dirt * smoothstep(.5, .85, n3(w * 1.9 + 4.))); float oil = smoothstep(.66, .8, n3(w * 1.15 + 31.)); c = mix(c, vec3(.018), oil * vT.a * .55); tb.b -= oil * vT.a * .35; }
        else if (kd == 5) { vec4 t2 = texture(tA, vec3(vU.yx * .43 + .37, lay)); c = mix(t.rgb, t2.rgb, .45) * vT.rgb * vT.rgb; float dry = smoothstep(.42, .85, n1 * .6 + n3(w * .55) * .5) * vT.a, bare = smoothstep(.72, .86, n3(w * 1.7 + 17.) * .75 + n2 * .25) * vT.a; c = mix(c, vec3(.3, .25, .11) * (.4 + 1.6 * t.g), dry * .75); c = mix(c, vec3(.12, .085, .055) * (.5 + t.g), bare); c *= .8 + .4 * n3(w * .8 + 3.); }
        else if (kd == 2) { c *= .8 + .42 * n1; c = mix(c, c * vec3(1.35, 1.12, .7), smoothstep(.55, .8, n3(w * 1.1 + 7.)) * dirt); }
        else { c *= .88 + .2 * n1; c = mix(c, vec3(.09, .1, .055), clamp(dirt * exp(-hgt * 5.) * (.25 + n2 * .7), 0., .7)); if (kd == 4) c = mix(c, c * .6, dirt * smoothstep(.55, .8, n3(w * vec3(5., .7, 5.)))); }
        diffuseColor = vec4(c, 1.);
        if (kd == 3) { float lod = log2(max(length(dFdx(vU)), length(dFdy(vU))) * 512. + .001), a = t.a; diffuseColor.a = mix(clamp((a - .5) / max(fwidth(a), .02) + .5, 0., 1.), a, smoothstep(.5, 2., lod)); if (diffuseColor.a < .05) discard; }`)
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.; vec3 normal = normalize(vNormal); if (kd == 3 && dot(normal, vViewPosition) < 0.) normal = -normal; vec3 nonPerturbedNormal = normal;
        { vec2 sl = (tb.xy - .502) * 2.; vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), a = cross(q1, normal), b = cross(normal, q0); vec2 s0 = dFdx(vU), s1 = dFdy(vU); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)); d = d == 0. ? 0. : inversesqrt(d); normal = normalize(normal + T * sl.x * d + B * sl.y * d); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(tb.b, .05, 1.);')
      .replace('#include <lights_fragment_begin>', LEAFLIGHT('kd == 2', 'smoothstep(.15, .6, tb.a)'))
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { float k = kd == 1 || kd == 5 ? 1. : mix(.55, 1., smoothstep(0., .4, vM.z * 2.55)); if (kd == 2) { k *= .3 + 1.15 * tb.a; reflectedLight.directDiffuse *= .35 + 1.1 * tb.a; } reflectedLight.indirectDiffuse *= k; reflectedLight.indirectSpecular *= kd == 2 ? k * .35 : k; }`);
  };
  m.customProgramCacheKey = () => 'yard'; cityLight(m, ctx.NW);
  const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = s => { s.uniforms.tA = { value: tA }; s.vertexShader = 'attribute vec2 aU; attribute vec4 aM; varying vec2 vU; varying vec4 vM;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU; vM = aM;'); s.fragmentShader = 'varying vec2 vU; varying vec4 vM; uniform sampler2DArray tA;\n' + s.fragmentShader.replace('#include <map_fragment>', 'if (int(vM.y * 255. + .5) == 3 && texture(tA, vec3(vU, floor(vM.x * 255. + .5))).a < .5) discard;'); }; d.customProgramCacheKey = () => 'yarddepth';
  return [m, d];
}

// ---- pages: pieces of mesh of one size, filled again and again
const PV = 640, PX = 1152;
const P = new Float32Array(PV * 3), Nn = new Int8Array(PV * 4), Uv = new Float32Array(PV * 2), Mt = new Uint8Array(PV * 4), Tt = new Uint8Array(PV * 4), Ix = new Uint16Array(PX), scratch = new THREE.BufferGeometry();
scratch.setAttribute('position', new THREE.BufferAttribute(P, 3)); scratch.setAttribute('normal', new THREE.BufferAttribute(Nn, 4, true)); scratch.setAttribute('aU', new THREE.BufferAttribute(Uv, 2)); scratch.setAttribute('aM', new THREE.BufferAttribute(Mt, 4, true)); scratch.setAttribute('aT', new THREE.BufferAttribute(Tt, 4, true)); scratch.setIndex(new THREE.BufferAttribute(Ix, 1)); scratch.boundingBox = new THREE.Box3(); scratch.boundingSphere = new THREE.Sphere();
let nv = 0, nx = 0, mL = 0, mK = 0, mD = 0, tR = 255, tG = 255, tB_ = 255, tA_ = 0, size = 1;
const M4 = new THREE.Matrix4(), sq = v => round(255 * Math.sqrt(v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)), SQ = new Uint8Array(256); for (let i = 0; i < 256; i++) SQ[i] = sq(i / 255);
export class Pages {
  constructor([mat, depth], cap = 1400) { this.cap = cap; this.mesh = new THREE.BatchedMesh(cap, cap * PV, cap * PX, mat); this.mesh.customDepthMaterial = depth; this.mesh.sortObjects = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false; this.free = []; this.made = 0; this.at = []; this.out = null; this.ox = this.oz = 0; }
  begin(x, y, z) { this.a = [x, y, z]; this.out = []; nv = nx = 0; }
  end() { this.flush(); const o = this.out; this.out = null; return o; }
  room(v, i) { if (nv + v > PV || nx + i > PX) this.flush(); }
  flush() {
    if (!nx) { nv = 0; return; } const b = scratch.boundingBox, lo = b.min.set(1e9, 1e9, 1e9), hi = b.max.set(-1e9, -1e9, -1e9); for (let i = 0; i < nv * 3; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < lo.x) lo.x = x; if (x > hi.x) hi.x = x; if (y < lo.y) lo.y = y; if (y > hi.y) hi.y = y; if (z < lo.z) lo.z = z; if (z > hi.z) hi.z = z; } b.getBoundingSphere(scratch.boundingSphere); scratch.index.count = nx;
    this.mesh.visible = true; let id = this.free.pop(); if (id === undefined) { if (this.made === this.cap) { this.cap = ceil(this.cap * 1.5); this.mesh.setInstanceCount(this.cap); this.mesh.setGeometrySize(this.cap * PV, this.cap * PX); } this.mesh.addInstance(this.mesh.addGeometry(scratch, PV, PX)); id = this.made++; } else { this.mesh.setGeometryAt(id, scratch); this.mesh.setVisibleAt(id, true); }
    this.at[id] = this.a; this.place(id); this.out.push(id); nv = nx = 0;
  }
  place(id) { const [x, y, z] = this.at[id]; this.mesh.setMatrixAt(id, M4.makeTranslation(x - this.ox, y, z - this.oz)); }
  drop(ids) { for (const id of ids) { this.mesh.setVisibleAt(id, false); this.at[id] = null; this.free.push(id); } }
  origin(x, z) { this.ox = x; this.oz = z; for (let i = 0; i < this.made; i++) if (this.at[i]) this.place(i); }

  // ---- the pencil
  use(layer, hex = 0xffffff, dirt = 0, extra = 0) { const L = LAYER[layer]; mL = L.i; mK = L.k; size = L.s; mD = min(255, dirt * 255) | 0; tR = SQ[hex >> 16 & 255]; tG = SQ[hex >> 8 & 255]; tB_ = SQ[hex & 255]; tA_ = min(255, extra * 255) | 0; return this; }
  v(x, y, z, a, b, c, u, w, h) { const i = nv++, j = i * 4; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; Nn[j] = a * 127; Nn[j + 1] = b * 127; Nn[j + 2] = c * 127; Uv[i * 2] = u; Uv[i * 2 + 1] = w; Mt[j] = mL; Mt[j + 1] = mK; Mt[j + 2] = h <= 0 ? 0 : h > 2.5 ? 250 : h * 100; Mt[j + 3] = mD; Tt[j] = tR; Tt[j + 1] = tG; Tt[j + 2] = tB_; Tt[j + 3] = tA_; return i; }
  q(a, b, c, d) { Ix[nx++] = a; Ix[nx++] = b; Ix[nx++] = c; Ix[nx++] = a; Ix[nx++] = c; Ix[nx++] = d; }
  /** a box: middle of its foot, length along (dx, dz), rise: how much the far end is higher. No bottom. */
  box(x, y, z, l, h, t, dx, dz, rise = 0, uo = 0, g = 0) {
    this.room(20, 30); const lx = dx * l / 2, lz = dz * l / 2, tx = -dz * t / 2, tz = dx * t / 2, r = rise / 2, s = 1 / size; for (const e of [1, -1]) { const X = x + tx * e, Z = z + tz * e, a = this.v(X - lx, y - r, Z - lz, -dz * e, 0, dx * e, uo, 0, g), b = this.v(X + lx, y + r, Z + lz, -dz * e, 0, dx * e, uo + l * s, 0, g), c = this.v(X + lx, y + h + r, Z + lz, -dz * e, 0, dx * e, uo + l * s, h * s, h + g), d = this.v(X - lx, y + h - r, Z - lz, -dz * e, 0, dx * e, uo, h * s, h + g); this.q(a, b, c, d); }
    for (const e of [1, -1]) { const X = x + lx * e, Z = z + lz * e, Y = y + r * e, a = this.v(X - tx, Y, Z - tz, dx * e, 0, dz * e, uo, 0, g), b = this.v(X + tx, Y, Z + tz, dx * e, 0, dz * e, uo + t * s, 0, g), c = this.v(X + tx, Y + h, Z + tz, dx * e, 0, dz * e, uo + t * s, h * s, h + g), d = this.v(X - tx, Y + h, Z - tz, dx * e, 0, dz * e, uo, h * s, h + g); this.q(a, b, c, d); }
    const a = this.v(x - lx - tx, y + h - r, z - lz - tz, 0, 1, 0, uo, 0, h + g), b = this.v(x + lx - tx, y + h + r, z + lz - tz, 0, 1, 0, uo + l * s, 0, h + g), c = this.v(x + lx + tx, y + h + r, z + lz + tz, 0, 1, 0, uo + l * s, t * s, h + g), d = this.v(x - lx + tx, y + h - r, z - lz + tz, 0, 1, 0, uo, t * s, h + g); this.q(a, b, c, d);
  }
  /** a low pyramid on a slab */
  lid(x, y, z, w, dx, dz, up, g) { this.box(x, y, z, w, .05, w, dx, dz, 0, .3, g); this.room(12, 12); const k = w / 2, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (dx * a - dz * b) * k, z + (dz * a + dx * b) * k]); if (up) for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], mx = (a[0] + b[0]) / 2 - x, mz = (a[1] + b[1]) / 2 - z, l = hypot(mx, mz) || 1, A = this.v(a[0], y + .05, a[1], mx / l * .5, .85, mz / l * .5, 0, 0, g), B = this.v(b[0], y + .05, b[1], mx / l * .5, .85, mz / l * .5, w / size, 0, g), C = this.v(x, y + .05 + up, z, mx / l * .5, .85, mz / l * .5, w / size / 2, w / size / 2, g); Ix[nx++] = A; Ix[nx++] = B; Ix[nx++] = C; } }
}

// ---- a run: a line on the ground cut in short pieces. X, Z the middle line, G the ground beside it, T the level it stands on (higher than G where a garden is held up)
const X = new Float32Array(64), Z = new Float32Array(64), G = new Float32Array(64), T = new Float32Array(64), S = new Float32Array(64), NX = new Float32Array(64), NZ = new Float32Array(64); let n = 0, u0 = 0, bend = 0, len = 0;
const normals = () => { len = 0; for (let i = 0; i < n; i++) { const a = max(i - 1, 0), b = min(i + 1, n - 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = hypot(dx, dz) || 1; NX[i] = -dz / l; NZ[i] = dx / l; if (i) len += hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); S[i] = len; } };
/** a strip along the run between two lines (sideways a, height y; onT: height counts from the level T, else from the ground), with a normal on each */
function strip(B, a0, y0, t0, a1, y1, t1, na0, ny0, na1, ny1, flat = false, one = 0, uv = null) {
  let i = 0; while (i < n - 1) { B.room(20, 54); const m = min(n - i, max(2, floor((PV - nv) / 2)), 1 + floor((PX - nx) / 6)); let o = -1; for (let j = 0; j < m; j++, i++) { const l0 = bend ? bend * y0 * sin(PI * S[i] / len) : 0, l1 = bend ? bend * y1 * sin(PI * S[i] / len) : 0, A = a0 + l0, C = a1 + l1, Y0 = (t0 ? T[i] : G[i]) + y0, Y1 = (t1 ? T[i] : G[i]) + y1, u = uv ? S[i] / len * uv[0] : (u0 + S[i]) / size, v0 = uv ? uv[1] : flat ? a0 / size : (Y0 - T[i]) / size, v1 = uv ? uv[2] : flat ? a1 / size : (Y1 - T[i]) / size, k = B.v(X[i] + NX[i] * A, Y0, Z[i] + NZ[i] * A, NX[i] * na0, ny0, NZ[i] * na0, u, v0, Y0 - G[i]); B.v(X[i] + NX[i] * C, Y1, Z[i] + NZ[i] * C, NX[i] * na1, ny1, NZ[i] * na1, u, v1, Y1 - G[i]); if (j) B.q(o, k, k + 1, o + 1); o = k; } if (i < n) i--; }
}
/** closes a run at its ends: a rectangle a0-a1 wide between two heights */
function ends(B, a0, a1, y0, t0, y1, w = 3) { for (const e of [0, 1]) if (w & 1 << e) { B.room(4, 6); const i = e ? n - 1 : 0, s = e ? 1 : -1, dx = NZ[i] * s, dz = -NX[i] * s, Y0 = (t0 ? T[i] : G[i]) + y0, Y1 = T[i] + y1, q = [[a0, Y0], [a1, Y0], [a1, Y1], [a0, Y1]].map(([a, y]) => B.v(X[i] + NX[i] * a, y, Z[i] + NZ[i] * a, dx, 0, dz, a / size, (y - T[i]) / size, y - G[i])); B.q(...q); } }
/** plain bar along the run */
function bar(B, a0, a1, y0, y1, t0 = 1) { strip(B, a1, y0, t0, a1, y1, 1, 1, 0, 1, 0); strip(B, a0, y0, t0, a0, y1, 1, -1, 0, -1, 0); strip(B, a0, y1, 1, a1, y1, 1, 0, 1, 0, 1, true); ends(B, a0, a1, y0, t0, y1); }
const tinted = (layer, hex, k = 1) => { const a = AVG[layer] || [1, 1, 1], f = (v, i) => min(255, round(v * a[i] * k)); return f(hex >> 16 & 255, 0) << 16 | f(hex >> 8 & 255, 1) << 8 | f(hex & 255, 2); };
function masonry(B, b, h) {
  const t = b.th / 2, [cl, ct] = b.cope, d = b.dirt; B.use(...b.brick, d); const top = b.top === 'soldier' ? h - .1025 : b.top === 'flat' ? h - .05 : b.top === 'half' ? h - .1 : h;
  strip(B, t, -.25, 0, t, top, 1, 1, 0, 1, 0); strip(B, -t, -.25, 0, -t, top, 1, -1, 0, -1, 0); ends(B, -t, t, -.25, 0, top);
  if (b.top === 'none') strip(B, -t, top, 1, t, top, 1, 0, 1, 0, 1, true);
  else if (b.top === 'flat') { B.use(cl, ct, d); const o = t + .035; strip(B, t, top, 1, o, top, 1, 0, -1, 0, -1, true); strip(B, -o, top, 1, -t, top, 1, 0, -1, 0, -1, true); bar(B, -o, o, top, h); }
  else if (b.top === 'half') { B.use(cl, ct, d * .6); const r = t + .02, m = 5; for (let i = 0; i < m; i++) { const p = PI * i / m, q = PI * (i + 1) / m; strip(B, cos(p) * r, top + sin(p) * .1, 1, cos(q) * r, top + sin(q) * .1, 1, cos(p), sin(p), cos(q), sin(q), true); } ends(B, -r * .8, r * .8, top, 1, h - .02); }
  else { B.use('soldier', tinted(...b.brick, 1.25), d); strip(B, t, top, 1, t, h, 1, 1, 0, 1, 0, false, 0); strip(B, -t, top, 1, -t, h, 1, -1, 0, -1, 0); strip(B, -t, h, 1, t, h, 1, 0, 1, 0, 1, true); ends(B, -t, t, top, 1, h); }
}
function pier(B, b, i, h, w = .328) { const dx = NZ[i], dz = -NX[i], g = G[i], y = T[i] - g; B.use(...b.brick, b.dirt); B.box(X[i], g - .25, Z[i], w, h + y + .25, w, dx, dz, 0, .11, -.25); B.use(b.top === 'soldier' || b.top === 'none' ? 'conc' : b.cope[0], b.top === 'soldier' || b.top === 'none' ? 0xcfcabf : b.cope[1], b.dirt); B.lid(X[i], T[i] + h, Z[i], w + .07, dx, dz, [0, .09, .16, .03][b.cap], h + y); }
/** clipped or not: a body of leaves with an uneven skin */
function hedge(B, b, h, th, side = 0) {
  const R = rnd(b.seed), w = b.wild ?? .3, amp = mix(.025, .11, w), K = 11; B.use(b.leaf, b.tint, .3 + .7 * (b.dirt || 0), 0); const u = R() * 5; let o = -1; const f1 = 1.7 + R(), f2 = 4.1 + R() * 2;
  for (let i = 0; i < n; i++) { if (nv + K * 2 + 1 > PV || nx + K * 9 > PX) { B.flush(); o = -1; if (i) i--; } const e = i === 0 || i === n - 1 ? .8 : 1, s = S[i] + b.seed % 97, H = h * (e < 1 ? .93 : 1) * (1 + w * .13 * sin(s * f1) + w * .07 * sin(s * f2)), t = th / 2 * e; let k = -1, run = 0, pA = 0, pY = 0;
    for (let j = 0; j < K; j++) { const p = j / (K - 1), a = PI * p, cx = cos(a), sy = sin(a), sx = Math.sign(cx) * min(1, abs(cx) ** .45), yy = p === 0 || p === 1 ? 0 : min(1, sy ** .42 * 1.0), d = amp * (sin(s * 5.1 + j * 2.3) * .6 + sin(s * 9.7 + j * 4.1) * .4), A = side + sx * (t + d) * (yy < .15 ? .86 : 1), Y = yy * H + (yy > .8 ? d * .7 : 0), na = abs(cx) > .25 ? sx : cx * .8, arc = run += j ? hypot(A - pA, Y - pY) : 0, ny = yy > .85 ? 1 - abs(cx) * .7 : .22, l = hypot(na, ny), q = B.v(X[i] + NX[i] * A, T[i] + Y - (yy ? 0 : .1), Z[i] + NZ[i] * A, NX[i] * na / l, ny / l, NZ[i] * na / l, (u + S[i]) / size, arc / size, Y); pA = A; pY = Y; if (!j) k = q; }
    if (o >= 0) for (let j = 0; j < K - 1; j++) B.q(o + j, k + j, k + j + 1, o + j + 1); if (i === 0 || i === n - 1) { const s2 = i ? 1 : -1, dx = NZ[i] * s2, dz = -NX[i] * s2, mx = X[i] + NX[i] * side + dx * .07, mz = Z[i] + NZ[i] * side + dz * .07, m = B.v(mx, T[i] + H * .5, mz, dx, .2, dz, (mz * dx - mx * dz) / size, (T[i] + H * .5) / size, H * .5); const rim = []; for (let j = 0; j < K; j++) { const c = (k + j) * 3; rim.push(B.v(P[c], P[c + 1], P[c + 2], dx, .2, dz, (P[c + 2] * dx - P[c] * dz) / size, P[c + 1] / size, P[c + 1] - T[i])); } for (let j = 0; j < K - 1; j++) { Ix[nx++] = m; Ix[nx++] = rim[j]; Ix[nx++] = rim[j + 1]; } } o = k; }
}
/** boards or bars in bays: [layer], bay length near `want`. Panels stand level and step down a hill, light fences follow it. Returns the bays for the solid bars near the eye */
function bays(B, b, y0, h, want, out, posts) {
  const m = max(1, round(len / want)), t = .025, R = rnd(b.seed), stepped = b.head === 'board' || b.head === 'lap', at = s => { let i = 0; while (i < n - 2 && S[i + 1] < s) i++; const k = (s - S[i]) / (S[i + 1] - S[i] || 1); return [mix(X[i], X[i + 1], k), mix(Z[i], Z[i + 1], k), mix(T[i], T[i + 1], k), mix(G[i], G[i + 1], k), i]; };
  for (let j = 0; j <= m; j++) { const p = at(len * j / m), i = p[4], dx = NZ[i], dz = -NX[i], hp = h + y0 + (stepped ? .06 : .04);
    if (posts) { const [l, c, w] = posts; B.use(l, c, b.dirt); let up = 0; if (stepped) for (const k of [j - 1, j]) if (k >= 0 && k < m) up = max(up, max(at(len * k / m)[2], at(len * (k + 1) / m)[2]) - p[2]); B.box(p[0], p[3] - .1, p[1], w, hp + .1 + p[2] - p[3] + up, w, dx, dz, 0, .2, -.1); }
    if (j === m) break; const q = at(len * (j + 1) / m), L = hypot(q[0] - p[0], q[1] - p[1]); if (L < .05) continue; const ex = (q[0] - p[0]) / L, ez = (q[1] - p[1]) / L, x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, a = p[2] + y0, c = q[2] + y0;
    if (stepped) { const y = max(a, c), lo = min(p[3], q[3]) - .1; B.use('conc', 0xc9c4b8, b.dirt); B.box(x, lo, z, L, y + .15 - lo, .05, ex, ez); const odd = R() < .1 ? .8 + R() * .5 : 1; B.use(b.head, tinted('white', b.tint, odd), b.dirt, 0); B.room(12, 18); const nX = -ez, nZ = ex, lean = b.lean * h * (j % 2 ? 1 : .6), H = h - .15; for (const e of [1, -1]) { const X0 = nX * t * e, Z0 = nZ * t * e, w = [B.v(p[0] + X0, y + .15, p[1] + Z0, nX * e, 0, nZ * e, 0, 0, .15), B.v(q[0] + X0, y + .15, q[1] + Z0, nX * e, 0, nZ * e, 1, 0, .15), B.v(q[0] + X0 + nX * lean, y + .15 + H, q[1] + Z0 + nZ * lean, nX * e, 0, nZ * e, 1, 1, h), B.v(p[0] + X0 + nX * lean, y + .15 + H, p[1] + Z0 + nZ * lean, nX * e, 0, nZ * e, 0, 1, h)]; B.q(...w); } B.use('wood', b.tint, b.dirt); B.box(x + nX * lean, y + .14 + H, z + nZ * lean, L, .035, .07, ex, ez, 0, 0, h); }
    else { B.use(b.head, b.tint, b.dirt); B.room(4, 6); const nX = -ez, nZ = ex, l = b.lean * h, tile = LAYER[b.head].s < 1, ur = tile ? L / LAYER[b.head].s : 1, vr = tile ? h / LAYER[b.head].s : 1; B.q(B.v(p[0], a, p[1], nX, 0, nZ, 0, 0, y0), B.v(q[0], c, q[1], nX, 0, nZ, ur, 0, y0), B.v(q[0] + nX * l, c + h, q[1] + nZ * l, nX, 0, nZ, ur, vr, h), B.v(p[0] + nX * l, a + h, p[1] + nZ * l, nX, 0, nZ, 0, vr, h)); if (BARS[b.head]) out.push([b.head, p[0], a, p[1], q[0], c, q[1], h, b.tint, l * nX, l * nZ]); } }
}
/** whatever stands along the run. Returns what the near view adds: bays of solid bars, pads of leaves, chains */
function build(B, b, near, { ragged = 0, piers = 3 } = {}) {
  let held = 0; for (let i = 0; i < n; i++) held = max(held, T[i] - G[i]); u0 = (b.seed % 100) / 13; bend = 0; const wall = b.top || b.t === 'screen'; if (len < .1) return;
  if (held > .07 && !wall) { const t = b.th || .1; B.use(...b.base, b.dirt); strip(B, .11, -.25, 0, .11, .02, 1, 1, 0, 1, 0); strip(B, -.11, -.25, 0, -.11, .02, 1, -1, 0, -1, 0); ends(B, -.11, .11, -.25, 0, .02); B.use('conc', 0xcfcabf, b.dirt); bar(B, -.14, .14, .02, .07); }
  const pad = (h, th, side) => { for (let i = 0; i < n - 1; i++) near.push(['pad', X[i] + NX[i] * side, T[i], Z[i] + NZ[i] * side, X[i + 1] + NX[i + 1] * side, T[i + 1], Z[i + 1] + NZ[i + 1] * side, h, b.hedge ? b.hedge.tint : b.tint, th, b.hedge ? b.hedge.leaf : b.leaf, b.hedge ? b.hedge.wild : b.wild]); for (const e of [0, 1]) { const i = e ? n - 1 : 0, s = e ? 1 : -1, d = .05, dx = NZ[i] * s * d, dz = -NX[i] * s * d, a = side - th / 2 * .8, c = side + th / 2 * .8, H = h * .93; near.push(['pad', X[i] + NX[i] * a - dx, T[i], Z[i] + NZ[i] * a - dz, X[i] + NX[i] * c - dx, T[i], Z[i] + NZ[i] * c - dz, H, b.hedge ? b.hedge.tint : b.tint, .16, b.hedge ? b.hedge.leaf : b.leaf, 0]); } };
  switch (b.t) {
    case 'none': case 'shrubs': if (b.edge && !held) { B.use('conc', 0xc4bfb3, .5); bar(B, -.03, .03, -.1, .07); } return;
    case 'privet': case 'laurel': case 'conifer': case 'box': hedge(B, b, b.h, b.th); pad(b.h, b.th, 0); return;
    case 'sleepers': B.use('wood', b.tint, .6); for (let i = 0; i < b.h / .2 - .5; i++) bar(B, -.05, .05, i * .2 - (i ? 0 : .1), i * .2 + .195); return;
    case 'panel': bays(B, b, .02, b.h, 1.83, near, b.post === 'conc' ? ['conc', 0xd4cfc3, .1] : ['wood', b.tint, .09]); return;
    case 'picket': bays(B, b, .06, b.h, 1, near, null); { const h = b.h * .92; B.use('wood', b.tint, b.dirt); const m = max(1, round(len / 1.8)); for (let j = 0; j <= m; j++) { const i = min(n - 1, round((n - 1) * j / m)); B.box(X[i] - NX[i] * .06, G[i] - .1, Z[i] - NZ[i] * .06, .08, h + .1 + T[i] - G[i], .08, NZ[i], -NX[i], 0, 0, -.1); } } return;
    case 'iron': case 'bow': bays(B, b, .03, b.h, 1, near, null); { B.use('white', b.tint, .3); const m = max(1, round(len / 2)); for (let j = 0; j <= m; j++) { const i = min(n - 1, round((n - 1) * j / m)); B.box(X[i], G[i] - .1, Z[i], .045, b.h + .12 + T[i] - G[i], .045, NZ[i], -NX[i], 0, 0, -.1); } } return;
    case 'chainlink': b.head = 'chainlink'; bays(B, b, .03, b.h, 2.6, near, ['conc', 0xcac5b9, .09]); return;
    case 'chains': { const m = max(1, round(len / 1.5)), l = b.post === 'wood' ? 'wood' : b.post === 'conc' ? 'conc' : 'white'; let last = null; for (let j = 0; j <= m; j++) { const s = len * j / m; let i = 0; while (i < n - 2 && S[i + 1] < s) i++; const k = (s - S[i]) / (S[i + 1] - S[i] || 1), x = mix(X[i], X[i + 1], k), z = mix(Z[i], Z[i + 1], k), y = mix(T[i], T[i + 1], k), a = [x, y, z]; B.use(l, l === 'white' ? 0xf0f0ea : l === 'wood' ? 0x8a6a48 : 0xd6d2c6, .6); B.box(x, y - .1, z, .09, b.h + .1, .09, NZ[i], -NX[i], 0, .1, -.1); if (j) near.push(['chain', ...last, ...a, b.h * .86, b.tint]); last = a; } return; }
    case 'ranch': { const m = max(1, round(len / 1.8)); B.use('wood', b.tint, b.dirt); for (let j = 0; j <= m; j++) { const i = min(n - 1, round((n - 1) * j / m)); B.box(X[i] - NX[i] * .05, G[i] - .1, Z[i] - NZ[i] * .05, .09, b.h + .15 + T[i] - G[i], .09, NZ[i], -NX[i], 0, 0, -.1); } for (let i = 0; i < b.n; i++) { const y = b.h * (i + .75) / b.n; bar(B, 0, .025, y - .07, y + .07); } return; }
    case 'screen': { const c = b.cope; B.use('screen', b.tint, b.dirt); const rows = round(b.h / .29), k = max(1, round(len / .29)) / 2; for (const e of [1, -1]) strip(B, .045 * e, .02, 1, .045 * e, b.h, 1, e, 0, e, 0, false, 0, [k, 0, rows / 2]); if (held > .05) { B.use(...b.brick, b.dirt); bar(B, -.06, .06, -.25, .02, 0); } B.use(...c, b.dirt); bar(B, -.08, .08, b.h, b.h + .05); break; }
    default: bend = b.lean / max(.4, b.h) * .5; masonry(B, b, b.h); bend = 0;
  }
  // what stands on or in the wall
  if (b.rail) { const f = { ...b, lean: 0 }; bays(B, f, b.h, b.rail, b.head === 'trellis' ? 1.8 : 1, near, b.head === 'trellis' ? ['wood', b.tint, .05] : null); }
  if (b.hedge) { const off = -(b.th + b.hedge.th) / 2 - .03; hedge(B, b.hedge, b.hedge.h, b.hedge.th, off); pad(b.hedge.h, b.hedge.th, off); }
  if (ragged) { const R = rnd(b.seed); for (const e of [0, 1]) if (ragged & 1 << e) { const i = e ? n - 1 : 0, dx = NZ[i] * (e ? 1 : -1), dz = -NX[i] * (e ? 1 : -1); B.use(...b.brick, .9); let h = b.h; for (let k = 0; k < 4 && h > .08; k++) { h -= .075 * (1 + floor(R() * 3)); if (h > .05) B.box(X[i] + dx * (.07 + k * .11), G[i] - .1, Z[i] + dz * (.07 + k * .11), .1125, h + .1, b.th, dx, dz, 0, .2, -.1); } } return; }
  if (b.pier) for (const e of [0, 1]) if (piers & 1 << e) pier(B, b, e ? n - 1 : 0, b.h + (b.rail ? b.rail + .02 : .08), b.t === 'screen' ? .24 : b.th < .2 ? .215 : .328);
  if (b.every && b.pier) for (let k = 1, m = floor(len / b.every); k < m; k++) pier(B, b, round((n - 1) * k / m), b.h + .02, .328);
}

// ---- a whole garden
const LIFT = { lawn: .07, soil: .05, bark: .06, gravel: .045 };
export function buildPlot(B, o) {
  const { L, c, s, w, f, q } = o, hw = w / 2, near = [], R = rnd(q.s + 11), px = (u, v) => u * c - v * s, pz = (u, v) => -u * s - v * c; B.begin(q.x, q.y, q.z);
  /** a run in the plot's own frame; out: which way is outside, to look for the ground there */
  const run = (a, b, d, e, ou, ov, step = 1.2) => { const l = hypot(d - a, e - b); n = min(60, max(2, ceil(l / step) + 1)); for (let i = 0; i < n; i++) { const t = i / (n - 1), u = mix(a, d, t), v = mix(b, e, t), top = L.top(max(-hw, min(hw, u)), max(0, v)), g = min(top, L.ground(u + ou * .1, v + ov * .1)); X[i] = px(u, v); Z[i] = pz(u, v); T[i] = top - g > .05 ? top : g; G[i] = g; } normals(); };
  // surfaces: grids that follow the levels, with a lip at the edges
  for (const r of o.rects) { const lift = r.top ?? LIFT[r.m] ?? .04, A = L.L && (r.v0 + r.v1) / 2 >= L.cut ? L.L : L.H, nu = min(48, max(1, ceil((r.u1 - r.u0) / 1.4))), nw = max(1, ceil((r.v1 - r.v0) / 1.2)), H = r.top ? 1 : 0; B.use(r.m === 'astro' ? 'lawn' : r.m, r.tint, r.m === 'lawn' || r.m === 'astro' ? 0 : .3 + .6 * (r.wear ?? o.wear), r.m === 'lawn' ? .15 + .85 * o.wear : r.oil || 0); const uo = (q.s % 17) * .31, rot = r.rot; const most = min(floor(PX / 6 / nu), floor(PV / (nu + 1)) - 1); for (let from = 0; from < nw; from += most) { const rows = min(most, nw - from); B.room((nu + 1) * (rows + 1), nu * rows * 6); const k = nv; for (let j = from; j <= from + rows; j++) for (let i = 0; i <= nu; i++) { const u = mix(r.u0, r.u1, i / nu), v = mix(r.v0, r.v1, j / nw); B.v(px(u, v), L.at(A, u, v) + lift, pz(u, v), 0, 1, 0, (rot ? v : u + uo) / size, (rot ? u + uo : v) / size, .5); } for (let j = 0; j < rows; j++) for (let i = 0; i < nu; i++) { const a = k + j * (nu + 1) + i; B.q(a, a + 1, a + nu + 2, a + nu + 1); } }
    const lip = (a, b, d, e, na, nb, m) => { B.room(m * 2 + 2, m * 6); let p = -1; for (let i = 0; i <= m; i++) { const u = mix(a, d, i / m), v = mix(b, e, i / m), y = L.at(A, u, v) + lift, X0 = px(u, v), Z0 = pz(u, v), nX = na * c - nb * s, nZ = -na * s - nb * c, h = B.v(X0, y, Z0, nX, 0, nZ, i * .7, .1, .1); B.v(X0, y - .1 - H * .3, Z0, nX, 0, nZ, i * .7, 0, 0); if (i) B.q(p, h, h + 1, p + 1); p = h; } };
    if (r.v0 < .3) lip(r.u0, r.v0, r.u1, r.v0, 0, -1, nu); if (lift > .045) { lip(r.u0, r.v0, r.u0, r.v1, -1, 0, nw); lip(r.u1, r.v0, r.u1, r.v1, 1, 0, nw); if (r.v1 < f - .1) lip(r.u0, r.v1, r.u1, r.v1, 0, 1, nu); }
    if (r.path && /slab|conc|tarmac|gravel/.test(r.m) && q.s % 3) { B.use('conc', 0xc6c1b5, .5); for (const u of [r.u0, r.u1]) { run(u, r.v0, u, r.v1, 0, 0); for (let i = 0; i < n; i++) T[i] = G[i] = L.top(u, mix(r.v0, r.v1, i / (n - 1)) - .002); bar(B, -.025, .025, -.05, .085); } } }
  for (const [u, v, r, t] of o.islands) { B.use('soil', t, .3); B.room(14, 36); const y = L.top(u, v) + .1, m = B.v(px(u, v), y + .03, pz(u, v), 0, 1, 0, 0, 0, .5); let p = -1; for (let i = 0; i <= 12; i++) { const a = i / 12 * 2 * PI, x = u + cos(a) * r, z = v + sin(a) * r, k = B.v(px(x, z), L.top(x, z) + .072, pz(x, z), 0, 1, 0, cos(a) * r / size, sin(a) * r / size, .5); if (i) { Ix[nx++] = m; Ix[nx++] = p; Ix[nx++] = k; } p = k; } }
  // the drive goes on across the pavement: a strip of other tarmac, where the kerb is dropped
  for (const [a, b, t] of o.opens) if (t === 'drive') { B.use(q.s & 1 ? 'tarmac' : 'conc', q.s & 1 ? 0x8f8f90 : 0xbdb8ac, .5); const m = max(1, ceil((b - a) / 1.4)); B.room(m * 2 + 2, m * 6); let p = -1; for (let i = 0; i <= m; i++) { const u = mix(a, b, i / m), k = B.v(px(u, 0), L.ground(u, 0) + .035, pz(u, 0), 0, 1, 0, u / size, 0, .5); B.v(px(u, -.9), L.ground(u, -.9) + .025, pz(u, -.9), 0, 1, 0, u / size, .9 / size, .5); if (i) B.q(p, k, k + 1, p + 1); p = k; } }
  // steps with a low wall on each side
  for (const t of o.steps) { const um = (t.u0 + t.u1) / 2, l = t.u1 - t.u0, dx = c, dz = -s, y0 = t.dir > 0 ? L.ground(um, 0) : L.upper(um, t.v0); for (let i = 0; i < t.n; i++) { const v = t.v0 + (i + .5) * t.tread, y = t.dir > 0 ? y0 + t.rise * (i + 1) : y0 - t.rise * (i + 1), g = min(L.ground(um, v), y) - .2; B.use(t.brick[0], t.brick[1], .5); B.box(px(um, v), g, pz(um, v), l, y - .05 - g, t.tread, dx, dz); B.use(t.m === 'tiles' || t.m === 'quarry' ? 'quarry' : 'conc', t.m === 'tiles' || t.m === 'quarry' ? 0xf0d8c8 : 0xd4cfc3, .35); B.box(px(um, v - .015), y - .05, pz(um, v - .015), l, .05 + (t.dir > 0 && i === t.n - 1 ? .04 : 0), t.tread + .03, dx, dz); }
    const D = t.n * t.tread; for (const u of [t.u0, t.u1]) { run(u, t.v0, u, t.v0 + D, 0, 0); for (let i = 0; i < n; i++) { const v = mix(t.v0, t.v0 + D, i / (n - 1)); T[i] = L.upper(u, t.dir > 0 ? v : L.cut); G[i] = min(L.ground(u, v), T[i]); } B.use(...t.brick, .6); bar(B, -.055, .055, -.25, .06, 0); B.use('conc', 0xcfcabf, .5); bar(B, -.08, .08, .06, .11); } }
  if (L.L) for (const [a, b] of [[-hw, ...o.steps.filter(t => t.dir < 0).map(t => t.u0)], [...o.steps.filter(t => t.dir < 0).map(t => t.u1), hw]].map(e => [e[0], e[e.length - 1]])) if (b - a > .1) { run(a, L.cut, b, L.cut, 0, 0); for (let i = 0; i < n; i++) { const u = mix(a, b, i / (n - 1)); T[i] = L.upper(u, L.cut); G[i] = min(T[i], L.at(L.L, u, L.cut)); } B.use(...o.home.brick, .6); bar(B, -.055, .055, -.2, .04, 0); B.use('conc', 0xcfcabf, .5); bar(B, -.08, .08, .04, .09); }
  // boundaries. Every run goes so that its outside (+a) is the street or the neighbour
  const b = o.front; for (const [a, d] of o.segs) { const gap = (u, e) => o.opens.some(([x, y, t]) => t === 'drive' && abs((e ? x : y) - u) < .05); const pl = a < -hw + .01, pr = d > hw - .01, own = o.sides.length > 1, in_ = b.pier && (b.top || b.t === 'screen') ? .17 : 0; run(a + (pl ? in_ : 0), 0, d - (pr && own ? in_ : 0), 0, 0, -1, /privet|laurel|conifer|box|hedgewall/.test(b.t) ? .5 : 1.2); build(B, b, near, { piers: pr && !own ? 1 : 3, ragged: b.ragged ? (gap(a, 0) ? 1 : 0) | (gap(d, 1) ? 2 : 0) : 0 }); }
  for (const d of o.sides) { const u = d.at * (hw - max(.06, (d.hedge ? d.th / 2 : (d.th || .1) / 2))), v0 = b.t === 'none' || b.t === 'shrubs' ? .15 : (b.hedge ? b.th / 2 : (b.th || .1) / 2) + .02; if (f - v0 < .3) continue; if (d.at < 0) run(u, f, u, v0, d.at, 0, /privet|laurel|conifer|box|hedgewall/.test(d.t) ? .55 : 1.4); else run(u, v0, u, f, d.at, 0, /privet|laurel|conifer|box|hedgewall/.test(d.t) ? .55 : 1.4); build(B, d, near, { piers: 0 }); }
  o.bays = near; return B.end();
}
export function buildLine(B, p, style, ground) {
  const near = [], x = p[0], z = p[1], y = ground(x, z), leafy = /privet|laurel|conifer/.test(style.t), step = leafy ? .5 : 1.4; B.begin(x, y, z);
  // a gentle bend is one run, a sharp corner begins a new one
  let i = 0; const last = p.length - 2; while (i < last) {
    let L = 0, k = i; do { L += hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); k += 2; if (k >= last) break; const ax = p[k] - p[k - 2], az = p[k + 1] - p[k - 1], bx = p[k + 2] - p[k], bz = p[k + 3] - p[k + 1]; if (ax * bx + az * bz < .92 * hypot(ax, az) * hypot(bx, bz)) break; } while (k - i < 40);
    const st = max(step, L / 36); n = 0; const add = (a, b) => { X[n] = a - x; Z[n] = b - z; G[n] = T[n] = ground(a, b) - y; n++; }; add(p[i], p[i + 1]); for (let e = i; e < k; e += 2) { const m = max(1, ceil(hypot(p[e + 2] - p[e], p[e + 3] - p[e + 1]) / st)); for (let j = 1; j <= m && n < 63; j++) add(mix(p[e], p[e + 2], j / m), mix(p[e + 1], p[e + 3], j / m)); }
    if (L > .15) { normals(); build(B, style, near); } i = k; }
  return [B.end(), near, y];
}
