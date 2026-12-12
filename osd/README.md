# OSD integration

Unzip [osd.zip](https://pipebrain.github.io/drones-bas-osd/osd.zip) beside your host module and load it in the same browser page as [ShramkoGSFPV 2c38ba5](https://github.com/AndriiShramko/ShramkoGSFPV/tree/2c38ba59ee416c74f4e39e6b293d03721a937e9b).

```js
import './osd/install.mjs';
```

The import waits for the simulator to be ready. It exposes a single surface as `window.dronesBasOsd`. The public [flight page](https://pipebrain.github.io/drones-bas-osd/fly/?scene=39e63ce9&nowarn=1&set.input.howToFly=false) already includes this entry point. The integration branch adds only this directory. The host controls where to import it.

## Surface

- [OsdTelemetry](index.d.mts) describes a read-only snapshot. Only [flight.mjs](flight.mjs) reads the simulator.
- For independent rendering, import `createOsd` from `./osd/index.mjs` and call `createOsd()` or `createOsd(fontText)` with a custom MAX7456 or FBOSD_SMALL font.
- All 11 [Betaflight App v2 font presets](https://github.com/betaflight/betaflight-app/tree/ff7d4a2feaed569b7784737f00d8049647a6304d/resources/osd/2) are embedded under the [font license](FONT-LICENSE.txt).
- The surface owns one transparent HTML canvas. It defaults to 360 × 288 pixels on a 30 × 16 grid. Changing the font or grid can change the pixel dimensions. It starts detached. Desktop mounts that same element over the viewport with pointer events disabled. No HTML text or styling is needed for the image.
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

The version 4 layout has one position per field per grid, three visibility flags and one active profile. Columns and rows start at zero. The desktop adapter loads the saved layout on mount and commits it to browser storage only after validation. An independent host can use surface.setLayout(layout) on a createOsd instance. A layout change redraws immediately even when the clock is stopped. The simulator adapter uses only public presentation calls and the existing session hook.

On a fresh layout, profiles 1 and 3 show battery voltage, flight mode, throttle position and Timer 1 (simulator time). Select **Active profile → 2** and **Save layout** to enable all thirteen elements. Layouts from versions 1–3 retain saved positions, visibility and any timer and alarm settings. Added fields stay hidden in all three profiles until enabled. Export your layout before using Reset if you want to keep your placements.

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

## Display

Open **Pause → OSD Editor → Display**. Select a format and a font, then choose **Save layout**. The desktop viewport and the headset texture use the same image. HD selects a larger character grid and still uses the chosen bitmap font.

| Format | Character grid | Standard canvas | FB Small One canvas |
| --- | --- | --- | --- |
| Auto or PAL | 30 × 16 | 360 × 288 | 240 × 192 |
| NTSC | 30 × 13 | 360 × 234 | 240 × 156 |
| HD | 53 × 20 | 636 × 360 | 424 × 240 |

Auto uses PAL because the simulator has no device video negotiation. Positions adapt to a new grid the first time you select it. After that, each grid restores its saved positions. Profile visibility, units, timers and alarms are shared. A wider timer moves left if necessary.

**Browse 256 glyphs** opens the font catalogue. Click a tile or move with the arrow keys to inspect the glyph, hexadecimal address and dimensions. Escape returns to the flight preview. FB Small One follows the Configurator’s 8 × 12 preview cells, including clipping wide symbols. The catalogue displays its logo tiles at 12 × 18.

**Load .mcm** accepts a complete MAX7456 or FBOSD_SMALL file. Imported fonts stay in the browser and travel with the layout JSON while selected. **Export .mcm** downloads the selected font. The editor has no device upload step.

## Settings

Go to **Pause → OSD Editor → Settings**. Units, timers and alarm thresholds apply across profiles. Use **Show in profile** to enable the Warnings element for the current preview profile. Choose **Save layout** to use your edits in flight.

- Metric uses metres and km/h. Imperial uses feet and mph. British uses metres and mph. Switching units keeps the numeric altitude threshold.
- Each timer offers simulator time, total armed time for this life, last armed interval or automatic switching between simulator time and total armed time. The last interval is derived from changes in the simulator’s flight counter and per-life armed time. A wider timer moves left just enough to keep the digits on the grid.
- Seconds, tenths and hundredths use the simulation clock. A visible hundredths timer updates at the browser frame rate. Individual alarms blink at the selected minute. Zero disables a timer alarm. The editor accepts 0–255 minutes, the range stored in the Betaflight timer word.
- Altitude flashes at the configured height while armed. The mAh reading flashes at the capacity limit. Set capacity to zero to turn off that alarm. While armed, you can also show **OVER CAP** in the movable Warnings element. To check it quickly, set capacity to 1 mAh, enable **Show in profile** and **Over capacity**, then save and fly.
- The stock simulator has no Betaflight battery state. **LOW BATTERY** and **LAND NOW** remain disabled. The overlay never guesses battery state from pack voltage.
- Consumption and armed-time counters clear during replay because the simulator provides no history for them. The display uses simulated data only. The editor saves browser layouts and does not write flight-controller settings.
