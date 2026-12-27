import type { BlockEntityRequest, BlockState, HeightmapType } from '@jsprismarine/features';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import type { JavaStructureTemplate, JavaTemplateBlock } from '@jsprismarine/structures';
import type { BoundingBox } from '@jsprismarine/structures';
import { createLegacyRandom } from '@jsprismarine/structures';
import { describe, expect, it } from 'vitest';

import { buildIgloo, buildNetherFossil, buildOceanRuin, buildShipwreck } from './javaStructureLegacyTemplates';
import { buildRuinedPortal } from './javaStructureRuinedPortal';
import type { StructureBuildContext, StructureLayout } from './javaStructureStarts';
import { createStructureTemplateStore } from './javaStructureTemplatePiece';
import type { TemplateSource } from './javaTemplatePlacement';
import type { StructureLevel, StructurePiece, StructureWriter } from './javaStructureWorld';

/** The flat terrain every case here is laid out against. */
const GROUND = 70;

/**
 * Seeds far apart from each other.
 *
 * `java.util.Random` scrambles a seed by one exclusive-or and one step, so two seeds a few
 * apart agree on their first draw to four decimal places. A test that wants two different
 * structures has to ask for seeds that are actually different.
 */
const SPREAD_SEEDS = [1, 7919, 104_729, 1_299_709, 15_485_863, 179_424_673, 2_038_074_743, 1_111_111_111];

/**
 * A template of one block type filling a box, with an optional data marker in a corner.
 *
 * The builders care about a template's extent, its markers and the states it carries, so one
 * shape with a parameterized size covers every structure in this file.
 */
const template = (
    sizeX: number,
    sizeY: number,
    sizeZ: number,
    block: string,
    marker?: string
): JavaStructureTemplate => {
    const blocks: JavaTemplateBlock[] = [];
    for (let x = 0; x < sizeX; x++) {
        for (let y = 0; y < sizeY; y++) {
            for (let z = 0; z < sizeZ; z++) blocks.push({ pos: [x, y, z], state: 0 });
        }
    }

    if (marker !== undefined) {
        const nbt = new NBTTagCompound();
        nbt.addValue('mode', new Types.StringVal('DATA'));
        nbt.addValue('metadata', new Types.StringVal(marker));
        blocks.push({ pos: [0, sizeY - 1, 0], state: 1, nbt });
    }

    return {
        size: [sizeX, sizeY, sizeZ],
        palette: [
            { name: block, properties: {} },
            { name: 'minecraft:structure_block', properties: { mode: 'data' } }
        ],
        blocks,
        entities: [],
        paletteKeySpelling: 'id'
    };
};

/** A source that answers every identifier with the same shape, so a builder always finds one. */
const sourceOf = (build: (identifier: string) => JavaStructureTemplate | undefined): TemplateSource => ({
    template: build,
    processorList: () => undefined
});

/** Flat terrain of stone up to {@link GROUND}, water above it when the case asks for an ocean. */
const levelOf = (options: { flooded?: boolean; cold?: boolean } = {}): StructureLevel => ({
    minY: -64,
    height: 384,
    seaLevel: 63,
    baseHeight: (_x, _z, heightmap: HeightmapType) =>
        options.flooded === true && heightmap !== 'OCEAN_FLOOR_WG' ? 64 : GROUND + 1,
    baseBlock: (_x, y) => ({
        name:
            y <= GROUND ? 'minecraft:stone' : options.flooded === true && y < 64 ? 'minecraft:water' : 'minecraft:air',
        properties: {}
    }),
    noiseBiome: () => 'minecraft:plains',
    coldEnoughToSnow: () => options.cold === true
});

/** What a writer was asked to do, which is what every assertion here reads. */
interface Written {
    readonly blocks: Map<string, string>;
    readonly entities: { x: number; y: number; z: number; request: BlockEntityRequest }[];
    readonly writer: StructureWriter;
}

