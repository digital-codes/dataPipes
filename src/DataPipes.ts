import { edgePath, bendOffset, distanceToPath, curvePointAtDistance, type EdgePath } from './edgeGeometry.js';

export type NodeShape =
    | "square"
    | "circle"
    | "star"
    | "rect"
    | "roundrect"
    | "octagon";

export interface NodePort {
    id: string;
    kind?: string;
}

export interface NodeConfig {
    id?: string;
    x: number;
    y: number;
    size: number;
    borderColor?: string;
    bgColor?: string;
    shape?: NodeShape;
    icon?: string; // thumbnail image url
    label?: string;
    selected?: boolean;
    // declared input ports; targets validate connections against them
    inputs?: NodePort[];
    // kind of the implicit single output; matches input `kind` (undefined = any)
    outputKind?: string;
}

export interface EdgeConfig {
    id?: string;
    from: string;
    fromType?: string;
    to: string;
    toPort?: string; // input port of the target node (single edge per port)
    label?: string;
    selected?: boolean;
    // per-edge line style (datencafe pipeline-dag change): dotted marks
    // edges that carry no valid data yet; solid is the default rendering
    lineStyle?: "solid" | "dotted";
    // optional per-edge stroke color override (defaults to the app/text color)
    lineColor?: string;
}

export interface DataPipesOptions {
    // long-press duration in ms that triggers nodeHold/edgeHold (default 600)
    holdMs?: number;
    // multiplicative step of zoomin/zoomout (default 1.2)
    zoomFactor?: number;
}

export interface GraphJSON {
    nodes: NodeConfig[];
    edges: EdgeConfig[];
}

export type ConnectCheck =
    | { ok: true }
    | { ok: false; reason: "unknown-node" | "self-connection" | "missing-port" | "undeclared-port" | "kind-mismatch" | "port-occupied" };

class DataPipes {
    private container: HTMLElement;
    private wrapper: HTMLElement; // Parent div for viewport manipulations
    private canvas: HTMLCanvasElement;
    private context: CanvasRenderingContext2D;
    private nodes: NodeConfig[] = [];
    private edges: EdgeConfig[] = [];
    private selectedEdge: EdgeConfig | null = null;
    private selectedNode: NodeConfig | null = null;
    private offsetX: number = 0;
    private offsetY: number = 0;
    private nodeIdx: number = 0;    // increases only with addnode
    private edgeIdx: number = 0;    // increases only with addedge
    // edge-drag creation state (edgehandles equivalent)
    private edgeDrag: { from: string; x: number; y: number } | null = null;
    // gesture state: background drag-pan and two-pointer pinch zoom
    private panDrag: { clientX: number; clientY: number; tx: number; ty: number; moved: boolean } | null = null;
    private pointers = new Map<number | string, { x: number; y: number }>();
    private synthSerial = 0;
    private lastSynthPid: number | string | null = null;

    // trusted pointers carry a unique pointerId; untrusted (test) events all
    // report 0 in Firefox — resolve then to the most recently pressed pointer
    private pointerKey(event: PointerEvent, press = false): number | string | null {
        if (event.pointerId > 0) return event.pointerId;
        if (press) {
            const pid = `s${++this.synthSerial}`;
            this.lastSynthPid = pid;
            return pid;
        }
        return this.lastSynthPid;
    }
    private pinch: { dist: number; scale: number; midModel: { x: number; y: number }; baseX: number; baseY: number } | null = null;
    // long-press detection
    private holdTimer: ReturnType<typeof setTimeout> | null = null;
    private holdStart: { x: number; y: number } | null = null;
    private holdMs: number;
    private zoomFactor: number;
    // decoded image cache: icon src -> Image (one decode per source)
    private iconCache = new Map<string, HTMLImageElement>();
    // dimensions of the last png() export (test hook)
    private lastPng: { w: number; h: number } | null = null;
    // callback function
    private callBack: ((result: { [key: string]: any }) => void);
    // default values
    private nodeSize: number = 60;
    private textSize = 16;
    private textColor = "black";
    private borderColor = "red"
    private bgColor = "white";
    private selectColor = "yellow";
    private borderWidth = 2;
    private edgeWidth = 3;
    // zoom clamp range; datencafe widens it via zoomLimits()
    private zoomMin = 0.25;
    private zoomMax = 1;
    // HiDPI rendering: backing store at devicePixelRatio (capped), CSS size
    // kept at logical pixels so layout, hit-testing and tests stay in css px
    private cssW: number;
    private cssH: number;
    private pixelRatio: number;

    private viewport = { scale: 1, translateX: 0, translateY: 0 };

