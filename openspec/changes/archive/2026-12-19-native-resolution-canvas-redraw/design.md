# Design: native-resolution canvas redraw

## Context

`src/DataPipes.ts` renders the live view like this:

- One rasterization at construction: backing store = model size (2000×2000) ×
  `min(devicePixelRatio, 2)` captured once (lines 138–146); CSS size = model size.
- The "camera" is a CSS transform on a wrapper div sized to the model
  (`updateViewport()`, lines 570–576). Zoom/pan never touch canvas pixels.
- `render()` (578–601) repaints only on graph mutations and icon decodes.
- Pointer mapping (`localPoint`, 798–809) divides the CSS-transformed wrapper
  rect back into model coordinates; all gesture listeners sit on the wrapper
  (844–1077).
- `png()` (434–467) already proves the fix path: fresh offscreen canvas,
  `setTransform(scale, …)`, same `drawScene` → crisp at any export width.

Consumer datencafe keeps a 2000×2000 model canvas, clamps zoom to 0.5–10
(`GlobalDefs.ts`) and only uses the public API plus CSS hooks (`.flow > div`
background override, `.flow canvas`). In-repo tests assert `canvas.width ===
2000` (model-extent backing) and wrapper `transform` strings; these are the
intentionally-breaking internal expectations to update.

Constraint: no public API signature change; datencafe must not need edits.

## Goals / Non-Goals

**Goals:**

- Live rendering sharp at every supported zoom (incl. 10x) and every display
  density, matching export sharpness.
- Fluid gestures: repaint coalesced to one per animation frame.
- Keep DOM contract: wrapper + canvas in host container, wrapper background
  themable, pointer events on wrapper.
- Detect container resize and devicePixelRatio changes.

**Non-Goals:**

- WebGL / DOM-node / SVG rendering stack; icon source resolution (assets are
  whatever the host supplies); performance work for 1000+-node graphs beyond
  cheap culling; adapter changes in datencafe.

## Decisions

### 1. Pane-anchored canvas (`viewport-window rendering`)

Canvas element represents the *visible pane*, not the model extent:

- CSS size = container `clientWidth × clientHeight` (fallback to the
  constructor width/height while the container is unmeasured, e.g. first
  frame in headless setups).
- Positioned to fill the pane (`position:absolute; inset:0` inside the
  wrapper); wrapper becomes pane-sized, keeps `position:relative`,
  background, and all listeners. The camera transform on the wrapper is
  removed entirely.
- Background stays on the wrapper CSS (canvas is transparent where nothing
  is drawn) — datencafe's `!important` background override keeps working.

*Alternatives considered:* (a) keep CSS-transform zoom and supersample the
fixed backing store — still soft beyond the quality cap and bounded memory
only by viewport, not actually bounded on 10x; (b) two-canvas hybrid
(transformed underlay + repainted overlay) — flicker and double-bookkeeping.
Native sharpness is only achievable if the canvas bitmap is sized to screen
pixels, so the element geometry must leave the scaled wrapper.

### 2. Camera in the 2D context; repaint scheduling

`updateViewport()` stops writing CSS transforms and schedules a repaint.
Repaint:

1. Re-measure pane (`clientWidth/Height`) and `devicePixelRatio`
   (clamped 1–3, re-read every time); reallocate backing store only when
   (pane × dpr) actually changed.
2. Clear; apply `setTransform(scale·dpr, 0, 0, scale·dpr,
   translateX·dpr, translateY·dpr)`.
3. `drawScene(ctx, visibleModelRect)` — same shared renderer as export.

Scheduling via `requestAnimationFrame` with a fallback timer for
non-browser test environments; a synchronous repaint entry point stays
internal (needed by `png()`'s icon-cache warm-up).

*Why this over redrawing on mutation only:* the complaint is zooming; every
viewport mutator (`zoomin/zoomout`, wheel 1060–1077, pinch 962–990, `pan`,
`fitToContent` 407–429, `resetView`, `center`) and graph mutation routes
through one scheduler, so there is exactly one repaint policy.

### 3. Pointer mapping through the inverse viewport

`localPoint` becomes: model = ((clientX − paneRect.left) − translateX)/scale
(and Y analogously). This is simpler than the current rect-normalization and
no longer depends on the CSS scale it divides out today. Hit-test, node
drag, edge-drag preview, and background pan continue working in model
coordinates unchanged.

### 4. Cheap conservative culling

`drawScene` gains an optional visible-model-rect parameter. Nodes outside a
padded window (pad = edge stroke + arrow + label extent) are skipped; an edge
is skipped only if the bounding box of its endpoint shapes (plus pad) misses
the window entirely — bend apex (spaced 16 model px) and arrow (16 px) fit
inside that margin. Export passes no rect → uncullled, full-bbox rendering,
so exports are byte-equivalent in coverage to today.

### 5. Ride-along fixes (behavioral, spec'd)

- `center()` (397–402) compares device px (`canvas.width`) with CSS px
  (`container.clientWidth`) → uses pane CSS size.
- `window resize` (1079–1084) only reset the view; now re-measures + repaints
  and keeps the viewport (datencafe already refits via its own resize
  handler, so no fight).

### 6. Versioning

Minor bump (0.4.0): DOM geometry internals changed (canvas CSS size, wrapper
no longer model-sized/transformed) even though the API is compatible;
datencafe pins `~0.3.0` → needs an intentional dependency bump.

## Risks / Trade-offs

- [Hit-testing regression across viewports] → one mapping function + unit
  tests dispatching pointer events at combinations of zoom/translation.
- [Culling drops a visible shape] → conservative margins, edges kept while
  bbox intersects, export never culls; dedicated spec scenario test.
- [Repaint cost per wheel tick on large graphs] → rAF coalescing + culling;
  datencafe graphs are tens of nodes, dpr-clamped pane raster is no larger
  than today's 16 M-px worst case.
- [Backing-store reallocation churn] → only reallocate when pane size or dpr
  actually changed.
- [Headless environments] → dpr fallback 1, rAF fallback timer, unmeasured
  container fallback to constructor size.
- [datencafe visual/CSS surprises despite API compat] → wrapper and canvas
  selectors stay the same; verify the flow pane visually in datencafe during
  apply (0.4.0 bump is explicit so a surprise is reversible by pin).

## Migration Plan

Library-internal rework, single release:

1. Implement + update in-repo tests (`test/DataPipes.test.ts` backing-size
   and transform expectations).
2. Add the permanent migration comparison test (task 4.3): the same node +
   viewport rendered through the new pane-backed path and through a
   simulated legacy raster (2000×2000 × `min(dpr,2)` offscreen via a
   `drawScene` call at identity transform, CSS-upscaled by the zoom factor),
   compared by edge blur-band width in `getImageData`. This ships no legacy
   runtime mode — the old path is simulated in the test only — and keeps the
   before/after evidence (cf. `tmp/screen.png` vs `tmp/export.png`) as a
   regression guard.
3. Cut 0.4.0.
4. datencafe bumps `datapipes` dependency; smoke-test zoom/pan/export in the
   Vorgänge workflow (blurriness gone at zoom > 2).
5. Rollback: pin `datapipes@0.3.0`.

## Open Questions

None — the two material choices (OpenSpec root in dataPipes; viewport
re-render over supersampling) were confirmed with the user before planning.
