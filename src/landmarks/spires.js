// Two churches that the survey only knows as boxes: St Paul's in the Jewellery Quarter (Georgian stone, a Grecian steeple of 1823) and St Chad's Cathedral (Pugin, 1841, thin red brick with two broach spires).
// The walls are ordinary blocks (see brum.js); here are the roofs, gables, towers and spires. Widths come from the map; the heights of the spires are estimated.
import { arched, rectUp } from './kit.js';
import { cornice, surround, voussoirs } from './orders.js';
const PI = Math.PI, OCT = { a0: PI / 8, a1: PI / 8 + 2 * PI, crease: 20 }, flat = Math.cos(PI / 8);
const box = (x0, z0, x1, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];

export function stPauls(S, W) {
  const O = [-397.4, -508.2], yaw = -.68, M = S.stone, y0 = W.y(O[0], O[1]), at = (a = 0, z = 0) => S.at(O[0] + Math.sin(yaw) * z, y0, O[1] + Math.cos(yaw) * z, yaw + a), T = 4.1, C = -4.2, TONE = [.56, .5, .4];
  at(); M.tone(...TONE);
  // low slate roof between two pediments
  const E = 11.5, R = 15.4, B = 9.35; for (const [z, a] of [[-.25, 0], [-29.2, PI]]) { S.at(O[0] + Math.sin(yaw) * z, y0, O[1] + Math.cos(yaw) * z, yaw + a); M.wall([[-B, E], [B, E], [0, R + .3]], [], 0, 0); }
  at(); S.slate.tone(1).plane([B, E, -.25], [B, E, -29.2], [0, R, -29.2], [0, R, -.25]); S.slate.plane([-B, E, -29.2], [-B, E, -.25], [0, R, -.25], [0, R, -29.2]);
  // square tower: door stage, clock stage
  at(0, C); M.sweep(box(-T, -T, T, T), [[.25, -1], [.25, 1.1], [.12, 1.3], [.12, 10.9], [.3, 11.1], [.3, 11.5], [0, 11.7], [0, 18.4], ...cornice(18.4, .8, .7, -.5)], { closed: true });
  for (let k = 0; k < 4; k++) { at(k * PI / 2, C); const o = Array.from({ length: 20 }, (_, i) => [Math.cos(i * PI / 10) * 1.15, 15 + Math.sin(i * PI / 10) * 1.15]); S.decor.tone(1).decal([-1.15, 13.85, T + .05], [1.15, 13.85, T + .05], [1.15, 16.15, T + .05], [-1.15, 16.15, T + .05], [.25, .75, .5, 1]); surround(M, o, T, { w: .3, d: .2, foot: false }); }
  at(0, C); const d = arched(0, .3, 2, 3.6, 10); S.wood.tone(.05, .03, .02).wall(d, [], T + .14); surround(M, d, T + .12, { w: .4, d: .22 });
  const w = arched(0, 6.6, 1.7, 8.9, 10); S.glass.pane(w, T + .14, .4, .45, .5); surround(M, w, T + .12, { w: .3, d: .16 });
  // octagon with louvres, lantern, spire
  M.floor(box(-T, -T, T, T), 19.15); M.lathe([[4.1, 19.1], [4.1, 20.3], [3.8, 20.5], [3.8, 26.2], ...cornice(26.2, .7, .6, -1).map(([o, y]) => [3.8 + o, y])], 8, OCT); M.lathe([[2.9, 26.8], [2.9, 27.6], [2.55, 27.8], [2.55, 31], ...cornice(31, .5, .45, -.4).map(([o, y]) => [2.55 + o, y])], 8, OCT);
  for (let k = 0; k < 8; k++) { at(k * PI / 4, C); for (const [r, w, a, b] of [[3.8, 1.5, 21.4, 24.2], [2.55, .85, 28.3, 29.9]]) { const o = arched(0, a, w, b, 8), z = r * flat; S.wood.tone(.05, .048, .042).wall(o, [], z + .02); surround(M, o, z, { w: .2, d: .16 }); } }
  at(0, C); M.lathe([[2.3, 31.4], [2.3, 31.9], [2.05, 32], [.16, 47.4], [.3, 47.6], [.16, 47.9]], 8, OCT); S.gold.lathe([[.05, 47.8], [.05, 49.6]], 6); S.gold.box(-.6, 48.9, -.04, .6, 49, .04);
}

