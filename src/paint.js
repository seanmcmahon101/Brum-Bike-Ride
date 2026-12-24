// The three great wall shaders (centre, big buildings, houses) take a graphics driver many seconds to build, most of all on Windows. Each has a stand-in: the same walls without the rooms behind the glass and
// the street mirrored in it. The ride starts with the stand-ins; the full ones are built in the background and take their place, all at once, when they are ready. A phone keeps the stand-ins: they are also quicker to draw.
import * as THREE from 'three';
/** Gives a material a stand-in: edit(fragment shader, cut) returns the simpler shader. */
export function standIn(mat, edit) {
  const l = mat.clone(), key = mat.customProgramCacheKey, cut = (f, a, z, by = '') => { const i = f.indexOf(a), j = i < 0 ? -1 : f.indexOf(z, i); if (j < 0) { console.warn('stand-in: the shader no longer has ' + a.slice(0, 50)); return f; } return f.slice(0, i) + by + f.slice(j); };
  l.onBeforeCompile = (s, r) => { mat.onBeforeCompile(s, r); s.fragmentShader = edit(s.fragmentShader, cut); }; l.customProgramCacheKey = () => key.call(mat) + '-light'; mat.userData.light = l; return mat;
}
/** Instead of the mirrored street: glass that is a little darker than the sky. */
export const NOSTREET = [/if \(gRf > \.\d+\) \{ vec4 o = [^}]*\}/, 'iblRadiance = mix(iblRadiance, vec3(.13, .14, .16), gRf * .65);'];

/** Builds the programs of each part of the city as soon as the part is there, while the next one is being made. */
export function painter(ctx, target) {
  const { renderer, scene, camera } = ctx, early = !ctx.q.has('serial'), all = ctx.q.has('full'), P = renderer.properties, ready = m => { const p = P.get(m).currentProgram; return !p || p.isReady(); };
  const seen = new Set(), great = new Map(), depths = new Map(), dark = new THREE.WebGLRenderTarget(1, 1); let busy = null;
  const into = (t, f) => { const old = renderer.getRenderTarget(); renderer.setRenderTarget(t); try { f(); } finally { renderer.setRenderTarget(old); } };
  /** compile() for a list of [mesh, material]: it only wants something to walk through. */
  const build = list => { const walk = f => { for (const [o, m] of list) f(Object.create(o, { material: { value: m } })); }; renderer.compile({ traverse: walk, traverseVisible() { } }, camera, scene); for (const [, m] of list) seen.add(m); };
  /** What the shadow pass will wear on this mesh, chosen as three.js does (WebGLShadowMap, getDepthMaterial). */
  function depth(o, m) {
    const side = m.shadowSide ?? [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide][m.side], own = o.customDepthMaterial; if (own) { Object.assign(own, { side, map: m.map ?? null, alphaMap: m.alphaMap ?? null, alphaTest: m.alphaTest }); return own; }
    const cut = m.map || m.alphaMap, k = side + (cut ? m.uuid : ''); let d = depths.get(k); if (!d) { d = new THREE.MeshDepthMaterial({ side }); if (cut) { d.map = m.map; d.alphaMap = m.alphaMap; d.alphaTest = m.alphaTest; } depths.set(k, d); } return d;
  }
  return {
    /** Call it for each new group, before it is drawn for the first time. */
    add(group) {
      if (!early || !group) return; const face = [], shade = [];
      group.traverse(o => {
        if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return; const l = o.material.userData?.light;
        if (l && !all) { const m = o.material; o.material = l; if (!ctx.phone) { let e = great.get(m); if (!e) great.set(m, e = { l, on: [] }); e.on.push(o); } }
        for (const m of [o.material].flat()) { if (!m || o.userData.painted) continue; face.push([o, m]); if (o.castShadow && o.isMesh) shade.push([o, depth(o, m)]); } o.userData.painted = true;
      });
      into(target(), () => build(face)); { const { fog } = scene; scene.fog = null; try { into(dark, () => build(shade)); } finally { scene.fog = fog; } }   // the shadow pass knows no fog
    },
    /** Resolves when everything can be drawn without waiting, or after ms: how many cannot. */
    async ready(ms) { const end = performance.now() + ms; let l = [...seen]; while ((l = l.filter(m => !ready(m))).length && performance.now() < end) await new Promise(r => setTimeout(r, 15)); seen.clear(); return l.length; },
    /** Now and then, once the ride is on: builds the great walls one after the other and puts each up when it is ready. */
    update() {
      if (!busy) { const n = great.entries().next().value; if (!n) return; busy = n; into(target(), () => build([[n[1].on[0], n[0]]])); return; } const [m, e] = busy; if (!ready(m)) return;
      for (const o of e.on) o.material = m; great.delete(m); busy = null; e.l.dispose(); console.log('walls in full after', Math.round(performance.now()) + ' ms');
    },
    get waiting() { return great.size; }
  };
}
