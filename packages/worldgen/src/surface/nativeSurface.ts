import { NativeSurfaceCategory, NativeSurfaceCondition, NativeSurfaceLayout } from '@jsprismarine/native-worldgen';
import type { NativeDensityProgram, NativeSurface } from '@jsprismarine/native-worldgen';

import type { BiomeColumns } from '../biome/BiomeColumns';
import { isBarrenVeinCell, ORE_VEIN_SEED } from '../chunk/oreVein';
import type { OreVeinCellBound } from '../chunk/oreVein';
import { AIR, LAVA, WATER } from '../chunk/FluidPicker';
import type { SampleContext } from '../density/SampleContext';
import { floorDiv } from '../math';
import { NativeStackNoise } from '../noise/nativeNoise';
import { LegacyPositionalRandomFactory } from '../random/LegacyRandomSource';
import { XoroshiroPositionalRandomFactory } from '../random/XoroshiroRandomSource';
import type { RandomState } from '../RandomState';
import type { MaterialRuleProgram } from './MaterialRuleProgram';
import type { SurfaceBlocks } from './SurfaceChunk';
import type { WorldGenerationContext } from './VerticalAnchor';
import { resolveAnchorY } from './VerticalAnchor';

/** A vein the C places, and the bound its cell verdicts come from. */
interface VeinSetup {
    readonly cellBound: OreVeinCellBound | undefined;
}

/** The blocks of one chunk the C leaves to its caller; it wrote all others into the chunk. */
export interface HandedBlocks {
    /**
     * {@link NativeSurfaceLayout.handedFields} values per block: those with a state in the order a
     * pass that writes each column from the bottom up reaches them, and the fallbacks column by
     * column from the top down.
     */
    readonly records: Int32Array;
    readonly count: number;
    /** The state each state index names. */
    readonly names: readonly string[];
}

/**
 * A material rule program laid out for the native surface pass of one dimension and seed.
 *
 * The C answers every condition but `temperature`, a noise that runs in TypeScript, and the
 * `bandlands` rule; a block that reaches one comes back for {@link MaterialRuleInterpreter}.
 */
export class NativeSurfacePass {
    /** The column record of each column, x-major, which the caller fills before {@link run}. */
    public readonly columns = new Float64Array(256 * NativeSurfaceLayout.columnFields);
    private readonly frame = new Int32Array(NativeSurfaceLayout.frameFields);
    private readonly states: Int32Array;
    private spans = new Int32Array(0);
    private handed = new Int32Array(0);
    private biomes = new Int32Array(0);
    private verdicts = new Uint8Array(0);

    private constructor(
        private readonly surface: NativeSurface,
        /** The state each state index names, each one once. */
        private readonly names: readonly string[],
        /** An id for each biome a `biome` condition names; any other biome is {@link otherBiome}. */
        private readonly biomeIds: ReadonlyMap<string, number>,
        private readonly otherBiome: number,
        private readonly veins: readonly VeinSetup[],
        /** The cell the vein verdicts are counted in, when any vein has a bound. */
        private readonly verdictCell: { readonly xz: number; readonly y: number } | undefined,
        /** The block that only stands for whatever a rule places, when the terrain has one. */
        private readonly placeholder: string | undefined
    ) {
        this.states = new Int32Array(names.length * NativeSurfaceLayout.stateFields);
    }