    constructor(container: HTMLElement, width: number, height: number,
        callBack: ((result: { [key: string]: any }) => void) | string | null = null,
        options: DataPipesOptions = {}) {
        this.container = container;
        this.wrapper = document.createElement("div");
        this.wrapper.style.position = "relative";
        this.wrapper.style.width = `${width}px`;
        this.wrapper.style.height = `${height}px`;
        this.wrapper.style.overflow = "visible";
        this.wrapper.style.transformOrigin = "0 0";
        this.canvas = document.createElement("canvas");
        this.cssW = width;
        this.cssH = height;
        const dpr = (globalThis as { devicePixelRatio?: number }).devicePixelRatio ?? 1;
        this.pixelRatio = Math.min(Math.max(dpr || 1, 1), 2);
        this.canvas.width = Math.round(width * this.pixelRatio);
        this.canvas.height = Math.round(height * this.pixelRatio);
        this.canvas.style.width = `${width}px`;
        this.canvas.style.height = `${height}px`;

        this.wrapper.appendChild(this.canvas);
        container.appendChild(this.wrapper);

        const context = this.canvas.getContext("2d");
        if (!context) throw new Error("Canvas context could not be initialized");
        this.context = context;

        this.holdMs = options.holdMs ?? 600;
        this.zoomFactor = options.zoomFactor ?? 1.2;

        if (typeof callBack === "function") {
            this.callBack = callBack;
        } else if (typeof callBack === "string") {
            this.callBack = (result: { [key: string]: any }) => {
                const event = new CustomEvent(callBack, { detail: result });
                this.container.dispatchEvent(event);
            };
        } else {
            this.callBack = (x: { [key: string]: any }) => {} // empty function. don't need to check for null later on
        }

        this.addEventListeners();
        this.render();
        this.callBack({ state: "init" });
    }

    // needed for testing pointer events
    getWrapper(): HTMLElement {
        return this.wrapper;
    }

    getCanvas(): HTMLCanvasElement {
        return this.canvas;
    }

    // ---------------- callbacks ----------------

    private emit(payload: { [key: string]: any }): void {
        this.callBack(payload);
    }

    // ---------------- node/edge CRUD ----------------

    addNode(config: NodeConfig): string {
        this.nodeIdx++;
        const id = config.id || `N-${this.nodeIdx}`;
        config.id = id
        // defaults
        if (!config.size) config.size = this.nodeSize
        if (!config.borderColor) config.borderColor = this.borderColor
        if (!config.bgColor) config.bgColor = this.bgColor
        if (!config.shape) config.shape = "circle"
        if (!config.label) config.label = `N-${this.nodeIdx}`
        config.selected = false;
        this.nodes.push(config);
        this.render();
        return id
    }

    addEdge(config: EdgeConfig): string | null {
        const check = this.canConnect(config.from, config.to, config.toPort);
        if (!check.ok) {
            this.emit({ state: "edgeRejected", reason: check.reason, edge: { from: config.from, to: config.to, toPort: config.toPort } });
            return null;
        }
        // rebinding an occupied input replaces the previous edge
        if (config.toPort && config.to) {
            const previous = this.edges.find(e => e.to === config.to && e.toPort === config.toPort);
            if (previous && previous.id) {
                this.removeEdgeById(previous.id);
            }
        }
        this.edgeIdx++;
        const id = config.id || `E-${this.edgeIdx}`;
        config.id = id
        config.selected = config.selected || false;
        const label = config.label || `E-${this.edgeIdx}`;
        config.label = label;
        this.edges.push(config);
        this.render();
        return id
    }

    // validation for a possible connection; occupancy is derived from edges
    canConnect(fromId: string, toId: string, toPort?: string): ConnectCheck {
        const from = this.nodes.find(n => n.id === fromId);
        const to = this.nodes.find(n => n.id === toId);
        if (!from || !to) return { ok: false, reason: "unknown-node" };
        if (fromId === toId) return { ok: false, reason: "self-connection" };
        // nodes without declared inputs accept generic edges (back-compat)
        if (!to.inputs || to.inputs.length === 0) return { ok: true };
        if (!toPort) return { ok: false, reason: "missing-port" };
        const port = to.inputs.find(i => i.id === toPort);
        if (!port) return { ok: false, reason: "undeclared-port" };
        if (from.outputKind && port.kind && from.outputKind !== port.kind) {
            return { ok: false, reason: "kind-mismatch" };
        }
        return { ok: true };
    }

    // free input port ids of a node (target of a potential edge)
    freeInputs(nodeId: string): string[] {
        const to = this.nodes.find(n => n.id === nodeId);
        if (!to || !to.inputs) return [];
        return to.inputs
            .map(i => i.id)
            .filter(pid => !this.edges.some(e => e.to === nodeId && e.toPort === pid));
    }

    removeNode(id: string): void {
        const dropped = this.edges.filter(edge => edge.from === id || edge.to === id);
        this.nodes = this.nodes.filter(node => node.id !== id);
        this.edges = this.edges.filter(edge => edge.from !== id && edge.to !== id);
        if (this.selectedNode && this.selectedNode.id === id) this.selectedNode = null;
        if (dropped.length > 0) {
            this.emit({ state: "edgeRemoved", edges: dropped });
        }
        if (this.edgeDrag && (this.edgeDrag.from === id || dropped.some(e => e.from === id || e.to === id))) {
            this.cancelEdge();
        }
        this.render();
    }

