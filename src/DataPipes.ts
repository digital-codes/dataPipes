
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
    // long-press detection
    private holdTimer: ReturnType<typeof setTimeout> | null = null;
    private holdStart: { x: number; y: number } | null = null;
    private holdMs: number;
    private zoomFactor: number;
    // decoded image cache: icon src -> Image (one decode per source)
    private iconCache = new Map<string, HTMLImageElement>();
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
        this.canvas.width = width;
        this.canvas.height = height;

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
    fitToContent(padding: number = 20): void {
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

    // raster export of the full graph (former cy.value.png())
    png(options: { bg?: string; maxWidth?: number } = {}): string {
        this.render();
        const source = this.canvas;
        let out: HTMLCanvasElement = source;
        if (options.maxWidth && source.width > options.maxWidth) {
            const factor = options.maxWidth / source.width;
            out = document.createElement("canvas");
            out.width = options.maxWidth;
            out.height = Math.round(source.height * factor);
            const ctx = out.getContext("2d");
            if (ctx) {
                ctx.fillStyle = options.bg ?? "#ffffff";
                ctx.fillRect(0, 0, out.width, out.height);
                ctx.drawImage(source, 0, 0, out.width, out.height);
            }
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
        this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw edges
        for (const edge of this.edges) {
            const fromNode = this.nodes.find(node => node.id === edge.from);
            const toNode = this.nodes.find(node => node.id === edge.to);
            if (!fromNode || !toNode) continue;

            this.drawEdgeLine(fromNode.x + fromNode.size / 2, fromNode.y + fromNode.size / 2,
                toNode.x + toNode.size / 2, toNode.y + toNode.size / 2, edge);
        }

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

        // Draw nodes
        for (const node of this.nodes) {
            this.drawNode(node);
        }
    }

    private drawEdgeLine(startX: number, startY: number, endX: number, endY: number, edge: EdgeConfig): void {
        this.context.strokeStyle = this.selectedEdge === edge ? this.borderColor : this.textColor
        this.context.lineWidth = this.selectedEdge === edge ? this.edgeWidth + 2 : this.edgeWidth
        this.context.beginPath();
        this.context.moveTo(startX, startY);
        this.context.lineTo(endX, endY);
        this.context.stroke();

        // Calculate midpoint for label and arrow
        const midX = (startX + endX) / 2;
        const midY = (startY + endY) / 2;

        // Draw edge label
        if (edge.label) {
            this.context.fillStyle = this.textColor;
            this.context.font = `${this.textSize}px Arial`;
            this.context.textAlign = "center";
            this.context.textBaseline = "middle";
            this.context.strokeStyle = this.borderColor;
            this.context.fillText(edge.label, midX + 8, midY - 8); // Position slightly above the line
        }

        // Position arrow to the right of the label
        const arrowOffsetX = (endX - startX) / Math.sqrt((endX - startX) ** 2 + (endY - startY) ** 2) * 20;
        const arrowOffsetY = (endY - startY) / Math.sqrt((endX - startX) ** 2 + (endY - startY) ** 2) * 20;

        const arrowX = midX + arrowOffsetX;
        const arrowY = midY + arrowOffsetY;

        // Draw arrowhead
        const arrowSize = 16;
        const angle = Math.atan2(endY - startY, endX - startX);
        this.context.beginPath();
        this.context.moveTo(arrowX, arrowY);
        this.context.lineTo(
            arrowX - arrowSize * Math.cos(angle - Math.PI / 6),
            arrowY - arrowSize * Math.sin(angle - Math.PI / 6)
        );
        this.context.lineTo(
            arrowX - arrowSize * Math.cos(angle + Math.PI / 6),
            arrowY - arrowSize * Math.sin(angle + Math.PI / 6)
        );

        this.context.closePath();
        this.context.fillStyle = this.textColor;
        this.context.fill();
    }

    private drawNode(node: NodeConfig): void {
        this.context.fillStyle = this.selectedNode === node ? this.selectColor : (node.bgColor ?? this.bgColor);
        this.context.strokeStyle = node.borderColor ?? this.borderColor;
        this.context.lineWidth = this.borderWidth;

        const halfSize = node.size / 2;

        // Draw node shape
        const shape = node.shape;
        this.context.beginPath();
        if (shape === "circle") {
            this.context.arc(node.x + halfSize, node.y + halfSize, halfSize, 0, Math.PI * 2);
            this.context.closePath();
        } else if (shape === "star") {
            this.drawStar(node.x + halfSize, node.y + halfSize, 5, halfSize, halfSize / 2);
        } else if (shape === "rect") {
            this.context.rect(node.x, node.y, node.size, node.size);
        } else if (shape === "roundrect") {
            this.roundRectPath(node.x, node.y, node.size, node.size, 8);
        } else if (shape === "octagon") {
            this.octagonPath(node.x, node.y, node.size, node.size, node.size * 0.28);
        } else {
            // square
            this.context.rect(node.x, node.y, node.size, node.size);
        }
        if (shape === "square" || shape === "rect") {
            // legacy fully-filled + stroked path
            this.context.closePath();
            this.context.fill();
            this.context.strokeRect(node.x, node.y, node.size, node.size);
        } else {
            this.context.fill();
            this.context.stroke();
        }

        // node icon, if it is drawable yet (cache: one decode per source)
        if (node.icon) {
            const img = this.getIcon(node.icon);
            if (img) {
                const imgSize = Math.round(node.size * .75);
                const imgOffs = Math.ceil((node.size - imgSize) / 2);
                this.context.drawImage(img, node.x + imgOffs, node.y + imgOffs, imgSize, imgSize);
            }
        }

        // Draw node label
        if (node.label) {
            this.context.fillStyle = this.textColor;
            this.context.font = `${this.textSize}px Arial`;
            this.context.textAlign = "center";
            this.context.textBaseline = "bottom";
            this.context.strokeStyle = this.borderColor;
            const centerX = node.x + halfSize;
            const centerY = node.y - 4;
            this.context.fillText(node.label, centerX, centerY);
        }
    }

    private roundRectPath(x: number, y: number, w: number, h: number, r: number): void {
        const rr = Math.min(r, w / 2, h / 2);
        this.context.beginPath();
        this.context.moveTo(x + rr, y);
        this.context.lineTo(x + w - rr, y);
        this.context.arcTo(x + w, y, x + w, y + rr, rr);
        this.context.lineTo(x + w, y + h - rr);
        this.context.arcTo(x + w, y + h, x + w - rr, y + h, rr);
        this.context.lineTo(x + rr, y + h);
        this.context.arcTo(x, y + h, x, y + h - rr, rr);
        this.context.lineTo(x, y + rr);
        this.context.arcTo(x, y, x + rr, y, rr);
        this.context.closePath();
    }

    private octagonPath(x: number, y: number, w: number, h: number, cut: number): void {
        this.context.beginPath();
        this.context.moveTo(x + cut, y);
        this.context.lineTo(x + w - cut, y);
        this.context.lineTo(x + w, y + cut);
        this.context.lineTo(x + w, y + h - cut);
        this.context.lineTo(x + w - cut, y + h);
        this.context.lineTo(x + cut, y + h);
        this.context.lineTo(x, y + h - cut);
        this.context.lineTo(x, y + cut);
        this.context.closePath();
    }

    private drawStar(cx: number, cy: number, spikes: number, outerRadius: number, innerRadius: number): void {
        const step = Math.PI / spikes;
        for (let i = 0; i < spikes * 2; i++) {
            const radius = i % 2 === 0 ? outerRadius : innerRadius;
            const x = cx + Math.cos(i * step) * radius;
            const y = cy + Math.sin(i * step) * radius;
            this.context.lineTo(x, y);
        }
        this.context.closePath();
    }

    // ---------------- pointer coordinate mapping ----------------

    // map a pointer event to canvas-local coordinates. Uses clientX/Y against
    // the wrapper's (possibly CSS-transformed) rect so pan/zoom scale is
    // divided out explicitly — independent of offsetX quirks.
    private localPoint(event: PointerEvent): { x: number; y: number } {
        const rect = this.wrapper.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
        const sx = this.canvas.width / rect.width;
        const sy = this.canvas.height / rect.height;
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
        for (const edge of this.edges) {
            const fromNode = this.nodes.find(node => node.id === edge.from);
            const toNode = this.nodes.find(node => node.id === edge.to);
            if (!fromNode || !toNode) continue;

            const startX = fromNode.x + fromNode.size / 2;
            const startY = fromNode.y + fromNode.size / 2;
            const endX = toNode.x + toNode.size / 2;
            const endY = toNode.y + toNode.size / 2;

            const distance = Math.abs(
                ((endY - startY) * p.x - (endX - startX) * p.y + endX * startY - endY * startX) /
                Math.sqrt((endY - startY) ** 2 + (endX - startX) ** 2)
            );

            if (distance < 5) return edge;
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

            if (this.edgeDrag) {
                // update preview anchor; finalisation happens on pointerup
                this.edgeDrag.x = p.x;
                this.edgeDrag.y = p.y;
                this.render();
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

            // empty canvas: clear selections
            this.selectedNode = null;
            this.selectedEdge = null;
            this.render();
        });

        this.wrapper.addEventListener("pointermove", (event) => {
            const p = this.localPoint(event);
            if (this.edgeDrag) {
                this.edgeDrag.x = p.x;
                this.edgeDrag.y = p.y;
                this.render();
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

        this.wrapper.addEventListener("pointercancel", () => {
            isDragging = false;
            endHold();
            if (this.edgeDrag) {
                this.edgeDrag = null;
                this.render();
            }
        });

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
