import { createOsd } from './index.mjs';
import { loadLayout } from './layout.mjs';
import { openEditor } from './editor/editor.mjs';

// Read one frame while the simulator's render buffer is valid.
function captureFrame(session, show) {
  const view = document.querySelector('#view');
  const renderer = session.renderer;
  if (!view || !renderer?.app?.once || !renderer.renderOnce) return;
  const copy = () => {
    try { show(view.toDataURL('image/jpeg', 0.9)); }
    catch { /* Cross-origin content can prevent snapshots. Keep the neutral grid. */ }
  };
  try {
    renderer.app.once('frameend', copy);
    renderer.renderOnce();
  } catch {
    renderer.app.off('frameend', copy);
  }
}

// The only module that knows about the upstream simulator or desktop layout.
export function mountFlightOsd(fontSource) {
  const osd = createOsd(fontSource);
  const { canvas } = osd;
  canvas.id = 'drones-bas-osd';
  canvas.inert = true;
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed', inset: '0', width: '100%', height: '100%',
    pointerEvents: 'none', userSelect: 'none', imageRendering: 'pixelated',
    zIndex: '2147483647', background: 'transparent'
  });

  let {layout, warning} = loadLayout();
  osd.setLayout(layout);
  let launcher, cancelEditor;
  let immersive = false;
  let disposed = false;
  function syncEditor(session) {
    const paused = !disposed && !immersive && session?.paused && canvas.dataset.readout;
    if (!paused) {
      cancelEditor?.();
      launcher?.remove();
      launcher = undefined;
      return;
    }
    if (cancelEditor || launcher?.isConnected) return;
    const resume = document.querySelector('.pause-menu [data-action="pause.continue"]');
    if (!resume) return;
    launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.className = 'btn block';
    launcher.id = 'drones-bas-osd-edit';
    launcher.textContent = 'OSD Editor';
    launcher.onclick = () => {
      if (cancelEditor || !session.paused || immersive || disposed) return;
      cancelEditor = openEditor({
        osd, layout, warning,
        capture: show => captureFrame(session, show),
        finish(saved) {
          cancelEditor = undefined;
          if (saved) {
            layout = saved;
            warning = undefined;
          }
          osd.setLayout(layout);
          present();
          launcher?.focus({preventScroll:true});
        }
      });
    };
    resume.after(launcher);
  }

  function present() {
    if (cancelEditor) return;
    if (disposed || immersive || !canvas.dataset.readout) {
      if (canvas.parentNode) canvas.remove();
      return;
    }
    const parent = document.fullscreenElement ?? document.body;
    if (parent && canvas.parentElement !== parent) parent.append(canvas);
  }

  let previous;
  function lastArmed(session,hud,stats) {
    const total = stats?.airtimeS;
    if (!Number.isFinite(total)) {
      previous = undefined;
      return;
    }
    const fresh = previous?.runner!==session.runner || previous.total>total ||
      previous.time>hud.timeS || previous.flights>stats.flights;
    let start = fresh ? 0 : previous.start;
    // The HUD can be delayed by the video feed. Use the live flight counter
    // when present so a delayed arm indication cannot start the timer twice.
    if (!fresh) {
      const armedAgain = Number.isInteger(stats.flights) ? stats.flights>previous.flights :
        hud.armed && !previous.armed;
      if (armedAgain) start=previous.total;
    }
    previous = {runner:session.runner,total,time:hud.timeS,armed:hud.armed,flights:stats.flights,start};
    return Math.max(0,total-start);
  }

  function sample() {
    const host = window.__gsfpv;
    const session = host?.session;
    const hud = host?.status === 'ready' && session?.runner ? session.hud() : null;
    let text;
    if (hud) {
      // The stock HUD already accounts for replay and video delay. Per-life
      // counters are live only, with no history to sample during replay.
      const stats = session.replay ? undefined : session.stats?.life?.();
      text = osd.update({
        volts: hud.volts,
        lastArmedTimeS: lastArmed(session,hud,stats),
        mode: host.controls?.flyingMode?.()?.toUpperCase(),
        throttlePct: hud.throttlePct,
        timeS: hud.timeS,
        altitudeM: hud.altitude,
        speedMps: hud.speed,
        rollDeg: hud.roll,
        pitchDeg: hud.pitch,
        armed: hud.armed,
        usedMah: stats?.usedMah,
        armedTimeS: stats?.airtimeS
      });
    } else { previous=undefined; osd.clear(); }
    if (text !== canvas.dataset.readout) {
      if (text) canvas.dataset.readout = text;
      else delete canvas.dataset.readout;
    }
    syncEditor(session);
    present();
  }

  // Only a visible hundredths readout benefits from frame-rate sampling.
  let interval, frame;
  function tick() {
    if (disposed) return;
    sample();
    const fast = canvas.dataset.readout && !window.__gsfpv?.session?.paused && layout.settings.timers.some((t,i)=>
      t.precision===1 && layout.elements['TIMER_'+(i+1)].visible[layout.activeProfile-1]);
    if (fast) frame=requestAnimationFrame(tick);
    else interval=setTimeout(tick,100);
  }
  tick();
  document.addEventListener('fullscreenchange', present);
  return Object.freeze({
    canvas,
    get revision() { return osd.revision; },
    setImmersive(active) {
      immersive = active;
      syncEditor(window.__gsfpv?.session);
      present();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      syncEditor();
      clearTimeout(interval);
      cancelAnimationFrame(frame);
      document.removeEventListener('fullscreenchange', present);
      canvas.remove();
      osd.dispose();
    }
  });
}