    /**
     * Lays a program out for the C, or answers undefined where it cannot run there: the library
     * does not load, a vein's tree has no native program, or a random is not Xoroshiro's.
     */
    public static create(
        program: MaterialRuleProgram,
        randomState: RandomState,
        generationContext: WorldGenerationContext,
        zoomSeed: bigint
    ): NativeSurfacePass | undefined {
        const library = randomState.native;
        if (library === undefined) return undefined;

        const biomeIds = new Map<string, number>();
        for (const condition of program.conditions) {
            if (condition.type !== 'biome') continue;
            for (const biome of condition.biomes) if (!biomeIds.has(biome)) biomeIds.set(biome, biomeIds.size);
        }
        const otherBiome = biomeIds.size;
        const biomeWords = Math.ceil((otherBiome + 1) / 32);

        const conditionDoubles = NativeSurfaceLayout.conditionDoubles;
        const conditions = new Float64Array(program.conditions.length * conditionDoubles);
        const biomeSets: number[] = [];
        program.conditions.forEach((condition, index) => {
            const record = conditions.subarray(index * conditionDoubles, (index + 1) * conditionDoubles);
            record[0] = NativeSurfaceCondition.unanswered;
            switch (condition.type) {
                case 'biome': {
                    const set = new Array<number>(biomeWords).fill(0);
                    for (const biome of condition.biomes) {
                        const id = biomeIds.get(biome)!;
                        set[id >> 5] = (set[id >> 5]! | (1 << (id & 31))) >>> 0;
                    }
                    record[0] = NativeSurfaceCondition.biome;
                    record[1] = biomeSets.length;
                    biomeSets.push(...set);
                    break;
                }
                case 'noise_threshold': {
                    const noise = randomState.noise(condition.noise);
                    if (!(noise instanceof NativeStackNoise)) break;
                    record[0] = NativeSurfaceCondition.noise;
                    record[1] = noise.native.nativeHandle;
                    record[2] = condition.minThreshold;
                    record[3] = condition.maxThreshold;
                    record[4] = condition.is3d ? 1 : 0;
                    break;
                }
                case 'vertical_gradient': {
                    const random = randomState.randomFactory(condition.randomName);
                    if (random instanceof XoroshiroPositionalRandomFactory) {
                        record[0] = NativeSurfaceCondition.verticalGradient;
                    } else if (random instanceof LegacyPositionalRandomFactory) {
                        record[0] = NativeSurfaceCondition.verticalGradientLegacy;
                    } else {
                        break;
                    }
                    record[1] = resolveAnchorY(condition.trueAtAndBelow, generationContext);
                    record[2] = resolveAnchorY(condition.falseAtAndAbove, generationContext);
                    record.set(random.seedLanes, 3);
                    break;
                }
                case 'y_above':
                    record[0] = NativeSurfaceCondition.yAbove;
                    record[1] = resolveAnchorY(condition.anchor, generationContext);
                    record[2] = condition.surfaceDepthMultiplier;
                    record[3] = condition.addStoneDepth ? 1 : 0;
                    break;
                case 'water':
                    record[0] = NativeSurfaceCondition.water;
                    record[1] = condition.offset;
                    record[2] = condition.surfaceDepthMultiplier;
                    record[3] = condition.addStoneDepth ? 1 : 0;
                    break;
                case 'steep':
                    record[0] = NativeSurfaceCondition.steep;
                    break;
                case 'hole':
                    record[0] = NativeSurfaceCondition.hole;
                    break;
                case 'above_preliminary_surface':
                    record[0] = NativeSurfaceCondition.abovePreliminarySurface;
                    break;
                case 'stone_depth':
                    record[0] = NativeSurfaceCondition.stoneDepth;
                    record[1] = condition.offset;
                    record[2] = condition.addSurfaceDepth ? 1 : 0;
                    record[3] = condition.secondaryDepthRange;
                    record[4] = condition.surfaceType === 'ceiling' ? 1 : 0;
                    break;
                case 'temperature':
                    break;
            }
        });

        const names = [...program.states];
        /** The index of a state, one for each name, since the chunk has one slot for it. */
        const stateIndex = (state: string): number => {
            const index = names.indexOf(state);
            return index === -1 ? names.push(state) - 1 : index;
        };
        const veinRandom = randomState.randomFactory(ORE_VEIN_SEED);
        const veinLanes = veinRandom instanceof XoroshiroPositionalRandomFactory ? veinRandom.seedLanes : undefined;
        if (program.oreVeins.length > 0 && veinLanes === undefined) return undefined;
        const veinDoubles = NativeSurfaceLayout.veinDoubles;
        const veins = new Float64Array(program.oreVeins.length * veinDoubles);
        const programs: NativeDensityProgram[] = [];
        const veinSetups: VeinSetup[] = [];
        let verdictCell: { xz: number; y: number } | undefined;
        for (let index = 0; index < program.oreVeins.length; index++) {
            const rule = program.oreVeins[index]!;
            const density = randomState.nativeProgram(rule.density);
            const richness = randomState.nativeProgram(rule.richness);
            const gap = randomState.nativeProgram(rule.fillerGap);
            if (density === undefined || richness === undefined || gap === undefined) return undefined;
            programs.push(density, richness, gap);
            const cell = randomState.interpolationCellSizeOf(rule.density);
            const cellBound =
                cell === undefined ? undefined : { density: randomState.boundSampler(rule.density), cell };
            verdictCell ??= cellBound?.cell;
            // Verdicts share one cell layout; a vein whose cell differs samples every block.
            const hasVerdicts =
                cellBound !== undefined && cellBound.cell.xz === verdictCell?.xz && cellBound.cell.y === verdictCell.y;
            veinSetups.push({ cellBound: hasVerdicts ? cellBound : undefined });
            const record = veins.subarray(index * veinDoubles, (index + 1) * veinDoubles);
            record[0] = density.nativeHandle;
            record[1] = richness.nativeHandle;
            record[2] = gap.nativeHandle;
            record[3] = rule.rawOreChance;
            record[4] = stateIndex(rule.oreBlock);
            record[5] = stateIndex(rule.rawOreBlock);
            record[6] = stateIndex(rule.fillerBlock);
            record.set(veinLanes!, 7);
            record[11] = hasVerdicts ? 1 : 0;
        }

        const { settings } = randomState;
        const placeholder = settings.materialRulePlacesSolid === true ? settings.defaultBlock : undefined;
        const emptyState = placeholder === undefined ? undefined : stateIndex(AIR);
        const unsignedSeed = BigInt.asUintN(64, zoomSeed);
        const surface = library.createSurface({
            ops: program.ops,
            conditions,
            biomeSets: Uint32Array.from(biomeSets),
            biomeWords,
            veins,
            programs,
            stateCount: names.length,
            ...(emptyState === undefined ? {} : { emptyState }),
            floorIsOpening: settings.materialRulePlacesSolid !== true,
            zoomSeed: [Number(unsignedSeed >> 32n), Number(unsignedSeed & 0xffffffffn)]
        });
        return new NativeSurfacePass(surface, names, biomeIds, otherBiome, veinSetups, verdictCell, placeholder);
    }

