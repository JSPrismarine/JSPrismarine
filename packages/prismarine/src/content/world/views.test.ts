import { deserialize, serialize } from 'node:v8';

import type { Definitions } from '@jsprismarine/packs';
import { describe, expect, it } from 'vitest';

import { createContentBlockGroup } from '../../block/contentAdapter';
import { createItemActorPort } from '../../item/actorPort';
import { createContentItemGroup } from '../../item/contentAdapter';

import { buildServerContent } from '../ServerContent';
import { fixtureContentOptions } from '../testing';
import type { ContentBlock, ContentPosition, ServerWorldAdapter, ServerWorldSource } from './adapter';
import { singleDimension } from './adapter';
import { NotWiredError } from './notWired';
import { createRebindableServerWorldSource } from './sourceBinding';
import { unwiredWorld } from './unwired';
import { contentWorldViews } from './views';

/** The block the stub world holds at every position, and the one it reports loaded. */
const LIT_LAMP: ContentBlock = { identifier: 'minecraft:redstone_lamp', states: { lit: true } };

/**
 * A world backed by one block, one entity and a fixed clock.
 *
 * It implements the six required groups and none of the five optional ones,
 * which is the state the following subsystems start from: every projection
 * the core can answer works, and every member that needs a group nobody has
 * supplied throws.
 */
const stubWorld = (
    dimension = 'minecraft:nether'
): { adapter: ServerWorldAdapter; writes: ContentPosition[]; sounds: string[] } => {
    const writes: ContentPosition[] = [];
    const sounds: string[] = [];

    const adapter: ServerWorldAdapter = {
        level: {
            dimension,
            minY: 0,
            maxY: 128,
            hasSkyLight: false,
            seaLevel: 32,
            seed: 7n,
            gameTime: () => 1200,
            dayTime: () => 6000,
            difficulty: () => 'hard',
            weather: () => 'rain',
            isRainingAt: () => false,
            spawnPosition: () => ({ x: 0, y: 64, z: 0 }),
            gameRule: () => undefined
        },
        blocks: {
            get: () => LIT_LAMP,
            set: (at) => void writes.push(at),
            notifyNeighbors: () => {},
            data: () => ({ analogOutput: 9 }),
            setData: () => {},
            light: () => 11,
            power: () => 4,
            isLoaded: () => true,
            surfaceY: () => 70,
            biome: () => 'minecraft:plains',
            biomeTags: () => ['minecraft:is_overworld']
        },
        entities: {
            at: () => [{ id: 3, identifier: 'minecraft:cow', position: { x: 1, y: 2, z: 3 } }],
            near: () => [],
            players: () => [{ id: 1, identifier: 'minecraft:player', position: { x: 0, y: 64, z: 0 } }],
            spawn: () => 42,
            remove: () => {},
            drop: () => {},
            countOfType: () => 2
        },
        effects: {
            playSound: (_at, sound) => void sounds.push(sound),
            spawnParticle: () => {},
            emitGameEvent: () => {}
        },
        ticks: { schedule: () => {}, isScheduled: () => false, runsThisTick: () => false },
        random: { nextFloat: () => 0.5, nextInt: (bound) => bound - 1 }
    };

    return { adapter, writes, sounds };
};

const contentFor = (adapter: ServerWorldAdapter) =>
    buildServerContent(fixtureContentOptions({ world: singleDimension(adapter) }));

