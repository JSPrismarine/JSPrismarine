import type { AquiferVolume, DensityVolume } from '@jsprismarine/worldgen';
import { SampleContext } from '@jsprismarine/worldgen';
import { describe, expect, it } from 'vitest';

import type { BeardJunction, BeardPiece, TerrainAdaptation } from './javaStructureBeard';
import { BEARD_RADIUS, createBeardifier, fastInverseSqrt, terrainAdaptationOf } from './javaStructureBeard';

/** A ten by five by ten piece whose floor is at y 64, which is the shape a village house is. */
const pieceAt = (adaptation: TerrainAdaptation, groundLevelDelta = 1): BeardPiece => ({
    box: { minX: 0, minY: 64, minZ: 0, maxX: 9, maxY: 68, maxZ: 9 },
    groundLevelDelta,
    adaptation
});

const context = new SampleContext();

const densityAt = (
    pieces: readonly BeardPiece[],
    x: number,
    y: number,
    z: number,
    junctions: readonly BeardJunction[] = []
): number => createBeardifier(pieces, junctions)?.sampler(context, x, y, z) ?? 0;

const f = Math.fround;

/** Java's `BEARD_KERNEL`, whole. */
const kernel = new Float32Array(24 * 24 * 24);
for (let y = 0; y < 24; y++) {
    for (let z = 0; z < 24; z++) {
        for (let x = 0; x < 24; x++) {
            const dy = y - 12 + 0.5;
            const distanceSquared = (x - 12) * (x - 12) + dy * dy + (z - 12) * (z - 12);
            kernel[(y * 24 + z) * 24 + x] = Math.exp(-distanceSquared / 16);
        }
    }
}

/** Java's `Beardifier.getBeardContribution`. */
const beard = (dx: number, dy: number, dz: number, yToGround: number): number => {
    const [i, j, k] = [dx + 12, dy + 12, dz + 12];
    if (i < 0 || i >= 24 || j < 0 || j >= 24 || k < 0 || k >= 24) return 0;
    const above = f(yToGround + 0.5);
    const distanceSquared = f(f(f(dx * dx) + f(above * above)) + f(dz * dz));
    return f(f(f(-above * f(fastInverseSqrt(f(distanceSquared / 2)))) / 2) * kernel[(j * 24 + k) * 24 + i]!);
};

/** Java's `Beardifier.getBuryContribution`. */
const bury = (x: number, y: number, z: number): number => {
    const distanceSquared = f(f(f(x * x) + f(y * y)) + f(z * z));
    return distanceSquared >= 36 ? 0 : f(1 - f(f(Math.sqrt(distanceSquared)) / 6));
};

/** One piece's part of Java's `Beardifier.sampleValueUnchecked`. */
const pieceTerm = ({ box, groundLevelDelta, adaptation }: BeardPiece, x: number, y: number, z: number): number => {
    const dx = Math.max(0, box.minX - x, x - box.maxX);
    const dz = Math.max(0, box.minZ - z, z - box.maxZ);
    const groundY = box.minY + groundLevelDelta;
    switch (adaptation) {
        case 'none':
            return 0;
        case 'bury':
            return bury(dx, f((y - groundY) / 2), dz);
        case 'beard_thin':
            return f(beard(dx, y - groundY, dz, y - groundY) * f(0.8));
        case 'beard_box':
            return f(beard(dx, Math.max(0, groundY - y, y - box.maxY), dz, y - groundY) * f(0.8));
        case 'encapsulate':
            return f(bury(f(dx / 2), f(Math.max(0, box.minY - y, y - box.maxY) / 2), f(dz / 2)) * f(0.8));
    }
};

/** Java's sum at one block, asking every piece and then every junction. */
const javaDensityAt = (
    pieces: readonly BeardPiece[],
    junctions: readonly BeardJunction[],
    x: number,
    y: number,
    z: number
): number => {
    let density = 0;
    for (const piece of pieces) density = f(density + pieceTerm(piece, x, y, z));
    for (const { sourceX, sourceGroundY, sourceZ } of junctions) {
        const dy = y - sourceGroundY;
        density = f(density + f(beard(x - sourceX, dy, z - sourceZ, dy) * f(0.4)));
    }
    return density;
};

