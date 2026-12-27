/**
 * What a template piece carries into a chunk besides its blocks.
 *
 * The templates are hand-built, so each case says what one saved block entity or one saved
 * entity is supposed to become rather than asserting against whatever Mojang shipped. The real
 * files are covered by `javaStructures.test.ts`, which runs against the server jar.
 */
import BinaryStream from '@jsprismarine/binaryutils';
import type { BlockEntityRequest, BlockState } from '@jsprismarine/features';
import { ByteOrder, NBTTagCompound, Types } from '@jsprismarine/nbt';
import { bedrockBlockStateToJava, javaBlockStateToBedrock } from '@jsprismarine/mapping';
import type { BedrockBlockState } from '@jsprismarine/structures';
import { createLegacyRandom } from '@jsprismarine/structures';
import { describe, expect, it } from 'vitest';

import { chunkWriteBox } from './javaStructureRegion';
import type { TemplatePieceOptions } from './javaStructureTemplatePiece';
import { createStructureTemplateStore, TemplatePiece } from './javaStructureTemplatePiece';
import { createTemplateSource } from './javaStructureTemplates';
import type { StructureLevel, StructureWriter } from './javaStructureWorld';
import { boxContains, structurePieceFromPlan, structurePiecePlanOf } from './javaStructureWorld';

type Tag = NBTTagCompound | Set<unknown> | Types.StringVal | Types.NumberVal | Types.FloatVal;

const int = (value: number) => new Types.NumberVal(value);
const str = (value: string) => new Types.StringVal(value);
const float = (value: number) => new Types.FloatVal(value);
const triple = (x: number, y: number, z: number) => new Set([int(x), int(y), int(z)]);
const doubles = (x: number, y: number, z: number) => new Set([float(x), float(y), float(z)]);

const compound = (children: Record<string, Tag>, name = ''): NBTTagCompound => {
    const tag = new NBTTagCompound(name);
    for (const [key, value] of Object.entries(children)) {
        if (value instanceof NBTTagCompound) value.setName(key);
        tag.addValue(key, value);
    }
    return tag;
};

const encode = (root: NBTTagCompound): Buffer => {
    const stream = new BinaryStream();
    root.writeToStream(stream, ByteOrder.BIG_ENDIAN);
    return stream.getBuffer();
};

/**
 * A three by one by three room holding a chest, a vault and a villager.
 *
 * The chest carries its table at the top level the way every container does; the vault carries
 * its own a level down inside `config`, which is the shape a trial chamber's reward uses.
 */
const roomTemplate = () =>
    encode(
        compound({
            DataVersion: int(5023),
            size: triple(3, 1, 3),
            palette: new Set([
                compound({ id: str('minecraft:stone') }),
                compound({ id: str('minecraft:chest'), properties: compound({ facing: str('north') }) }),
                compound({ id: str('minecraft:vault'), properties: compound({ facing: str('north') }) })
            ]),
            blocks: new Set([
                compound({ pos: triple(0, 0, 0), state: int(0) }),
                compound({
                    pos: triple(1, 0, 0),
                    state: int(1),
                    nbt: compound({
                        id: str('minecraft:chest'),
                        LootTable: str('minecraft:chests/village/village_plains_house')
                    })
                }),
                compound({
                    pos: triple(2, 0, 0),
                    state: int(2),
                    nbt: compound({
                        id: str('minecraft:vault'),
                        config: compound({ loot_table: str('minecraft:chests/trial_chambers/reward') })
                    })
                })
            ]),
            entities: new Set([
                compound({
                    pos: doubles(2.5, 0, 2.5),
                    blockPos: triple(2, 0, 2),
                    nbt: compound({ id: str('minecraft:villager'), Rotation: new Set([float(90), float(0)]) })
                })
            ])
        })
    );

const TEMPLATE = 'test:room';

/**
 * A one-block template holding the plains house's entrance jigsaw: the block the street meets,
 * which stands in for an east-facing doorstep stair once the house is placed.
 */
