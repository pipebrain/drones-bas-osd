# drones-bas-osd

A transparent, standalone browser OSD. [Open the animated preview](https://pipebrain.github.io/drones-bas-osd/). The example uses synthetic battery, mode, throttle and elapsed time on a 30 × 16 grid. It renders in its own canvas and can be used as a transparent browser source.

The standalone ES module exports `createOverlay(canvas, columns, rows)`. The caller supplies the canvas and may stretch it over its own video. The module draws exclusively into that canvas. Pass already-decoded MSP_DISPLAYPORT payload bytes to its returned `accept` method. Call `dispose()` to stop blinking and clear the canvas.

Supported commands are clear, write string, draw and release. Writes are buffered until draw. Blinking uses attribute bit 6. The first release uses one 256-character font page. Transport framing, hardware connections, additional font pages, device-specific symbols and Configurator layout editing are outside this preview. The demonstration uses constructed payloads and has not been compared to a recorded hardware feed.

## Sources

- [Betaflight DisplayPort protocol](https://github.com/betaflight/betaflight.com/blob/master/docs/development/API/DisplayPort.md).
- The unmodified MAX7456 bitmap font in assets/default.mcm comes from [Betaflight Configurator, resources/osd/2/default.mcm](https://github.com/betaflight/betaflight-configurator/blob/ff7d4a2feaed569b7784737f00d8049647a6304d/resources/osd/2/default.mcm). The upstream license is included in [assets/LICENSE](assets/LICENSE).

Run `node --test display.test.mjs` for the display-buffer test. Serve this directory with any static HTTP server for a local preview. GitHub Pages serves the root of main.
