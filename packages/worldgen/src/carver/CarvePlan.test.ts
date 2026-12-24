import { describe, expect, it } from 'vitest';

import { LegacyRandomSource } from '../random/LegacyRandomSource';
import type { CanyonWidths } from './CarvePlan';
import { CarvePlanRecorder } from './CarvePlan';
import { CarvingMask } from './CarvingMask';

const MIN_Y = -64;
const MAX_Y = 63;

/** An ellipsoid as Java's walk hands it to the target chunk. */
interface Ellipsoid {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly horizontalRadius: number;
    readonly verticalRadius: number;
    /** The steps the tunnel has left, or undefined for a room, which Java carves without asking. */
    readonly remaining?: number;
}

/** A tunnel and the branches it splits into where its own ellipsoids end. */
interface Tunnel {
    readonly thickness: number;
    readonly floorLevel: number;
    readonly ellipsoids: readonly Ellipsoid[];
    readonly branches: readonly Tunnel[];
}

/**
 * Carves one target the way Java does while it walks, block by block: a tunnel returns once
 * `canReach` fails, and an ellipsoid opens the blocks whose center lies inside it.
 */
const carveDirectly = (
    tunnels: readonly Tunnel[],
    chunkX: number,
    chunkZ: number,
    widths?: CanyonWidths
): CarvingMask => {
    const mask = new CarvingMask(MIN_Y, MAX_Y);
    const centerX = chunkX * 16 + 8;
    const centerZ = chunkZ * 16 + 8;
    const open = (tunnel: Tunnel, { x, y, z, horizontalRadius, verticalRadius }: Ellipsoid): void => {
        const maxDelta = 16 + horizontalRadius * 2;
        if (Math.abs(x - centerX) > maxDelta || Math.abs(z - centerZ) > maxDelta) return;
        const lowY = Math.max(Math.floor(y - verticalRadius) - 1, MIN_Y) + 1;
        const highY = Math.min(Math.floor(y + verticalRadius) + 1, MAX_Y);
        for (let localX = 0; localX < 16; localX++) {
            for (let localZ = 0; localZ < 16; localZ++) {
                const xd = (chunkX * 16 + localX + 0.5 - x) / horizontalRadius;
                const zd = (chunkZ * 16 + localZ + 0.5 - z) / horizontalRadius;
                if (xd * xd + zd * zd >= 1) continue;
                for (let blockY = lowY; blockY <= highY; blockY++) {
                    const yd = (blockY - 0.5 - y) / verticalRadius;
                    const inside =
                        widths === undefined
                            ? yd > tunnel.floorLevel && xd * xd + yd * yd + zd * zd < 1
                            : (xd * xd + zd * zd) * widths.factors[blockY - widths.firstY]! + (yd * yd) / 6 < 1;
                    if (inside) mask.carve(localX, blockY, localZ);
                }
            }
        }
    };
    const walk = (tunnel: Tunnel): void => {
        const reach = tunnel.thickness + 2 + 16;
        for (const ellipsoid of tunnel.ellipsoids) {
            const xd = ellipsoid.x - centerX;
            const zd = ellipsoid.z - centerZ;
            const { remaining } = ellipsoid;
            if (remaining !== undefined && xd * xd + zd * zd - remaining * remaining > reach * reach) return;
            open(tunnel, ellipsoid);
        }
        for (const branch of tunnel.branches) walk(branch);
    };
    for (const tunnel of tunnels) walk(tunnel);
    return mask;
};

const record = (tunnels: readonly Tunnel[], widths?: CanyonWidths, plan = new CarvePlanRecorder()) => {
    plan.start();
    const add = (tunnel: Tunnel): void => {
        const opened = plan.begin(tunnel.thickness, tunnel.floorLevel);
        for (const { x, y, z, horizontalRadius, verticalRadius, remaining } of tunnel.ellipsoids) {
            plan.carve(opened, x, y, z, horizontalRadius, verticalRadius, remaining ?? Infinity);
        }
        for (const branch of tunnel.branches) add(branch);
        plan.end(opened);
    };
    for (const tunnel of tunnels) add(tunnel);
    return plan.finish(widths);
};

/** A wandering tunnel out of the source chunk at the origin, which splits in two like a cave's. */
const tunnelFrom = (
    random: LegacyRandomSource,
    x: number,
    y: number,
    z: number,
    steps: number,
    depth: number
): Tunnel => {
    const heading = random.nextFloat() * 2 * Math.PI;
    const thickness = 0.5 + random.nextFloat() * 3;
    const splitsAt = depth === 0 ? steps : Math.floor(steps / 2);
    const ellipsoids: Ellipsoid[] = [];
    let [atX, atY, atZ] = [x, y, z];
    for (let step = 0; step < splitsAt; step++) {
        atX += Math.cos(heading) + random.nextFloat() * 0.5 - 0.25;
        atY += random.nextFloat() - 0.5;
        atZ += Math.sin(heading) + random.nextFloat() * 0.5 - 0.25;
        const radius = 1.5 + Math.sin((Math.PI * step) / steps) * thickness;
        ellipsoids.push({
            x: atX,
            y: atY,
            z: atZ,
            horizontalRadius: radius,
            verticalRadius: radius * 0.8,
            remaining: steps - step
        });
    }
    const branches =
        depth === 0 ? [] : [0, 1].map(() => tunnelFrom(random, atX, atY, atZ, steps - splitsAt, depth - 1));
    return { thickness, floorLevel: -0.7, ellipsoids, branches };
};