const writerOf = (level: StructureLevel, existing = 'minecraft:stone'): Written => {
    const blocks = new Map<string, string>();
    const entities: Written['entities'] = [];
    const writer: StructureWriter = {
        level,
        blockAt: (x, y, z) => ({
            name: blocks.get(`${x},${y},${z}`) ?? (y <= GROUND ? existing : 'minecraft:air'),
            properties: {}
        }),
        setBlock: (x, y, z, state: BlockState) => {
            blocks.set(`${x},${y},${z}`, state.name);
            return true;
        },
        setBedrockBlock: (x, y, z, state) => {
            blocks.set(`${x},${y},${z}`, state.name);
            return true;
        },
        setBlockEntity: (x, y, z, request) => entities.push({ x, y, z, request }),
        spawnEntity: () => undefined,
        heightAt: (heightmap, x, z) => level.baseHeight(x, z, heightmap),
        hasTag: () => false
    };

    return { blocks, entities, writer };
};

const contextOf = (
    definition: Record<string, unknown>,
    source: TemplateSource,
    seed: number,
    level = levelOf()
): StructureBuildContext => ({
    id: 'minecraft:test',
    definition,
    chunkX: 2,
    chunkZ: -3,
    seed: BigInt(seed),
    random: createLegacyRandom(seed),
    level,
    templates: createStructureTemplateStore(source),
    pool: () => undefined,
    startRandom: () => createLegacyRandom(0)
});

/**
 * A builder's layout with its deferred pieces assembled.
 *
 * Assembling draws from the context's stream, so every case here assembles once and reads the
 * result, the way `StructureStartSource` does after the biome check.
 */
const laidOut = (layout: StructureLayout | undefined) =>
    layout === undefined ? undefined : { origin: layout.origin, pieces: layout.pieces() };

/** Runs every piece of a layout and reports what landed. */
const placed = (layout: { readonly pieces: readonly StructurePiece[] }, level = levelOf()): Written => {
    const written = writerOf(level);
    for (const piece of layout.pieces) piece.place(written.writer, createLegacyRandom(7));
    return written;
};

describe('buildShipwreck', () => {
    const hull = sourceOf(() => template(8, 6, 20, 'minecraft:oak_planks', 'supply_chest'));

    it('sinks an open-water hull onto the ocean floor', () => {
        const layout = laidOut(buildShipwreck(contextOf({ is_beached: false }, hull, 42, levelOf({ flooded: true }))));

        expect(layout).toBeDefined();
        expect(layout!.pieces).toHaveLength(1);
        // The sea floor is flat here, so the average of the footprint is the floor itself.
        expect(layout!.pieces[0]!.boundingBox.minY).toBe(GROUND + 1);
    });

    it('buries a beached hull into the shore rather than resting it on top', () => {
        const layout = laidOut(buildShipwreck(contextOf({ is_beached: true }, hull, 42)));

        expect(layout).toBeDefined();
        expect(layout!.pieces[0]!.boundingBox.minY).toBeLessThan(GROUND + 1);
    });

    it('gives a supply chest its loot table', () => {
        const layout = laidOut(buildShipwreck(contextOf({ is_beached: true }, hull, 42)))!;
        const written = placed(layout);

        expect(written.entities.map((entry) => entry.request.lootTable)).toContain('minecraft:chests/shipwreck_supply');
    });

    it('lays the same hull out for the same seed and turns it differently for others', () => {
        const boxOf = (seed: number) =>
            JSON.stringify(
                laidOut(buildShipwreck(contextOf({ is_beached: false }, hull, seed)))?.pieces[0]?.boundingBox
            );

        expect(boxOf(42)).toBe(boxOf(42));
        expect(new Set(SPREAD_SEEDS.map(boxOf)).size).toBeGreaterThan(1);
    });
});