export function stChads(S, W) {
  const O = [101.9, -539.7], yaw = .61, y0 = W.y(108, -531), M = S.brick, D = S.stone, at = (a = 0, x = 0, z = 0) => S.at(O[0] + Math.cos(yaw) * x + Math.sin(yaw) * z, y0, O[1] - Math.sin(yaw) * x + Math.cos(yaw) * z, yaw + a), BR = [.24, .085, .062], BATH = [.6, .52, .38], T = 2.15;
  at(); const E = 12.4, R = 25.5, B = 11.3, Z = -33;
  // one great slate roof over nave and aisles, as in the brick churches of the Baltic, and a narrower one over the chancel
  S.slate.tone(.95); S.slate.plane([B, E, -1.2], [B, E, Z], [0, R, Z], [0, R, -1.2]); S.slate.plane([-B, E, Z], [-B, E, -1.2], [0, R, -1.2], [0, R, Z]);
  const c = 5.6, e = 14, r = 23.5, Y = -45; S.slate.plane([c, e, Z], [c, e, Y], [0, r, Y + 5], [0, r, Z]); S.slate.plane([-c, e, Y], [-c, e, Z], [0, r, Z], [0, r, Y + 5]); S.slate.plane([c, e, Y], [-c, e, Y], [0, r, Y + 5], [0, r, Y + 5]);
  M.tone(...BR); M.sweep([[-c, Z], [-c, Y], [c, Y], [c, Z]].reverse(), [[0, 9], [0, e]]); at(PI, 0, Z); M.wall([[-B, E], [B, E], [0, R]], [], 0, 0);
  // front: gable with the great window and the rose above it
  at(); M.tone(...BR); const win = arched(0, 6.4, 4.4, 11.6, 14, 1.3), door = arched(0, 0, 2.6, 3, 10, 1.3); M.wall([[-4.2, -1], [4.2, -1], [4.2, 18], [0, 26.2], [-4.2, 18]], [], .1, 0); D.tone(...BATH);
  S.glass.pane(win, .13, .3, .4, 0); surround(D, win, .1, { w: .34, d: .24 }); for (const x of [-1.45, 0, 1.45]) D.box(x - .09, 6.4, .1, x + .09, 12.2, .26, 'kb'); S.wood.tone(.09, .035, .02).wall(door, [], .14); surround(D, door, .1, { w: .5, d: .3 });
  const rose = Array.from({ length: 18 }, (_, i) => [Math.cos(i * PI / 9) * .95, 19 + Math.sin(i * PI / 9) * .95]); S.glass.pane(rose, .13, .3, .4, 0); surround(D, rose, .1, { w: .26, d: .2, foot: false });
  for (const s of [-1, 1]) D.quad(...(s > 0 ? [[4.4, 17.8, .34], [4.4, 18.2, -.3], [0, 26.7, -.3], [0, 26.3, .34]] : [[-4.4, 18.2, -.3], [-4.4, 17.8, .34], [0, 26.3, .34], [0, 26.7, -.3]]));
  // the two towers with their slate broach spires
  for (const X of [-6.4, 6.4]) {
    at(0, X, -T + .35); M.tone(...BR).sweep(box(-T, -T, T, T), [[.2, -1.5], [.2, 1.6], [0, 1.9], [0, 27.2]], { closed: true }); D.tone(...BATH); for (const y of [9.6, 18, 27.1]) D.sweep(box(-T, -T, T, T), [[0, y - .16], [.16, y], [.16, y + .14], [0, y + .32]], { closed: true });
    for (let k = 0; k < 4; k++) { at(k * PI / 2, X, -T + .35); M.tone(...BR); for (const s of [-1, 1]) M.box(s * T - .4, -1.5, T, s * T + .4, 17.6, T + .42, 'kb'); for (const [y, h] of [[20, 4.2], [11.4, 3.4]]) for (const x of [-.62, .62]) { const o = arched(x, y, .72, y + h, 8, 1.4); S.wood.tone(.045).wall(o, [], T + .02); surround(D, o, T, { w: .13, d: .1 }); } }
    at(0, X, -T + .35); S.slate.tone(.9).lathe([[T / flat * 1.0, 27.6], [.09, 45.5]], 8, OCT); for (let k = 0; k < 4; k++) { at(k * PI / 2, X, -T + .35); const q = T * Math.tan(PI / 8); S.slate.quad([T, 27.5, T], [T, 27.5, q], [T * .62, 31, T * .62], [T * .62, 31, T * .62]); S.slate.quad([q, 27.5, T], [T, 27.5, T], [T * .62, 31, T * .62], [T * .62, 31, T * .62]); }
    at(0, X, -T + .35); S.gold.lathe([[.05, 45.3], [.05, 47.4]], 6); S.gold.box(-.45, 46.6, -.04, .45, 46.7, .04);
  }
}