const doorstepTemplate = () =>
    encode(
        compound({
            DataVersion: int(5023),
            size: triple(1, 1, 1),
            palette: new Set([
                compound({ id: str('minecraft:jigsaw'), properties: compound({ orientation: str('west_up') }) })
            ]),
            blocks: new Set([
                compound({
                    pos: triple(0, 0, 0),
                    state: int(0),
                    nbt: compound({
                        id: str('minecraft:jigsaw'),
                        name: str('minecraft:building_entrance'),
                        target: str('minecraft:building_entrance'),
                        pool: str('minecraft:empty'),
                        joint: str('aligned'),
                        final_state: str(
                            'minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]'
                        )
                    })
                })
            ]),
            entities: new Set()
        })
    );

const DOORSTEP = 'test:doorstep';

const store = () =>
    createStructureTemplateStore(
        createTemplateSource(
            () =>
                new Map([
                    [TEMPLATE, roomTemplate()],
                    [DOORSTEP, doorstepTemplate()]
                ]),
            new Map()
        )
    );

const level: StructureLevel = {
    minY: -64,
    height: 384,
    seaLevel: 63,
    baseHeight: () => 64,
    baseBlock: () => ({ name: 'minecraft:stone', properties: {} }),
    noiseBiome: () => 'minecraft:plains'
};

interface Recorded {
    readonly blockEntities: { x: number; y: number; z: number; request: BlockEntityRequest }[];
    readonly spawns: { type: string; x: number; y: number; z: number; yaw: number }[];
    readonly blocks: { x: number; y: number; z: number; state: BedrockBlockState }[];
}

const place = (placement: Parameters<ReturnType<typeof store>['prepared']>[1], template = TEMPLATE): Recorded => {
    const recorded: Recorded = { blockEntities: [], spawns: [], blocks: [] };
    const writer: StructureWriter = {
        level,
        blockAt: () => ({ name: 'minecraft:air', properties: {} }),
        setBlock: () => true,
        setBedrockBlock: (x, y, z, state) => {
            recorded.blocks.push({ x, y, z, state });
            return true;
        },
        setBlockEntity: (x, y, z, request) => recorded.blockEntities.push({ x, y, z, request }),
        spawnEntity: (type, x, y, z, yaw) => recorded.spawns.push({ type, x, y, z, yaw }),
        heightAt: () => 64,
        hasTag: () => false
    };

    new TemplatePiece({ store: store(), template, position: [10, 64, 20], placement }).place(
        writer,
        createLegacyRandom(1n)
    );
    return recorded;
};

/** The Bedrock state a Java state maps to, so a test names directions in Java's vocabulary. */
const bedrockOf = (javaId: string, properties: Record<string, string>): BedrockBlockState => {
    const result = javaBlockStateToBedrock(javaId, properties);
    if (result.kind === 'unknown') throw new Error(`${javaId} is not a Java 26.3 block state`);
    return result.bedrock;
};

