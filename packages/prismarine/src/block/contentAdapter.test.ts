import { afterEach, describe, expect, it, vi } from 'vitest';

import { HookTable } from '@jsprismarine/content';

import { buildServerContent } from '../content/ServerContent';
import { fixtureContentOptions } from '../content/testing';
import { singleDimension } from '../content/world/adapter';
import type { BlockEntityData, ContentBlock, ContentPosition, ServerWorldAdapter } from '../content/world/adapter';
import { unwiredWorld } from '../content/world/unwired';
import type { ServerContent } from '../content/ServerContent';
import { createContentBlockGroup } from './contentAdapter';
import type { BlockEntityStore, BlockStorageAccess } from './contentAdapter';

const key = (at: ContentPosition) => `${at.x},${at.y},${at.z}`;

const stone: ContentBlock = { identifier: 'minecraft:stone', states: {} };
const lamp: ContentBlock = { identifier: 'minecraft:redstone_lamp', states: { lit: false } };

/** A world of a handful of blocks, which is all the eight adapter members read. */
const mapStorage = (initial: Record<string, ContentBlock> = {}, liquids: Record<string, ContentBlock> = {}) => {
    const blocks = new Map(Object.entries(initial));
    const liquidLayer = new Map(Object.entries(liquids));
    const written: string[] = [];
    const storage: BlockStorageAccess = {
        at: (position) => blocks.get(key(position)),
        liquidAt: (position) => liquidLayer.get(key(position)),
        write: (position, block) => {
            written.push(key(position));
            blocks.set(key(position), block);
        }
    };
    return { storage, written };
};

const mapBlockEntities = (): BlockEntityStore => {
    const records = new Map<string, BlockEntityData>();
    return { at: (position) => records.get(key(position)), put: (position, data) => records.set(key(position), data) };
};

/**
 * The group wired into a real content build, the way the composition root
 * wires it: the adapter carries the group, the content is built around the
 * adapter, and the group reads the content back.
 */
const harness = (initial: Record<string, ContentBlock> = {}, liquids: Record<string, ContentBlock> = {}) => {
    const { storage, written } = mapStorage(initial, liquids);
    let content: ServerContent | undefined;

    const blocks = createContentBlockGroup({
        storage,
        blockEntities: mapBlockEntities(),
        content: () => content!
    });

    const unwired = unwiredWorld();
    const adapter: ServerWorldAdapter = { ...unwired, blocks: { ...unwired.blocks, ...blocks } };
    content = buildServerContent(fixtureContentOptions({ world: singleDimension(adapter) }));

    return { blocks, written, content };
};

/**
 * Every `onNeighborChanged` dispatch, as `<position> <face>`.
 * @param replaced - Takes what each dispatch says the change replaced, as `<identifier> at <position>`.
 */
const watchNeighborHooks = (replaced: (string | undefined)[] = []) => {
    const seen: string[] = [];
    vi.spyOn(HookTable.prototype, 'dispatch').mockImplementation(function (hook, ...args) {
        if (hook !== 'onNeighborChanged') return;
        // The spy erases the hook's own argument type; the name narrows it.
        const event = args[0] as {
            block: { position: ContentPosition };
            face: string;
            previous?: { identifier: string; position: ContentPosition };
        };
        seen.push(`${key(event.block.position)} ${event.face}`);
        replaced.push(event.previous && `${event.previous.identifier} at ${key(event.previous.position)}`);
    });
    return seen;
};

/** Every dispatch of the named hooks, by hook name, in the order they ran. */
const watchHooks = (names: readonly string[]) => {
    const seen: string[] = [];
    vi.spyOn(HookTable.prototype, 'dispatch').mockImplementation(function (hook) {
        if (names.includes(hook)) seen.push(hook);
    });
    return seen;
};

