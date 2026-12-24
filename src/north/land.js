// The wide country round the map, 10 x 14 km: rough land with typical houses, works, woods and towers on it. It is also what stands in for a tile until that has been loaded, and what the city centre looks like from a distance.
import * as THREE from 'three';
import { wrap } from './ground.js';
import { KERB } from '../world.js';
import { quick } from '../quick.js';
import { PHONE } from '../slim.js';
const T = 240, X0 = -720, Z0 = -600, BLEND = 120, REACH = 2300, HEM = 5, clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = t => t * t * (3 - 2 * t);
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** land.binz: heights and what covers the ground. Cover 9 (under a tile) is not known: it gets what lies next to it; 10 and more means a tile on cover - 10. */
export function readLand(buf) {
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), { x0, z0, cell, nx, nz } = h, at = 4 + n, row = nx + 1, count = row * (nz + 1);
  const H = Float32Array.from(new Uint16Array(buf.slice(at, at + count * 2)), v => v / 200 - 50), C = new Uint8Array(buf.slice(at + count * 2, at + count * 2 + nx * nz)); for (let i = 0; i < C.length; i++) if (C[i] >= 10) C[i] -= 10;
  let q = []; for (let i = 0; i < C.length; i++) if (C[i] !== 9) q.push(i); while (q.length) { const m = []; for (const k of q) { const a = k % nx, c = C[k] === 4 || C[k] === 3 ? 1 : C[k]; for (const [o, ok] of [[1, a < nx - 1], [-1, a > 0], [nx, k + nx < C.length], [-nx, k >= nx]]) if (ok && C[k + o] === 9) { C[k + o] = c; m.push(k + o); } } q = m; } for (let i = 0; i < C.length; i++) if (C[i] === 9) C[i] = 1;
  /** Height without regard to the tiles. */
  const raw = (x, z) => { const a = clamp((x - x0) / cell, 0, nx - 1e-4), b = clamp((z - z0) / cell, 0, nz - 1e-4), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * row + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + row] * (1 - u) + H[k + row + 1] * u) * v; };
  const cover = (x, z) => C[clamp((z - z0) / cell | 0, 0, nz - 1) * nx + clamp((x - x0) / cell | 0, 0, nx - 1)];
  return { ...h, C, raw, cover };
}

