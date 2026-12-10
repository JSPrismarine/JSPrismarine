import type { WorldActions } from '@jsprismarine/block-behaviors';
import { vanillaItemDefinitions } from '@jsprismarine/items';

import type { Block } from '../block/Block';
import type { BlockEntity } from '../blockentity/BlockEntity';
import { definitionOf, definitionsOf } from '../content/ContentOptions';
import { buildServerContent } from '../content/ServerContent';
import type { ServerContent } from '../content/ServerContent';
import { fixtureBlockPalette } from '../content/testing';
import { BEACON_PAYMENT_ITEMS, beaconEffectsOf } from '../world/beacon';
import type { BeaconEffects } from '../world/beacon';
import type { World } from '../world/World';
import { stub } from './stub.test.helper';

/** The items vanilla's `minecraft:beacon_payment_items` tag lists. */
const PAYMENT_ITEMS = [
    'minecraft:netherite_ingot',
    'minecraft:emerald',
    'minecraft:diamond',
    'minecraft:gold_ingot',
    'minecraft:iron_ingot'
];

/** Content with the vanilla items and the one tag a beacon's payment slot reads. */
export const beaconContent = (): ServerContent =>
    buildServerContent({
        load: () => ({
            definitions: definitionsOf({
                tags: new Map([
                    [
                        `item/${BEACON_PAYMENT_ITEMS}`,
                        definitionOf('tags', `item/${BEACON_PAYMENT_ITEMS}`, { values: PAYMENT_ITEMS })
                    ]
                ])
            }),
            diagnostics: []
        }),
        blockPalette: fixtureBlockPalette(),
        itemDefinitions: vanillaItemDefinitions()
    });

/** Where {@link beaconWorld} stands its beacon. */
export const BEACON_AT = { x: 0, y: 64, z: 0 };

/**
 * A world holding a beacon at {@link BEACON_AT} on a pyramid of iron blocks, with open sky above
 * it: the little of a world a beacon reads and writes, what it wrote, and the content's block
 * world that counts the pyramid.
 * @param layers - The pyramid's full layers.
 */
export const beaconWorld = (layers: number) => {
    const entities = new Map<string, BlockEntity>();
    const sounds: string[] = [];
    const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
    const nameAt = (x: number, y: number, z: number): string => {
        const layer = BEACON_AT.y - y;
        if (layer < 1) return 'minecraft:air';
        const inside = layer <= layers && Math.abs(x - BEACON_AT.x) <= layer && Math.abs(z - BEACON_AT.z) <= layer;
        return inside ? 'minecraft:iron_block' : 'minecraft:stone';
    };
    // A host that answers no tags, so the pyramid counts vanilla's base blocks.
    const pyramid = stub<WorldActions>({
        getBlock: (position) => ({
            identifier: nameAt(position.x, position.y, position.z),
            states: {},
            position,
            dimension: 'minecraft:overworld'
        })
    });
    const world = stub<World>({
        // The beacon itself, at the top of its pyramid, which a screen open on it checks is still there.
        loadedBlockAt: (x, y, z) => ({
            name: x === BEACON_AT.x && y === BEACON_AT.y && z === BEACON_AT.z ? 'minecraft:beacon' : nameAt(x, y, z),
            states: {}
        }),
        loadedBlock: (x, y, z) => {
            const name = nameAt(x, y, z);
            return stub<Block>({ getName: () => name, getLightFilter: () => (name === 'minecraft:air' ? 0 : 15) });
        },
        getLevel: () => stub<ReturnType<World['getLevel']>>({ name: 'test' }),
        getDimension: () =>
            stub<ReturnType<World['getDimension']>>({ name: 'minecraft:overworld', minY: -64, height: 384 }),
        getLoadedChunk: () =>
            stub<NonNullable<ReturnType<World['getLoadedChunk']>>>({
                getBlockEntity: (x, y, z) => entities.get(key(x, y, z)) ?? null,
                setBlockEntity: (entity) => {
                    const at = entity.getPosition();
                    entities.set(key(at.getX(), at.getY(), at.getZ()), entity);
                }
            }),
        blockEntityChanged: () => {},
        playNamedSound: (_x, _y, _z, sound) => void sounds.push(sound)
    });
    /** The effects the beacon's block entity keeps. */
    const stored = (): BeaconEffects =>
        beaconEffectsOf(entities.get(key(BEACON_AT.x, BEACON_AT.y, BEACON_AT.z))?.toNBT());
    return { world, stored, sounds, blockWorld: { at: () => pyramid } };
};