    /**
     * Runs the pass over one chunk whose {@link columns} are filled, writing into its blocks.
     * @param topY - The highest starting height or badlands pillar of any column.
     * @param blocks - The chunk's storage.
     * @param biomeColumns - The biome cells the C's jittered lookup picks among.
     * @returns The blocks left to the caller. The next run reuses the record buffer.
     */
    public run(
        chunkX: number,
        chunkZ: number,
        minY: number,
        height: number,
        topY: number,
        blocks: SurfaceBlocks,
        biomeColumns: BiomeColumns,
        sampleContext: SampleContext
    ): HandedBlocks {
        const frame = this.frame;
        frame[0] = chunkX;
        frame[1] = chunkZ;
        frame[2] = minY;
        frame[3] = height;

        // Every cell a block's lookup can pick: the parent cells of x and z shifted by two, one more
        // each. Nothing stands above the highest block, so the cells end there too.
        const maxY = minY + height - 1;
        const quartX = (chunkX * 16 - 2) >> 2;
        const quartY = (minY - 2) >> 2;
        const quartZ = (chunkZ * 16 - 2) >> 2;
        const sizeXz = ((chunkX * 16 + 13) >> 2) + 1 - quartX + 1;
        const highestY = Math.max(minY, Math.min(maxY, topY));
        const sizeY = ((highestY - 2) >> 2) + 1 - quartY + 1;
        frame[4] = quartX;
        frame[5] = quartY;
        frame[6] = quartZ;
        frame[7] = sizeXz;
        frame[8] = sizeY;
        frame[9] = sizeXz;
        const biomeInts = sizeXz * sizeXz * sizeY * NativeSurfaceLayout.biomeFields;
        if (this.biomes.length < biomeInts) this.biomes = new Int32Array(biomeInts);
        const starts = biomeColumns.columnsAround(chunkX, chunkZ);
        // Read after the columns, since resolving one can name a biome for the first time.
        const programIds = Int32Array.from(biomeColumns.names, (biome) => this.biomeIds.get(biome) ?? this.otherBiome);
        const { ids, bottom } = biomeColumns;
        const biomes = this.biomes;
        let index = 0;
        for (let column = 0; column < starts.length; column++) {
            const start = starts[column]! + quartY - bottom;
            let previous = -1;
            let low = 0;
            for (let y = 0; y < sizeY; y++) {
                const biome = programIds[ids[start + y]!]!;
                if (biome !== previous) low = y;
                previous = biome;
                biomes[index++] = biome;
                biomes[index++] = low;
            }
        }

        const cell = this.verdictCell;
        if (cell !== undefined) {
            const cellX = floorDiv(chunkX * 16, cell.xz);
            const cellY = floorDiv(minY, cell.y);
            const cellZ = floorDiv(chunkZ * 16, cell.xz);
            const cellsXz = floorDiv(chunkX * 16 + 15, cell.xz) - cellX + 1;
            const cellsY = floorDiv(maxY, cell.y) - cellY + 1;
            frame[10] = cellX;
            frame[11] = cellY;
            frame[12] = cellZ;
            frame[13] = cellsXz;
            frame[14] = cellsY;
            frame[15] = cellsXz;
            frame[16] = cell.xz;
            frame[17] = cell.y;
            const cells = cellsXz * cellsXz * cellsY;
            if (this.verdicts.length < cells * this.veins.length)
                this.verdicts = new Uint8Array(cells * this.veins.length);
            const verdicts = this.verdicts;
            this.veins.forEach((vein, veinIndex) => {
                const bound = vein.cellBound;
                if (bound === undefined) return;
                let at = veinIndex * cells;
                for (let x = 0; x < cellsXz; x++) {
                    for (let z = 0; z < cellsXz; z++) {
                        for (let y = 0; y < cellsY; y++) {
                            verdicts[at++] = isBarrenVeinCell(bound, sampleContext, cellX + x, cellY + y, cellZ + z)
                                ? NativeSurfaceLayout.barren
                                : 0;
                        }
                    }
                }
            });
        }

        const inUse = blocks.states();
        const nextSlot = inUse.length;
        const categories = Uint8Array.from(inUse, (state) => this.categoryOf(state));
        const { names, states } = this;
        for (let state = 0; state < names.length; state++) {
            states[state * 2] = blocks.slotOf(names[state]!) ?? -1;
            states[state * 2 + 1] = blocks.replacesSolid(names[state]!) ? 1 : 0;
        }
        frame[18] = nextSlot;
        frame[19] = highestY;

        if (this.spans.length < height * NativeSurfaceLayout.spanFields) {
            this.spans = new Int32Array(height * NativeSurfaceLayout.spanFields);
            this.handed = new Int32Array(256 * height * NativeSurfaceLayout.handedFields);
        }
        const count = this.surface.chunk(
            frame,
            this.columns,
            blocks.slots,
            categories,
            states,
            biomes,
            this.verdicts,
            this.spans,
            this.handed
        );

        // The states the C gave a slot to, which the chunk has to number the same way.
        const added: string[] = [];
        for (let state = 0; state < names.length; state++) {
            const slot = states[state * 2]!;
            if (slot >= nextSlot) added[slot - nextSlot] = names[state]!;
        }
        for (const state of added) blocks.addState(state);
        return { records: this.handed, count, names };
    }

    private categoryOf(state: string): number {
        if (state === AIR) return NativeSurfaceCategory.air;
        if (state === WATER || state === LAVA) return NativeSurfaceCategory.fluid;
        return state === this.placeholder ? NativeSurfaceCategory.placeholder : NativeSurfaceCategory.solid;
    }
}
