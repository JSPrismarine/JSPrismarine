import { RandomTickSections } from '@jsprismarine/engine-systems';

import { BlockStateSchemas } from '../block/state/BlockStateSchema';
import BlockStorage from './chunk/BlockStorage';
import type Chunk from './chunk/Chunk';
import type { WorldSystems } from './WorldSystems';

/** The chunks one tick's random ticks visit, in order, and the sections each of them draws from. */
export class RandomTickChunks {
    /** The sections of every chunk, in the order they are drawn from. */
    public readonly sections = new RandomTickSections();
    /** Each chunk's x. */
    public readonly x: number[] = [];
    /** Each chunk's z. */
    public readonly z: number[] = [];
    /**
     * The position after each chunk's last section in {@link sections}. Its first one follows the
     * chunk before, and a chunk without any is visited too, for its precipitation.
     */
    public readonly ends: number[] = [];

    /** How many chunks there are. */
    public get length(): number {
        return this.ends.length;
    }

    /** Adds a chunk after the others, whose sections are the ones added since the last chunk. */
    public add(x: number, z: number): void {
        this.x.push(x);
        this.z.push(z);
        this.ends.push(this.sections.length);
    }
}

/**
 * Keeps the {@link RandomTickChunks} of a world from one tick to the next.
 *
 * Every simulated chunk is visited each tick, and between two ticks almost nothing about them
 * changes. So the list is made again only when something it was made from did, which is the
 * simulated chunks, the light of one of them, the block schemas or a section that took no random
 * ticks and now does, and then a chunk that stayed is copied over from the last list. Which
 * blocks of a section take random ticks is not part of the list. It holds the sections' live
 * masks, which every block write keeps right.
 */
export class RandomTickChunkList {
    private listed = new RandomTickChunks();
    /** The chunks in {@link listed}, by their position there. */
    private chunks: readonly Chunk[] = [];
    /** The simulated chunks left out of {@link listed}, whose light was still coming in. */
    private waiting: readonly Chunk[] = [];
    private simulated: readonly Chunk[] | undefined;
    private lightReadyRevision = -1;
    private schemaRevision = -1;
    private sectionEpoch = -1;

    /**
     * The chunks to visit now, in the order they are simulated in.
     *
     * Java ticks a chunk only once its light is done, so one whose light is not is left out: a
     * random tick in it would have its light reads finish that light inside the tick.
     * @param simulated - The simulated chunks, the same array for as long as none came or went.
     * @param systems - The systems that light them.
     */
    public update(
        simulated: readonly Chunk[],
        systems: Pick<WorldSystems, 'isLightReady' | 'getLightReadyRevision'>
    ): RandomTickChunks {
        const lightReadyRevision = systems.getLightReadyRevision();
        const schemaRevision = BlockStateSchemas.getRevision();
        const sectionEpoch = BlockStorage.randomTickEpoch;
        const sameLight = lightReadyRevision === this.lightReadyRevision;
        const sameSections = schemaRevision === this.schemaRevision && sectionEpoch === this.sectionEpoch;
        if (
            simulated === this.simulated &&
            sameLight &&
            sameSections &&
            !this.waiting.some((chunk) => systems.isLightReady(chunk.getX(), chunk.getZ()))
        )
            return this.listed;

        const last = this.listed;
        const listed = new RandomTickChunks();
        const chunks: Chunk[] = [];
        const waiting: Chunk[] = [];
        // Chunks keep their order as others come and go, so the last list is walked alongside. A
        // chunk that moved up in the order is not found again, and is asked like a new one.
        let next = 0;
        for (const chunk of simulated) {
            const at = this.chunks[next] === chunk ? next : this.chunks.indexOf(chunk, next);
            const stayed = at !== -1;
            if (stayed) next = at + 1;

            const x = stayed ? last.x[at]! : chunk.getX();
            const z = stayed ? last.z[at]! : chunk.getZ();
            if (!(stayed && sameLight) && !systems.isLightReady(x, z)) {
                waiting.push(chunk);
                continue;
            }

            if (stayed && sameSections) {
                listed.sections.addRange(last.sections, at === 0 ? 0 : last.ends[at - 1]!, last.ends[at]!);
            } else {
                const sections = chunk.getRandomTickSections();
                listed.sections.addRange(sections, 0, sections.length);
            }
            listed.add(x, z);
            chunks.push(chunk);
        }

        this.listed = listed;
        this.chunks = chunks;
        this.waiting = waiting;
        this.simulated = simulated;
        this.lightReadyRevision = lightReadyRevision;
        this.schemaRevision = schemaRevision;
        this.sectionEpoch = sectionEpoch;
        return listed;
    }
}
