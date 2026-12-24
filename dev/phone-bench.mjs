// node dev/phone-bench.mjs [-q "extra query"] [-s cpu slowdown] [-o out prefix]   What the ride asks of a phone: bytes before the first picture, seconds to get there, memory on the graphics card, and per view calls, triangles, script time (slowed down) and card time.
// Serve the build first: npx vite build && npx vite preview --port 5299 (or set BASE). The card here is a big one: compare its milliseconds only with each other.
import puppeteer from 'puppeteer-core';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; }, base = process.env.BASE ?? 'http://localhost:5299/', extra = arg('-q', ''), slow = +arg('-s', 4), out = arg('-o'), only = arg('-v', '')?.split(',').filter(Boolean), loadOnly = process.argv.includes('-load');   // -load: the start alone, slowed down all the way; otherwise the start is at full speed and only the views are slowed down
const VIEWS = { square: [-163, 112], newstreet: [60, 60], colmore: [-60, -190], aston: [1300, -2000], erdington: [3600, -5600], sutton: [5200, -9200], ladywood: [-1500, 300] };
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
try {
  const p = await b.newPage(), log = []; p.on('pageerror', e => log.push(e.message)); p.on('console', m => { if (m.type() === 'error') log.push(m.text().slice(0, 200)); if (/ ms( at \d+)?$/.test(m.text())) (log.times ??= []).push(m.text()); });
  await p.setViewport({ width: 390, height: 780, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument(() => {
    // count what is handed to the graphics card
    const G = WebGL2RenderingContext.prototype, tex = new WeakMap, buf = new WeakMap, rb = new WeakMap, M = window.__gpu = { tex: 0, buf: 0, rb: 0, list: new Map };
    const BPP = f => ({ 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x822F: 4, 0x81A6: 4, 0x81A5: 2, 0x8CAC: 4, 0x88F0: 4, 0x8C3A: 4, 0x8D62: 2, 0x9278: 1, 0x9279: 1, 0x9274: .5, 0x9275: .5 }[f] ?? 4), SL = {};
    let unit = 0; const bound = {}, B = {}; const w = (n, f) => { const o = G[n]; G[n] = function (...a) { const r = o.apply(this, a); try { f.apply(this, a); } catch { } return r; }; };
    w('activeTexture', u => unit = u); w('bindTexture', (t, x) => bound[t + ':' + unit] = x); w('bindBuffer', (t, x) => B[t] = x); let RB; w('bindRenderbuffer', (t, x) => RB = x);
    const set = (x, n, what) => { if (!x) return; M.tex += n - (tex.get(x) ?? 0); tex.set(x, n); M.list.set(x, [n, what]); };
    w('texStorage2D', (t, l, f, W, H) => { let n = 0; for (let i = 0; i < l; i++) n += Math.max(1, W >> i) * Math.max(1, H >> i) * BPP(f); if (t === 34067) n *= 6; set(bound[t + ':' + unit], n, `${W}x${H} l${l} ${f.toString(16)}`); });
    w('texStorage3D', (t, l, f, W, H, D) => { let n = 0; for (let i = 0; i < l; i++) n += Math.max(1, W >> i) * Math.max(1, H >> i) * BPP(f) * D; set(bound[t + ':' + unit], n, `${W}x${H}x${D} l${l} ${f.toString(16)}`); });
    w('bufferData', function (t, d) { const x = B[t] ?? this.getParameter({ 34962: 34964, 34963: 34965, 35345: 35368 }[t] ?? 34964), n = typeof d === 'number' ? d : d?.byteLength ?? 0; if (!x) return; M.buf += n - (buf.get(x) ?? 0); buf.set(x, n); });
    w('renderbufferStorageMultisample', (t, s, f, W, H) => { const n = s * W * H * BPP(f); M.rb += n - (rb.get(RB) ?? 0); rb.set(RB, n); });
    const dT = G.deleteTexture; G.deleteTexture = function (x) { if (tex.has(x)) { M.tex -= tex.get(x); tex.delete(x); M.list.delete(x); } return dT.call(this, x); }; const dB = G.deleteBuffer; G.deleteBuffer = function (x) { if (buf.has(x)) { M.buf -= buf.get(x); buf.delete(x); } return dB.call(this, x); };
    // time spent in the frame's own script
    const raf = requestAnimationFrame; window.__js = { sum: 0, n: 0, max: 0 }; window.requestAnimationFrame = f => raf(t => { const a = performance.now(); f(t); const d = performance.now() - a; if (window.__at !== t) { __at = t; __js.n++; } __js.sum += d; });
  });
  const cdp = await p.createCDPSession(); await cdp.send('Network.enable'); let bytes = 0; const files = [], url = {}; cdp.on('Network.responseReceived', e => url[e.requestId] = e.response.url); cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; files.push([e.encodedDataLength, url[e.requestId]]); });
  if (loadOnly) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow }); const t0 = Date.now(); await p.goto(base + '?' + (extra ? extra : '')); await p.waitForFunction('window.__ready', { timeout: 150000, polling: 250 });
  console.log(`first picture after ${((Date.now() - t0) / 1000).toFixed(1)} s at ${loadOnly ? slow : 1} x slower, ${(bytes / 1e6).toFixed(1)} MB in ${files.length} files (not compressed by the server); biggest: ${files.sort((x, y) => y[0] - x[0]).slice(0, 8).map(f => (f[0] / 1e6).toFixed(2) + ' ' + (f[1] ?? '').split('/').pop()).join(', ')}`);
  if (process.argv.includes('-files')) { const by = {}; for (const [n, u] of files) { const k = (u ?? '').replace(/.*127.0.0.1:\d+\//, '').replace(/[^\/]*$/, '') + (u ?? '').split('.').pop(); (by[k] ??= [0, 0])[0] += n; by[k][1]++; } console.log(Object.entries(by).sort((a, b) => b[1][0] - a[1][0]).map(([k, v]) => `${k}: ${v[1]} files ${(v[0] / 1e6).toFixed(2)} MB`).join(', ')); }
  console.log((log.times ?? []).filter(t => !/^landmarks:/.test(t)).join(', '));
  const st = await p.evaluate(() => { const r = document.querySelector('.start .big')?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; }); if (st) await p.touchscreen.tap(...st);
  await new Promise(r => setTimeout(r, 1200)); console.log('started', await p.evaluate(() => __ctx.player.started));
  const mem = () => p.evaluate(() => { gc(); const M = __gpu, m = n => Math.round(n / 1048576); return `card ${m(M.tex + M.buf + M.rb)} MB (pictures ${m(M.tex)}, meshes ${m(M.buf)}), heap ${m(performance.memory.usedJSHeapSize)} MB, array buffers included ${m(performance.memory.totalJSHeapSize)}`; });
  console.log(await mem()); console.log('biggest pictures:', await p.evaluate(() => { const by = {}; for (const [n, w] of __gpu.list.values()) { (by[w] ??= [0, 0])[0] += n; by[w][1]++; } return Object.entries(by).sort((a, b) => b[1][0] - a[1][0]).slice(0, 14).map(([w, [n, k]]) => `${k}x ${w}: ${Math.round(n / 1048576)}`).join(' | '); }));
  if (!loadOnly) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  for (const [n, [x, z]] of loadOnly ? [] : Object.entries(VIEWS).filter(v => !only.length || only.includes(v[0]))) {
    const r = await p.evaluate(async (x, z) => {
      const c = __ctx, raf = () => new Promise(r => requestAnimationFrame(r)), gl = c.renderer.getContext(), px = new Uint8Array(4), I = c.renderer.info.render; c.mods.bike.goTo(x, z, 0); do await raf(); while (c.north.busy); const end = performance.now() + 9000; while (!c.north.settled && performance.now() < end) await raf();
      // look round: heaviest of eight directions
      let worst = [0, 0], sum = [0, 0]; const S = c.mods.bike.state; for (let k = 0; k < 8; k++) { S.h = k * Math.PI / 4; for (let i = 0; i < 6; i++) { await raf(); } let a = [0, 0]; for (let i = 0; i < 2; i++) { await raf(); a = [Math.max(a[0], I.calls), Math.max(a[1], I.triangles)]; } worst = [Math.max(worst[0], a[0]), Math.max(worst[1], a[1])]; sum[0] += a[0] / 8; sum[1] += a[1] / 8; }
      __js.sum = __js.n = __js.max = 0; const run = async k => { const t = performance.now(); for (let i = 0; i < k; i++) await raf(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / k; }; const f = Math.min(await run(40), await run(40)); return { calls: worst[0], tris: worst[1], ac: sum[0], at: sum[1], js: __js.sum / __js.n, f, size: c.renderer.domElement.width + 'x' + c.renderer.domElement.height };
    }, x, z);
    console.log(`${n.padEnd(10)} at most ${r.calls} calls, ${(r.tris / 1e6).toFixed(2)} M triangles; on average ${r.ac.toFixed(0)}, ${(r.at / 1e6).toFixed(2)} M; script ${r.js.toFixed(1)} ms, whole frame ${r.f.toFixed(1)} ms; ${r.size}`); if (out) await p.screenshot({ path: `${out}${n}.jpg`, type: 'jpeg', quality: 85 });
  }
  console.log('at the end', await mem()); const e = await p.evaluate(() => __ctx.errors); console.log('errors', e.length, e.slice(0, 5), [...new Set(log)].slice(0, 5));
} finally { await b.close(); }