const room = (x: number, y: number, z: number, radius: number): Tunnel => ({
    thickness: 0,
    floorLevel: -0.7,
    ellipsoids: [{ x, y, z, horizontalRadius: radius, verticalRadius: radius * 0.5 }],
    branches: []
});

const segmentsOf = (mask: CarvingMask): number[][] => {
    const segments: number[][] = [];
    mask.visit((localX, localZ, bottomY, topY) => segments.push([localX, localZ, bottomY, topY]));
    return segments;
};

/** Compares a plan with the direct walk in every chunk within eight of the source, which is every one Java asks. */
const expectSameInEveryChunk = (tunnels: readonly Tunnel[], widths?: CanyonWidths): number => {
    const plan = record(tunnels, widths);
    let touched = 0;
    for (let chunkX = -8; chunkX <= 8; chunkX++) {
        for (let chunkZ = -8; chunkZ <= 8; chunkZ++) {
            const replayed = new CarvingMask(MIN_Y, MAX_Y);
            plan.replay(chunkX, chunkZ, replayed);
            const direct = segmentsOf(carveDirectly(tunnels, chunkX, chunkZ, widths));
            expect(segmentsOf(replayed)).toEqual(direct);
            if (direct.length > 0) touched++;
        }
    }
    return touched;
};

describe('a recorded carver walk', () => {
    it('opens what walking for one target opens, in every chunk the walk can reach', () => {
        const random = new LegacyRandomSource(90210n);
        let touched = 0;
        for (let cave = 0; cave < 12; cave++) {
            const [x, y, z] = [random.nextFloat() * 16, random.nextFloat() * 80 - 40, random.nextFloat() * 16];
            touched += expectSameInEveryChunk([
                room(x, y, z, 2 + random.nextFloat() * 5),
                ...Array.from({ length: 1 + random.nextIntBounded(3) }, () =>
                    tunnelFrom(random, x, y, z, 84 + random.nextIntBounded(28), 2)
                )
            ]);
        }
        // Without this, a plan and a walk that both open nothing would pass.
        expect(touched).toBeGreaterThan(100);
    });

    it("shapes a canyon's walls by its widths rather than a floor level", () => {
        const random = new LegacyRandomSource(4n);
        const factors = Float32Array.from({ length: MAX_Y - MIN_Y + 2 }, () => 1 + random.nextFloat() * 3);
        const canyon = tunnelFrom(random, 8, 20, 8, 96, 0);
        const widths = { factors, firstY: MIN_Y };

        expect(expectSameInEveryChunk([canyon], widths)).toBeGreaterThan(3);
        expect(segmentsOf(carveDirectly([canyon], 0, 0, widths))).not.toEqual(
            segmentsOf(carveDirectly([canyon], 0, 0))
        );
    });

    it('leaves out the branches of a tunnel that stopped short of the target', () => {
        // The tunnel has one step left at its second ellipsoid, too few to reach a chunk four away,
        // so the branch that lies in that chunk is never walked.
        const branch: Tunnel = { ...room(72, 0, 8, 4), thickness: 1 };
        const stopped: Tunnel = {
            thickness: 1,
            floorLevel: -0.7,
            ellipsoids: [
                { x: 8, y: 0, z: 8, horizontalRadius: 2, verticalRadius: 2, remaining: 100 },
                { x: 9, y: 0, z: 8, horizontalRadius: 2, verticalRadius: 2, remaining: 1 }
            ],
            branches: [branch]
        };
        const after = room(72, 20, 8, 4);
        const plan = record([stopped, after]);
        const mask = new CarvingMask(MIN_Y, MAX_Y);
        plan.replay(4, 0, mask);

        expect(mask.isCarved(8, 0, 8)).toBe(false);
        expect(mask.isCarved(8, 20, 8)).toBe(true);
        expect(segmentsOf(mask)).toEqual(segmentsOf(carveDirectly([stopped, after], 4, 0)));
    });

    it('asks nothing of a target none of its ellipsoids touch', () => {
        const plan = record([room(8, 0, 8, 3)]);
        let read = 0;
        const output = {
            get minY() {
                read++;
                return MIN_Y;
            },
            maxY: MAX_Y,
            carve: () => read++
        };
        plan.replay(2, 0, output);
        plan.replay(0, -2, output);
        expect(read).toBe(0);
        plan.replay(0, 0, output);
        expect(read).toBeGreaterThan(0);
    });

    it('keeps every ellipsoid of a walk longer than its first buffer', () => {
        const ellipsoids = Array.from({ length: 1500 }, (_, index) => ({
            x: 8 + (index % 60) - 30,
            y: Math.floor(index / 60) * 3 - 30,
            z: 8,
            horizontalRadius: 1.5,
            verticalRadius: 1.5,
            remaining: 1500 - index
        }));
        expect(expectSameInEveryChunk([{ thickness: 1, floorLevel: -1, ellipsoids, branches: [] }])).toBeGreaterThan(3);
        expect(record([]).byteLength).toBe(0);
    });

    it('records one plan after another, without what an unfinished walk left', () => {
        const recorder = new CarvePlanRecorder();
        const caves = [[tunnelFrom(new LegacyRandomSource(8n), 8, 0, 8, 96, 1)], [room(8, 0, 8, 3)]];
        const plans = caves.map((cave) => record(cave, undefined, recorder));
        recorder.carve(recorder.begin(2, -1), 8, 40, 8, 9, 9, 1);
        plans.push(...caves.map((cave) => record(cave, undefined, recorder)));

        expect(plans).toEqual([...caves, ...caves].map((cave) => record(cave)));
    });
});