    removeEdge(fromOrEdge: string | EdgeConfig, to?: string, known?: EdgeConfig): void {
        let removed: EdgeConfig | undefined;
        if (typeof fromOrEdge !== "string" && fromOrEdge.id) {
            const id = fromOrEdge.id;
            removed = this.edges.find(edge => edge.id === id);
            this.edges = this.edges.filter(edge => edge.id !== id);
        } else if (typeof fromOrEdge === "string" && to !== undefined) {
            removed = this.edges.find(edge => edge.from === fromOrEdge && edge.to === to);
            this.edges = this.edges.filter(edge => !(edge.from === fromOrEdge && edge.to === to));
        } else if (known) {
            // internal reuse: drop a specific edge object
            removed = known;
            this.edges = this.edges.filter(edge => edge !== known);
        }
        if (removed) {
            if (this.selectedEdge === removed) this.selectedEdge = null;
            this.emit({ state: "edgeRemoved", edges: [removed] });
            this.render();
        }
    }

    removeEdgeById(id: string): void {
        this.removeEdge({ id } as EdgeConfig);
    }

    getNodes(): NodeConfig[] {
        return this.nodes;
    }
    getEdges(): EdgeConfig[] {
        return this.edges;
    }

    modifyNodeStyle(id: string, newStyles: Partial<NodeConfig>): void {
        const node = this.nodes.find(node => node.id === id);
        if (node) {
            Object.assign(node, newStyles);
        }
        this.render();
    }

    modifyEdgeStyle(id: string, newStyles: Partial<EdgeConfig>): void {
        const edge = this.edges.find(edge => edge.id === id);
        if (edge) Object.assign(edge, newStyles);
        this.render();
    }

    // ---------------- edge drag creation (edgehandles equivalent) ----------------

    // enter edge-drag mode from a node's output
    startEdge(nodeId: string): void {
        const node = this.nodes.find(n => n.id === nodeId);
        if (!node) return;
        this.edgeDrag = { from: nodeId, x: node.x + node.size / 2, y: node.y + node.size / 2 };
        this.render();
    }

    // leave edge-drag mode (host called back or user dropped on nothing)
    cancelEdge(): void {
        if (!this.edgeDrag) return;
        const from = this.edgeDrag.from;
        this.edgeDrag = null;
        this.emit({ state: "edgeCancel", from });
        this.render();
    }

    // ---------------- viewport ----------------

    zoomin(): void {
        const scale = this.viewport.scale * this.zoomFactor;
        this.viewport.scale = Math.min(Math.max(scale, this.zoomMin), this.zoomMax);
        this.updateViewport();
    }

    zoomout(): void {
        const scale = this.viewport.scale / this.zoomFactor;
        this.viewport.scale = Math.min(Math.max(scale, this.zoomMin), this.zoomMax);
        this.updateViewport();
    }

    // configurable zoom clamp; steps and gesture code honour it
    zoomLimits(min: number, max: number): void {
        this.zoomMin = min;
        this.zoomMax = max;
        this.viewport.scale = Math.min(Math.max(this.viewport.scale, min), max);
        this.updateViewport();
    }

    getZoom(): number {
        return this.viewport.scale;
    }

    // current viewport transform (translate/scale) for host-side mapping
    getView(): { scale: number; translateX: number; translateY: number } {
        return { ...this.viewport };
    }

    // model-space rectangle currently visible inside the container
    getViewRect(): { x1: number; y1: number; w: number; h: number } {
        const cw = this.container.clientWidth || this.canvas.width;
        const ch = this.container.clientHeight || this.canvas.height;
        return {
            x1: -this.viewport.translateX / this.viewport.scale,
            y1: -this.viewport.translateY / this.viewport.scale,
            w: cw / this.viewport.scale,
            h: ch / this.viewport.scale,
        };
    }

    pan(dx: number, dy: number): void {
        this.viewport.translateX += dx;
        this.viewport.translateY += dy;
        this.updateViewport();
    }

    resetView(): void {
        // Reset to 0,0
        this.viewport.translateX = 0;
        this.viewport.translateY = 0;
        this.updateViewport();
    }

    center(): void {
        // Calculate the center of the canvas and the container
        const containerCenterX = this.container.clientWidth / 2;
        const containerCenterY = this.container.clientHeight / 2;

        const canvasCenterX = this.canvas.width / 2;
        const canvasCenterY = this.canvas.height / 2;

        // Calculate translation needed to center the canvas in the viewport
        this.viewport.translateX = containerCenterX - canvasCenterX * this.viewport.scale;
        this.viewport.translateY = containerCenterY - canvasCenterY * this.viewport.scale;

        this.updateViewport();
    }