/** What a volume holds at a block of its columns. */
const volumeAt = (volume: DensityVolume, x: number, y: number, z: number): number =>
    y < volume.minY || y >= volume.minY + volume.sizeY
        ? 0
        : volume.values[((x - volume.minX) * volume.sizeXz + (z - volume.minZ)) * volume.sizeY + (y - volume.minY)]!;

/** Pieces and junctions packed into and around one chunk, as `count` calls of a fixed sequence place them. */
const settlement = (
    adaptation: (index: number) => TerrainAdaptation,
    count: number,
    piece: { readonly side: number; readonly height: number; readonly spreadY: number }
): { pieces: BeardPiece[]; junctions: BeardJunction[] } => {
    let state = 12345;
    const below = (bound: number): number => {
        state = (Math.imul(state, 1103515245) + 12345) >>> 0;
        return (state >>> 8) % bound;
    };
    const pieces: BeardPiece[] = [];
    const junctions: BeardJunction[] = [];
    for (let index = 0; index < count; index++) {
        const minX = below(48) - 20;
        const minY = 60 + below(piece.spreadY);
        const minZ = below(48) - 36;
        pieces.push({
            box: {
                minX,
                minY,
                minZ,
                maxX: minX + below(piece.side),
                maxY: minY + below(piece.height),
                maxZ: minZ + below(piece.side)
            },
            groundLevelDelta: below(3),
            adaptation: adaptation(index)
        });
        if (index % 2 === 0) {
            junctions.push({ sourceX: below(40) - 12, sourceGroundY: minY + 1, sourceZ: below(40) - 28 });
        }
    }
    return { pieces, junctions };
};

/** The blocks of chunk (0, -1), at the heights the settlements above are built at. */
const chunk: AquiferVolume = {
    minBlockX: 0,
    minBlockY: 40,
    minBlockZ: -16,
    maxBlockX: 15,
    maxBlockY: 119,
    maxBlockZ: -1
};

