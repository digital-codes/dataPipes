# Tasks

## 1. Pane-anchored canvas geometry

- [x] 1.1 Rework constructor/canvas setup (`src/DataPipes.ts:128–153`): canvas CSS size = container client size with fallback to constructor width/height, absolute positioning filling the pane, wrapper pane-sized (no model-size box, no transform), backing store = pane × clamped dpr — verify `npm run build` and the updated "initializes the canvas" test passes
- [x] 1.2 Replace the one-time dpr capture with a `currentPixelRatio()` helper re-read on demand, clamp 1–3, and reallocate the backing store only when pane size or dpr changed — verify with a new test that changes pane size/dpr inputs and asserts reallocation occurs (and only then)

## 2. Camera in context + repaint scheduling

- [x] 2.1 Add `scheduleRepaint()` with rAF coalescing (timer fallback, unmeasured-container fallback) and a synchronous internal repaint; route `render()` and all graph-mutation call sites through it — verify existing node/edge/icon tests still pass (`npm test`)
- [x] 2.2 Re-implement `updateViewport()` to set the in-context transform (`setTransform(scale·dpr, …, translate·dpr)`) and schedule a repaint; remove the wrapper CSS camera transform; keep wrapper background theming — verify the updated viewport tests assert `getView()`/backing-repaint behavior instead of wrapper transform strings
- [x] 2.3 Ensure every viewport mutator repaints: `zoomin`, `zoomout`, `zoomLimits`, `pan`, `resetView`, `center`, wheel (DataPipes.ts:1060–1077), pinch (962–990), `fitToContent` (407–429) — verify with a test that calls each mutator and observes a coalesced repaint (≤1 per animation frame under wheel/pinch bursts)

## 3. Pointer mapping and interaction correctness

- [x] 3.1 Re-implement `localPoint()` (`DataPipes.ts:798–809`) as inverse viewport mapping from the pane rect; keep the zero-rect guard — verify hit-test, node drag, edge-drag preview and background pan flows pass their existing tests
- [x] 3.2 Add tests dispatching pointer events at zoom 1 and zoom 4 with translation, asserting identical model coordinates for the same on-screen target (spec scenario "Hit test at high zoom")

## 4. Culling on repaint, untouched export, migration comparison

- [x] 4.1 Add optional visible-model-rect parameter to `drawScene()` with conservative node/edge culling (padding covers stroke, arrow, label; edges kept when bbox intersects window) — verify per spec scenario "Partially visible graph" with a test
- [x] 4.2 Keep `png()` uncullled and viewport-independent (pass no rect; preserve offscreen re-render and `getLastPngSize` semantics) — verify by extending the existing export test: zoom to 10x off-center, export, assert same dimensions/coverage as zoom-1 export
- [x] 4.3 Add a migration comparison test that renders an identical node + viewport through both paths and asserts the improvement numerically: new live canvas (pane backing) at zoom 5 vs. a simulated legacy raster (offscreen 2000×2000 × `min(dpr,2)`, `drawScene` at identity, then CSS-upscale by the zoom factor). Measure the edge transition (blur band) of a solid shape via `getImageData`: new path ≤ 2 device px, legacy baseline > 3 px — so the before/after difference is pinned and a resolution regression can't merge silently — verify the test is green in `npm test` and keep the measured numbers as code-comment documentation

## 5. Ride-along fixes

- [x] 5.1 Fix `center()` unit mixing (DataPipes.ts:397–402): use pane CSS size instead of `canvas.width` device px — verify with a dpr≠1 setting test that centering yields viewport centred on the model
- [x] 5.2 Change the window `resize` handler (DataPipes.ts:1079–1084) to re-measure pane + repaint without resetting the view — verify with a test simulating container resize that viewport and backing store follow

## 6. Integration verification against datencafe usage

- [x] 6.1 Run the full suite: `npm run build && npm test`; confirm all green including updated viewport/backing assertions
- [x] 6.2 Bump version to 0.4.0 in package.json (per design decision 6) and update README/typedoc-facing docs for changed internal geometry (pane-anchored canvas) — verify `npm run build` and docs generation succeed
- [ ] 6.3 Manual check against the datencafe Vorgänge workflow (public API only): sharp icons/text at zoom 5–10, correct hit-testing/dragging at zoomed state, unchanged dark/light theming and png export — verify by visual smoke test (screenshots comparable to `tmp/screen.png` vs `tmp/export.png`)
