# OSD integration

Unzip [osd.zip](https://pipebrain.github.io/drones-bas-osd/osd.zip) beside your host module and load it in the same browser page as [ShramkoGSFPV 2c38ba5](https://github.com/AndriiShramko/ShramkoGSFPV/tree/2c38ba59ee416c74f4e39e6b293d03721a937e9b).

```js
import './osd/install.mjs';
```

The import waits for the simulator to be ready. It exposes a single surface as `window.dronesBasOsd`. The public [flight page](https://pipebrain.github.io/drones-bas-osd/fly/?scene=39e63ce9&nowarn=1&set.input.howToFly=false) already includes this entry point. The integration branch adds only this directory. The host controls where to import it.

## Surface

- [OsdTelemetry](index.d.mts) describes a read-only snapshot. Only [flight.mjs](flight.mjs) reads the simulator.
- For independent rendering, import `createOsd` from `./osd/index.mjs` and call `createOsd()` or `createOsd(fontText)` with a custom MAX7456 font.
- The [Betaflight App default font](https://github.com/betaflight/betaflight-app/blob/ff7d4a2feaed569b7784737f00d8049647a6304d/resources/osd/2/default.mcm) is embedded in the package under its [own license](FONT-LICENSE.txt).
- The surface owns one transparent 360 × 288 HTML canvas with a 30 × 16 character grid. It starts detached. Desktop mounts that same element over the viewport with pointer events disabled. No HTML text or styling is needed for the image.
- The canvas identity stays fixed. Read revision to skip unchanged frames. Missing telemetry clears the image. Release the surface only on host teardown.

## Quest integration

The VR host owns the XR session, tracked head transform, camera layers and viewing comfort. Use the host's PlayCanvas instance. The optional adapter creates an unlit transparent camera child and uploads only when the revision changes.

```js
import surface, { attachOsdQuad } from './osd/install.mjs';

// After XR entry, with the host's tracked head entity and active surface
const binding = attachOsdQuad(pc, app, head, surface, {
  layer: pc.LAYERID_UI, distance: 1.5, width: 1.8, height: 1.125
});
session.addEventListener('end', () => binding.dispose(), { once: true });
```

The camera must render the chosen layer. The adapter detaches the desktop canvas and restores it on disposal. Bind to the tracked head, never the stationary rig origin. Tune distance, width and height in headset. A custom XR compositor can instead call surface.setImmersive(true), bind surface.canvas, then call surface.setImmersive(false) on exit.

## Desktop editor and saved layouts

On a paused stock flight, the adapter adds its own **OSD Editor** button after Continue. The dialog moves the same canvas into a grid over a snapshot of the paused scene. Closing the dialog returns the canvas to flight. Entering immersive mode discards an uncommitted draft. Nothing is added to an active XR scene by the editor.

The version 3 PAL layout has one position per field, three visibility flags and one active profile. Columns and rows start at zero. The desktop adapter loads the saved layout on mount and commits it to browser storage only after validation. An independent host can use surface.setLayout(layout) on a createOsd instance. A layout change redraws immediately even when the clock is stopped. The simulator adapter uses only public presentation calls and the existing session hook.

On a fresh layout, profiles 1 and 3 show battery voltage, flight mode, throttle position and Timer 1 (simulator time). Select **Active profile → 2** and **Save layout** to enable all thirteen elements. Version 1 and 2 layouts retain every saved position and visibility flag. Added fields stay hidden in all three profiles until enabled. Export your layout before using Reset if you want to keep your placements.

| Additional field | Simulator source |
| --- | --- |
| Altitude | Height relative to launch in metres or feet |
| Speed | 3D speed in km/h or mph, including vertical motion |
| Pitch and roll | Stock HUD attitude in degrees |
| Crosshairs | Fixed three-glyph mark at the saved grid position |
| Disarmed | Appears while disarmed |
| mAh drawn | Current life’s reported consumption |
| Timer 2 | Current life’s accumulated armed time by default |
| Warnings | OVER CAP while armed at or above the capacity alarm |

## Settings

Go to **Pause → OSD Editor → Settings**. Units, timers and alarm thresholds apply across profiles. Use **Show in profile** to enable the Warnings element for the current preview profile. Choose **Save layout** to use your edits in flight.

- Metric uses metres and km/h. Imperial uses feet and mph. British uses metres and mph. Switching units keeps the numeric altitude threshold.
- Each timer offers simulator time, total armed time for this life, last armed interval or automatic switching between simulator time and total armed time. The last interval is derived from changes in the simulator’s flight counter and per-life armed time. A wider timer moves left just enough to keep the digits on the grid.
- Seconds, tenths and hundredths use the simulation clock. A visible hundredths timer updates at the browser frame rate. Individual alarms blink at the selected minute. Zero disables a timer alarm. The editor accepts 0–255 minutes, the range stored in the Betaflight timer word.
- Altitude flashes at the configured height while armed. The mAh reading flashes at the capacity limit. Set capacity to zero to turn off that alarm. While armed, you can also show **OVER CAP** in the movable Warnings element. To check it quickly, set capacity to 1 mAh, enable **Show in profile** and **Over capacity**, then save and fly.
- The stock simulator has no Betaflight battery state. **LOW BATTERY** and **LAND NOW** remain disabled. The overlay never guesses battery state from pack voltage.
- Consumption and armed-time counters clear during replay because the simulator provides no history for them. The display uses simulated data only. The editor saves browser layouts and does not write flight-controller settings.
