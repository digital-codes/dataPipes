**datapipes v0.4.0**

***

# dataPipes
Simple browser drawing tool for simple data pipelines

## Canvas rendering

- The live canvas is the **visible pane**, not the model extent: the backing
  store tracks the host container's client size x devicePixelRatio (clamped
  1-3, re-read on every repaint), so node icons, labels and edges rasterize
  at native screen resolution at **every zoom level** — no more blur when
  hosts widen the zoom range via `zoomLimits()`.
- Zooming and panning repaint the scene through the viewport transform
  (coalesced to one repaint per animation frame); graph changes repaint
  synchronously. Content outside the visible window is culled during
  repaints; `png()` exports always render the full graph and stay
  independent of the live viewport.
- DOM contract: the wrapper div fills the host container (`position:
  relative`, 100% x 100%) and remains the pointer surface plus the
  background/theming hook; the canvas is absolutely positioned on top of
  it. The model extent (constructor width/height, e.g. 2000x2000) lives in
  the camera only. Hosts should give the container an explicit size (e.g.
  `width: 100%; height: 100%`).
- Pointer hit-testing maps through the inverse viewport transform, so
  selection, dragging and edge creation stay exact while zoomed.

## Edge rendering

- Edges between **different** node pairs are straight lines (as before).
- Multiple edges sharing the same directed node pair (one source wired to
  two input ports of the same destination) are **automatically fanned out**
  as separated quadratic curves — no configuration needed. Group members
  are ordered by natural edge id, so the fan-out is stable across renders
  and reloads. Labels and arrowheads follow each curve, and the pointer
  hit-test uses the same geometry, so every parallel edge stays
  individually selectable.

## Development

- `npm run build` — tsc build to `dist/`
- `npm test` — vitest browser-mode suite (webdriverio + firefox)
