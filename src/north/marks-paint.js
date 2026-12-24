// The brush: strips, letters, arrows and patches, cut along the squares and diagonals of the height grid so that they lie exactly on the road: nothing floats, sinks or flickers. Runs in ground-worker.js.
const { min, max, abs, hypot, floor, ceil, cos, sin, PI } = Math;
/** what a piece of paint is made of; ground.js draws them */
export const WHITE = 0, YELLOW = 1, COLOUR = 2, DARK = 3, SEAL = 4, TRACK = 5, COVER = 6, GULLY = 7, BOX = 8, TACTILE = 9, PALE = 10;
export const RED = 0, BUFF = 1, GREEN = 2, GREY = 3;
const LAYER = [2, 2, 0, 0, 1, 1, 1, 2, 1, 2, 0], N = 80, ROW = 81;

/** H: the tile's heights, X, Z its corner, light: 480 x 480 x 4 bytes, the second of the four says whether the sun gets here, LIFT: metres above the road */
export function brush(H, X, Z, light, LIFT = .008) {
  let cap = 24000, n = 0, P = new Float32Array(cap * 3), K = new Float32Array(cap * 4), C = new Uint8Array(cap * 4), D = new Int8Array(cap * 4); const I = [[], [], []];
  const grow = () => { const c = cap * 2, f = (A, k, T) => { const B = new T(c * k); B.set(A); return B; }; P = f(P, 3, Float32Array); K = f(K, 4, Float32Array); C = f(C, 4, Uint8Array); D = f(D, 4, Int8Array); cap = c; };
  // polygons under the knife: up to 16 corners of [x, z, across, along], one buffer for each cut in a row
  const B = Array.from({ length: 40 }, () => new Float64Array(80)); let depth = 0;
  /** keeps in b what lies where p x + q z >= c, puts the rest into r (may be null); returns the number of corners, the rest's in `rest` */
  let rest = 0; function cut(a, m, p, q, c, b, r) {
    let k = 0, o = 0, ax = a[m * 4 - 4], az = a[m * 4 - 3], ak = a[m * 4 - 2], as = a[m * 4 - 1], da = p * ax + q * az - c;
    for (let i = 0; i < m * 4; i += 4) { const x = a[i], z = a[i + 1], u = a[i + 2], s = a[i + 3], d = p * x + q * z - c; if (d > 0 && da < 0 || d < 0 && da > 0) { const t = da / (da - d), X = ax + (x - ax) * t, Z = az + (z - az) * t, U = ak + (u - ak) * t, S = as + (s - as) * t; b[k] = X; b[k + 1] = Z; b[k + 2] = U; b[k + 3] = S; k += 4; if (r) { r[o] = X; r[o + 1] = Z; r[o + 2] = U; r[o + 3] = S; o += 4; } }
      if (d >= 0) { b[k] = x; b[k + 1] = z; b[k + 2] = u; b[k + 3] = s; k += 4; } if (r && d <= 0) { r[o] = x; r[o + 1] = z; r[o + 2] = u; r[o + 3] = s; o += 4; } ax = x; az = z; ak = u; as = s; da = d; }
    rest = o >> 2; return k >> 2;
  }
  let type = 0, seed = 0, tone = 0, alpha = 255, half = 0, up = 0;
  /** a piece inside one half of one square */
  function lay(a, m, i, j, low) {
    if (m < 3) return; let area = 0; for (let q = 8; q < m * 4; q += 4) area += abs((a[q - 4] - a[0]) * (a[q + 1] - a[1]) - (a[q] - a[0]) * (a[q - 3] - a[1])); if (area < 2e-4) return; if (n + m > cap) grow();
    const k = j * ROW + i, p = H[k], gx = low ? (H[k + 1] - p) / 3 : (H[k + ROW + 1] - H[k + ROW]) / 3, gz = low ? (H[k + ROW + 1] - H[k + 1]) / 3 : (H[k + ROW] - p) / 3, x0 = i * 3, z0 = j * 3, l = 127 / hypot(gx, 1, gz), n0 = n, I_ = I[LAYER[type]];
    for (let q = 0; q < m * 4; q += 4) { const x = a[q], z = a[q + 1], v = n * 3, w = n * 4; P[v] = x; P[v + 1] = p + (x - x0) * gx + (z - z0) * gz + LIFT + up; P[v + 2] = z; K[w] = a[q + 2]; K[w + 1] = half; { let a2 = x * 2 | 0, b2 = z * 2 | 0; if (a2 > 479) a2 = 479; if (b2 > 479) b2 = 479; K[w + 2] = light[(b2 * 480 + a2) * 4 + 1] / 255; } K[w + 3] = a[q + 3]; C[w] = type; C[w + 1] = seed; C[w + 2] = tone; C[w + 3] = alpha; D[w] = -gx * l; D[w + 1] = l; D[w + 2] = -gz * l; n++; }
    for (let q = 2; q < m; q++) I_.push(n0, n0 + q - 1, n0 + q);
  }
  /** a convex piece, m corners in a (which is used up), corners in tile metres */
  function piece(a, m) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, turn = 0; for (let q = 0; q < m * 4; q += 4) { const x = a[q], z = a[q + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (q > 4) turn += (z - a[1]) * (a[q - 4] - a[0]) - (x - a[0]) * (a[q - 3] - a[1]); }
    if (x1 <= 0 || z1 <= 0 || x0 >= 240 || z0 >= 240) return; if (turn > 0) for (let i = 0, j = m - 1; i < j; i++, j--) for (let q = 0; q < 4; q++) { const t = a[i * 4 + q]; a[i * 4 + q] = a[j * 4 + q]; a[j * 4 + q] = t; }
    let d = depth, b = B[d + 1]; if (x0 < 0) { m = cut(a, m, 1, 0, 0, b, null); b = a; a = B[d + 1]; x0 = 0; } if (x1 > 240) { m = cut(a, m, -1, 0, -240, b, null); const t = a; a = b; b = t; x1 = 240; } if (z0 < 0) { m = cut(a, m, 0, 1, 0, b, null); const t = a; a = b; b = t; z0 = 0; } if (z1 > 240) { m = cut(a, m, 0, -1, -240, b, null); const t = a; a = b; b = t; z1 = 240; } if (m < 3) return;
    const i0 = floor(x0 / 3 + 1e-6), i1 = min(N - 1, max(i0, ceil(x1 / 3 - 1e-6) - 1)); let left = a, L = m, spare = b;
    for (let i = i0; i <= i1; i++) { let c = left, M = L; if (i < i1) { const s = B[d + 3]; const keep = cut(left, L, 1, 0, (i + 1) * 3, spare, s); M = rest; L = keep; const t = left; left = spare; spare = t; c = s; if (M < 3) continue; }
      let c0 = 1e9, c1 = -1e9; for (let q = 1; q < M * 4; q += 4) { if (c[q] < c0) c0 = c[q]; if (c[q] > c1) c1 = c[q]; } const j0 = max(0, floor(c0 / 3 + 1e-6)), j1 = min(N - 1, max(j0, ceil(c1 / 3 - 1e-6) - 1)); let l2 = c, L2 = M, s2 = B[d + 4];
      for (let j = j0; j <= j1; j++) { let e = l2, E = L2; if (j < j1) { const s = B[d + 6]; const keep = cut(l2, L2, 0, 1, (j + 1) * 3, s2, s); E = rest; L2 = keep; const t = l2; l2 = s2; s2 = t; e = s; if (E < 3) continue; }
        let lo = 1e9, hi = -1e9; const g = (i - j) * 3; for (let q = 0; q < E * 4; q += 4) { const v = e[q] - e[q + 1] - g; if (v < lo) lo = v; if (v > hi) hi = v; } if (lo > -1e-4) lay(e, E, i, j, true); else if (hi < 1e-4) lay(e, E, i, j, false); else { const f = B[d + 8], h = B[d + 9], F = cut(e, E, 1, -1, g, f, h), R = rest; lay(f, F, i, j, true); lay(h, R, i, j, false); } } }
  }
  const A = new Float64Array(80), set = (t, h, o) => { type = t; half = h; seed = (o?.seed ?? 0) * 255; tone = o?.tone ?? 0; alpha = (o?.a ?? 1) * 255; up = o?.up ?? 0; }, put = (k, x, z, u, s) => { A[k * 4] = x - X; A[k * 4 + 1] = z - Z; A[k * 4 + 2] = u; A[k * 4 + 3] = s; };
  const out = (x0, x1, z0, z1) => x1 < X || z1 < Z || x0 > X + 240 || z0 > Z + 240;
  /** A band along points [x, z, x, z, ...] of the world, half as wide as h, square ends; the edge is feathered over its last pixel by the shader, so there is a little room beside it. s0: metres along at the start. F: a frame { x, z, dx, dz, k }: the points are metres to the right of the reader and ahead of him, the latter drawn out k times, strokes and all, as road letters are. */
  function strip(t, Q, h, o) {
    const m = Q.length / 2; if (m < 2) return; set(t, h, o); const H1 = h + (o?.room ?? min(.03, h * .4)); const F = o?.F; let s = o?.s0 ?? 0, px = 0, pz = 0, qx = 0, qz = 0, ps = s;
    for (let i = 0; i < m; i++) {
      const x = Q[i * 2], z = Q[i * 2 + 1]; let ux = 0, uz = 0, vx = 0, vz = 0; if (i) { ux = x - Q[i * 2 - 2]; uz = z - Q[i * 2 - 1]; const l = hypot(ux, uz) || 1e-9; ux /= l; uz /= l; s += l; } if (i < m - 1) { vx = Q[i * 2 + 2] - x; vz = Q[i * 2 + 3] - z; const l = hypot(vx, vz) || 1e-9; vx /= l; vz /= l; } if (!i) { ux = vx; uz = vz; } if (i === m - 1) { vx = ux; vz = uz; }
      let nx = -(uz + vz), nz = ux + vx; const f = 2 / max(nx * nx + nz * nz, 1.2); nx *= f * H1; nz *= f * H1; let ax = x - nx, az = z - nz, bx = x + nx, bz = z + nz; if (F) { let u = ax, v = az * F.k; ax = F.x - F.dz * u + F.dx * v; az = F.z + F.dx * u + F.dz * v; u = bx; v = bz * F.k; bx = F.x - F.dz * u + F.dx * v; bz = F.z + F.dx * u + F.dz * v; }
      if (i && !out(min(ax, bx, px, qx), max(ax, bx, px, qx), min(az, bz, pz, qz), max(az, bz, pz, qz))) { put(0, px, pz, -H1, ps); put(1, ax, az, -H1, s); put(2, bx, bz, H1, s); put(3, qx, qz, H1, ps); piece(A, 4); } px = ax; pz = az; qx = bx; qz = bz; ps = s;
    }
  }
  /** a filled triangle with sharp clean edges: distances are measured from the middle of its inner circle */
  function wedge(t, a, b, c, o) { const la = hypot(b[0] - c[0], b[1] - c[1]), lb = hypot(a[0] - c[0], a[1] - c[1]), lc = hypot(a[0] - b[0], a[1] - b[1]), p = la + lb + lc, x = (a[0] * la + b[0] * lb + c[0] * lc) / p, z = (a[1] * la + b[1] * lb + c[1] * lc) / p, r = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / p, e = 1.03; if (out(min(a[0], b[0], c[0]), max(a[0], b[0], c[0]), min(a[1], b[1], c[1]), max(a[1], b[1], c[1]))) return; set(t, r, o); for (const [u, v] of [[a, b], [b, c], [c, a]]) { put(0, x, z, 0, 0); put(1, x + (u[0] - x) * e, z + (u[1] - z) * e, r * e, 1); put(2, x + (v[0] - x) * e, z + (v[1] - z) * e, r * e, 2); piece(A, 3); } }
  /** a square plate with a picture of its own (a cover, a gully): the shader draws it from its two coordinates, -1..1 */
  function plate(t, x, z, dx, dz, w, l, o) { if (x < X - 2 || z < Z - 2 || x > X + 242 || z > Z + 242) return; set(t, 1, o); const f = (k, u, v) => put(k, x - dz * u * w / 2 + dx * v * l / 2, z + dx * u * w / 2 + dz * v * l / 2, u, v); f(0, -1, -1); f(1, -1, 1); f(2, 1, 1); f(3, 1, -1); piece(A, 4); }
  /** a flat polygon (convex) with coordinates in metres */
  function sheet(t, pts, h, o) { set(t, h, o); pts.forEach(([x, z, u, s], k) => put(k, x, z, u, s)); piece(A, pts.length); }
  return { strip, wedge, plate, sheet, get size() { return n; }, done() { const i = new Uint32Array(I[0].length + I[1].length + I[2].length); i.set(I[0]); i.set(I[1], I[0].length); i.set(I[2], I[0].length + I[1].length); return { p: P.slice(0, n * 3), n: D.slice(0, n * 4), k: K.slice(0, n * 4), t: C.slice(0, n * 4), i }; } };
}
