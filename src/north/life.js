// Life in the north: cars, vans, buses and people on foot, on whatever tiles are loaded. life-roads.js knows the ways, life-cars.js drives, life-people.js walks.
// life-fast.js is the motorway, life-models.js the bicycle and the lorry.
//   tile(t, on)       a tile has arrived (call it while t.data.items is still there: shops, bus stops, lights and houses are read from it) or leaves
//   obstacles         rounds { x, z, r } near the rider, for the bike; vehicles: for the sound
import * as THREE from 'three';
import { roadNet } from './life-roads.js';
import { makeTraffic } from './life-cars.js';
import { makePeople } from './life-people.js';
const { sin, cos, abs, min, hypot, ceil, atan, tan, acos, PI } = Math;

/** What the rider can see: the view, and the houses that stand in it. Nobody comes or goes where seen() says yes. */
function sight(ctx, net) {
  const { W } = ctx, f = new THREE.Vector3(), e = new THREE.Vector3(); let half = 1;
  const me = { x: 0, y: 0, z: 0, zoom: 1,
    look(cam) { cam.getWorldPosition(e); cam.getWorldDirection(f); const l = hypot(f.x, f.z) || 1; f.x /= l; f.z /= l; half = atan(tan(cam.fov * PI / 360) * cam.aspect) + .06; me.x = e.x; me.y = e.y; me.z = e.z; me.zoom = min(68, cam.fov) / 68; },
    front(x, z, r) { const dx = x - e.x, dz = z - e.z, d = hypot(dx, dz) || 1; return dx * f.x + dz * f.z > d * cos(min(3.1, half + r / d)); },
    /** in the picture, or near enough to throw a shadow into it */
    draw(x, z, r) { const d = hypot(x - e.x, z - e.z); return d < 40 + r || d < 420 && me.front(x, z, r); },
    /** h metres tall at x, z: on the screen, not behind a house, and nearer than `far`; within `near` metres always */
    seen(x, z, h, near, far) { const dx = x - e.x, dz = z - e.z, d = hypot(dx, dz); if (d < near) return true; if (d > far || acos((dx * f.x + dz * f.z) / d) > half + .12) return false; const y = W.ground(x, z) + h, n = ceil(d / 2.2); for (let k = 1; k < n; k++) { const t = k / n; if (net.roof(e.x + dx * t, e.z + dz * t) > e.y + (y - e.y) * t) return false; } return true; } };
  return me;
}

export async function create(ctx) {
  const group = new THREE.Group(), net = roadNet(ctx), eyes = sight(ctx, net), cars = await makeTraffic(ctx, net, eyes), people = makePeople(ctx, net, eyes); group.name = 'north life'; group.add(cars.group); if (people) group.add(people.group);
  const rider = { x: 0, z: 0, fx: 0, fz: -1, v: 0, road: false }, { W } = ctx, obstacles = [], pool = [], was = { x: 1e9, z: 0 }, none = []; let hush = false, fresh = 0;
  const give = (x, z, r) => { const o = pool[obstacles.length] ??= { x: 0, z: 0, r: 0 }; o.x = x; o.z = z; o.r = r; obstacles.push(o); };
  return {
    group, obstacles, vehicles: cars.all, net, cars, people, tile(t, on) { net.tile(t, on); cars.fast.tile(t, on); }, setOrigin(x, z) { cars.origin(x, z); people?.origin(x, z); },
    get stats() { return { cars: cars.count, people: people?.count ?? 0, wanted: people?.target ?? 0, motor: cars.fast.count, bikes: cars.bikes, ...net.size }; },
    update(dt, time) {
      dt = min(dt, .1); const p = ctx.player, h = p.heading; rider.x = p.pos.x; rider.z = p.pos.z; rider.fx = sin(h); rider.fz = -cos(h); rider.v = abs(p.speed || 0); if (!Number.isFinite(rider.x + rider.z)) return; eyes.look(ctx.camera);
      const jump = hypot(rider.x - was.x, rider.z - was.z) > 60; was.x = rider.x; was.z = rider.z; if (jump) fresh = 1;
      // After a jump the streets round the rider are read at once, behind the curtain, and everyone is put in place. Later there is a little time for it in every frame.
      const more = fresh > 0 && net.work(60, rider.x, rider.z, 330); if (!more) net.work(.25, rider.x, rider.z); if (!net.lanes.size && !net.feet.size) { if (!hush) { cars.hide(); people?.hide(); group.visible = false; obstacles.length = 0; hush = true; } return; } hush = false; group.visible = true; if (people) people.group.visible = true;
      const now = fresh && !(more && fresh++ < 12) && !ctx.north?.busy; people?.update(dt, rider, now, time, cars); rider.road = W.surface(rider.x, rider.z) === 1; cars.update(dt, time, rider, now, people?.onRoad ?? none); if (now) fresh = 0;
      obstacles.length = 0; for (const v of cars.all) if (v.on && abs(v.x - rider.x) < 40 && abs(v.z - rider.z) < 40) for (const c of v.c) give(c.x, c.z, c.r); for (const v of cars.motor) if (v.on && abs(v.x - rider.x) < 40 && abs(v.z - rider.z) < 40 && abs(v.y - W.ground(rider.x, rider.z)) < 2) for (const c of v.c) give(c.x, c.z, c.r); if (people) for (const o of people.obstacles) give(o.x, o.z, o.r);
    }
  };
}
