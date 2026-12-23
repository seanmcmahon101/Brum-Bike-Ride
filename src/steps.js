// Real steps where the square is too steep to be a pavement (public/world/steps.json, cut out of the ground mesh by pipeline/gentle.py).
import * as THREE from 'three';
import { KERB, cityLight } from './world.js';
export const RISE = .155;
/** Cuts each sloping triangle along its contour lines: a flat tread for every 155 mm of height and an upright riser between two treads. T: corners x, z in 1/50 m. */
export function build(T, W) {
  const { x0, z0 } = W.meta, P = [], N = [], C = [], I = [], lines = new Map();
  const quad = (a, b, y0, y1, nx, nz, c) => { if (y1 - y0 < .002) return; const k = P.length / 3; P.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]); for (let i = 0; i < 4; i++) { N.push(nx, 0, nz); C.push(c); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  // points along a-b where the height passes from one step to the next
  const cuts = (a, b) => { const o = [a], d = b[2] - a[2], s = Math.sign(d); if (s) for (let k = s > 0 ? Math.floor(a[2] / RISE + .5) : Math.ceil(a[2] / RISE - .5); ; k += s) { const h = (k + .5 * s) * RISE, t = (h - a[2]) / d; if (t >= 1 - 1e-6) break; if (t > 1e-6) o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, h]); } o.push(b); return o; };
  for (let i = 0; i < T.length; i += 6) {
    const p = [0, 2, 4].map(q => { const x = T[i + q] / 50 + x0, z = T[i + q + 1] / 50 + z0; return [x, z, W.ground(x, z)]; }), lo = Math.floor(Math.min(...p.map(v => v[2])) / RISE + .5), hi = Math.floor(Math.max(...p.map(v => v[2])) / RISE + .5);
    const A = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]), u = p[1][2] - p[0][2], v = p[2][2] - p[0][2]; if (Math.abs(A) < 1e-5) continue;
    let gx = (u * (p[2][1] - p[0][1]) - v * (p[1][1] - p[0][1])) / A, gz = (v * (p[1][0] - p[0][0]) - u * (p[2][0] - p[0][0])) / A; const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l;
    for (let k = lo; k <= hi; k++) {
      let poly = p; for (const [h, s] of [[(k - .5) * RISE, 1], [(k + .5) * RISE, -1]]) { const o = []; for (let q = 0; q < poly.length; q++) { const a = poly[q], b = poly[(q + 1) % poly.length], da = (a[2] - h) * s, db = (b[2] - h) * s; if (da >= 0) o.push(a); if (da > 0 && db < 0 || da < 0 && db > 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, h]); } } poly = o; }
      if (poly.length < 3) continue; const y = k * RISE + KERB, f = P.length / 3;
      for (const c of poly) { P.push(c[0], y, c[1]); N.push(0, 1, 0); C.push(1); } for (let q = 1; q < poly.length - 1; q++) A > 0 ? I.push(f, f + q + 1, f + q) : I.push(f, f + q, f + q + 1);
      const edge = poly.filter(c => Math.abs(c[2] - (k + .5) * RISE) < 1e-9); if (edge.length === 2 && k < hi) { quad(edge[0], edge[1], y, y + RISE - .035, -gx, -gz, .66); quad(edge[0], edge[1], y + RISE - .035, y + RISE, -gx, -gz, 1.25); }   // the riser, and the pale worn edge above it
    }
    for (let q = 0; q < 3; q++) { const a = T[i + q * 2] * 1e6 + T[i + q * 2 + 1], r = (q + 1) % 3, b = T[i + r * 2] * 1e6 + T[i + r * 2 + 1], key = a < b ? a + '_' + b : b + '_' + a; if (!lines.delete(key)) lines.set(key, [p[q], p[r]]); }
  }
  for (const [a, b] of lines.values()) {                                 // where the steps meet sloping ground: close the little gaps at the side
    const c = cuts(a, b), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; for (let i = 1; i < c.length; i++) { const p = c[i - 1], q = c[i], y = Math.round((p[2] + q[2]) / 2 / RISE) * RISE + KERB, k = P.length / 3; P.push(p[0], p[2] + KERB, p[1], q[0], q[2] + KERB, q[1], q[0], y, q[1], p[0], y, p[1]); for (let e = 0; e < 4; e++) { N.push(dz / l, 0, -dx / l); C.push(.6); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); return g;
}
export async function create(ctx) {
  const { W, load } = ctx, group = new THREE.Group(), T = await (await fetch(import.meta.env.BASE_URL + 'world/steps.json')).json(), tex = await load('concrete_wall_008.c.webp', true); if (!T.length) return { group };
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(.33, .306, .274), roughness: .88, side: THREE.DoubleSide });
  mat.onBeforeCompile = s => {
    s.uniforms.tS = { value: tex }; s.vertexShader = 'attribute float aT; varying float vT; varying vec3 vS;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vS = position;');
    s.fragmentShader = 'varying float vT; varying vec3 vS; uniform sampler2D tS;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      { float a = texture2D(tS, vS.xz / 2.5 + vS.y * .37).g, b = texture2D(tS, vS.xz / 11.).g; vec2 j = abs(fract(vS.xz / vec2(1.2) + floor(vS.y / .155 + .5) * .37) - .5); float w = fwidth(vS.x + vS.z) * .7 + .003, joint = vT > .9 && vT < 1.1 ? (1. - smoothstep(.0, w + .004, (.5 - max(j.x, j.y)) * 1.2)) * clamp(.012 / w, 0., 1.) : 0.;
        diffuseColor.rgb *= vT * clamp(.42 + a * 1.5 + b * 1.1, .55, 1.2) * (1. - .35 * joint); }`);
  };
  mat.customProgramCacheKey = () => 'steps'; cityLight(mat, W);
  const m = new THREE.Mesh(build(T, W), mat); m.receiveShadow = true; group.add(m); return { group };
}
