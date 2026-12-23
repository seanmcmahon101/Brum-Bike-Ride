// node dev/road-views.mjs [n] [seed]   Prints n views from the middle of named streets, spread over the whole map, for dev/tour.mjs: what a rider really sees, not hand-picked spots.
import fs from 'node:fs';
const n = +(process.argv[2] || 16); let seed = +(process.argv[3] || 5); const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, S = JSON.parse(fs.readFileSync('public/world/names.json')).streets, all = [];
for (const [name, ls] of Object.entries(S)) for (const l of ls) for (let i = 2; i < l.length; i += 2) { const dx = l[i] - l[i - 2], dz = l[i + 1] - l[i - 1], L = Math.hypot(dx, dz); for (let t = 4; t < L; t += 12) all.push([l[i - 2] + dx * t / L, l[i - 1] + dz * t / L, Math.round(Math.atan2(dx, -dz) * 180 / Math.PI), name]); }
const got = []; for (let k = 0; k < 4000 && got.length < n; k++) { const a = all[R() * all.length | 0]; if (Math.abs(a[0]) < 690 && Math.abs(a[1]) < 570 && got.every(g => Math.hypot(g[0] - a[0], g[1] - a[1]) > 1500 / Math.sqrt(n) * .55)) got.push(a); }
console.log(got.map(([x, z, y, m]) => `${m.replace(/\W/g, '')}_${Math.round(x)}_${Math.round(z)}=${x.toFixed(1)},${z.toFixed(1)},1.7,${y},1`).join(' '));