    // scale + translate so every node is visible inside the container
    fitToContent(padding: number = 40): void {
        if (this.nodes.length === 0) {
            this.resetView();
            return;
        }
        let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
        for (const node of this.nodes) {
            x1 = Math.min(x1, node.x);
            y1 = Math.min(y1, node.y);
            x2 = Math.max(x2, node.x + node.size);
            y2 = Math.max(y2, node.y + node.size);
        }
        const cw = this.container.clientWidth;
        const ch = this.container.clientHeight;
        const bw = Math.max(x2 - x1, 1);
        const bh = Math.max(y2 - y1, 1);
        const scale = Math.min(Math.max(Math.min((cw - 2 * padding) / bw, (ch - 2 * padding) / bh), this.zoomMin), this.zoomMax);
        this.viewport.scale = scale;
        this.viewport.translateX = (cw - bw * scale) / 2 - x1 * scale;
        this.viewport.translateY = (ch - bh * scale) / 2 - y1 * scale;
        this.updateViewport();
    }

    // raster export of the graph content (former cy.value.png()): the
    // bounding box of nodes (plus margins/label space) rendered at a high
    // pixel scale, not a stamp inside the raw canvas
    png(options: { bg?: string; maxWidth?: number } = {}): string {
        this.render(); // warm the icon cache / finish pending decodes
        if (this.nodes.length === 0) {
            return this.canvas.toDataURL("image/png");
        }
        // content bbox incl. label space above nodes and edge strokes
        let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
        for (const node of this.nodes) {
            x1 = Math.min(x1, node.x);
            y1 = Math.min(y1, node.y - (node.label ? this.textSize + 10 : 0));
            x2 = Math.max(x2, node.x + node.size);
            y2 = Math.max(y2, node.y + node.size);
        }
        const margin = 30;
        const bx1 = x1 - margin, by1 = y1 - margin, bx2 = x2 + margin, by2 = y2 + margin;
        const bw = bx2 - bx1, bh = by2 - by1;
        // aim for maxWidth (or content width): upscale small graphs up to 3x,
        // downscale oversized graphs to the requested width
        const targetW = options.maxWidth ?? bw;
        const scale = Math.max(Math.min(targetW / bw, 3), 0.05);
        const out = document.createElement("canvas");
        out.width = Math.round(bw * scale);
        out.height = Math.round(bh * scale);
        this.lastPng = { w: out.width, h: out.height };
        const ctx = out.getContext("2d");
        if (ctx) {
            ctx.fillStyle = options.bg ?? "#ffffff";
            ctx.fillRect(0, 0, out.width, out.height);
            ctx.setTransform(scale, 0, 0, scale, -bx1 * scale, -by1 * scale);
            this.drawScene(ctx);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
        }
        return out.toDataURL("image/png");
    }

    // ---------------- serialisation ----------------

    // deterministic round-trip: nodes then edges, sorted numerically by id,
    // coordinates rounded to 0.1
    toJSON(): GraphJSON {
        const round = (v: number) => Math.round(v * 10) / 10;
        const strip = (obj: NodeConfig) => {
            const out: NodeConfig = {
                id: obj.id,
                x: round(obj.x),
                y: round(obj.y),
                size: round(obj.size),
                shape: obj.shape,
                label: obj.label,
                borderColor: obj.borderColor,
                bgColor: obj.bgColor,
                selected: false,
            };
            if (obj.icon) out.icon = obj.icon;
            if (obj.inputs) out.inputs = obj.inputs.map(i => (i.kind ? { id: i.id, kind: i.kind } : { id: i.id }));
            if (obj.outputKind !== undefined) out.outputKind = obj.outputKind;
            return out;
        };
        const estrip = (obj: EdgeConfig) => {
            const out: EdgeConfig = {
                id: obj.id,
                from: obj.from,
                to: obj.to,
                label: obj.label,
                selected: false,
            };
            if (obj.toPort) out.toPort = obj.toPort;
            if (obj.fromType) out.fromType = obj.fromType;
            return out;
        };
        return {
            nodes: [...this.nodes].sort((a, b) => naturalId(a.id, b.id)).map(strip),
            edges: [...this.edges].sort((a, b) => naturalId(a.id, b.id)).map(estrip),
        };
    }

    fromJSON(json: GraphJSON): void {
        if (!json || !Array.isArray(json.nodes) || !Array.isArray(json.edges)) {
            throw new Error("Invalid graph JSON");
        }
        this.nodes = [];
        this.edges = [];
        this.selectedNode = null;
        this.selectedEdge = null;
        this.edgeDrag = null;
        let maxNode = 0;
        let maxEdge = 0;
        for (const n of json.nodes) {
            const cfg: NodeConfig = { ...n };
            if (!cfg.id) throw new Error("Node without id");
            if (!cfg.size) cfg.size = this.nodeSize;
            if (!cfg.borderColor) cfg.borderColor = this.borderColor;
            if (!cfg.bgColor) cfg.bgColor = this.bgColor;
            if (!cfg.shape) cfg.shape = "circle";
            if (!cfg.label) cfg.label = cfg.id;
            cfg.selected = false;
            this.nodes.push(cfg);
            maxNode = Math.max(maxNode, suffixNumber(cfg.id), this.nodes.length);
        }
        for (const e of json.edges) {
            const cfg: EdgeConfig = { ...e };
            if (!cfg.id) throw new Error("Edge without id");
            if (!cfg.label) cfg.label = cfg.id;
            cfg.selected = false;
            this.edges.push(cfg);
            maxEdge = Math.max(maxEdge, suffixNumber(cfg.id), this.edges.length);
        }
        this.nodeIdx = maxNode;
        this.edgeIdx = maxEdge;
        this.updateViewport();
        this.render();
    }