describe('block', () => {
    describe('content block group', () => {
        afterEach(() => vi.restoreAllMocks());

        it("tells one block of its neighbor and no other, as Java's neighborChanged does", () => {
            const { blocks } = harness({ '0,0,0': stone, '1,0,0': lamp, '0,0,1': lamp, '0,1,0': lamp });
            const seen = watchNeighborHooks();

            blocks.notifyNeighbor?.({ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });

            expect(seen).toEqual(['1,0,0 west']);
        });

        it('reads a block back through the storage it was given', () => {
            const { blocks } = harness({ '0,0,0': stone });

            expect(blocks.get({ x: 0, y: 0, z: 0 })).toEqual(stone);
        });

        it('answers undefined for a position the storage does not hold', () => {
            const { blocks } = harness();

            expect(blocks.get({ x: 4, y: 4, z: 4 })).toBeUndefined();
        });

        it('dispatches a named entity event to the block at the requested position', () => {
            const at = { x: 1, y: 2, z: 3 };
            const source = { id: 17, identifier: 'minecraft:zombie', position: { x: 1.5, y: 2, z: 3.5 } };
            const { blocks } = harness({ '1,2,3': stone });
            const seen: unknown[] = [];
            vi.spyOn(HookTable.prototype, 'dispatch').mockImplementation(function (hook, ...args) {
                if (hook === 'onEntity') seen.push(args[0]);
            });
            const executeEntityEvent = blocks.executeEntityEvent;
            if (executeEntityEvent === undefined) throw new Error('the block adapter cannot dispatch entity events');

            executeEntityEvent(at, source, 'kennel:upgrade');

            expect(seen).toEqual([
                {
                    block: {
                        identifier: 'minecraft:stone',
                        position: at,
                        dimension: 'minecraft:overworld',
                        states: {}
                    },
                    entitySource: source,
                    name: 'kennel:upgrade'
                }
            ]);
        });

        it('commits a write before anything can read it back', () => {
            const { blocks, written } = harness();

            blocks.set({ x: 1, y: 2, z: 3 }, lamp, false);

            expect(blocks.get({ x: 1, y: 2, z: 3 })).toEqual(lamp);
            expect(written).toEqual(['1,2,3']);
        });

        it('tells each loaded neighbor which of its own faces the change was on', () => {
            const { blocks } = harness({ '0,0,0': stone, '0,1,0': lamp, '0,-1,0': lamp, '5,5,5': lamp });
            const seen = watchNeighborHooks();

            blocks.notifyNeighbors({ x: 0, y: 0, z: 0 });

            // The block below hears it on its `up` face and the one above on
            // its `down` face; the four unloaded neighbors and the distant
            // block hear nothing.
            expect(seen.sort()).toEqual(['0,-1,0 up', '0,1,0 down']);
        });

        it('tells each neighbor what a write replaced, and nothing for a notification on its own', () => {
            const { blocks } = harness({ '0,0,0': stone, '0,1,0': lamp });
            const previous: (string | undefined)[] = [];
            watchNeighborHooks(previous);

            blocks.set({ x: 0, y: 0, z: 0 }, lamp, true);
            blocks.notifyNeighbors({ x: 0, y: 0, z: 0 });

            expect(previous).toEqual([`${stone.identifier} at 0,0,0`, undefined]);
        });

        it("tells what a position's liquid layer holds about its neighbor, as Java's updateShape does", () => {
            // The fixture content has no water, so a lamp stands in the liquid layer: the routing
            // dispatches whatever block the layer holds to its own hooks, which for real content
            // is a waterlogged block's water and its fluid family.
            const { blocks } = harness({ '0,0,0': stone, '0,1,0': stone, '0,-1,0': stone }, { '0,1,0': lamp });
            const seen = watchNeighborHooks();

            blocks.notifyNeighbors({ x: 0, y: 0, z: 0 });

            // Stone reacts to nothing, so the one dispatch is the liquid layer's, on the face toward
            // the change; the position below has no liquid layer and hears nothing.
            expect(seen).toEqual(['0,1,0 down']);
            expect(blocks.liquid?.({ x: 0, y: 1, z: 0 })).toEqual(lamp);
            expect(blocks.liquid?.({ x: 0, y: -1, z: 0 })).toBeUndefined();
        });

        it('handles long chains of nested neighbor updates without recursion', () => {
            const maxUpdates = 2_000;
            const initial: Record<string, ContentBlock> = { '0,0,0': stone };
            for (let x = 1; x <= maxUpdates; x++) initial[`${x},0,0`] = lamp;
            const { blocks } = harness(initial);
            const seen: string[] = [];

            vi.spyOn(HookTable.prototype, 'has').mockReturnValue(true);
            vi.spyOn(HookTable.prototype, 'dispatch').mockImplementation(function (hook, ...args) {
                if (hook !== 'onNeighborChanged') return;
                const event = args[0] as { block: { position: ContentPosition }; face: string };
                if (event.face !== 'west') return;
                seen.push(key(event.block.position));
                blocks.notifyNeighbors(event.block.position);
            });

            blocks.notifyNeighbors({ x: 0, y: 0, z: 0 });

            expect(seen).toEqual(Array.from({ length: maxUpdates }, (_, index) => `${index + 1},0,0`));
        });

        it('finishes a nested notification before the current notification continues', () => {
            const { blocks } = harness({
                '0,0,0': stone,
                '0,1,0': lamp,
                '1,0,0': lamp,
                '1,1,0': lamp
            });
            const seen: string[] = [];

            vi.spyOn(HookTable.prototype, 'has').mockReturnValue(true);
            vi.spyOn(HookTable.prototype, 'dispatch').mockImplementation(function (hook, ...args) {
                if (hook !== 'onNeighborChanged') return;
                const event = args[0] as { block: { position: ContentPosition }; face: string };
                seen.push(key(event.block.position));
                if (key(event.block.position) === '0,1,0' && event.face === 'down') {
                    blocks.notifyNeighbors(event.block.position);
                }
            });

            blocks.notifyNeighbors({ x: 0, y: 0, z: 0 });

            expect(seen).toEqual(['0,1,0', '0,0,0', '1,1,0', '1,0,0']);
        });

        it('says nothing to a neighbor whose families react to nothing', () => {
            // Every block write in the world now raises this, so the dispatch is skipped
            // for a block that could not react to it. Stone is most of a world.
            const { blocks } = harness({ '0,0,0': lamp, '0,1,0': stone, '0,-1,0': lamp });
            const seen = watchNeighborHooks();

            blocks.notifyNeighbors({ x: 0, y: 0, z: 0 });

            expect(seen).toEqual(['0,-1,0 up']);
        });

        it('says nothing about a position whose own chunk is not loaded', () => {
            const { blocks } = harness({ '0,1,0': stone });
            const seen = watchNeighborHooks();

            blocks.notifyNeighbors({ x: 0, y: 0, z: 0 });

            expect(seen).toEqual([]);
        });

        it("settles a block against each loaded neighbor in Java's shape update order", () => {
            const { blocks } = harness({
                '0,0,0': lamp,
                '-1,0,0': stone,
                '1,0,0': stone,
                '0,0,-1': stone,
                '0,-1,0': stone,
                '0,1,0': stone
            });
            const seen = watchNeighborHooks();

            blocks.updateShape?.({ x: 0, y: 0, z: 0 });

            // Java's `UPDATE_SHAPE_ORDER` is west, east, north, south, down, up; the south
            // neighbor is unloaded and skipped rather than read as air.
            expect(seen).toEqual(['0,0,0 west', '0,0,0 east', '0,0,0 north', '0,0,0 down', '0,0,0 up']);
        });

        it('asks nothing of a block whose families react to nothing', () => {
            const { blocks } = harness({ '0,0,0': stone, '0,1,0': stone });
            const seen = watchNeighborHooks();

            blocks.updateShape?.({ x: 0, y: 0, z: 0 });

            expect(seen).toEqual([]);
        });

        it('stops asking once a family has replaced the block with one that reacts to nothing', () => {
            const { blocks } = harness({ '0,0,0': lamp, '-1,0,0': stone, '1,0,0': stone });
            const seen: string[] = [];
            vi.spyOn(HookTable.prototype, 'dispatch').mockImplementation(function (hook, ...args) {
                if (hook !== 'onNeighborChanged') return;
                const event = args[0] as { block: { position: ContentPosition }; face: string };
                seen.push(event.face);
                blocks.set(event.block.position, stone, true);
            });

            blocks.updateShape?.({ x: 0, y: 0, z: 0 });

            expect(seen).toEqual(['west']);
        });

        it('tells no neighbor and rolls no loot for what a shape update writes', () => {
            const destroyed: string[] = [];
            const { storage } = mapStorage({ '0,0,0': lamp, '0,1,0': lamp, '-1,0,0': stone });
            let content: ServerContent | undefined;
            const blocks = createContentBlockGroup({
                storage: {
                    ...storage,
                    destroy: (at) => {
                        destroyed.push(key(at));
                        return true;
                    }
                },
                blockEntities: mapBlockEntities(),
                content: () => content!
            });
            const unwired = unwiredWorld();
            content = buildServerContent(
                fixtureContentOptions({
                    world: singleDimension({ ...unwired, blocks: { ...unwired.blocks, ...blocks } })
                })
            );

            const told: string[] = [];
            vi.spyOn(HookTable.prototype, 'dispatch').mockImplementation(function (hook, ...args) {
                if (hook !== 'onNeighborChanged') return;
                const event = args[0] as { block: { position: ContentPosition }; face: string };
                told.push(`${key(event.block.position)} ${event.face}`);
                if (key(event.block.position) !== '0,0,0') return;
                // What `popBlock` does to a torch that lost its wall.
                const rolled = blocks.destroy?.(event.block.position) ?? false;
                expect(rolled).toBe(true);
                blocks.set(event.block.position, { identifier: 'minecraft:air', states: {} }, true);
                blocks.notifyNeighbors(event.block.position);
            });

            blocks.updateShape?.({ x: 0, y: 0, z: 0 });

            expect(told).toEqual(['0,0,0 west']);
            expect(destroyed).toEqual([]);
            expect(blocks.get({ x: 0, y: 0, z: 0 })?.identifier).toBe('minecraft:air');

            // Outside a shape update both work as before.
            blocks.notifyNeighbors({ x: 0, y: 0, z: 0 });
            expect(told).toContain('0,1,0 down');
            blocks.destroy?.({ x: 0, y: 1, z: 0 });
            expect(destroyed).toEqual(['0,1,0']);
        });

        it('notifies the neighbors only when the write asks for it', () => {
            const { blocks } = harness({ '0,1,0': lamp });
            const seen = watchNeighborHooks();

            blocks.set({ x: 0, y: 0, z: 0 }, stone, false);
            expect(seen).toEqual([]);

            blocks.set({ x: 0, y: 0, z: 0 }, stone, true);
            expect(seen).toEqual(['0,1,0 down']);
        });

        it('keeps a block entity record whole across a write and a read', () => {
            const { blocks } = harness();

            expect(blocks.data({ x: 2, y: 2, z: 2 })).toBeUndefined();
            blocks.setData({ x: 2, y: 2, z: 2 }, { comparatorOutput: 7 });
            expect(blocks.data({ x: 2, y: 2, z: 2 })).toEqual({ comparatorOutput: 7 });
        });

        it('reports no redstone power in a world with no redstone in it', () => {
            const { blocks } = harness({ '0,0,0': stone, '0,1,0': stone, '1,0,0': stone });

            expect(blocks.power({ x: 0, y: 0, z: 0 })).toBe(0);
        });

        it('calls a new block a placement and the same block in a new state a state change', () => {
            const { blocks } = harness({ '0,0,0': stone });
            const seen = watchHooks(['onPlace', 'onBlockStateChange']);

            blocks.set({ x: 0, y: 0, z: 0 }, { identifier: 'minecraft:redstone_lamp', states: { lit: false } }, false);
            expect(seen).toEqual(['onPlace']);

            seen.length = 0;
            blocks.set({ x: 0, y: 0, z: 0 }, { identifier: 'minecraft:redstone_lamp', states: { lit: true } }, false);

            // `onPlace` here would be the hook calling the family that is writing it, which
            // is how every family that rewrites its own state - a door, a crop - recurses.
            expect(seen).toEqual(['onBlockStateChange']);
        });

        it('says nothing about a state value a rewrite left where it was', () => {
            const { blocks } = harness({ '0,0,0': lamp });
            const seen = watchHooks(['onBlockStateChange']);

            blocks.set({ x: 0, y: 0, z: 0 }, lamp, false);

            expect(seen).toEqual([]);
        });
    });
});
