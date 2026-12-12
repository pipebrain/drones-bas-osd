# drones-bas-osd

A transparent, standalone browser OSD. [Open the animated preview](https://pipebrain.github.io/drones-bas-osd/). The example uses synthetic battery, mode, throttle and elapsed time on a 30 × 16 grid. It renders in its own canvas and can be used as a transparent browser source.

## Fly with the overlay

[Launch the stock simulator with the OSD](https://pipebrain.github.io/drones-bas-osd/fly/?scene=39e63ce9&nowarn=1&set.input.howToFly=false) and choose Keyboard or your controller. GitHub Actions builds [ShramkoGSFPV at the pinned revision](https://github.com/AndriiShramko/ShramkoGSFPV/tree/2c38ba59ee416c74f4e39e6b293d03721a937e9b) from source and adds the OSD script to the published HTML. Both scripts run in the same document. Stock flight loads the scan from its usual CDN. Upstream server-backed services are outside this static flight preview.

## Edit the OSD

1. Start a flight and choose **Pause → OSD Editor**.
2. Drag an instrument in the paused FPV image or select it and use the arrow keys or X and Y fields. Grid and Safe area are editor guides.
3. Tick profile columns 1–3 to choose where the instrument appears. All profiles share the instrument position. Preview switches only the view. Active profile selects the layout for flight.
4. Choose **Save layout**, then **Continue**. Cancel or Escape discards the draft. Reset restores the original four placements in the draft. Undo and Redo work until the editor closes.
5. Export or import a JSON layout to move between devices, browsers or hosts. Normal saves stay in browser storage on this origin. The standalone preview also reads the saved layout.

### Reference checks

We compare the four field IDs, 3,840 PAL coordinate and visibility combinations, and 9,600 drag placements against pinned [Betaflight App](https://github.com/betaflight/betaflight-app/tree/ff7d4a2feaed569b7784737f00d8049647a6304d) and [firmware](https://github.com/betaflight/betaflight/tree/e1187fde5e6404eada0e0538666d2ab79f600f56) sources. Run `npm run test:reference -- /path/to/betaflight-app /path/to/betaflight` with trusted checkouts at those revisions and a C compiler. The test runs upstream position packing and clamping functions and compiles the relevant firmware macros. No upstream program is bundled.

Run `npm run test:editor` after building for browser checks. Set FLIGHT_URL to the public launch link to run the checks in the published flight, including reload. The editor uses the simulator's paused image and existing clock. Its controls are adapted for the browser. The battery icon is fixed, and the full OSD feature set and physical devices remain unverified.

## Shared desktop and Quest surface

[Integration instructions](osd/README.md) cover the typed telemetry, single canvas and optional PlayCanvas adapter. The live flight exposes window.dronesBasOsd. Its canvas stays alive while detached. The VR host owns the session and passes its tracked head entity to attachOsdQuad. There is no headset launch button in stock flight.

[Download the clean upstream Git bundle](https://pipebrain.github.io/drones-bas-osd/osd.bundle). In a simulator checkout containing the pinned upstream commit, fetch the integration branch with the following command.

```sh
git fetch /path/to/osd.bundle refs/heads/osd/quest-canvas:refs/remotes/osd/quest-canvas
```

The branch adds only osd/. Check its base with `git merge-base 2c38ba59ee416c74f4e39e6b293d03721a937e9b refs/remotes/osd/quest-canvas`. Use the OSD release bundle for merging into the simulator. The standalone site's main branch has its own history.

## Release checks

All features ship through the normal flight entry. CI checks that the mergeable osd/ tree matches main, builds the extension and Pages from the same entry, and compares the PlayCanvas framebuffer against the source canvas in Chromium. Run `npm run test:surface` after building. Run the live check with FLIGHT_URL set to the published flight link after deployment. Browser tests do not cover headset comfort, stereo alignment or hardware input.

For each change under osd/, commit the identical directory on the clean integration branch, then run `git bundle create /path/to/drones-bas-osd/osd.bundle refs/heads/osd/quest-canvas ^2c38ba59ee416c74f4e39e6b293d03721a937e9b` there. Commit the bundle with the corresponding module changes on main. Keep all other simulator files untouched.

## Optional extension for the original host

1. [Download the Chromium test extension](https://pipebrain.github.io/drones-bas-osd/drones-bas-osd.zip) and unzip it.
2. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the extracted folder containing manifest.json.
3. [Launch the upstream flight](https://gsfpv.flyreelstudio.eu/en/fly/?scene=39e63ce9&nowarn=1&set.input.howToFly=false) or reload an already-open flight. Choose **Keyboard**. The added bitmap instruments appear near the four corners. The original HUD remains available. Disable the extension and reload to remove the layer.

The extension runs only on the upstream simulator's flight URLs. It reads the current session's voltage, throttle and flight clock from `session.hud()` and the selected flight mode from `controls.flyingMode()`. These come from upstream's exposed `__gsfpv` test hook, which is version-dependent. The canvas is inert, cannot take focus and ignores pointer events. It draws no fallback values while waiting for a ready session. All assets are bundled locally.

To reproduce the upstream browser check, run `npm ci`, `npm run build:extension`, `npx playwright install chromium` and `npm run test:upstream`. The check launches Chromium with the packaged add-on, opens the public stock flight, compares the overlay with live telemetry, checks changing pixels, clicks Pause, resumes by keyboard and applies throttle. Set CHROMIUM_PATH to use a compatible Chromium binary already installed on the machine.

The standalone ES module exports `createOverlay(canvas, columns, rows)`. The caller supplies the canvas and may stretch it over its own video. The module draws exclusively into that canvas. Pass already-decoded MSP_DISPLAYPORT payload bytes to its returned `accept` method. Call `dispose()` to stop blinking and clear the canvas.

Supported commands are clear, write string, draw and release. Writes are buffered until draw. Blinking uses attribute bit 6. The first release uses one 256-character font page. Transport framing, hardware connections, additional font pages, device-specific symbols and Configurator layout editing are outside this preview. The demonstration uses constructed payloads and has not been compared to a recorded hardware feed.

## Sources

- [Betaflight DisplayPort protocol](https://github.com/betaflight/betaflight.com/blob/master/docs/development/API/DisplayPort.md).
- The unmodified MAX7456 bitmap font in assets/default.mcm comes from [Betaflight Configurator, resources/osd/2/default.mcm](https://github.com/betaflight/betaflight-configurator/blob/ff7d4a2feaed569b7784737f00d8049647a6304d/resources/osd/2/default.mcm). The upstream license is included in [assets/LICENSE](assets/LICENSE).

Run `node --test display.test.mjs` for the display-buffer test. Serve this directory with any static HTTP server for a local preview. The Pages workflow publishes both the preview and the stock flight after pushes to main.
