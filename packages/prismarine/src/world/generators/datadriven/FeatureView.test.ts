/**
 * The decoration view, run through the vanilla features that need its hooks and against a plain
 * model of what it should do.
 *
 * The feature tests read back what the view's patches hold, because the thing worth checking is
 * that a generated chest, spawner, gateway or crystal survives the trip from
 * `@jsprismarine/features` into a chunk, not that the hook was called.
 */
import type { BlockState, FeatureWorld, HeightmapType } from '@jsprismarine/features';
import {
    WorldgenRandom,
    bonusChest,
    endGateway,
    endSpike,
    monsterRoom,
    ore,
    parseBlockReplacements
} from '@jsprismarine/features';
import type { BedrockBlockState } from '@jsprismarine/structures';
import { describe, expect, it, vi } from 'vitest';

import type { FeatureView } from './FeatureView';
import { FeatureViews } from './FeatureView';
import type {
    GenerationRegion,
    RegionBlock,
    RegionBlockEntity,
    RegionBlockPosition,
    RegionEntitySpawn,
    RegionFluidTick
} from './GenerationRegion';
import {
    VIEW_OPTIONS,
    openView,
    patchFor,
    patchOf,
    stoneAround,
    terrainTile,
    tilesAround,
    writesOf
} from './featureView.test-utils';
import { createJavaBlockOracle } from './javaBlockOracle';
import { createBlockEntity, createEntitySpawn } from './javaGeneratedContent';

const STONE: BlockState = { name: 'minecraft:stone', properties: {} };
const AIR: BlockState = { name: 'minecraft:air', properties: {} };
const { seed: SEED, minY: MIN_Y, height: HEIGHT } = VIEW_OPTIONS;
const HEIGHTMAPS = [
    'WORLD_SURFACE_WG',
    'WORLD_SURFACE',
    'OCEAN_FLOOR_WG',
    'OCEAN_FLOOR',
    'MOTION_BLOCKING',
    'MOTION_BLOCKING_NO_LEAVES'
] as const satisfies readonly HeightmapType[];

/** What a finished pass left in its own chunk. */
const own = (view: FeatureView) => patchFor(view.takePatches(), 0, 0);

