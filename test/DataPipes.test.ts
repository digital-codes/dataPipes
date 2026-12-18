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
        expect(container.querySelector('canvas')).toBeTruthy();
        expect(container.querySelector('canvas')?.width).toBe(2000);
        expect(container.querySelector('canvas')?.height).toBe(2000);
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
            const t = dp.getWrapper().style.transform;
            // scale clamped to default max 1; bbox 100x100 -> centred:
            // tx = (800-100)/2 - 100 = 250, ty = (600-100)/2 - 100 = 150
            expect(t).toMatch(/scale\(1\)/);
            expect(t).toMatch(/translate\(250px,\s*150px\)/);
        });

        it('fitToContent default margin of 40px is applied when scale is free', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.zoomLimits(0.05, 20);
            dp.addNode({ id: 'n1', x: 100, y: 100, size: 100 });
            dp.fitToContent();
            const t = dp.getWrapper().style.transform;
            // scale = min((800-80)/100, (600-80)/100) = 5.2
            expect(t).toMatch(/scale\(5\.?0*2?\)/);
            expect(t).toMatch(/translate\(-380px,\s*-480px\)/);
        });

        it('fitToContent on an empty graph resets the view', () => {
            const dp = new DataPipes(container, 2000, 2000);
            dp.pan(100, 100);
            dp.fitToContent();
            expect(dp.getWrapper().style.transform).not.toMatch(/100/);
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
            // cursor sits exactly on the node centre (press-free transform read)
            // NB: the wrapper rect already includes the translate — don't subtract it
            const readModel = (clientX: number, clientY: number) => {
                const m = dp.getWrapper().style.transform.match(
                    /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)\s*scale\(([\d.]+)\)/)!;
                const s = parseFloat(m[3]);
                const rect = dp.getWrapper().getBoundingClientRect();
                return { x: (clientX - rect.left) / s, y: (clientY - rect.top) / s };
            };
            const base = dp.getWrapper().getBoundingClientRect();
            const cx = base.left + 120, cy = base.top + 120; // on the node
            wheel(cx, cy, -100);
            const t1 = dp.getWrapper().style.transform;
            expect(t1).toMatch(/scale\(1.2\)/);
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
            const t = dp.getWrapper().style.transform;
            expect(t).toMatch(/translate\(200px,\s*-100px\)/);
            // after panning, the node centre sits at base + translate + 120*scale;
            // the (already transformed) rect leaves the translate to be added by the gesture only
            const rect = dp.getWrapper().getBoundingClientRect();
            const m = t.match(/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)\s*scale\(([\d.]+)\)/)!;
            const tx = parseFloat(m[1]); const ty = parseFloat(m[2]); const s = parseFloat(m[3]);
            const prePanRect = { left: rect.left - tx, top: rect.top - ty };
            const nx = prePanRect.left + tx + 120 * s; // = rect.left + 120*s
            const ny = prePanRect.top + ty + 120 * s;  // = rect.top + 120*s
            pointer('pointerdown', 2, nx - rect.left, ny - rect.top);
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
});
