import { ELLIPSOID_FIELDS } from '@jsprismarine/native-worldgen';

import { floor } from '../math';
import type { CarverOutput } from './CarvingMask';

/** Ellipsoids a recorder first makes room for. A vanilla cave opens about 260. */
const INITIAL_ELLIPSOIDS = 512;

/** How much a canyon's walls narrow at each height, from {@link firstY} up. */
export interface CanyonWidths {
    readonly factors: Float32Array;
    /** The y the first factor belongs to. */
    readonly firstY: number;
}

/** One tunnel of a {@link CarvePlan}, which owns a run of the plan's ellipsoids. */
class PlannedTunnel {
    /** Past the last of its ellipsoids; its branches' follow. */
    public end: number;
    /** The first tunnel after this one and its branches. */
    public after = 0;

    public constructor(
        public readonly first: number,
        public readonly thickness: number,
        public readonly floorLevel: number
    ) {
        this.end = first;
    }
}

/**
 * Where one carver of a source chunk opens blocks, independent of the chunk being carved.
 *
 * A carver's walk draws from randoms seeded by its source chunk alone, so it is the same for
 * every chunk within eight of it. Only two steps read the target: Java's `canReach`, which ends a
 * tunnel once it can no longer reach the target, and the ellipsoid, which clips to it. A plan
 * records the whole walk once, and {@link replay} applies those two steps for one target.
 */
export class CarvePlan {
    // The block columns the ellipsoids can open.
    private readonly minX: number;
    private readonly maxX: number;
    private readonly minZ: number;
    private readonly maxZ: number;

    /** @internal Only {@link CarvePlanRecorder} builds one, so the tunnels nest in walking order. */
    public constructor(
        private readonly ellipsoids: Float64Array,
        /** In the order Java walks them: a tunnel, then each branch it splits into. */
        private readonly tunnels: readonly PlannedTunnel[],
        /** Set for a canyon, whose walls these shape in place of a cave's floor level. */
        private readonly widths: CanyonWidths | undefined
    ) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (let at = 0; at < ellipsoids.length; at += ELLIPSOID_FIELDS) {
            const x = ellipsoids[at]!;
            const z = ellipsoids[at + 2]!;
            const radius = ellipsoids[at + 3]!;
            minX = Math.min(minX, x - radius);
            maxX = Math.max(maxX, x + radius);
            minZ = Math.min(minZ, z - radius);
            maxZ = Math.max(maxZ, z + radius);
        }
        this.minX = Math.floor(minX) - 1;
        this.maxX = Math.floor(maxX);
        this.minZ = Math.floor(minZ) - 1;
        this.maxZ = Math.floor(maxZ);
    }

    /** The bytes the plan holds, which a cache of plans budgets by. */
    public get byteLength(): number {
        return this.ellipsoids.byteLength + (this.widths?.factors.byteLength ?? 0);
    }

    /**
     * Carves one target chunk: every room, and each tunnel's ellipsoids until the tunnel can no
     * longer reach the chunk, which also drops the branches it would have split into.
     */
    public replay(chunkX: number, chunkZ: number, output: CarverOutput): void {
        const chunkMinX = chunkX * 16;
        const chunkMinZ = chunkZ * 16;
        // A tunnel that stops short of the target opens nothing more there, so a plan none of whose
        // ellipsoids reach the chunk needs no walk.
        if (this.maxX < chunkMinX || this.minX > chunkMinX + 15) return;
        if (this.maxZ < chunkMinZ || this.minZ > chunkMinZ + 15) return;

        const { ellipsoids, tunnels, widths } = this;
        const centerX = chunkMinX + 8;
        const centerZ = chunkMinZ + 8;
        for (let index = 0; index < tunnels.length;) {
            const tunnel = tunnels[index]!;
            const { end, floorLevel } = tunnel;
            const reach = tunnel.thickness + 2 + 16;
            let reaches = true;
            for (let ellipsoid = tunnel.first; ellipsoid < end; ellipsoid++) {
                const at = ellipsoid * ELLIPSOID_FIELDS;
                const x = ellipsoids[at]!;
                const z = ellipsoids[at + 2]!;
                const horizontalRadius = ellipsoids[at + 3]!;
                const remaining = ellipsoids[at + 5]!;
                const xd = x - centerX;
                const zd = z - centerZ;
                if (xd * xd + zd * zd - remaining * remaining > reach * reach) {
                    reaches = false;
                    break;
                }
                const maxDelta = 16 + horizontalRadius * 2;
                if (Math.abs(xd) > maxDelta || Math.abs(zd) > maxDelta) continue;
                carveEllipsoid(
                    chunkMinX,
                    chunkMinZ,
                    x,
                    ellipsoids[at + 1]!,
                    z,
                    horizontalRadius,
                    ellipsoids[at + 4]!,
                    floorLevel,
                    widths,
                    output
                );
            }
            index = reaches ? index + 1 : tunnel.after;
        }
    }
}

