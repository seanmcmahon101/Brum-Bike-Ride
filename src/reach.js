// Fine detail of the centre (stains and patches on the road, the first depth pass of the walls) is only worth drawing nearby. A mesh with userData.reach is hidden beyond that many metres.
export function reach(ctx) {
  const all = []; for (const k in ctx.mods) ctx.mods[k].group?.traverse(o => { if (!o.userData.reach) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); all.push({ o, c: g.boundingSphere.center, r: (g.boundingSphere.radius + o.userData.reach) ** 2 }); });
  return () => { const p = ctx.camera.position; for (const { o, c, r } of all) o.visible = (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < r; };
}
