// Planted beds along the wide pavements (rain gardens): a low granite kerb, dark soil and grasses, perennials and small shrubs. Placed by pipeline/green.py.
import * as THREE from 'three';
import { cityLight } from './world.js';
const { sin, cos, PI, hypot } = Math, rng = s => () => (s = s * 16807 % 2147483647) / 2147483647, lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
// what grows in each kind of bed: [plant, share, flower colour]
const MIX = [
  [['grass', .5], ['spike', .3, 0x6d53b8], ['shrub', .2, 0]], [['shrub', .4, 0xe9e4ee], ['grass', .25], ['daisy', .35, 0xf0c22c]],
  [['daisy', .4, 0xd2477e], ['grass', .35], ['spike', .25, 0x8d3fa0]], [['shrub', .55, 0], ['daisy', .25, 0xf3efe6], ['grass', .2]],
];
/** One bed, 5.4 x 1.3 m, middle at the origin on the pavement. fine: every blade; otherwise a handful of clumps for the distance. */
function bed(kind, fine) {
  const P = [], N = [], C = [], S = [], I = [], R = rng(31 + kind * 57), L = 2.7, W = .65;
  const v = (x, y, z, n, c, k = 1, sway = 0) => { P.push(x, y, z); N.push(...n); C.push(c[0] * k, c[1] * k, c[2] * k); S.push(sway); return P.length / 3 - 1; };
  const face = (a, b, c, d, n, col, k = 1) => { const i = v(...a, n, col, k); v(...b, n, col, k); v(...c, n, col, k); v(...d, n, col, k); I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const box = (x0, y0, z0, x1, y1, z1, c, k) => { face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], c, k); face([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], c, k); face([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], c, k); face([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], c, k); face([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], c, k * 1.06); };
  const stone = lin(0xa9a59c), soil = lin(0x2f251c), T = .15, H = .3;
  for (const s of [-1, 1]) { const n = fine ? 6 : 1; for (let i = 0; i < n; i++) { const a = -L + 2 * L * i / n + (fine ? .004 : 0), b = -L + 2 * L * (i + 1) / n - (fine ? .004 : 0); box(a, -.3, s * W - (s > 0 ? T : 0), b, H, s * W + (s > 0 ? 0 : T), stone, .86 + .24 * R()); } box(s * L - (s > 0 ? T : 0), -.3, -W + T, s * L + (s > 0 ? 0 : T), H, W - T, stone, .95); }
  face([-L, H - .06, W], [L, H - .06, W], [L, H - .06, -W], [-L, H - .06, -W], [0, 1, 0], soil);
  /** A bent blade of three triangles, dark at the foot. */
  const blade = (x, z, h, a, lean, w, foot, tip) => { const ca = cos(a), sa = sin(a), q = [], n = [ca * .35, .88, sa * .35]; for (const [t, k] of [[0, 1], [.55, .8], [1, 0]]) { const o = lean * t * t, c = foot.map((f, i) => f + (tip[i] - f) * t); for (const e of k ? [-1, 1] : [0]) q.push(v(x + ca * o - sa * w * k * e, H - .07 + h * t * (1 - .12 * lean * t), z + sa * o + ca * w * k * e, n, c, 1, t * t)); } I.push(q[0], q[1], q[2], q[1], q[3], q[2], q[2], q[3], q[4]); };
  const petal = (x, y, z, s, c, k) => { const a = R() * 6.28, b = a + 2.1, d = b + 2.1, n = [0, 1, 0], i = v(x + cos(a) * s, y, z + sin(a) * s, n, c, k, .7); v(x + cos(b) * s, y + s * .3, z + sin(b) * s, n, c, k, .7); v(x + cos(d) * s, y, z + sin(d) * s, n, c, k, .7); I.push(i, i + 1, i + 2); };
  const grow = {
    grass(x, z) { const h = .5 + .4 * R(), foot = lin(0x2f3d17), tip = lin(R() < .5 ? 0xa8a55a : 0x7f9440), n = fine ? 30 : 7; for (let i = 0; i < n; i++) { const a = R() * 6.28, r = .07 * R(); blade(x + cos(a) * r, z + sin(a) * r, h * (.6 + .5 * R()), a, .12 + .3 * R(), fine ? .006 : .026, foot, tip); } },
    spike(x, z, col) { const f = lin(col), foot = lin(0x33441f), g = lin(0x6d7f4c), n = fine ? 15 : 5; for (let i = 0; i < n; i++) { const a = R() * 6.28, r = .12 * R(), X = x + cos(a) * r, Z = z + sin(a) * r, h = .34 + .26 * R(), l = .05 + .13 * R(); blade(X, Z, h * .75, a, l * 1.5, fine ? .006 : .02, foot, g); for (let j = 0; j < (fine ? 4 : 1); j++) petal(X + cos(a) * l * .9, H + h * (.72 + .09 * j), Z + sin(a) * l * .9, fine ? .024 - .003 * j : .05, f, .7 + .5 * R()); } },
    daisy(x, z, col) { const f = lin(col), foot = lin(0x2b3f18), g = lin(0x5d7a35), n = fine ? 14 : 4; for (let i = 0; i < n; i++) { const a = R() * 6.28, r = .16 * R(), h = .2 + .25 * R(); blade(x + cos(a) * r, z + sin(a) * r, h, a, .1, fine ? .012 : .035, foot, g); blade(x + cos(a) * r, z + sin(a) * r, h * .5, a + 2, .16, fine ? .018 : .04, foot, g); if (R() < .75) { const X = x + cos(a) * (r + .08), Z = z + sin(a) * (r + .08); petal(X, H + h, Z, fine ? .034 : .055, f, 1); if (fine) petal(X, H + h + .004, Z, .034, f, .85); } } },
    shrub(x, z, col) { const g0 = lin(0x24391a), g1 = lin(R() < .5 ? 0x5f7f38 : 0x4c6b3c), s = .2 + .13 * R(), n = fine ? 130 : 26; for (let i = 0; i < n; i++) { const u = R() * 2 - .7, a = R() * 6.28, y = Math.min(u, 1), q = Math.sqrt(Math.max(0, 1 - y * y)), k = .82 + .25 * R(), nx = cos(a) * q, nz = sin(a) * q, X = x + nx * s * k, Y = H + s * .6 + y * s * k * 1.05, Z = z + nz * s * k, w = fine ? .035 : .085, t = (y + 1) / 2, c = col && R() < .13 ? lin(col) : g0.map((e, i) => e + (g1[i] - e) * t * k), b = R() * 6.28, j = v(X + cos(b) * w, Y - w * .3, Z + sin(b) * w, [nx, y * .7 + .5, nz], c, 1, .15); v(X + cos(b + 2.1) * w, Y + w * .8, Z + sin(b + 2.1) * w, [nx, y * .7 + .5, nz], c, 1.1, .15); v(X + cos(b + 4.2) * w, Y, Z + sin(b + 4.2) * w, [nx, y * .7 + .5, nz], c, .9, .15); I.push(j, j + 1, j + 2); } },
  };
  for (let i = 0; i < 22; i++) for (const z of [-.27, .02, .3]) { let r = R(), k = 0; const m = MIX[kind], drift = .5 + .5 * sin(i * .55 + kind * 2 + z * 2); r = r * .55 + drift * .45; while (k < m.length - 1 && r > m[k][1]) r -= m[k++][1]; if (!fine && (i + k) % 2) continue; grow[m[k][0]](-2.42 + i * .23 + (R() - .5) * .14, z + (R() - .5) * .14, m[k][2]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I); return g;
}
export async function create(ctx) {
  const { W, phone } = ctx, group = new THREE.Group(), uT = { value: 0 }, NEAR = phone ? 16 : 34;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, side: THREE.DoubleSide });
  mat.onBeforeCompile = s => { s.uniforms.uT = uT; s.vertexShader = 'attribute float aS; uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position; { vec2 o = instanceMatrix[3].xz; float w = sin(uT * 1.6 + o.x * .4 + position.x * 1.3) + .5 * sin(uT * 3.3 + position.x * 4. + o.y); transformed.xz += vec2(.022, .015) * w * aS; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); /* leaves take the light of the clump, whichever side we see */'); };
  mat.customProgramCacheKey = () => 'verge'; cityLight(mat, W);
  // place each bed flat on its slope
  const up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q = new THREE.Quaternion(), t = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const kinds = MIX.map(() => []); W.beds.forEach(([x, z, yaw], i) => { n.set(W.ground(x - 1.5, z) - W.ground(x + 1.5, z), 3, W.ground(x, z - 1.5) - W.ground(x, z + 1.5)).normalize(); q.setFromUnitVectors(up, n).multiply(t.setFromAxisAngle(up, yaw)); kinds[(Math.abs(Math.round(x / 90) * 3 + Math.round(z / 90))) % 4].push({ x, z, y: W.ground(x, z) + 1.4, m: new THREE.Matrix4().compose(p.set(x, W.ground(x, z) + .11, z), q, one).elements }); });
  const sets = kinds.map((l, k) => [true, false].map(fine => { const o = new THREE.InstancedMesh(bed(k, fine), mat, Math.max(1, l.length)); o.count = 0; o.frustumCulled = false; o.castShadow = fine; o.receiveShadow = true; group.add(o); return o; }));
  const dir = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0), ld = new THREE.Vector3();
  function update(dt, T) {
    uT.value = T; const e = ctx.camera.position; ctx.camera.getWorldDirection(dir); if (e.distanceToSquared(last) < .25 && dir.distanceToSquared(ld) < 1e-3) return; last.copy(e); ld.copy(dir);
    kinds.forEach((l, k) => { const c = [0, 0]; for (const b of l) { const dx = b.x - e.x, dz = b.z - e.z, d = hypot(dx, dz); if (d > 330 || d > 8 && dx * dir.x + dz * dir.z < -6 && d > 20 || ctx.horizon && !ctx.horizon.sees(b.x, b.z, 3, b.y)) continue; const j = d < NEAR ? 0 : 1; sets[k][j].instanceMatrix.array.set(b.m, c[j]++ * 16); } c.forEach((v, j) => { const o = sets[k][j]; o.count = v; o.visible = v > 0; o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.addUpdateRange(0, v * 16); o.instanceMatrix.needsUpdate = v > 0; }); });
  }
  return { group, update };
}
