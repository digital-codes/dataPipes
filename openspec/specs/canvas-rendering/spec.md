# canvas-rendering Specification

## Purpose

Governs how the interactive canvas rasterizes the graph: backing-store
resolution vs. on-screen pixels, re-rendering on viewport changes, pointer
coordinate fidelity, and parity between live rendering and image export.

## Requirements

### Requirement: On-screen native resolution rendering
The live canvas backing store SHALL be sized from the visible pane area
(container width × height × devicePixelRatio, device-pixel-ratio clamped to
at most 3) rather than from the model canvas extent, so node shapes, icons,
text and edges rasterize at the screen's native resolution at every zoom
level.

#### Scenario: Backing store follows pane, not model extent
- **GIVEN** a DataPipes instance created in an 800×600 px container with a 2000×2000 model canvas at devicePixelRatio 1
- **THEN** the canvas backing store is 800×600 device pixels, not 2000×2000 model-extent pixels

#### Scenario: Sharp at high zoom
- **GIVEN** a graph with a node rendered as a 48×48 px icon at zoom 1 in a 800×600 pane
- **WHEN** the viewport zoom is set to 5
- **THEN** that icon is rasterized with 5× on-screen pixels (240×240 device pixels for the icon area), not resampled from a fixed model-resolution raster

### Requirement: Repaint on every viewport change
The system SHALL repaint the visible window through the current viewport
transform after every zoom, pan, fit-to-content, view reset, center, and
graph mutation, and SHALL coalesce burst viewport changes (wheel, pinch)
to at most one repaint per animation frame so gestures stay fluid.

#### Scenario: Zoom repaints at new resolution
- **WHEN** the user zooms in via wheel, pinch, zoomin() or fitToContent()
- **THEN** the visible window is repainted through the new viewport transform within one animation frame, repeatedly during the gesture

#### Scenario: Pan repaints the shifted window
- **WHEN** the user pans the canvas
- **THEN** the visible window is repainted reflecting the moved viewport

### Requirement: Pixel ratio re-evaluation
The system SHALL re-read devicePixelRatio at each repaint so browser zoom
changes or a moved window on a different-density monitor are reflected in
backing-store sharpness, within the 1–3 clamp.

#### Scenario: Monitor density change is picked up
- **GIVEN** an instance rendered at devicePixelRatio 1
- **WHEN** devicePixelRatio changes to 2 and the next repaint occurs
- **THEN** the backing store is allocated at the doubled device resolution (1600×1200 for an 800×600 pane)

### Requirement: Pointer mapping stays accurate at any viewport
Pointer events SHALL resolve to the same model-space coordinates for the
same on-screen position regardless of viewport scale and translation, using
the inverse viewport transform; node hit-testing, node dragging, edge-drag
preview and background pan all operate on these model coordinates.

#### Scenario: Hit test at high zoom
- **GIVEN** a node at model position (100, 100), viewport zoomed to 4 with arbitrary translation
- **WHEN** a pointerdown lands on the node's on-screen bounding box corner
- **THEN** the resolved model point lies within the node's model bounds (100–180, 100–180 for a size-80 node)

### Requirement: Off-viewport culling on repaint only
Repaints SHALL skip nodes and edge segments that do not intersect the
visible model window (edges crossing the window are still drawn); the
image export SHALL render all content regardless of the live viewport.

#### Scenario: Partially visible graph
- **GIVEN** nodes spread over a 2000×2000 model with the viewport showing one corner at zoom 5
- **WHEN** a repaint occurs
- **THEN** only shapes intersecting the visible model window are drawn, and an edge whose ends are both outside but whose path crosses the window remains visible

### Requirement: Export parity unchanged
The image export SHALL continue to render the full content bounding box on
a fresh offscreen canvas at the requested export width, independent of the
live viewport scale, translation or pan size.

#### Scenario: Export after zooming
- **GIVEN** a graph zoomed to 10x off-center
- **WHEN** png({ maxWidth: 1920 }) is called
- **THEN** the export covers the whole content bounding box at ~1920 px width, identical to an export taken at zoom 1

### Requirement: Public API and host integration compatibility
All existing public methods (view, zoom, pan, fit, png, node/edge editing,
getWrapper) SHALL keep their signatures and observable semantics, and the
library SHALL keep its DOM contract: one canvas inside a wrapper div in the
host container, pointer events on the wrapper surface, wrapper background
still themable and the pane fully covered by the (transparent) canvas.

#### Scenario: Host app works without code changes
- **GIVEN** datencafe's PipelineCanvas usage (new DataPipes(host, 2000, 2000), zoomLimits(0.5, 10), fitToContent, png export, theme recoloring)
- **WHEN** the upgraded library is loaded
- **THEN** all calls behave as before (same getView/getZoom/getViewRect values, same export outputs) and the canvas shows sharp rendering at any zoom

#### Scenario: Theme background still applies
- **WHEN** the host changes theme by recoloring background and node colors through the public API
- **THEN** the rendered pane and wrapper adopt the new background both in dark and light mode
