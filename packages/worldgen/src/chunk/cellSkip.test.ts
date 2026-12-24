import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import type registryVectorsFile from '../../vectors/26.4/surface-registries.json';
import { readVectors } from '../../vectors/vectors';
import { RandomState } from '../RandomState';
import { DensityVolume } from '../density/DensityVolume';
import { SampleContext } from '../density/SampleContext';
import { nativeWorldgen } from '../noise/nativeNoise';
import { WorldgenData } from '../WorldgenData';
import { ChunkSampler } from './ChunkSampler';
import { FluidStatus, WATER } from './FluidPicker';

const registryVectors = readVectors<typeof registryVectorsFile>('surface-registries.json');

const parseDocuments = (source: Record<string, string>): Map<string, unknown> =>
    new Map(Object.entries(source).map(([id, document]) => [id, JSON.parse(document) as unknown]));

const data = new WorldgenData({
    densityFunctions: parseDocuments(registryVectors.densityFunctions),
    noises: parseDocuments(registryVectors.noises),
    noiseSettings: parseDocuments(registryVectors.noiseSettings),
    format: registryVectors.dataPackFormat
});

/** A dimension of one final density, whose open blocks hold water. */
const waterDimension = (finalDensity: unknown): WorldgenData =>
    new WorldgenData({
        densityFunctions: new Map(),
        noises: new Map(),
        noiseSettings: new Map([
            [
                'test:global_water',
                {
                    noise: { min_y: 0, height: 16 },
                    default_block: 'minecraft:stone',
                    default_fluid: WATER,
                    noise_router: {
                        temperature: 0,
                        vegetation: 0,
                        continents: 0,
                        erosion: 0,
                        depth: 0,
                        ridges: 0,
                        chunk_surface_level: 0,
                        final_density: finalDensity
                    },
                    material_rule: 'test:surface',
                    sea_level: 16,
                    disable_mob_generation: true,
                    legacy_random_source: true
                }
            ]
        ])
    });

const globalWaterData = (): WorldgenData =>
    waterDimension({
        type: 'minecraft:add',
        left: {
            type: 'minecraft:min',
            left: {
                type: 'minecraft:squeeze',
                input: { type: 'minecraft:interpolated', cell_size_xz: 4, cell_size_y: 8, input: -0.5 }
            },
            right: 1
        },
        right: { type: 'minecraft:beardifier' }
    });

const digestCellWalk = (sampler: ChunkSampler): string => {
    const hash = createHash('sha256');
    for (let cell = 0; cell < sampler.cellCount; cell++) {
        sampler.forEachCellBlock(cell, (x, y, z, state, scheduleFluidUpdate) => {
            hash.update(`${x},${y},${z}|${state}|${scheduleFluidUpdate ? 1 : 0}\n`);
        });
    }
    return hash.digest('hex');
};

