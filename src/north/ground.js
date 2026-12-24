// The ground of the north: one mesh a tile, with the look (and the shader program) of the centre. The numbers come from ground-worker.js; every mesh is measured from its tile's corner, so that nothing trembles ten kilometres out.
import * as THREE from 'three';
import { kerbMeshes } from '../kerbs.js';
import { cityLight } from '../world.js';
const T = 240, WRAP = 2000, NEAR = 300, KERBS = 190;
/** Place in a square of 2 km that repeats: the shader's noise does the same. */
export const wrap = v => v - WRAP * Math.round(v / WRAP);

export function grounds(ctx) {
  const { renderer, camera } = ctx, { skin, maps } = ctx.mods.ground, group = new THREE.Group(), spare = [], none = new THREE.DataTexture(new Uint8Array(4), 1, 1), live = new Set(); none.needsUpdate = true; group.name = 'north ground'; group.renderOrder = 1;
  const picture = () => { const t = new THREE.Texture(); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };
  // the stones and the yellow lines are made once, for open sky, and shared by all tiles
  const flat = { chains: [{ v: [0, 1], loop: false }], side: 1 }, [granite, lines] = [...new Set(kerbMeshes({ W: { ...ctx.NW, ground: () => 0 } }, flat, new Float32Array([0, 0, 0, 1, 0, 0]), maps, () => 0).children.map(o => o.material))];
  // white paint: worn by tyres, thinned out rather than flickering when a line is narrower than a pixel
  const white = cityLight(new THREE.MeshStandardMaterial({ roughness: .7, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), ctx.NW), before = white.onBeforeCompile;
  white.onBeforeCompile = (s, r) => { before(s, r); s.uniforms.uFar = ctx.shadowFar; s.vertexShader = 'attribute vec4 aK; varying vec4 vK; varying vec2 vQ; varying float vD;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvK = aK; vQ = position.xz; vD = -mvPosition.z;');
    s.fragmentShader = 'varying vec4 vK; varying vec2 vQ; varying float vD; uniform vec2 uFar; float kh(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float kn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(kh(i), kh(i + vec2(1, 0)), f.x), mix(kh(i + vec2(0, 1)), kh(i + vec2(1, 1)), f.x), f.y); }\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float f = max(fwidth(vK.x), 1e-4), a = clamp((vK.y - abs(vK.x)) / f + .5, 0., 1.) * min(1., 2. * vK.y / f), g = kn(vQ * 31.) * .55 + kn(vQ * 9.) * .45, old = kn(vQ * .11 + 3.); a *= mix(.86, smoothstep(.2, .42, g + .22 * (1. - old)), clamp(1.3 - f * 60., 0., 1.)); diffuseColor.rgb = vec3(.56, .56, .53) * (.8 + .25 * old); diffuseColor.a = a * .92; }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float far = mix(1., vK.z, smoothstep(uFar.x, uFar.y, vD)); reflectedLight.directDiffuse *= far; reflectedLight.directSpecular *= far; }'); }; white.customProgramCacheKey = () => 'northwhite';
  /** Skins (a material and its pictures) are used again: a tile then costs no new shader and no new memory. */
  const fresh = () => { const u = { tA: { value: picture() }, tB: { value: picture() }, tC: { value: none }, tDir: { value: new THREE.DataTexture(new Uint8Array(T * T / 2), T / 2, T / 2, THREE.RGFormat) }, uBox: { value: new THREE.Vector4(0, 0, T, T) }, uOff: { value: new THREE.Vector2() }, uEye: { value: new THREE.Vector3() }, uCity: { value: 0 } }; u.tDir.value.unpackAlignment = 1; return { u, mat: skin(u), odd: null }; };
  const up = n => { const a = new Int8Array(n / 3 * 4); for (let i = 1; i < a.length; i += 4) a[i] = 127; return a; };
  const pick = odd => { const i = spare.findIndex(s => !!s.odd === odd); return i >= 0 ? spare.splice(i, 1)[0] : spare.pop() ?? fresh(); };   // one that has the third picture, if that is needed: so their number settles
  const upload = (t, bitmap) => { t.image = bitmap; t.needsUpdate = true; renderer.initTexture(t); bitmap.close?.(); };
  const geometry = (d, box) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.p, 3)); g.setAttribute('normal', d.n instanceof Int8Array ? new THREE.BufferAttribute(d.n, 4, true) : new THREE.BufferAttribute(d.n, 3)); if (d.c) g.setAttribute('cls', new THREE.BufferAttribute(d.c, 1)); if (d.k) g.setAttribute('aK', new THREE.BufferAttribute(d.k, d.k.length / d.p.length * 3)); g.setIndex(new THREE.BufferAttribute(d.i, 1)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return g; };

  /** The steps that put a tile on the ground, one a frame if need be. */
  function steps(t) {
    const d = t.data, s = t.skin = pick(!!d.c), box = new THREE.Box3(new THREE.Vector3(0, d.lo - 3.2, 0), new THREE.Vector3(T, d.hi + .2, T)), mesh = (g, mat, order = 0) => { const o = new THREE.Mesh(g, mat); o.position.set(t.x, 0, t.z); o.receiveShadow = true; o.updateMatrix(); o.matrixAutoUpdate = false; o.renderOrder = order; o.visible = false; group.add(o); o.updateMatrixWorld(true); return o; };
    return [
      () => upload(s.u.tA.value, d.a), () => upload(s.u.tB.value, d.bb),
      () => { if (d.c) { s.odd ??= picture(); upload(s.odd, d.c); s.u.tC.value = s.odd; } else s.u.tC.value = none; const l = s.u.tDir.value; l.image.data.set(d.dir); l.needsUpdate = true; const x = wrap(t.x), z = wrap(t.z); s.u.uOff.value.set(x, z); s.u.uBox.value.set(x, z, T, T); },
      () => { t.far = mesh(geometry(d.far, box), s.mat); t.near = mesh(geometry(d.near, box), s.mat); t.kerbs = d.kerbs.map((k, i) => mesh(geometry(k, box), i ? lines : granite, i ? -6 : 0)); if (d.marks.i.length) { const g = geometry({ ...d.marks, n: up(d.marks.p.length) }, box); t.marks = mesh(g, white, -5); } t.box = box; live.add(t); d.a = d.bb = d.c = d.dir = d.near = d.far = d.kerbs = d.marks = null; show(t); },
    ];
  }
  function remove(t) { if (t.far) { live.delete(t); for (const o of [t.far, t.near, ...t.kerbs, ...(t.marks ? [t.marks] : [])]) { group.remove(o); o.geometry.dispose(); } t.far = t.near = t.kerbs = t.marks = null; } if (t.skin) { spare.push(t.skin); t.skin = null; } if (t.data) for (const k of ['a', 'bb', 'c']) t.data[k]?.close?.(); }
  function show(t) {
    const e = camera.position, dx = Math.max(t.x - e.x, 0, e.x - t.x - T), dz = Math.max(t.z - e.z, 0, e.z - t.z - T), d = Math.hypot(dx, dz), H = ctx.horizon, on = d < 40 || !H || H.sees(t.x + T / 2, t.z + T / 2, T * .71, t.data.hi + 1);
    const close = d < NEAR + (t.close ? 25 : 0); t.close = close; t.near.visible = on && close; t.far.visible = on && !close; if (t.marks) t.marks.visible = on && close; for (const k of t.kerbs) k.visible = on && d < KERBS; t.skin.u.uEye.value.set(e.x - t.x + t.skin.u.uOff.value.x, e.y, e.z - t.z + t.skin.u.uOff.value.y);
  }
  return { group, steps, remove, update() { for (const t of live) show(t); }, get size() { return { live: live.size, spare: spare.length, odd: spare.filter(s => s.odd).length + [...live].filter(t => t.skin.odd).length }; } };
}