describe('buildIgloo', () => {
    const igloo = sourceOf((identifier) =>
        identifier === 'minecraft:igloo/top'
            ? template(7, 5, 8, 'minecraft:snow_block', 'chest')
            : template(3, 4, 3, 'minecraft:stone_bricks')
    );

    it('settles the dome onto the surface', () => {
        const layout = laidOut(buildIgloo(contextOf({}, igloo, 11)))!;
        const dome = layout.pieces.at(-1)!;

        // The generation point is the topmost ground block, which is where the biome is read.
        expect(layout.origin.y).toBe(GROUND);
        expect(dome.boundingBox.minY).toBe(GROUND);
    });

    it('digs a basement under some igloos and not others', () => {
        const counts = SPREAD_SEEDS.map((seed) => laidOut(buildIgloo(contextOf({}, igloo, seed)))!.pieces.length);

        expect(counts.some((count) => count === 1)).toBe(true);
        expect(counts.some((count) => count > 1)).toBe(true);
    });

    it('gives the basement chest its loot table', () => {
        const withBasement = SPREAD_SEEDS.map((seed) => laidOut(buildIgloo(contextOf({}, igloo, seed)))!).find(
            (layout) => layout.pieces.length > 1
        )!;

        expect(placed(withBasement).entities.map((entry) => entry.request.lootTable)).toContain(
            'minecraft:chests/igloo_chest'
        );
    });
});

describe("the igloo's hatch", () => {
    /** A wool dome with one blue block where Java's `IglooPiece` puts the hatch, (3, 0, 5). */
    const marked = (): JavaStructureTemplate => {
        const dome = template(7, 5, 8, 'minecraft:white_wool');
        return {
            ...dome,
            palette: [...dome.palette, { name: 'minecraft:blue_wool', properties: {} }],
            blocks: dome.blocks.map((block) =>
                block.pos[0] === 3 && block.pos[1] === 0 && block.pos[2] === 5 ? { ...block, state: 2 } : block
            )
        };
    };
    const igloo = sourceOf((identifier) =>
        identifier === 'minecraft:igloo/top' ? marked() : template(3, 4, 3, 'minecraft:stone_bricks')
    );

    it("caps the hole over ground with snow where the dome's template puts it, however it turned", () => {
        const domesAlone = Array.from({ length: 200 }, (_, seed) => laidOut(buildIgloo(contextOf({}, igloo, seed)))!)
            .filter((layout) => layout.pieces.length === 1)
            .slice(0, 8);
        expect(domesAlone).not.toHaveLength(0);

        for (const layout of domesAlone) {
            const names = [...placed(layout).blocks.values()];
            // The snow lands on the marked block and nowhere else.
            expect(names.filter((name) => name === 'minecraft:snow_block')).toHaveLength(1);
            expect(names).not.toContain('minecraft:blue_wool');
        }
    });
});

describe('buildOceanRuin', () => {
    const ruin = sourceOf(() => template(10, 8, 10, 'minecraft:stone_bricks', 'chest'));

    it('always takes a large ruin when the probability is one', () => {
        const layout = laidOut(
            buildOceanRuin(
                contextOf({ biome_temp: 'warm', large_probability: 1 }, ruin, 5)
                // The template store answers every identifier, so the size is the same either
                // way; the loot table is what the size decides.
            )
        )!;

        expect(placed(layout).entities.map((entry) => entry.request.lootTable)).toContain(
            'minecraft:chests/underwater_ruin_big'
        );
    });

    it('takes a small ruin when the probability is zero', () => {
        const layout = laidOut(buildOceanRuin(contextOf({ biome_temp: 'cold', large_probability: 0 }, ruin, 5)))!;

        expect(placed(layout).entities.map((entry) => entry.request.lootTable)).toContain(
            'minecraft:chests/underwater_ruin_small'
        );
    });

    it('rests the ruin on top of a level sea floor', () => {
        const layout = laidOut(buildOceanRuin(contextOf({ biome_temp: 'cold', large_probability: 0 }, ruin, 5)))!;

        // Java's `getHeight` keeps the floor heightmap's height, the first block above the
        // ground, unless enough of the footprint drops more than two blocks below it.
        expect(layout.pieces[0]!.boundingBox.minY).toBe(GROUND + 1);
    });
});