describe('createBeardifier', () => {
    it('answers nothing when no structure reaches the chunk', () => {
        expect(createBeardifier([])).toBeUndefined();
        expect(createBeardifier([pieceAt('none')])).toBeUndefined();
    });

    const mixed: readonly TerrainAdaptation[] = ['beard_thin', 'bury', 'beard_box', 'encapsulate', 'none'];
    const settlements = {
        'a village of thin beards and junctions': settlement(() => 'beard_thin', 40, {
            side: 12,
            height: 8,
            spreadY: 12
        }),
        'an ancient city of beard boxes': settlement(() => 'beard_box', 40, { side: 18, height: 30, spreadY: 6 }),
        'trial chambers that encapsulate': settlement(() => 'encapsulate', 30, { side: 20, height: 20, spreadY: 30 }),
        'a stronghold that buries': settlement(() => 'bury', 40, { side: 11, height: 11, spreadY: 40 }),
        'every adaptation at once': settlement((index) => mixed[index % mixed.length]!, 40, {
            side: 14,
            height: 16,
            spreadY: 30
        })
    };
    for (const [name, { pieces, junctions }] of Object.entries(settlements)) {
        it(`gives Java's sum over the pieces and junctions of ${name}, bit for bit`, () => {
            const beardifier = createBeardifier(pieces, junctions)!;
            const volume = beardifier.volume(chunk);

            const mismatches: string[] = [];
            let pushed = 0;
            for (let x = chunk.minBlockX; x <= chunk.maxBlockX; x++) {
                for (let z = chunk.minBlockZ; z <= chunk.maxBlockZ; z++) {
                    for (let y = chunk.minBlockY; y <= chunk.maxBlockY; y++) {
                        const expected = javaDensityAt(pieces, junctions, x, y, z);
                        if (expected !== 0) pushed++;
                        if (!Object.is(volumeAt(volume, x, y, z), expected)) mismatches.push(`${x},${y},${z}`);
                    }
                }
            }
            expect(mismatches.slice(0, 5)).toEqual([]);
            expect(pushed).toBeGreaterThan(0);

            // The sampler answers beyond the chunk's own columns too.
            for (let x = -48; x <= 60; x += 3) {
                for (let z = -60; z <= 40; z += 5) {
                    for (let y = 40; y <= 119; y += 7) {
                        const actual = beardifier.sampler(context, x, y, z);
                        if (!Object.is(actual, javaDensityAt(pieces, junctions, x, y, z))) {
                            mismatches.push(`${x},${y},${z}`);
                        }
                    }
                }
            }
            expect(mismatches.slice(0, 5)).toEqual([]);
        });
    }

    it('covers only the heights a piece reaches, inside the chunk', () => {
        const thin = createBeardifier([pieceAt('beard_thin')])!;
        const reach = thin.volume({ ...chunk, minBlockY: -64, maxBlockY: 319 });
        // The kernel spans 24 blocks around the piece's ground at y 65.
        expect([reach.minY, reach.sizeY]).toEqual([53, 24]);

        const clipped = thin.volume({ ...chunk, minBlockY: 60, maxBlockY: 67 });
        expect([clipped.minY, clipped.sizeY]).toEqual([60, 8]);

        // Beyond the chunk in y, and beyond its columns.
        expect(thin.volume({ ...chunk, minBlockY: 100, maxBlockY: 120 }).sizeY).toBe(0);
        expect(thin.volume({ ...chunk, minBlockX: 32, maxBlockX: 47 }).sizeY).toBe(0);
    });

    it('adds each Java junction at 0.4 of a piece contribution', () => {
        const junction = { sourceX: 5, sourceGroundY: 64, sourceZ: 5 };
        const equivalentPiece: BeardPiece = {
            box: { minX: 5, minY: 63, minZ: 5, maxX: 5, maxY: 63, maxZ: 5 },
            groundLevelDelta: 1,
            adaptation: 'beard_thin'
        };

        const junctionValue = densityAt([], 5, 64, 5, [junction]);
        const pieceValue = densityAt([equivalentPiece], 5, 64, 5);

        expect(junctionValue).toBeCloseTo(pieceValue * 0.5, 15);
        expect(densityAt([], 5 + BEARD_RADIUS + 1, 64, 5, [junction])).toBe(0);
    });

    it('sums all pieces before junctions and keeps each input order', () => {
        const pieces = [pieceAt('beard_thin'), pieceAt('beard_box')];
        const junctions = [
            { sourceX: 6, sourceGroundY: 64, sourceZ: 4 },
            { sourceX: 1, sourceGroundY: 63, sourceZ: 8 }
        ];
        const x = 5;
        const y = 64;
        const z = 5;
        // Java sums in `float`, one term at a time.
        const piecesThenJunctions = Math.fround(
            Math.fround(densityAt(pieces, x, y, z) + densityAt([], x, y, z, [junctions[0]!])) +
                densityAt([], x, y, z, [junctions[1]!])
        );

        expect(densityAt(pieces, x, y, z, junctions)).toBe(piecesThenJunctions);
    });

    it('fills under a bearded piece and opens the space above it', () => {
        const pieces = [pieceAt('beard_thin')];

        // The ground layer of a pool piece is one above its floor, so 64 is still below it.
        expect(densityAt(pieces, 5, 62, 5)).toBeGreaterThan(0);
        expect(densityAt(pieces, 5, 68, 5)).toBeLessThan(0);
    });

    it('reaches no further than the kernel radius', () => {
        const pieces = [pieceAt('beard_thin')];

        // The horizontal distance is measured from the box edge, not from its middle.
        expect(densityAt(pieces, 5, 64 - BEARD_RADIUS - 1, 5)).toBe(0);
        expect(densityAt(pieces, 9 + BEARD_RADIUS + 1, 62, 5)).toBe(0);
    });

    it('weakens with distance rather than stopping at the piece edge', () => {
        const pieces = [pieceAt('beard_thin')];
        const under = densityAt(pieces, 5, 62, 5);
        const beside = densityAt(pieces, 14, 62, 5);

        expect(beside).toBeGreaterThan(0);
        expect(beside).toBeLessThan(under);
    });

    it('buries a piece with solid rock out to six blocks and no further', () => {
        const pieces = [pieceAt('bury')];

        expect(densityAt(pieces, 5, 65, 5)).toBe(1);
        expect(densityAt(pieces, 5, 65, 15)).toBe(0);
        expect(densityAt(pieces, 5, 65, 12)).toBeGreaterThan(0);
        expect(densityAt(pieces, 5, 65, 12)).toBeLessThan(1);
    });

    it('buries twice as far up and down as it does sideways', () => {
        const pieces = [pieceAt('bury')];

        // Java halves the height above the ground before measuring, so eight blocks over the
        // ground of a trail ruin is still four units in, and twelve is the edge.
        expect(densityAt(pieces, 5, 65 + 8, 5)).toBeCloseTo(1 - 4 / 6, 6);
        expect(densityAt(pieces, 5, 65 - 8, 5)).toBeCloseTo(1 - 4 / 6, 6);
        expect(densityAt(pieces, 5, 65 + 12, 5)).toBe(0);
    });

    it('fills under a boxed piece and clears the whole height of it', () => {
        const pieces = [pieceAt('beard_box')];

        // An ancient city's ground is one above the floor of its box. Below the ground the
        // kernel fills, and inside the box it clears at full weight up to the roof.
        expect(densityAt(pieces, 5, 63, 5)).toBeGreaterThan(0);
        expect(densityAt(pieces, 5, 64, 5)).toBeGreaterThan(0);
        expect(densityAt(pieces, 5, 66, 5)).toBeLessThan(0);
        expect(densityAt(pieces, 5, 68, 5)).toBeLessThan(0);
        expect(Math.abs(densityAt(pieces, 5, 68, 5))).toBeGreaterThan(
            Math.abs(densityAt([pieceAt('beard_thin')], 5, 68, 5))
        );
    });

    it('encapsulates the whole box, its floor and roof included', () => {
        const pieces = [pieceAt('encapsulate')];
        const full = Math.fround(0.8);

        expect(densityAt(pieces, 5, 64, 5)).toBe(full);
        expect(densityAt(pieces, 5, 66, 5)).toBe(full);
        expect(densityAt(pieces, 5, 68, 5)).toBe(full);
        expect(densityAt(pieces, 5, 69, 5)).toBeLessThan(full);
        expect(densityAt(pieces, 5, 69, 5)).toBeGreaterThan(0);
    });

    it('adds the pieces of a village together', () => {
        const one = densityAt([pieceAt('beard_thin')], 5, 62, 5);
        const two = densityAt([pieceAt('beard_thin'), pieceAt('beard_thin')], 5, 62, 5);

        expect(two).toBeCloseTo(one * 2, 10);
    });
});

