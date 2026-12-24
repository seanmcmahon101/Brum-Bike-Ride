// The graphics card finishes a shader only when it is first drawn, and that can hold up the picture for half a second: a stutter when the first bus or cyclist turns up. So one of each kind of thing is drawn once on a layer of its own, a few with each picture, while the rider looks at the start screen.
const LAYER = 31;
/** One of each kind that has not been drawn this way before. */
function kinds(ctx, seen) {
  const l = [], bike = new Set(), lights = new Set(); ctx.mods.bike?.group?.traverse(o => bike.add(o));   // the bike is in the very first picture anyway
  ctx.scene.traverse(o => { if (o.isLight) { o.layers.enable(LAYER); for (let p = o; p; p = p.parent) lights.add(p); } });
  ctx.scene.traverse(o => { if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite) || lights.has(o) || bike.has(o) || !o.geometry.attributes.position) return;
    // the same paint on the same sort of mesh is the same shader
    const kind = [o.material].flat().map(m => m.uuid).join() + '|' + (o.customDepthMaterial?.uuid ?? '') + '|' + Object.keys(o.geometry.attributes).join() + '|' + o.castShadow + o.receiveShadow + !!o.instanceColor; if (seen.has(kind)) return;
    for (let p = o; p; p = p.parent) if (!p.visible && lights.has(p)) return;   // another lamp switched on would change every shader
    seen.add(kind); l.push(o); }); return l;
}
/** Draws these once, and leaves everything as it was. */
function draw({ camera, sun }, render, lot) {
  const shown = [], counts = [], cull = lot.filter(o => o.frustumCulled), mask = camera.layers.mask, had = lot.filter(o => o.layers.mask & 1 << LAYER);
  for (const o of lot) { for (let p = o; p; p = p.parent) if (!p.visible) { shown.push(p); p.visible = true; } if (o.isInstancedMesh && !o.count && o.instanceMatrix.count) { counts.push(o); o.count = 1; } o.frustumCulled = false; o.layers.enable(LAYER); }
  try { camera.layers.set(LAYER); sun.shadow.needsUpdate = true; render(); } finally { camera.layers.mask = mask; for (const o of lot) if (!had.includes(o)) o.layers.disable(LAYER); for (const o of cull) o.frustumCulled = true; for (const o of counts) o.count = 0; for (const o of shown) o.visible = false; sun.shadow.needsUpdate = true; }
}
/** lot: how many at a time, one lot between two pictures. Returns how many were drawn. */
export async function warm(ctx, render, lot = 4) {
  const l = kinds(ctx, new Set()); for (let i = 0; i < l.length; i += lot) { await new Promise(r => requestAnimationFrame(r)); draw(ctx, render, l.slice(i, i + lot)); } return l.length;
}