describe('setBlockEntity', () => {
    it('gives a generated bonus chest the loot table it fills from', () => {
        const view = openView(0, 0, stoneAround(0, 0, 40, 63));

        expect(bonusChest().place(view, new WorldgenRandom(SEED), { x: 8, y: 64, z: 8 })).toBe(true);

        const patch = own(view);
        const [placed] = patch.blockEntities;
        if (placed === undefined) throw new Error('No block entity was attached');
        expect(patch.blockEntities).toHaveLength(1);
        expect(placed.request).toEqual({ id: 'minecraft:chest', lootTable: 'minecraft:chests/spawn_bonus_chest' });
        expect(writesOf(patch)).toContainEqual({
            x: placed.x,
            y: placed.y,
            z: placed.z,
            block: { java: expect.objectContaining({ name: 'minecraft:chest' }) }
        });

        const chest = createBlockEntity(placed, SEED);
        expect(chest?.getId()).toBe('Chest');
        const nbt = chest!.toNBT();
        expect(nbt.getString('LootTable', '')).toBe('loot_tables/chests/spawn_bonus_chest.json');
        expect(nbt.getNumber('LootTableSeed', 0)).not.toBe(0);
        expect(nbt.getNumber('x', -1)).toBe(placed.x);
    });

    it('gives a dungeon spawner the mob it spawns, named the way Bedrock names it', () => {
        const view = openView(0, 0, stoneAround(0, 0, 26, 50));
        // Java needs one to five two-block gaps in the room's wall. The two columns cover both
        // room widths the feature draws, and only ever one of them lands on a wall.
        for (const x of [4, 5]) for (const y of [40, 41]) view.write(x, y, 8, AIR);

        expect(monsterRoom().place(view, new WorldgenRandom(SEED), { x: 8, y: 40, z: 8 })).toBe(true);

        const spawner = own(view).blockEntities.find((entry) => entry.request.id === 'minecraft:mob_spawner');
        if (spawner === undefined) throw new Error('The room holds no spawner');

        const blockEntity = createBlockEntity(spawner, SEED);
        expect(blockEntity?.getId()).toBe('MobSpawner');
        expect(blockEntity!.toNBT().getString('EntityIdentifier', '')).toMatch(/^minecraft:(skeleton|zombie|spider)$/);
    });

    it('gives an end gateway the portal it sends a traveler to', () => {
        const view = openView(0, 0);

        expect(
            endGateway({ x: 100, y: 50, z: 100 }, true).place(view, new WorldgenRandom(SEED), { x: 8, y: 70, z: 8 })
        ).toBe(true);

        const { blockEntities } = own(view);
        expect(blockEntities).toHaveLength(1);
        const gateway = createBlockEntity(blockEntities[0]!, SEED);
        expect(gateway?.getId()).toBe('EndGateway');
        const portal = gateway!.toNBT().getCompound('ExitPortal', false);
        expect(portal?.getNumber('X', 0)).toBe(100);
        expect(portal?.getNumber('Y', 0)).toBe(50);
        expect(portal?.getNumber('Z', 0)).toBe(100);
    });

    it('drops a block entity when a later write takes its block away', () => {
        const patch = patchOf([0, 0], [0, 0], (view) => {
            view.setBlock({ x: 8, y: 64, z: 8 }, { name: 'minecraft:chest', properties: {} });
            view.setBlockEntity({ x: 8, y: 64, z: 8 }, { id: 'minecraft:chest' });
            view.write(8, 64, 8, STONE);
        });

        expect(patch.blockEntities).toHaveLength(0);
        // The chunk may hold one there from somewhere else, which this write takes away as well.
        expect(patch.blockEntityRemovals).toEqual([{ x: 8, y: 64, z: 8 }]);
    });

    it('takes away a block entity the terrain came with', () => {
        const position = { x: 16, y: 64, z: 8 };
        const east = terrainTile(1, 0);
        east.applyPatch(
            patchOf([1, 0], [1, 0], (view) => {
                view.setBlock(position, { name: 'minecraft:chest', properties: {} });
                view.setBlockEntity(position, { id: 'minecraft:chest' });
            })
        );
        const tiles = tilesAround(0, 0);
        tiles[7] = east;

        const view = openView(0, 0, tiles);
        view.setBlock(position, STONE);

        const patch = patchFor(view.takePatches(), 1, 0);
        expect(patch.blockEntityRemovals).toEqual([position]);
        expect(patch.blockEntities).toHaveLength(0);
    });
});

describe('spawnEntity', () => {
    const spikes = [{ centerX: 8, centerZ: 8, radius: 2, height: 70, guarded: false }];

    it('records the end spike crystal in the middle of its block', () => {
        const view = openView(0, 0);
        expect(endSpike(spikes, true, undefined).place(view, new WorldgenRandom(SEED), { x: 8, y: 0, z: 8 })).toBe(
            true
        );

        const { entitySpawns } = own(view);
        expect(entitySpawns).toHaveLength(1);
        expect(entitySpawns[0]).toMatchObject({ type: 'minecraft:end_crystal', x: 8.5, y: 71, z: 8.5 });
        expect(entitySpawns[0]!.yaw).toBeGreaterThanOrEqual(0);
        expect(entitySpawns[0]!.yaw).toBeLessThan(360);

        // Bedrock still calls it the ender crystal, which is the name an entity class answers to.
        expect(createEntitySpawn(entitySpawns[0]!)).toMatchObject({
            type: 'minecraft:ender_crystal',
            x: 8.5,
            z: 8.5
        });
    });

    it('keeps the crystal options the spike configuration asked for', () => {
        const view = openView(0, 0);
        // The respawn animation's configuration: invulnerable crystals beaming at the podium.
        const beamTarget = { x: 0, y: 128, z: 0 };
        endSpike(spikes, true, beamTarget).place(view, new WorldgenRandom(SEED), { x: 8, y: 0, z: 8 });

        const { entitySpawns } = own(view);
        expect(entitySpawns[0]).toMatchObject({ beamTarget, invulnerable: true });
        expect(entitySpawns[0]!.showBottom).toBeUndefined();
        expect(createEntitySpawn(entitySpawns[0]!)).toMatchObject({ beamTarget, invulnerable: true });
    });

    it('records worldgen crystals vulnerable, with no beam and the default base plate', () => {
        const view = openView(0, 0);
        endSpike(spikes, false, undefined).place(view, new WorldgenRandom(SEED), { x: 8, y: 0, z: 8 });

        const { entitySpawns } = own(view);
        expect(entitySpawns[0]!.invulnerable).toBe(false);
        expect(entitySpawns[0]!.beamTarget).toBeUndefined();
        expect(entitySpawns[0]!.showBottom).toBeUndefined();
    });
});

