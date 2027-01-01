import { Vector3 } from '@jsprismarine/math';
import { CommandPermissionLevel, Difficulty, Gametype, LevelSoundEvent, WindowTypes } from '@jsprismarine/minecraft';
import type { JavaPacketDefinition, JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import {
    BLOCK_STATES,
    CONFIGURATION,
    ENTITY_DATA,
    ENTITY_TYPES,
    ITEMS,
    VILLAGER_PROFESSIONS,
    VILLAGER_TYPES
} from '@jsprismarine/protocol/java/versions/newest';
import { describe, expect, it } from 'vitest';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { EYE_HEIGHT } from '../../entity/playerEyes';
import { stub } from '../../testing/stub.test.helper';
import { isRecord } from '../../utils/isRecord';
import Chunk from '../../world/chunk/Chunk';
import type { World } from '../../world/World';
import type { WorldSystems } from '../../world/WorldSystems';
import type PlayerSession from '../../player/PlayerSession';
import type { OpenBlockContainer } from '../../player/PlayerSession';
import { Item } from '../../item/Item';
import { Attribute, AttributeIds } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import type { ShownBossBar, ShownMessage, ShownSound } from '../../player/presenter/SessionPresenter';
import type { ShownEntity, ShownEntityFacts } from '../../world/ShownActor';
import {
    AddEntity,
    JavaAbilityFlag,
    JavaMobEffectFlag,
    JavaBossBarColor,
    JavaBossBarOverlay,
    JavaBossEventOperation,
    JavaEntityDataSerializer,
    JavaEntityEvent,
    SetEntityData,
    PlayerInfoAction
} from '@jsprismarine/protocol/java/packet/play';
import {
    bossBarUuidOf,
    javaBossBarTitleOf,
    javaEntityDataOf,
    javaGameModeOf,
    JavaPresenter,
    SKIN_PARTS_FIELD,
    javaTextOf
} from './JavaPresenter';
import { javaEntityTranslation } from './editionTranslation';
import { JavaChat } from './javaSecureChat';
import type { AdvancementDisplay, AdvancementFrame } from '@jsprismarine/advancements';

/** An entity of a Bedrock type, standing at the origin, as the session shows one. */
const shownAs = (runtimeId: bigint, type: string): ShownEntity => ({
    getRuntimeId: () => runtimeId,
    getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }),
    getTrackingRange: () => 8,
    spawnTo: async () => {},
    describe: () => ({ type, feet: { x: 0, y: 64, z: 0 }, yaw: 0, pitch: 0, headYaw: 0 })
});

/** An entity's state with no flags set, standing. */
const standingState = {
    onFire: false,
    sneaking: false,
    sprinting: false,
    swimming: false,
    invisible: false,
    gliding: false,
    sleeping: false,
    baby: false
};

/** Where a zombie keeps whether it is a baby, which every state sent to one carries. */
const ZOMBIE_BABY = ENTITY_DATA.fieldOf('minecraft:zombie', 'Zombie.DATA_BABY_ID')?.index;

/** A view centered on chunk `x`, `z`, as the session centers one. */
const viewAt = (x: number, z: number) => ({ x, z, block: { x: x * 16, y: 64, z: z * 16 }, distance: 8 });

const message = (fields: Partial<ShownMessage>): ShownMessage => ({
    message: 'hello',
    kind: 'raw',
    parameters: [],
    needsTranslation: false,
    sourceName: '',
    xuid: '',
    ...fields
});

describe('javaTextOf', () => {
    it("draws a player's chat as vanilla's <name> line", () => {
        expect(javaTextOf(message({ kind: 'chat', sourceName: 'Steve' }))).toEqual({
            translate: 'chat.type.text',
            with: ['Steve', 'hello']
        });
    });

    it('turns a Bedrock translation into a Java one, without the % Bedrock marks keys with', () => {
        expect(
            javaTextOf(
                message({ message: '%multiplayer.player.joined', parameters: ['Steve'], needsTranslation: true })
            )
        ).toEqual({ translate: 'multiplayer.player.joined', with: ['Steve'] });
    });

    it('reads the text out of a rawtext object, and sends anything else as written', () => {
        expect(javaTextOf(message({ kind: 'rawText', message: '{"rawtext":[{"text":"a"},{"text":"b"}]}' }))).toBe('ab');
        expect(javaTextOf(message({ kind: 'rawText', message: 'not json' }))).toBe('not json');
        expect(javaTextOf(message({ kind: 'system' }))).toBe('hello');
        // Bedrock's §m is a color, where Java's strikes the text through.
        expect(javaTextOf(message({ kind: 'packLine', message: '§mhi' }))).toEqual({ text: 'hi', color: '#ee222c' });
        // A player's chat is never read as formatting or as a component.
        const typed = '{"text":"x","click_event":{"action":"run_command","command":"/op me"}}';
        expect(javaTextOf(message({ kind: 'chat', sourceName: 'Steve', message: typed }))).toEqual({
            translate: 'chat.type.text',
            with: ['Steve', typed]
        });
    });
});

