// unit tests for the shared edge geometry (src/edgeGeometry.ts): the fan-out
// maths that keeps parallel same-pair edges separated while straight single
// edges stay pixel-identical to the legacy rendering
import { describe, it, expect } from 'vitest';
import { edgePath, bendOffset, distanceToPath, EDGE_BEND_SPACING } from '../src/edgeGeometry';

describe('edgeGeometry', () => {
    // horizontal chord (100,100) -> (400,100): the left normal is (0,+1),
    // so a positive apex offset bows the curve downward (+y)
    const straight = () => edgePath(100, 100, 400, 100, 0);

    it('apex 0 degenerates to the straight chord (legacy parity)', () => {
        const p = straight();
        expect(p.controlX).toBe(250);
        expect(p.controlY).toBe(100);
        for (const q of p.points) {
            expect(q.y).toBe(100); // every sample on the chord line
        }
        expect(p.midX).toBeCloseTo(250);
        expect(p.midY).toBe(100);
    });

    it('sample points are deterministic across calls', () => {
        const a = edgePath(100, 100, 400, 100, 8);
        const b = edgePath(100, 100, 400, 100, 8);
        expect(b.points).toEqual(a.points);
    });

    it('bend offsets spread a symmetric fan around the chord', () => {
        expect(bendOffset(0, 1)).toBe(0); // single edge stays straight
        expect(bendOffset(0, 2)).toBe(-EDGE_BEND_SPACING / 2);
        expect(bendOffset(1, 2)).toBe(EDGE_BEND_SPACING / 2);
        expect(bendOffset(0, 3)).toBe(-EDGE_BEND_SPACING);
        expect(bendOffset(1, 3)).toBe(0);
        expect(bendOffset(2, 3)).toBe(EDGE_BEND_SPACING);
    });

    it('curved edges pass at the requested apex distance from the chord', () => {
        const p = edgePath(100, 100, 400, 100, 16);
        expect(p.midY).toBeCloseTo(116); // mid + normal * apexOffset
        // every sample stays on one side of the chord
        for (const q of p.points) expect(q.y).toBeGreaterThanOrEqual(100 - 1e-9);
    });

    it('the two curves of a 2-edge group keep EDGE_BEND_SPACING apart mid-course', () => {
        const upper = edgePath(100, 100, 400, 100, -EDGE_BEND_SPACING / 2);
        const lower = edgePath(100, 100, 400, 100, EDGE_BEND_SPACING / 2);
        // the curves share their endpoints by design; the separation that
        // matters is the apex distance and the mid-course clearance
        expect(upper.midY).toBeCloseTo(lower.midY - EDGE_BEND_SPACING, 5);
        const a = Math.floor(upper.points.length / 3);
        const b = Math.ceil((2 * upper.points.length) / 3);
        let minDist = Infinity;
        for (let i = a; i <= b; i++)
            minDist = Math.min(minDist, distanceToPath(upper.points[i], lower));
        expect(minDist).toBeGreaterThan(EDGE_BEND_SPACING * 0.8);
    });

    it('hit-test distance distinguishes the two curves of a pair', () => {
        const upper = edgePath(100, 100, 400, 100, -8); // apex (250, 92)
        const lower = edgePath(100, 100, 400, 100, 8); // apex (250, 108)
        // on-curve points hit their own curve and miss the neighbour
        expect(distanceToPath({ x: 250, y: 92 }, upper)).toBeLessThan(5);
        expect(distanceToPath({ x: 250, y: 92 }, lower)).toBeGreaterThan(5);
        expect(distanceToPath({ x: 250, y: 108 }, lower)).toBeLessThan(5);
        expect(distanceToPath({ x: 250, y: 108 }, upper)).toBeGreaterThan(5);
        // the shared endpoints converge (legacy ambiguity kept)
        expect(distanceToPath({ x: 120, y: 100 }, upper)).toBeLessThan(5);
        expect(distanceToPath({ x: 120, y: 100 }, lower)).toBeLessThan(5);
    });
});