describe('the terrain a view reads', () => {
    const names = [
        'minecraft:stone',
        'minecraft:dirt',
        'minecraft:gravel',
        'minecraft:deepslate',
        'minecraft:cobblestone',
        'minecraft:netherrack',
        'minecraft:sand',
        'minecraft:clay',
        'minecraft:moss_block'
    ] as const;

    /** Nine tiles whose palettes agree on nothing: each has its own block at one corner. */
    const corners = () => {
        const expected: Array<{ readonly x: number; readonly z: number; readonly name: string }> = [];
        const tiles = tilesAround(-1, -2, (tile, minX, minZ) => {
            const corner = { x: minX + 15, z: minZ + 15, name: names[expected.length]! };
            tile.writeName(corner.x, 50, corner.z, corner.name);
            expected.push(corner);
        });
        return { tiles, expected };
    };

    it('finds every tile by its chunk coordinates, whatever order the tiles come in', () => {
        const { tiles, expected } = corners();

        for (const order of [tiles, [...tiles].reverse()]) {
            const view = openView(-1, -2, order);
            for (const { x, z, name } of expected) expect(view.stateAt(x, 50, z).name).toBe(name);
        }
    });

    it('writes over the terrain without writing into the tiles', () => {
        const { tiles } = corners();
        const view = openView(-1, -2, tiles);

        view.write(-1, 50, -17, { name: 'minecraft:gold_block', properties: {} });

        expect(view.stateAt(-1, 50, -17).name).toBe('minecraft:gold_block');
        expect(tiles[4]!.stateAt(-1, 50, -17).name).toBe('minecraft:cobblestone');
    });

    it('takes the blocks of an ore by number as it does by state', () => {
        // Dirt keeps the veins out, one vein covers a structure's block, and two reach past the view.
        const tiles = tilesAround(0, 0, (tile, minX, minZ) => {
            for (let x = minX; x < minX + 16; x++) {
                for (let z = minZ; z < minZ + 16; z++) {
                    for (let y = 20; y < 36; y++) {
                        tile.writeName(x, y, z, (x + y * z) % 5 === 0 ? 'minecraft:dirt' : 'minecraft:stone');
                    }
                }
            }
        });
        const vein = ore(
            parseBlockReplacements(
                [
                    {
                        target: { predicate_type: 'minecraft:block_match', block: 'minecraft:stone' },
                        state: { Name: 'minecraft:magma_block' }
                    }
                ],
                'test'
            ),
            33,
            0.5
        );
        const place = (world: FeatureWorld, view: FeatureView) => {
            const random = new WorldgenRandom(SEED);
            view.withStructureWrites(() => view.write(8, 28, 8, STONE));
            for (const [x, y, z] of [
                [8, 28, 8],
                [15, 36, 31],
                [-16, 20, -3],
                [31, 30, 0]
            ] as const) {
                vein.place(world, random, { x, y, z });
            }
            return { patches: view.takePatches(), random: random.saveState() };
        };

        const byNumber = openView(0, 0, tiles);
        const byState = openView(0, 0, tiles);
        // The same view, for a feature that finds no numbers in it.
        const unnumbered: FeatureWorld = Object.create(byState, { bulk: { value: undefined } });
        const expected = place(unnumbered, byState);

        expect(expected.patches.length).toBeGreaterThan(3);
        expect(place(byNumber, byNumber)).toEqual(expected);
    });

    it('answers air past its edge and drops what is done there', () => {
        const view = openView(0, 0, stoneAround(0, 0, 60, 63));
        const outside = { x: 32, y: 62, z: 0 };

        expect(view.stateAt(31, 62, 0)).toEqual(STONE);
        expect(view.getBlock(outside)).toEqual(AIR);
        expect(view.getBlock({ x: 0, y: MIN_Y - 1, z: 0 })).toEqual(AIR);
        expect(view.getBlock({ x: 0, y: MIN_Y + HEIGHT, z: 0 })).toEqual(AIR);
        expect(view.getHeight('WORLD_SURFACE', 32, 0)).toBe(MIN_Y);
        expect(view.holdsColumn(31, -16)).toBe(true);
        expect(view.holdsColumn(32, -16)).toBe(false);

        expect(view.setBlock(outside, STONE)).toBe(false);
        expect(view.writeBedrock(0, MIN_Y - 1, 0, { name: 'minecraft:stone', states: {} })).toBe(false);
        view.setBlockEntity(outside, { id: 'minecraft:chest' });
        view.spawnEntity('minecraft:end_crystal', outside, { yaw: 0 });
        view.scheduleFluidTick(outside);
        view.markForPostProcessing(outside);
        expect(view.takePatches()).toEqual([]);
    });

    it('reads blocks, its own writes included, without a map lookup per block', () => {
        const view = openView(0, 0, stoneAround(0, 0, 40, 44));
        view.write(5, 45, 5, STONE);
        // The first column to ask has the block facts looked up; the view keeps them after that.
        for (const type of HEIGHTMAPS) view.getHeight(type, 6, 6);

        const lookups = vi.spyOn(Map.prototype, 'get');
        const read = [39, 40, 44, 45, 46].map((y) => view.stateAt(5, y, 5));
        const heights = HEIGHTMAPS.map((type) => view.getHeight(type, 5, 5));
        const count = lookups.mock.calls.length;
        lookups.mockRestore();

        expect(count).toBe(0);
        expect(read).toEqual([AIR, STONE, STONE, STONE, AIR]);
        expect(heights).toEqual([45, 46, 45, 46, 46, 46]);
    });

    it('refuses tiles that are not the nine around the chunk', () => {
        const views = new FeatureViews(VIEW_OPTIONS);
        const open = (tiles: readonly GenerationRegion[]) => () =>
            views.open(
                0,
                0,
                tiles.map((tile) => tile.workerInput()),
                () => 'minecraft:plains'
            );
        const tiles = tilesAround(0, 0);

        expect(open(tiles.slice(1))).toThrow('nine terrain tiles');
        expect(open([...tiles.slice(1), tiles[1]!])).toThrow('distinct terrain tiles');
        expect(open([...tiles.slice(1), terrainTile(2, 0)])).toThrow(RangeError);
        expect(() =>
            new FeatureViews({ ...VIEW_OPTIONS, height: 256 }).open(
                0,
                0,
                tiles.map((tile) => tile.workerInput()),
                () => 'minecraft:plains'
            )
        ).toThrow('vertical extent');
    });
});