describe('JavaPresenter', () => {
    /** A presenter for player 7 that records what it sends, by packet name. */
    const presenter = () => {
        const sent: { name: string; value: unknown }[] = [];
        const send = <D extends JavaPacketDefinition>(definition: D, value: JavaPayload<D>) =>
            void sent.push({ name: definition.name, value });
        const java = new JavaPresenter(send, 7n);
        return { sent, java };
    };
    const overworld = { id: 'minecraft:overworld', seaLevel: 63, bedrockId: 0 };
    const nether = { id: 'minecraft:the_nether', seaLevel: 32, bedrockId: 1 };
    const dimensionTypes =
        CONFIGURATION.registries.find(({ registry }) => registry === 'minecraft:dimension_type')?.entries ?? [];

    describe('a storage screen', () => {
        const chest: OpenBlockContainer = {
            windowId: 2,
            position: new Vector3(4, 64, -7),
            identifier: 'minecraft:chest',
            screen: WindowTypes.CONTAINER,
            inputs: [null, null, null],
            bookshelfPower: 0
        };
        const stick = () => new Item({ name: 'minecraft:stick', count: 3 });
        // A stone in hotbar slot 0 and a torch in the first slot of the main inventory.
        const inventory = {
            inventory: Array.from({ length: 36 }, (_, slot) =>
                slot === 0
                    ? { name: 'minecraft:stone', count: 1 }
                    : slot === 9
                      ? { name: 'minecraft:torch', count: 2 }
                      : null
            ),
            armor: [],
            offhand: null,
            handSlot: 0
        };
        const nameOf = (id: number | undefined) => (id === undefined ? undefined : ITEMS.nameOf(id));

        it("opens a chest's screen, then its slots above the player's main inventory and hotbar", async () => {
            const { sent, java } = presenter();

            await java.openContainer(chest, [stick(), ...Array.from({ length: 26 }, () => null)], inventory);

            expect(sent.map(({ name }) => name)).toEqual(['Open Screen', 'Set Container Content']);
            expect(sent[0]?.value).toEqual({
                window: 2,
                menu: 'minecraft:generic_9x3',
                title: { translate: 'container.chest' }
            });
            const content = sent[1]?.value;
            if (!isRecord(content) || !Array.isArray(content.items)) throw new Error('expected the window content');
            const items = content.items.map((item: { item?: number } | null) => nameOf(item?.item));
            expect(items).toHaveLength(27 + 36);
            expect([items[0], items[27], items[54]]).toEqual(['minecraft:stick', 'minecraft:torch', 'minecraft:stone']);
        });

        it("opens a donkey's screen by the mount, its saddle, armor and chest above the player's slots", async () => {
            const { sent, java } = presenter();
            const donkey: OpenBlockContainer = {
                windowId: 3,
                position: new Vector3(0, 64, 0),
                identifier: 'minecraft:donkey',
                screen: WindowTypes.HORSE,
                inputs: [],
                bookshelfPower: 0,
                mount: { entity: 40n, slots: Array.from({ length: 17 }, (_, slot) => slot), columns: 5, equippable: [] }
            };

            await java.openMountInventory(
                donkey,
                [null, null, stick(), ...Array.from({ length: 14 }, () => null)],
                inventory
            );

            expect(sent.map(({ name }) => name)).toEqual(['Open Horse Screen', 'Set Container Content']);
            expect(sent[0]?.value).toEqual({ window: 3, inventoryColumns: 5, entityId: 40 });
            const content = sent[1]?.value;
            if (!isRecord(content) || !Array.isArray(content.items)) throw new Error('expected the window content');
            const items = content.items.map((item: { item?: number } | null) => nameOf(item?.item));
            expect(items).toHaveLength(17 + 36);
            expect([items[2], items[17], items[44]]).toEqual(['minecraft:stick', 'minecraft:torch', 'minecraft:stone']);
        });

        it('shows a slot of the open screen that changed, and nothing once it closed', async () => {
            const { sent, java } = presenter();
            await java.openContainer(
                chest,
                Array.from({ length: 27 }, () => null),
                inventory
            );
            sent.length = 0;

            await java.showContainerSlots(chest, [{ slot: 4, item: stick() }]);
            await java.containerClosed(2);
            await java.showContainerSlots(chest, [{ slot: 5, item: stick() }]);

            expect(sent.map(({ name, value }) => [name, isRecord(value) ? value.slot : undefined])).toEqual([
                ['Set Container Slot', 4]
            ]);
        });

        it("shows a furnace's burn and cook under the Java menu's ids, and the cook's total once", async () => {
            const { sent, java } = presenter();
            const furnace = { ...chest, identifier: 'minecraft:blast_furnace', screen: WindowTypes.BLAST_FURNACE };
            await java.openContainer(furnace, [null, null, null], inventory);
            sent.length = 0;

            // The station's own ids: 0 the cook so far, 1 the burn left, 2 the whole burn.
            await java.showContainerData(
                furnace,
                new Map([
                    [0, 40],
                    [1, 1500],
                    [2, 1600]
                ])
            );
            await java.showContainerData(furnace, new Map([[0, 41]]));

            expect(sent.map(({ value }) => (isRecord(value) ? [value.property, value.value] : undefined))).toEqual([
                [2, 40],
                [0, 1500],
                [1, 1600],
                [3, 100],
                [2, 41]
            ]);
        });

        it("shows a brewing stand's brew and fuel under the Java menu's ids, and the brew's total once", async () => {
            const { sent, java } = presenter();
            const stand = { ...chest, identifier: 'minecraft:brewing_stand', screen: WindowTypes.BREWING_STAND };
            await java.openContainer(stand, [null, null, null, null, null], inventory);
            sent.length = 0;

            // The stand's own ids: 0 the brew's ticks left, 1 the fuel's brews left, 2 the last fuel's whole.
            await java.showContainerData(
                stand,
                new Map([
                    [0, 399],
                    [1, 19],
                    [2, 20]
                ])
            );

            expect(sent.map(({ value }) => (isRecord(value) ? [value.property, value.value] : undefined))).toEqual([
                [0, 399],
                [1, 19],
                [3, 20],
                [2, 400]
            ]);
        });

        it('opens a stonecutter with its input and result above the player slots, and shows its pick', async () => {
            const { sent, java } = presenter();
            const stonecutter = {
                ...chest,
                identifier: 'minecraft:stonecutter_block',
                screen: WindowTypes.STONECUTTER
            };
            await java.openContainer(stonecutter, [], inventory);
            const content = sent.map(({ value }) =>
                isRecord(value) && Array.isArray(value.items) ? value.items.length : undefined
            );
            sent.length = 0;

            await java.showContainerData(stonecutter, new Map([[0, 3]]));

            // Two slots of its own and the player's 36.
            expect(content).toContain(38);
            expect(sent.map(({ value }) => (isRecord(value) ? [value.property, value.value] : undefined))).toEqual([
                [0, 3]
            ]);
        });

        it("shows a beacon's levels, and each effect as its mob effect id plus one, with no total", async () => {
            const { sent, java } = presenter();
            const beacon = { ...chest, identifier: 'minecraft:beacon', screen: WindowTypes.BEACON };
            await java.openContainer(beacon, [], inventory);
            sent.length = 0;

            // The beacon's own data: the levels, then each effect by its Bedrock id. Levitation is
            // Bedrock's 24 and Java's 24th entry from 0, which the menu numbers from 1.
            await java.showContainerData(
                beacon,
                new Map([
                    [0, 4],
                    [1, 24],
                    [2, 0]
                ])
            );

            expect(sent.map(({ value }) => (isRecord(value) ? [value.property, value.value] : undefined))).toEqual([
                [0, 4],
                [1, 25],
                [2, 0]
            ]);
        });

        it("sends a station's properties after the screen's slots when it opens", async () => {
            const { sent, java } = presenter();
            const stand = { ...chest, identifier: 'minecraft:brewing_stand', screen: WindowTypes.BREWING_STAND };

            await java.openContainer(
                stand,
                [null, null, null, null, null],
                inventory,
                new Map([
                    [0, 0],
                    [1, 20],
                    [2, 20]
                ])
            );

            const content = sent.findIndex(({ name }) => name === 'Set Container Content');
            const data = sent.flatMap(({ value }, index) =>
                index > content && isRecord(value) && 'property' in value ? [[value.property, value.value]] : []
            );
            expect(content).toBeGreaterThan(-1);
            expect(data).toEqual([
                [0, 0],
                [1, 20],
                [3, 20],
                [2, 400]
            ]);
        });

        it('opens nothing for a screen a Java client is not shown yet', async () => {
            const { sent, java } = presenter();

            await java.openContainer(
                { ...chest, identifier: 'minecraft:lectern', screen: WindowTypes.LECTERN },
                [],
                inventory
            );

            expect(sent).toEqual([]);
        });
    });

    it("moves its own player to the feet under the contract's eyes, and leaves another's move alone", async () => {
        const { sent, java } = presenter();
        const move = {
            position: new Vector3(1, 64 + EYE_HEIGHT, 2),
            pitch: 5,
            yaw: 90,
            headYaw: 90,
            onGround: true,
            mode: 'teleport' as const,
            inputTick: 0n
        };

        await java.sendMove({ ...move, runtimeId: 8n });
        await java.sendMove({ ...move, runtimeId: 7n });

        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({
            name: 'Synchronize Player Position',
            value: { teleportId: 2, x: 1, y: 64, z: 2, yaw: 90, pitch: 5 }
        });
    });

    it('leaves out the sounds its own player made that its client plays itself', async () => {
        const { sent, java } = presenter();
        const stone = BlockRuntimeIds.getByName('minecraft:stone');
        const door = BlockRuntimeIds.getByName('minecraft:wooden_door');
        const button = BlockRuntimeIds.getByName('minecraft:stone_button');
        const sound = (event: LevelSoundEvent, block: number, madeBy?: bigint): ShownSound => ({
            kind: 'block',
            event,
            block,
            x: 0.5,
            y: 64.5,
            z: 0.5,
            ...(madeBy === undefined ? {} : { madeBy })
        });

        // Its own: a placement, a door it opened and a button it pressed.
        await java.playSound(sound(LevelSoundEvent.PLACE, stone, 7n));
        await java.playSound(sound(LevelSoundEvent.DOOR_OPEN, door, 7n));
        await java.playSound(sound(LevelSoundEvent.BUTTON_CLICK_ON, button, 7n));
        // Another player's, and a release no client plays.
        await java.playSound(sound(LevelSoundEvent.PLACE, stone, 8n));
        await java.playSound(sound(LevelSoundEvent.DOOR_OPEN, door, 8n));
        await java.playSound(sound(LevelSoundEvent.BUTTON_CLICK_OFF, button));

        expect(sent.map(({ value }) => value)).toMatchObject([
            { sound: { id: 'minecraft:block.stone.place' } },
            { sound: { id: 'minecraft:block.wooden_door.open' } },
            { sound: { id: 'minecraft:block.stone_button.click_off' } }
        ]);
    });

    it('leaves out a named sound its own player clicked, as a hand-switched comparator', async () => {
        const { sent, java } = presenter();
        const click = {
            kind: 'named',
            name: 'minecraft:block.comparator.click',
            volume: 0.3,
            pitch: 0.55,
            x: 0.5,
            y: 64.5,
            z: 0.5
        } as const;

        await java.playSound({ ...click, madeBy: 7n });
        expect(sent).toEqual([]);

        await java.playSound({ ...click, madeBy: 8n });
        expect(sent.map(({ value }) => value)).toMatchObject([
            { sound: { id: 'minecraft:block.comparator.click' }, volume: 0.3, pitch: 0.55 }
        ]);
    });

    it('plays a sound at its point in eighths of a block, with a new seed each time, and nothing Java lacks', async () => {
        const { sent, java } = presenter();
        const stone = BlockRuntimeIds.getByName('minecraft:stone');

        await java.playSound({
            kind: 'entity',
            event: LevelSoundEvent.HURT,
            entityType: 'minecraft:zombie',
            x: 1.3,
            y: 64,
            z: -2.07
        });
        await java.playSound({ kind: 'block', event: LevelSoundEvent.PLACE, block: stone, x: 0.5, y: 64.5, z: 0.5 });
        await java.playSound({ kind: 'named', name: 'no.such.sound', volume: 1, pitch: 1, x: 0, y: 0, z: 0 });

        expect(sent).toEqual([
            {
                name: 'Sound Effect',
                value: {
                    sound: { id: 'minecraft:entity.zombie.hurt' },
                    source: 'hostile',
                    x: 10,
                    y: 512,
                    // Toward zero, as vanilla casts it.
                    z: -16,
                    volume: 1,
                    pitch: 1,
                    seed: 0n
                }
            },
            {
                name: 'Sound Effect',
                value: {
                    sound: { id: 'minecraft:block.stone.place' },
                    source: 'block',
                    x: 4,
                    y: 516,
                    z: 4,
                    volume: 1,
                    pitch: 0.8,
                    seed: 1n
                }
            }
        ]);
    });

    it("sends a section's lone change as a block update in Java's state ids, and a section's several as one", async () => {
        const { sent, java } = presenter();
        const stone = BlockRuntimeIds.getByName('minecraft:stone');
        const air = BlockRuntimeIds.getByName('minecraft:air');
        const javaStone = BLOCK_STATES.idOf('minecraft:stone');
        const javaAir = BLOCK_STATES.idOf('minecraft:air');

        await java.showBlocks([
            { x: -1, y: -60, z: 17, runtimeId: stone, waterlogged: false },
            { x: 0, y: 64, z: 0, runtimeId: stone, waterlogged: false },
            { x: 1, y: 65, z: 2, runtimeId: stone, waterlogged: false },
            { x: 0, y: 64, z: 0, runtimeId: air, waterlogged: false }
        ]);

        expect(sent).toEqual([
            { name: 'Block Update', value: { position: { x: -1, y: -60, z: 17 }, state: javaStone } },
            {
                name: 'Update Section Blocks',
                value: {
                    section: { x: 0, y: 4, z: 0 },
                    // The later change to (0, 64, 0) replaced the earlier one.
                    blocks: [
                        { state: javaAir, x: 0, y: 0, z: 0 },
                        { state: javaStone, x: 1, y: 1, z: 2 }
                    ]
                }
            }
        ]);
    });

    it('sends a block that shares its space with water as its waterlogged Java state', async () => {
        const { sent, java } = presenter();
        const slab = BlockRuntimeIds.tryGetByState('minecraft:oak_slab', {
            'minecraft:vertical_half': 'bottom'
        });
        if (slab === null) throw new Error('a bottom oak slab must be in the block palette');

        await java.showBlocks([{ x: 1, y: 2, z: 3, runtimeId: slab, waterlogged: true }]);

        expect(sent).toEqual([
            {
                name: 'Block Update',
                value: {
                    position: { x: 1, y: 2, z: 3 },
                    state: BLOCK_STATES.idOf('minecraft:oak_slab', { type: 'bottom', waterlogged: 'true' })
                }
            }
        ]);
    });

    it("sends a shulker box with the facing its block entity holds, which Bedrock's state does not", async () => {
        const { sent, java } = presenter();
        const box = BlockRuntimeIds.getByName('minecraft:undyed_shulker_box');

        await java.showBlocks([{ x: 1, y: 2, z: 3, runtimeId: box, waterlogged: false, facing: 2 }]);

        expect(sent).toEqual([
            {
                name: 'Block Update',
                value: {
                    position: { x: 1, y: 2, z: 3 },
                    state: BLOCK_STATES.idOf('minecraft:shulker_box', { facing: 'north' })
                }
            }
        ]);
    });

    it('fills the inventory window from the containers, translating items, and tells the client its held slot', async () => {
        const { sent, java } = presenter();
        const stone = { name: 'minecraft:stone', count: 64 };
        const inventory = new Array(36).fill(null);
        inventory[0] = stone;
        inventory[9] = { name: 'minecraft:web', count: 2 };
        inventory[10] = { name: 'minecraft:not_an_item', count: 1 };

        await java.showInventory({
            inventory,
            armor: [{ name: 'minecraft:iron_helmet', count: 1 }, null, null, null],
            offhand: stone,
            handSlot: 4
        });
        await java.showOwnSlot('inventory', 1, null);

        const [content, held, slot] = sent;
        const window = new Array(46).fill(null);
        window[36] = { item: ITEMS.idOf('minecraft:stone'), count: 64 };
        window[9] = { item: ITEMS.idOf('minecraft:cobweb'), count: 2 };
        // An item Java has nothing for, in slot 10, shows as an empty slot.
        window[5] = { item: ITEMS.idOf('minecraft:iron_helmet'), count: 1 };
        window[45] = { item: ITEMS.idOf('minecraft:stone'), count: 64 };
        expect(content).toEqual({
            name: 'Set Container Content',
            value: { window: 0, stateId: 1, items: window, carried: null }
        });
        expect(held).toEqual({ name: 'Set Held Item', value: { slot: 4 } });
        expect(slot).toMatchObject({ name: 'Set Container Slot', value: { window: 0, slot: 37, item: null } });
    });

    it("sends what a stack changes from its item's defaults as the slot's data components", async () => {
        const { sent, java } = presenter();

        await java.showOwnSlot('inventory', 0, {
            name: 'minecraft:diamond_pickaxe',
            count: 1,
            customName: 'Old Faithful',
            lore: ['Dug the first mine'],
            damage: 120,
            enchantments: new Map([
                ['minecraft:efficiency', 5],
                ['loopback:only_an_addon_has_it', 1]
            ]),
            components: { 'minecraft:item_model': 'loopback:pick', 'minecraft:trim': { pattern: 'minecraft:wild' } }
        });

        expect(sent).toEqual([
            {
                name: 'Set Container Slot',
                value: {
                    window: 0,
                    stateId: 1,
                    slot: 36,
                    item: {
                        item: ITEMS.idOf('minecraft:diamond_pickaxe'),
                        count: 1,
                        components: {
                            'minecraft:item_model': 'loopback:pick',
                            'minecraft:damage': 120,
                            'minecraft:custom_name': 'Old Faithful',
                            'minecraft:lore': ['Dug the first mine'],
                            'minecraft:enchantments': { 'minecraft:efficiency': 5 }
                        }
                    }
                }
            }
        ]);
    });

    it("sends a container item's slots as minecraft:container, up to the last that holds something", async () => {
        const { sent, java } = presenter();

        await java.showOwnSlot('inventory', 0, {
            name: 'minecraft:chest',
            count: 1,
            contents: [null, { name: 'minecraft:diamond', count: 5 }, null]
        });

        expect(sent).toEqual([
            {
                name: 'Set Container Slot',
                value: {
                    window: 0,
                    stateId: 1,
                    slot: 36,
                    item: {
                        item: ITEMS.idOf('minecraft:chest'),
                        count: 1,
                        components: {
                            'minecraft:container': [null, { item: ITEMS.idOf('minecraft:diamond'), count: 5 }]
                        }
                    }
                }
            }
        ]);
    });

    it("sends a bundle's stacks as minecraft:bundle_contents, newest first", async () => {
        const { sent, java } = presenter();

        await java.showOwnSlot('inventory', 0, {
            name: 'minecraft:bundle',
            count: 1,
            bundle: [
                { name: 'minecraft:diamond', count: 5 },
                { name: 'minecraft:stick', count: 2 }
            ]
        });

        expect(sent).toEqual([
            {
                name: 'Set Container Slot',
                value: {
                    window: 0,
                    stateId: 1,
                    slot: 36,
                    item: {
                        item: ITEMS.idOf('minecraft:bundle'),
                        count: 1,
                        components: {
                            'minecraft:bundle_contents': [
                                { item: ITEMS.idOf('minecraft:diamond'), count: 5 },
                                { item: ITEMS.idOf('minecraft:stick'), count: 2 }
                            ]
                        }
                    }
                }
            }
        ]);
    });

    it('sends a custom item as its base item naming its model, under what the stack itself sets', async () => {
        const sent: { name: string; value: unknown }[] = [];
        const custom = {
            base: 'minecraft:paper',
            components: {
                'minecraft:item_model': 'loopback:lamp',
                'minecraft:item_name': { translate: 'item.loopback:lamp.name' }
            }
        };
        const java = new JavaPresenter(
            (definition, value) => void sent.push({ name: definition.name, value }),
            7n,
            undefined,
            undefined,
            undefined,
            { stackOf: (name) => (name === 'loopback:lamp' ? custom : undefined) }
        );

        await java.showOwnSlot('inventory', 0, { name: 'loopback:lamp', count: 3, customName: 'Desk Lamp' });
        await java.showOwnSlot('inventory', 1, { name: 'loopback:unassigned', count: 1 });

        expect(sent.map(({ value }) => value)).toMatchObject([
            {
                item: {
                    item: ITEMS.idOf('minecraft:paper'),
                    count: 3,
                    components: { ...custom.components, 'minecraft:custom_name': 'Desk Lamp' }
                }
            },
            { item: null }
        ]);
    });

    it('names a cooldown by the item its category names, keeping a group that is already an identifier', async () => {
        const { sent, java } = presenter();

        await java.showItemCooldown('shield', 100);
        await java.showItemCooldown('example:wand', 20);

        expect(sent.map(({ name, value }) => [name, value])).toEqual([
            ['Set Cooldown', { cooldownGroup: 'minecraft:shield', duration: 100 }],
            ['Set Cooldown', { cooldownGroup: 'example:wand', duration: 20 }]
        ]);
    });

    it('shows the vitals with a whole food level, a death on its own screen, and a respawn that waits for chunks', async () => {
        const { sent, java } = presenter();

        await java.showVitals({ health: 7.5, food: 17.6, saturation: 2 });
        await java.showDeath({ key: 'death.attack.generic', parameters: ['Steve'], respawnAt: { x: 0, y: 64, z: 0 } });
        await java.showRespawn({
            gamemode: Gametype.SURVIVAL,
            dimension: overworld,
            feet: { x: 0.5, y: 64, z: 0.5 },
            keepData: false,
            replacesWorld: false
        });

        expect(sent.map(({ name }) => name)).toEqual([
            'Set Health',
            'Combat Death',
            'Respawn',
            'Game Event',
            'Set Entity Metadata'
        ]);
        expect(sent[0]?.value).toEqual({ health: 7.5, food: 18, saturation: 2 });
        expect(sent[1]?.value).toEqual({
            playerId: 7,
            message: { translate: 'death.attack.generic', with: ['Steve'] }
        });
        expect(sent[2]?.value).toMatchObject({ dimension: 'minecraft:overworld', gameMode: 0, dataToKeep: 0 });
    });

    it("draws the player's own skin parts again after a death, which resets the client's entity data", async () => {
        const { sent, java } = presenter();
        const respawn = (keepData: boolean) =>
            java.showRespawn({
                gamemode: Gametype.SURVIVAL,
                dimension: overworld,
                feet: { x: 0.5, y: 64, z: 0.5 },
                keepData,
                replacesWorld: false
            });

        await java.showSkinParts(7n, 0x3e);
        await java.showSkinParts(8n, 0x01);
        sent.length = 0;
        await respawn(false);
        await respawn(true);

        // Once, after the death: a change of world keeps the entity data.
        expect(sent.filter(({ name }) => name === 'Set Entity Metadata').map(({ value }) => value)).toEqual([
            { entityId: 7, entries: [{ index: 16, serializer: 0, value: 0x3e }] }
        ]);
    });

    it('spawns the player again into the dimension of the world it moved to, keeping its data, and centers its view afresh', async () => {
        const { sent, java } = presenter();
        await java.chunkWire.center(viewAt(0, 0));
        sent.length = 0;

        const shown = java.showWorldChange({
            gamemode: Gametype.CREATIVE,
            dimension: nether,
            from: overworld,
            feet: { x: 4.5, y: 70, z: -3.5 },
            eyes: { x: 4.5, y: 71.62, z: -3.5 },
            keepData: true,
            replacesWorld: false
        });
        await shown.sent;

        // No loading screen to close: the change is complete once it is sent.
        expect(shown.loadingScreen).toBeUndefined();
        expect(sent.map(({ name }) => name)).toEqual(['Respawn', 'Game Event']);
        expect(sent[0]?.value).toMatchObject({
            dimensionType: dimensionTypes.indexOf('minecraft:the_nether'),
            dimension: 'minecraft:the_nether',
            gameMode: 1,
            seaLevel: 32,
            dataToKeep: 3
        });

        // A client spawned again holds no chunks, so even the same center goes out again.
        await java.chunkWire.center(viewAt(0, 0));
        expect(sent.at(-1)).toEqual({ name: 'Set Center Chunk', value: { x: 0, z: 0 } });
    });

    it('centers the view only when it moves, and sends chunks as one batch with their light', async () => {
        const { sent, java } = presenter();
        const session = stub<PlayerSession>({
            getWorld: () =>
                stub<World>({
                    getSystems: () =>
                        stub<WorldSystems>({
                            getSectionLight: (layer) => (layer === 'sky' ? new Uint8Array(4096).fill(15) : undefined)
                        })
                })
        });

        await java.chunkWire.center(viewAt(1, 2));
        await java.chunkWire.center(viewAt(1, 2));
        const sentChunks: number[] = [];
        await java.chunkWire.send(
            [new Chunk(1, 2), new Chunk(0, 2)].map((chunk) => java.chunkWire.prepare(chunk)),
            session,
            { stillCurrent: () => true, sending: () => {}, sent: (index) => void sentChunks.push(index) }
        );
        expect(sentChunks).toEqual([0, 1]);

        expect(sent.map(({ name }) => name)).toEqual([
            'Set Center Chunk',
            'Chunk Batch Start',
            'Chunk Data and Update Light',
            'Chunk Data and Update Light',
            'Chunk Batch Finished'
        ]);
        expect(sent[2]?.value).toMatchObject({ x: 1, z: 2 });
        expect(sent.at(-1)?.value).toEqual({ batchSize: 2 });
    });

    /** A presenter whose chunks leave only when the test lets each one go. */
    const heldChunks = () => {
        const sent: { name: string; value: unknown }[] = [];
        const chunks: PromiseWithResolvers<void>[] = [];
        const java = new JavaPresenter((definition, value) => {
            sent.push({ name: definition.name, value });
            if (definition.name !== 'Chunk Data and Update Light') return;
            const leaving = Promise.withResolvers<void>();
            chunks.push(leaving);
            return leaving.promise;
        }, 7n);
        const session = stub<PlayerSession>({
            getWorld: () => stub<World>({ getSystems: () => stub<WorldSystems>({ getSectionLight: () => undefined }) })
        });
        const batch = [new Chunk(1, 2), new Chunk(0, 2)].map((chunk) => java.chunkWire.prepare(chunk));
        return { sent, chunks, java, session, batch };
    };

    it('reports a chunk sent once it has left, and finishes no batch a chunk failed in', async () => {
        const { sent, chunks, java, session, batch } = heldChunks();
        const sentChunks: number[] = [];

        const sending = java.chunkWire.send(batch, session, {
            stillCurrent: () => true,
            sending: () => {},
            sent: (index) => void sentChunks.push(index)
        });
        // The second is not written while the first waits.
        expect([chunks.length, sentChunks]).toEqual([1, []]);
        chunks[0]?.resolve();
        await chunks[0]?.promise;
        await Promise.resolve();
        expect([chunks.length, sentChunks]).toEqual([2, [0]]);
        chunks[1]?.reject(new Error('zlib failed'));

        await expect(sending).rejects.toThrow('zlib failed');
        expect(sentChunks).toEqual([0]);
        expect(sent.map(({ name }) => name)).not.toContain('Chunk Batch Finished');
    });

    it('stops a batch at a change of world, and finishes it with the chunks it sent', async () => {
        const { sent, chunks, java, session, batch } = heldChunks();
        let current = true;

        const sending = java.chunkWire.send(batch, session, {
            stillCurrent: () => current,
            sending: () => {},
            sent: () => {}
        });
        current = false;
        chunks[0]?.resolve();
        await sending;

        expect(sent.map(({ name }) => name)).toEqual([
            'Chunk Batch Start',
            'Chunk Data and Update Light',
            'Chunk Batch Finished'
        ]);
        expect(sent.at(-1)?.value).toEqual({ batchSize: 1 });
    });

    it('takes a move between two worlds of one dimension through another, so the client drops the chunks it holds', async () => {
        const { sent, java } = presenter();

        await java.showRespawn({
            gamemode: Gametype.SURVIVAL,
            dimension: overworld,
            feet: { x: 0.5, y: 64, z: 0.5 },
            keepData: true,
            replacesWorld: true
        });

        expect(sent).toMatchObject([
            { name: 'Respawn', value: { dimension: 'minecraft:the_nether' } },
            { name: 'Respawn', value: { dimension: 'minecraft:overworld' } },
            { name: 'Game Event' }
        ]);
    });

    it("tells the client its game mode in Java's numbers", async () => {
        const { sent, java } = presenter();

        await java.sendGamemode(Gametype.SPECTATOR);

        expect(sent).toEqual([{ name: 'Game Event', value: { event: 3, value: 3 } }]);
        expect([Gametype.SURVIVAL, Gametype.CREATIVE, Gametype.ADVENTURE].map(javaGameModeOf)).toEqual([0, 1, 2]);
    });

    it('shows a player with its profile in the tab list first, and takes both away again', async () => {
        const { sent, java } = presenter();
        const steve = {
            getRuntimeId: () => 9n,
            getPosition: () => ({ getX: () => 1, getY: () => 65.62, getZ: () => 2 }),
            getTrackingRange: () => 8,
            spawnTo: async () => {},
            describe: () => ({
                type: 'minecraft:player',
                feet: { x: 1, y: 64, z: 2 },
                yaw: 90,
                pitch: 0,
                headYaw: 90,
                player: { uuid: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0', name: 'Steve' }
            })
        };

        await java.showEntity(steve);
        await java.moveEntities([
            {
                runtimeId: 9n,
                position: { x: 3, y: 64 + EYE_HEIGHT, z: 2 },
                yaw: 0,
                pitch: 0,
                headYaw: 0,
                onGround: true
            }
        ]);
        await java.hideEntity(9n);

        expect(sent.map(({ name }) => name)).toEqual([
            'Player Info Update',
            'Spawn Entity',
            'Set Head Rotation',
            'Set Entity Metadata',
            'Teleport Entity',
            'Set Head Rotation',
            'Remove Entities',
            'Player Info Remove'
        ]);
        expect(sent[1]?.value).toMatchObject({
            entityId: 9,
            uuid: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
            x: 1,
            y: 64
        });
        // The move came in Bedrock's terms, at the eyes; the client is sent the feet.
        expect(sent[4]?.value).toMatchObject({ x: 3, y: 64, onGround: true });
    });

    it("shows a death as vanilla does: health 0 and the death event, then the puff and the body's removal", async () => {
        const { sent, java } = presenter();
        await java.showEntity(shownAs(9n, 'minecraft:zombie'));
        sent.length = 0;

        await java.showEntityDying(9n);
        await java.showEntityGone(9n);
        // The removal that follows a mob's death takes nothing more off the client.
        await java.hideEntity(9n);

        expect(sent).toEqual([
            {
                name: 'Set Entity Metadata',
                value: {
                    entityId: 9,
                    entries: [
                        {
                            index: ENTITY_DATA.fieldOf('minecraft:zombie', 'LivingEntity.DATA_HEALTH_ID')?.index,
                            serializer: JavaEntityDataSerializer.Float,
                            value: 0
                        }
                    ]
                }
            },
            { name: 'Entity Event', value: { entityId: 9, event: JavaEntityEvent.Death } },
            { name: 'Entity Event', value: { entityId: 9, event: JavaEntityEvent.Poof } },
            { name: 'Remove Entities', value: { entityIds: [9] } }
        ]);
    });

    it('shows no dying for an entity Java does not shape as a living one, which has no health', async () => {
        const { sent, java } = presenter();
        await java.showEntity(shownAs(9n, 'minecraft:ender_crystal'));
        sent.length = 0;

        await java.showEntityDying(9n);

        expect(sent).toEqual([]);
    });

    it("shows a player's cape and outer layers as its client's settings name them, and all of another edition's", async () => {
        const { sent, java } = presenter();
        const player = (runtimeId: bigint, skinParts?: number) => ({
            getRuntimeId: () => runtimeId,
            getPosition: () => ({ getX: () => 1, getY: () => 65.62, getZ: () => 2 }),
            getTrackingRange: () => 8,
            spawnTo: async () => {},
            describe: () => ({
                type: 'minecraft:player',
                feet: { x: 1, y: 64, z: 2 },
                yaw: 0,
                pitch: 0,
                headYaw: 0,
                player: {
                    uuid: `0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f${runtimeId}`,
                    name: 'Steve',
                    ...(skinParts === undefined ? {} : { skinParts })
                }
            })
        });

        await java.showEntity(player(1n, 0x7e));
        await java.showEntity(player(2n));
        await java.showSkinParts(1n, 0x01);

        expect(sent.filter(({ name }) => name === 'Set Entity Metadata').map(({ value }) => value)).toEqual(
            [
                [1, 0x7e],
                [2, 0x7f],
                [1, 0x01]
            ].map(([entityId, value]) => ({ entityId, entries: [{ index: 16, serializer: 0, value }] }))
        );
    });

    it('lists a player with the signed textures its skin is drawn from, and one without as the default skin', async () => {
        const { sent, java } = presenter();
        const textures = { value: 'dGV4dHVyZXM=', signature: 'c2lnbmVk' };

        java.listProfile({ uuid: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0', name: 'Notch', textures });
        java.listProfile({ uuid: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f1', name: 'Alex' });

        expect(sent.map(({ value }) => value)).toEqual([
            {
                actions: 0x09,
                players: [
                    {
                        uuid: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
                        name: 'Notch',
                        properties: [{ name: 'textures', ...textures }],
                        listed: true
                    }
                ]
            },
            {
                actions: 0x09,
                players: [{ uuid: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f1', name: 'Alex', properties: [], listed: true }]
            }
        ]);
    });

    it("updates a listed player's display name, and clears it so the login name shows again", () => {
        const { sent, java } = presenter();
        const uuid = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';

        java.listOwnProfile({ uuid, name: 'Steve' });
        java.setListedName(uuid, 'Renamed');
        java.setListedName(uuid);

        expect(sent.map(({ value }) => value)).toEqual([
            {
                actions: PlayerInfoAction.AddPlayer | PlayerInfoAction.UpdateListed,
                players: [{ uuid, name: 'Steve', properties: [], listed: true }]
            },
            {
                actions: PlayerInfoAction.UpdateDisplayName,
                players: [{ uuid, displayName: 'Renamed' }]
            },
            {
                actions: PlayerInfoAction.UpdateDisplayName,
                players: [{ uuid, displayName: null }]
            }
        ]);
    });

    it('lists a player with its tab-list display name when one is set', () => {
        const { sent, java } = presenter();
        const uuid = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';

        java.listProfile({ uuid, name: 'Steve', displayName: '§aSteve §7{ping}ms' });

        expect(sent.map(({ value }) => value)).toEqual([
            {
                actions: PlayerInfoAction.AddPlayer | PlayerInfoAction.UpdateListed,
                players: [{ uuid, name: 'Steve', properties: [], listed: true }]
            },
            {
                actions: PlayerInfoAction.UpdateDisplayName,
                players: [{ uuid, displayName: '§aSteve §7{ping}ms' }]
            }
        ]);
    });

    it('ignores a display name update for a player the client has not listed', () => {
        const { sent, java } = presenter();
        java.setListedName('0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0', 'Renamed');
        expect(sent).toEqual([]);
    });

    it("turns the dragon's yaw around for a Java client, which draws it facing its yRot's tail", async () => {
        const { sent, java } = presenter();
        const shown = (runtimeId: bigint, type: string): ShownEntity => ({
            getRuntimeId: () => runtimeId,
            getPosition: () => ({ getX: () => 0, getY: () => 128, getZ: () => 0 }),
            getTrackingRange: () => 8,
            spawnTo: async () => {},
            describe: () => ({ type, feet: { x: 0, y: 128, z: 0 }, yaw: 30, pitch: 0, headYaw: -150 })
        });
        const move = (runtimeId: bigint) => ({
            runtimeId,
            position: { x: 1, y: 128, z: 0 },
            yaw: 90,
            pitch: 0,
            headYaw: 90,
            onGround: false
        });

        await java.showEntity(shown(20n, 'minecraft:ender_dragon'));
        await java.showEntity(shown(21n, 'minecraft:zombie'));
        await java.moveEntities([move(20n), move(21n)]);

        const values = (name: string) => sent.filter((packet) => packet.name === name).map(({ value }) => value);
        expect(values('Spawn Entity')).toEqual([
            expect.objectContaining({ entityId: 20, yaw: -150, headYaw: 30 }),
            expect.objectContaining({ entityId: 21, yaw: 30, headYaw: -150 })
        ]);
        expect(values('Teleport Entity')).toEqual([
            expect.objectContaining({ entityId: 20, yaw: -90 }),
            expect.objectContaining({ entityId: 21, yaw: 90 })
        ]);
        expect(values('Set Head Rotation').slice(-2)).toEqual([
            { entityId: 20, headYaw: -90 },
            { entityId: 21, headYaw: 90 }
        ]);
    });

    it("shows an entity's equipment with its spawn, the filled slots only, and every slot on a change", async () => {
        const { sent, java } = presenter();
        const zombie: ShownEntity = {
            getRuntimeId: () => 12n,
            getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }),
            getTrackingRange: () => 8,
            spawnTo: async () => {},
            describe: () => ({
                type: 'minecraft:zombie',
                feet: { x: 0, y: 64, z: 0 },
                yaw: 0,
                pitch: 0,
                headYaw: 0,
                equipment: { head: { name: 'minecraft:iron_helmet', count: 1 } }
            })
        };

        await java.showEntity(zombie);
        await java.showEquipment(12n, { mainhand: { name: 'minecraft:stone', count: 1 } });

        const equipment = sent.filter(({ name }) => name === 'Set Equipment').map(({ value }) => value);
        expect(equipment[0]).toEqual({
            entityId: 12,
            equipment: [{ slot: 5, item: { item: ITEMS.idOf('minecraft:iron_helmet'), count: 1 } }]
        });
        expect(equipment[1]).toEqual({
            entityId: 12,
            equipment: [
                { slot: 0, item: { item: ITEMS.idOf('minecraft:stone'), count: 1 } },
                ...[1, 5, 4, 3, 2, 6].map((slot) => ({ slot, item: null }))
            ]
        });
    });

    it("sends a villager's type, profession and level, again as its profession changes", async () => {
        const { sent, java } = presenter();
        const standing = {
            onFire: false,
            sneaking: false,
            sprinting: false,
            swimming: false,
            invisible: false,
            gliding: false,
            sleeping: false,
            baby: false
        };
        const villager = { type: 'minecraft:desert', profession: 'minecraft:none', level: 1 };

        await java.showEntity(shownAs(9n, 'minecraft:villager_v2'));
        sent.length = 0;
        await java.showEntityState(9n, { ...standing, villager });
        await java.showEntityState(9n, { ...standing, villager });
        await java.showEntityState(9n, { ...standing, villager: { ...villager, profession: 'minecraft:librarian' } });

        const villagerData = sent.map(({ value }) =>
            isRecord(value) && Array.isArray(value['entries'])
                ? value['entries'].find((entry) => entry.index === 19)
                : undefined
        );
        expect(villagerData).toEqual([
            {
                index: 19,
                serializer: 18,
                // Desert and none, the first entries of 26.3's villager_type and villager_profession.
                value: { type: 0, profession: 0, level: 1 }
            },
            {
                index: 19,
                serializer: 18,
                // The librarian, tenth in 26.3's villager_profession registry.
                value: { type: 0, profession: 9, level: 1 }
            }
        ]);
    });

    it("sends a zombie villager's villager data at its own index, past the conversion flag a villager lacks", async () => {
        const { sent, java } = presenter();
        const villager = { type: 'minecraft:plains', profession: 'minecraft:butcher', level: 1 };

        await java.showEntity(shownAs(10n, 'minecraft:zombie_villager_v2'));
        await java.showEntityState(10n, { ...standingState, villager });
        // A type Java keeps no villager data on gets none, whatever its state carries.
        await java.showEntity(shownAs(11n, 'minecraft:zombie'));
        await java.showEntityState(11n, { ...standingState, villager });

        const entries = sent.flatMap(({ value }) =>
            isRecord(value) && Array.isArray(value['entries']) && typeof value['entityId'] === 'number'
                ? value['entries'].map((entry) => ({ entityId: value['entityId'], ...entry }))
                : []
        );
        expect(entries.filter(({ serializer }) => serializer === JavaEntityDataSerializer.VillagerData)).toEqual([
            {
                entityId: 10,
                index: ENTITY_DATA.fieldOf('minecraft:zombie_villager', 'ZombieVillager.DATA_VILLAGER_DATA')?.index,
                serializer: JavaEntityDataSerializer.VillagerData,
                value: {
                    type: VILLAGER_TYPES.idOf('minecraft:plains'),
                    profession: VILLAGER_PROFESSIONS.idOf('minecraft:butcher'),
                    level: 1
                }
            }
        ]);
    });

    it('sends every entity type only the fields the type has, each with its own serializer', async () => {
        const { sent, java } = presenter();
        const translation = javaEntityTranslation();
        // Every state the server can send, so each type is offered every field there is.
        const everything = {
            ...standingState,
            onFire: true,
            sleeping: true,
            baby: true,
            bed: { x: 0, y: 64, z: 0 },
            beam: { x: 0, y: 128, z: 0 },
            villager: { type: 'minecraft:plains', profession: 'minecraft:butcher', level: 2 }
        };
        for (const [id, name] of ENTITY_TYPES.entries.entries()) {
            const runtimeId = BigInt(100 + id);
            await java.showEntity({
                ...shownAs(runtimeId, translation.toBedrock(id) || name),
                describe: () => ({
                    type: translation.toBedrock(id) || name,
                    feet: { x: 0, y: 64, z: 0 },
                    yaw: 0,
                    pitch: 0,
                    headYaw: 0,
                    facing: 'north',
                    state: everything,
                    item: { name: 'minecraft:stone', count: 1 },
                    experience: 3,
                    firework: { item: { name: 'minecraft:firework_rocket', count: 1 }, shotAtAngle: false }
                })
            });
            await java.showItemCount(runtimeId, 2);
            await java.showSkinParts(runtimeId, 0x7f);
            await java.showEntityDying(runtimeId);
        }

        // The type each entity was shown as, then each field it was sent and the type's own field there.
        const types = new Map(
            sent.flatMap(({ name, value }) =>
                name === AddEntity.name && isRecord(value) && typeof value['type'] === 'number'
                    ? [[value['entityId'], ENTITY_TYPES.nameOf(value['type'])] as const]
                    : []
            )
        );
        const fields = sent.flatMap(({ name, value }) => {
            if (name !== SetEntityData.name || !isRecord(value) || !Array.isArray(value['entries'])) return [];
            const type = types.get(value['entityId']);
            return value['entries'].map(({ index, serializer }) => {
                const own = type === undefined ? undefined : ENTITY_DATA.fieldsOf(type)?.[index];
                return { type, index, serializer, own: own?.serializer };
            });
        });
        expect(types.size).toBeGreaterThan(0);
        expect(fields.filter(({ serializer, own }) => serializer !== own)).toEqual([]);
        // And the fields reach the types that have them.
        const sentTo = (field: string) =>
            fields
                .filter(({ type, index }) => type !== undefined && ENTITY_DATA.fieldOf(type, field)?.index === index)
                .map(({ type }) => type);
        expect(sentTo('ZombieVillager.DATA_VILLAGER_DATA')).toContain('minecraft:zombie_villager');
        expect(sentTo('Villager.DATA_VILLAGER_DATA')).toContain('minecraft:villager');
        expect(sentTo('LivingEntity.DATA_HEALTH_ID')).toContain('minecraft:zombie');
        expect(sentTo('LivingEntity.SLEEPING_POS_ID')).toContain('minecraft:villager');
        expect(sentTo('EndCrystal.DATA_BEAM_TARGET')).toContain('minecraft:end_crystal');
        expect(sentTo('ItemEntity.DATA_ITEM')).toContain('minecraft:item');
        expect(sentTo('ExperienceOrb.DATA_VALUE')).toContain('minecraft:experience_orb');
        expect(sentTo(SKIN_PARTS_FIELD)).toContain('minecraft:mannequin');
        expect(sentTo('FireworkRocketEntity.DATA_SHOT_AT_ANGLE')).toContain('minecraft:firework_rocket');
        expect(sentTo('AgeableMob.DATA_BABY_ID')).toContain('minecraft:pig');
        expect(sentTo('Zombie.DATA_BABY_ID')).toContain('minecraft:husk');
        expect(sentTo('Piglin.DATA_BABY_ID')).toContain('minecraft:piglin');
        expect(sentTo('Zoglin.DATA_BABY_ID')).toContain('minecraft:zoglin');
    });

    it('marks a baby as one, sends nothing for an adult, and sends the change once it grows up', async () => {
        const { sent, java } = presenter();
        const babyAt = ENTITY_DATA.fieldOf('minecraft:zombie', 'Zombie.DATA_BABY_ID')?.index;
        expect(babyAt).toBeTypeOf('number');

        await java.showEntity({
            ...shownAs(9n, 'minecraft:zombie'),
            describe: () => ({
                type: 'minecraft:zombie',
                feet: { x: 0, y: 64, z: 0 },
                yaw: 0,
                pitch: 0,
                headYaw: 0,
                state: { ...standingState, baby: true }
            })
        });
        // A grown zombie is what a client draws a new one as, so it is told nothing.
        await java.showEntity(shownAs(10n, 'minecraft:zombie'));
        await java.showEntityState(10n, standingState);
        await java.showEntityState(9n, standingState);

        const babies = sent.flatMap(({ value }) =>
            isRecord(value) && Array.isArray(value['entries']) && typeof value['entityId'] === 'number'
                ? value['entries']
                      .filter((entry) => entry.index === babyAt)
                      .map((entry) => ({
                          entityId: value['entityId'],
                          value: entry.value,
                          serializer: entry.serializer
                      }))
                : []
        );
        expect(babies).toEqual([
            { entityId: 9, value: true, serializer: JavaEntityDataSerializer.Boolean },
            { entityId: 9, value: false, serializer: JavaEntityDataSerializer.Boolean }
        ]);
    });

    it("sends an end crystal's beam target, and no target once the beam is gone", async () => {
        const { sent, java } = presenter();
        const standing = {
            onFire: false,
            sneaking: false,
            sprinting: false,
            swimming: false,
            invisible: false,
            gliding: false,
            sleeping: false,
            baby: false
        };

        await java.showEntity(shownAs(9n, 'minecraft:ender_crystal'));
        await java.showEntityState(9n, { ...standing, beam: { x: 0, y: 128, z: 0 } });
        await java.showEntityState(9n, { ...standing, beam: null });

        const beams = sent.flatMap(({ value }) =>
            isRecord(value) && Array.isArray(value['entries'])
                ? value['entries'].filter((entry) => entry.index === 8)
                : []
        );
        expect(beams).toEqual([
            { index: 8, serializer: 11, value: { x: 0, y: 128, z: 0 } },
            { index: 8, serializer: 11, value: null }
        ]);
    });

    it("sends an entity's flags and pose when they change, and nothing for a state the client already has", async () => {
        const { sent, java } = presenter();
        const standing = {
            onFire: false,
            sneaking: false,
            sprinting: false,
            swimming: false,
            invisible: false,
            gliding: false,
            sleeping: false,
            baby: false
        };

        await java.showEntity(shownAs(9n, 'minecraft:zombie'));
        sent.length = 0;
        // Nothing for an entity the client was never shown, which has no type to place fields by.
        await java.showEntityState(10n, { ...standing, sneaking: true });
        await java.showEntityState(9n, standing);
        await java.showEntityState(9n, { ...standing, sneaking: true, onFire: true });
        await java.showEntityState(9n, { ...standing, sneaking: true, onFire: true });
        await java.showEntityState(9n, { ...standing, sleeping: true, sneaking: true });

        expect(sent).toEqual([
            {
                name: 'Set Entity Metadata',
                value: {
                    entityId: 9,
                    entries: [
                        { index: 0, serializer: 0, value: 0x03 },
                        { index: 6, serializer: 20, value: 5 },
                        { index: ZOMBIE_BABY, serializer: 8, value: false }
                    ]
                }
            },
            {
                name: 'Set Entity Metadata',
                value: {
                    entityId: 9,
                    // Asleep wins the pose; the crouch stays a flag.
                    entries: [
                        { index: 0, serializer: 0, value: 0x02 },
                        { index: 6, serializer: 20, value: 2 },
                        { index: ZOMBIE_BABY, serializer: 8, value: false }
                    ]
                }
            }
        ]);
    });

    it('shows a mob under the Java type its Bedrock one comes from, and nothing for what it has no facts of', async () => {
        const { sent, java } = presenter();
        const mob = (describe: () => ShownEntityFacts | undefined): ShownEntity => ({
            getRuntimeId: () => 11n,
            getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }),
            getTrackingRange: () => 8,
            spawnTo: async () => {},
            describe
        });

        await java.showEntity(mob(() => undefined));
        await java.showEntity(
            mob(() => ({ type: 'minecraft:cow', feet: { x: 0, y: 64, z: 0 }, yaw: 0, pitch: 0, headYaw: 0 }))
        );

        expect(sent.map(({ name }) => name)).toEqual(['Spawn Entity', 'Set Head Rotation']);
        expect(sent[0]?.value).toMatchObject({ type: ENTITY_TYPES.idOf('minecraft:cow') });
    });

    it("hangs a painting by its facing as Java's direction, and shows none that faces no wall", async () => {
        const { sent, java } = presenter();
        const painting = (runtimeId: bigint, facing?: ShownEntityFacts['facing']): ShownEntity => ({
            getRuntimeId: () => runtimeId,
            getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }),
            getTrackingRange: () => 8,
            spawnTo: async () => {},
            describe: () => ({
                type: 'minecraft:painting',
                feet: { x: 0.5, y: 64.5, z: 0.96875 },
                yaw: 0,
                pitch: 0,
                headYaw: 0,
                ...(facing === undefined ? {} : { facing })
            })
        });

        for (const [id, facing] of [
            [1n, 'north'],
            [2n, 'south'],
            [3n, 'west'],
            [4n, 'east']
        ] as const)
            await java.showEntity(painting(id, facing));
        await java.showEntity(painting(5n));

        const spawns = sent.filter(({ name }) => name === 'Spawn Entity').map(({ value }) => value);
        expect(spawns).toMatchObject([
            { entityId: 1, type: ENTITY_TYPES.idOf('minecraft:painting'), data: 2 },
            { entityId: 2, data: 3 },
            { entityId: 3, data: 4 },
            { entityId: 4, data: 5 }
        ]);
    });

    it("sends a painting's variant as entity data, the picture Java's client draws", async () => {
        const { sent, java } = presenter();
        const variantAt = ENTITY_DATA.fieldOf('minecraft:painting', 'Painting.DATA_PAINTING_VARIANT_ID')?.index;
        expect(variantAt).toBeTypeOf('number');

        await java.showEntity({
            getRuntimeId: () => 9n,
            getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }),
            getTrackingRange: () => 8,
            spawnTo: async () => {},
            describe: () => ({
                type: 'minecraft:painting',
                feet: { x: 0.5, y: 64.5, z: 0.96875 },
                yaw: 0,
                pitch: 0,
                headYaw: 0,
                facing: 'south',
                paintingVariant: 'minecraft:kebab'
            })
        });

        expect(sent.filter(({ name }) => name === 'Set Entity Metadata').map(({ value }) => value)).toEqual([
            {
                entityId: 9,
                entries: [
                    {
                        index: variantAt,
                        serializer: JavaEntityDataSerializer.PaintingVariant,
                        value: { id: 'minecraft:kebab' }
                    }
                ]
            }
        ]);
    });
});

