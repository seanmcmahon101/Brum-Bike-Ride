// Kerbstones, gutters and yellow lines, as geometry that follows the cut edge of the road exactly. (They used to be read from a half-metre picture, which made them wobble.)
import * as THREE from 'three';
import { KERB, cityLight } from './world.js';

/** Finds the edge between road and pavement in the ground mesh as chains of vertex numbers, each with the pavement on the same side. */
export function kerbChains(pos, cl, idx, qx, qz, stride) {
  const n = cl.length, roadAt = new Map(), key = i => qz[i] * stride + qx[i];
  for (let i = 0; i < n; i++) if (!cl[i]) roadAt.set(key(i), i);
  const twin = new Int32Array(n).fill(-1); for (let i = 0; i < n; i++) if (cl[i]) twin[i] = roadAt.get(key(i)) ?? -1;
  const edges = new Map(), edge = (i, j, k) => { if (twin[i] < 0 && twin[j] < 0) return; if (i !== j && !edges.delete(j * n + i)) edges.set(i * n + j, k); };
  for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (!cl[a]) continue; edge(a, b, c); edge(b, c, a); edge(c, a, b); }
  const next = new Map(), into = new Map(); let side = 0;
  for (const [e, k] of edges) { const i = Math.floor(e / n), j = e % n; if (!next.has(i)) next.set(i, []); next.get(i).push(j); into.set(j, (into.get(j) || 0) + 1); side += Math.sign((pos[j * 3] - pos[i * 3]) * (pos[k * 3 + 2] - pos[i * 3 + 2]) - (pos[j * 3 + 2] - pos[i * 3 + 2]) * (pos[k * 3] - pos[i * 3])); }
  const chains = [], take = (i, from) => { const o = next.get(i); if (!o?.length) return -1; let b = 0; if (o.length > 1 && from >= 0) { let bd = -9; const ux = pos[i * 3] - pos[from * 3], uz = pos[i * 3 + 2] - pos[from * 3 + 2]; o.forEach((j, q) => { const vx = pos[j * 3] - pos[i * 3], vz = pos[j * 3 + 2] - pos[i * 3 + 2], d = (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1); if (d > bd) { bd = d; b = q; } }); } return o.splice(b, 1)[0]; };
  const run = s => { const c = [s]; let from = -1, i = s; for (;;) { const j = take(i, from); if (j < 0) break; c.push(j); from = i; i = j; if (j === s) break; } if (c.length > 1) chains.push({ v: c, loop: c[0] === c.at(-1) && c.length > 3 }); };
  for (const i of next.keys()) if (!into.get(i)) run(i);
  for (const i of next.keys()) while (next.get(i).length) run(i);
  return { chains, twin, side: Math.sign(side) };
}

/** Where two mapped roads of different widths meet, the edge has little notches. Slide the edge vertices (road and pavement together) onto a gentle curve. */
export function smoothEdge({ chains, twin }, pos, ground) {
  const moved = new Map();
  for (const { v, loop } of chains) {
    const m = v.length, S = new Float64Array(m); for (let i = 1; i < m; i++) S[i] = S[i - 1] + Math.hypot(pos[v[i] * 3] - pos[v[i - 1] * 3], pos[v[i] * 3 + 2] - pos[v[i - 1] * 3 + 2]); const L = S[m - 1]; if (L < 3) continue;
    let k = 0; const at = s => { if (loop) s = (s % L + L) % L; else s = Math.min(Math.max(s, 0), L); while (k > 0 && S[k] > s) k--; while (k < m - 2 && S[k + 1] < s) k++; const t = (s - S[k]) / (S[k + 1] - S[k] || 1), a = v[k] * 3, b = v[k + 1] * 3; return [pos[a] + (pos[b] - pos[a]) * t, pos[a + 2] + (pos[b + 2] - pos[a + 2]) * t]; };
    for (let i = loop ? 1 : 0; i < m; i++) { const reach = loop ? 2.4 : Math.min(2.4, S[i], L - S[i]); let x = 0, z = 0, w = 0; for (let q = -8; q <= 8; q++) { const t = q / 8 * reach, g = Math.exp(-t * t / 1.7), p = at(S[i] + t); x += p[0] * g; z += p[1] * g; w += g; } const e = v[i], ox = pos[e * 3], oz = pos[e * 3 + 2]; let dx = x / w - ox, dz = z / w - oz; const d = Math.hypot(dx, dz), lim = .32; if (d > lim) { dx *= lim / d; dz *= lim / d; } moved.set(e, [ox + dx, oz + dz]); }
  }
  for (const [e, [x, z]] of moved) { pos[e * 3] = x; pos[e * 3 + 2] = z; pos[e * 3 + 1] = ground(x, z) + KERB; const t = twin[e]; if (t >= 0) { pos[t * 3] = x; pos[t * 3 + 2] = z; pos[t * 3 + 1] = pos[e * 3 + 1] - KERB; } }
}