describe('the buffers a pass hands to the next', () => {
    const tiles = stoneAround(0, 0, 40, 44).map((tile) => tile.workerInput());
    const open = (views: FeatureViews) => views.open(0, 0, tiles, () => 'minecraft:plains');

    it('come back without the blocks and heights of the pass that filled them', () => {
        const views = new FeatureViews(VIEW_OPTIONS);
        const first = open(views);
        for (let y = 45; y < 60; y++) first.write(3, y, 3, STONE);
        first.write(20, 44, 20, AIR);
        expect(first.getHeight('WORLD_SURFACE', 3, 3)).toBe(60);
        first.takePatches();

        const second = open(views);
        expect(second.stateAt(3, 45, 3)).toEqual(AIR);
        expect(second.stateAt(20, 44, 20)).toEqual(STONE);
        expect(second.getHeight('WORLD_SURFACE', 3, 3)).toBe(45);
        expect(second.takePatches()).toEqual([]);
    });

    it('stay with a pass until it finishes, so an open or abandoned one never shows in another', () => {
        const views = new FeatureViews(VIEW_OPTIONS);
        // Its buffers go to the first of the two opened after it, and to that one only.
        open(views).takePatches();
        const abandoned = open(views);
        abandoned.write(3, 50, 3, STONE);

        const other = open(views);
        other.write(4, 50, 4, STONE);
        expect(other.stateAt(3, 50, 3)).toEqual(AIR);
        expect(abandoned.stateAt(4, 50, 4)).toEqual(AIR);
        expect(writesOf(own(other))).toEqual([{ x: 4, y: 50, z: 4, block: { java: STONE } }]);
        expect(writesOf(own(abandoned))).toEqual([{ x: 3, y: 50, z: 3, block: { java: STONE } }]);
    });
});

