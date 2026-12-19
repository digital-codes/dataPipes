# Proposal: native-resolution canvas redraw

## Why

The interactive canvas renders node icons and text low-resolution as soon as
the viewport zoom exceeds ~1–2x, while `png()` exports of the same graph are
crisp. Cause (verified in `src/DataPipes.ts`): the live canvas is rasterized
exactly once at construction (2000×2000 CSS px backing store folded with
`min(devicePixelRatio, 2)`, lines 141–144) and every zoom/pan only applies a
CSS `transform: scale()` on the wrapper div (lines 570–576) — the canvas
pixels are never re-rendered, so zooming resamples a fixed raster. The
consumer datencafe raises the zoom ceiling to 10x
(`datencafe/src/services/GlobalDefs.ts: MINZOOM 0.5 / MAXZOOM 10`) and uses a
2000×2000 px canvas, making the blur clearly visible (see the two specimen
screenshots in `tmp/`: blurry on screen, crisp in the export).

The fix technique already exists in the codebase: `png()` (dataPipes.ts
lines 434–467) builds a fresh offscreen canvas and re-runs the vector
`drawScene` through a scaled `setTransform` — the renderer is
resolution-independent; only the live path does not use that.

## What Changes

- Backing store resolution tied to actual on-screen pixels: pane-sized
  refresh instead of one-time rasterization of the full 2000×2000 model area.
- Repaint through the viewport transform on **every** zoom/pan change:
  zoomin/zoomout, wheel zoom, pinch zoom, pan, fitToContent, resetView,
  center — plus graph mutations (today only mutations repaint).
- `devicePixelRatio` is re-read per repaint (browser zoom / monitor changes
  are picked up) instead of being captured once; cap raised from 2 to 3.
- Pointer→model coordinate mapping switches to the inverse viewport
  transform (was wrapper-rect normalization that relied on the CSS scale).
- Off-viewport nodes/edges are culled during repaint (export path unaffected).
- Bug fixes that ride along: `center()` mixes device px and CSS px;
  window `resize` only reset the view but never repainted at the
  new pane size.
- No public API signature changes; in-repo tests for backing sizes and
  wrapper transforms are updated.

## Capabilities

### New Capabilities

- `canvas-rendering`: how the interactive canvas rasterizes the graph —
  backing-store resolution vs. on-screen pixels, re-render on viewport
  changes, model/pointer coordinate fidelity, live/export rendering parity.

### Modified Capabilities

(none — first spec in this project)

## Impact

- `src/DataPipes.ts`: canvas/DOM setup, `updateViewport`, `render`,
  `drawScene` (culling), `localPoint`, event wiring, `center`, resize
  handling.
- `test/DataPipes.test.ts`: assertions on canvas backing size and wrapper
  `transform` move to the new resolution/viewport semantics.
- datencafe (`/mnt_ai/agent/datencafe`): no required code changes — it uses
  only the public API (`fitToContent`, `zoom*`, `pan`, `png`, theming) and
  keeps its CSS hooks (`.flow > div` background, `.flow canvas`); it simply
  gets sharp rendering at zoom up to 10x. Optional follow-up there: drop any
  workaround sizing.
