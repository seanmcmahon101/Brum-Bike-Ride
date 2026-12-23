// node dev/gpu.mjs [-q "extra query"] name=x,z,h,yaw,pitch ...   Where the milliseconds go, at 2560x1440 without a display limit: whole frame, script only, then what is saved by leaving a part out.
import puppeteer from 'puppeteer-core'; import os from 'node:os'; import path from 'node:path';
const a = process.argv.slice(2); let q = ''; if (a[0] === '-q') { q = '&' + a[1]; a.splice(0, 2); } const views = a.map(k => [k.split('=')[0], k.split('=')[1].split(',').map(Number)]);
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', userDataDir: path.join(os.tmpdir(), 'brum-tour-gpu'), headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--window-size=2560,1440'] });
try { const p = await b.newPage(); await p.setViewport({ width: 2560, height: 1440 }); await p.goto('http://localhost:5199/?view=' + views[0][1].join(',') + q); await p.waitForFunction('window.__ready', { timeout: 50000 });
  for (const [n, v] of views) console.log(n, await p.evaluate(async v => {
    const c = window.__ctx, gl = c.renderer.getContext(), px = new Uint8Array(4), raf = () => new Promise(r => requestAnimationFrame(r)), run = async k => { const t = performance.now(); for (let i = 0; i < k; i++) await raf(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / k; };
    const ms = async () => { await run(12); return Math.min(await run(40), await run(40)); }; c.view = v; await run(40); const all = await ms(), o = ['all ' + all.toFixed(2)], r = c.renderer.info.render; o.push(r.calls + ' calls ' + (r.triangles / 1e6).toFixed(2) + ' M');
    let up = 0; { const t = performance.now(); for (let i = 0; i < 100; i++) for (const k in c.mods) c.mods[k].update?.(1e-4, c.time); up = (performance.now() - t) / 100; } o.push('updates ' + up.toFixed(2));
    c.sun.castShadow = false; o.push('shadows ' + (all - await ms()).toFixed(2)); c.sun.castShadow = true; await run(20);
    for (const k in c.mods) { const g = c.mods[k].group; if (!g) continue; g.visible = false; const d = all - await ms(); g.visible = true; if (Math.abs(d) > .1) o.push(k + ' ' + d.toFixed(2)); }
    c.lite = true; o.push('picture chain ' + (all - await ms()).toFixed(2)); c.lite = false; return o.join(' | '); }, v));
} finally { await b.close(); }