describe('the patches a view leaves', () => {
    it('returns cross-chunk blocks, block entities, and entity spawns with the chunk they landed in', () => {
        const patch = patchOf([0, 0], [1, 0], (view) => {
            view.setBlock({ x: 16, y: 64, z: 8 }, { name: 'minecraft:chest', properties: {} });
            view.setBlockEntity({ x: 16, y: 64, z: 8 }, { id: 'minecraft:chest' });
            view.spawnEntity('minecraft:end_crystal', { x: 16, y: 65, z: 8 }, { yaw: 90, invulnerable: false });
        });
        expect(patch.blocks).toHaveLength(1);
        expect(patch.blockEntities).toHaveLength(1);
        expect(patch.entitySpawns).toHaveLength(1);
        expect(patch.entitySpawns[0]).toMatchObject({ yaw: 90, invulnerable: false });

        const destination = terrainTile(1, 0);
        destination.applyPatch(patch);
        expect(destination.stateAt(16, 64, 8).name).toBe('minecraft:chest');
        expect(destination.centerBlockEntities()).toHaveLength(1);
        expect(destination.centerEntitySpawns()).toHaveLength(1);
    });

    it("sends a fluid tick a feature asked for in a neighbor to that neighbor's chunk", () => {
        const view = openView(0, 0);
        view.scheduleFluidTick({ x: 3, y: 40, z: 5 });
        view.scheduleFluidTick({ x: 17, y: 41, z: 6 });
        view.markForPostProcessing({ x: 18, y: 42, z: 7 });

        const patches = view.takePatches();
        const east = patchFor(patches, 1, 0);
        const eastTicks = [
            { x: 17, y: 41, z: 6 },
            { x: 18, y: 42, z: 7, postProcess: true }
        ];
        expect(patchFor(patches, 0, 0).fluidTicks).toEqual([{ x: 3, y: 40, z: 5 }]);
        expect(east.fluidTicks).toEqual(eastTicks);

        // The neighbor's merge keeps them, and its chunk is the only one that carries them.
        const destination = terrainTile(1, 0);
        destination.applyPatch(east);
        expect(destination.centerFluidTicks()).toEqual(eastTicks);
    });

    it("marks a block's post-process position the way Java's WorldGenRegion.setBlock does", () => {
        const patch = patchOf([0, 0], [0, 0], (view) => {
            view.setBlock({ x: 2, y: 10, z: 3 }, { name: 'minecraft:magma_block', properties: {} });
            view.setBlock({ x: 4, y: 11, z: 5 }, { name: 'minecraft:soul_sand', properties: {} });
            view.setBlock({ x: 6, y: 12, z: 7 }, { name: 'minecraft:red_mushroom', properties: {} });
            view.setBlock({ x: 8, y: 13, z: 9 }, STONE);
            // An ore vein writes past WorldGenRegion.setBlock in Java and marks nothing.
            view.setBlock(
                { x: 10, y: 14, z: 11 },
                { name: 'minecraft:magma_block', properties: {} },
                { postProcess: false }
            );
            // A template writes the Bedrock spelling.
            view.writeBedrock(12, 15, 13, { name: 'minecraft:magma', states: {} });
            view.markPostProcessOf(12, 15, 13, 'minecraft:magma');
        });

        expect(patch.fluidTicks).toEqual([
            { x: 2, y: 11, z: 3, postProcess: true },
            { x: 4, y: 12, z: 5, postProcess: true },
            { x: 6, y: 12, z: 7, postProcess: true },
            { x: 12, y: 16, z: 13, postProcess: true }
        ]);
    });

    it('marks what a structure piece wrote', () => {
        const patch = patchOf([0, 0], [0, 0], (view) => {
            view.withStructureWrites(() => {
                view.write(4, 64, 4, { name: 'minecraft:nether_bricks', properties: {} });
                view.write(4, 65, 4, AIR);
            });
            view.write(5, 64, 4, STONE);
        });

        expect(patch.blocks).toHaveLength(3);
        // The carved air counts too: a corridor is as much the structure's as its walls.
        expect(patch.structureBlocks).toEqual([
            { x: 4, y: 64, z: 4 },
            { x: 4, y: 65, z: 4 }
        ]);
    });

    it('lets a feature of the same pass take a mark away, as it saw the structure’s block', () => {
        const patch = patchOf([0, 0], [0, 0], (view) => {
            view.withStructureWrites(() => view.write(4, 64, 4, { name: 'minecraft:nether_bricks', properties: {} }));
            view.write(4, 64, 4, STONE);
        });

        expect(patch.structureBlocks).toEqual([]);
    });
});

