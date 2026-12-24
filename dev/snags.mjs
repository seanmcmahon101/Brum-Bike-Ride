// node dev/snags.mjs [m/s] [list]   Rides every named street in the centre and the way to Sutton with W held, faster than real time, on the road and beside it, and reports every place where the bike suddenly loses speed, and why. Needs the dev server.
import puppeteer from 'puppeteer-core';
const pace = Number(process.argv[2] ?? 9), all = process.argv[3], b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 100000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage(); await p.setViewport({ width: 480, height: 270 }); await p.goto('http://localhost:5199/?go=1'); await p.waitForFunction('window.__ready', { timeout: 90000 }); if (pace > 9) await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW');
  const r = await p.evaluate(async (pace) => {
    const c = window.__ctx, B = c.mods.bike, S = B.state, W = c.W, raf = () => new Promise(r => requestAnimationFrame(r)), ev = [], sum = { metres: 0, seconds: 0, stops: 0, slams: 0, stuck: 0, lift: 0 }; let real = B.update; B.update = () => {};
    const lines = Object.entries(W.names.streets).flatMap(([n, l]) => l.map(q => [n, q])).filter(([, l]) => { let L = 0; for (let i = 0; i + 3 < l.length; i += 2) L += Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]); return L > 25; });
    const end = performance.now() + 45000;
    async function ride(name, l, off) {
      const P = []; for (let i = 0; i + 3 < l.length; i += 2) { const dx = l[i + 2] - l[i], dz = l[i + 3] - l[i + 1], L = Math.hypot(dx, dz) || 1, n = Math.ceil(L / 2); for (let k = 0; k < n; k++) P.push([l[i] + dx * k / n - dz / L * off, l[i + 1] + dz * k / n + dx / L * off]); } if (P.length < 8) return;
      if (W.surface(...P[2]) === 0) return; S.x = P[2][0]; S.z = P[2][1]; B.goTo(P[2][0], P[2][1], Math.atan2(P[4][0] - P[2][0], P[2][1] - P[4][1])); if (c.north?.busy) { return; } S.v = Math.min(pace, 6); let at = 2, stop = 0, prev = S.v, hist = [], held = 0;
      for (let t = 0; t < P.length * 2 / pace * 1.6 + 2; t += 1 / 60) {
        while (at < P.length - 1 && Math.hypot(P[at][0] - S.x, P[at][1] - S.z) < 3 + S.v * .35) at++; if (at >= P.length - 1) break; const a = Math.atan2(P[at][0] - S.x, S.z - P[at][1]), e = Math.atan2(Math.sin(a - S.h), Math.cos(a - S.h)); S.h += Math.max(-1.5, Math.min(1.5, e * 4)) / 60; const x0 = S.x, z0 = S.z, y0 = S.vy; if (S.v > pace) S.v = pace; const v0 = S.v; real(1 / 60, c.time += 1 / 60); sum.metres += Math.hypot(S.x - x0, S.z - z0); sum.seconds += 1 / 60; sum.lift = Math.max(sum.lift, Math.abs(S.vy));
        hist.push(S.v); if (hist.length > 15) hist.shift(); if (hist[0] - S.v > 3 && !stop) {
          stop = 1; sum.stops++; if (S.v < 1) sum.slams++; const s = Math.sin(S.h), k = -Math.cos(S.h), slope = (W.ground(S.x + s * 1.2, S.z + k * 1.2) - W.ground(S.x - s * .4, S.z - k * .4)) / 1.6, front = [S.x + s * 1.3, S.z + k * 1.3], obs = [c.mods.traffic, c.mods.people, c.mods.street].flatMap((m, i) => (m?.obstacles ?? []).filter(o => Math.hypot(o.x - S.x - s * .7, o.z - S.z - k * .7) < o.r + 1.25).map(o => ['traffic', 'people', 'street'][i] + ' r' + o.r.toFixed(2))); let wall = 0; for (let q = -3; q <= 3; q++) for (let w = -3; w <= 3; w++) if ([0, 5].includes(W.surface(front[0] + q * .3, front[1] + w * .3))) wall++;
          ev.push([name, off, Math.round(S.x), Math.round(S.z), +hist[0].toFixed(1), +S.v.toFixed(1), 'surf ' + S.surf, 'slope ' + slope.toFixed(2), 'wall ' + wall, obs.join(',') || '-']); }
        if (stop && ++stop > 40) stop = 0; held = S.v < .5 ? held + 1 : 0; if (held > 60) { sum.stuck++; break; } } }
    for (const off of [0, 2.5, -2.5, 5, -5]) for (const [n, l] of lines) { if (performance.now() > end) break; await ride(n, l, off); if (Math.random() < .05) await raf(); }
    return { sum, ev, lines: lines.length };
  }, pace);
  const why = e => +e[7].slice(6) > .3 || +e[7].slice(6) < -.3 || e[6] === 'surf 4' ? 'slope or steps' : e[9] !== '-' ? e[9].split(' ')[0] : e[8] !== 'wall 0' ? 'wall' : 'other', n = {}; for (const e of r.ev) n[why(e)] = (n[why(e)] ?? 0) + 1; for (const k in r.sum) r.sum[k] = +r.sum[k].toFixed(1); console.log(pace, 'm/s', JSON.stringify(r.sum), 'why', JSON.stringify(n)); for (const e of r.ev.slice(0, all ? 999 : 30)) console.log(why(e), '|', e.join(' '));
} finally { await b.close(); }
