# dataPipes
Simple browser drawing tool for simple data pipelines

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
