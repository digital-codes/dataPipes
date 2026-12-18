// shared edge geometry: one source of truth for the drawn path, the label
// and arrowhead placement and the pointer hit-test (change: parallel edges
// between the same node pair are fanned out as separated quadratic curves;
// straight single edges keep the legacy rendering exactly).
//
// The curve is a quadratic Bézier from the source centre to the target
// centre whose control point sits on the left normal of the chord at twice
// the apex offset — so the curve passes exactly `apexOffset` away from the
// chord midpoint. apexOffset 0 degenerates to the straight chord (the
// legacy moveTo/lineTo path).

// perpendicular separation between neighbouring parallel edges (model px)
export const EDGE_BEND_SPACING = 16;

// sampled points per edge for hit-testing and arrow placement
const CURVE_SAMPLES = 32;

export interface EdgePoint {
    x: number;
    y: number;
}

export interface EdgePath {
    // chord endpoints (node centres, unchanged by the fan-out)
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    // quadratic control point
    controlX: number;
    controlY: number;
    // curve apex distance from the chord (0 = straight)
    apexOffset: number;
    // curve point at t = 0.5 (label anchor)
    midX: number;
    midY: number;
    // even-parameter samples along the curve (hit-test + arrow base)
    points: EdgePoint[];
}

export function edgePath(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    apexOffset: number
): EdgePath {
    const dx = endX - startX;
    const dy = endY - startY;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    // left normal of the chord direction
    const nx = -dy / len;
    const ny = dx / len;
    // control point at twice the apex offset puts the curve apex itself at
    // apexOffset from the chord midpoint (quadratic midpoint = 0.25 P0 +
    // 0.5 C + 0.25 P2)
    const controlX = (startX + endX) / 2 + nx * apexOffset * 2;
    const controlY = (startY + endY) / 2 + ny * apexOffset * 2;

    const points: EdgePoint[] = [];
    for (let i = 0; i <= CURVE_SAMPLES; i++) {
        const t = i / CURVE_SAMPLES;
        const u = 1 - t;
        points.push({
            x: u * u * startX + 2 * u * t * controlX + t * t * endX,
            y: u * u * startY + 2 * u * t * controlY + t * t * endY,
        });
    }
    const mid = points[CURVE_SAMPLES / 2];

    return {
        startX,
        startY,
        endX,
        endY,
        controlX,
        controlY,
        apexOffset,
        midX: mid.x,
        midY: mid.y,
        points,
    };
}

// perpendicular bend offset for one edge of a same-pair group: members are
// ordered by natural edge id so the fan-out is stable across renders and
// reloads; a group of one keeps 0 (straight legacy rendering)
export function bendOffset(index: number, count: number): number {
    if (count <= 1) return 0;
    return (index - (count - 1) / 2) * EDGE_BEND_SPACING;
}

// minimum distance from p to the sampled path (hit-test metric, model px)
export function distanceToPath(p: EdgePoint, path: EdgePath): number {
    let best = Infinity;
    for (const q of path.points) {
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < best) best = d;
    }
    return best;
}

// point exactly `distance` model px along the curve from sample index
// fromIndex, walking the sample list with linear interpolation between
// samples (arrowhead placement); clamps at the path end
export function curvePointAtDistance(
    path: EdgePath,
    fromIndex: number,
    distance: number
): EdgePoint {
    const idx = Math.max(0, Math.min(path.points.length - 1, Math.round(fromIndex)));
    let prev = path.points[idx];
    let travelled = 0;
    for (let i = idx + 1; i < path.points.length; i++) {
        const q = path.points[i];
        const step = Math.hypot(q.x - prev.x, q.y - prev.y);
        if (travelled + step >= distance && step > 0) {
            const f = (distance - travelled) / step;
            return { x: prev.x + (q.x - prev.x) * f, y: prev.y + (q.y - prev.y) * f };
        }
        travelled += step;
        prev = q;
    }
    return prev;
}