describe('the content world views', () => {
    it('keeps item queries and coordinate effects in the initiating dimension', () => {
        const overworld = stubWorld('minecraft:overworld');
        const nether = stubWorld('minecraft:nether');
        const content = contentFor(overworld.adapter);
        const makeDimension = (stub: ReturnType<typeof stubWorld>) => {
            let block: ContentBlock = { identifier: 'minecraft:air', states: {} };
            const blocks = createContentBlockGroup({
                storage: {
                    at: () => block,
                    write: (at, value) => {
                        block = value;
                        stub.writes.push(at);
                    }
                },
                blockEntities: { at: () => undefined, put: () => undefined },
                content: () => content
            });
            const actors = createItemActorPort({
                world: () => undefined,
                entities: stub.adapter.entities,
                level: stub.adapter.level
            });
            const adapter: ServerWorldAdapter = {
                ...stub.adapter,
                blocks: { ...stub.adapter.blocks, ...blocks },
                items: createContentItemGroup({ ...stub.adapter, blocks, actors, content: () => content })
            };
            return { adapter, actors };
        };
        const main = makeDimension(overworld);
        const other = makeDimension(nether);
        const source: ServerWorldSource = {
            at: (dimension) => {
                if (dimension === 'minecraft:overworld') return main.adapter;
                if (dimension === 'minecraft:nether') return other.adapter;
                throw new Error(`Unknown dimension ${dimension}`);
            }
        };
        const actions = contentWorldViews(source, () => content).itemActions;
        const player = { identifier: 'minecraft:player', runtimeId: 1 };
        const position = { x: 1, y: 64, z: 1 };

        other.actors.duringInteraction(player, undefined, () => {
            expect(actions.environment().dimension).toBe('minecraft:nether');
            expect(actions.blockAt(position)?.identifier).toBe('minecraft:air');
            actions.perform({ kind: 'ignite', position, face: 'up' });
            actions.perform({ kind: 'play-sound', position, sound: 'fire.ignite' });
            expect(actions.blockAt(position)?.identifier).toBe('minecraft:fire');
            expect(() =>
                main.actors.duringInteraction(player, undefined, () => {
                    expect(actions.environment().dimension).toBe('minecraft:overworld');
                    throw new Error('nested hook failed');
                })
            ).toThrow('nested hook failed');
            expect(actions.environment().dimension).toBe('minecraft:nether');
        });

        expect(overworld.writes).toEqual([]);
        expect(overworld.sounds).toEqual([]);
        expect(nether.writes).toEqual([{ x: 1, y: 65, z: 1 }]);
        expect(nether.sounds).toEqual(['fire.ignite']);
        expect(actions.environment().dimension).toBe('minecraft:overworld');
        expect(actions.blockAt(position)?.identifier).toBe('minecraft:air');
    });

    it('gives the block behaviors a world in the dimension they asked for', () => {
        const { adapter, writes, sounds } = stubWorld();
        const content = contentFor(adapter);
        const actions = content.world.blockWorld.at('minecraft:nether');

        expect(actions.getBlock({ x: 1, y: 2, z: 3 })).toEqual({
            identifier: 'minecraft:redstone_lamp',
            position: { x: 1, y: 2, z: 3 },
            dimension: 'minecraft:nether',
            states: { lit: true }
        });

        actions.setBlock({ x: 4, y: 5, z: 6 }, 'minecraft:stone');
        actions.playSound({ x: 0, y: 0, z: 0 }, 'block.stone.place');

        expect(writes).toEqual([{ x: 4, y: 5, z: 6 }]);
        expect(sounds).toEqual(['block.stone.place']);
        expect(actions.redstonePower({ x: 0, y: 0, z: 0 })).toBe(4);
        expect(actions.entitiesAt({ x: 0, y: 0, z: 0 })).toEqual([
            { id: 3, identifier: 'minecraft:cow', position: { x: 1, y: 2, z: 3 } }
        ]);
    });

    it('reuses block actions per adapter without sharing them across dimensions or content reloads', () => {
        const overworld = stubWorld('minecraft:overworld');
        const nether = stubWorld('minecraft:nether');
        const source: ServerWorldSource = {
            at: (dimension) => (dimension === 'minecraft:overworld' ? overworld.adapter : nether.adapter)
        };
        const content = contentFor(overworld.adapter);
        const views = contentWorldViews(source, () => content);
        const overworldActions = views.blockWorld.at('minecraft:overworld');

        expect(views.blockWorld.at('minecraft:overworld')).toBe(overworldActions);
        expect(views.blockWorld.at('minecraft:nether')).not.toBe(overworldActions);

        let currentBlock: ContentBlock = LIT_LAMP;
        const replacementWrites: ContentPosition[] = [];
        const replacement: ServerWorldAdapter = {
            ...overworld.adapter,
            blocks: {
                ...overworld.adapter.blocks,
                get: () => currentBlock,
                set: (at) => void replacementWrites.push(at)
            }
        };
        const replacementViews = contentWorldViews(singleDimension(replacement), () => content);
        const replacementActions = replacementViews.blockWorld.at('minecraft:overworld');

        expect(replacementActions).not.toBe(overworldActions);
        currentBlock = { identifier: 'minecraft:stone', states: {} };
        expect(replacementActions.getBlock({ x: 0, y: 0, z: 0 })?.identifier).toBe('minecraft:stone');
        replacementActions.setBlock({ x: 1, y: 2, z: 3 }, 'minecraft:stone');
        expect(overworld.writes).toEqual([]);
        expect(replacementWrites).toEqual([{ x: 1, y: 2, z: 3 }]);
    });

    it('answers a block state with one object wherever it stands, and builds it once', () => {
        const { adapter } = stubWorld();
        const content = contentFor(adapter);
        const stone: ContentBlock = { identifier: 'minecraft:stone', states: {} };
        // The runtime ids along x, and the blocks they name. Nothing is loaded past the last one.
        const row = [7, 8, 7];
        const named = new Map([
            [7, stone],
            [8, LIT_LAMP]
        ]);
        const built: ContentPosition[] = [];
        const actions = contentWorldViews(
            singleDimension({
                ...adapter,
                blocks: {
                    ...adapter.blocks,
                    runtimeIdAt: ({ x }) => row[x],
                    get: (at) => {
                        built.push(at);
                        const block = named.get(row[at.x] ?? -1);
                        return block && { ...block };
                    }
                }
            }),
            () => content
        ).blockWorld.at('minecraft:overworld');

        const first = actions.blockStateAt?.(0, 64, 0);
        expect(first).toEqual(stone);
        expect(actions.blockStateAt?.(1, 64, 0)).toEqual(LIT_LAMP);
        expect(actions.blockStateAt?.(2, 64, 0)).toBe(first);
        expect(actions.blockStateAt?.(0, 70, 5)).toBe(first);
        expect(built).toHaveLength(2);
        expect(actions.blockStateAt?.(3, 64, 0)).toBeUndefined();

        row[0] = 8;
        expect(actions.blockStateAt?.(0, 64, 0)).toBe(actions.blockStateAt?.(1, 64, 0));
    });

    it('answers a block state with another object once another content build runs', () => {
        const { adapter } = stubWorld();
        let content = contentFor(adapter);
        const actions = contentWorldViews(
            singleDimension({
                ...adapter,
                blocks: { ...adapter.blocks, runtimeIdAt: () => 7, get: () => ({ ...LIT_LAMP }) }
            }),
            () => content
        ).blockWorld.at('minecraft:overworld');

        const first = actions.blockStateAt?.(0, 64, 0);
        expect(actions.blockStateAt?.(0, 64, 0)).toBe(first);

        // A lawn keeps whether light passes a state by its object, and the content decides that.
        content = contentFor(adapter);
        const rebuilt = actions.blockStateAt?.(0, 64, 0);
        expect(rebuilt).toEqual(first);
        expect(rebuilt).not.toBe(first);
    });

    it('answers a block state with the whole block of an adapter that has no runtime ids', () => {
        const { adapter } = stubWorld();
        const actions = contentFor(adapter).world.blockWorld.at('minecraft:nether');

        expect(actions.blockStateAt?.(0, 64, 0)).toEqual(LIT_LAMP);
    });

    it('binds restored definition data to the current world adapter', () => {
        const snapshotWorld = stubWorld();
        const snapshotContent = contentFor(snapshotWorld.adapter);
        const restoredDefinitions: Definitions = deserialize(serialize(snapshotContent.definitions));
        const currentWorld = stubWorld();
        const restoredContent = buildServerContent(
            fixtureContentOptions({
                seed: 42n,
                world: singleDimension(currentWorld.adapter),
                load: () => ({ definitions: restoredDefinitions, diagnostics: [] })
            })
        );

        restoredContent.world.blockWorld.at('minecraft:nether').setBlock({ x: 1, y: 2, z: 3 }, 'minecraft:stone');

        expect(snapshotWorld.writes).toEqual([]);
        expect(currentWorld.writes).toEqual([{ x: 1, y: 2, z: 3 }]);
    });

    it('redirects captured content views when a snapshot world source is rebound', () => {
        const initialWorld = stubWorld();
        const restoredWorld = stubWorld();
        const binding = createRebindableServerWorldSource(singleDimension(initialWorld.adapter));
        const content = buildServerContent(fixtureContentOptions({ world: binding.source }));

        binding.bind(singleDimension(restoredWorld.adapter));
        content.world.blockWorld.at('minecraft:nether').setBlock({ x: 1, y: 2, z: 3 }, 'minecraft:stone');

        expect(initialWorld.writes).toEqual([]);
        expect(restoredWorld.writes).toEqual([{ x: 1, y: 2, z: 3 }]);
    });

    it('answers a block behavior’s property lookup out of the resolved block types', () => {
        const { adapter } = stubWorld();
        const content = contentFor(adapter);
        const actions = content.world.blockWorld.at('minecraft:nether');

        expect(actions.propertiesOf('minecraft:stone').requiresCorrectTool).toBe(true);
        expect(actions.propertiesOf('minecraft:nothing_declared_this').friction).toBeCloseTo(0.6);
    });

    it("answers Java's solid flag for a block that is not a full cube", () => {
        const { adapter } = stubWorld();
        const actions = contentFor(adapter).world.blockWorld.at('minecraft:overworld');
        const at = { x: 0, y: 0, z: 0 };
        const dimension = 'minecraft:overworld';
        const slab = { identifier: 'minecraft:normal_stone_slab', position: at, dimension, states: {} };

        expect(actions.isSolid?.(slab)).toBe(true);
        expect(actions.isSolid?.({ identifier: 'minecraft:portal', position: at, dimension, states: {} })).toBe(false);
    });

    it('answers which face of a block is sturdy for each support type', () => {
        const { adapter } = stubWorld();
        const actions = contentFor(adapter).world.blockWorld.at('minecraft:overworld');
        const at = { x: 0, y: 0, z: 0 };
        const dimension = 'minecraft:overworld';
        const slab = {
            identifier: 'minecraft:normal_stone_slab',
            position: at,
            dimension,
            states: { 'minecraft:vertical_half': 'bottom' }
        };
        const fence = { identifier: 'minecraft:oak_fence', position: at, dimension, states: {} };

        expect(actions.isFaceSturdy?.(slab, 'down', 'full')).toBe(true);
        expect(actions.isFaceSturdy?.(slab, 'up', 'full')).toBe(false);
        expect(actions.isFaceSturdy?.(fence, 'up', 'center')).toBe(true);
        expect(actions.isFaceSturdy?.(fence, 'up', 'full')).toBe(false);
    });

    it('answers the light engine out of the flattened block table', () => {
        const { adapter } = stubWorld();
        const content = contentFor(adapter);

        expect(content.world.lightView.hasSkyLight).toBe(false);
        expect(content.world.lightView.maxY).toBe(128);
        expect(content.world.lightView.blockAt(0, 10, 0)).toEqual({ lightEmission: 15, lightDampening: 15 });
    });

    it('projects the engine system’s block and block-entity access', () => {
        const { adapter } = stubWorld();
        const engine = contentFor(adapter).world.engineWorld;

        expect(engine.getBlock({ x: 0, y: 0, z: 0 })).toEqual({
            name: 'minecraft:redstone_lamp',
            states: { lit: true }
        });
        expect(engine.getBlockEntityData({ x: 0, y: 0, z: 0 })).toEqual({
            analogOutput: 9,
            comparatorOutput: undefined
        });
    });

    it('answers the spawn queries the core covers', () => {
        const { adapter } = stubWorld('minecraft:overworld');
        const spawn = contentFor(adapter).world.spawnWorld;

        expect(spawn.block({ x: 0, y: 0, z: 0 })).toBe('minecraft:redstone_lamp');
        expect(spawn.light({ x: 0, y: 0, z: 0 })).toBe(11);
        expect(spawn.surfaceY(0, 0)).toBe(70);
        expect(spawn.players()).toEqual([{ position: { x: 0, y: 64, z: 0 } }]);
        expect(spawn.worldSpawn?.()).toEqual({ x: 0, y: 64, z: 0 });
        expect(spawn.typeCount('minecraft:cow', { x: 0, y: 0, z: 0 }, 32)).toBe(2);
        expect(spawn.age()).toBe(1200);
    });

    it('omits the shared world spawn outside the overworld', () => {
        const { adapter } = stubWorld();
        const spawn = contentFor(adapter).world.spawnWorld;

        expect(spawn.worldSpawn?.()).toBeUndefined();
    });

    it('names the subsystem that owes a group nobody has supplied', () => {
        const { adapter } = stubWorld();
        const world = contentFor(adapter).world;

        expect(() => world.spawnWorld.site('surface', { x: 0, y: 0, z: 0 })).toThrow(NotWiredError);
        expect(() => world.spawnWorld.poolCount('animal')).toThrow(/entities subsystem/);
        expect(() => world.itemActions.environment()).toThrow(/blocks and items subsystem/);
        expect(() => world.brainWorld()).toThrow(/entities subsystem/);
        expect(() => world.featureWorld(0, 0)).toThrow(/world subsystem/);
    });

    it('builds content with no world at all and fails at the first world read', () => {
        const content = buildServerContent(fixtureContentOptions());

        expect(content.blocks.types.size).toBe(2);
        expect(() => content.world.blockWorld.at('minecraft:overworld').getBlock({ x: 0, y: 0, z: 0 })).toThrow(
            NotWiredError
        );
    });

    it('answers the dimension facts it honestly can before a world exists', () => {
        const adapter = unwiredWorld({ dimension: 'minecraft:the_end', seed: 3n });

        expect(adapter.level.dimension).toBe('minecraft:the_end');
        expect(adapter.level.seed).toBe(3n);
        expect(() => adapter.level.gameTime()).toThrow(NotWiredError);
    });
});
