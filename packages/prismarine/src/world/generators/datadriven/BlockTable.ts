import type { BlockNumbers, BlockOracle, BlockState, HeightmapType } from '@jsprismarine/features';
import { bedrockBlockStateToJava } from '@jsprismarine/mapping';
import type { BedrockBlockState } from '@jsprismarine/structures';

import type { RegionBlock } from './GenerationRegion';
import { paletteKeyOf } from './GenerationRegion';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

const AIR: BlockState = { name: 'minecraft:air', properties: {} };

/** One more than the highest number a table gives out, which leaves a 16-bit cell a value for "no block". */
const MAX_BLOCKS = 0xffff;

/**
 * How many state objects a table remembers the number of. Most writes hand over one of the few
 * hundred objects the feature documents hold. The rest build a state per block, and forgetting
 * them all now and then keeps those from piling up.
 */
const REMEMBERED_OBJECTS = 4096;

/** Set in a block's facts when it is one of Java's three air blocks. */
const IS_AIR = 1;

/** Which blocks a heightmap counts as its surface, and the two bits of a block's facts that say so. */
export interface HeightmapTest {
    /** Counts the live heightmaps from zero, for a caller that keeps an array of them. */
    readonly index: number;
    /** Set once the oracle was asked. */
    readonly asked: number;
    /** Set when the answer was yes. */
    readonly counts: number;
    readonly matches: (blocks: BlockOracle, state: BlockState) => boolean;
}

const heightmapTest = (index: number, matches: HeightmapTest['matches']): HeightmapTest => ({
    index,
    asked: 2 << (index * 2),
    counts: 4 << (index * 2),
    matches
});

const worldSurface = heightmapTest(0, (blocks, state) => !blocks.isAir(state));
const oceanFloor = heightmapTest(1, (blocks, state) => blocks.isSolid(state));

/** The test behind each heightmap. A worldgen heightmap asks what its live twin asks. */
export const HEIGHTMAP_TESTS: Readonly<Record<HeightmapType, HeightmapTest>> = {
    WORLD_SURFACE_WG: worldSurface,
    WORLD_SURFACE: worldSurface,
    OCEAN_FLOOR_WG: oceanFloor,
    OCEAN_FLOOR: oceanFloor,
    MOTION_BLOCKING: heightmapTest(2, (blocks, state) => blocks.isSolid(state) || blocks.fluid(state) !== 'empty'),
    MOTION_BLOCKING_NO_LEAVES: heightmapTest(
        3,
        (blocks, state) =>
            (blocks.isSolid(state) || blocks.fluid(state) !== 'empty') && !blocks.hasTag(state, 'minecraft:leaves')
    )
};

/**
 * Every distinct block a pipeline's feature passes have met, each under one number.
 *
 * A terrain tile names its blocks by slot in a palette of its own, so stone is slot 1 in one tile
 * and slot 3 in the next. With one numbering for all of them, a pass reads, compares and writes
 * blocks as small integers, and what is worked out about a block once holds for every later pass.
 *
 * Nothing is ever removed or renumbered. The blocks are those the terrain, the feature documents
 * and the structure templates name, a few hundred in a vanilla world.
 */
export class BlockTable implements BlockNumbers {
    /** The block each number stands for. Number 0 is plain air. */
    public readonly blocks: RegionBlock[] = [{ java: AIR }];
    /** Each block's Java state, which is what the rest of generation reads it back as. */
    private readonly states: BlockState[] = [AIR];

    private readonly numbers = new Map<string, number>([[paletteKeyOf({ java: AIR }), 0]]);
    private readonly numbersByState = new Map<BlockState, number>();
    private readonly numbersByBedrockState = new Map<BedrockBlockState, number>();
    /** {@link IS_AIR} and each {@link HeightmapTest}'s two bits, by block number. */
    private readonly facts = new Uint16Array(MAX_BLOCKS);

    public constructor(private readonly oracle: BlockOracle) {
        if (oracle.isAir(AIR)) this.facts[0] = IS_AIR;
    }

    /** The number of a tile's palette entry. Any entry whose Java state is plain air is number 0. */
    public numberOfBlock(block: RegionBlock): number {
        return block.java.name === AIR.name ? 0 : this.add(paletteKeyOf(block), block);
    }

    /** The number of a Java state. */
    public numberOf(state: BlockState): number {
        let number = this.numbersByState.get(state);
        if (number === undefined) {
            const block = { java: state };
            number = this.add(paletteKeyOf(block), block);
            if (this.numbersByState.size >= REMEMBERED_OBJECTS) this.numbersByState.clear();
            this.numbersByState.set(state, number);
        }
        return number;
    }

    /**
     * The number of a Bedrock state, which a structure template places.
     *
     * Never the number of the Java state it stands for: only the Bedrock one reaches the chunk
     * without a mapping lookup.
     */
    public numberOfBedrock(state: BedrockBlockState): number {
        let number = this.numbersByBedrockState.get(state);
        if (number === undefined) {
            number = this.addBedrock(state);
            if (this.numbersByBedrockState.size >= REMEMBERED_OBJECTS) this.numbersByBedrockState.clear();
            this.numbersByBedrockState.set(state, number);
        }
        return number;
    }

    /** The Java state a number stands for. */
    public stateOf(number: number): BlockState {
        return this.states[number]!;
    }

    /** Whether a block is air, cave air or void air. */
    public isAir(number: number): boolean {
        return (this.facts[number]! & IS_AIR) !== 0;
    }

    /** Whether a heightmap counts a block, asking the oracle the first time the block comes up. */
    public matches(test: HeightmapTest, number: number): boolean {
        const facts = this.facts[number]!;
        if ((facts & test.asked) !== 0) return (facts & test.counts) !== 0;

        const counts = test.matches(this.oracle, this.states[number]!);
        this.facts[number] = facts | test.asked | (counts ? test.counts : 0);
        return counts;
    }

    private addBedrock(state: BedrockBlockState): number {
        const key = paletteKeyOf({ java: AIR, bedrock: state });
        const known = this.numbers.get(key);
        if (known !== undefined) return known;

        // Everything that reads the block back speaks Java: a later structure piece's rule tests
        // the block it lands on, a feature its ground. A template's block therefore carries the
        // Java state it stands for, and only a Bedrock-only block keeps its own name.
        const java = bedrockBlockStateToJava(state.name, state.states);
        return this.add(key, {
            java:
                java.kind === 'mapped'
                    ? { name: java.java.name, properties: { ...java.java.properties } }
                    : { name: state.name, properties: {} },
            bedrock: state
        });
    }

    private add(key: string, block: RegionBlock): number {
        const known = this.numbers.get(key);
        if (known !== undefined) return known;

        const number = this.blocks.length;
        if (number >= MAX_BLOCKS) throw new PrismarineGenerationErrors.RegionPaletteFull();
        this.blocks.push(block);
        this.states.push(block.java);
        this.numbers.set(key, number);
        if (this.oracle.isAir(block.java)) this.facts[number] = IS_AIR;
        return number;
    }
}