describe('a template piece', () => {
    it('turns the stair a jigsaw block stands in for with the rest of the house', () => {
        // Java replaces the jigsaw with its `final_state` and then turns every state, so the
        // doorstep faces the street whichever way the house was placed. The stair here is the
        // only block, so a stair facing east after a quarter turn is the bug the village showed.
        const stair = (facing: string) =>
            bedrockOf('minecraft:oak_stairs', { facing, half: 'bottom', shape: 'straight', waterlogged: 'false' });

        expect(place({}, DOORSTEP).blocks.map((block) => block.state)).toEqual([stair('east')]);
        expect(place({ rotation: 'clockwise_90' }, DOORSTEP).blocks.map((block) => block.state)).toEqual([
            stair('south')
        ]);
        expect(place({ rotation: 'counterclockwise_90' }, DOORSTEP).blocks.map((block) => block.state)).toEqual([
            stair('north')
        ]);
    });

    it('drops a terrain-matching piece onto the surface, one below, and leaves a rigid one where it is', () => {
        // Java adds a gravity processor for a `terrain_matching` element, which is what makes a
        // village street follow the ground instead of floating over a hollow at template height.
        const placeAt = (terrainMatching: boolean): number[] => {
            const ys: number[] = [];
            const writer: StructureWriter = {
                level,
                blockAt: () => ({ name: 'minecraft:air', properties: {} }),
                setBlock: () => true,
                setBedrockBlock: (_x, y) => {
                    ys.push(y);
                    return true;
                },
                setBlockEntity: () => {},
                spawnEntity: () => {},
                heightAt: () => 70,
                hasTag: () => false
            };
            new TemplatePiece({
                store: store(),
                template: DOORSTEP,
                position: [10, 64, 20],
                placement: {},
                terrainMatching
            }).place(writer, createLegacyRandom(1n));
            return ys;
        };

        expect(placeAt(false)).toEqual([64]);
        expect(placeAt(true)).toEqual([69]);
    });

    it('is rebuilt from its plan where it stood, without reading the template', () => {
        // The server thread rebuilds every start near a chunk for its terrain and its spawns, and
        // decoding each template there for the size it already knew was most of what that cost.
        let read = 0;
        const files = createTemplateSource(() => new Map([[TEMPLATE, roomTemplate()]]), new Map());
        const counted = createStructureTemplateStore({
            ...files,
            template: (identifier) => {
                read++;
                return files.template(identifier);
            }
        });

        for (const placement of [{}, { rotation: 'clockwise_90' }, { mirror: 'left_right' }] as const) {
            const piece = new TemplatePiece({ store: store(), template: TEMPLATE, position: [10, 64, 20], placement });
            const rebuilt = structurePieceFromPlan(structurePiecePlanOf(piece), { templates: counted });

            expect(rebuilt.boundingBox).toEqual(piece.boundingBox);
        }
        expect(read).toBe(0);
    });

    it('attaches the block entity a template block carries', () => {
        const { blockEntities } = place({});

        expect(blockEntities.map((entry) => entry.request.id)).toEqual(['minecraft:chest', 'minecraft:vault']);
        expect(blockEntities[0]).toMatchObject({ x: 11, y: 64, z: 20 });
    });

    it('reads a container loot table from the top level, and leaves a vault its own', () => {
        const tables = place({}).blockEntities.map((entry) => entry.request.lootTable);

        // The vault's table stays in the `config` the saved compound carries, which is where
        // Bedrock reads it. A top-level one beside it would be a tag nothing reads.
        expect(tables).toEqual(['minecraft:chests/village/village_plains_house', undefined]);
    });

    it('hands the whole saved compound on, so the chunk can translate the rest of it', () => {
        const [chest, vault] = place({}).blockEntities;
        const savedVault = vault?.request.saved;

        expect(chest?.request.saved).toBeInstanceOf(NBTTagCompound);
        // The vault's `config`, which the three fields read out here never carried.
        expect(savedVault instanceof NBTTagCompound && savedVault.getCompound('config', false)).toBeTruthy();
    });

    it('names the Java block a saved compound sat in, through a rotation', () => {
        // Bedrock has one banner block where Java has sixteen, so the Java block is the only
        // place a banner's color survives. The lookup is by the compound's own identity, which
        // makes this a guard on the compound reaching the request unrebuilt.
        const blocks = place({ rotation: 'clockwise_90' }).blockEntities.map((entry) => entry.request.javaBlock);

        expect(blocks).toEqual(['minecraft:chest', 'minecraft:vault']);
    });

    it('records the entities the template saved, at the fractional position they stand on', () => {
        const { spawns } = place({});

        expect(spawns).toEqual([{ type: 'minecraft:villager', x: 12.5, y: 64, z: 22.5, yaw: 90 }]);
    });

    it('turns a saved entity with the template', () => {
        // A quarter turn moves the villager to the opposite corner and adds 90 to its facing.
        expect(place({ rotation: 'clockwise_90' }).spawns).toEqual([
            { type: 'minecraft:villager', x: 10.5, y: 64, z: 22.5, yaw: 180 }
        ]);
    });

    it('reflects a saved entity when the template is mirrored', () => {
        // Java reflects the angle about the axis the mirror works on: 180 less the yaw across
        // x, and the negated yaw across z.
        expect(place({ mirror: 'front_back' }).spawns).toEqual([
            { type: 'minecraft:villager', x: 10.5, y: 64, z: 22.5, yaw: 90 }
        ]);
        expect(place({ mirror: 'left_right' }).spawns).toEqual([
            { type: 'minecraft:villager', x: 12.5, y: 64, z: 20.5, yaw: -90 }
        ]);
    });
});