    // internal --------------------------------------------------------

    getIconCacheSize(): number {
        return this.iconCache.size;
    }

    // dimensions of the last png() export (test hook: content-fit behaviour)
    getLastPngSize(): { w: number; h: number } | null {
        return this.lastPng;
    }

    private getIcon(src: string): HTMLImageElement | null {
        let img = this.iconCache.get(src);
        if (!img) {
            img = new Image();
            img.src = src;
            // redraw once the icon has arrived (it was not drawable yet)
            img.onload = () => this.render();
            this.iconCache.set(src, img);
        }
        return img.complete && img.naturalWidth > 0 ? img : null;
    }

    private updateViewport(): void {
        this.wrapper.style.transform = `
            translate(${this.viewport.translateX}px, ${this.viewport.translateY}px)
            scale(${this.viewport.scale})
        `;
        this.wrapper.style.background = this.bgColor;
    }

    private render(): void {
        this.wrapper.style.background = this.bgColor;
        // HiDPI: draw in logical px, backing store is pixelRatio-folded
        this.context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
        this.context.clearRect(0, 0, this.cssW, this.cssH);

        // edge-drag preview
        if (this.edgeDrag) {
            const fromNode = this.nodes.find(node => node.id === this.edgeDrag!.from);
            if (fromNode) {
                this.context.save();
                this.context.strokeStyle = "red";
                this.context.lineWidth = this.edgeWidth;
                this.context.setLineDash([6, 4]);
                this.context.beginPath();
                this.context.moveTo(fromNode.x + fromNode.size / 2, fromNode.y + fromNode.size / 2);
                this.context.lineTo(this.edgeDrag.x, this.edgeDrag.y);
                this.context.stroke();
                this.context.restore();
            }
        }

        this.drawScene(this.context);
    }

    // edges + nodes; shared by the live canvas (DPR-scaled context) and the
    // content-fitted offscreen png export
    private drawScene(ctx: CanvasRenderingContext2D): void {
        // fan-out map for parallel edges between the same node pair
        const bends = this.edgeBendOffsets();
        // Draw edges
        for (const edge of this.edges) {
            const fromNode = this.nodes.find(node => node.id === edge.from);
            const toNode = this.nodes.find(node => node.id === edge.to);
            if (!fromNode || !toNode) continue;

            const path = edgePath(
                fromNode.x + fromNode.size / 2, fromNode.y + fromNode.size / 2,
                toNode.x + toNode.size / 2, toNode.y + toNode.size / 2,
                bends.get(edge) ?? 0);
            this.drawEdgeLine(ctx, path, edge);
        }

        // Draw nodes
        for (const node of this.nodes) {
            this.drawNode(ctx, node);
        }
    }

    // bend offset per edge: edges sharing the same directed from->to pair
    // (e.g. one source wired to two input ports of one destination) are
    // spread symmetrically around the straight chord; members are ordered
    // by natural edge id so the fan-out is deterministic across renders
    private edgeBendOffsets(): Map<EdgeConfig, number> {
        const groups = new Map<string, EdgeConfig[]>();
        for (const edge of this.edges) {
            const key = `${edge.from}->${edge.to}`;
            const group = groups.get(key);
            if (group) group.push(edge);
            else groups.set(key, [edge]);
        }
        const bends = new Map<EdgeConfig, number>();
        for (const group of groups.values()) {
            group.sort((a, b) => naturalId(a.id, b.id));
            group.forEach((edge, index) => {
                bends.set(edge, bendOffset(index, group.length));
            });
        }
        return bends;
    }