describe('fastInverseSqrt', () => {
    /** Java's `Mth.fastInvSqrt` written with 64-bit integers, the form the words replace. */
    const reference = (value: number): number => {
        const view = new DataView(new ArrayBuffer(8));
        view.setFloat64(0, value);
        view.setBigInt64(0, 6910469410427058090n - (view.getBigInt64(0) >> 1n));
        const estimate = view.getFloat64(0);
        return estimate * (1.5 - 0.5 * value * estimate * estimate);
    };

    it('gives the same bits as the 64-bit form for every value the beard asks about', () => {
        const values = [0, Number.MIN_VALUE, 1e-300, 0.25, 0.5, 1, 2, 3.5, 288, 1e6, 1e300, Number.MAX_VALUE];
        // Every squared distance the kernel can ask for, halved, as `beardContribution` does.
        for (let dx = 0; dx <= BEARD_RADIUS; dx++) {
            for (let dz = 0; dz <= BEARD_RADIUS; dz++) {
                for (let above = -BEARD_RADIUS - 0.5; above <= BEARD_RADIUS + 0.5; above += 1) {
                    values.push(Math.fround(Math.fround(dx * dx + above * above) + dz * dz) / 2);
                }
            }
        }
        for (const value of values) expect(Object.is(fastInverseSqrt(value), reference(value))).toBe(true);
    });
});

describe('terrainAdaptationOf', () => {
    it('reads the four adaptations Java registers and nothing else', () => {
        expect(terrainAdaptationOf('beard_thin')).toBe('beard_thin');
        expect(terrainAdaptationOf('bury')).toBe('bury');
        expect(terrainAdaptationOf('beard_box')).toBe('beard_box');
        expect(terrainAdaptationOf('encapsulate')).toBe('encapsulate');
        expect(terrainAdaptationOf('none')).toBe('none');
        expect(terrainAdaptationOf(undefined)).toBe('none');
        expect(terrainAdaptationOf('something_else')).toBe('none');
    });
});