describe('boss bars', () => {
    const bar: ShownBossBar = {
        id: 3,
        actorUniqueId: 7n,
        title: 'TPS 20.0',
        progress: 0.5,
        color: 'rebeccaPurple',
        style: 'notched12'
    };

    it('sends an add with the whole bar, drawing rebecca purple as purple and raising no flags', async () => {
        const sent: { name: string; value: unknown }[] = [];
        const java = new JavaPresenter((definition, value) => void sent.push({ name: definition.name, value }), 7n);

        await java.showBossBar('add', bar);
        await java.showBossBar('progress', { ...bar, progress: 0.75 });
        await java.showBossBar('name', { ...bar, title: 'TPS 19.9' });
        await java.showBossBar('remove', bar);

        const uuid = bossBarUuidOf(3);
        expect(sent).toEqual([
            {
                name: 'Boss Event',
                value: {
                    uuid,
                    operation: {
                        type: JavaBossEventOperation.Add,
                        title: 'TPS 20.0',
                        progress: 0.5,
                        color: JavaBossBarColor.Purple,
                        overlay: JavaBossBarOverlay.Notched12,
                        flags: 0
                    }
                }
            },
            {
                name: 'Boss Event',
                value: { uuid, operation: { type: JavaBossEventOperation.UpdateProgress, progress: 0.75 } }
            },
            {
                name: 'Boss Event',
                value: { uuid, operation: { type: JavaBossEventOperation.UpdateName, title: 'TPS 19.9' } }
            },
            { name: 'Boss Event', value: { uuid, operation: { type: JavaBossEventOperation.Remove } } }
        ]);
    });

    it('gives each bar its own UUID, the same every time', () => {
        expect(bossBarUuidOf(3)).toBe('00000000-0000-0000-0000-000000000003');
        expect(bossBarUuidOf(3)).not.toBe(bossBarUuidOf(4));
    });

    it('sends a title that is a translation key as a translation, and anything else as written', () => {
        expect(javaBossBarTitleOf('entity.minecraft.ender_dragon')).toEqual({
            translate: 'entity.minecraft.ender_dragon'
        });
        expect(javaBossBarTitleOf('§aTPS 20.0')).toBe('§aTPS 20.0');
        expect(javaBossBarTitleOf('1.5')).toBe('1.5');
        expect(javaBossBarTitleOf('Wither')).toBe('Wither');
    });
});