    private drawEdgeLine(ctx: CanvasRenderingContext2D, path: EdgePath, edge: EdgeConfig): void {
        ctx.strokeStyle = edge.lineColor ?? (this.selectedEdge === edge ? this.borderColor : this.textColor)
        ctx.lineWidth = this.selectedEdge === edge ? this.edgeWidth + 2 : this.edgeWidth
        ctx.setLineDash(edge.lineStyle === "dotted" ? [4, 6] : [])
        ctx.beginPath();
        ctx.moveTo(path.startX, path.startY);
        if (path.apexOffset === 0) {
            // straight legacy rendering (pixel-identical single-edge path)
            ctx.lineTo(path.endX, path.endY);
        } else {
            ctx.quadraticCurveTo(path.controlX, path.controlY, path.endX, path.endY);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Draw edge label at the curve midpoint
        if (edge.label) {
            ctx.fillStyle = this.textColor;
            ctx.font = `${this.textSize}px Arial`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.strokeStyle = this.borderColor;
            ctx.fillText(edge.label, path.midX + 8, path.midY - 8); // Position slightly above the line
        }

        // arrowhead 20 model px past the curve midpoint, along the curve
        const arrow = curvePointAtDistance(path, Math.floor(path.points.length / 2), 20);
        const angle = Math.atan2(arrow.y - path.midY, arrow.x - path.midX);

        // Draw arrowhead
        const arrowSize = 16;
        ctx.beginPath();
        ctx.moveTo(arrow.x, arrow.y);
        ctx.lineTo(
            arrow.x - arrowSize * Math.cos(angle - Math.PI / 6),
            arrow.y - arrowSize * Math.sin(angle - Math.PI / 6)
        );
        ctx.lineTo(
            arrow.x - arrowSize * Math.cos(angle + Math.PI / 6),
            arrow.y - arrowSize * Math.sin(angle + Math.PI / 6)
        );

        ctx.closePath();
        ctx.fillStyle = this.textColor;
        ctx.fill();
    }

    private drawNode(ctx: CanvasRenderingContext2D, node: NodeConfig): void {
        ctx.fillStyle = this.selectedNode === node ? this.selectColor : (node.bgColor ?? this.bgColor);
        ctx.strokeStyle = node.borderColor ?? this.borderColor;
        ctx.lineWidth = this.borderWidth;

        const halfSize = node.size / 2;

        // Draw node shape
        const shape = node.shape;
        ctx.beginPath();
        if (shape === "circle") {
            ctx.arc(node.x + halfSize, node.y + halfSize, halfSize, 0, Math.PI * 2);
            ctx.closePath();
        } else if (shape === "star") {
            this.drawStar(ctx, node.x + halfSize, node.y + halfSize, 5, halfSize, halfSize / 2);
        } else if (shape === "rect") {
            ctx.rect(node.x, node.y, node.size, node.size);
        } else if (shape === "roundrect") {
            this.roundRectPath(ctx, node.x, node.y, node.size, node.size, 8);
        } else if (shape === "octagon") {
            this.octagonPath(ctx, node.x, node.y, node.size, node.size, node.size * 0.28);
        } else {
            // square
            ctx.rect(node.x, node.y, node.size, node.size);
        }
        if (shape === "square" || shape === "rect") {
            // legacy fully-filled + stroked path
            ctx.closePath();
            ctx.fill();
            ctx.strokeRect(node.x, node.y, node.size, node.size);
        } else {
            ctx.fill();
            ctx.stroke();
        }

        // node icon, if it is drawable yet (cache: one decode per source)
        if (node.icon) {
            const img = this.getIcon(node.icon);
            if (img) {
                const imgSize = Math.round(node.size * .75);
                const imgOffs = Math.ceil((node.size - imgSize) / 2);
                ctx.drawImage(img, node.x + imgOffs, node.y + imgOffs, imgSize, imgSize);
            }
        }

        // Draw node label
        if (node.label) {
            ctx.fillStyle = this.textColor;
            ctx.font = `${this.textSize}px Arial`;
            ctx.textAlign = "center";
            ctx.textBaseline = "bottom";
            ctx.strokeStyle = this.borderColor;
            const centerX = node.x + halfSize;
            const centerY = node.y - 4;
            ctx.fillText(node.label, centerX, centerY);
        }
    }

    private roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.arcTo(x + w, y, x + w, y + rr, rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
        ctx.lineTo(x + rr, y + h);
        ctx.arcTo(x, y + h, x, y + h - rr, rr);
        ctx.lineTo(x, y + rr);
        ctx.arcTo(x, y, x + rr, y, rr);
        ctx.closePath();
    }

    private octagonPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number): void {
        ctx.beginPath();
        ctx.moveTo(x + cut, y);
        ctx.lineTo(x + w - cut, y);
        ctx.lineTo(x + w, y + cut);
        ctx.lineTo(x + w, y + h - cut);
        ctx.lineTo(x + w - cut, y + h);
        ctx.lineTo(x + cut, y + h);
        ctx.lineTo(x, y + h - cut);
        ctx.lineTo(x, y + cut);
        ctx.closePath();
    }

