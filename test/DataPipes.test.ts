// src/DataPipes.test.ts
import { DataPipes } from '../src/DataPipes';
import type { EdgeConfig, NodeConfig } from '../src/DataPipes';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// 1x1 transparent pixel
const PIXEL_ICON =
    'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

describe('DataPipes', () => {

    let container: HTMLElement;

    beforeEach(() => {
        // Create a mock container element
        container = document.createElement('div');
        container.style.width = '800px';
        container.style.height = '600px';
        document.body.appendChild(container);
    });

    afterEach(() => {
        // Clean up DOM
        document.body.removeChild(container);
    });

    test('should initialize the canvas within the container', () => {
        const dp = new DataPipes(container, 2000, 2000);
        const canvas = container.querySelector('canvas')! as HTMLCanvasElement;
        expect(canvas).toBeTruthy();
        // pane-anchored HiDPI: backing store = visible pane x devicePixelRatio,
        // not the 2000x2000 model extent
        const dpr = (globalThis as { devicePixelRatio?: number }).devicePixelRatio || 1;
        expect(canvas.width).toBe(Math.round(800 * dpr));
        expect(canvas.height).toBe(Math.round(600 * dpr));
        expect(canvas.style.width).toBe('800px');
        expect(canvas.style.height).toBe('600px');
    });

    test('should initialize empty node and edge lists', () => {
        const dp = new DataPipes(container, 2000, 2000);
        const nodes = dp.getNodes();
        expect(Array.isArray(nodes)).toBe(true);
        expect(nodes).toEqual([]);
        const edges = dp.getEdges();
        expect(Array.isArray(edges)).toBe(true);
        expect(edges).toEqual([]);
    });

    test('should add nodes and edges', () => {
        const dp = new DataPipes(container, 2000, 2000);
        const cfg1 = { x: 100, y: 100, size: 50, label: 'Node 1' };
        const n1 = dp.addNode(cfg1);
        const cfg2 = { x: 100, y: 100, size: 10, label: 'Node 2' };
        const n2 = dp.addNode(cfg2);
        const cfg3 = { from: n1, to: n2 };
        dp.addEdge(cfg3 as EdgeConfig);
        const nodes = dp.getNodes();
        expect(Array.isArray(nodes)).toBe(true);
        const xnodes = [
            { x: 100, y: 100, size: 50, label: 'Node 1', selected: false, id: "N-1",
                "bgColor": "white", "borderColor": "red", "shape": "circle",
            },
            { x: 100, y: 100, size: 10, label: 'Node 2', selected: false, id: "N-2",
                "bgColor": "white", "borderColor": "red", "shape": "circle",
            }
        ]
        const xedges = [{ id: "E-1", from: "N-1", to: "N-2", selected: false, label: "E-1" }]
        expect(nodes).toEqual(xnodes);
        const edges = dp.getEdges();
        expect(Array.isArray(edges)).toBe(true);
        expect(edges).toEqual(xedges);
    });

    it('should invoke the callback with the correct result', () => {
        // Create a mock callback function
        const mockCallback = vi.fn();

        // Call the tested function
        const dp = new DataPipes(container, 2000, 2000, mockCallback);

        // Assert that the callback was called once
        expect(mockCallback).toHaveBeenCalledTimes(1);

        // Assert that the callback was called with the correct argument
        expect(mockCallback).toHaveBeenCalledWith({ state: "init" });
    });

    it('should not invoke the callback', () => {
        // Create a mock callback function
        const mockCallback = vi.fn();

        // Call the tested function
        const dp = new DataPipes(container, 2000, 2000);

        // Assert that the callback was called once
        expect(mockCallback).toHaveBeenCalledTimes(0);

    });



    it('should dispatch a custom event with the correct detail', () => {

        // Mock the event listener
        const mockListener = vi.fn();

        // Attach the mock listener to the element
        container.addEventListener('testEvent', mockListener);

        // Call the tested function
        const dp = new DataPipes(container, 2000, 2000, "testEvent");

        // Assert that the listener was called once
        expect(mockListener).toHaveBeenCalledTimes(1);

        // Assert that the listener was called with the correct event
        expect(mockListener.mock.calls[0][0]).toBeInstanceOf(CustomEvent);

        // Assert the event's detail payload
        const event = mockListener.mock.calls[0][0] as CustomEvent;
        expect(event.detail).toEqual({ state: "init" });
    });

    it('should not dispatch a custom event', () => {

        // Mock the event listener
        const mockListener = vi.fn();

        // Attach the mock listener to the element
        container.addEventListener('testEvent', mockListener);

        // Call the tested function
        const dp = new DataPipes(container, 2000, 2000);

        // Assert that the listener was called once
        expect(mockListener).toHaveBeenCalledTimes(0);

    });

    it('should dispatch a custom event upon pointer upt', () => {

        // Mock the event listener
        const mockListener = vi.fn();

        // Attach the mock listener to the element
        container.addEventListener('testEvent', mockListener);

        // Call the tested function
        const dp = new DataPipes(container, 2000, 2000, "testEvent");
        // Retrieve the wrapper created by the module
        const wrapper = dp.getWrapper();


        // Simulate a pointerdown event
        const pEvent = new PointerEvent('pointerup', {
            bubbles: false,
            cancelable: true,
            pointerId: 1,
        });
        wrapper.dispatchEvent(pEvent);

        // Assert that the listener was called twice (1. for init)
        expect(mockListener).toHaveBeenCalledTimes(2);

        // Assert that the listener was called with the correct event
        expect(mockListener.mock.calls[0][0]).toBeInstanceOf(CustomEvent);
        // Assert that the listener was called with the correct event
        expect(mockListener.mock.calls[1][0]).toBeInstanceOf(CustomEvent);

        // Assert the event's detail payload
        const event1 = mockListener.mock.calls[0][0] as CustomEvent;
        expect(event1.detail).toEqual({ state: "init" });
        const event2 = mockListener.mock.calls[1][0] as CustomEvent;
        expect(event2.detail).toEqual({ state: "up", node: "", edge: "" });
    });

    // ---------------------------------------------------------------
    // input ports: occupancy + kind validation

    describe('input ports', () => {
        let dp: DataPipes;
        let events: Array<Record<string, any>>;

        beforeEach(() => {
            events = [];
            dp = new DataPipes(container, 2000, 2000, (e) => events.push(e));
            dp.addNode({ id: 'src', x: 10, y: 10, size: 40, outputKind: 'data' });
            dp.addNode({
                id: 'dst', x: 300, y: 10, size: 40,
                inputs: [{ id: 'A', kind: 'data' }, { id: 'B', kind: 'data' }],
            });
        });

        it('declared ports must be named by the edge', () => {
            expect(dp.addEdge({ id: 'bad1', from: 'src', to: 'dst' } as EdgeConfig)).toBeNull();
            expect(events.filter(e => e.state === 'edgeRejected')[0]).toMatchObject({ reason: 'missing-port' });
        });

        it('undeclared ports are rejected', () => {
            expect(dp.addEdge({ id: 'bad2', from: 'src', to: 'dst', toPort: 'Z' } as EdgeConfig)).toBeNull();
            expect(events.filter(e => e.state === 'edgeRejected')[0]).toMatchObject({ reason: 'undeclared-port' });
        });

        it('incompatible kinds are rejected, matching kinds accepted', () => {
            dp.addNode({ id: 'img', x: 10, y: 300, size: 40, outputKind: 'image' });
            expect(dp.addEdge({ id: 'bad3', from: 'img', to: 'dst', toPort: 'A' })).toBeNull();
            expect(events.filter(e => e.state === 'edgeRejected')[0]).toMatchObject({ reason: 'kind-mismatch' });
            expect(dp.addEdge({ id: 'ok', from: 'src', to: 'dst', toPort: 'A' })).toBe('ok');
        });

        it('rebinding an occupied input replaces the previous edge', () => {
            expect(dp.addEdge({ id: 'e1', from: 'src', to: 'dst', toPort: 'A' })).toBe('e1');
            expect(dp.addEdge({ id: 'e2', from: 'src', to: 'dst', toPort: 'A' })).toBe('e2');
            const edges = dp.getEdges().filter(e => e.to === 'dst' && e.toPort === 'A');
            expect(edges.length).toBe(1);
            expect(edges[0].id).toBe('e2');
        });

        it('freeInputs reflects occupancy', () => {
            expect(dp.freeInputs('dst')).toEqual(['A', 'B']);
            dp.addEdge({ id: 'e1', from: 'src', to: 'dst', toPort: 'A' });
            expect(dp.freeInputs('dst')).toEqual(['B']);
            dp.removeEdge('src', 'dst');
            expect(dp.freeInputs('dst')).toEqual(['A', 'B']);
        });

        it('nodes without declared inputs keep accepting generic edges', () => {
            dp.addNode({ id: 'plain', x: 500, y: 500, size: 40 });
            expect(dp.addEdge({ id: 'g1', from: 'plain', to: 'src' })).toBe('g1');
        });

        it('adding an edge into an occupied single-input node rebinds (host sees edgeRemoved)', () => {
            dp.addNode({ id: 'single', x: 300, y: 300, size: 40, inputs: [{ id: 'A' }] });
            dp.addEdge({ id: 'e1', from: 'src', to: 'single', toPort: 'A' });
            dp.addEdge({ id: 'e2', from: 'src', to: 'single', toPort: 'A' });
            const removed = events.filter(e => e.state === 'edgeRemoved');
            expect(removed.length).toBe(1);
            expect(removed[0].edges[0].id).toBe('e1');
        });

        it('self-connections and unknown nodes are rejected', () => {
            expect(dp.addEdge({ id: 's1', from: 'src', to: 'src', toPort: 'A' })).toBeNull();
            expect(dp.addEdge({ id: 'u1', from: 'nope', to: 'dst', toPort: 'A' })).toBeNull();
        });
    });

    // ---------------------------------------------------------------
    // drag edge creation (edgehandles equivalent)

    describe('drag edge creation', () => {
        let dp: DataPipes;
        let events: Array<Record<string, any>>;

        beforeEach(() => {
            events = [];
            dp = new DataPipes(container, 2000, 2000, (e) => events.push(e), { holdMs: 50 });
            dp.addNode({ id: 'src', x: 100, y: 100, size: 40, outputKind: 'data' });
            dp.addNode({
                id: 'dst', x: 400, y: 100, size: 40,
                inputs: [{ id: 'A' }, { id: 'B' }],
            });
        });

        const pointer = (type: string, x: number, y: number) => {
            const rect = dp.getWrapper().getBoundingClientRect();
            dp.getWrapper().dispatchEvent(new PointerEvent(type, {
                bubbles: true, pointerId: 1,
                clientX: rect.left + x, clientY: rect.top + y,
            }));
        };

        it('drop on a target emits edgeTarget with free inputs, not an edge', () => {
            dp.startEdge('src');
            pointer('pointerdown', 420, 120);
            pointer('pointerup', 420, 120);
            const targets = events.filter(e => e.state === 'edgeTarget');
            expect(targets.length).toBe(1);
            expect(targets[0]).toMatchObject({ from: 'src', to: 'dst', freeInputs: ['A', 'B'] });
            // host decides: no edge unless addEdge is called
            expect(dp.getEdges().length).toBe(0);
            // host confirms and the edge appears
            expect(dp.addEdge({ id: 'c1', from: 'src', to: 'dst', toPort: 'A' })).toBe('c1');
            expect(dp.getEdges().length).toBe(1);
        });

        it('drop on empty canvas or the source itself emits edgeCancel', () => {
            dp.startEdge('src');
            pointer('pointerdown', 800, 400);
            pointer('pointerup', 800, 400);
            expect(events.filter(e => e.state === 'edgeCancel').length).toBe(1);

            dp.startEdge('src');
            pointer('pointerdown', 120, 120);
            pointer('pointerup', 120, 120);
            expect(events.filter(e => e.state === 'edgeCancel').length).toBe(2);
            expect(events.filter(e => e.state === 'edgeTarget').length).toBe(0);
        });

        it('cancelEdge() emits edgeCancel and clears the mode', () => {
            dp.startEdge('src');
            pointer('pointermove', 300, 300);
            dp.cancelEdge();
            expect(events.filter(e => e.state === 'edgeCancel').length).toBe(1);
            // a later drop must not create targets any more
            pointer('pointerdown', 420, 120);
            pointer('pointerup', 420, 120);
            expect(events.filter(e => e.state === 'edgeTarget').length).toBe(0);
        });

        it('occupied single-input target reports no free inputs', () => {
            dp.addNode({ id: 'one', x: 700, y: 100, size: 40, inputs: [{ id: 'A' }] });
            dp.addEdge({ id: 'e1', from: 'src', to: 'one', toPort: 'A' });
            expect(dp.freeInputs('one')).toEqual([]);
            dp.startEdge('src');
            pointer('pointerdown', 720, 120);
            pointer('pointerup', 720, 120);
            const targets = events.filter(e => e.state === 'edgeTarget');
            expect(targets[0]).toMatchObject({ to: 'one', freeInputs: [] });
        });

        it('removing a node cancels a pending drag from it', () => {
            dp.startEdge('src');
            dp.removeNode('src');
            expect(events.filter(e => e.state === 'edgeCancel').length).toBe(1);
        });
    });

    // ---------------------------------------------------------------
    // edge hit-testing / deletion + long-press

    describe('edge hit-testing and deletion', () => {
        let dp: DataPipes;
        let events: Array<Record<string, any>>;

        beforeEach(() => {
            events = [];
            dp = new DataPipes(container, 2000, 2000, (e) => events.push(e), { holdMs: 60 });
            dp.addNode({ id: 'a', x: 100, y: 100, size: 40 });
            dp.addNode({ id: 'b', x: 500, y: 100, size: 40 });
            dp.addEdge({ id: 'e1', from: 'a', to: 'b' });
        });

        const pointer = (type: string, x: number, y: number) => {
            const rect = dp.getWrapper().getBoundingClientRect();
            dp.getWrapper().dispatchEvent(new PointerEvent(type, {
                bubbles: true, pointerId: 1,
                clientX: rect.left + x, clientY: rect.top + y,
            }));
        };

        it('mid-edge long-press fires edgeHold', async () => {
            pointer('pointerdown', 320, 120);
            await new Promise(r => setTimeout(r, 120));
            expect(events.filter(e => e.state === 'edgeHold').length).toBe(1);
            pointer('pointerup', 320, 120);
        });

        it('removeEdgeById removes the edge and reports it', () => {
            dp.removeEdgeById('e1');
            expect(dp.getEdges().length).toBe(0);
            expect(events.filter(e => e.state === 'edgeRemoved')[0].edges[0].id).toBe('e1');
        });

        it('removeNode drops connected edges and reports each of them', () => {
            dp.addNode({ id: 'c', x: 500, y: 500, size: 40 });
            dp.addEdge({ id: 'e2', from: 'a', to: 'c' });
            events.length = 0;
            dp.removeNode('a');
            expect(dp.getEdges().length).toBe(0);
            expect(dp.getNodes().map(n => n.id)).toEqual(['b', 'c']);
            const removed = events.filter(e => e.state === 'edgeRemoved');
            expect(removed.length).toBe(1);
            expect(removed[0].edges.map((e: EdgeConfig) => e.id).sort()).toEqual(['e1', 'e2']);
        });

        it('moving a node cancels the pending hold', async () => {
            pointer('pointerdown', 120, 120);
            pointer('pointermove', 160, 120);
            await new Promise(r => setTimeout(r, 130));
            expect(events.filter(e => e.state === 'nodeHold').length).toBe(0);
            pointer('pointerup', 160, 120);
        });
    });

    // ---------------------------------------------------------------
    // node selection + long-press + drag

    describe('node events', () => {
        let dp: DataPipes;
        let events: Array<Record<string, any>>;

        beforeEach(() => {
            events = [];
            dp = new DataPipes(container, 2000, 2000, (e) => events.push(e), { holdMs: 60 });
            dp.addNode({ id: 'n1', x: 100, y: 100, size: 40 });
        });

        const pointer = (type: string, x: number, y: number) => {
            const rect = dp.getWrapper().getBoundingClientRect();
            dp.getWrapper().dispatchEvent(new PointerEvent(type, {
                bubbles: true, pointerId: 1,
                clientX: rect.left + x, clientY: rect.top + y,
            }));
        };

        it('selection change emits nodeSelect', () => {
            pointer('pointerdown', 120, 120);
            expect(events.filter(e => e.state === 'nodeSelect')[0]).toMatchObject({ node: 'n1' });
            pointer('pointerup', 120, 120);
            pointer('pointerdown', 600, 600); // empty canvas unselects
            expect(events.filter(e => e.state === 'nodeSelect')[1]).toMatchObject({ node: null });
        });

        it('steady press fires nodeHold after the configured delay', async () => {
            pointer('pointerdown', 120, 120);
            await new Promise(r => setTimeout(r, 130));
            expect(events.filter(e => e.state === 'nodeHold').length).toBe(1);
            pointer('pointerup', 120, 120);
        });

        it('dragging moves the node and keeps edges attached', () => {
            dp.addNode({ id: 'n2', x: 500, y: 100, size: 40 });
            dp.addEdge({ id: 'e1', from: 'n1', to: 'n2' });
            pointer('pointerdown', 120, 120);
            pointer('pointermove', 300, 300);
            pointer('pointerup', 300, 300);
            const n1 = dp.getNodes().find(n => n.id === 'n1')!;
            expect(n1.x).toBe(280); // p.x - grab offset
            expect(n1.y).toBe(280);
            expect(dp.getEdges().length).toBe(1);
            const ev = events.filter(e => e.state === 'up');
            expect(ev.length).toBe(1);
            expect(ev[0]).toMatchObject({ node: 'n1', edge: '' });
        });
    });

    // ---------------------------------------------------------------
    // visuals: shapes + icon cache

    describe('shapes and icons', () => {
        it('draws the new shapes without errors', () => {
            const dp = new DataPipes(container, 2000, 2000);
            for (const shape of ['rect', 'roundrect', 'octagon', 'square', 'circle', 'star'] as const) {
                expect(dp.addNode({ id: `s-${shape}`, x: 50, y: 50, size: 50, shape })).toBe(`s-${shape}`);
            }
            expect(dp.getNodes().length).toBe(6);
        });

        it('caches icons per source (one decode per src)', async () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.addNode({ id: 'i1', x: 50, y: 50, size: 50, icon: PIXEL_ICON });
            dp.render; // draw pass happens in addNode
            await new Promise(r => setTimeout(r, 80));
            dp.addNode({ id: 'i2', x: 200, y: 50, size: 50, icon: PIXEL_ICON });
            await new Promise(r => setTimeout(r, 80));
            expect(dp.getIconCacheSize()).toBe(1);
        });
    });

    // ---------------------------------------------------------------
    // deterministic JSON round-trip

    describe('JSON round-trip', () => {
        it('round-trips nodes and edges exactly', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.addNode({ id: 'src', x: 10, y: 10.24, size: 40, outputKind: 'data', icon: PIXEL_ICON });
            dp.addNode({ id: 'dst', x: 300, y: 10, size: 40, inputs: [{ id: 'A', kind: 'data' }, { id: 'B' }] });
            dp.addEdge({ id: 'e1', from: 'src', to: 'dst', toPort: 'A', label: 'e1-A' });
            const json = dp.toJSON();
            expect(json.nodes.map(n => n.id)).toEqual(['dst', 'src']);
            expect(json.edges).toEqual([{
                id: 'e1', from: 'src', to: 'dst', label: 'e1-A', selected: false, toPort: 'A',
            }]);
            dp.fromJSON(json);
            expect(dp.getNodes().length).toBe(2);
            expect(dp.getEdges().length).toBe(1);
            expect(dp.freeInputs('dst')).toEqual(['B']);
            const src = dp.getNodes().find(n => n.id === 'src')!;
            expect(src.x).toBe(10);
            expect(src.y).toBe(10.2); // rounded coordinate restored
        });

        it('is deterministic (positions rounded, ids sorted numerically)', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.addNode({ id: 'N-10', x: 5.14, y: 3.336, size: 40, label: 'ten' });
            dp.addNode({ x: 100, y: 100, size: 40, label: 'one' });
            const a = JSON.stringify(dp.toJSON());
            const b = JSON.stringify(dp.toJSON());
            expect(a).toBe(b);
            const ids = dp.toJSON().nodes.map(n => n.id);
            expect(ids).toEqual(['N-2', 'N-10']); // natural id order
            const ten = dp.toJSON().nodes.find(n => n.id === 'N-10')!;
            expect(ten.x).toBe(5.1);
            expect(ten.y).toBe(3.3);
        });

        it('fromJSON continues id counters without collisions', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.addNode({ id: 'N-10', x: 0, y: 0, size: 40 });
            dp.addNode({ id: 'N-2', x: 50, y: 0, size: 40 });
            dp.addEdge({ id: 'E-7', from: 'N-10', to: 'N-2' });
            dp.fromJSON(dp.toJSON());
            expect(dp.addNode({ x: 500, y: 0, size: 40 })).toBe('N-11');
            expect(dp.addEdge({ from: 'N-2', to: 'N-11' })).toBe('E-8');
        });

        it('rejects malformed graph JSON', () => {
            const dp = new DataPipes(container, 2000, 2000);
            expect(() => dp.fromJSON({} as any)).toThrow();
            expect(() => dp.fromJSON({ nodes: [{}], edges: [] } as any)).toThrow();
        });
    });

    // ---------------------------------------------------------------
    // viewport: fit-to-content, zoom limits, png export

    describe('viewport and export', () => {
        it('fitToContent frames the graph into the container (centred)', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.addNode({ id: 'n1', x: 100, y: 100, size: 100 });
            dp.fitToContent();
            const v = dp.getView();
            // scale clamped to default max 1; bbox 100x100 -> centred:
            // tx = (800-100)/2 - 100 = 250, ty = (600-100)/2 - 100 = 150
            expect(v.scale).toBe(1);
            expect(v.translateX).toBe(250);
            expect(v.translateY).toBe(150);
        });

        it('fitToContent default margin of 40px is applied when scale is free', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.zoomLimits(0.05, 20);
            dp.addNode({ id: 'n1', x: 100, y: 100, size: 100 });
            dp.fitToContent();
            const v = dp.getView();
            // scale = min((800-80)/100, (600-80)/100) = 5.2
            expect(v.scale).toBeCloseTo(5.2, 5);
            expect(v.translateX).toBeCloseTo(-380, 5);
            expect(v.translateY).toBeCloseTo(-480, 5);
        });

        it('fitToContent on an empty graph resets the view', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.pan(100, 100);
            dp.fitToContent();
            expect(dp.getView().translateX).toBe(0);
            expect(dp.getView().translateY).toBe(0);
        });

        it('honours zoomLimits', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.zoomLimits(0.5, 2);
            for (let i = 0; i < 8; i++) dp.zoomin();
            expect(dp.getZoom()).toBe(2);
            for (let i = 0; i < 12; i++) dp.zoomout();
            expect(dp.getZoom()).toBe(0.5);
        });

        it('png returns a dataURL and respects maxWidth', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.addNode({ id: 'n1', x: 100, y: 100, size: 100 });
            const png = dp.png({ bg: '#ffffff', maxWidth: 1280 });
            expect(png.startsWith('data:image/png;base64,')).toBe(true);
            const full = dp.png({});
            expect(full.startsWith('data:image/png;base64,')).toBe(true);
        });

        it('png export is independent of the live viewport', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.zoomLimits(0.5, 10);
            dp.addNode({ id: 'n1', x: 100, y: 100, size: 100 });
            const atRest = dp.png({ bg: '#ffffff', maxWidth: 1920 });
            // zoom to 10x and pan far off-centre; the export must not care
            for (let i = 0; i < 14; i++) dp.zoomin();
            expect(dp.getZoom()).toBe(10);
            dp.pan(5000, -5000);
            const zoomed = dp.png({ bg: '#ffffff', maxWidth: 1920 });
            expect(zoomed).toBe(atRest); // whole bbox at the same export scale
            expect(dp.getLastPngSize()!.w).toBeLessThanOrEqual(1920);
        });

        it('center() uses CSS px units for pane and model extent', () => {
            // dpr 2 would expose the old device-px mixing bug (canvas.width)
            const desc = Object.getOwnPropertyDescriptor(globalThis, 'devicePixelRatio');
            Object.defineProperty(globalThis, 'devicePixelRatio', { configurable: true, value: 2 });
            try {
                const dp = new DataPipes(container, 2000, 2000);
                dp.zoomLimits(0.5, 10);
                dp.zoomin(); // arbitrary scale, must not matter
                dp.center();
                const v = dp.getView();
                // model centre (1000, 1000) sits at pane centre (400, 300)
                expect(v.translateX).toBeCloseTo(400 - 1000 * v.scale, 5);
                expect(v.translateY).toBeCloseTo(300 - 1000 * v.scale, 5);
            } finally {
                if (desc) Object.defineProperty(globalThis, 'devicePixelRatio', desc);
                else delete (globalThis as { devicePixelRatio?: number }).devicePixelRatio;
            }
        });
    });

    // ---------------------------------------------------------------
    // per-edge line style (datencafe pipeline-dag change): dotted marks
    // edges that carry no valid data, lineColor overrides the stroke

    describe('edge line styling', () => {
        it('renders dotted edges with a shorter dash pattern', () => {
            const dp = new DataPipes(container, 2000, 2000);
            const n1 = dp.addNode({ x: 100, y: 100, size: 50 });
            const n2 = dp.addNode({ x: 300, y: 100, size: 50 });
            const edgeId = dp.addEdge({ from: n1, to: n2 });
            const dashSpy = vi.spyOn(CanvasRenderingContext2D.prototype, 'setLineDash');
            dp.modifyEdgeStyle(edgeId!, { lineStyle: 'dotted' });
            expect(dashSpy).toHaveBeenCalledWith([4, 6]);
            dashSpy.mockRestore();
        });

        it('solid remains the default rendering', () => {
            const dp = new DataPipes(container, 2000, 2000);
            const n1 = dp.addNode({ x: 100, y: 100, size: 50 });
            const n2 = dp.addNode({ x: 300, y: 100, size: 50 });
            const edgeId = dp.addEdge({ from: n1, to: n2 })!;
            const edges = dp.getEdges();
            expect((edges[0] as EdgeConfig).lineStyle ?? 'solid').toBe('solid');
            const dashSpy = vi.spyOn(CanvasRenderingContext2D.prototype, 'setLineDash');
            dp.modifyEdgeStyle(edgeId, { lineStyle: 'solid' });
            expect(dashSpy).toHaveBeenCalledWith([]);
            dashSpy.mockRestore();
        });

        it('keeps arbitrary per-edge fields (lineColor) on the edge object', () => {
            const dp = new DataPipes(container, 2000, 2000);
            const n1 = dp.addNode({ x: 100, y: 100, size: 50 });
            const n2 = dp.addNode({ x: 300, y: 100, size: 50 });
            const edgeId = dp.addEdge({ from: n1, to: n2 })!;
            dp.modifyEdgeStyle(edgeId, { lineColor: '#999', lineStyle: 'dotted' });
            const edge = dp.getEdges().find(e => e.id === edgeId) as EdgeConfig;
            expect(edge.lineColor).toBe('#999');
            expect(edge.lineStyle).toBe('dotted');
        });
    });

    // ---------------------------------------------------------------
    // gestures (owner feedback): wheel zoom to cursor, background pan, pinch

    describe('gestures', () => {
        let dp: DataPipes;
        let events: Array<Record<string, any>>;

        beforeEach(() => {
            events = [];
            dp = new DataPipes(container, 2000, 2000, (e) => events.push(e));
            dp.zoomLimits(0.5, 10);
            dp.addNode({ id: 'n1', x: 100, y: 100, size: 40 });
        });

        const pointer = (type: string, id: number, x: number, y: number) => {
            const rect = dp.getWrapper().getBoundingClientRect();
            dp.getWrapper().dispatchEvent(new PointerEvent(type, {
                bubbles: true, pointerId: id,
                clientX: rect.left + x, clientY: rect.top + y,
            }));
        };
        const wheel = (x: number, y: number, deltaY: number) => {
            const rect = dp.getWrapper().getBoundingClientRect();
            dp.getWrapper().dispatchEvent(new WheelEvent('wheel', {
                bubbles: true, cancelable: true,
                clientX: rect.left + x, clientY: rect.top + y, deltaY,
            }));
        };

        it('wheel zoom keeps the point under the cursor fixed', () => {
            // cursor sits exactly on the node centre; the model point is read
            // through the documented camera contract: screen = t + model*scale
            const readModel = (clientX: number, clientY: number) => {
                const v = dp.getView();
                const rect = dp.getWrapper().getBoundingClientRect();
                return {
                    x: (clientX - rect.left - v.translateX) / v.scale,
                    y: (clientY - rect.top - v.translateY) / v.scale,
                };
            };
            const base = dp.getWrapper().getBoundingClientRect();
            const cx = base.left + 120, cy = base.top + 120; // on the node
            wheel(cx, cy, -100);
            expect(dp.getZoom()).toBeCloseTo(1.2, 5);
            // node centre stays under the cursor
            const m = readModel(cx, cy);
            expect(m.x).toBeCloseTo(120, 5);
            expect(m.y).toBeCloseTo(120, 5);
        });

        it('wheel zoom honours the zoom limits', () => {
            for (let i = 0; i < 16; i++) wheel(100, 100, -100);
            expect(dp.getZoom()).toBe(10);
            for (let i = 0; i < 30; i++) wheel(100, 100, 100);
            expect(dp.getZoom()).toBe(0.5);
        });

        it('background drag pans the view and hit-testing follows', () => {
            pointer('pointerdown', 1, 700, 300); // empty canvas
            pointer('pointermove', 1, 900, 200);
            pointer('pointerup', 1, 900, 200);
            const v = dp.getView();
            expect(v.translateX).toBe(200);
            expect(v.translateY).toBe(-100);
            // the node centre is now on screen at t + 120*scale; a press there
            // must still hit it (pointer mapping through the inverse viewport)
            pointer('pointerdown', 2, v.translateX + 120 * v.scale, v.translateY + 120 * v.scale);
            // panning keeps selection: a press on the node still selects it
            expect(dp.getNodes()[0].selected).toBe(true);
        });

        it('a background click without movement still clears the selection', () => {
            const rect = dp.getWrapper().getBoundingClientRect();
            // press the node -> selected
            pointer('pointerdown', 1, 120, 120);
            expect(dp.getNodes()[0].selected).toBe(true);
            pointer('pointerup', 1, 120, 120);
            // background click without movement clears it
            pointer('pointerdown', 2, 600, 300);
            pointer('pointerup', 2, 600, 300);
            expect(dp.getNodes()[0].selected).toBe(false);
        });

        it('two background pointers pinch-zoom around the initial midpoint', () => {
            // both presses on EMPTY canvas (the node sits at 100..140)
            pointer('pointerdown', 1, 600, 600);
            pointer('pointerdown', 2, 800, 800); // distance 282.8
            pointer('pointermove', 2, 900, 900); // distance 424.3 -> scale 1.5x
            expect(dp.getZoom()).toBeCloseTo(1.5, 1);
            pointer('pointerup', 2, 900, 900);
            pointer('pointerup', 1, 600, 600);
        });

        it('png export crops to the graph content instead of the raw canvas', () => {
            const png = dp.png({ bg: '#ffffff', maxWidth: 1280 });
            expect(png.startsWith('data:image/png;base64,')).toBe(true);
            const size = dp.getLastPngSize()!;
            // bbox w: 40 + 2*30 margin = 100 -> upscaled to 300 (cap 3), not 1280/2000;
            // bbox h adds title label space (textSize 16 + 10) above the node
            expect(size.w).toBeLessThanOrEqual(1280);
            expect(size.w).toBeLessThanOrEqual(3 * 100 + 2);
            expect(size.h).toBeLessThanOrEqual(3 * 126 + 2);
            const big = dp.png({ bg: '#ffffff', maxWidth: 50 });
            expect(dp.getLastPngSize()!.w).toBe(50); // small target downscales by width
        });
    });

    // ---------------------------------------------------------------
    // parallel same-pair edges: automatic fan-out (separated curves)

    describe('parallel same-pair edges', () => {
        let dp: DataPipes;
        let events: Array<Record<string, any>>;

        beforeEach(() => {
            events = [];
            dp = new DataPipes(container, 2000, 2000, (e) => events.push(e), { holdMs: 50 });
            dp.addNode({ id: 'src', x: 100, y: 100, size: 40, outputKind: 'data' });
            dp.addNode({
                id: 'dst', x: 400, y: 100, size: 40,
                inputs: [{ id: 'A' }, { id: 'B' }],
            });
        });

        const pointer = (type: string, x: number, y: number) => {
            const rect = dp.getWrapper().getBoundingClientRect();
            dp.getWrapper().dispatchEvent(new PointerEvent(type, {
                bubbles: true, pointerId: 1,
                clientX: rect.left + x, clientY: rect.top + y,
            }));
        };

        const addPair = () => {
            expect(dp.addEdge({ id: 'E-1', from: 'src', to: 'dst', toPort: 'A' })).toBe('E-1');
            expect(dp.addEdge({ id: 'E-2', from: 'src', to: 'dst', toPort: 'B' })).toBe('E-2');
        };

        const holdAt = async (x: number, y: number): Promise<string[]> => {
            pointer('pointerdown', x, y);
            await new Promise((r) => setTimeout(r, 150));
            pointer('pointerup', x, y);
            return events.filter(e => e.state === 'edgeHold').map(e => e.edge);
        };

        it('both edges of a same-pair group exist and stay individually hittable', async () => {
            addPair();
            // chord (120,120) -> (420,120): E-1 (natural id first) bows up
            // (apex 270,112), E-2 bows down (apex 270,128)
            expect(await holdAt(270, 112)).toEqual(['E-1']);
            // a fresh press toggles selection off, so reset before the second
            await new Promise((r) => setTimeout(r, 50));
            events.length = 0;
            expect(await holdAt(270, 128)).toEqual(['E-2']);
        });

        it('a single edge between a pair keeps the straight rendering and hit', async () => {
            expect(dp.addEdge({ id: 'E-1', from: 'src', to: 'dst', toPort: 'A' })).toBe('E-1');
            expect(await holdAt(270, 120)).toEqual(['E-1']); // straight chord midpoint
        });
    });

    // ---------------------------------------------------------------
    // pane-anchored canvas resolution (native-resolution redraw change)

    describe('canvas raster resolution', () => {
        const frame = () => new Promise(r => requestAnimationFrame(() => r(null)));
        const dprOf = () => (globalThis as { devicePixelRatio?: number }).devicePixelRatio || 1;

        it('sizes the backing store to pane x dpr, not the model extent', () => {
            const dp = new DataPipes(container, 2000, 2000);
            const c = dp.getCanvas();
            expect(c.width).toBe(Math.round(800 * dprOf()));
            expect(c.height).toBe(Math.round(600 * dprOf()));
        });

        it('keeps the backing store when only the camera changes', async () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.zoomLimits(0.5, 10);
            const w0 = dp.getCanvas().width;
            const h0 = dp.getCanvas().height;
            for (let i = 0; i < 5; i++) dp.zoomin();
            await frame();
            expect(dp.getZoom()).toBeGreaterThan(2);
            expect(dp.getCanvas().width).toBe(w0); // pane unchanged
            expect(dp.getCanvas().height).toBe(h0);
        });

        it('reallocates on container resize and keeps the viewport', async () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.pan(33, 44);
            const v0 = dp.getView();
            container.style.width = '400px';
            container.style.height = '300px';
            window.dispatchEvent(new Event('resize'));
            await frame();
            expect(dp.getCanvas().width).toBe(Math.round(400 * dprOf()));
            expect(dp.getCanvas().height).toBe(Math.round(300 * dprOf()));
            expect(dp.getView()).toEqual(v0); // camera kept (no view reset)
        });

        it('re-reads devicePixelRatio at the next repaint', async () => {
            const dp = new DataPipes(container, 2000, 2000);
            const dpr = dprOf();
            const desc = Object.getOwnPropertyDescriptor(globalThis, 'devicePixelRatio');
            Object.defineProperty(globalThis, 'devicePixelRatio', { configurable: true, value: dpr * 2 });
            try {
                dp.zoomin();
                await frame();
                expect(dp.getCanvas().width).toBe(Math.round(800 * dpr * 2));
                expect(dp.getCanvas().height).toBe(Math.round(600 * dpr * 2));
            } finally {
                if (desc) Object.defineProperty(globalThis, 'devicePixelRatio', desc);
                else delete (globalThis as { devicePixelRatio?: number }).devicePixelRatio;
            }
        });
    });

    // ---------------------------------------------------------------
    // repaint scheduling: one coalesced repaint per camera burst

    describe('viewport repaint scheduling', () => {
        let dp: DataPipes;
        const frame = () => new Promise(r => requestAnimationFrame(() => r(null)));

        beforeEach(() => {
            dp = new DataPipes(container, 2000, 2000);
            dp.zoomLimits(0.5, 10);
            dp.addNode({ id: 'n1', x: 100, y: 100, size: 40 });
        });

        it('coalesces a camera burst into a single repaint', async () => {
            const before = dp.getRenderCount();
            for (let i = 0; i < 8; i++) dp.zoomin();
            expect(dp.getRenderCount()).toBe(before); // scheduled, not painted yet
            await frame();
            await frame();
            expect(dp.getRenderCount()).toBe(before + 1);
        });

        it('every viewport mutator schedules a repaint', async () => {
            const repaints = async (fn: () => void) => {
                const before = dp.getRenderCount();
                fn();
                await frame();
                return dp.getRenderCount() - before;
            };
            expect(await repaints(() => dp.zoomin())).toBe(1);
            expect(await repaints(() => dp.zoomout())).toBe(1);
            expect(await repaints(() => dp.zoomLimits(0.5, 10))).toBe(1);
            expect(await repaints(() => dp.pan(10, 10))).toBe(1);
            expect(await repaints(() => dp.resetView())).toBe(1);
            expect(await repaints(() => dp.center())).toBe(1);
            expect(await repaints(() => dp.fitToContent())).toBe(1);
        });

        it('graph mutations still repaint synchronously', () => {
            const before = dp.getRenderCount();
            dp.addNode({ id: 'n2', x: 300, y: 300, size: 40 });
            expect(dp.getRenderCount()).toBe(before + 1);
        });
    });

    // ---------------------------------------------------------------
    // pointer mapping fidelity at arbitrary viewports

    describe('pointer mapping across viewports', () => {
        it('resolves identical model targets at zoom 1 and zoom ~4 with translation', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.zoomLimits(0.25, 10);
            dp.addNode({ id: 'n1', x: 100, y: 100, size: 80 });
            const wrapper = dp.getWrapper();
            // press at the pane position where model (mx,my) is rendered:
            // screen = t + model*scale (documented camera contract)
            const press = (mx: number, my: number) => {
                const v = dp.getView();
                const rect = wrapper.getBoundingClientRect();
                const o = { clientX: rect.left + v.translateX + mx * v.scale, clientY: rect.top + v.translateY + my * v.scale };
                wrapper.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, ...o }));
                wrapper.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, ...o }));
            };
            // zoom 1: interior selects, background clears
            press(120, 120);
            expect(dp.getNodes()[0].selected).toBe(true);
            press(400, 400);
            expect(dp.getNodes()[0].selected).toBe(false);
            // zoom 4.x with translation: node still hit on-screen, and a
            // point left of it does not
            for (let i = 0; i < 8; i++) dp.zoomin(); // 1.2^8 == 4.2998
            dp.pan(-350, -200);
            press(120, 120);
            expect(dp.getNodes()[0].selected).toBe(true);
            press(90, 95); // outside the node bounds (100..180)
            expect(dp.getNodes()[0].selected).toBe(false);
        });
    });

    // ---------------------------------------------------------------
    // conservative viewport culling on repaint (export unaffected)

    describe('viewport culling', () => {
        const frame = () => new Promise(r => requestAnimationFrame(() => r(null)));
        it('repaint draws only shapes intersecting the window; crossing edges survive', async () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.zoomLimits(0.5, 10);
            dp.addNode({ id: 'a', x: 0, y: 0, size: 80, shape: 'rect' });
            dp.addNode({ id: 'b', x: 600, y: 600, size: 80, shape: 'rect' });
            dp.addNode({ id: 'far', x: 1500, y: 1500, size: 80, shape: 'rect' });
            dp.addEdge({ id: 'cross', from: 'a', to: 'b' }); // both ends off-window later
            // spy on the drawing primitives (instance-level override)
            const drawnNodes: string[] = [];
            const drawnEdges: string[] = [];
            const nodeOrig = (dp as unknown as Record<string, (c: CanvasRenderingContext2D, n: any) => void>)['drawNode'].bind(dp);
            const edgeOrig = (dp as unknown as Record<string, (c: CanvasRenderingContext2D, p: any, e: any) => void>)['drawEdgeLine'].bind(dp);
            (dp as unknown as Record<string, unknown>)['drawNode'] =
                (c: CanvasRenderingContext2D, n: any) => { drawnNodes.push(String(n.id)); nodeOrig(c, n); };
            (dp as unknown as Record<string, unknown>)['drawEdgeLine'] =
                (c: CanvasRenderingContext2D, p: any, e: any) => { drawnEdges.push(String(e.id)); edgeOrig(c, p, e); };
            // corner view at ~3x: window covers 'a' only, but the a->b edge
            // chord crosses it and must survive culling
            for (let i = 0; i < 6; i++) dp.zoomin(); // 1.2^6 == 2.986
            dp.pan(150, 150);
            await frame();
            await frame();
            expect(drawnNodes).toEqual(['a']);
            expect(drawnEdges).toEqual(['cross']);
        });
    });

    // ---------------------------------------------------------------
    // migration guard: live pane raster vs the legacy model-extent raster

    describe('migration: live raster vs legacy raster', () => {
        const frame = () => new Promise(r => requestAnimationFrame(() => r(null)));
        // luminance of a pixel; alpha ~0 renders as the white background
        const lum = (d: Uint8ClampedArray, i: number): number => {
            if (d[i + 3] < 10) return 255;
            return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        };
        // walk from the white side towards the shape; count the antialiased
        // gradient pixels until solid near-black is reached = blur band width
        const rampWidth = (d: Uint8ClampedArray, w: number, x0: number, y: number): number => {
            let band = 0;
            for (let x = x0; x < x0 + 60 && x < w; x++) {
                const L = lum(d, (y * w + x) * 4);
                if (L > 225) continue;
                if (L < 40) break;
                band++;
            }
            return band;
        };

        it('rasterizes sharply where the old model-extent raster smeared (measured: live <= 2 px, legacy > 3 px)', async () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.zoomLimits(0.5, 10);
            dp.addNode({ id: 'sq', x: 100, y: 100, size: 80, shape: 'rect', borderColor: '#000000' });
            dp.fitToContent(2); // scale = min((800-4)/80, (600-4)/80) = 7.45
            await frame();
            await frame();
            const v = dp.getView();
            const s = v.scale;
            const dpr = (globalThis as { devicePixelRatio?: number }).devicePixelRatio || 1;
            const live = dp.getCanvas();
            const liveData = live.getContext('2d')!.getImageData(0, 0, live.width, live.height);

            // legacy baseline: rasterize the same scene the way <= 0.3.0 did —
            // one 2000x2000 model-extent raster (x min(dpr,2)) at identity
            // transform, then CSS-upscale by the zoom factor
            const leg = document.createElement('canvas');
            leg.width = Math.round(2000 * Math.min(dpr, 2));
            leg.height = Math.round(2000 * Math.min(dpr, 2));
            (dp as unknown as Record<string, (c: CanvasRenderingContext2D) => void>)['drawScene'](leg.getContext('2d')!);
            const sim = document.createElement('canvas');
            sim.width = live.width;
            sim.height = live.height;
            const sctx = sim.getContext('2d')!;
            sctx.fillStyle = '#ffffff';
            sctx.fillRect(0, 0, sim.width, sim.height);
            sctx.imageSmoothingEnabled = true; // browser default CSS raster scaling
            sctx.drawImage(leg, v.translateX * dpr, v.translateY * dpr,
                2000 * Math.min(dpr, 2) * s, 2000 * Math.min(dpr, 2) * s);

            // scan across the left border of the black-outlined square
            const borderX = (v.translateX + 100 * s) * dpr;
            const scanY = Math.round((v.translateY + 140 * s) * dpr);
            const liveBand = rampWidth(liveData.data, live.width, Math.round(borderX) - 30, scanY);
            const legacyBand = rampWidth(sctx.getImageData(0, 0, sim.width, sim.height).data, sim.width, Math.round(borderX) - 30, scanY);
            // measured before/after at zoom 7.45 (cf. tmp/screen.png vs
            // tmp/export.png): live raster = 0-1 px transition (vector edge
            // at device resolution), legacy raster = ~5 px smear (one AA
            // column of the 2000 px model raster upscaled 7.45x). Assertion
            // bands are loose around these to survive renderers/AA changes.
            expect(liveBand).toBeLessThanOrEqual(2);   // native-resolution edge
            expect(legacyBand).toBeGreaterThan(3);     // upsampled model raster
            expect(legacyBand).toBeGreaterThan(liveBand);
        });
    });

    // ---------------------------------------------------------------
    // host integration compatibility (datencafe usage contract)

    describe('host integration compatibility', () => {
        const frame = () => new Promise(r => requestAnimationFrame(() => r(null)));

        it('supports the datencafe pipeline usage pattern end to end', async () => {
            const dp = new DataPipes(container, 2000, 2000);            // PipelineCanvas: new DataPipes(host, 2000, 2000)
            dp.zoomLimits(0.5, 10);                                     // WorkFlow: pipeline.zoomLimits(MINZOOM, MAXZOOM)
            dp.addNode({ id: 'N1', x: 100, y: 100, size: 60, icon: PIXEL_ICON, label: 'N1' });
            dp.addNode({ id: 'N2', x: 600, y: 300, size: 60, label: 'N2' });
            dp.addEdge({ id: 'e1', from: 'N1', to: 'N2', label: 'e1-A' });
            dp.fitToContent();                                          // zoomFit -> arrangeFlow -> fitToContent
            for (let i = 0; i < 6; i++) dp.zoomin();                    // zoom into the active area
            dp.pan(-1500, -1000);                                       // focus the second node
            await frame();
            await frame();

            // DOM/CSS contract wrapper + canvas (.flow > div, .flow canvas)
            const wrapper = dp.getWrapper();
            const canvas = dp.getCanvas();
            expect(wrapper.style.position).toBe('relative');
            expect(wrapper.style.width).toBe('100%');
            expect(wrapper.style.height).toBe('100%');
            expect(canvas.style.position).toBe('absolute');
            expect(canvas.style.left).toBe('0px');
            expect(canvas.style.top).toBe('0px');

            // hit-test while zoomed (viewstate -> screen mapping)
            const v = dp.getView();
            const rect = wrapper.getBoundingClientRect();
            const hitAt = {
                clientX: rect.left + v.translateX + (600 + 30) * v.scale,
                clientY: rect.top + v.translateY + (300 + 30) * v.scale,
            };
            wrapper.dispatchEvent(new PointerEvent('pointerdown', {
                bubbles: true, pointerId: 9, ...hitAt,
            }));
            expect(dp.getNodes().find(n => n.id === 'N2')!.selected).toBe(true);
            wrapper.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 9, ...hitAt }));
            wrapper.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9, ...hitAt }));
            expect(dp.getNodes().find(n => n.id === 'N2')!.selected).toBe(true);

            // theme recolor through instance fields + rerender (flowTheme pattern)
            (dp as unknown as { bgColor: string }).bgColor = '#222222';
            dp.modifyNodeStyle('N1', {});
            // Firefox serializes to rgb(); either form proves the theme applied
            expect(wrapper.style.background).toMatch(/#222222|rgb\(34, 34, 34\)/);
            dp.modifyNodeStyle('N1', {});
            (dp as unknown as { bgColor: string }).bgColor = 'white';
            dp.modifyNodeStyle('N1', {});

            // png export still produces the content-graph light render
            const png = dp.png({ bg: '#ffffff', maxWidth: 1920 });      // screenShot()/htmlDocs()
            expect(png.startsWith('data:image/png;base64,')).toBe(true);
        });
    });
});
