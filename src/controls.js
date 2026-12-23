// Keys, mouse, touch and gamepad, boiled down to: pedal, brake, steer, sprint, and where you look.
const CSS = `
.bk-pad { position: absolute; width: 132px; height: 132px; margin: -66px 0 0 -66px; border-radius: 50%; border: 2px solid #fff9; background: #14181c33; opacity: 0; transition: opacity .15s; pointer-events: none; }
.bk-pad i { position: absolute; left: 50%; top: 50%; width: 58px; height: 58px; margin: -29px 0 0 -29px; border-radius: 50%; background: #fffc; box-shadow: 0 2px 8px #0006; }
.bk-pad.on { opacity: 1; }
#ui .bk-btn { position: absolute; display: none; place-items: center; padding: 0; border-radius: 50%; border: 2px solid #fff9; background: #14181c66; color: #fff; pointer-events: auto; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
.bk-btn svg { width: 54%; height: 54%; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
#ui .bk-btn.held { background: #fffd; color: #14181c; }
#ui .bk-brake { width: 78px; height: 78px; right: calc(20px + env(safe-area-inset-right)); bottom: calc(26px + env(safe-area-inset-bottom)); }
#ui .bk-bell { width: 60px; height: 60px; right: calc(112px + env(safe-area-inset-right)); bottom: calc(26px + env(safe-area-inset-bottom)); }
.bk-hint { position: absolute; bottom: 44%; width: 38%; text-align: center; color: #fff; font-weight: 600; font-size: 16px; line-height: 1.3; text-shadow: 0 1px 6px #000b; opacity: 0; transition: opacity .5s; pointer-events: none; }
.bk-hint.on { opacity: 1; }`;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export function createControls(ctx) {
  const { player, q } = ctx, canvas = document.getElementById('view'), held = new Set(), state = { pedal: 0, brake: 0, steer: 0, sprint: false }, look = { x: 0, y: 0 }, api = { state, look, onBell: null, onReset: null, update };
  const live = () => player.started && !player.paused, typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName); let idle = 9, pads = {};
  const mine = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyB', 'KeyR', 'KeyV']);
  if (!q.has('view')) {
    addEventListener('keydown', e => {
      if (!mine.has(e.code) || typing(e) || e.ctrlKey || e.metaKey || e.altKey || !live()) return; e.preventDefault(); if (e.repeat) return; held.add(e.code);   // a focused button must not swallow the space bar while you ride
      if (e.code === 'Space' || e.code === 'KeyB') api.onBell?.(); if (e.code === 'KeyR') api.onReset?.(); if (e.code === 'KeyV') ctx.mods.bike?.setView?.();
    });
    addEventListener('keyup', e => { held.delete(e.code); if (e.code === 'Space' && live() && !typing(e)) e.preventDefault(); }); addEventListener('blur', drop); document.addEventListener('visibilitychange', drop);
    // mouse: drag to look, or click once to lock the pointer
    let down = null, moved = 0; const turn = (dx, dy, k) => { look.x = clamp(look.x + dx * k, -2.5, 2.5); look.y = clamp(look.y - dy * k, -.85, .8); idle = 0; };
    canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || !live()) return; down = [e.clientX, e.clientY]; moved = 0; canvas.setPointerCapture?.(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !live()) return; if (document.pointerLockElement === canvas) turn(e.movementX, e.movementY, .0022); else if (down) { const dx = e.clientX - down[0], dy = e.clientY - down[1]; down = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy); turn(-dx, -dy, .0036); } });
    canvas.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse' || !down) return; down = null; if (moved < 4 && live()) document.pointerLockElement === canvas ? document.exitPointerLock() : canvas.requestPointerLock?.()?.catch?.(() => {}); });
    if (ctx.phone || navigator.maxTouchPoints > 0) touch();
  }
  function drop() { held.clear(); }

  function touch() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); const ui = document.getElementById('ui'), make = (c, html = '', tag = 'div') => { const d = document.createElement(tag); d.className = c; d.innerHTML = html; ui.append(d); return d; };
    const pad = make('bk-pad', '<i></i>'), knob = pad.firstChild, brake = make('bk-btn bk-brake', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/><path d="M4.5 6.2a9.6 9.6 0 0 0 0 11.6M19.5 6.2a9.6 9.6 0 0 1 0 11.6"/></svg>', 'button'), bell = make('bk-btn bk-bell', '<svg viewBox="0 0 24 24"><path d="M4 16.5h16M6 16.5a6 6 0 0 1 12 0M12 10.5V8M9.5 8h5M10.5 19.5h3"/></svg>', 'button');
    brake.type = bell.type = 'button'; brake.setAttribute('aria-label', 'Brake'); bell.setAttribute('aria-label', 'Ring the bell'); const hl = make('bk-hint', 'Hold and slide<br>to steer'), hr = make('bk-hint', 'Hold to pedal,<br>slide up to sprint'); hl.style.left = '6%'; hr.style.right = '6%';
    let left = null, right = null; pads = { steer: 0, pedal: 0, brake: 0, sprint: false, seen: 0, show() { brake.style.display = bell.style.display = 'grid'; hl.classList.add('on'); hr.classList.add('on'); }, hide() { hl.classList.remove('on'); hr.classList.remove('on'); }, stop() { left = right = null; pads.steer = pads.pedal = 0; pads.sprint = false; pad.classList.remove('on'); } };
    canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || !live()) return; e.preventDefault(); canvas.setPointerCapture?.(e.pointerId); if (e.clientX < innerWidth * .5 && !left) { left = { id: e.pointerId, x: e.clientX, y: e.clientY }; pad.style.left = e.clientX + 'px'; pad.style.top = e.clientY + 'px'; knob.style.transform = ''; pad.classList.add('on'); } else if (!right) { right = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX }; pads.pedal = 1; } });
    canvas.addEventListener('pointermove', e => { if (left?.id === e.pointerId) { const d = clamp((e.clientX - left.x) / 52, -1, 1); pads.steer = Math.sign(d) * Math.max(0, Math.abs(d) - .08) / .92; knob.style.transform = `translate(${d * 40}px, ${clamp((e.clientY - left.y) / 52, -1, 1) * 10}px)`; } else if (right?.id === e.pointerId) { pads.sprint = right.y - e.clientY > 46; if (Math.abs(e.clientX - right.x) > 30) { look.x = clamp(look.x + (e.clientX - right.lx) * -.005, -2.2, 2.2); idle = 0; } right.lx = e.clientX; } });
    const up = e => { if (left?.id === e.pointerId) { left = null; pads.steer = 0; pad.classList.remove('on'); } if (right?.id === e.pointerId) { right = null; pads.pedal = 0; pads.sprint = false; } }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    brake.onpointerdown = e => { e.preventDefault(); if (!live()) return; brake.setPointerCapture?.(e.pointerId); pads.brake = 1; brake.classList.add('held'); }; brake.onpointerup = brake.onpointercancel = brake.onlostpointercapture = () => { pads.brake = 0; brake.classList.remove('held'); };
    bell.onpointerdown = e => { e.preventDefault(); if (live()) { api.onBell?.(); bell.classList.add('held'); setTimeout(() => bell.classList.remove('held'), 160); } }; for (const b of [brake, bell, canvas]) b.addEventListener('contextmenu', e => e.preventDefault());
  }

  let bellHeld = false, resetHeld = false, viewHeld = false, shown = false, ride = 0;
  function update(dt, speed) {
    if (!live()) { held.clear(); pads.stop?.(); state.pedal = state.brake = state.steer = 0; state.sprint = false; return; }
    const on = (a, b) => held.has(a) || held.has(b) ? 1 : 0; let pedal = on('KeyW', 'ArrowUp'), brake = on('KeyS', 'ArrowDown'), steer = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), sprint = !!on('ShiftLeft', 'ShiftRight');
    if (pads.show) { if (!shown) { shown = true; pads.show(); } if (pads.pedal) { ride += dt; if (ride > 2.5) pads.hide(); } pedal = Math.max(pedal, pads.pedal); brake = Math.max(brake, pads.brake); steer += pads.steer; sprint ||= pads.sprint; }
    const g = navigator.getGamepads?.().find?.(p => p?.connected && p.mapping === 'standard'); if (g) {
      const dead = v => Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86, b = i => g.buttons[i]?.value || 0; pedal = Math.max(pedal, b(7) > .05 ? b(7) : 0); brake = Math.max(brake, b(6)); steer += dead(g.axes[0]) + b(15) - b(14); sprint ||= b(5) > .5 || b(2) > .5; const lx = dead(g.axes[2]), ly = dead(g.axes[3]); if (lx || ly) { look.x = clamp(look.x + lx * dt * 2.4, -2.5, 2.5); look.y = clamp(look.y - ly * dt * 1.6, -.85, .8); idle = 0; }
      if (b(0) > .5 !== bellHeld) { bellHeld = !bellHeld; if (bellHeld) api.onBell?.(); } if (b(3) > .5 !== resetHeld) { resetHeld = !resetHeld; if (resetHeld) api.onReset?.(); } if (b(8) > .5 !== viewHeld) { viewHeld = !viewHeld; if (viewHeld) ctx.mods.bike?.setView?.(); }
    }
    state.pedal = brake > .3 ? 0 : pedal; state.brake = brake; state.steer = clamp(steer, -1, 1); state.sprint = sprint;
    idle += dt; const v = Math.abs(speed); if (idle > 1.1 && v > .8) { const k = 1 - Math.exp(-dt / Math.max(.5, 1.5 - v * .15)); look.x -= look.x * k; look.y -= look.y * k; }   // the head turns back to the road
  }
  return api;
}
