// Grass that stands up: tufts on a square that travels with the camera, planted wherever the ground picture says there is grass.
import * as THREE from 'three';
import { cityLight, KERB } from './world.js';

export function meadow(ctx) {
  const { W, phone } = ctx, { x0, z0, w, h, cell, nx, nz } = W.meta, N = phone ? 70 : 146, GAP = phone ? .3 : .15, R = N * GAP / 2;
  // heights as a picture, so the vertex shader can stand the tufts on the ground
  const H = new Float32Array((nx + 1) * (nz + 1)); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) H[j * (nx + 1) + i] = W.ground(x0 + i * cell, z0 + j * cell);
  const tH = new THREE.DataTexture(H, nx + 1, nz + 1, THREE.RedFormat, THREE.FloatType); tH.needsUpdate = true;
  // a tuft: five bent blades, three quads tall at most
  const p = [], b = [], ix = []; let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + rnd(), r = .02 + .07 * rnd(), ht = .55 + .6 * rnd(), lean = .25 + .5 * rnd(), wd = .0045 + .004 * rnd(), cx = Math.cos(a) * r, cz = Math.sin(a) * r, o = p.length / 3; for (const [t, wk] of [[0, 1], [.55, .8], [1, 0]]) for (const q of t === 1 ? [0] : [-1, 1]) { p.push(cx + Math.cos(a) * lean * t * t * .06 - Math.sin(a) * wd * wk * q, ht * t, cz + Math.sin(a) * lean * t * t * .06 + Math.cos(a) * wd * wk * q); b.push(t, rnd()); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(b, 2)); g.setIndex(ix);
  const at = new Float32Array(N * N * 2); for (let i = 0; i < N * N; i++) { at[i * 2] = i % N; at[i * 2 + 1] = i / N | 0; } g.setAttribute('aI', new THREE.InstancedBufferAttribute(at, 2)); g.instanceCount = N * N;
  const uni = { tH: { value: tH }, tA: { value: W.tex.a }, uAt: { value: new THREE.Vector2() }, uT: { value: 0 }, uEyeG: { value: ctx.camera.position } };
  const m = new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide });
  m.onBeforeCompile = q => {
    Object.assign(q.uniforms, uni);
    q.vertexShader = `attribute vec2 aB, aI; uniform highp sampler2D tH; uniform sampler2D tA; uniform vec2 uAt; uniform float uT; uniform vec3 uEyeG; varying vec3 vG;
      float gh(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float hAt(vec2 w) { vec2 a = clamp((w - vec2(${x0.toFixed(1)}, ${z0.toFixed(1)})) / ${cell.toFixed(1)}, vec2(0.), vec2(${nx}. - .001, ${nz}. - .001)); ivec2 i = ivec2(a); vec2 f = a - vec2(i); float p = texelFetch(tH, i, 0).r, q = texelFetch(tH, i + ivec2(1, 0), 0).r, r = texelFetch(tH, i + ivec2(0, 1), 0).r, s = texelFetch(tH, i + ivec2(1, 1), 0).r; return f.x > f.y ? p + f.x * (q - p) + f.y * (s - q) : p + f.y * (r - p) + f.x * (s - r); }\n` + q.vertexShader.replace('#include <begin_vertex>', `
      vec2 cellId = uAt + mod(aI - uAt, ${N}.) ; vec2 id = cellId - ${N / 2}. ; vec2 j = vec2(gh(id + .5), gh(id + 9.5)); vec2 wp = (id + j) * ${GAP};
      float cover = texture2D(tA, (wp - vec2(${x0.toFixed(1)}, ${z0.toFixed(1)})) / vec2(${w.toFixed(1)}, ${h.toFixed(1)})).b, dist = distance(wp, uEyeG.xz), rr = gh(id + 3.3);
      float grow = smoothstep(.52, .66, cover) * (1. - smoothstep(${(R * .62).toFixed(2)}, ${(R * .97).toFixed(2)}, dist)); float tall = mix(.035, .085, rr * rr) * grow;
      float an = rr * 6.283, cs = cos(an), sn = sin(an); vec3 transformed = vec3(position.x * cs - position.z * sn, 0., position.x * sn + position.z * cs) * (1.2 + .8 * rr) * step(.01, grow);
      float gust = sin(uT * 1.7 + wp.x * .35 + wp.y * .22) * .5 + sin(uT * 3.1 + wp.x * .9) * .25; transformed.xz += vec2(.018, .012) * gust * aB.x * aB.x * grow; transformed.y = position.y * tall; transformed += vec3(wp.x, hAt(wp) + ${KERB} - .004, wp.y);
      vG = vec3(aB.x, aB.y, rr);`);
    q.fragmentShader = 'varying vec3 vG;\n' + q.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = mix(vec3(.034, .072, .014), mix(vec3(.13, .21, .04), vec3(.25, .25, .085), step(.86, vG.y) * .8 + .2 * vG.z), vG.x);').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'grass'; cityLight(m, W);
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; const group = new THREE.Group(); group.add(mesh);
  // is there any grass near? if not, draw nothing
  const nearGrass = (x, z) => { for (let a = -R; a <= R; a += R / 5) for (let c = -R; c <= R; c += R / 5) if (W.surface(x + a, z + c) === 3) return true; return false; };
  let lx = 1e9, lz = 1e9;
  return { group, update(dt, t) { const { x, z } = ctx.camera.position; uni.uT.value = t; if (ctx.lite) { mesh.visible = false; return; } uni.uAt.value.set(Math.round(x / GAP), Math.round(z / GAP)); if (Math.hypot(x - lx, z - lz) > 1.5) { lx = x; lz = z; mesh.visible = nearGrass(x, z); } } };
}