describe('titles', () => {
    it('sends each instruction as its own packet, reading a rawtext title for its text', async () => {
        const sent: { name: string; value: unknown }[] = [];
        const java = new JavaPresenter((definition, value) => void sent.push({ name: definition.name, value }), 7n);

        await java.showTitle({ kind: 'times', fadeIn: 5, stay: 40, fadeOut: 10 });
        await java.showTitle({ kind: 'subtitle', text: 'below' });
        await java.showTitle({ kind: 'title', text: '{"rawtext":[{"text":"Hi"}]}', raw: true });
        await java.showTitle({ kind: 'actionbar', text: '§cLow health' });
        await java.showTitle({ kind: 'clear' });
        await java.showTitle({ kind: 'reset' });

        expect(sent).toEqual([
            { name: 'Set Title Animation Times', value: { fadeIn: 5, stay: 40, fadeOut: 10 } },
            { name: 'Set Subtitle Text', value: { text: 'below' } },
            { name: 'Set Title Text', value: { text: 'Hi' } },
            { name: 'Set Action Bar Text', value: { text: '§cLow health' } },
            { name: 'Clear Titles', value: { resetTimes: false } },
            { name: 'Clear Titles', value: { resetTimes: true } }
        ]);
    });
});

describe('the scoreboard', () => {
    const kills = {
        name: 'kills',
        displayName: 'Kills',
        criterion: 'dummy',
        sortOrder: 'descending' as const,
        scores: [{ holder: 'Steve', identity: 1n, value: 3 }]
    };
    const presenter = () => {
        const sent: { name: string; value: unknown }[] = [];
        const java = new JavaPresenter((definition, value) => void sent.push({ name: definition.name, value }), 7n);
        return { sent, java };
    };

    it('adds an objective before a slot shows it, then sends every score in it', async () => {
        const { sent, java } = presenter();

        await java.showDisplaySlot('sidebar', kills);

        expect(sent).toEqual([
            {
                name: 'Update Objectives',
                value: {
                    objective: 'kills',
                    change: { method: 0, displayName: 'Kills', renderType: 0, numberFormat: null }
                }
            },
            { name: 'Display Objective', value: { slot: 1, objective: 'kills' } },
            {
                name: 'Update Score',
                value: { owner: 'Steve', objective: 'kills', score: 3, displayName: null, numberFormat: null }
            }
        ]);
    });

    it('adds an objective two slots show once, and renames it when its display name changes', async () => {
        const { sent, java } = presenter();

        await java.showDisplaySlot('sidebar', kills);
        await java.showDisplaySlot('list', kills);
        await java.showDisplaySlot('belowname', { ...kills, displayName: 'Kills!' });

        expect(sent.filter(({ name }) => name === 'Update Objectives').map(({ value }) => value)).toEqual([
            { objective: 'kills', change: { method: 0, displayName: 'Kills', renderType: 0, numberFormat: null } },
            { objective: 'kills', change: { method: 2, displayName: 'Kills!', renderType: 0, numberFormat: null } }
        ]);
        expect(sent.filter(({ name }) => name === 'Display Objective').map(({ value }) => value)).toEqual([
            { slot: 1, objective: 'kills' },
            { slot: 0, objective: 'kills' },
            { slot: 2, objective: 'kills' }
        ]);
    });

    it('empties a slot and takes off the objective once no slot shows it', async () => {
        const { sent, java } = presenter();
        await java.showDisplaySlot('sidebar', kills);
        sent.length = 0;

        await java.showDisplaySlot('sidebar', undefined);
        await java.showDisplaySlot('sidebar', undefined);
        await java.showScore('kills', { holder: 'Steve', identity: 1n }, 4);

        expect(sent).toEqual([
            { name: 'Display Objective', value: { slot: 1, objective: '' } },
            { name: 'Update Objectives', value: { objective: 'kills', change: { method: 1 } } }
        ]);
    });

    it("sends a shown objective's score changes and resets, and removes it when it goes", async () => {
        const { sent, java } = presenter();
        await java.showDisplaySlot('sidebar', kills);
        sent.length = 0;

        await java.showScore('kills', { holder: 'Alex', identity: 2n }, 5);
        await java.showScore('kills', { holder: 'Steve', identity: 1n }, undefined);
        await java.removeObjective('kills');
        await java.removeObjective('kills');

        expect(sent).toEqual([
            {
                name: 'Update Score',
                value: { owner: 'Alex', objective: 'kills', score: 5, displayName: null, numberFormat: null }
            },
            { name: 'Reset Score', value: { owner: 'Steve', objective: 'kills' } },
            { name: 'Update Objectives', value: { objective: 'kills', change: { method: 1 } } }
        ]);
    });

    it('shows nothing in a slot Java does not have', async () => {
        const { sent, java } = presenter();

        await java.showDisplaySlot('sidebar.team.red', kills);

        expect(sent).toEqual([]);
    });
});

