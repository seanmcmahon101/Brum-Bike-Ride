// node dev/versus.mjs oldFolder newFolder outFolder [-r] name=x,z,h,yaw,pitch ...   Two builds, the same views: milliseconds a frame at 2560x1440 without a display limit, draw calls, and a picture of each. -r runs the new one first.
import puppeteer from 'puppeteer-core'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [A, B, out, ...a] = process.argv.slice(2), rev = a[0] === '-r' && !!a.shift(), views = a.map(k => [k.split('=')[0], k.split('=')[1].split(',').map(Number)]), T = { html: 'text/html', js: 'text/javascript', json: 'application/json', css: 'text/css', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2' }, got = {};
const serve = dir => new Promise(r => { const s = http.createServer((q, w) => { const f = path.join(dir, decodeURIComponent(q.url.split('?')[0].replace(/\/$/, '/index.html'))); fs.readFile(f, (e, d) => { w.writeHead(e ? 404 : 200, { 'content-type': T[f.split('.').pop()] ?? 'application/octet-stream' }); w.end(d); }); }).listen(0, '127.0.0.1', () => r(s)); });
for (const [n, dir] of rev ? [['new', B], ['old', A]] : [['old', A], ['new', B]]) {
  const s = await serve(dir), b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--window-size=2560,1440'] });
  try { const p = await b.newPage(); p.on('pageerror', e => console.log(n, 'PAGE', e.message)); await p.setViewport({ width: 2560, height: 1440 }); const t = Date.now(); await p.goto(`http://127.0.0.1:${s.address().port}/?half=1&view=${views[0][1]}`); await p.waitForFunction('window.__ready', { timeout: 40000 }); console.log(n, 'ready after', ((Date.now() - t) / 1000).toFixed(1), 's');
    for (const [k, v] of views) { (got[k] ??= {})[n] = await p.evaluate(async v => {
      const c = window.__ctx, gl = c.renderer.getContext(), px = new Uint8Array(4), raf = () => new Promise(r => requestAnimationFrame(r)), run = async k => { const t = performance.now(); for (let i = 0; i < k; i++) await raf(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / k; };
      c.view = v; await run(40); const m = []; for (let i = 0; i < 4; i++) m.push(await run(30)); const r = c.renderer.info.render; return { ms: Math.min(...m), calls: r.calls, tri: r.triangles / 1e6 }; }, v);
      if (!rev) fs.writeFileSync(`${out}/${k}-${n}.jpg`, await p.screenshot({ type: 'jpeg', quality: 88 })); }
    const e = await p.evaluate(() => window.__ctx.errors); if (e.length) console.log(n, 'ERRORS', e);
  } finally { b.process().kill(); s.close(); }
}
const sum = { old: 0, new: 0 }; for (const k in got) { const { old: o, new: w } = got[k]; sum.old += o.ms; sum.new += w.ms; console.log(k.padEnd(34), `${o.ms.toFixed(2)} > ${w.ms.toFixed(2)} ms   ${o.calls} > ${w.calls} calls   ${o.tri.toFixed(2)} > ${w.tri.toFixed(2)} M`); }
const c = views.length; console.log('mean', (sum.old / c).toFixed(2), '>', (sum.new / c).toFixed(2), 'ms');