/** store: { solid(i, j): is that square a loaded tile or the centre?, tile(i, j): is there a tile in the data?, centre(i, j), ground(x, z) in loaded squares } */
export function country(ctx, L, store) {
  const group = new THREE.Group(), i0 = Math.ceil((L.x0 - X0) / T), j0 = Math.ceil((L.z0 - Z0) / T), i1 = Math.floor((L.x0 + L.nx * L.cell - X0) / T), j1 = Math.floor((L.z0 + L.nz * L.cell - Z0) / T), ni = i1 - i0, nj = j1 - j0; group.name = 'country';
  /** Height of the land outside the loaded tiles: bends to their edges, so that nothing has a step. */
  function height(x, z) {
    const h = L.raw(x, z), i = Math.floor((x - X0) / T), j = Math.floor((z - Z0) / T); let sum = 0, all = 0, near = BLEND;
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) { if (!store.solid(a, b)) continue; const px = clamp(x, X0 + a * T + .001, X0 + a * T + T - .001), pz = clamp(z, Z0 + b * T + .001, Z0 + b * T + T - .001), d = Math.hypot(x - px, z - pz); if (d >= BLEND) continue; const w = 1 / (d + .002) ** 2; sum += (store.ground(px, pz) - L.raw(px, pz)) * w; all += w; near = Math.min(near, d); }
    return all ? h + sum / all * (1 - smooth(near / BLEND)) : h;
  }

  // ---- the land itself, in squares the size of a tile: fine next to the map, coarse elsewhere
  const cells = new Map(), key = (i, j) => i * 4096 + j, FINE = 24, ROUGH = 6, border = (i, j) => { if (store.tile(i, j) || store.centre(i, j)) return false; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (store.tile(i + a, j + b) || store.centre(i + a, j + b)) return true; return false; };
  const around = n => { const o = []; for (let k = 0; k < n; k++) o.push([k, 0, k + 1, 0], [n, k, n, k + 1], [n - k, n, n - k - 1, n], [0, n - k, 0, n - k - 1]); return o; }, plan = n => { const W = n + 1, I = []; for (let q = 0; q < n; q++) for (let p = 0; p < n; p++) { const k = q * W + p; I.push(k, k + W, k + W + 1, k, k + W + 1, k + 1); } let v = W * W; for (const _ of around(n)) { I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); v += 4; } return { n, around: around(n), I, verts: W * W + n * 16 }; }, PLAN = { [FINE]: plan(FINE), [ROUGH]: plan(ROUGH) };
  const shape = (i, j, n) => {
    const { around, I, verts } = PLAN[n], x0 = X0 + i * T, z0 = Z0 + j * T, s = T / n, W = n + 1, P = new Float32Array(verts * 3), N = new Float32Array(verts * 3), e = Math.min(s, 20); let v = 0;
    for (let q = 0; q <= n; q++) for (let p = 0; p <= n; p++, v++) { const x = x0 + p * s, z = z0 + q * s, gx = (height(x + e, z) - height(x - e, z)) / (2 * e), gz = (height(x, z + e) - height(x, z - e)) / (2 * e), l = 1 / Math.hypot(gx, 1, gz); P.set([p * s, height(x, z) + KERB - .03, q * s], v * 3); N.set([-gx * l, l, -gz * l], v * 3); }
    for (const [a, b, c, d] of around) for (const [p, q, y] of [[a, b, 0], [c, d, 0], [a, b, HEM], [c, d, HEM]]) { const k = (q * W + p) * 3; P.set([P[k], P[k + 1] - y, P[k + 2]], v * 3); N.set([N[k], N[k + 1], N[k + 2]], v * 3); v++; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); return g;
  };
  let nv = 0, nx = 0; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const n = border(i, j) ? FINE : ROUGH; cells.set(key(i, j), { i, j, n, x: X0 + i * T, z: Z0 + j * T, hidden: false, stuff: null }); nv += PLAN[n].verts; nx += PLAN[n].I.length; }
  const colours = [[.105, .135, .05], [.112, .118, .078], [.16, .155, .145], [.045, .07, .026], [.035, .048, .045], [.15, .148, .14]], tint = new Uint8Array(L.nx * L.nz * 4); for (let k = 0; k < L.C.length; k++) { const c = colours[L.C[k]] ?? colours[1]; for (let q = 0; q < 3; q++) tint[k * 4 + q] = Math.sqrt(c[q]) * 255; tint[k * 4 + 3] = L.C[k] === 4 ? 255 : 0; }
  const tCover = new THREE.DataTexture(tint, L.nx, L.nz); tCover.magFilter = tCover.minFilter = THREE.LinearFilter; tCover.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ roughness: .95 }); mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tCover: { value: tCover }, cA: { value: ctx.mods.ground.maps.cA }, uLand: { value: new THREE.Vector4(L.x0, L.z0, L.nx * L.cell, L.nz * L.cell) }, uEyeL: { value: ctx.camera.position } });
    s.vertexShader = 'varying vec2 vL; varying vec2 vC; varying float vD; uniform vec4 uLand; uniform vec3 uEyeL;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec2 o = (modelMatrix * batchingMatrix)[3].xz; vL = position.xz + o - 2000. * floor(o / 2000. + .5); vC = (o + position.xz - uLand.xy) / uLand.zw; vD = distance(o + position.xz, uEyeL.xz); }`);
    s.fragmentShader = `varying vec2 vL; varying vec2 vC; varying float vD; uniform sampler2D tCover; uniform mediump sampler2DArray cA;
      float lh(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float ln(float k) { vec2 q = vL * k, i = floor(q), f = q - i; float n = floor(2000. * k + .5); vec2 a = i - n * floor(i / n + .5), b = i + 1.; b -= n * floor(b / n + .5); f = f * f * (3. - 2. * f); return mix(mix(lh(a), lh(vec2(b.x, a.y)), f.x), mix(lh(vec2(a.x, b.y)), lh(b), f.x), f.y); }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `float n1 = ln(.021), n2 = ln(.09), n3 = ln(.6); vec4 cov = texture2D(tCover, vC + (vec2(n2, ln(.083)) - .5) * .003); vec3 c = cov.rgb * cov.rgb; float wet = smoothstep(.5, .6, cov.a);
        vec3 turf = texture(cA, vec3(vL / 2.3, 3.)).rgb; float close = 1. - smoothstep(20., 110., vD);
        c *= .62 + .42 * n1 + .34 * n2; c = mix(c, c.g * vec3(.72, 1.12, .42), .55 * smoothstep(.42, .7, n2 + .2 * (n3 - .5))); c *= mix(1., .35 + 3.1 * turf.g + .3 * n3, close); diffuseColor.rgb = mix(c, vec3(.03, .042, .04), wet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.95, .12, wet);');
  }; mat.customProgramCacheKey = () => 'country';
  const land = quick(new THREE.BatchedMesh(cells.size, nv, nx, mat)); land.sortObjects = false; land.receiveShadow = true; land.frustumCulled = false; land.name = 'land'; const m4 = new THREE.Matrix4();
  for (const c of cells.values()) { const g = shape(c.i, c.j, c.n); c.id = land.addInstance(c.geo = land.addGeometry(g)); land.setMatrixAt(c.id, m4.makeTranslation(c.x, 0, c.z)); if (store.centre(c.i, c.j)) { c.centre = true; c.hidden = true; land.setVisibleAt(c.id, false); } } group.add(land);
  const reshape = (i, j) => { const c = cells.get(key(i, j)); if (!c) return; land.setGeometryAt(c.geo, shape(i, j, c.n)); c.stuff = null; };

  // ---- houses, sheds and blocks: one form, stretched; trees: lumps of leaves
  const RED = [[.23, .085, .05], [.26, .11, .07], [.19, .075, .05], [.31, .17, .11], [.42, .38, .31], [.27, .13, .085]], PALE = [[.4, .37, .32], [.33, .31, .29], [.36, .24, .18], [.46, .45, .43]], SLATE = .3, TILE = .72;
  /** The streets run the same way over a few hundred metres. */
  const lay = (x, z) => Math.sin(x * .0011 + 1.3) * 1.1 + Math.cos(z * .0013) * .9;
  function stuff(c) {
    const R = rng(c.i * 73856093 ^ c.j * 19349663), B = [], W = [], yaw = lay(c.x + 120, c.z + 120), co = Math.cos(yaw), si = Math.sin(yaw), ox = c.x + T / 2, oz = c.z + T / 2, pick = a => a[R() * a.length | 0];
    const free = (x, z) => x >= c.x && z >= c.z && x < c.x + T && z < c.z + T, put = (x, z, a, w, e, r, d, col, roof) => { const k = .8 + .4 * R(); B.push(x - c.x, height(x, z) + KERB, z - c.z, a, w, e, d, r, col[0] * k, col[1] * k, col[2] * k, roof * (.85 + .3 * R())); }, tree = (x, z, s) => { if (free(x, z)) { const k = .75 + .5 * R(), g = R(); W.push(x - c.x, height(x, z), z - c.z, R() * 6, s * (.38 + .1 * R()), s * .52, s * (.38 + .1 * R()), 0, (.045 + .035 * g) * k, (.085 + .02 * g) * k, .022 * k, 0); } };
    const spots = (du, dv, f) => { for (let v = -170 + dv / 2; v < 170; v += dv) for (let u = -170 + du / 2; u < 170; u += du) { const x = ox + u * co + v * si, z = oz + v * co - u * si; if (free(x, z)) f(x, z, L.cover(x, z), Math.round(v / dv)); } };
    const age = R(); let n = 0;
    spots(38, 34, (x, z, k, line) => { const flip = line & 1 ? Math.PI : 0, a = yaw + flip + (R() - .5) * .05;
      if (k === 1) { if (R() < .07) return; if (age < .4) put(x, z, a, 34 + 4 * R(), 5.6, 3, 8.6, pick(RED), SLATE); else for (const q of [-1, 1]) { const u = q * 9.6; put(x + u * co, z - u * si, a, 12.5 + 3 * R(), 5.2, 3.1, 8.8, pick(RED), TILE * (.6 + .4 * R())); } for (let q = 0; q < 2; q++) if (R() < .75) { const u = (R() - .5) * 34, w = 11 + 5 * R(); tree(x + u * co + w * si, z - u * si + w * co, 5 + 6 * R()); } }
      else if (k === 0 && R() < .14) tree(x + 20 * R(), z + 20 * R(), 7 + 7 * R()); });
    spots(62, 58, (x, z, k) => { if (k === 2 && R() < .85) put(x, z, yaw + (R() < .3 ? Math.PI / 2 : 0), 34 + 18 * R(), 6 + 4 * R(), R() < .5 ? 2.4 : 0, 26 + 18 * R(), R() < .4 ? pick(RED) : [.36, .38, .39], .9); });
    spots(36, 32, (x, z, k) => { if (k === 5 && R() < .86) put(x, z, yaw + (R() < .3 ? Math.PI / 2 : 0), 20 + 12 * R(), 8 + 11 * R() ** 2, R() < .35 ? 3 : 0, 13 + 10 * R(), R() < .6 ? pick(RED) : pick(PALE), .5); });
    spots(13, 13, (x, z, k) => { if (k === 3 && n++ < 330) tree(x + 6 * R(), z + 6 * R(), 12 + 7 * R()); });
    if (R() < .035 && [1, 5].includes(L.cover(ox, oz))) for (let q = 0, m = 2 + R() * 3 | 0, t = pick(PALE); q < m; q++) put(c.x + 40 + 160 * R(), c.z + 40 + 160 * R(), yaw, 21, 34 + 14 * R(), 0, 18, t, .6);
    return c.stuff = { b: new Float32Array(B), w: new Float32Array(W) };
  }
  const ATTR = [['iA', 4, 0], ['iB', 4, 4], ['iC', 4, 8]], pool = (geo, max, material) => { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const data = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 12), 12); data.setUsage(THREE.DynamicDrawUsage); for (const [n, s, o] of ATTR) g.setAttribute(n, new THREE.InterleavedBufferAttribute(data, s, o)); g.instanceCount = 0; const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.matrixAutoUpdate = false; group.add(m); return { m, g, data, max, n: 0 }; };
  // the form: a box whose top edge can rise to a ridge. aL: 0 foot, 1 eaves, 2 ridge; normals of the roof are worked out in the shader
  const form = () => { const P = [], N = [], I = [], q = (n, ...v) => { const k = P.length / 3; for (const p of v) { P.push(...p); N.push(...n); } for (let i = 2; i < v.length; i++) I.push(k, k + i - 1, k + i); }; q([0, 0, 1], [-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5]); q([0, 0, -1], [.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5]); q([1, 0, 0], [.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 2, 0], [.5, 1, .5]); q([-1, 0, 0], [-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 2, 0], [-.5, 1, -.5]); q([0, 1, 1], [-.5, 1, .5], [.5, 1, .5], [.5, 2, 0], [-.5, 2, 0]); q([0, 1, -1], [.5, 1, -.5], [-.5, 1, -.5], [-.5, 2, 0], [.5, 2, 0]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; };
  const WINDOWS = `float w1 = fwidth(vW.x) + 1e-4, w2 = fwidth(vW.y) + 1e-4; vec2 wf = vec2(abs(fract(vW.x / 3.1) - .5) * 3.1, abs(fract(vW.y / 2.75) - .52) * 2.75); float win = smoothstep(.72 + w1, .72 - w1, wf.x) * smoothstep(.68 + w2, .68 - w2, wf.y) * step(.1, vW.y); win = mix(win, .24, smoothstep(.5, 1.6, max(w1, w2)));`;
  const build = new THREE.MeshStandardMaterial({ roughness: .9 }), leaf = new THREE.MeshStandardMaterial({ roughness: 1 });
  build.onBeforeCompile = s => { s.vertexShader = 'attribute vec4 iA, iB, iC; varying vec3 vCol; varying vec3 vW;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `float cs = cos(iA.w), sn = sin(iA.w); vec3 n0 = normal; if (n0.y > .5) n0 = normalize(vec3(0., iB.z * .5, n0.z * iB.w + 1e-4)); vec3 objectNormal = vec3(n0.x * cs + n0.z * sn, n0.y, n0.z * cs - n0.x * sn);`)
      .replace('#include <begin_vertex>', `vec3 p0 = vec3(position.x * iB.x, position.y < .5 ? -3. : position.y < 1.5 ? iB.y : iB.y + iB.w, position.z * iB.z); vW = vec3(abs(normal.x) > .5 ? p0.z : p0.x, p0.y, normal.y); vCol = normal.y > .5 ? mix(vec3(.085, .09, .1), vec3(.2, .105, .07), smoothstep(.35, .5, iC.w)) * (.6 + iC.w * .7) : iC.rgb; vec3 transformed = iA.xyz + vec3(p0.x * cs + p0.z * sn, p0.y, p0.z * cs - p0.x * sn);`);
    s.fragmentShader = 'varying vec3 vCol; varying vec3 vW;\n' + s.fragmentShader.replace('#include <map_fragment>', `diffuseColor.rgb = vCol; if (vW.z < .5) { ${WINDOWS} diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.06, .07, .085), win * .85); }`); }; build.customProgramCacheKey = () => 'far houses';
  leaf.onBeforeCompile = s => { s.vertexShader = 'attribute vec4 iA, iB, iC; varying vec3 vCol;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', 'float cs = cos(iA.w), sn = sin(iA.w); vec3 objectNormal = normalize(vec3(normal.x * cs + normal.z * sn, normal.y + .25, normal.z * cs - normal.x * sn));').replace('#include <begin_vertex>', 'vec3 p0 = position * iB.xyz; vCol = iC.rgb * (.55 + .5 * smoothstep(-.8, .7, normal.y)); vec3 transformed = iA.xyz + vec3(p0.x * cs + p0.z * sn, p0.y, p0.z * cs - p0.x * sn);'); s.fragmentShader = 'varying vec3 vCol;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = vCol;'); }; leaf.customProgramCacheKey = () => 'far trees';
  const lump = detail => { const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position; g.deleteAttribute('uv'); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = .88 + .2 * Math.sin(x * 5.1 + y * 7.3) * Math.sin(z * 6.1 + x * 2); g.attributes.normal.setXYZ(i, x, y, z); P.setXYZ(i, x * k, y * k + 1.05, z * k); } return g; };
  const houses = pool(form(), 14000, build), rough = pool(lump(0), 16000, leaf), fine = pool(lump(PHONE ? 1 : 2), 1500, leaf); houses.m.name = 'far houses'; rough.m.name = 'far trees';

  // ---- the centre from outside: its real buildings as plain blocks, and the tall ones as shapes on the horizon
  const old = ctx.W, prisms = (list, k = 1) => {
    const P = [], N = [], C = [], U = [], I = [], TONE = { brick: [.25, .11, .07], stone: [.42, .37, .29], terracotta: [.33, .14, .085], concrete: [.34, .32, .29], glass: [.12, .16, .19], newbrick: [.29, .17, .115], carpark: [.33, .32, .3], discs: [.5, .55, .6], library: [.42, .36, .2], mirror: [.2, .24, .27], rotunda: [.55, .54, .5] };
    for (const b of list) { const tone = (TONE[b.style] ?? TONE.concrete).map(v => v * (.8 + .4 * b.r) * k), rings = []; let o = 0; for (const n of b.n) { const r = []; for (let i = 0; i < n; i++) r.push(new THREE.Vector2(b.p[(o + i) * 2], b.p[(o + i) * 2 + 1])); rings.push(r); o += n; }
      for (const r of rings) { let u = 0; for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length], l = a.distanceTo(c); if (l < .3) continue; const q = P.length / 3; P.push(a.x, b.y0 - 2, a.y, c.x, b.y0 - 2, c.y, c.x, b.y1, c.y, a.x, b.y1, a.y); const h = b.y1 - b.g; for (const [s, t] of [[0, -2], [l, -2], [l, h], [0, h]]) { N.push(-(c.y - a.y) / l, 0, (c.x - a.x) / l); C.push(...tone); U.push(u + s, t, 0); } I.push(q, q + 1, q + 2, q, q + 2, q + 3); u += l; } }
      const all = rings.flat(), q = P.length / 3; for (const p of all) { P.push(p.x, b.y1, p.y); N.push(0, 1, 0); C.push(.2 * k, .195 * k, .19 * k); U.push(0, 0, 1); } for (const f of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) I.push(f[0] + q, f[1] + q, f[2] + q); }
    const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', P], ['normal', N], ['tone', C], ['aW', U]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(I); return g; };
  const blocks = new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide }); blocks.onBeforeCompile = s => { s.vertexShader = 'attribute vec3 tone, aW; varying vec3 vCol; varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCol = tone; vW = aW;'); s.fragmentShader = 'varying vec3 vCol; varying vec3 vW;\n' + s.fragmentShader.replace('#include <map_fragment>', `diffuseColor.rgb = vCol; if (vW.z < .5) { ${WINDOWS} diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .085, .1), win * .8); }`); }; blocks.customProgramCacheKey = () => 'far blocks';
  const town = new THREE.Mesh(prisms(old.buildings), blocks); town.name = 'far centre'; town.visible = false; town.matrixAutoUpdate = false; group.add(town);
  // Real haze would swallow everything beyond 2.5 km. On a clear day one still sees the towers of the city from Sutton: they are drawn at the depth of the sky, in the colour of the air, a little darker.
  const TALL = [[-1112, 694, 26, 132], [-938, 580, 24, 102], [-1240, 1028, 40, 76], [-85, 717, 24, 90], [-27, 828, 24, 90], [-1570, 1016, 36, 66]], block = ([x, z, w, h]) => { const g = old.ground(clamp(x, X0, 720), clamp(z, Z0, 600)); return { p: [x - w / 2, z - 10, x - w / 2, z + 10, x + w / 2, z + 10, x + w / 2, z - 10], n: [4], y0: g, y1: g + 20 + h, g, style: 'concrete', r: .5 }; };
  const veil = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, fog: false }); veil.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.w * (1. - 1.2e-6);'); }; veil.customProgramCacheKey = () => 'veil';
  const horizon = new THREE.Mesh(prisms([...old.buildings.filter(b => b.y1 - b.g > 44), ...TALL.map(block)]), veil); horizon.name = 'far towers'; horizon.frustumCulled = false; horizon.visible = false; horizon.matrixAutoUpdate = false; group.add(horizon); veil.color.setRGB(.2, .27, .37);

  // ---- which far things are there: all within 2.3 km that no tile and no skyline of the centre has already
  const at = new THREE.Vector3(1e9, 0, 1e9); let stale = true, count = 0; const near = 260;
  function fill(e) {
    let room = Math.hypot(e.x - at.x, e.z - at.z) > 400 ? 1e9 : 6; at.copy(e); stale = false; count = 0; const ox = Math.round(e.x / T) * T, oz = Math.round(e.z / T) * T, r = Math.ceil(REACH / T), ci = Math.floor((e.x - X0) / T), cj = Math.floor((e.z - Z0) / T); for (const p of [houses, rough, fine]) { p.n = 0; p.m.position.set(ox, 0, oz); p.m.updateMatrix(); }
    const copy = (p, a, dx, dz, thin) => { const D = p.data.array; let o = p.n * 12; if (!thin) { const n = Math.min(a.length / 12, p.max - p.n); D.set(n * 12 === a.length ? a : a.subarray(0, n * 12), o); for (let k = 0; k < n; k++, o += 12) { D[o] += dx; D[o + 2] += dz; } p.n += n; return; }
      for (let k = 0; k < a.length && p.n < p.max; k += 24, o += 12, p.n++) { for (let q = 0; q < 12; q++) D[o + q] = a[k + q]; D[o] += dx; D[o + 2] += dz; } };   // in the haze every other one will do
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { const c = cells.get(key(i, j)); if (!c || c.hidden || c.centre) continue; const d = Math.hypot(c.x + T / 2 - e.x, c.z + T / 2 - e.z); if (d > REACH || !store.tile(i, j) && Math.hypot(c.x + T / 2, c.z + T / 2) < 3500) continue; if (!c.stuff && room-- <= 0) { stale = true; continue; } const s = c.stuff ?? stuff(c); copy(houses, s.b, c.x - ox, c.z - oz, d > (PHONE ? 800 : 1250)); copy(d < near ? fine : rough, s.w, c.x - ox, c.z - oz, d > (PHONE ? 500 : 1000)); }
    for (const p of [houses, rough, fine]) { p.g.instanceCount = p.n; p.m.visible = p.n > 0; p.data.clearUpdateRanges(); p.data.addUpdateRange(0, p.n * 12); p.data.needsUpdate = true; }
  }
  let asBlocks = false;
  return {
    group, height, reshape,
    /** A tile has been built (or taken away): the far version makes room (or comes back). First the land, then, when the tile's own houses stand, the far ones. */
    cover(i, j, on) { const c = cells.get(key(i, j)); if (c) land.setVisibleAt(c.id, !on); },
    clear(i, j, on) { const c = cells.get(key(i, j)); if (c && c.hidden !== on) { c.hidden = on; stale = true; } },
    /** out: metres from the centre's edge; plain: the centre is drawn as blocks */
    update(e, out, plain) {
      if (plain !== asBlocks) { asBlocks = plain; for (const c of cells.values()) if (c.centre) land.setVisibleAt(c.id, plain); }
      town.visible = plain && out <= 2400; const k = smooth(clamp((out - 1300) / 1500, 0, 1)); horizon.visible = k > .01; veil.opacity = k * (ctx.scene.fog.density ? .4 : 1); if (ctx.W.north?.skyline) ctx.W.north.skyline.visible = out < 5400;
      if (stale && ++count > 12 || Math.hypot(e.x - at.x, e.z - at.z) > 90) fill(e);
    },
    /** Is the coarse land drawn where the centre's own ground is? */
    get plain() { return asBlocks; },
    get size() { return { squares: cells.size, houses: houses.n, trees: rough.n + fine.n }; }
  };
}
