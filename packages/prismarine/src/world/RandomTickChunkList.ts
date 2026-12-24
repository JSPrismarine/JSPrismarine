import { BlockStateSchemas } from '../block/state/BlockStateSchema';
import BlockStorage from './chunk/BlockStorage';
import type Chunk from './chunk/Chunk';
import type { RandomTickChunk, WorldSystems } from './WorldSystems';

/**
 * The chunks a random tick visits, with the sections it draws from, kept from one tick to the next.
 *
 * Every simulated chunk is visited each tick, and between two ticks almost nothing about them
 * changes, so the list is made again only when something it was made from did: the simulated
 * chunks, the light of one of them, the block schemas, or a section that took no random ticks and
 * now does. Which blocks of a section take one is not part of the list. Its entries hold the
 * sections' live masks, which every block write keeps right.
 */
export class RandomTickChunkList {
    private listed: readonly RandomTickChunk[] = [];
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
    ): readonly RandomTickChunk[] {
        const lightReadyRevision = systems.getLightReadyRevision();
        const schemaRevision = BlockStateSchemas.getRevision();
        const sectionEpoch = BlockStorage.randomTickEpoch;
        const isReady = (chunk: Chunk): boolean => systems.isLightReady(chunk.getX(), chunk.getZ());
        if (
            simulated === this.simulated &&
            lightReadyRevision === this.lightReadyRevision &&
            schemaRevision === this.schemaRevision &&
            sectionEpoch === this.sectionEpoch &&
            !this.waiting.some(isReady)
        )
            return this.listed;

        const listed: RandomTickChunk[] = [];
        const waiting: Chunk[] = [];
        for (const chunk of simulated) {
            if (isReady(chunk))
                listed.push({ x: chunk.getX(), z: chunk.getZ(), sections: chunk.getRandomTickSections() });
            else waiting.push(chunk);
        }

        this.listed = listed;
        this.waiting = waiting;
        this.simulated = simulated;
        this.lightReadyRevision = lightReadyRevision;
        this.schemaRevision = schemaRevision;
        this.sectionEpoch = sectionEpoch;
        return listed;
    }
}