/** What one chunk gets from a {@link PlainPass}, with a view's packed blocks written out. */
interface PlainPatch {
    readonly chunkX: number;
    readonly chunkZ: number;
    readonly blocks: Array<RegionBlockPosition & { readonly block: RegionBlock }>;
    readonly structureBlocks: RegionBlockPosition[];
    readonly blockEntityRemovals: RegionBlockPosition[];
    readonly blockEntities: RegionBlockEntity[];
    readonly entitySpawns: RegionEntitySpawn[];
    readonly fluidTicks: RegionFluidTick[];
}

/** A pass modeled without any of the view's shortcuts: a map per thing it keeps, and scans for heights. */
class PlainPass {
    private readonly writes = new Map<string, { readonly block: RegionBlock }>();
    private readonly structure = new Set<string>();
    private readonly standing = new Set<string>();
    private readonly removed = new Set<string>();
    private readonly attached = new Map<string, RegionBlockEntity>();
    private readonly spawns: RegionEntitySpawn[] = [];
    private readonly ticks: RegionFluidTick[] = [];

    public constructor(
        private readonly tiles: readonly GenerationRegion[],
        private readonly blocks: typeof VIEW_OPTIONS.blocks
    ) {
        for (const tile of tiles) {
            for (const { x, y, z } of tile.centerBlockEntities()) this.standing.add(`${x},${y},${z}`);
        }
    }

    private terrainAt(x: number, y: number, z: number): BlockState {
        // The tiles come in rows of z around chunk 0, 0, and each answers air outside itself.
        return this.tiles[((x >> 4) + 1) * 3 + (z >> 4) + 1]?.stateAt(x, y, z) ?? AIR;
    }

    public stateAt(x: number, y: number, z: number): BlockState {
        return this.writes.get(`${x},${y},${z}`)?.block.java ?? this.terrainAt(x, y, z);
    }

    public write(x: number, y: number, z: number, block: RegionBlock, structure: boolean): void {
        const key = `${x},${y},${z}`;
        this.writes.set(key, { block });
        if (structure) this.structure.add(key);
        else this.structure.delete(key);
        if (this.standing.delete(key)) this.removed.add(key);
        this.attached.delete(key);
    }

    public attach(entity: RegionBlockEntity): void {
        const key = `${entity.x},${entity.y},${entity.z}`;
        this.standing.add(key);
        this.removed.delete(key);
        this.attached.set(key, entity);
    }

    public spawn(spawn: RegionEntitySpawn): void {
        this.spawns.push(spawn);
    }

    public tick(tick: RegionFluidTick): void {
        this.ticks.push(tick);
    }

    public heightAt(type: HeightmapType, x: number, z: number): number {
        for (let y = MIN_Y + HEIGHT - 1; y >= MIN_Y; y--) {
            const state = type.endsWith('_WG') ? this.terrainAt(x, y, z) : this.stateAt(x, y, z);
            const solid = this.blocks.isSolid(state);
            const moves = solid || this.blocks.fluid(state) !== 'empty';
            const counts = {
                WORLD_SURFACE: !this.blocks.isAir(state),
                WORLD_SURFACE_WG: !this.blocks.isAir(state),
                OCEAN_FLOOR: solid,
                OCEAN_FLOOR_WG: solid,
                MOTION_BLOCKING: moves,
                MOTION_BLOCKING_NO_LEAVES: moves && !this.blocks.hasTag(state, 'minecraft:leaves')
            } satisfies Record<HeightmapType, boolean>;
            if (counts[type]) return y + 1;
        }
        return MIN_Y;
    }