/** One gravel block, which is what a trail ruins rule turns into a suspicious one. */
const gravelTemplate = () =>
    encode(
        compound({
            DataVersion: int(5023),
            size: triple(1, 1, 1),
            palette: new Set([compound({ id: str('minecraft:gravel') })]),
            blocks: new Set([compound({ pos: triple(0, 0, 0), state: int(0) })]),
            entities: new Set([])
        })
    );

const GRAVEL = 'test:gravel';

/** Java's trail ruins archaeology rule, which is the only shape `append_loot` is written in. */
const APPEND_LOOT = {
    processors: [
        {
            processor_type: 'minecraft:rule',
            rules: [
                {
                    input_predicate: { predicate_type: 'minecraft:block_match', block: 'minecraft:gravel' },
                    location_predicate: { predicate_type: 'minecraft:always_true' },
                    output_state: 'minecraft:suspicious_gravel',
                    block_entity_modifier: {
                        type: 'minecraft:append_loot',
                        loot_table: 'minecraft:archaeology/trail_ruins_common'
                    }
                }
            ]
        }
    ]
};

describe('a block entity a processor made rather than the template', () => {
    const placeGravel = (): Recorded => {
        const recorded: Recorded = { blockEntities: [], spawns: [], blocks: [] };
        const writer: StructureWriter = {
            level,
            blockAt: () => ({ name: 'minecraft:air', properties: {} }),
            setBlock: () => true,
            setBedrockBlock: () => true,
            setBlockEntity: (x, y, z, request) => recorded.blockEntities.push({ x, y, z, request }),
            spawnEntity: (type, x, y, z, yaw) => recorded.spawns.push({ type, x, y, z, yaw }),
            heightAt: () => 64,
            hasTag: () => false
        };

        new TemplatePiece({
            store: createStructureTemplateStore(
                createTemplateSource(() => new Map([[GRAVEL, gravelTemplate()]]), new Map())
            ),
            template: GRAVEL,
            position: [10, 64, 20],
            placement: {},
            processors: APPEND_LOOT
        }).place(writer, createLegacyRandom(1n));
        return recorded;
    };

    it('takes the type from the block, because the compound names none', () => {
        // `append_loot` writes a compound holding a loot table and nothing else, because Java
        // adds it to a block entity the suspicious gravel block already has. Without the block
        // to read the type off, the whole compound is dropped and the gravel holds nothing.
        const [brushable] = placeGravel().blockEntities;

        expect(brushable?.request.id).toBe('minecraft:brushable_block');
        expect(brushable?.request.lootTable).toBe('minecraft:archaeology/trail_ruins_common');
        expect(brushable).toMatchObject({ x: 10, y: 64, z: 20 });
    });

    it('consumes the structure random for a brushable block entity', () => {
        const before = createLegacyRandom(1n);
        const after = createLegacyRandom(1n);
        const writer: StructureWriter = {
            level,
            blockAt: () => ({ name: 'minecraft:air', properties: {} }),
            setBlock: () => true,
            setBedrockBlock: () => true,
            setBlockEntity: () => undefined,
            spawnEntity: () => undefined,
            heightAt: () => 64,
            hasTag: () => false
        };
        new TemplatePiece({
            store: createStructureTemplateStore(
                createTemplateSource(() => new Map([[GRAVEL, gravelTemplate()]]), new Map())
            ),
            template: GRAVEL,
            position: [10, 64, 20],
            placement: {},
            processors: APPEND_LOOT
        }).place(writer, after);

        // A brushable block is a RandomizableContainer in Java, so placeInWorld draws one loot
        // seed from the piece random. Skipping it shifts every later piece and feature.
        expect(after.nextLong()).not.toBe(before.nextLong());
    });
});

/** An oak stair as a template palette entry, saved wet or dry. */
const oakStairs = (waterlogged: boolean) =>
    compound({
        Name: str('minecraft:oak_stairs'),
        Properties: compound({
            facing: str('east'),
            half: str('bottom'),
            shape: str('straight'),
            waterlogged: str(waterlogged ? 'true' : 'false')
        })
    });

/** Two oak stairs side by side, saved dry the way a shipwreck's are unless the first is wet. */
const stairsTemplate = (firstWet = false) =>
    encode(
        compound({
            DataVersion: int(5023),
            size: triple(2, 1, 1),
            palette: new Set([oakStairs(false), oakStairs(true)]),
            blocks: new Set([
                compound({ pos: triple(0, 0, 0), state: int(firstWet ? 1 : 0) }),
                compound({ pos: triple(1, 0, 0), state: int(0) })
            ]),
            entities: new Set([])
        })
    );

