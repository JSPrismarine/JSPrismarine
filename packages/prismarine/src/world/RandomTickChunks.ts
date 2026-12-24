import { RandomTickSections } from '@jsprismarine/engine-systems';

import { BlockStateSchemas } from '../block/state/BlockStateSchema';
import BlockStorage from './chunk/BlockStorage';
import type Chunk from './chunk/Chunk';
import type { ReadonlySubChunk } from './chunk/SubChunk';
import type { WorldSystems } from './WorldSystems';

/** The chunks one tick's random ticks visit, in order, and the sections each of them draws from. */
export class RandomTickChunks {
    /** The sections of every chunk, in the order they are drawn from. */
    public readonly sections = new RandomTickSections();
    /** Each chunk's x. */
    public readonly x: number[] = [];
    /** Each chunk's z. */
    public readonly z: number[] = [];
    /** Whether still water could freeze in each chunk, so that its precipitation has to look. */
    public readonly freezes: boolean[] = [];
    /**
     * How many of {@link sections} are each chunk's. They follow those of the chunk before it, and
     * a chunk without any is visited too, for its precipitation.
     */
    public readonly counts: number[] = [];

    /** How many chunks there are. */
    public get length(): number {
        return this.counts.length;
    }

    /** Adds a chunk after the others, with the sections it draws from. Its water could freeze. */
    public add(x: number, z: number, sections: RandomTickSections): void {
        this.insert(this.length, this.sections.length, x, z, sections, true);
    }

    /**
     * Adds a chunk before the one at a position.
     * @param at - The position.
     * @param section - How many sections the chunks before it have.
     * @param x - The chunk's x.
     * @param z - The chunk's z.
     * @param sections - The sections it draws from.
     * @param freezes - Whether still water could freeze in it.
     */
    public insert(
        at: number,
        section: number,
        x: number,
        z: number,
        sections: RandomTickSections,
        freezes: boolean
    ): void {
        this.x.splice(at, 0, x);
        this.z.splice(at, 0, z);
        this.freezes.splice(at, 0, freezes);
        this.counts.splice(at, 0, sections.length);
        this.sections.splice(section, 0, sections);
    }

    /**
     * Takes a run of chunks out, with their sections.
     * @param at - The position of the first one.
     * @param count - How many there are.
     * @param section - How many sections the chunks before them have.
     * @returns How many sections went with them.
     */
    public remove(at: number, count: number, section: number): number {
        this.x.splice(at, count);
        this.z.splice(at, count);
        this.freezes.splice(at, count);
        const sections = this.counts.splice(at, count).reduce((sum, own) => sum + own, 0);
        this.sections.splice(section, sections);
        return sections;
    }
}

/**
 * Keeps the {@link RandomTickChunks} of a world from one tick to the next.
 *
 * Every simulated chunk is visited each tick, and between two ticks almost nothing about them
 * changes. So the list stays as it is until something it was made from changes, and then a chunk
 * that came, left, or got or lost its light goes in or out where it stands. All of them are listed
 * again for new block schemas, for a section that took no random ticks and now does and for a
 * change of a chunk's biomes. Which blocks of a section take random ticks is not part of the
 * list. It holds the sections' live masks, which every block write keeps right.
 */
export class RandomTickChunkList {
    private readonly listed = new RandomTickChunks();
    /** The chunks in {@link listed}, by their position there. */
    private readonly chunks: Chunk[] = [];
    /** The sub chunk of each section in {@link listed}, by its position there. */
    private readonly subChunks: (ReadonlySubChunk | null)[] = [];
    /** The simulated chunks left out of {@link listed}, whose light was still coming in. */
    private waiting: readonly Chunk[] = [];
    private simulated: readonly Chunk[] | undefined;
    private lightReadyRevision = -1;
    private schemaRevision = -1;
    private sectionEpoch = -1;

    /**
     * @param freezes - Whether still water could freeze in a chunk, by its biomes. The list keeps
     *   the answer for as long as the chunk stays in it as it is.
     */
    public constructor(private readonly freezes: (chunk: Chunk) => boolean) {}

    /**
     * The chunks to visit now, in the order they are simulated in.
     *
     * Java ticks a chunk only once its light is done, so one whose light is not is left out: a
     * random tick in it would have its light reads finish that light inside the tick.
     * @param simulated - The simulated chunks, the same array for as long as none came or went.
     * @param systems - The systems that light them.
     * @returns The list, the same object each time, which the next call changes.
     */
    public update(
        simulated: readonly Chunk[],
        systems: Pick<WorldSystems, 'isLightReady' | 'getLightReadyRevision'>
    ): RandomTickChunks {
        const { listed, chunks } = this;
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
            return listed;

        // The epoch does not say which chunk's sections changed.
        if (!sameSections) this.remove(0, chunks.length, 0);

        const waiting: Chunk[] = [];
        let at = 0;
        let section = 0;
        for (const chunk of simulated) {
            // Chunks keep their order as others come and go, so the list is walked alongside, and
            // those between two that stay go out of it. A chunk that moved up in the order is not
            // found again, and is asked like a new one.
            const found = chunks[at] === chunk ? at : chunks.indexOf(chunk, at);
            const stayed = found !== -1;
            if (found > at) this.remove(at, found - at, section);

            const x = stayed ? listed.x[at]! : chunk.getX();
            const z = stayed ? listed.z[at]! : chunk.getZ();
            if (!(stayed && sameLight) && !systems.isLightReady(x, z)) {
                // One that was listed is not walked past, and goes like those that left.
                waiting.push(chunk);
                continue;
            }

            if (!stayed) this.insert(at, section, chunk);
            section += listed.counts[at]!;
            at++;
        }
        this.remove(at, chunks.length - at, section);

        this.waiting = waiting;
        this.simulated = simulated;
        this.lightReadyRevision = lightReadyRevision;
        this.schemaRevision = schemaRevision;
        this.sectionEpoch = sectionEpoch;
        return listed;
    }

    /**
     * Whether a section or the biomes of a listed chunk changed after the last {@link update} in a
     * way that makes the next one list the chunks again.
     */
    public get outdated(): boolean {
        return BlockStorage.randomTickEpoch !== this.sectionEpoch;
    }

    /**
     * The sub chunk of a section in the list, for a random tick that landed on one of its blocks.
     * A chunk keeps its sub chunks for as long as it stays in memory.
     * @param sections - The sections the tick draws from.
     * @param section - The section's position there.
     * @returns Its sub chunk, or null where the sections are not the ones of this list.
     */
    public subChunkOf(sections: RandomTickSections, section: number): ReadonlySubChunk | null {
        return sections === this.listed.sections ? (this.subChunks[section] ?? null) : null;
    }

    /** Puts a chunk into the list; see {@link RandomTickChunks.insert}. */
    private insert(at: number, section: number, chunk: Chunk): void {
        const sections = chunk.getRandomTickSections();
        const subChunks = sections.slots.map((_slot, own) => chunk.getSubChunk(sections.corners[own * 3 + 1]! >> 4));
        this.chunks.splice(at, 0, chunk);
        this.subChunks.splice(section, 0, ...subChunks);
        this.listed.insert(at, section, chunk.getX(), chunk.getZ(), sections, this.freezes(chunk));
    }

    /** Takes a run of chunks out of the list; see {@link RandomTickChunks.remove}. */
    private remove(at: number, count: number, section: number): void {
        this.chunks.splice(at, count);
        this.subChunks.splice(section, this.listed.remove(at, count, section));
    }
}
