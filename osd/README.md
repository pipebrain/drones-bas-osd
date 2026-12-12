# OSD integration contract v1

This directory is the entire simulator-side change. The base is [ShramkoGSFPV 2c38ba5](https://github.com/AndriiShramko/ShramkoGSFPV/tree/2c38ba59ee416c74f4e39e6b293d03721a937e9b). It adds no simulator entry point edits. The host chooses when to mount it.

## Surface

- [OsdTelemetry](index.d.mts) is a read-only snapshot of volts, mode, throttle percent and elapsed seconds. Only [flight.mjs](flight.mjs) reads the simulator.
- Call createOsd(fontText) for an independent renderer or mountFlightOsd(fontText) once for the live simulator. The latter owns telemetry sampling and desktop presentation. The hosted flight has already mounted it as window.dronesBasOsd. Never mount a second instance.
- Supply MAX7456 text from the host. The Pages build bundles the [default font](https://pipebrain.github.io/drones-bas-osd/assets/default.mcm) separately under its [own license](https://pipebrain.github.io/drones-bas-osd/assets/LICENSE).
- The surface owns one transparent 360 × 288 HTML canvas with a 30 × 16 character grid. It starts detached. Desktop mounts that same element over the viewport with pointer events disabled. No HTML text or styling is needed for the image.
- The canvas identity stays fixed. Read revision to skip unchanged frames. Missing telemetry clears the image. Release the surface only on host teardown.

## Quest integration

The VR host owns the XR session, tracked head transform, camera layers and viewing comfort. Use the host's PlayCanvas instance. The optional adapter creates an unlit transparent camera child and uploads only when the revision changes.

```js
import { attachOsdQuad } from './osd/playcanvas.mjs';

// After XR entry, with the host's tracked head entity and active surface
const binding = attachOsdQuad(pc, app, head, surface, {
  layer: pc.LAYERID_UI, distance: 1.5, width: 1.8, height: 1.125
});
session.addEventListener('end', () => binding.dispose(), { once: true });
```

The camera must render the chosen layer. The adapter detaches the desktop canvas and restores it on disposal. Bind to the tracked head, never the stationary rig origin. Tune distance, width and height in headset. A custom XR compositor can instead call surface.setImmersive(true), bind surface.canvas, then call surface.setImmersive(false) on exit.
