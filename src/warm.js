// The graphics card finishes a shader only when it is first drawn, and that can hold up the picture for half a second: a stutter when the first bus or cyclist turns up. So everything is drawn once behind the curtain, a hundred things at a time.
const LAYER = 31, LOT = 100;
export async function warm(ctx, render) {
  const { scene, camera, sun } = ctx, was = [], counts = [], drawn = [], lights = new Set(), seen = new Set();
  ctx.mods.bike?.group?.traverse(o => seen.add(o));   // the bike is in the very first picture anyway, and not ready before it
  scene.traverse(o => { if (o.isLight) { o.layers.enable(LAYER); for (let p = o; p; p = p.parent) lights.add(p); } });
  scene.traverse(o => { if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite) || lights.has(o) || seen.has(o) || !o.geometry.attributes.position) return;
    // one of each kind is enough: the same paint on the same sort of mesh is the same shader
    const kind = [o.material].flat().map(m => m.uuid).join() + '|' + (o.customDepthMaterial?.uuid ?? '') + '|' + Object.keys(o.geometry.attributes).join() + '|' + o.castShadow + o.receiveShadow + !!o.instanceColor; if (seen.has(kind)) return;
    for (let p = o; p; p = p.parent) if (!p.visible && lights.has(p)) return;   // another lamp switched on would change every shader
    seen.add(kind); drawn.push(o); });
  for (const o of drawn) { for (let p = o; p; p = p.parent) if (!p.visible) { was.push(p); p.visible = true; } if (o.isInstancedMesh && !o.count && o.instanceMatrix.count) { counts.push(o); o.count = 1; } }
  const cull = drawn.filter(o => o.frustumCulled), mask = camera.layers.mask; for (const o of cull) o.frustumCulled = false;
  try {
    camera.layers.set(LAYER);
    for (let i = 0; i < drawn.length; i += LOT) { const lot = drawn.slice(i, i + LOT); for (const o of lot) o.layers.enable(LAYER); sun.shadow.needsUpdate = true; render(); for (const o of lot) o.layers.disable(LAYER); await new Promise(r => setTimeout(r)); }
  } finally { camera.layers.mask = mask; for (const o of cull) o.frustumCulled = true; for (const o of counts) o.count = 0; for (const o of was) o.visible = false; sun.shadow.needsUpdate = true; }
  return drawn.length;
}
