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

describe('createBeardifier', () => {
    it('answers nothing when no structure reaches the chunk', () => {
        expect(createBeardifier([])).toBeUndefined();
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

    it('answers what a scan over every piece answers, bit for bit', () => {
        // The sampler visits only the pieces its column index says can reach the position. A
        // sum of floats depends on its order and on every term, so the only acceptable
        // evidence is the same bits a scan over the whole list produces.
        const adaptations: readonly TerrainAdaptation[] = ['beard_thin', 'bury', 'beard_box', 'encapsulate', 'none'];
        const pieces: BeardPiece[] = [];
        for (let index = 0; index < 24; index++) {
            const offsetX = (index % 6) * 13 - 30;
            const offsetZ = Math.floor(index / 6) * 11 - 20;
            pieces.push({
                box: {
                    minX: offsetX,
                    minY: 56 + (index % 3) * 7,
                    minZ: offsetZ,
                    maxX: offsetX + 4 + (index % 5),
                    maxY: 60 + (index % 3) * 7,
                    maxZ: offsetZ + 4 + (index % 4)
                },
                groundLevelDelta: index % 3,
                adaptation: adaptations[index % adaptations.length]!
            });
        }

        const scan = (x: number, y: number, z: number): number => {
            let density = 0;
            for (const piece of pieces)
                density = Math.fround(density + createBeardifier([piece])!.sampler(context, x, y, z));
            return density;
        };

        const indexed = createBeardifier(pieces)!;
        for (let x = -48; x <= 48; x += 3) {
            for (let z = -40; z <= 40; z += 5) {
                for (let y = 40; y <= 90; y += 7) {
                    expect(indexed.sampler(context, x, y, z)).toBe(scan(x, y, z));
                }
            }
        }
    });
});

describe('Beardifier.reaches', () => {
    it('says no only for columns where the sampler is 0 at every height', () => {
        const adaptations: TerrainAdaptation[] = ['beard_thin', 'beard_box', 'bury', 'encapsulate'];
        for (const adaptation of adaptations) {
            const beardifier = createBeardifier(
                [pieceAt(adaptation)],
                [{ sourceX: 30, sourceGroundY: 64, sourceZ: -20 }]
            )!;
            let reachedSomewhere = false;
            // One interpolation cell's columns at a time, as the terrain walk asks.
            for (let cellX = -40; cellX <= 60; cellX += 4) {
                for (let cellZ = -48; cellZ <= 40; cellZ += 4) {
                    if (beardifier.reaches(cellX, cellX + 3, cellZ, cellZ + 3)) {
                        reachedSomewhere = true;
                        continue;
                    }
                    for (let x = cellX; x <= cellX + 3; x++) {
                        for (let z = cellZ; z <= cellZ + 3; z++) {
                            for (let y = 40; y <= 90; y++) {
                                expect(beardifier.sampler(context, x, y, z)).toBe(0);
                            }
                        }
                    }
                }
            }
            expect(reachedSomewhere).toBe(true);
        }
    });

    it('reaches the columns next to a piece and not those beyond the radius', () => {
        const beardifier = createBeardifier([pieceAt('beard_thin')])!;
        expect(beardifier.reaches(0, 3, 0, 3)).toBe(true);
        expect(beardifier.reaches(9 + BEARD_RADIUS, 9 + BEARD_RADIUS, 0, 3)).toBe(true);
        expect(beardifier.reaches(40, 43, 40, 43)).toBe(false);
        expect(beardifier.reaches(-40, -37, 0, 3)).toBe(false);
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