describe('tab list game modes', () => {
    const steve = (gamemode?: Gametype) => ({
        getRuntimeId: () => 9n,
        getPosition: () => ({ getX: () => 1, getY: () => 65.62, getZ: () => 2 }),
        getTrackingRange: () => 8,
        spawnTo: async () => {},
        describe: () => ({
            type: 'minecraft:player',
            feet: { x: 1, y: 64, z: 2 },
            yaw: 0,
            pitch: 0,
            headYaw: 0,
            player: {
                uuid: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
                name: 'Steve',
                ...(gamemode === undefined ? {} : { gamemode })
            }
        })
    });
    const gameModeUpdates = (sent: readonly { name: string; value: unknown }[]) =>
        sent.filter(({ name }) => name === 'Player Info Update (game mode)').map(({ value }) => value);

    it('lists another player with its game mode, and updates the entry when the mode changes', async () => {
        const sent: { name: string; value: unknown }[] = [];
        const java = new JavaPresenter((definition, value) => void sent.push({ name: definition.name, value }), 7n);

        await java.showEntity(steve(Gametype.CREATIVE));
        await java.sendPlayerGameMode(9n, Gametype.SPECTATOR);

        expect(gameModeUpdates(sent)).toEqual([
            { actions: 0x04, players: [{ uuid: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0', gameMode: 1 }] },
            { actions: 0x04, players: [{ uuid: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0', gameMode: 3 }] }
        ]);
    });

    it("shows its own player's abilities by game mode and flight, and no other player's", async () => {
        const sent: { name: string; value: unknown }[] = [];
        const java = new JavaPresenter((definition, value) => void sent.push({ name: definition.name, value }), 7n);
        const target = {
            runtimeId: 7n,
            canFly: false,
            flying: false,
            op: false,
            commandLevel: CommandPermissionLevel.ANY
        };

        await java.sendAbilities({ ...target, gamemode: Gametype.CREATIVE });
        await java.sendAbilities({ ...target, gamemode: Gametype.SPECTATOR });
        await java.sendAbilities({ ...target, gamemode: Gametype.SURVIVAL, canFly: true, flying: true });
        await java.sendAbilities({ ...target, runtimeId: 9n, gamemode: Gametype.CREATIVE });

        expect(sent.filter(({ name }) => name === 'Player Abilities').map(({ value }) => value)).toEqual([
            {
                flags: JavaAbilityFlag.Invulnerable | JavaAbilityFlag.MayFly | JavaAbilityFlag.Instabuild,
                flyingSpeed: 0.05,
                walkingSpeed: 0.1
            },
            {
                flags: JavaAbilityFlag.Invulnerable | JavaAbilityFlag.Flying | JavaAbilityFlag.MayFly,
                flyingSpeed: 0.05,
                walkingSpeed: 0.1
            },
            { flags: JavaAbilityFlag.Flying | JavaAbilityFlag.MayFly, flyingSpeed: 0.05, walkingSpeed: 0.1 }
        ]);
    });

    describe('attributes and effects', () => {
        const record = () => {
            const sent: { name: string; value: unknown }[] = [];
            const java = new JavaPresenter((definition, value) => void sent.push({ name: definition.name, value }), 7n);
            return { sent, java };
        };
        const movement = new Attribute({ name: AttributeIds.Movement, min: 0, max: 1024, def: 0.1, value: 0.1 });
        const health = new Attribute({ name: AttributeIds.Health, min: 0, max: 24, def: 20, value: 17 });
        const speed = {
            id: 'minecraft:speed',
            amplifier: 1,
            durationTicks: 600,
            ambient: false,
            showParticles: true,
            showIcon: true
        };

        it("sends its own speed with Speed's and the sprint's modifiers, and its maximum health", async () => {
            const { sent, java } = record();

            await java.showAttributes(7n, [movement, health], { effects: [speed], sprinting: true });

            expect(sent).toEqual([
                {
                    name: 'Update Attributes',
                    value: {
                        entityId: 7,
                        attributes: [
                            {
                                attribute: 'minecraft:movement_speed',
                                base: 0.1,
                                modifiers: [
                                    {
                                        id: 'minecraft:effect.speed',
                                        amount: 0.20000000298023224 * 2,
                                        operation: 'add_multiplied_total'
                                    },
                                    {
                                        id: 'minecraft:sprinting',
                                        amount: 0.30000001192092896,
                                        operation: 'add_multiplied_total'
                                    }
                                ]
                            },
                            { attribute: 'minecraft:max_health', base: 24, modifiers: [] }
                        ]
                    }
                }
            ]);
        });

        it("sends powder snow's slowdown as Java's add_value modifier on its own speed", async () => {
            const { sent, java } = record();

            await java.showAttributes(7n, [movement], { effects: [], sprinting: false, frost: -0.025 });

            expect(sent).toEqual([
                {
                    name: 'Update Attributes',
                    value: {
                        entityId: 7,
                        attributes: [
                            {
                                attribute: 'minecraft:movement_speed',
                                base: 0.1,
                                modifiers: [{ id: 'minecraft:powder_snow', amount: -0.025, operation: 'add_value' }]
                            }
                        ]
                    }
                }
            ]);
        });

        it("sends no other entity's attributes, and nothing for attributes Java has no packet for", async () => {
            const { sent, java } = record();
            const hunger = new Attribute({ name: AttributeIds.PlayerHunger, min: 0, max: 20, def: 20, value: 20 });

            await java.showAttributes(9n, [movement]);
            await java.showAttributes(7n, [hunger]);

            expect(sent).toEqual([]);
        });

        it("shows its own effects as they are added, updated and removed, and no other entity's", async () => {
            const { sent, java } = record();

            await java.showStatusEffect(7n, speed, 'add');
            await java.showStatusEffect(7n, { ...speed, durationTicks: 300 }, 'update');
            await java.showStatusEffect(7n, speed, 'remove');
            await java.showStatusEffect(9n, speed, 'add');

            const flags = JavaMobEffectFlag.Visible | JavaMobEffectFlag.ShowIcon;
            expect(sent).toEqual([
                {
                    name: 'Entity Effect',
                    value: {
                        entityId: 7,
                        effect: 'minecraft:speed',
                        amplifier: 1,
                        duration: 600,
                        flags: flags | JavaMobEffectFlag.Blend
                    }
                },
                {
                    name: 'Entity Effect',
                    value: { entityId: 7, effect: 'minecraft:speed', amplifier: 1, duration: 300, flags }
                },
                { name: 'Remove Entity Effect', value: { entityId: 7, effect: 'minecraft:speed' } }
            ]);
        });

        it('shows a Bedrock effect by its Java name, and none Java lacks', async () => {
            const { sent, java } = record();

            await java.showStatusEffect(7n, { ...speed, id: 'minecraft:village_hero' }, 'add');
            await java.showStatusEffect(7n, { ...speed, id: 'minecraft:empty' }, 'add');

            expect(sent.map(({ value }) => (value as { effect: string }).effect)).toEqual([
                'minecraft:hero_of_the_village'
            ]);
        });
    });

    it('updates its own entry once listed, and leaves a player it has no entry for alone', async () => {
        const sent: { name: string; value: unknown }[] = [];
        const java = new JavaPresenter((definition, value) => void sent.push({ name: definition.name, value }), 7n);
        const own = '00000000-0000-0000-0000-000000000007';

        await java.sendPlayerGameMode(7n, Gametype.CREATIVE);
        await java.sendPlayerGameMode(9n, Gametype.CREATIVE);
        java.listOwnProfile({ uuid: own, name: 'Alex' });
        await java.sendPlayerGameMode(7n, Gametype.ADVENTURE);

        expect(gameModeUpdates(sent)).toEqual([{ actions: 0x04, players: [{ uuid: own, gameMode: 2 }] }]);
    });
});

describe('a scoreboard snapshot that drops holders', () => {
    const snapshot = (scores: readonly { holder: string; value: number }[]) => ({
        name: 'kills',
        displayName: 'Kills',
        criterion: 'dummy',
        sortOrder: 'descending' as const,
        scores: scores.map((score, index) => ({ ...score, identity: BigInt(index + 1) }))
    });

    it('resets the holders a later snapshot no longer has, and keeps the rest', async () => {
        const sent: { name: string; value: unknown }[] = [];
        const java = new JavaPresenter((definition, value) => void sent.push({ name: definition.name, value }), 7n);
        await java.showDisplaySlot(
            'sidebar',
            snapshot([
                { holder: 'Steve', value: 3 },
                { holder: 'Alex', value: 2 }
            ])
        );
        sent.length = 0;

        await java.showDisplaySlot('sidebar', snapshot([{ holder: 'Steve', value: 4 }]));
        await java.showDisplaySlot('sidebar', snapshot([]));

        expect(sent.filter(({ name }) => name !== 'Display Objective')).toEqual([
            { name: 'Reset Score', value: { owner: 'Alex', objective: 'kills' } },
            {
                name: 'Update Score',
                value: { owner: 'Steve', objective: 'kills', score: 4, displayName: null, numberFormat: null }
            },
            { name: 'Reset Score', value: { owner: 'Steve', objective: 'kills' } }
        ]);
    });
});

describe('the world state', () => {
    const presenter = () => {
        const sent: { name: string; value: unknown }[] = [];
        const java = new JavaPresenter((definition, value) => void sent.push({ name: definition.name, value }), 7n);
        return { sent, java };
    };
    const overworldClock = (
        CONFIGURATION.registries.find(({ registry }) => registry === 'minecraft:world_clock')?.entries ?? []
    ).indexOf('minecraft:overworld');

    it("sends the time as the game time and the Overworld's clock, held still while the day is", async () => {
        const { sent, java } = presenter();

        await java.sendTime({ dayTime: 18_000, gameTime: 30_000, advancing: true });
        await java.sendTime({ dayTime: 6000, gameTime: 30_020, advancing: false });

        expect(overworldClock).toBeGreaterThanOrEqual(0);
        expect(sent).toEqual([
            {
                name: 'Update Time',
                value: {
                    gameTime: 30_000n,
                    clocks: [{ clock: overworldClock, totalTicks: 18_000n, partialTick: 0, rate: 1 }]
                }
            },
            {
                name: 'Update Time',
                value: {
                    gameTime: 30_020n,
                    clocks: [{ clock: overworldClock, totalTicks: 6000n, partialTick: 0, rate: 0 }]
                }
            }
        ]);
    });

    it('starts the rain with its strength, adds the storm, and ends both, sending nothing for the same weather', async () => {
        const { sent, java } = presenter();

        await java.showWeather(undefined, 'rain');
        await java.showWeather('clear', 'rain');
        await java.showWeather('rain', 'thunder');
        await java.showWeather('thunder', 'clear');

        expect(sent.map(({ value }) => value)).toEqual([
            { event: 1, value: 0 },
            { event: 7, value: 1 },
            { event: 8, value: 0 },
            { event: 7, value: 1 },
            { event: 8, value: 1 },
            { event: 2, value: 0 },
            { event: 7, value: 0 },
            { event: 8, value: 0 }
        ]);
    });

    it('shows the weather again once a respawn gave the client a new level', async () => {
        const { sent, java } = presenter();
        await java.showWeather(undefined, 'rain');
        await java.showRespawn({
            gamemode: Gametype.SURVIVAL,
            dimension: { id: 'minecraft:overworld', seaLevel: 63, bedrockId: 0 },
            feet: { x: 0, y: 64, z: 0 },
            keepData: false,
            replacesWorld: false
        });
        sent.length = 0;

        await java.showWeather('clear', 'rain');

        expect(sent.map(({ value }) => value)).toEqual([
            { event: 1, value: 0 },
            { event: 7, value: 1 },
            { event: 8, value: 0 }
        ]);
    });

    it('sends the difficulty with its lock, the world spawn and the ticking state', async () => {
        const { sent, java } = presenter();

        await java.showDifficulty(Difficulty.HARD, true);
        await java.showWorldSpawn({
            dimension: { id: 'minecraft:overworld', bedrockId: 0 },
            position: { x: 8, y: 64, z: -8 },
            yaw: 90
        });
        await java.showTicking({ rate: 10, frozen: true });
        await java.showTickStep(40);

        expect(sent).toEqual([
            { name: 'Change Difficulty', value: { difficulty: 3, locked: true } },
            {
                name: 'Set Default Spawn Position',
                value: { dimension: 'minecraft:overworld', position: { x: 8, y: 64, z: -8 }, yaw: 90, pitch: 0 }
            },
            { name: 'Set Ticking State', value: { tickRate: 10, frozen: true } },
            { name: 'Step Tick', value: { steps: 40 } }
        ]);
    });

    it('drops the chunks that left the view, and tells the client its new radius', async () => {
        const { sent, java } = presenter();

        await java.chunkWire.forget([
            { x: 3, z: -1 },
            { x: 4, z: -1 }
        ]);
        await java.chunkWire.radius(6);

        expect(sent).toEqual([
            { name: 'Unload Chunk', value: { x: 3, z: -1 } },
            { name: 'Unload Chunk', value: { x: 4, z: -1 } },
            { name: 'Set Render Distance', value: { radius: 6 } },
            { name: 'Set Simulation Distance', value: { distance: 6 } }
        ]);
    });

    it('sends a transfer as the host and the port', async () => {
        const { sent, java } = presenter();

        await java.transfer('play.example.org', 25_565);

        expect(sent).toEqual([
            { name: 'Transfer (play)', value: { host: 'play.example.org', port: 25_565, properties: [] } }
        ]);
    });
});

describe('items and experience', () => {
    const presenter = () => {
        const sent: { name: string; value: unknown }[] = [];
        const java = new JavaPresenter((definition, value) => void sent.push({ name: definition.name, value }), 7n);
        return { sent, java };
    };
    const lying = (
        runtimeId: bigint,
        facts: Partial<ShownEntityFacts> & Pick<ShownEntityFacts, 'type'>
    ): ShownEntity => ({
        getRuntimeId: () => runtimeId,
        getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }),
        getTrackingRange: () => 6,
        spawnTo: async () => {},
        describe: () => ({ feet: { x: 0, y: 64, z: 0 }, yaw: 0, pitch: 0, headYaw: 0, ...facts })
    });

    it('shows the stack an item entity holds and the value of an orb, with their spawns', async () => {
        const { sent, java } = presenter();

        await java.showEntity(lying(20n, { type: 'minecraft:item', item: { name: 'minecraft:stone', count: 3 } }));
        await java.showEntity(lying(21n, { type: 'minecraft:xp_orb', experience: 17 }));

        expect(sent.filter(({ name }) => name === 'Set Entity Metadata').map(({ value }) => value)).toEqual([
            {
                entityId: 20,
                entries: [{ index: 8, serializer: 7, value: { item: ITEMS.idOf('minecraft:stone'), count: 3 } }]
            },
            { entityId: 21, entries: [{ index: 8, serializer: 1, value: 17 }] }
        ]);
    });

    it("resends an item entity's stack with the count a merge gave it, and nothing for an item it never showed", async () => {
        const { sent, java } = presenter();

        await java.showEntity(lying(20n, { type: 'minecraft:item', item: { name: 'minecraft:stone', count: 3 } }));
        await java.showItemCount(20n, 10);
        await java.showItemCount(21n, 4);
        await java.hideEntity(20n);
        await java.showItemCount(20n, 12);

        expect(sent.filter(({ name }) => name === 'Set Entity Metadata').map(({ value }) => value)).toEqual(
            [3, 10].map((count) => ({
                entityId: 20,
                entries: [{ index: 8, serializer: 7, value: { item: ITEMS.idOf('minecraft:stone'), count } }]
            }))
        );
    });

    it('sends a pickup with how many it took, and the experience bar with its total points', async () => {
        const { sent, java } = presenter();

        await java.showPickUp(20n, 7n, 2);
        // Level 3 holds 7 + 9 + 11 points, and half of level 3's 13 rounds to 7.
        await java.showExperience({ level: 3, progress: 0.5 });

        expect(sent).toEqual([
            { name: 'Pickup Item', value: { itemId: 20, collectorId: 7, amount: 2 } },
            { name: 'Set Experience', value: { progress: 0.5, level: 3, total: 34 } }
        ]);
    });

    it("stops the experience total at the largest VarInt, which the highest levels' points pass", async () => {
        const { sent, java } = presenter();

        // The level attribute's maximum, whose points come to 2761645247.
        await java.showExperience({ level: 24_791, progress: 0 });

        expect(sent).toEqual([{ name: 'Set Experience', value: { progress: 0, level: 24_791, total: 2_147_483_647 } }]);
    });
});

describe('secure chat', () => {
    const STEVE = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
    const steve = {
        getRuntimeId: () => 9n,
        getPosition: () => ({ getX: () => 1, getY: () => 65.62, getZ: () => 2 }),
        getTrackingRange: () => 8,
        spawnTo: async () => {},
        describe: () => ({
            type: 'minecraft:player',
            feet: { x: 1, y: 64, z: 2 },
            yaw: 0,
            pitch: 0,
            headYaw: 0,
            player: { uuid: STEVE, name: 'Steve' }
        })
    };
    const session = {
        sessionId: STEVE,
        expiresAt: 1n,
        publicKey: Buffer.alloc(3, 1),
        keySignature: Buffer.alloc(4, 2)
    };
    const signature = {
        sessionId: STEVE,
        index: 3,
        timestamp: 1_764_000_000_000n,
        salt: 5n,
        signature: Buffer.alloc(256, 8),
        lastSeen: [Buffer.alloc(256, 7)]
    };
    const line = (fields: Partial<ShownMessage> = {}) =>
        message({ message: 'hi', kind: 'chat', sourceName: 'Steve', sender: { uuid: STEVE }, ...fields });

    /** A presenter with secure chat on or off, which knows Steve's session, and what it sent by name. */
    const presenter = (enabled: boolean) => {
        const sent: { name: string; value: unknown }[] = [];
        const chat = new JavaChat(enabled);
        const java = new JavaPresenter(
            (definition, value) => void sent.push({ name: definition.name, value }),
            7n,
            undefined,
            undefined,
            undefined,
            undefined,
            chat,
            (uuid) => (uuid === STEVE ? session : undefined)
        );
        return { java, sent, chat };
    };

    it("shows a listed player's signed line as player chat, and remembers its signature", async () => {
        const { java, sent, chat } = presenter(true);
        await java.showEntity(steve);

        await java.sendMessage(line({ sender: { uuid: STEVE, signature } }));

        expect(sent.find(({ name }) => name === 'Player Info Update (chat session)')?.value).toEqual({
            actions: 0x02,
            players: [{ uuid: STEVE, session }]
        });
        expect(sent.find(({ name }) => name === 'Player Chat Message')?.value).toMatchObject({
            globalIndex: 0,
            sender: STEVE,
            index: 3,
            signature: signature.signature,
            content: 'hi',
            timestamp: signature.timestamp,
            salt: 5n,
            lastSeen: [{ signature: signature.lastSeen[0] }],
            chatType: { type: 0, name: 'Steve', target: null }
        });
        expect(chat.cache.pack(signature.signature)).toEqual({ id: 0 });
        expect(chat.lastSeen.trackedCount).toBe(21);
    });

    it('shows a line from a player the client does not list as disguised chat', async () => {
        const { java, sent } = presenter(true);

        await java.sendMessage(line());

        expect(sent).toEqual([
            {
                name: 'Disguised Chat Message',
                value: { message: 'hi', chatType: { type: 0, name: 'Steve', target: null } }
            }
        ]);
    });

    it('shows every line as a system message without secure chat', async () => {
        const { java, sent } = presenter(false);
        await java.showEntity(steve);
        sent.length = 0;

        await java.sendMessage(line({ sender: { uuid: STEVE, signature } }));

        expect(sent.map(({ name }) => name)).toEqual(['System Chat Message']);
    });
});

describe('JavaPresenter.showAdvancementMade', () => {
    const presenter = () => {
        const sent: { name: string; value: unknown }[] = [];
        const send = <D extends JavaPacketDefinition>(definition: D, value: JavaPayload<D>) =>
            void sent.push({ name: definition.name, value });
        return { sent, java: new JavaPresenter(send, 7n) };
    };
    /** A display that announces itself, with the frame and title a test gives it. */
    const display = (frame: AdvancementFrame, title: unknown): AdvancementDisplay => ({
        icon: { id: 'minecraft:stone_pickaxe', count: 1 },
        title,
        description: { translate: 'advancements.story.mine_stone.description' },
        frame,
        showToast: true,
        announceToChat: true,
        hidden: false
    });

    it("words the line by the frame, as vanilla does, and leaves the title's key to the client", async () => {
        const { sent, java } = presenter();

        await java.showAdvancementMade({
            player: 'Steve',
            display: display('task', { translate: 'advancements.story.mine_stone.title' }),
            name: 'Stone Age'
        });
        await java.showAdvancementMade({
            player: 'Steve',
            display: display('challenge', { translate: 'advancements.nether.all_effects.title' }),
            name: 'How Did We Get Here?'
        });

        expect(sent).toEqual([
            {
                name: 'System Chat Message',
                value: {
                    content: {
                        translate: 'chat.type.advancement.task',
                        with: [
                            'Steve',
                            {
                                translate: 'chat.square_brackets',
                                with: [{ translate: 'advancements.story.mine_stone.title' }]
                            }
                        ]
                    },
                    overlay: false
                }
            },
            {
                name: 'System Chat Message',
                value: {
                    content: {
                        translate: 'chat.type.advancement.challenge',
                        with: [
                            'Steve',
                            {
                                translate: 'chat.square_brackets',
                                with: [{ translate: 'advancements.nether.all_effects.title' }]
                            }
                        ]
                    },
                    overlay: false
                }
            }
        ]);
    });

    it('falls back to the English name when the title is no text component', async () => {
        const { sent, java } = presenter();

        await java.showAdvancementMade({ player: 'Steve', display: display('goal', 42), name: 'custom:goal' });

        expect(sent[0]?.value).toEqual({
            content: {
                translate: 'chat.type.advancement.goal',
                with: ['Steve', { translate: 'chat.square_brackets', with: ['custom:goal'] }]
            },
            overlay: false
        });
    });
});

describe("a boat's paddles", () => {
    const still = {
        onFire: false,
        sneaking: false,
        sprinting: false,
        swimming: false,
        invisible: false,
        gliding: false,
        sleeping: false
    };
    const left = ENTITY_DATA.fieldOf('minecraft:oak_boat', 'AbstractBoat.DATA_ID_PADDLE_LEFT')?.index;
    const right = ENTITY_DATA.fieldOf('minecraft:oak_boat', 'AbstractBoat.DATA_ID_PADDLE_RIGHT')?.index;
    const paddlesIn = (entries: ReturnType<typeof javaEntityDataOf>) =>
        entries.filter(({ index }) => index === left || index === right).map(({ value }) => value);

    it('turns the paddle a rower rows with, and neither of a boat at rest', () => {
        expect(
            paddlesIn(javaEntityDataOf({ ...still, paddles: { left: true, right: false } }, 'minecraft:oak_boat'))
        ).toEqual([true, false]);
        expect(paddlesIn(javaEntityDataOf(still, 'minecraft:oak_boat'))).toEqual([false, false]);
    });

    it('writes no paddle into an entity that has none', () => {
        const entries = javaEntityDataOf({ ...still, paddles: { left: true, right: true } }, 'minecraft:pig');
        expect(
            entries.every(({ serializer, value }) => serializer !== JavaEntityDataSerializer.Boolean || value === false)
        ).toBe(true);
    });
});

describe('a silent entity', () => {
    const still = {
        onFire: false,
        sneaking: false,
        sprinting: false,
        swimming: false,
        invisible: false,
        gliding: false,
        sleeping: false
    };
    const silentAt = ENTITY_DATA.fieldOf('minecraft:pig', 'Entity.DATA_SILENT')?.index;
    const silentIn = (entries: ReturnType<typeof javaEntityDataOf>) =>
        entries.find(({ index }) => index === silentAt)?.value;

    it("sets Java's silent field while the entity is silent, and clears it after", () => {
        expect(silentIn(javaEntityDataOf({ ...still, silent: true }, 'minecraft:pig'))).toBe(true);
        expect(silentIn(javaEntityDataOf({ ...still, silent: false }, 'minecraft:pig'))).toBe(false);
        expect(silentIn(javaEntityDataOf(still, 'minecraft:pig'))).toBeUndefined();
    });
});

describe("a horse's stand and a camel's dash", () => {
    const still = {
        onFire: false,
        sneaking: false,
        sprinting: false,
        swimming: false,
        invisible: false,
        gliding: false,
        sleeping: false
    };
    const valueAt = (entries: ReturnType<typeof javaEntityDataOf>, index: number | undefined) =>
        entries.find((entry) => entry.index === index)?.value;

    it("sets the stand bit of a standing horse's flags, and clears it once it is down", () => {
        const flags = ENTITY_DATA.fieldOf('minecraft:horse', 'AbstractHorse.DATA_ID_FLAGS')?.index;
        expect(valueAt(javaEntityDataOf({ ...still, standing: true }, 'minecraft:horse'), flags)).toBe(32);
        expect(valueAt(javaEntityDataOf(still, 'minecraft:horse'), flags)).toBe(0);
    });

    it("sets a dashing camel's dash", () => {
        const dash = ENTITY_DATA.fieldOf('minecraft:camel', 'Camel.DASH')?.index;
        expect(valueAt(javaEntityDataOf({ ...still, dashing: true }, 'minecraft:camel'), dash)).toBe(true);
        expect(valueAt(javaEntityDataOf(still, 'minecraft:camel'), dash)).toBe(false);
    });

    it('writes neither into an entity that has no such field', () => {
        const entries = javaEntityDataOf({ ...still, standing: true, dashing: true }, 'minecraft:pig');
        expect(entries.some(({ value }) => value === 32 || value === true)).toBe(false);
    });
});