describe('proven interpolation cell skips', () => {
    it('matches scalar states and fluid flags for cells above the aquifer cutoff', () => {
        const settings = data.settings('minecraft:overworld');
        const optimized = new ChunkSampler(new RandomState(data, 1234n, settings), {
            chunkX: 3,
            chunkZ: -5,
            verifySkippedCells: true
        });
        const scalar = new ChunkSampler(new RandomState(data, 1234n, settings), {
            chunkX: 3,
            chunkZ: -5,
            skipProvenCells: false
        });

        expect(digestCellWalk(optimized)).toBe(digestCellWalk(scalar));
        expect(optimized.cellSkipStats.cellsSkipped).toBeGreaterThan(0);
        expect(optimized.cellSkipStats.blocksSkipped).toBe(optimized.cellSkipStats.densityCallsSkipped);
        expect(optimized.cellSkipStats.blocksSkipped).toBe(optimized.cellSkipStats.aquiferCallsSkipped);
    });

    it('keeps the corpus terrain chunk unchanged at its recorded seed and coordinates', () => {
        const settings = data.settings('minecraft:overworld');
        const optimized = new ChunkSampler(new RandomState(data, 987654321n, settings), {
            chunkX: 12,
            chunkZ: -37,
            verifySkippedCells: true
        });
        const scalar = new ChunkSampler(new RandomState(data, 987654321n, settings), {
            chunkX: 12,
            chunkZ: -37,
            skipProvenCells: false
        });

        expect(digestCellWalk(optimized)).toBe(digestCellWalk(scalar));
        expect(optimized.cellSkipStats.cellsSkipped).toBeGreaterThan(0);
    });

    it('uses the global water result when aquifers are disabled', () => {
        const worldgen = globalWaterData();
        const settings = worldgen.settings('test:global_water');
        const sampler = new ChunkSampler(new RandomState(worldgen, 1234n, settings), {
            chunkX: 0,
            chunkZ: 0,
            verifySkippedCells: true
        });
        const states = new Set<string>();

        sampler.forEachCellBlock(0, (_x, _y, _z, state, scheduleFluidUpdate) => {
            states.add(state);
            expect(scheduleFluidUpdate).toBe(false);
        });

        expect(sampler.cellSkipStats.cellsSkipped).toBeGreaterThan(0);
        expect(states).toEqual(new Set([WATER]));
    });

    it('keeps custom fluid pickers on the scalar path', () => {
        const settings = data.settings('minecraft:overworld');
        const sampler = new ChunkSampler(new RandomState(data, 1234n, settings), {
            chunkX: 3,
            chunkZ: -5,
            fluidPicker: () => new FluidStatus(400, WATER)
        });

        sampler.forEachCellBlock(0, () => {});

        expect(sampler.cellSkipStats.cellsSkipped).toBe(0);
    });

    it('keeps cells below the aquifer cutoff on the scalar path', () => {
        const settings = data.settings('minecraft:overworld');
        const sampler = new ChunkSampler(new RandomState(data, 1234n, settings), {
            chunkX: 3,
            chunkZ: -5
        });

        sampler.forEachCellBlock(sampler.cellCount - 1, () => {});

        expect(sampler.cellSkipStats.cellsSkipped).toBe(0);
    });

    it('keeps cells on the scalar path when a runtime beardifier is installed', () => {
        const settings = data.settings('minecraft:overworld');
        const context = new SampleContext();
        context.beardifier = () => 0;
        const sampler = new ChunkSampler(new RandomState(data, 1234n, settings), {
            chunkX: 3,
            chunkZ: -5,
            context
        });

        sampler.forEachCellBlock(0, () => {});

        expect(sampler.cellSkipStats.cellsSkipped).toBe(0);
    });

    it('interpolates a beardifier that reaches a corner of a cell and none of its blocks', () => {
        const settings = waterDimension({
            type: 'minecraft:interpolated',
            cell_size_xz: 4,
            cell_size_y: 8,
            input: { type: 'minecraft:add', left: -0.5, right: { type: 'minecraft:beardifier' } }
        }).settings('test:global_water');
        const solidColumns = (withVolume: boolean): number[] => {
            const context = new SampleContext();
            // Column 16 is the next chunk's first, and holds the last corners of this chunk's cells.
            context.beardifier = (_context, x) => (x >= 16 ? 2 : 0);
            if (withVolume) context.beardifierVolume = new DensityVolume(0, 0, 0, 16, 0);
            const sampler = new ChunkSampler(new RandomState(data, 1n, settings), { chunkX: 0, chunkZ: 0, context });
            const columns = new Set<number>();
            for (let cell = 0; cell < sampler.cellCount; cell++) {
                sampler.forEachCellBlock(cell, (x, _y, _z, state) => {
                    if (state === 'minecraft:stone') columns.add(x);
                });
            }
            return [...columns];
        };

        expect(solidColumns(false)).toEqual([14, 15]);
        expect(solidColumns(true)).toEqual([14, 15]);
    });

    describe('with a beardifier that reaches a quarter of the columns between two heights', () => {
        const settings = data.settings('minecraft:overworld');
        // Chunk (3, -5) spans x 48 to 63 and z -80 to -65. The beardifier pushes only the
        // columns x 48 to 55, z -80 to -73, and the heights 43 to 83, as a structure's pieces would.
        // Those heights begin and end inside a cell.
        const minY = 43;
        const sizeY = 41;
        const beardifier = (_context: SampleContext, x: number, y: number, z: number): number =>
            x <= 55 && z <= -73 && y >= minY && y < minY + sizeY ? Math.fround(Math.fround(70.5 - y) / 64) : 0;
        const volume = new DensityVolume(48, minY, -80, 16, sizeY);
        for (let index = 0; index < volume.values.length; index++) {
            const column = Math.floor(index / sizeY);
            const [x, z] = [48 + Math.floor(column / 16), -80 + (column % 16)];
            volume.values[index] = beardifier(new SampleContext(), x, minY + (index % sizeY), z);
        }
        const walk = (withVolume: boolean, nativeNoise = true) => {
            const context = new SampleContext();
            let beardifierCalls = 0;
            context.beardifier = (...at) => {
                beardifierCalls++;
                return beardifier(...at);
            };
            if (withVolume) context.beardifierVolume = volume;
            const state = new RandomState(data, 1234n, settings, { nativeNoise });
            const sampler = new ChunkSampler(state, { chunkX: 3, chunkZ: -5, context });
            const node = settings.noiseRouter.finalDensity;
            const program = state.cellProgram(node, state.interpolationCellSizeOf(node)!);
            return { digest: digestCellWalk(sampler), sampler, program, beardifierCalls };
        };
        const perBlock = walk(false);

        it('builds the same blocks from a volume as from the sampler, in TypeScript and in C', () => {
            expect(walk(true).digest).toBe(perBlock.digest);
            expect(walk(true, false).digest).toBe(perBlock.digest);
            // It pushes: the chunk without it differs.
            const bare = new ChunkSampler(new RandomState(data, 1234n, settings), { chunkX: 3, chunkZ: -5 });
            expect(digestCellWalk(bare)).not.toBe(perBlock.digest);
        });

        it('skips the proven cells the volume holds only 0 for', () => {
            const { sampler } = walk(true);

            expect(perBlock.sampler.beardlessCellCount).toBe(0);
            expect(perBlock.sampler.cellSkipStats.cellsSkipped).toBe(0);
            // Four of the sixteen columns of cells hold a value, in the six cells from y 40 to 87.
            expect(sampler.beardlessCellCount).toBe(sampler.cellCount - 4 * 6);
            expect(sampler.cellSkipStats.cellsSkipped).toBeGreaterThan(0);
        });

        it('asks the sampler for no block the volume answers for', () => {
            expect(walk(true).beardifierCalls).toBe(0);
            expect(walk(true, false).beardifierCalls).toBe(0);
            expect(perBlock.beardifierCalls).toBe(perBlock.sampler.cellCount * perBlock.program.size);
        });

        it.runIf(nativeWorldgen() !== undefined)('runs the cells it pushes in the native library too', () => {
            const { sampler, program } = walk(true);

            expect(program.nativeFills).toBe(program.fills);
            expect(sampler.nativeAquiferCellCount).toBe(sampler.cellCount - sampler.cellSkipStats.cellsSkipped);
        });
    });
});