export function kerbMeshes(ctx, found, pos, maps, yellowAt) {
  const { W } = ctx, group = new THREE.Group(), stone = { p: [], a: [], i: [] }, road = { p: [], a: [], i: [] };
  // cross sections: metres towards the pavement, height above the pavement, distance along the section, darkness
  const face = [[0, -KERB - .05, 0], [0, -.028, .13], [.022, -.002, .165], [.25, .004, .4]], gutter = [[0, 0], [.75, .75]];
  for (const { v, loop } of found.chains) {
    const P = []; for (const e of v) { const x = pos[e * 3], z = pos[e * 3 + 2], q = P.at(-1); if (!q || Math.hypot(x - q[0], z - q[1]) > .06) P.push([x, z]); } if (loop && P.length > 3 && Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) < .06) { P.pop(); P.push(P[0]); }
    const m = P.length; if (m < 2) continue; let s = (P[0][0] * .27 + P[0][1] * .41) % 97; const s0 = s, V = [];
    for (let i = 0; i < m; i++) {
      const [x, z] = P[i], a = i ? P[i - 1] : loop ? P[m - 2] : null, b = i < m - 1 ? P[i + 1] : loop ? P[1] : null; if (i) s += Math.hypot(x - a[0], z - a[1]);
      const n = (p, q) => { const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; return [-dz / l * found.side, dx / l * found.side]; }, A = a ? n(a, P[i]) : n(P[i], b), B = b ? n(P[i], b) : A, c = 1 + A[0] * B[0] + A[1] * B[1], k = c < .5 ? 1 : 1 / c, N = c < .5 ? B : [(A[0] + B[0]) * k, (A[1] + B[1]) * k]; V.push([x, z, N[0], N[1], s]);
    }
    const yel = V.map(([x, z, nx, nz]) => yellowAt(x - nx * 1.1, z - nz * 1.1) ? 1 : 0);
    for (let i = 0; i < m; i++) {
      const [x, z, nx, nz, u] = V[i], g = W.ground(x, z), k = stone.p.length / 3, r = road.p.length / 3;
      for (const [o, h, w] of face) { const X = x + nx * o, Z = z + nz * o; stone.p.push(X, (o > .1 ? W.ground(X, Z) : g) + KERB + h, Z); stone.a.push(u, w, o); }
      for (const [o, w] of gutter) { const X = x - nx * o, Z = z - nz * o; road.p.push(X, W.ground(X, Z) + .006, Z); road.a.push(u, w, yel[i]); }
      if (i) { for (let q = 0; q < 3; q++) stone.i.push(k - 4 + q, k + q, k - 3 + q, k + q, k + 1 + q, k - 3 + q); road.i.push(r - 2, r - 1, r, r, r - 1, r + 1); }
    }
  }
  // one set of points for the whole city, drawn in tiles: only those near the eye and in view
  const tiles = [], TILE = 150, make = (d, mat, reach, order = 0) => {
    const P = new THREE.Float32BufferAttribute(d.p, 3), A = new THREE.Float32BufferAttribute(d.a, 3), whole = new THREE.BufferGeometry(); whole.setAttribute('position', P); whole.setIndex(d.i); whole.computeVertexNormals(); const N = whole.attributes.normal; if (d === road) for (let i = 0; i < N.array.length; i += 3) { N.array[i] = 0; N.array[i + 1] = 1; N.array[i + 2] = 0; }
    const cut = new Map(); for (let i = 0; i < d.i.length; i += 3) { const v = d.i[i] * 3, k = Math.floor(d.p[v] / TILE) * 1000 + Math.floor(d.p[v + 2] / TILE); let l = cut.get(k); if (!l) cut.set(k, l = []); l.push(d.i[i], d.i[i + 1], d.i[i + 2]); }
    for (const l of cut.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', N); g.setAttribute('aK', A); g.setIndex(new THREE.BufferAttribute(new Uint32Array(l), 1)); const b = new THREE.Box3(), q = new THREE.Vector3(); for (const v of l) b.expandByPoint(q.fromArray(d.p, v * 3)); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const o = new THREE.Mesh(g, mat); o.receiveShadow = true; o.matrixAutoUpdate = false; o.renderOrder = order; group.add(o); tiles.push({ o, b, reach }); }
  };
  group.userData.near = e => { for (const { o, b, reach } of tiles) { const dx = Math.max(b.min.x - e.x, 0, e.x - b.max.x), dz = Math.max(b.min.z - e.z, 0, e.z - b.max.z); o.visible = dx * dx + dz * dz < reach * reach; } };
  const NOISE = 'float kh(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float kn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(kh(i), kh(i + vec2(1, 0)), f.x), mix(kh(i + vec2(0, 1)), kh(i + vec2(1, 1)), f.x), f.y); }\n';
  const vary = s => { s.uniforms.tG = { value: maps.c2 }; s.vertexShader = 'attribute vec3 aK; varying vec3 vK; varying vec2 vQ;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK; vQ = position.xz;'); s.fragmentShader = 'varying vec3 vK; varying vec2 vQ; uniform sampler2D tG;\n' + NOISE + s.fragmentShader; };
  // granite, in stones 915 mm long
  const granite = new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  granite.onBeforeCompile = s => { vary(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      float st = vK.x / .915, id = floor(st), w = max(fwidth(st), 1e-4), e = min(fract(st), 1. - fract(st)); float speck = (texture2D(tG, vK.xy * vec2(1.3, 1.3)).g - .237) * 7. + (kh(floor(vK.xy * 260.)) - .5) * .22 * smoothstep(.02, .003, fwidth(vK.x));
      float joint = (1. - smoothstep(.004, .004 + w * 1.2, e)) * min(.012 / w, 1.), age = kn(vQ * .7) * .6 + kn(vQ * 3.) * .4;
      vec3 c = mix(vec3(.30, .295, .29), vec3(.385, .365, .335), kh(vec2(id, 3.))) * (1. + .32 * speck) * mix(.82, 1.08, age);
      c *= mix(1., .42, joint); c *= mix(.5, 1., smoothstep(-.02, .11, vK.y));               // dirt where the face meets the road
      c = mix(c, c * 1.16, smoothstep(.125, .15, vK.y) * smoothstep(.2, .165, vK.y));       // the worn arris catches light
      c = mix(c, vec3(.1, .095, .085), (1. - smoothstep(.0, .012, .4 - vK.y)) * .6);        // joint against the paving
      diffuseColor.rgb = c;`); }; granite.customProgramCacheKey = () => 'kerbstone'; cityLight(granite, W);
  make(stone, granite, 210);
  // what gathers in the gutter, and the double yellow lines
  const lines = new THREE.MeshStandardMaterial({ roughness: .78, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3, side: THREE.DoubleSide });
  lines.onBeforeCompile = s => { vary(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      float d = vK.y, w = fwidth(d) * .8 + .002, fine = kn(vQ * 23.), mid = kn(vQ * 4.3), big = kn(vQ * .6); float lit = kn(vQ * 90.) * smoothstep(.03, .006, w);
      float y1 = smoothstep(.235 - w, .235 + w, d) - smoothstep(.315 - w, .315 + w, d), y2 = smoothstep(.405 - w, .405 + w, d) - smoothstep(.485 - w, .485 + w, d);
      float worn = smoothstep(.1, .42, fine * .42 + mid * .33 + big * .45 - .1 + .12 * lit); float yl = (y1 + y2) * step(.5, vK.z) * mix(.5, 1., worn) * smoothstep(.02, .2, worn + .12);
      float muck = (1. - smoothstep(.0, .16 + .2 * mid, d)) * (.45 + .35 * fine);
      diffuseColor = vec4(mix(vec3(.028, .025, .021), vec3(.60, .385, .035) * (.82 + .3 * lit + .12 * mid), step(.02, yl) * clamp(yl / max(yl + muck * .5, .01), 0., 1.)), clamp(max(yl * .94, muck), 0., 1.));`); };
  lines.customProgramCacheKey = () => 'gutter'; cityLight(lines, W); make(road, lines, 160, -6);
  return group;
}