    /** What each chunk gets, in the order the pass first reached the chunks. */
    public patches(): PlainPatch[] {
        const patches = new Map<string, PlainPatch>();
        const patchAt = (x: number, z: number) => {
            const key = `${x >> 4},${z >> 4}`;
            const patch = patches.get(key) ?? this.emptyPatch(x >> 4, z >> 4);
            patches.set(key, patch);
            return patch;
        };
        const positions = (keys: Iterable<string>): RegionBlockPosition[] =>
            [...keys].map((key) => {
                const [x = 0, y = 0, z = 0] = key.split(',').map(Number);
                return { x, y, z };
            });
        for (const [key, { block }] of this.writes) {
            for (const position of positions([key]))
                patchAt(position.x, position.z).blocks.push({ ...position, block });
        }
        for (const position of positions(this.structure)) {
            patchAt(position.x, position.z).structureBlocks.push(position);
        }
        for (const position of positions(this.removed)) {
            patchAt(position.x, position.z).blockEntityRemovals.push(position);
        }
        for (const entity of this.attached.values()) patchAt(entity.x, entity.z).blockEntities.push(entity);
        for (const spawn of this.spawns) patchAt(Math.floor(spawn.x), Math.floor(spawn.z)).entitySpawns.push(spawn);
        for (const tick of this.ticks) patchAt(tick.x, tick.z).fluidTicks.push(tick);
        return [...patches.values()];
    }

    private emptyPatch(chunkX: number, chunkZ: number): PlainPatch {
        return {
            chunkX,
            chunkZ,
            blocks: [],
            structureBlocks: [],
            blockEntityRemovals: [],
            blockEntities: [],
            entitySpawns: [],
            fluidTicks: []
        };
    }
}

