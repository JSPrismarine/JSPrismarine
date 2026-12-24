import type { MthTrig } from '@jsprismarine/math/javaMth';
import type { NativeTunnelStart, NativeWorldgen } from '@jsprismarine/native-worldgen';

import { f32 } from '../math';
import { nativeWorldgen } from '../noise/nativeNoise';
import { LegacyRandomSource } from '../random/LegacyRandomSource';
import type { CarvePlanRecorder } from './CarvePlan';

/** Where one tunnel of a cave starts, and the shape it has. */
export interface TunnelStart extends NativeTunnelStart {
    /** How much of the bottom of the tunnel stays solid, as a fraction of its height. */
    readonly floorLevel: number;
}

/** Records one tunnel of a cave and the branches it splits into, in the native library where it loads. */
export const recordTunnel = (start: TunnelStart, trig: MthTrig, plan: CarvePlanRecorder): void => {
    const library = nativeWorldgen();
    if (library === undefined) walkTunnel(start, trig, plan);
    else walkTunnelNatively(library, start, trig, plan);
};

/**
 * The walk {@link recordTunnel} records, in TypeScript.
 *
 * `native/src/carver.c` in `@jsprismarine/native-worldgen` takes the same steps, so a change here
 * has to be made there too.
 *
 * @javaSource CaveWorldCarver.createTunnel
 * @param firstStep - The step the walk begins at. A branch begins at the step its tunnel split at.
 */
export const walkTunnel = (start: TunnelStart, trig: MthTrig, plan: CarvePlanRecorder, firstStep = 0): void => {
    const { thickness, distance } = start;
    const tunnel = plan.begin(thickness, start.floorLevel);
    const random = new LegacyRandomSource(start.seed);
    const splitPoint = random.nextIntBounded(Math.trunc(distance / 2)) + Math.trunc(distance / 4);
    const steep = random.nextIntBounded(6) === 0;
    let { x, y, z, horizontalRotation, verticalRotation } = start;
    let yRota = 0;
    let xRota = 0;

    for (let step = firstStep; step < distance; step++) {
        const horizontalRadius = 1.5 + f32(trig.sin(f32(f32(f32(Math.PI) * step) / distance)) * thickness);
        const verticalRadius = horizontalRadius * start.yScale;
        const cosX = trig.cos(verticalRotation);
        x += f32(trig.cos(horizontalRotation) * cosX);
        y += trig.sin(verticalRotation);
        z += f32(trig.sin(horizontalRotation) * cosX);
        verticalRotation = f32(verticalRotation * (steep ? f32(0.92) : f32(0.7)));
        verticalRotation = f32(verticalRotation + f32(xRota * f32(0.1)));
        horizontalRotation = f32(horizontalRotation + f32(yRota * f32(0.1)));
        xRota = f32(xRota * f32(0.9));
        yRota = f32(yRota * f32(0.75));
        xRota = f32(xRota + f32(f32(f32(random.nextFloat() - random.nextFloat()) * random.nextFloat()) * 2));
        yRota = f32(yRota + f32(f32(f32(random.nextFloat() - random.nextFloat()) * random.nextFloat()) * 4));

        if (step === splitPoint && thickness > 1) {
            const quarterTurn = f32(Math.PI / 2);
            for (const turn of [-quarterTurn, quarterTurn]) {
                const branch = {
                    ...start,
                    seed: random.nextLong(),
                    x,
                    y,
                    z,
                    thickness: f32(f32(random.nextFloat() * f32(0.5)) + f32(0.5)),
                    horizontalRotation: f32(horizontalRotation + turn),
                    verticalRotation: f32(verticalRotation / 3),
                    yScale: 1
                };
                walkTunnel(branch, trig, plan, step);
            }
            plan.end(tunnel);
            return;
        }

        if (random.nextIntBounded(4) === 0) continue;
        plan.carve(
            tunnel,
            x,
            y,
            z,
            horizontalRadius * start.horizontalRadiusMultiplier,
            verticalRadius * start.verticalRadiusMultiplier,
            distance - step
        );
    }
    plan.end(tunnel);
};

/** The walk {@link recordTunnel} records, in the native library. */
export const walkTunnelNatively = (
    library: NativeWorldgen,
    start: TunnelStart,
    trig: MthTrig,
    plan: CarvePlanRecorder
): void => {
    const [whole, ...branches] = library.walkTunnel(start, trig.table, trig.rounds);
    if (whole === undefined) return;
    const tunnel = plan.begin(whole.thickness, start.floorLevel);
    plan.append(tunnel, whole.ellipsoids);
    for (const { thickness, ellipsoids } of branches) {
        const branch = plan.begin(thickness, start.floorLevel);
        plan.append(branch, ellipsoids);
        plan.end(branch);
    }
    plan.end(tunnel);
};