describe('a template piece built into water', () => {
    const STAIRS = 'test:stairs';
    const WET_FIRST = 'test:wet-first';
    const stairsStore = () =>
        createStructureTemplateStore(
            createTemplateSource(
                () =>
                    new Map([
                        [STAIRS, stairsTemplate()],
                        [WET_FIRST, stairsTemplate(true)]
                    ]),
                new Map()
            )
        );

    /**
     * Places two stairs, with still water where the first one goes unless the world is dry, and
     * air where the second does.
     */
    const placeIntoWater = (
        waterlogging: boolean | undefined,
        template = STAIRS,
        dryWorld = false
    ): Map<string, boolean> => {
        const wet = new Map<string, boolean>();
        const names = new Map<string, string>(dryWorld ? [] : [['10,64,20', 'minecraft:water']]);
        const writer: StructureWriter = {
            level,
            blockAt: (x, y, z): BlockState => {
                const key = `${x},${y},${z}`;
                const name = names.get(key) ?? 'minecraft:air';
                if (name === 'minecraft:water') return { name, properties: { level: '0' } };
                if (name === 'minecraft:air') return { name, properties: {} };
                return { name, properties: { waterlogged: wet.get(key) === true ? 'true' : 'false' } };
            },
            setBlock: () => true,
            setBedrockBlock: (x, y, z, state, waterlogged) => {
                const key = `${x},${y},${z}`;
                names.set(key, state.name);
                wet.set(key, waterlogged === true);
                return true;
            },
            setBlockEntity: () => undefined,
            spawnEntity: () => undefined,
            heightAt: () => 64,
            hasTag: () => false
        };
        new TemplatePiece({
            store: stairsStore(),
            template,
            position: [10, 64, 20],
            placement: {},
            ...(waterlogging === undefined ? {} : { waterlogging })
        }).place(writer, createLegacyRandom(1n));
        return wet;
    };

    it('takes in the water a block is placed into, and passes it to the next block over', () => {
        const wet = placeIntoWater(undefined);

        expect(wet.get('10,64,20')).toBe(true);
        // Placed in air, then waterlogged from the stair beside it, as Java's second pass does.
        expect(wet.get('11,64,20')).toBe(true);
    });

    it("keeps a block dry beside water the template saved, which is the template's own", () => {
        const wet = placeIntoWater(undefined, WET_FIRST, true);

        expect(wet.get('10,64,20')).toBe(true);
        expect(wet.get('11,64,20')).toBe(false);
    });

    it('stays dry when the placement ignores waterlogging, as a trial chamber does', () => {
        const wet = placeIntoWater(false);

        expect(wet.get('10,64,20')).toBe(false);
        expect(wet.get('11,64,20')).toBe(false);
    });
});

describe('a template with nothing saved in it', () => {
    /** A template of one block's extent that holds no block and no entity. */
    const emptyTemplate = () =>
        encode(
            compound({
                DataVersion: int(5023),
                size: triple(1, 1, 1),
                palette: new Set([compound({ Name: str('minecraft:stone') })]),
                blocks: new Set([]),
                entities: new Set([])
            })
        );

    it('answers that it placed nothing, as Java does, so a jigsaw list stops at it', () => {
        const writer: StructureWriter = {
            level,
            blockAt: () => ({ name: 'minecraft:air', properties: {} }),
            setBlock: () => true,
            setBedrockBlock: () => true,
            setBlockEntity: () => undefined,
            spawnEntity: () => undefined,
            heightAt: () => 64,
            hasTag: () => false
        };
        const piece = (template: string) =>
            new TemplatePiece({
                store: createStructureTemplateStore(
                    createTemplateSource(
                        () =>
                            new Map([
                                ['test:empty', emptyTemplate()],
                                [TEMPLATE, roomTemplate()]
                            ]),
                        new Map()
                    )
                ),
                template,
                position: [0, 64, 0],
                placement: {}
            });

        expect(piece('test:empty').place(writer, createLegacyRandom(1n))).toBe(false);
        expect(piece(TEMPLATE).place(writer, createLegacyRandom(1n))).toBe(true);
    });
});