describe('a view against a plain model of one', () => {
    const blocks = createJavaBlockOracle(new Map([['minecraft:leaves', { values: ['minecraft:oak_leaves'] }]]));
    const STATES: readonly BlockState[] = [
        STONE,
        AIR,
        { name: 'minecraft:cave_air', properties: {} },
        { name: 'minecraft:water', properties: { level: '0' } },
        { name: 'minecraft:oak_leaves', properties: { distance: '1', persistent: 'false', waterlogged: 'false' } },
        { name: 'minecraft:oak_log', properties: { axis: 'y' } },
        { name: 'minecraft:short_grass', properties: {} },
        { name: 'minecraft:chest', properties: { facing: 'north', type: 'single', waterlogged: 'false' } }
    ];
    const BONE: BedrockBlockState = { name: 'minecraft:bone_block', states: { pillar_axis: 'y', deprecated: 0 } };
    const BONE_BLOCK: RegionBlock = {
        java: { name: 'minecraft:bone_block', properties: { axis: 'y' } },
        bedrock: BONE
    };
    /** Few columns and levels, so writes meet each other, spread over a tile border. */
    const COLUMNS = [14, 15, 16, -1, 0] as const;

    const randomTiles = (random: WorldgenRandom) =>
        tilesAround(0, 0, (tile, minX, minZ) => {
            for (const x of COLUMNS) {
                for (const z of COLUMNS) {
                    if (x >> 4 !== minX >> 4 || z >> 4 !== minZ >> 4) continue;
                    for (let y = 60; y < 70; y++) {
                        const state = STATES[random.nextIntBounded(STATES.length)]!;
                        tile.writeName(x, y, z, state.name);
                    }
                }
            }
        });

    /** Does one random pass to a view and to the model, comparing every read along the way. */
    const run = (seed: bigint, views: FeatureViews): void => {
        const random = new WorldgenRandom(seed);
        const tiles = randomTiles(random);
        const view = views.open(
            0,
            0,
            tiles.map((tile) => tile.workerInput()),
            () => 'minecraft:plains'
        );
        const model = new PlainPass(tiles, blocks);
        const pick = <T>(from: readonly T[]): T => from[random.nextIntBounded(from.length)]!;

        for (let step = 0; step < 400; step++) {
            const [x, y, z] = [pick(COLUMNS), 58 + random.nextIntBounded(14), pick(COLUMNS)];
            switch (random.nextIntBounded(8)) {
                case 0:
                case 1: {
                    const state = pick(STATES);
                    view.write(x, y, z, state);
                    model.write(x, y, z, { java: state }, false);
                    break;
                }
                case 2: {
                    const state = pick(STATES);
                    view.withStructureWrites(() => view.write(x, y, z, state));
                    model.write(x, y, z, { java: state }, true);
                    break;
                }
                case 3:
                    view.writeBedrock(x, y, z, BONE);
                    model.write(x, y, z, BONE_BLOCK, false);
                    break;
                case 4:
                    view.setBlockEntity({ x, y, z }, { id: 'minecraft:chest' });
                    model.attach({ x, y, z, request: { id: 'minecraft:chest' } });
                    break;
                case 5:
                    view.spawnEntityAt('minecraft:pig', x + 0.25, y, z + 0.75, step);
                    model.spawn({ type: 'minecraft:pig', x: x + 0.25, y, z: z + 0.75, yaw: step });
                    break;
                case 6:
                    view.scheduleFluidTick({ x, y, z });
                    model.tick({ x, y, z });
                    break;
                default:
                    view.markForPostProcessing({ x, y, z });
                    model.tick({ x, y, z, postProcess: true });
            }

            const at = [pick(COLUMNS), 58 + random.nextIntBounded(14), pick(COLUMNS)] as const;
            expect(view.stateAt(...at)).toEqual(model.stateAt(...at));
            const heightmap = pick(HEIGHTMAPS);
            expect([heightmap, view.getHeight(heightmap, at[0], at[2])]).toEqual([
                heightmap,
                model.heightAt(heightmap, at[0], at[2])
            ]);
        }

        const patches = view.takePatches();
        expect(patches.map((patch) => ({ ...patch, blocks: writesOf(patch) }))).toEqual(model.patches());
    };

    it('gives the same reads and the same patches, pass after pass on the same buffers', () => {
        const views = new FeatureViews({ ...VIEW_OPTIONS, blocks });
        for (let seed = 1n; seed <= 12n; seed++) run(seed, views);
    });

    it('answers whether a box of columns reaches a height as asking every column does', () => {
        const random = new WorldgenRandom(5n);
        const views = new FeatureViews({ ...VIEW_OPTIONS, blocks });
        const terrain = randomTiles(random);
        // A lone pillar that a box can take in from between two others.
        terrain[4]!.writeName(4, 75, 8, 'minecraft:stone');
        const tiles = terrain.map((tile) => tile.workerInput());
        const view = views.open(0, 0, tiles, () => 'minecraft:plains');
        // Taller than any terrain around, one in the middle of a tile and one on each edge of the view.
        for (const [x, z] of [
            [20, 20],
            [-16, 5],
            [31, 5],
            [5, -16],
            [5, 31]
        ] as const)
            view.write(x, 80, z, STONE);

        const answers = [0, 0];
        for (let step = 0; step < 600; step++) {
            const heightmap = HEIGHTMAPS[step % HEIGHTMAPS.length]!;
            const y =
                random.nextIntBounded(4) === 0 ? MIN_Y - 1 + random.nextIntBounded(3) : 58 + random.nextIntBounded(25);
            const minX = -20 + random.nextIntBounded(50);
            const minZ = -20 + random.nextIntBounded(50);
            const maxX = minX + random.nextIntBounded(28);
            const maxZ = minZ + random.nextIntBounded(28);
            const reaches = view.reachesHeight(heightmap, y, minX, minZ, maxX, maxZ);

            let expected = false;
            for (let x = minX; x <= maxX; x++) {
                for (let z = minZ; z <= maxZ; z++) expected ||= view.getHeight(heightmap, x, z) >= y;
            }
            expect([heightmap, y, minX, minZ, maxX, maxZ, reaches]).toEqual([
                heightmap,
                y,
                minX,
                minZ,
                maxX,
                maxZ,
                expected
            ]);
            answers[Number(reaches)]!++;
        }
        expect(Math.min(...answers)).toBeGreaterThan(50);
    });
});