describe('buildNetherFossil', () => {
    const fossil = sourceOf(() => template(5, 4, 5, 'minecraft:bone_block'));

    /** A nether cavern: lava up to the sea, a netherrack shelf, open air and a netherrack roof. */
    const NETHER_SEA = 32;
    const SHELF = 50;
    const ROOF = 90;
    const cavern = (shelf: 'minecraft:netherrack' | 'minecraft:soul_sand' | 'minecraft:lava'): StructureLevel => ({
        minY: 0,
        height: 128,
        seaLevel: NETHER_SEA,
        baseHeight: () => ROOF,
        baseBlock: (_x, y) => ({
            name:
                y <= NETHER_SEA
                    ? 'minecraft:lava'
                    : y === SHELF
                      ? shelf
                      : y < SHELF || y >= ROOF
                        ? 'minecraft:netherrack'
                        : 'minecraft:air',
            properties: {}
        }),
        noiseBiome: () => 'minecraft:soul_sand_valley'
    });

    /** Draws its height from the open air between the shelf and the roof. */
    const OPEN_AIR = {
        height: { type: 'minecraft:uniform', min_inclusive: { absolute: 60 }, max_inclusive: { absolute: 80 } }
    };

    it('rests on the floor below the drawn height rather than hanging at it', () => {
        for (const seed of SPREAD_SEEDS) {
            const layout = laidOut(
                buildNetherFossil(contextOf(OPEN_AIR, fossil, seed, cavern('minecraft:netherrack')))
            )!;

            // Java's origin is the floor block itself, under the first air above it.
            expect(layout.origin.y).toBe(SHELF);
            expect(layout.pieces[0]!.boundingBox.minY).toBe(SHELF);
        }
    });

    it('takes soul sand as a floor', () => {
        const layout = buildNetherFossil(contextOf(OPEN_AIR, fossil, 3, cavern('minecraft:soul_sand')));

        expect(layout?.origin.y).toBe(SHELF);
    });

    it('starts nothing when the column has no floor above the lava sea', () => {
        expect(buildNetherFossil(contextOf(OPEN_AIR, fossil, 3, cavern('minecraft:lava')))).toBeUndefined();
    });

    it('draws its position inside the start chunk and stands the bones there', () => {
        const columns = new Set<string>();
        for (const seed of SPREAD_SEEDS) {
            const layout = laidOut(
                buildNetherFossil(contextOf(OPEN_AIR, fossil, seed, cavern('minecraft:netherrack')))
            )!;
            const { x, z } = layout.origin;
            columns.add(`${x},${z}`);

            expect(x >> 4).toBe(2);
            expect(z >> 4).toBe(-3);
            expect([...placed(layout).blocks.values()]).toContain('minecraft:bone_block');
        }

        expect(columns.size).toBeGreaterThan(1);
    });
});