/** Opens an ellipsoid of blocks, clipped to the target chunk. */
const carveEllipsoid = (
    chunkMinX: number,
    chunkMinZ: number,
    x: number,
    y: number,
    z: number,
    horizontalRadius: number,
    verticalRadius: number,
    floorLevel: number,
    widths: CanyonWidths | undefined,
    output: CarverOutput
): void => {
    const minXIndex = Math.max(floor(x - horizontalRadius) - chunkMinX - 1, 0);
    const maxXIndex = Math.min(floor(x + horizontalRadius) - chunkMinX, 15);
    const minY = Math.max(floor(y - verticalRadius) - 1, output.minY);
    const maxY = Math.min(floor(y + verticalRadius) + 1, output.maxY);
    const minZIndex = Math.max(floor(z - horizontalRadius) - chunkMinZ - 1, 0);
    const maxZIndex = Math.min(floor(z + horizontalRadius) - chunkMinZ, 15);

    for (let xIndex = minXIndex; xIndex <= maxXIndex; xIndex++) {
        const xd = (chunkMinX + xIndex + 0.5 - x) / horizontalRadius;
        for (let zIndex = minZIndex; zIndex <= maxZIndex; zIndex++) {
            const zd = (chunkMinZ + zIndex + 0.5 - z) / horizontalRadius;
            if (xd * xd + zd * zd >= 1) continue;
            for (let worldY = maxY; worldY > minY; worldY--) {
                const yd = (worldY - 0.5 - y) / verticalRadius;
                const solid =
                    widths === undefined
                        ? yd <= floorLevel || xd * xd + yd * yd + zd * zd >= 1
                        : (xd * xd + zd * zd) * widths.factors[worldY - widths.firstY]! + (yd * yd) / 6 >= 1;
                if (!solid) output.carve(xIndex, worldY, zIndex);
            }
        }
    }
};

/** Builds a {@link CarvePlan} as a carver walks, and then the next one in the same buffer. */
export class CarvePlanRecorder {
    private readonly tunnels: PlannedTunnel[] = [];
    private ellipsoids = new Float64Array(0);
    private count = 0;

    /** Starts the next plan, without what a walk that failed may have left. */
    public start(): void {
        this.tunnels.length = 0;
        this.count = 0;
    }

    /** Opens a tunnel, which {@link end} closes after its branches. */
    public begin(thickness: number, floorLevel: number): PlannedTunnel {
        const tunnel = new PlannedTunnel(this.count, thickness, floorLevel);
        this.tunnels.push(tunnel);
        return tunnel;
    }

    /** Adds an ellipsoid to the tunnel opened last, with the steps the tunnel had left. */
    public carve(
        tunnel: PlannedTunnel,
        x: number,
        y: number,
        z: number,
        horizontalRadius: number,
        verticalRadius: number,
        remaining: number
    ): void {
        const at = this.count * ELLIPSOID_FIELDS;
        this.reserve(at + ELLIPSOID_FIELDS);
        const ellipsoids = this.ellipsoids;
        ellipsoids[at] = x;
        ellipsoids[at + 1] = y;
        ellipsoids[at + 2] = z;
        ellipsoids[at + 3] = horizontalRadius;
        ellipsoids[at + 4] = verticalRadius;
        ellipsoids[at + 5] = remaining;
        tunnel.end = ++this.count;
    }

    /** Adds a run of ellipsoids to the tunnel opened last, {@link ELLIPSOID_FIELDS} doubles each. */
    public append(tunnel: PlannedTunnel, ellipsoids: Float64Array): void {
        const at = this.count * ELLIPSOID_FIELDS;
        this.reserve(at + ellipsoids.length);
        this.ellipsoids.set(ellipsoids, at);
        this.count += ellipsoids.length / ELLIPSOID_FIELDS;
        tunnel.end = this.count;
    }

    /** Makes the buffer at least `length` doubles long. */
    private reserve(length: number): void {
        if (length <= this.ellipsoids.length) return;
        const room = Math.max(length, this.ellipsoids.length * 2, INITIAL_ELLIPSOIDS * ELLIPSOID_FIELDS);
        const grown = new Float64Array(room);
        grown.set(this.ellipsoids);
        this.ellipsoids = grown;
    }

    /** Closes a tunnel, whose branches are the tunnels opened since. */
    public end(tunnel: PlannedTunnel): void {
        tunnel.after = this.tunnels.length;
    }

    /**
     * Returns the plan of everything recorded.
     *
     * @param widths - How a canyon's walls narrow. Without them the ellipsoids stop at their
     *   tunnel's floor level, as a cave's do.
     */
    public finish(widths?: CanyonWidths): CarvePlan {
        const ellipsoids = this.ellipsoids.slice(0, this.count * ELLIPSOID_FIELDS);
        return new CarvePlan(ellipsoids, this.tunnels.slice(), widths);
    }
}
