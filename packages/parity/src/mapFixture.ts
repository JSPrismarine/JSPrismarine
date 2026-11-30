/** A map held over a patch of grass, which the gameplay and item suites both tick. */
import { BlockRuntimeIds } from '@jsprismarine/prismarine/block/state/BlockRuntimeIds';
import Chunk from '@jsprismarine/prismarine/world/chunk/Chunk';
import { Dimensions } from '@jsprismarine/prismarine/world/DimensionType';
import { MapCarriers } from '@jsprismarine/prismarine/world/mapCarriers';
import { updateMapAround } from '@jsprismarine/prismarine/world/mapRender';
import { mapTerrainOf } from '@jsprismarine/prismarine/world/mapTerrain';
import { blankSavedMap } from '@jsprismarine/prismarine/world/savedMap';

/**
 * A blank map held at (8.5, 8.5) for sixteen ticks over one loaded chunk of grass at y 64, as the
 * server's player tick drives it: its pixels and its markers afterwards.
 */
export const heldMapOverGrass = () => {
    const chunk = new Chunk(0, 0);
    const grass = BlockRuntimeIds.getByName('minecraft:grass_block');
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) chunk.setBlockRuntimeId(x, 64, z, grass);
    const terrain = mapTerrainOf({
        getLoadedChunk: (chunkX, chunkZ) => (chunkX === 0 && chunkZ === 0 ? chunk : null),
        getDimension: () => Dimensions.Overworld
    });
    const map = blankSavedMap({ dimension: 'minecraft:overworld', x: 8, z: 8, scale: 0 });
    const carriers = new MapCarriers(map);
    const holder = {
        name: 'Steve',
        isRemoved: () => false,
        carries: () => true,
        dimension: () => 'minecraft:overworld',
        position: () => ({ x: 8.5, z: 8.5, yaw: 0, gameTime: 0 }),
        hidesFromMaps: () => false
    };
    for (let tick = 0; tick < 16; tick++) {
        carriers.tickCarriedBy(holder);
        updateMapAround(map, { x: 8.5, z: 8.5, step: carriers.nextStep(holder) }, terrain, carriers.paint);
    }
    return { colors: map.colors ?? new Uint8Array(), decorations: carriers.decorations() };
};