    private drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, spikes: number, outerRadius: number, innerRadius: number): void {
        const step = Math.PI / spikes;
        for (let i = 0; i < spikes * 2; i++) {
            const radius = i % 2 === 0 ? outerRadius : innerRadius;
            const x = cx + Math.cos(i * step) * radius;
            const y = cy + Math.sin(i * step) * radius;
            ctx.lineTo(x, y);
        }
        ctx.closePath();
    }

    // ---------------- pointer coordinate mapping ----------------

    // map a pointer event to canvas-local coordinates. Uses clientX/Y against
    // the wrapper's (possibly CSS-transformed) rect so pan/zoom scale is
    // divided out explicitly — independent of offsetX quirks.
    private localPoint(event: PointerEvent): { x: number; y: number } {
        const rect = this.wrapper.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
        // the rect already includes the CSS transform; the wrapper's layout
        // width is the logical canvas width (device-pixel-ratio independent)
        const sx = this.cssW / rect.width;
        const sy = this.cssH / rect.height;
        return {
            x: (event.clientX - rect.left) * sx,
            y: (event.clientY - rect.top) * sy,
        };
    }

    private hitTestNode(p: { x: number; y: number }, excludeId?: string): NodeConfig | null {
        // topmost node wins (list order = draw order)
        for (let i = this.nodes.length - 1; i >= 0; i--) {
            const node = this.nodes[i];
            if (node.id === excludeId) continue;
            if (
                p.x >= node.x && p.x <= node.x + node.size &&
                p.y >= node.y && p.y <= node.y + node.size
            ) {
                return node;
            }
        }
        return null;
    }

    private hitTestEdge(p: { x: number; y: number }): EdgeConfig | null {
        // same fan-out geometry the renderer uses, so each parallel edge of
        // a same-pair group is reachable along its own curve
        const bends = this.edgeBendOffsets();
        for (const edge of this.edges) {
            const fromNode = this.nodes.find(node => node.id === edge.from);
            const toNode = this.nodes.find(node => node.id === edge.to);
            if (!fromNode || !toNode) continue;

            const path = edgePath(
                fromNode.x + fromNode.size / 2, fromNode.y + fromNode.size / 2,
                toNode.x + toNode.size / 2, toNode.y + toNode.size / 2,
                bends.get(edge) ?? 0);
            if (distanceToPath(p, path) < 5) return edge;
        }
        return null;
    }

    private addEventListeners(): void {
        let isDragging = false;

        const endHold = () => {
            if (this.holdTimer !== null) {
                clearTimeout(this.holdTimer);
                this.holdTimer = null;
            }
            this.holdStart = null;
        };

        this.wrapper.addEventListener("pointerdown", (event) => {
            const p = this.localPoint(event);
            try { this.wrapper.setPointerCapture(event.pointerId); } catch { /* synthetic events */ }
            const pid = this.pointerKey(event, true);
            if (pid !== null) this.pointers.set(pid, { x: event.clientX, y: event.clientY });

            if (this.edgeDrag) {
                // update preview anchor; finalisation happens on pointerup
                this.edgeDrag.x = p.x;
                this.edgeDrag.y = p.y;
                this.render();
                return;
            }

            // second background pointer while another background gesture runs -> pinch zoom
            if (this.pointers.size === 2 && this.panDrag && !this.selectedNode) {
                const pts = [...this.pointers.values()];
                const dist = Math.max(Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), 1);
                const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
                const rect = this.wrapper.getBoundingClientRect();
                this.pinch = {
                    dist,
                    scale: this.viewport.scale,
                    midModel: {
                        x: (mid.x - rect.left) / this.viewport.scale,
                        y: (mid.y - rect.top) / this.viewport.scale,
                    },
                    baseX: rect.left - this.viewport.translateX,
                    baseY: rect.top - this.viewport.translateY,
                };
                this.panDrag = null;
                endHold();
                return;
            }

            endHold();
            this.holdStart = { x: p.x, y: p.y };
            isDragging = false;

            if (this.selectedNode) {
                if (!(this.hitTestNode(p, undefined) === this.selectedNode)) {
                    this.selectedNode.selected = false;
                    this.emit({ state: "nodeSelect", node: null });
                    this.selectedNode = null;
                }
            }

            // node click: select + prepare drag
            const hitNode = this.hitTestNode(p);
            if (hitNode) {
                if (this.selectedEdge) {
                    this.selectedEdge.selected = false;
                    this.selectedEdge = null;
                }
                hitNode.selected = true;
                const changed = this.selectedNode !== hitNode;
                this.selectedNode = hitNode;
                this.offsetX = p.x - hitNode.x;
                this.offsetY = p.y - hitNode.y;
                isDragging = true; // prepare for dragging
                if (changed) this.emit({ state: "nodeSelect", node: hitNode.id ?? null });
                this.render();
                // long-press fires nodeHold if the pointer stays put
                this.holdTimer = setTimeout(() => {
                    this.holdTimer = null;
                    isDragging = false; // long-press is a menu gesture, not a drag
                    this.emit({ state: "nodeHold", node: hitNode.id ?? "" });
                }, this.holdMs);
                return;
            }

            // edge click: select
            const hitEdge = this.hitTestEdge(p);
            if (hitEdge) {
                if (this.selectedEdge === hitEdge) {
                    this.selectedEdge = null;
                } else {
                    this.selectedEdge = hitEdge;
                }
                this.selectedNode = null;
                this.render();
                this.holdTimer = setTimeout(() => {
                    this.holdTimer = null;
                    this.emit({ state: "edgeHold", edge: hitEdge.id ?? "" });
                }, this.holdMs);
                return;
            }

            // empty canvas: start background pan; a release without movement
            // falls back to the old click behaviour (clear selections)
            this.panDrag = {
                clientX: event.clientX,
                clientY: event.clientY,
                tx: this.viewport.translateX,
                ty: this.viewport.translateY,
                moved: false,
            };
        });

        this.wrapper.addEventListener("pointermove", (event) => {
            const p = this.localPoint(event);
            const pid = this.pointerKey(event);
            if (pid !== null && this.pointers.has(pid)) {
                this.pointers.set(pid, { x: event.clientX, y: event.clientY });
            }
            if (this.edgeDrag) {
                this.edgeDrag.x = p.x;
                this.edgeDrag.y = p.y;
                this.render();
                return;
            }
            if (this.pinch && this.pointers.size >= 2) {
                const pts = [...this.pointers.values()];
                const dist = Math.max(Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), 1);
                const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
                const newScale = Math.min(Math.max((this.pinch.scale * dist) / this.pinch.dist, this.zoomMin), this.zoomMax);
                // keep the pinch-start model midpoint under the moving mid
                this.viewport.scale = newScale;
                this.viewport.translateX = mid.x - this.pinch.baseX - this.pinch.midModel.x * newScale;
                this.viewport.translateY = mid.y - this.pinch.baseY - this.pinch.midModel.y * newScale;
                this.updateViewport();
                return;
            }
            if (this.panDrag) {
                const dx = event.clientX - this.panDrag.clientX;
                const dy = event.clientY - this.panDrag.clientY;
                if (Math.abs(dx) > 3 || Math.abs(dy) > 3) this.panDrag.moved = true;
                this.viewport.translateX = this.panDrag.tx + dx;
                this.viewport.translateY = this.panDrag.ty + dy;
                this.updateViewport();
                return;
            }
            // moving beyond a few px cancels a pending long-press
            if (this.holdTimer !== null && this.holdStart) {
                if (Math.abs(p.x - this.holdStart.x) > 5 || Math.abs(p.y - this.holdStart.y) > 5) {
                    endHold();
                }
            }
            if (this.selectedNode && isDragging) {
                this.selectedNode.x = p.x - this.offsetX;
                this.selectedNode.y = p.y - this.offsetY;
                this.render();
            }
        });

        this.wrapper.addEventListener("pointerup", (event) => {
            const pid = this.pointerKey(event);
            if (pid !== null) this.pointers.delete(pid);
            if (this.pinch) {
                // a lifted finger ends the pinch gesture
                this.pinch = null;
                endHold();
                isDragging = false;
                return;
            }
            if (this.panDrag) {
                const wasClick = !this.panDrag.moved;
                this.panDrag = null;
                if (wasClick) {
                    // old empty-canvas click behaviour: clear selections
                    this.selectedNode = null;
                    this.selectedEdge = null;
                    this.render();
                }
                return;
            }
            if (this.edgeDrag) {
                const p = this.localPoint(event);
                const target = this.hitTestNode(p, this.edgeDrag.from);
                const from = this.edgeDrag.from;
                this.edgeDrag = null;
                this.render();
                if (target && target.id) {
                    this.emit({
                        state: "edgeTarget",
                        from,
                        to: target.id,
                        freeInputs: this.freeInputs(target.id),
                    });
                } else {
                    this.emit({ state: "edgeCancel", from });
                }
                return;
            }
            endHold();
            isDragging = false;
            const nid = this.selectedNode ? this.selectedNode.id as string : '';
            const eid = this.selectedEdge ? this.selectedEdge.id as string : '';
            this.emit({ state: "up", node: nid, edge: eid });
        });

        this.wrapper.addEventListener("pointercancel", (event) => {
            const pid = this.pointerKey(event);
            if (pid !== null) this.pointers.delete(pid);
            isDragging = false;
            endHold();
            this.panDrag = null;
            this.pinch = null;
            if (this.edgeDrag) {
                this.edgeDrag = null;
                this.render();
            }
        });

        // wheel / trackpad zoom to cursor (ctrl+wheel pinch gesture included)
        this.wrapper.addEventListener("wheel", (event) => {
            event.preventDefault();
            const rect = this.wrapper.getBoundingClientRect();
            if (rect.width === 0) return;
            const oldScale = this.viewport.scale;
            const factor = event.deltaY < 0 ? this.zoomFactor : 1 / this.zoomFactor;
            const newScale = Math.min(Math.max(oldScale * factor, this.zoomMin), this.zoomMax);
            if (newScale === oldScale) return;
            // model point under the cursor must stay under the cursor
            const mx = (event.clientX - rect.left) / oldScale;
            const my = (event.clientY - rect.top) / oldScale;
            const baseX = rect.left - this.viewport.translateX;
            const baseY = rect.top - this.viewport.translateY;
            this.viewport.scale = newScale;
            this.viewport.translateX = event.clientX - baseX - mx * newScale;
            this.viewport.translateY = event.clientY - baseY - my * newScale;
            this.updateViewport();
        }, { passive: false });

        if (window) {
            window.addEventListener("resize", () => {
                // Optionally re-center the canvas on resize
                this.resetView();
            });
        }
    }
}

// numeric-aware id comparison so N-10 sorts after N-9
function naturalId(a?: string, b?: string): number {
    return String(a ?? "").localeCompare(String(b ?? ""), undefined, { numeric: true });
}

// numeric suffix of ids like "N-12" (0 when the pattern does not match)
function suffixNumber(id?: string): number {
    const m = /^(?:N|E)-(\d+)$/.exec(String(id ?? ""));
    return m ? parseInt(m[1], 10) : 0;
}

export { DataPipes };