describe('a template placed one chunk at a time', () => {
    const WIDE = 'test:wide';
    const [WIDTH, HEIGHT, DEPTH] = [40, 2, 20];
    /** The corner of a piece whose columns lie in four chunks along x and two along z. */
    const CORNER = [-21, 64, 5] as const;

    /** What each block of the wide template is, by its position. */
    const kindAt = (x: number, y: number, z: number): number => (y === 1 ? (x + z) % 3 : (x * 5 + z * 3) % 7);

    const wideTemplate = () =>
        encode(
            compound({
                DataVersion: int(5023),
                size: triple(WIDTH, HEIGHT, DEPTH),
                palette: new Set([
                    compound({ Name: str('minecraft:cobblestone_wall') }),
                    compound({ Name: str('minecraft:gravel') }),
                    oakStairs(false),
                    compound({ Name: str('minecraft:chest'), Properties: compound({ facing: str('north') }) }),
                    compound({ Name: str('minecraft:jigsaw'), Properties: compound({ orientation: str('up_north') }) }),
                    compound({ Name: str('minecraft:stone') }),
                    compound({ Name: str('minecraft:air') })
                ]),
                blocks: new Set(
                    Array.from({ length: WIDTH * HEIGHT * DEPTH }, (_, at) => {
                        const [x, y, z] = [
                            Math.floor(at / HEIGHT / DEPTH),
                            Math.floor(at / DEPTH) % HEIGHT,
                            at % DEPTH
                        ];
                        const kind = kindAt(x, y, z);
                        const saved: Record<string, Tag> | undefined =
                            kind === 3
                                ? { id: str('minecraft:chest'), LootTable: str('minecraft:chests/simple_dungeon') }
                                : kind === 4
                                  ? { id: str('minecraft:jigsaw'), final_state: str('minecraft:cobblestone_wall') }
                                  : undefined;
                        return compound({
                            pos: triple(x, y, z),
                            state: int(kind),
                            ...(saved === undefined ? {} : { nbt: compound(saved) })
                        });
                    })
                ),
                entities: new Set([
                    compound({
                        pos: doubles(30.5, 0, 2.5),
                        blockPos: triple(30, 0, 2),
                        nbt: compound({ id: str('minecraft:villager') })
                    })
                ])
            })
        );

    /** Rots and rewrites by draws, and reads the world for what it stands on and what it may not touch. */
    const AGED = [
        { processor_type: 'minecraft:block_rot', integrity: 0.8 },
        {
            processor_type: 'minecraft:rule',
            rules: [
                {
                    input_predicate: {
                        predicate_type: 'minecraft:random_block_match',
                        block: 'minecraft:gravel',
                        probability: 0.5
                    },
                    location_predicate: { predicate_type: 'minecraft:block_match', block: 'minecraft:water' },
                    output_state: 'minecraft:mossy_cobblestone'
                }
            ]
        },
        { processor_type: 'minecraft:protected_blocks', value: '#minecraft:features_cannot_replace' }
    ];
    const CAPPED = {
        processor_type: 'minecraft:capped',
        limit: 40,
        delegate: {
            processor_type: 'minecraft:rule',
            rules: [
                {
                    input_predicate: { predicate_type: 'minecraft:block_match', block: 'minecraft:gravel' },
                    location_predicate: { predicate_type: 'minecraft:always_true' },
                    output_state: 'minecraft:suspicious_gravel'
                }
            ]
        }
    };

    /** Places the wide template in every chunk it covers, and records all it does to the world. */
    const placeInChunks = (options: Partial<TemplatePieceOptions>, tellsItsChunk: boolean) => {
        const events: unknown[] = [];
        const world = new Map<string, BlockState>();
        let offered = 0;
        let landed = 0;
        const piece = new TemplatePiece({
            store: createStructureTemplateStore(
                createTemplateSource(() => new Map([[WIDE, wideTemplate()]]), new Map())
            ),
            template: WIDE,
            position: CORNER,
            placement: {},
            knownShape: true,
            ...options
        });
        const { minX, maxX, minZ, maxZ } = piece.boundingBox;
        for (let chunkX = minX >> 4; chunkX <= maxX >> 4; chunkX++) {
            for (let chunkZ = minZ >> 4; chunkZ <= maxZ >> 4; chunkZ++) {
                const chunkBox = chunkWriteBox(chunkX, chunkZ, level.minY, level.minY + level.height - 1);
                const random = createLegacyRandom(1n);
                const writer: StructureWriter = {
                    level,
                    ...(tellsItsChunk ? { chunkBox } : {}),
                    seed: 7n,
                    blockAt: (x, y, z) =>
                        world.get(`${x},${y},${z}`) ??
                        (((x * 3 + z) & 3) === 0
                            ? { name: 'minecraft:water', properties: { level: '0' } }
                            : { name: ((x + z) & 7) === 1 ? 'minecraft:bedrock' : 'minecraft:air', properties: {} }),
                    setBlock: () => true,
                    setBedrockBlock: (x, y, z, state, waterlogged) => {
                        offered++;
                        if (!boxContains(chunkBox, x, y, z)) return false;
                        landed++;
                        events.push({ x, y, z, state, waterlogged });
                        const java = bedrockBlockStateToJava(state.name, state.states);
                        if (java.kind === 'mapped') world.set(`${x},${y},${z}`, java.java);
                        return true;
                    },
                    setBlockEntity: (x, y, z, request) => events.push({ x, y, z, request }),
                    spawnEntity: (type, x, y, z, yaw) => events.push({ type, x, y, z, yaw }),
                    heightAt: (_heightmap, x, z) => 60 + ((x * 7 + z * 3) & 3),
                    hasTag: (identifier) => identifier === 'minecraft:bedrock'
                };
                piece.place(writer, random);
                // A container that lands draws its loot seed, so the stream tells what was drawn.
                events.push({ chunkX, chunkZ, next: random.nextLong() });
            }
        }
        return { events, offered, landed };
    };

    it.each<{ name: string; options: Partial<TemplatePieceOptions> }>([
        { name: 'as it is saved', options: {} },
        { name: 'through processors that draw and read the world', options: { processors: { processors: AGED } } },
        { name: 'turned and mirrored', options: { placement: { rotation: 'clockwise_90', mirror: 'front_back' } } },
        { name: 'dropped onto the ground', options: { terrainMatching: true, processors: { processors: AGED } } }
    ])('offers only the blocks of the chunk being written, $name', ({ options }) => {
        const told = placeInChunks(options, true);
        const untold = placeInChunks(options, false);

        expect(told.events).toEqual(untold.events);
        expect(told.landed).toBeGreaterThan(WIDTH * DEPTH);
        expect(told.offered).toBe(told.landed);
        expect(untold.offered).toBeGreaterThan(untold.landed * 4);
    });

    it.each<{ name: string; options: Partial<TemplatePieceOptions> }>([
        {
            name: 'a capped processor counts over the piece',
            options: { processors: { processors: [...AGED, CAPPED] } }
        },
        { name: 'the shapes settle across the border', options: { knownShape: false } }
    ])('reads the whole template where $name', ({ options }) => {
        expect(placeInChunks(options, true).events).toEqual(placeInChunks(options, false).events);
    });

    it('places every block from the center chunk when the piece is placed whole', () => {
        const blocks = new Set<string>();
        const writer: StructureWriter = {
            level,
            chunkBox: chunkWriteBox(-1, 0, level.minY, level.minY + level.height - 1),
            widened: () => writer,
            blockAt: () => ({ name: 'minecraft:air', properties: {} }),
            setBlock: () => true,
            setBedrockBlock: (x, y, z) => {
                blocks.add(`${x},${y},${z}`);
                return true;
            },
            setBlockEntity: () => undefined,
            spawnEntity: () => undefined,
            heightAt: () => 64,
            hasTag: () => false
        };
        new TemplatePiece({
            store: createStructureTemplateStore(
                createTemplateSource(() => new Map([[WIDE, wideTemplate()]]), new Map())
            ),
            template: WIDE,
            position: CORNER,
            placement: {},
            knownShape: true,
            wholeFromCenterChunk: true
        }).place(writer, createLegacyRandom(1n));

        expect(blocks.size).toBe(WIDTH * HEIGHT * DEPTH);
    });
});