describe('buildRuinedPortal', () => {
    const portal = sourceOf(() => template(8, 6, 8, 'minecraft:obsidian'));

    const setup = (overrides: Record<string, unknown> = {}) => ({
        setups: [
            {
                placement: 'on_land_surface',
                air_pocket_probability: 0,
                mossiness: 0,
                overgrown: false,
                vines: false,
                can_be_cold: false,
                replace_with_blackstone: false,
                weight: 1,
                ...overrides
            }
        ]
    });

    it('rests a surface portal on the terrain and spreads netherrack around it', () => {
        const layout = laidOut(buildRuinedPortal(contextOf(setup(), portal, 17)))!;
        const written = placed(layout);

        // One piece, as Java's: the netherrack is the portal's own step after its template.
        expect(layout.pieces).toHaveLength(1);
        expect([...written.blocks.values()]).toContain('minecraft:obsidian');
        expect([...written.blocks.values()]).toContain('minecraft:netherrack');
    });

    it('places itself whole from the chunk that holds its center and from no other', () => {
        const centerOf = (box: BoundingBox): readonly [number, number] => [
            box.minX + Math.trunc((box.maxX - box.minX + 1) / 2),
            box.minZ + Math.trunc((box.maxZ - box.minZ + 1) / 2)
        ];
        /** Whether a portal reaches past the chunk that holds its center, which this needs. */
        const crosses = (box: BoundingBox): boolean => {
            const [x, z] = centerOf(box);
            return (
                box.minX >> 4 !== x >> 4 ||
                box.maxX >> 4 !== x >> 4 ||
                box.minZ >> 4 !== z >> 4 ||
                box.maxZ >> 4 !== z >> 4
            );
        };
        const layout = Array.from({ length: 64 }, (_, seed) =>
            laidOut(buildRuinedPortal(contextOf(setup(), portal, seed)))!
        ).find((candidate) => crosses(candidate.pieces[0]!.boundingBox))!;
        const box = layout.pieces[0]!.boundingBox;
        const [centerX, centerZ] = centerOf(box);
        const chunkAt = (chunkX: number, chunkZ: number): BoundingBox => ({
            minX: chunkX * 16,
            minY: -64,
            minZ: chunkZ * 16,
            maxX: chunkX * 16 + 15,
            maxY: 319,
            maxZ: chunkZ * 16 + 15
        });
        const inside = (clip: BoundingBox, x: number, y: number, z: number): boolean =>
            x >= clip.minX && x <= clip.maxX && y >= clip.minY && y <= clip.maxY && z >= clip.minZ && z <= clip.maxZ;
        /** A writer that drops what lands outside its box, as the region's does, until widened. */
        const clipped = (written: Written, chunk: BoundingBox, clip: BoundingBox): StructureWriter => ({
            ...written.writer,
            chunkBox: chunk,
            setBlock: (x, y, z, state) => inside(clip, x, y, z) && written.writer.setBlock(x, y, z, state),
            setBedrockBlock: (x, y, z, state) =>
                inside(clip, x, y, z) && written.writer.setBedrockBlock(x, y, z, state),
            widened: (wider) =>
                clipped(written, chunk, {
                    minX: Math.min(clip.minX, wider.minX),
                    minY: Math.min(clip.minY, wider.minY),
                    minZ: Math.min(clip.minZ, wider.minZ),
                    maxX: Math.max(clip.maxX, wider.maxX),
                    maxY: Math.max(clip.maxY, wider.maxY),
                    maxZ: Math.max(clip.maxZ, wider.maxZ)
                })
        });
        const placeFrom = (chunk: BoundingBox): Written => {
            const written = writerOf(levelOf());
            layout.pieces[0]!.place(clipped(written, chunk, chunk), createLegacyRandom(7));
            return written;
        };
        const home = chunkAt(Math.floor(centerX / 16), Math.floor(centerZ / 16));
        const frame = (written: Written): string[] =>
            [...written.blocks.entries()].filter(([, name]) => name.endsWith('obsidian')).map(([at]) => at);

        const fromHome = frame(placeFrom(home));
        // The whole frame, as a writer that clips nothing places it.
        expect(fromHome.sort()).toEqual(frame(placed(layout)).sort());
        expect(
            fromHome.some((at) => {
                const [x, y, z] = at.split(',').map(Number);
                return !inside(home, x!, y!, z!);
            })
        ).toBe(true);
        expect(placeFrom(chunkAt(Math.floor(centerX / 16) + 1, Math.floor(centerZ / 16))).blocks.size).toBe(0);
    });

    it('sinks a partly buried portal below the surface', () => {
        const surface = buildRuinedPortal(contextOf(setup(), portal, 17))!;
        // Seed 15485863 draws a low enough `random(2, 8)` that the portal starts below the
        // surface; seed 17 lands exactly on it. Use a burying seed so the case actually sinks.
        const buried = buildRuinedPortal(contextOf(setup({ placement: 'partly_buried' }), portal, 15485863))!;

        expect(buried.origin.y).toBeLessThan(surface.origin.y);
    });

    it('draws between two setups rather than always taking the first', () => {
        const both = {
            setups: [
                { ...setup().setups[0], placement: 'underground', weight: 0.5 },
                { ...setup().setups[0], placement: 'on_land_surface', weight: 0.5 }
            ]
        };
        const heights = SPREAD_SEEDS.map((seed) => buildRuinedPortal(contextOf(both, portal, seed))!.origin.y);

        expect(new Set(heights).size).toBeGreaterThan(1);
    });

    it('reports nothing for a structure with no setups', () => {
        expect(buildRuinedPortal(contextOf({}, portal, 17))).toBeUndefined();
    });
});
