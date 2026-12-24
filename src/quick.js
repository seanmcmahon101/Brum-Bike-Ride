// three.js asks every member of a BatchedMesh whether it is in view by building its sphere from two matrices, for the eye and again for the sun: with ten thousand members that is a fifth of all the script's work.
// Members that stand still need that once.
import * as THREE from 'three';
const own = THREE.BatchedMesh.prototype, M = new THREE.Matrix4(), P = new THREE.Matrix4(), S = new THREE.Sphere(), F = new THREE.Frustum();
/** Give it any BatchedMesh that is not sorted. Members may still be moved, hidden, added or given another model. */
export function quick(b) {
  let ball = new Float32Array(0), of = new Int32Array(0); let last = null; const move = b.setMatrixAt, reshape = b.setGeometryAt;
  b.setMatrixAt = function (i, m) { if (i < of.length) of[i] = -1; return move.call(this, i, m); };
  b.setGeometryAt = function (...a) { of.fill(-1); return reshape.apply(this, a); };
  b._updateDrawParameters = function (camera, geometry, material, format = 'multiDraw', ids = this._indirectTexture) {
    if (format !== 'multiDraw' || !this.perObjectFrustumCulled || this.sortObjects || material.wireframe || camera.isArrayCamera) return own._updateDrawParameters.call(this, camera, geometry, material, format, ids);
    const info = this._instanceInfo, geos = this._geometryInfo, starts = this._multiDrawStarts, counts = this._multiDrawCounts, list = ids.image.data, size = geometry.index ? geometry.index.array.BYTES_PER_ELEMENT : 1; let n = 0, other = false;
    if (of.length < info.length) { const m = Math.max(info.length, this.maxInstanceCount), a = new Float32Array(m * 4), c = new Int32Array(m).fill(-1); a.set(ball); c.set(of); ball = a; of = c; }
    F.setFromProjectionMatrix(P.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld), camera.coordinateSystem, camera.reversedDepth); const [p, q, r, s, t, u] = F.planes;
    for (let i = 0; i < info.length; i++) {
      const e = info[i]; if (!e.visible || !e.active) continue; const g = e.geometryIndex, o = i * 4;
      if (of[i] !== g) { this.getMatrixAt(i, M); this.getBoundingSphereAt(g, S).applyMatrix4(M); ball[o] = S.center.x; ball[o + 1] = S.center.y; ball[o + 2] = S.center.z; ball[o + 3] = -S.radius; of[i] = g; }
      const x = ball[o], y = ball[o + 1], z = ball[o + 2], d = ball[o + 3];
      if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < d || q.normal.x * x + q.normal.y * y + q.normal.z * z + q.constant < d || r.normal.x * x + r.normal.y * y + r.normal.z * z + r.constant < d
        || s.normal.x * x + s.normal.y * y + s.normal.z * z + s.constant < d || t.normal.x * x + t.normal.y * y + t.normal.z * z + t.constant < d || u.normal.x * x + u.normal.y * y + u.normal.z * z + u.constant < d) continue;
      const G = geos[g]; starts[n] = G.start * size; counts[n] = G.count; if (list[n] !== i) { list[n] = i; other = true; } n++;
    }
    if (other || ids !== last) ids.needsUpdate = true; last = ids; this._multiDrawCount = n; this._mergedDrawCount = 0; this._multiDrawBytesPerElement = size; this._visibilityChanged = false;
  };
  return b;
}
/** One big still mesh as a BatchedMesh of squares, so that what lies behind the rider is not drawn. */
export function squares(g, material, side) {
  const X = g.attributes.position, ix = g.index.array, cut = new Map();
  for (let i = 0; i < ix.length; i += 3) { const k = Math.floor(X.getX(ix[i]) / side) * 4096 + Math.floor(X.getZ(ix[i]) / side); let l = cut.get(k); if (!l) cut.set(k, l = []); l.push(ix[i], ix[i + 1], ix[i + 2]); }
  const parts = [...cut.values()].map(l => {
    const to = new Map(), I = new Uint32Array(l.length); l.forEach((v, i) => { let n = to.get(v); if (n === undefined) to.set(v, n = to.size); I[i] = n; }); const q = new THREE.BufferGeometry();
    for (const n in g.attributes) { const a = g.attributes[n], s = a.itemSize, d = new a.array.constructor(to.size * s); let o = 0; for (const v of to.keys()) for (let k = 0; k < s; k++) d[o++] = a.array[v * s + k]; q.setAttribute(n, new THREE.BufferAttribute(d, s, a.normalized)); }
    return q.setIndex(new THREE.BufferAttribute(I, 1)); });
  const b = new THREE.BatchedMesh(parts.length, parts.reduce((n, q) => n + q.attributes.position.count, 0), ix.length, material); b.sortObjects = false; b.frustumCulled = false; M.identity(); for (const q of parts) b.setMatrixAt(b.addInstance(b.addGeometry(q)), M); return quick(b);
}
