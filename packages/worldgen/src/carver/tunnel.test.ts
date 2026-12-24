import type { MthTrig } from '@jsprismarine/math/javaMth';
import { ROUNDING_MTH_TRIG, TRUNCATING_MTH_TRIG } from '@jsprismarine/math/javaMth';
import { describe, expect, it } from 'vitest';

import { f32 } from '../math';
import { nativeWorldgen } from '../noise/nativeNoise';
import { LegacyRandomSource } from '../random/LegacyRandomSource';
import { CarvePlanRecorder } from './CarvePlan';
import type { TunnelStart } from './tunnel';
import { walkTunnel, walkTunnelNatively } from './tunnel';

const library = nativeWorldgen();

/** A tunnel start with every field drawn, from ranges wider than the vanilla carvers use. */
const drawStart = (random: LegacyRandomSource): TunnelStart => ({
    seed: random.nextLong(),
    x: random.nextIntBounded(60_000_000) - 30_000_000,
    y: random.nextIntBounded(384) - 64,
    z: random.nextIntBounded(60_000_000) - 30_000_000,
    horizontalRadiusMultiplier: f32(0.5 + random.nextFloat() * 2),
    verticalRadiusMultiplier: f32(0.5 + random.nextFloat() * 2),
    thickness: f32(random.nextFloat() * 4),
    horizontalRotation: f32(random.nextFloat() * f32(Math.PI * 2)),
    verticalRotation: f32(random.nextFloat() - 0.5),
    distance: 2 + random.nextIntBounded(200),
    yScale: f32(0.5 + random.nextFloat() * 5),
    floorLevel: f32(-random.nextFloat())
});

/** Compares the plan of a tunnel walked in the native library with the one the TypeScript walk records. */
const expectSamePlan = (start: TunnelStart, trig: MthTrig): void => {
    const native = new CarvePlanRecorder();
    const typescript = new CarvePlanRecorder();
    walkTunnelNatively(library!, start, trig, native);
    walkTunnel(start, trig, typescript);
    expect(native.finish()).toEqual(typescript.finish());
};

describe.runIf(process.env.JSP_NATIVE_WORLDGEN_REQUIRE === '1' || library !== undefined)(
    'a tunnel walked in the native library',
    () => {
        it.each([
            ["26.3's truncated", TRUNCATING_MTH_TRIG],
            ["26.4's rounded", ROUNDING_MTH_TRIG]
        ])('records the plan the TypeScript walk records, with %s sine lookups', (_, trig) => {
            const random = new LegacyRandomSource(26n);
            for (let tunnel = 0; tunnel < 500; tunnel++) expectSamePlan(drawStart(random), trig);
        });

        it('draws its splitting step again where the first draw is past the last multiple of the bound', () => {
            const seed = 142379987759401n;
            expect(new LegacyRandomSource(seed).next(31)).toBe(2 ** 31 - 1);
            // The bound is half the distance, and no odd one divides the 2 ** 31 values of the draw.
            expectSamePlan({ ...drawStart(new LegacyRandomSource(1n)), seed, distance: 101 * 2 }, ROUNDING_MTH_TRIG);
        });

        it('splits in two only where it is wider than 1', () => {
            const start = drawStart(new LegacyRandomSource(1n));
            const tunnels = (thickness: number) =>
                library!.walkTunnel({ ...start, thickness }, ROUNDING_MTH_TRIG.table, true).length;

            expect(tunnels(1)).toBe(1);
            expect(tunnels(1.5)).toBe(3);
        });

        it('walks nothing where the distance leaves no step to split at', () => {
            const start = { ...drawStart(new LegacyRandomSource(1n)), distance: 1 };
            expect(library!.walkTunnel(start, ROUNDING_MTH_TRIG.table, true)).toEqual([]);
        });
    }
);
