// @module-tag integration

/**
 * A Java Edition client on the server: `@jsprismarine/client`'s `JavaClient` joins a stepped
 * flat-world server over TCP, beside a Bedrock client on a loopback pipe, and each sees what the
 * other does. The pig's death needs the Bedrock pack's entity types, so that test is tagged
 * `real-data`.
 */
import {
    AddEntity,
    Attack,
    DamageEvent,
    AwardStats,
    ClientCommand,
    ClientCommandAction,
    CommandSuggestion,
    CommandSuggestions,
    Commands,
    ContainerSetContent,
    ContainerSetData,
    ContainerClick,
    ContainerCloseServerbound,
    ContainerSetSlot,
    EntityEvent,
    GameEvent,
    OpenScreen,
    PickItemFromBlock,
    PlayerCommand,
    PlayerCommandAction,
    JavaEntityFlag,
    JavaEntityEvent,
    JavaEntityDataSerializer,
    PlayClientInformation,
    PlayerInfoUpdateDisplayName,
    RemoveEntities,
    SetCarriedItem,
    SetCreativeModeSlot,
    SetCenterChunk,
    SetCursorItem,
    SetEntityData,
    SetHeldSlot,
    UseItemOn,
    WIN_GAME
} from '@jsprismarine/protocol/java/packet/play';
import { JavaChatVisibility, JavaMainHand, JavaParticleStatus } from '@jsprismarine/protocol/java/packet/configuration';
import type { JavaItemStack } from '@jsprismarine/protocol/java/packet/itemStack';
import type { JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import {
    CUSTOM_STATS,
    ENTITY_DATA,
    ENTITY_TYPES,
    ITEMS,
    STAT_TYPES
} from '@jsprismarine/protocol/java/versions/newest';
import type { JavaText } from '@jsprismarine/protocol/java/wire/javaTypes';
import { Vector3 } from '@jsprismarine/math';
import ContainerSetDataPacket from '@jsprismarine/protocol/bedrock/packet/ContainerSetDataPacket';
import InventorySlotPacket from '@jsprismarine/protocol/bedrock/packet/InventorySlotPacket';
import LevelSoundEventPacket from '@jsprismarine/protocol/bedrock/packet/LevelSoundEventPacket';
import SetActorDataPacket from '@jsprismarine/protocol/bedrock/packet/SetActorDataPacket';
import { ActorFlags } from '@jsprismarine/minecraft/ActorFlags';
import { BuildPlatform, LevelSoundEvent } from '@jsprismarine/minecraft';
import AddPlayerPacket from '@jsprismarine/protocol/bedrock/packet/AddPlayerPacket';
import PlayerListPacket from '@jsprismarine/protocol/bedrock/packet/PlayerListPacket';
import { FACINGS, hangingState } from '@jsprismarine/prismarine/entity/data/hangingEntities';
import { paintingState } from '@jsprismarine/prismarine/entity/data/paintings';
import { SKIN_PARTS_FIELD } from '@jsprismarine/prismarine/editions/java/JavaPresenter';
import { plainTextOf } from '@jsprismarine/text/component';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { shownText, untilJavaReceived } from './scenarioSupport.test-utils';

/** A text component's words, with every translation argument, as one string to search. */
const wordsOf = (text: JavaText): string =>
    plainTextOf(text, ({ translate, with: args = [] }) => [translate, ...args.map(wordsOf)].join(' '));

/** Where a firework rocket keeps one of its fields, as Java names it. */
const fireworkField = (field: string): number | undefined =>
    ENTITY_DATA.fieldOf('minecraft:firework_rocket', field)?.index;

describe('a Java Edition client', () => {
    let loopback: LoopbackServer;
    let java: JavaClient;
    const chat: string[] = [];
    /** The entity ids the client was shown, which it names an entity by. */
    const shownEntities: number[] = [];
    /** Steve, a Bedrock player, once {@link joinSteve} has joined him. */
    let steveClient: LoopbackPlayer;
    let steveJoined = false;
    /**
     * Joins Steve the first time a test needs him. The real-data shard runs only the tagged tests,
     * so the advancement test cannot count on the chat test having joined him: once it found nobody
     * to give its stone to. A full run still joins him in the chat test, where he always joined.
     */
    const joinSteve = async (): Promise<LoopbackPlayer> => {
        if (!steveJoined) {
            steveClient = await loopback.join('Steve');
            steveJoined = true;
        }
        return steveClient;
    };
    /** A player's session on the server, by name. */
    const sessionNamed = (name: string) => {
        const found = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === name);
        if (found === undefined) throw new Error(`${name} should be on`);
        return found;
    };

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-client',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        java = await loopback.joinJava('Alex', { language: 'sv_se' });
        java.on('chat', (content) => chat.push(wordsOf(content)));
        // Every entity the client is shown, one `Spawn Entity` after another until it hangs up.
        const watch = (): void =>
            void java.next(AddEntity).then(
                ({ entityId }) => {
                    shownEntities.push(entityId);
                    watch();
                },
                () => {}
            );
        watch();
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    it('joins in play, placed in the world, with the chunks around it', () => {
        const pose = java.getPose();

        expect(java.getPhase()).toBe('play');
        expect(pose).toBeDefined();
        expect(java.getLogin()?.dimension).toBe('minecraft:overworld');
        expect(java.hasChunk(Math.floor(pose!.x / 16), Math.floor(pose!.z / 16))).toBe(true);
    });

    it("plays in the language its settings name, which scripts read as the player's locale", () => {
        const alex = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Alex');

        expect(alex?.getPlayer().locale).toBe('sv_SE');
    });

    it("updates and clears a listed player's tab-list name", async () => {
        const session = sessionNamed('Alex');
        const uuid = session.identity.uuid;

        const renamed = untilJavaReceived(
            loopback,
            java.next(PlayerInfoUpdateDisplayName),
            'the Java client never received the tab-list rename'
        );
        await session.setPlayerListName('Renamed');
        expect(await renamed).toEqual({
            actions: 0x20,
            players: [{ uuid, displayName: 'Renamed' }]
        });

        const cleared = untilJavaReceived(
            loopback,
            java.next(PlayerInfoUpdateDisplayName),
            'the Java client never received the tab-list reset'
        );
        await session.setPlayerListName();
        expect(await cleared).toEqual({
            actions: 0x20,
            players: [{ uuid, displayName: null }]
        });
    });

    it('moves its player on the server', async () => {
        const from = java.getPose()!;
        const session = () =>
            loopback.server
                .getSessionManager()
                .getSessions()
                .find((entry) => entry.getName() === 'Alex');

        java.move({ x: from.x + 2, z: from.z + 1 });
        await loopback.untilJava(
            () => Math.abs((session()?.getPlayer().getPosition().getX() ?? Number.NaN) - (from.x + 2)) < 0.01,
            "Alex's move never reached the server"
        );

        expect(session()?.getPlayer().getPosition().getZ()).toBeCloseTo(from.z + 1);
    });

    it('chats with a Bedrock player, both ways', async () => {
        const steve = await joinSteve();

        java.chat('hello from Java');
        await loopback.untilJava(
            () => shownText(steve).some((line) => line.includes('hello from Java')),
            'Steve never saw what Alex said'
        );

        await steve.chat('hello from Bedrock');
        await loopback.untilJava(
            () => chat.some((line) => line.includes('hello from Bedrock')),
            'Alex never saw what Steve said'
        );
    });

    // `story/mine_stone` comes from the Java vanilla datapack.
    it(
        "hears a Bedrock player's advancement in Java's words, while the Bedrock player reads Bedrock's",
        { tags: ['real-data'] },
        async () => {
            const heard =
                /^chat\.type\.advancement\.task Steve chat\.square_brackets advancements\.story\.mine_stone\.title$/;

            await joinSteve();
            expect((await loopback.command('give Steve cobblestone')).ran).toBe(true);
            await loopback.untilJava(
                () => chat.some((line) => heard.test(line)),
                "Alex never heard Steve's advancement"
            );
            await loopback.untilJava(
                () => shownText(steveClient).some((line) => line.startsWith('chat.type.achievement Steve ')),
                'Steve never read his own advancement'
            );
        }
    );

    // `story/smelt_iron` comes from the Java vanilla datapack.
    it(
        'awards a Bedrock player the Xbox achievement of the advancement it earned',
        { tags: ['real-data'] },
        async () => {
            const steve = await joinSteve();
            // AwardAchievement, its achievement id a little-endian int32: Acquire Hardware is 122.
            let awarded: number | undefined;
            steve.client.getSession().on('raw', ({ id, buffer }: { id: number; buffer: Buffer }) => {
                if (id === 0x135) awarded = buffer.readInt32LE(buffer.byteLength - 4);
            });
            expect((await loopback.command('give Steve iron_ingot')).ran).toBe(true);
            await loopback.untilJava(() => awarded !== undefined, 'Steve was never awarded Acquire Hardware');
            expect(awarded).toBe(122);
        }
    );

    it('is sent the chunks ahead of its player as it walks, after answering each batch', async () => {
        const pose = java.getPose()!;
        const ahead = { x: Math.floor(pose.x / 16) + 4, z: Math.floor(pose.z / 16) };
        let center: { readonly x: number; readonly z: number } | undefined;
        void java.next(SetCenterChunk).then((moved) => {
            center = moved;
        });

        // Two chunks over: the view moves its center, and the server sends the column four ahead.
        java.move({ x: pose.x + 32 });
        await loopback.untilJava(() => java.hasChunk(ahead.x, ahead.z), 'the chunk ahead never came');

        expect(center).toEqual({ x: Math.floor((pose.x + 32) / 16), z: ahead.z });
    });

    it('drops one item of the stack in its hand, and sees its slot and the dropped stack change', async () => {
        // The hand holds hotbar slot 0, which is window slot 36, as it has since the join. A
        // slot shows its count through either a one-slot update or the whole window.
        const HAND = 36;
        const shows = (count: number) =>
            Promise.race([
                java.next(
                    ContainerSetSlot,
                    ({ window, slot, item }) => window === 0 && slot === HAND && (item?.count ?? 0) === count
                ),
                java.next(
                    ContainerSetContent,
                    ({ window, items }) => window === 0 && (items[HAND]?.count ?? 0) === count
                )
            ]);
        const shownStack = java.next(SetEntityData, ({ entries }) =>
            entries.some(({ serializer }) => serializer === JavaEntityDataSerializer.ItemStack)
        );

        let given = false;
        void shows(5).then(() => {
            given = true;
        });
        expect((await loopback.command('give Alex stone 5')).ran).toBe(true);
        await loopback.untilJava(() => given, "Alex's client was never shown the stone");

        let dropped = false;
        void shows(4).then(() => {
            dropped = true;
        });
        java.dropHeldItem();
        await loopback.untilJava(() => dropped, "Alex's client still shows the whole stack");

        const { entries } = await shownStack;
        expect(
            entries.find(({ serializer }) => serializer === JavaEntityDataSerializer.ItemStack)?.value
        ).toMatchObject({ count: 1 });
    });

    it('swaps the stack in its hand into its off hand, and sees both slots change', async () => {
        // The four stone the drop left in hotbar slot 0, window slot 36; the off hand is 45.
        const HAND = 36;
        const OFFHAND = 45;
        const emptied = java.next(
            ContainerSetSlot,
            ({ window, slot, item }) => window === 0 && slot === HAND && item === null
        );
        const moved = java.next(
            ContainerSetSlot,
            ({ window, slot, item }) => window === 0 && slot === OFFHAND && (item?.count ?? 0) === 4
        );

        java.swapHands();

        await untilReceived(moved, "Alex's client never saw the stone in its off hand");
        await untilReceived(emptied, "Alex's client still shows the stone in its hand");
    });

    it('picks a stack up out of its off hand and puts it down in its main inventory', async () => {
        const alex = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Alex')!;
        const inventory = alex.getPlayer().getInventory();
        // The four stone the swap left in the off hand, window slot 45; slot 9 is the main inventory's first.
        const click = (slot: number, carried: { item: string; count: number } | null) =>
            java.send(ContainerClick, {
                window: 0,
                stateId: 1,
                slot,
                button: 0,
                input: 'pickup',
                changed: [],
                carried: carried === null ? null : { ...carried, added: [], removed: [] }
            });

        const picked = java.next(SetCursorItem, ({ item }) => item?.count === 4);
        click(45, { item: 'minecraft:stone', count: 4 });
        await untilReceived(picked, 'the stone never came onto the cursor');
        expect(inventory.container('offhand').get(0)).toBeNull();

        click(9, null);
        await loopback.untilJava(
            () => inventory.container('inventory').get(9)?.getAmount() === 4,
            'the stone never went down in the main inventory'
        );
        expect(inventory.container('cursor').get(0)).toBeNull();
    });

    it('drags the stone it put down evenly over two slots of its main inventory', async () => {
        const inventory = sessionNamed('Alex').getPlayer().getInventory();
        const send = (slot: number, button: number, input: 'pickup' | 'quickCraft') =>
            java.send(ContainerClick, {
                window: 0,
                stateId: 1,
                slot,
                button,
                input,
                changed: [],
                carried: null
            });
        // The four stone from window slot 9 onto the cursor, then a left-button drag over 12 and 13.
        send(9, 0, 'pickup');
        send(-999, 0, 'quickCraft');
        send(12, 1, 'quickCraft');
        send(13, 1, 'quickCraft');
        send(-999, 2, 'quickCraft');
        await loopback.untilJava(
            () =>
                inventory.container('inventory').get(12)?.getAmount() === 2 &&
                inventory.container('inventory').get(13)?.getAmount() === 2,
            'the drag never spread the stone'
        );
        expect([inventory.container('inventory').get(9), inventory.container('cursor').get(0)]).toEqual([null, null]);
    });

    it('opens a chest, takes its sticks out by click and puts them in its inventory, and closes it', async () => {
        const alex = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Alex')!;
        const pose = java.getPose()!;
        const chest = { x: Math.floor(pose.x) + 2, y: Math.floor(pose.y), z: Math.floor(pose.z) };
        expect((await loopback.command(`setblock ${chest.x} ${chest.y} ${chest.z} chest`)).ran).toBe(true);
        expect(
            (
                await loopback.command(
                    `replaceitem block ${chest.x} ${chest.y} ${chest.z} slot.container 0 stick 3`,
                    'bedrock'
                )
            ).ran
        ).toBe(true);

        const opened = java.next(OpenScreen);
        const shown = java.next(ContainerSetContent, ({ window }) => window !== 0);
        java.send(UseItemOn, {
            hand: 0,
            position: chest,
            face: 1,
            cursorX: 0.5,
            cursorY: 1,
            cursorZ: 0.5,
            inside: false,
            worldBorderHit: false,
            sequence: 1
        });
        const { window, menu } = await untilReceived(opened, 'the chest never opened');
        expect(menu).toBe('minecraft:generic_9x3');
        const { items } = await untilReceived(shown, "the chest's slots never came");
        expect(items).toHaveLength(27 + 36);
        expect(items[0]?.count).toBe(3);

        // The sticks onto the cursor, then down in the main inventory's second slot, window slot 28.
        const click = (slot: number, carried: { item: string; count: number } | null) =>
            java.send(ContainerClick, {
                window,
                stateId: 1,
                slot,
                button: 0,
                input: 'pickup',
                changed: [],
                carried: carried === null ? null : { ...carried, added: [], removed: [] }
            });
        // Steve, a Bedrock player, has the same chest open, and is told when its first slot changes.
        const steve = sessionNamed('Steve');
        const steveWindow = await steve.openBlockContainer(
            new Vector3(chest.x, chest.y, chest.z),
            'minecraft:chest',
            Array.from({ length: 27 }, () => null)
        );
        if (steveWindow === undefined) throw new Error("Steve's chest never opened");
        const toldSteve: (number | undefined)[] = [];
        steveClient.client.on('packet', ({ packet }) => {
            if (packet instanceof InventorySlotPacket && packet.windowId === steveWindow.windowId) {
                toldSteve.push(packet.inventorySlot);
            }
        });
        const emptied = java.next(ContainerSetSlot, (shown) => shown.window === window && shown.slot === 0);
        const carried = java.next(SetCursorItem, ({ item }) => item?.count === 3);
        click(0, { item: 'minecraft:stick', count: 3 });
        expect((await untilReceived(emptied, "the chest's slot was never shown emptied")).item).toBeNull();
        await untilReceived(carried, 'the sticks never came onto the cursor');

        const inventory = alex.getPlayer().getInventory();
        click(28, null);
        await loopback.untilJava(
            () => inventory.container('inventory').get(10)?.getAmount() === 3,
            'the sticks never went down in the inventory'
        );
        expect(inventory.container('cursor').get(0)).toBeNull();
        await loopback.untilJava(() => toldSteve.includes(0), 'Steve was never told the sticks went');
        steve.closeWindow(steveWindow.windowId);

        java.send(ContainerCloseServerbound, { window });
        await loopback.untilJava(() => alex.getOpenBlockContainer() === undefined, 'the chest never closed');
        expect((await loopback.command(`setblock ${chest.x} ${chest.y} ${chest.z} air`)).ran).toBe(true);
    });

    it('opens a blast furnace under its own menu and title, and takes its fuel out by click', async () => {
        const alex = sessionNamed('Alex');
        const pose = java.getPose()!;
        const furnace = { x: Math.floor(pose.x) + 2, y: Math.floor(pose.y), z: Math.floor(pose.z) + 1 };
        const at = `${furnace.x} ${furnace.y} ${furnace.z}`;
        expect((await loopback.command(`setblock ${at} blast_furnace`)).ran).toBe(true);
        expect((await loopback.command(`replaceitem block ${at} slot.container 1 coal 1`, 'bedrock')).ran).toBe(true);

        // Its burn and cook properties wait for a cook, which needs the recipes only the real-data job has.
        const opened = java.next(OpenScreen);
        const shown = java.next(ContainerSetContent, ({ window }) => window !== 0);
        java.send(UseItemOn, {
            hand: 0,
            position: furnace,
            face: 1,
            cursorX: 0.5,
            cursorY: 1,
            cursorZ: 0.5,
            inside: false,
            worldBorderHit: false,
            sequence: 2
        });
        const { window, menu, title } = await untilReceived(opened, 'the blast furnace never opened');
        expect([menu, title]).toEqual(['minecraft:blast_furnace', { translate: 'container.blast_furnace' }]);
        const { items } = await untilReceived(shown, "the blast furnace's slots never came");
        expect([items.length, items[1]?.count]).toEqual([3 + 36, 1]);

        // The coal off the fuel slot and onto the cursor, which the server keeps.
        const carried = java.next(SetCursorItem, ({ item }) => item?.count === 1);
        java.send(ContainerClick, {
            window,
            stateId: 1,
            slot: 1,
            button: 0,
            input: 'pickup',
            changed: [{ slot: 1, stack: null }],
            carried: { item: 'minecraft:coal', count: 1, added: [], removed: [] }
        });
        await untilReceived(carried, 'the coal never came onto the cursor');
        expect(alex.getPlayer().getInventory().container('cursor').get(0)?.getName()).toBe('minecraft:coal');

        java.send(ContainerCloseServerbound, { window });
        await loopback.untilJava(() => alex.getOpenBlockContainer() === undefined, 'the blast furnace never closed');
        expect((await loopback.command(`setblock ${at} air`)).ran).toBe(true);
    });

    it('opens a brewing stand under its menu and title, and is shown the fuel it burns', async () => {
        const alex = sessionNamed('Alex');
        const pose = java.getPose()!;
        const stand = { x: Math.floor(pose.x) + 2, y: Math.floor(pose.y), z: Math.floor(pose.z) - 1 };
        const at = `${stand.x} ${stand.y} ${stand.z}`;
        expect((await loopback.command(`setblock ${at} brewing_stand`)).ran).toBe(true);
        expect((await loopback.command(`replaceitem block ${at} slot.container 4 blaze_powder 2`, 'bedrock')).ran).toBe(
            true
        );

        // The stand burns one powder for 20 brews whether or not anything brews, which needs no
        // recipe; a brew itself needs the recipes only the real-data job has.
        const opened = java.next(OpenScreen);
        const fuel = java.next(ContainerSetData, ({ property, value }) => property === 1 && value === 20);
        const fuelTotal = java.next(ContainerSetData, ({ property, value }) => property === 3 && value === 20);
        const brewTotal = java.next(ContainerSetData, ({ property }) => property === 2);
        java.send(UseItemOn, {
            hand: 0,
            position: stand,
            face: 1,
            cursorX: 0.5,
            cursorY: 1,
            cursorZ: 0.5,
            inside: false,
            worldBorderHit: false,
            sequence: 3
        });
        const { window, menu, title } = await untilReceived(opened, 'the brewing stand never opened');
        expect([menu, title]).toEqual(['minecraft:brewing_stand', { translate: 'container.brewing' }]);
        await untilReceived(fuel, "the stand's fuel was never shown");
        await untilReceived(fuelTotal, "the stand's fuel total was never shown");
        expect((await untilReceived(brewTotal, "the brew's total was never shown")).value).toBe(400);

        // Steve, a Bedrock player beside Alex, opens the same stand and is shown its fuel under
        // Bedrock's ids: 1 the brews left, 2 the last powder's whole.
        expect((await loopback.command('tp Steve Alex')).ran).toBe(true);
        const toldSteve = new Map<number, number>();
        steveClient.client.on('packet', ({ packet }) => {
            if (packet instanceof ContainerSetDataPacket) toldSteve.set(packet.id, packet.value);
        });
        const steve = sessionNamed('Steve');
        const steveWindow = await steve.openBlockContainer(
            new Vector3(stand.x, stand.y, stand.z),
            'minecraft:brewing_stand'
        );
        if (steveWindow === undefined) throw new Error("Steve's brewing stand never opened");
        await loopback.untilJava(
            () => toldSteve.get(1) === 20 && toldSteve.get(2) === 20,
            "Steve was never shown the stand's fuel"
        );
        steve.closeWindow(steveWindow.windowId);

        // The powder left in the fuel slot onto the cursor, which the server keeps.
        const carried = java.next(SetCursorItem, ({ item }) => item !== null);
        java.send(ContainerClick, {
            window,
            stateId: 1,
            slot: 4,
            button: 0,
            input: 'pickup',
            changed: [{ slot: 4, stack: null }],
            carried: { item: 'minecraft:blaze_powder', count: 1, added: [], removed: [] }
        });
        const { item: onCursor } = await untilReceived(carried, 'the blaze powder never came onto the cursor');
        expect([onCursor?.item, onCursor?.count]).toEqual([ITEMS.idOf('minecraft:blaze_powder'), 1]);

        java.send(ContainerCloseServerbound, { window });
        await loopback.untilJava(() => alex.getOpenBlockContainer() === undefined, 'the brewing stand never closed');
        expect((await loopback.command(`setblock ${at} air`)).ran).toBe(true);
    });

    it('keeps a bottle in a stand with nothing to brew it with, and shows it on the stand', async () => {
        const world = sessionNamed('Alex').getWorld();
        const pose = java.getPose()!;
        const stand = { x: Math.floor(pose.x) + 2, y: Math.floor(pose.y), z: Math.floor(pose.z) - 2 };
        const at = `${stand.x} ${stand.y} ${stand.z}`;
        expect((await loopback.command(`setblock ${at} brewing_stand`)).ran).toBe(true);
        // A water bottle, and no ingredient or fuel: the stand ticks idle, and only its bottle bit changes.
        expect((await loopback.command(`replaceitem block ${at} slot.container 0 potion 1`, 'bedrock')).ran).toBe(true);
        const chunk = () => world.getLoadedChunk(stand.x >> 4, stand.z >> 4);

        await loopback.untilJava(
            () => chunk()?.getBlock(stand.x, stand.y, stand.z).properties['brewing_stand_slot_a_bit'] === 1,
            'the stand never showed its bottle'
        );
        await loopback.tick(5);
        const items = chunk()?.getBlockEntity(stand.x, stand.y, stand.z)?.toNBT().getList('Items', false);
        expect(items?.size).toBe(1);
        expect((await loopback.command(`setblock ${at} air`)).ran).toBe(true);
    });

    it('is shown the name, lore, damage and enchantments of the stack in its hand', async () => {
        const alex = loopback.server
            .getSessionManager()
            .getSessions()
            .find((session) => session.getPlayer().getName() === 'Alex');
        if (alex === undefined) throw new Error('Alex should be on');
        const inventory = alex.getInventory();
        expect((await loopback.command('give Alex diamond_pickaxe')).ran).toBe(true);
        const slot = inventory
            .container('inventory')
            .items()
            .findIndex((item) => item?.getName() === 'minecraft:diamond_pickaxe');
        java.send(SetCarriedItem, { slot });
        await loopback.untilJava(() => inventory.getHandSlot() === slot, 'Alex never took the pickaxe in hand');

        // A worn, renamed pickaxe, which the server holds; the enchanting then shows the slot.
        const pickaxe = inventory.container('inventory').get(slot)!;
        inventory
            .container('inventory')
            .set(
                slot,
                pickaxe
                    .withDisplay('Old Faithful', ['Dug the first mine'])
                    .withDurability(pickaxe.getMaxDurability() - 120)
            );
        const isEnchanted = (item: JavaItemStack | null | undefined) =>
            item?.components?.['minecraft:enchantments'] !== undefined;
        let shown: JavaItemStack | null | undefined;
        void Promise.race([
            java.next(ContainerSetSlot, ({ item }) => isEnchanted(item)).then(({ item }) => item),
            java
                .next(ContainerSetContent, ({ items }) => items.some(isEnchanted))
                .then(({ items }) => items.find(isEnchanted))
        ]).then((item) => {
            shown = item;
        });
        expect((await loopback.command('enchant Alex efficiency 3')).ran).toBe(true);
        await loopback.untilJava(() => shown !== undefined, "Alex's client was never shown the enchanted pickaxe");

        expect(shown).toMatchObject({
            components: {
                'minecraft:custom_name': 'Old Faithful',
                'minecraft:lore': ['Dug the first mine'],
                'minecraft:damage': 120,
                'minecraft:enchantments': { 'minecraft:efficiency': 3 }
            }
        });
    });

    it('puts a stack it took in creative in its inventory, keeping its name, damage and enchantments', async () => {
        const alex = loopback.server
            .getSessionManager()
            .getSessions()
            .find((session) => session.getPlayer().getName() === 'Alex');
        if (alex === undefined) throw new Error('Alex should be on');
        expect((await loopback.command('gamemode creative Alex')).ran).toBe(true);
        // Window slot 43 is hotbar slot 7.
        const slot = () => alex.getInventory().container('inventory').get(7);

        java.send(SetCreativeModeSlot, {
            slot: 43,
            item: {
                item: ITEMS.idOf('minecraft:diamond_pickaxe')!,
                count: 1,
                components: {
                    'minecraft:custom_name': 'Spare',
                    'minecraft:damage': 30,
                    'minecraft:enchantments': { 'minecraft:fortune': 2 }
                }
            }
        });
        await loopback.untilJava(() => slot() !== null, 'the server never put the pickaxe in the slot');

        const pickaxe = slot()!;
        expect(pickaxe.getName()).toBe('minecraft:diamond_pickaxe');
        expect(pickaxe.getCustomName()).toBe('Spare');
        expect(pickaxe.getMaxDurability() - pickaxe.getDurability()).toBe(30);
        expect(pickaxe.getEnchantmentLevel('minecraft:fortune')).toBe(2);
        expect((await loopback.command('gamemode survival Alex')).ran).toBe(true);
    });

    it('picks a block it looks at into its hand in creative, and is told the slot it went to', async () => {
        const alex = sessionNamed('Alex');
        const pose = java.getPose()!;
        const block = { x: Math.floor(pose.x) + 2, y: Math.floor(pose.y), z: Math.floor(pose.z) };
        expect((await loopback.command(`setblock ${block.x} ${block.y} ${block.z} gold_block`)).ran).toBe(true);
        expect((await loopback.command('gamemode creative Alex')).ran).toBe(true);
        const held = java.next(SetHeldSlot);

        java.send(PickItemFromBlock, { position: block, includeData: false });

        const { slot } = await untilReceived(held, 'Alex was never told the slot the gold block went to');
        const inventory = alex.getPlayer().getInventory();
        expect(inventory.getHandSlot()).toBe(slot);
        expect(inventory.container('inventory').get(slot)?.getName()).toBe('minecraft:gold_block');
        expect((await loopback.command('gamemode survival Alex')).ran).toBe(true);
    });

    it("picks a chest with its data in creative, and the stack holds the chest's contents", async () => {
        const alex = sessionNamed('Alex');
        const pose = java.getPose()!;
        const block = { x: Math.floor(pose.x) - 2, y: Math.floor(pose.y), z: Math.floor(pose.z) };
        const at = `${block.x} ${block.y} ${block.z}`;
        expect((await loopback.command(`setblock ${at} chest`)).ran).toBe(true);
        expect((await loopback.command(`item replace block ${at} container.1 with diamond 5`)).ran).toBe(true);
        expect((await loopback.command('gamemode creative Alex')).ran).toBe(true);
        const held = java.next(SetHeldSlot);
        const shown = java.next(ContainerSetSlot, ({ item }) => item?.item === ITEMS.idOf('minecraft:chest'));

        java.send(PickItemFromBlock, { position: block, includeData: true });

        const { slot } = await untilReceived(held, 'Alex was never told the slot the chest went to');
        // The client is shown the chest with what it holds, as vanilla sends it (#4043).
        const { item } = await untilReceived(shown, 'Alex was never shown the picked chest');
        expect(item?.components?.['minecraft:container']).toEqual([
            null,
            { item: ITEMS.idOf('minecraft:diamond'), count: 5 }
        ]);
        const chest = alex.getPlayer().getInventory().container('inventory').get(slot);
        expect(chest?.getName()).toBe('minecraft:chest');
        const filled = chest
            ?.getContents()
            .flatMap((item, index) => (item === null ? [] : [[index, item.getName(), item.getAmount()]]));
        expect(filled).toEqual([[1, 'minecraft:diamond', 5]]);
        expect((await loopback.command('gamemode survival Alex')).ran).toBe(true);
    });

    /** Ticks until a packet the client waits for arrives, and gives its fields. */
    const untilReceived = <T>(waiting: Promise<T>, failure: string): Promise<T> =>
        untilJavaReceived(loopback, waiting, failure);

    it('is answered with the commands a line it is typing could start', async () => {
        const answer = java.next(CommandSuggestions, ({ id }) => id === 41);
        java.send(CommandSuggestion, { id: 41, command: '/he' });

        const { start, length, suggestions } = await untilReceived(answer, 'the suggestions never came');
        // The span counts the slash, as a vanilla client reads it.
        expect({ start, length }).toEqual({ start: 1, length: 2 });
        expect(suggestions.map(({ text }) => text)).toContain('help');
    });

    it('is sent the command tree again when its permissions change', async () => {
        const tree = java.next(Commands);
        expect((await loopback.command('op Alex')).ran).toBe(true);

        const { nodes, rootIndex } = await untilReceived(tree, 'the command tree never came');
        const commands = nodes[rootIndex]!.children.map((index) => nodes[index]!.name);
        expect(commands).toEqual(expect.arrayContaining(['gamemode', 'help', 'teleport']));
        // Java's own commands, and none of Bedrock's.
        expect(commands).toEqual(expect.arrayContaining(['data', 'item', 'tick']));
        expect(commands).not.toContain('testfor');
    });

    it('is sent every command an operator may run as it joins', async () => {
        const first = await loopback.joinJava('Kai');
        expect((await loopback.command('op Kai')).ran).toBe(true);
        first.disconnect();
        await loopback.untilJava(
            () =>
                !loopback.server
                    .getSessionManager()
                    .getSessions()
                    .some((entry) => entry.getName() === 'Kai'),
            'Kai never left'
        );

        // Watched from before the connection, since the tree comes with the join.
        let tree: Promise<JavaPayload<typeof Commands>> | undefined;
        await loopback.joinJava('Kai', {
            beforeConnect: (kai) => {
                tree = kai.next(Commands);
            }
        });

        const { nodes, rootIndex } = await untilReceived(tree!, 'the command tree never came');
        const commands = nodes[rootIndex]!.children.map((index) => nodes[index]!.name);
        expect(commands).toEqual(expect.arrayContaining(['gamemode', 'help', 'teleport']));
        // Java's own commands, and none of Bedrock's.
        expect(commands).toEqual(expect.arrayContaining(['data', 'item', 'tick']));
        expect(commands).not.toContain('testfor');
    });

    it('fills its statistics screen with the time it has played', async () => {
        const stats = java.next(AwardStats);
        java.send(ClientCommand, { action: ClientCommandAction.RequestStats });

        const { stats: entries } = await untilReceived(stats, 'the statistics never came');
        const playTime = entries.find(
            ({ type, stat }) =>
                type === STAT_TYPES.idOf('minecraft:custom') && stat === CUSTOM_STATS.idOf('minecraft:play_time')
        );
        expect(playTime?.value).toBeGreaterThan(0);
    });

    it('rolls the credits, and is brought where it arrives once they end', async () => {
        const alex = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Alex')!;
        const at = alex.getPlayer().getPosition();
        const arrival = new Vector3(at.getX() + 3, at.getY(), at.getZ());

        // What a first exit through the End's portal holds: the arrival, until the credits end.
        const win = java.next(GameEvent, ({ event }) => event === WIN_GAME);
        void alex.startCredits({ world: alex.getWorld(), position: arrival, yaw: 0, pitch: 0 });
        await untilReceived(win, 'the credits never rolled');

        // The client ends the credits with the same command as the death screen's button.
        java.send(ClientCommand, { action: ClientCommandAction.PerformRespawn });
        await loopback.untilJava(
            () => alex.pendingCreditsArrival() === undefined,
            'the end of the credits never reached the server'
        );
        await loopback.untilJava(
            () => Math.abs(alex.getPlayer().getPosition().getX() - arrival.getX()) < 0.01,
            'the player never arrived once the credits ended'
        );
    });

    it('hits a Bedrock player, who takes the blow and is shown hurt by Alex', async () => {
        const sessions = () => loopback.server.getSessionManager().getSessions();
        const named = (name: string) => sessions().find((entry) => entry.getName() === name);
        // Steve joined to chat; he comes to stand where Alex is, within reach of the blow.
        expect((await loopback.command('tp Steve Alex')).ran).toBe(true);
        const steve = named('Steve');
        const alex = named('Alex');
        if (steve === undefined || alex === undefined) throw new Error('both players should be on');
        await loopback.untilJava(
            () => steve.getPlayer().getPosition().distanceTo(alex.getPlayer().getPosition()) < 1,
            'Steve never came to Alex'
        );
        // A Java client names the entity it hits by the id its `Spawn Entity` carried, so Alex
        // has to have been shown Steve under the id the hit names.
        const steveId = Number(steve.runtimeId);
        await loopback.untilJava(() => shownEntities.includes(steveId), 'Alex was never shown Steve');
        const before = steve.getPlayer().getHealth();
        let hurt: JavaPayload<typeof DamageEvent> | undefined;
        void java
            .next(DamageEvent, ({ entityId }) => entityId === steveId)
            .then(
                (payload) => (hurt = payload),
                () => {}
            );

        java.send(Attack, { entityId: steveId });
        await loopback.untilJava(() => steve.getPlayer().getHealth() < before, "Alex's blow never landed on Steve");
        // The damage event flashes Steve and plays his hurt sound on Alex's client, which plays
        // the sound itself rather than being sent one.
        await loopback.untilJava(() => hurt !== undefined, 'Alex never saw Steve hurt');
        expect(hurt).toMatchObject({
            sourceType: 'minecraft:player_attack',
            sourceCause: Number(alex.runtimeId),
            sourceDirect: Number(alex.runtimeId)
        });
    });

    it('is shown a painting facing out from its wall, the way a Java client can hang it', async () => {
        const pose = java.getPose()!;
        const wall = { x: Math.floor(pose.x) + 2, y: Math.floor(pose.y) + 1, z: Math.floor(pose.z) };
        expect((await loopback.command(`setblock ${wall.x} ${wall.y} ${wall.z} stone`)).ran).toBe(true);
        let spawn: { readonly data: number; readonly entityId: number } | undefined;
        void java
            .next(AddEntity, ({ type }) => type === ENTITY_TYPES.idOf('minecraft:painting'))
            .then((shown) => {
                spawn = shown;
            });
        let picture: JavaPayload<typeof SetEntityData> | undefined;
        void java
            .next(SetEntityData, ({ entries }) =>
                entries.some(({ serializer }) => serializer === JavaEntityDataSerializer.PaintingVariant)
            )
            .then((shown) => {
                picture = shown;
            });

        // Hung in the block south of the wall, as the item hangs one; Bedrock summons no painting.
        // The picture comes with it: a placed painting draws one from the Java datapack's
        // `minecraft:placeable` tag, and CI's test runners have no datapack, so none would fit.
        const painting = loopback.server
            .getWorldManager()
            .getEntryWorld()
            .dataEntities()
            .runtime.spawn(
                'minecraft:painting',
                { x: wall.x + 0.5, y: wall.y, z: wall.z + 1.5 },
                {
                    data: { facing: 'south' },
                    prepare: (entity) => {
                        const { componentState } = entity.instance;
                        componentState.set(paintingState, {
                            variant: 'minecraft:kebab',
                            assetId: 'minecraft:kebab',
                            width: 1,
                            height: 1
                        });
                        componentState.set(hangingState, { age: 0, facing: FACINGS.indexOf('south') });
                    }
                }
            );
        expect(painting).toBeDefined();
        await loopback.untilJava(() => spawn !== undefined, 'Alex was never shown the painting');
        await loopback.untilJava(() => picture !== undefined, "Alex was never sent the painting's variant");

        // Java's 3D data value for south. A client throws on a painting that faces up or down.
        expect(spawn?.data).toBe(3);
        expect(picture?.entityId).toBe(spawn?.entityId);
        expect(picture?.entries).toEqual([
            {
                index: ENTITY_DATA.fieldOf('minecraft:painting', 'Painting.DATA_PAINTING_VARIANT_ID')?.index,
                serializer: JavaEntityDataSerializer.PaintingVariant,
                value: { id: 'minecraft:kebab' }
            }
        ]);
    });

    it('is told it is not gliding when it starts a glide on the ground without an elytra', async () => {
        const self = java.getLogin()?.entityId;
        expect(self).toBeDefined();
        let corrected: JavaPayload<typeof SetEntityData> | undefined;
        void java
            .next(
                SetEntityData,
                ({ entityId, entries }) =>
                    entityId === self &&
                    entries.some(
                        (entry) =>
                            entry.index ===
                            ENTITY_DATA.fieldOf('minecraft:player', 'Entity.DATA_SHARED_FLAGS_ID')?.index
                    )
            )
            .then(
                (shown) => {
                    corrected = shown;
                },
                () => {}
            );

        java.send(PlayerCommand, { entityId: self ?? 0, action: PlayerCommandAction.StartFallFlying, data: 0 });
        await loopback.untilJava(() => corrected !== undefined, 'Alex was never told it was not gliding');

        const flags = corrected?.entries.find(
            (entry) => entry.index === ENTITY_DATA.fieldOf('minecraft:player', 'Entity.DATA_SHARED_FLAGS_ID')?.index
        )?.value;
        expect(typeof flags === 'number' && (flags & JavaEntityFlag.FallFlying) === 0).toBe(true);
        expect(sessionNamed('Alex').isGliding()).toBe(false);
    });

    it("is shown a firework rocket's stack and flight, and its burst when it explodes", async () => {
        const pose = java.getPose()!;
        const rocketType = ENTITY_TYPES.idOf('minecraft:firework_rocket');
        let rocketId: number | undefined;
        void java
            .next(AddEntity, ({ type }) => type === rocketType)
            .then(({ entityId }) => {
                rocketId = entityId;
            });
        let data: JavaPayload<typeof SetEntityData> | undefined;
        void java
            .next(SetEntityData, ({ entries }) =>
                entries.some((entry) => entry.index === fireworkField('FireworkRocketEntity.DATA_SHOT_AT_ANGLE'))
            )
            .then(
                (shown) => {
                    data = shown;
                },
                () => {}
            );
        let burst: JavaPayload<typeof EntityEvent> | undefined;
        void java
            .next(EntityEvent, ({ event }) => event === JavaEntityEvent.FireworksExplode)
            .then(
                (shown) => {
                    burst = shown;
                },
                () => {}
            );

        const explosions = [{ shape: 'star', colors: [0xb3312c] }];
        const rocket = loopback.server
            .getWorldManager()
            .getEntryWorld()
            .dataEntities()
            .runtime.fireworkRockets.launch(
                // West of the player and above its head, clear of the blocks the earlier tests set.
                { x: pose.x - 3, y: pose.y + 3, z: pose.z },
                { fireworks: { flight_duration: 1, explosions } }
            );
        expect(rocket).toBeDefined();
        await loopback.untilJava(() => rocketId !== undefined && data !== undefined, 'Alex was never shown the rocket');

        const entry = (field: string) => data?.entries.find((each) => each.index === fireworkField(field));
        const item = entry('FireworkRocketEntity.DATA_ID_FIREWORKS_ITEM');
        expect(item?.serializer === JavaEntityDataSerializer.ItemStack ? item.value?.item : undefined).toBe(
            ITEMS.idOf('minecraft:firework_rocket')
        );
        expect(entry('FireworkRocketEntity.DATA_ATTACHED_TO_TARGET')?.value).toBeNull();
        expect(entry('FireworkRocketEntity.DATA_SHOT_AT_ANGLE')?.value).toBe(false);

        await loopback.untilJava(() => burst !== undefined, 'Alex never saw the rocket burst');
        expect(burst?.entityId).toBe(rocketId);
    });

    it(
        'sees a killed pig fall over, vanish in a puff and go, as vanilla shows a death',
        { tags: ['real-data'] },
        async () => {
            const pigType = ENTITY_TYPES.idOf('minecraft:pig');
            const spawned = java.next(AddEntity, ({ type }) => type === pigType);
            const pose = java.getPose()!;
            await loopback.command(`summon minecraft:pig ${pose.x + 2} ${pose.y} ${pose.z}`);
            let pigId: number | undefined;
            void spawned.then(({ entityId }) => {
                pigId = entityId;
            });
            await loopback.untilJava(() => pigId !== undefined, 'Alex was never shown the pig');

            // What Alex is sent about the pig from the kill on, in the order it arrives.
            const seen: string[] = [];
            const id = pigId!;
            const shownEvent = (event: JavaEntityEvent) =>
                java
                    .next(EntityEvent, (payload) => payload.entityId === id && payload.event === event)
                    .then(() => void seen.push(`event ${event}`));
            const shown = [shownEvent(JavaEntityEvent.Death), shownEvent(JavaEntityEvent.Poof)];
            // Every removal that names the pig, not only the first: the body vanishing at the end
            // of the animation and the mob leaving the world must take it off the client once.
            const watchRemovals = (): void =>
                void java
                    .next(RemoveEntities, ({ entityIds }) => entityIds.includes(id))
                    .then(
                        () => {
                            seen.push('removed');
                            watchRemovals();
                        },
                        () => {}
                    );
            watchRemovals();
            await loopback.command('kill @e[type=minecraft:pig]');
            await loopback.untilJava(() => seen.includes('removed'), 'the pig was never taken away');
            await Promise.all(shown);
            // At least 20 ticks past the removal, for a second one to arrive in if the server sent
            // it. `untilJava` checks its condition twice a tick.
            let checks = 0;
            await loopback.untilJava(() => ++checks > 40, 'the ticks after the removal never ran');

            expect(seen).toEqual([`event ${JavaEntityEvent.Death}`, `event ${JavaEntityEvent.Poof}`, 'removed']);
        }
    );

    it("draws the cape and outer layers each Java player's settings show, and again when they change", async () => {
        /** The next skin parts a client is shown for a player, by the value they carry. */
        const skinParts = (client: JavaClient, parts: number) =>
            client.next(SetEntityData, ({ entries }) =>
                entries.some(
                    ({ index, value }) =>
                        index === ENTITY_DATA.fieldOf('minecraft:player', SKIN_PARTS_FIELD)?.index && value === parts
                )
            );
        /** Ticks until every one of `shown` arrived, and gives the entity ids they named. */
        const untilShown = async (shown: readonly Promise<{ readonly entityId: number }>[], failure: string) => {
            let ids: number[] | undefined;
            void Promise.all(shown).then((all) => {
                ids = all.map(({ entityId }) => entityId);
            });
            await loopback.untilJava(() => ids !== undefined, failure);
            return ids;
        };
        // Only the cape, as a player who turned every outer layer off shows.
        const shownToAlex = skinParts(java, 0x01);
        const sam = await loopback.joinJava('Sam', { skinParts: 0x01 });
        const samId = sam.getLogin()!.entityId;

        expect(await untilShown([shownToAlex], "Alex was never shown Sam's skin parts")).toEqual([samId]);

        // The hat back on and the cape off.
        const changedForAlex = skinParts(java, 0x7e);
        const changedForSam = skinParts(sam, 0x7e);
        sam.send(PlayClientInformation, {
            language: 'en_us',
            viewDistance: 12,
            chatVisibility: JavaChatVisibility.Full,
            chatColors: true,
            modelCustomisation: 0x7e,
            mainHand: JavaMainHand.Right,
            textFilteringEnabled: false,
            allowsListing: true,
            particleStatus: JavaParticleStatus.All
        });

        expect(
            await untilShown([changedForAlex, changedForSam], "the change to Sam's skin parts never showed")
        ).toEqual([samId, samId]);

        // A respawn after a death gives the client a new player with no outer layers drawn, until
        // it is told the parts again.
        const respawned = skinParts(sam, 0x7e);
        expect((await loopback.command('kill Sam')).ran).toBe(true);
        sam.send(ClientCommand, { action: ClientCommandAction.PerformRespawn });
        expect(await untilShown([respawned], "Sam's skin parts never showed after the respawn")).toEqual([samId]);
        sam.disconnect();
    });

    it('is listed and shown to a Bedrock player with the platform a Bedrock player is', async () => {
        const steve = await joinSteve();
        const registry = steve.client.getRegistry();
        if (!registry.has(new PlayerListPacket().getId())) registry.register(PlayerListPacket);
        const platforms = new Map<string, number | null>();
        const listener = ({ packet }: { packet: unknown }) => {
            if (packet instanceof PlayerListPacket)
                for (const entry of packet.entries) platforms.set(`list ${entry.getName()}`, entry.getBuildPlatform());
            if (packet instanceof AddPlayerPacket) {
                const data = packet.getPacketData();
                if (data !== null) platforms.set(`spawn ${data.name}`, data.buildPlatform);
            }
        };
        steve.client.on('packet', listener);
        try {
            const sam = await loopback.joinJava('Sam');
            const bob = await loopback.join('Bob');
            await loopback.untilJava(
                () => ['list Sam', 'spawn Sam', 'list Bob', 'spawn Bob'].every((key) => platforms.has(key)),
                'Steve was never shown both Sam and Bob',
                200
            );
            expect(platforms.get('list Sam')).not.toBe(BuildPlatform.UNKNOWN);
            expect(platforms.get('spawn Sam')).not.toBe(BuildPlatform.UNKNOWN);
            sam.disconnect();
            bob.leave();
        } finally {
            steve.client.off('packet', listener);
        }
    });

    it('plays beside a Bedrock player of the same name, neither replacing the other', async () => {
        const named = () =>
            loopback.server
                .getSessionManager()
                .getSessions()
                .filter((entry) => entry.getName() === 'Alex');
        let disconnected = false;
        const hungUp = (): void => {
            disconnected = true;
        };
        java.once('disconnect', hungUp);
        java.once('close', hungUp);

        const bedrockAlex = await loopback.join('Alex');
        await loopback.tick(5);

        expect(disconnected).toBe(false);
        expect(java.getPhase()).toBe('play');
        expect(bedrockAlex.session()?.isConnected()).toBe(true);
        expect(named()).toHaveLength(2);
        java.off('disconnect', hungUp);
        java.off('close', hungUp);
        bedrockAlex.leave();
    });

    it('drops a stack into lava, which a Bedrock player nearby sees catch fire and hears hiss as it burns away', async () => {
        expect(
            (await loopback.command('replaceitem entity Alex slot.weapon.mainhand 0 minecraft:stone 1', 'bedrock')).ran
        ).toBe(true);
        // Facing south, with a pool of lava in the floor in front, out to where a throw lands.
        java.move({ yaw: 0, pitch: 0 });
        const pose = java.getPose()!;
        const x = Math.floor(pose.x);
        const y = Math.floor(pose.y) - 1;
        const z = Math.floor(pose.z);
        const pool = `${x - 2} ${y} ${z + 1} ${x + 2} ${y} ${z + 6}`;
        expect((await loopback.command(`fill ${pool} minecraft:lava`)).ran).toBe(true);
        expect((await loopback.command(`teleport Steve ${pose.x + 2} ${pose.y} ${pose.z}`)).ran).toBe(true);

        const registry = steveClient.client.getRegistry();
        if (!registry.has(new SetActorDataPacket().getId())) registry.register(SetActorDataPacket);
        const items = () => new Set(steveClient.world.actorsOfType('minecraft:item').map(({ runtimeId }) => runtimeId));
        let hissed = 0;
        let shownAlight = false;
        const listener = ({ packet }: { packet: unknown }) => {
            if (packet instanceof LevelSoundEventPacket && packet.sound === LevelSoundEvent.FIZZ) hissed += 1;
            if (packet instanceof SetActorDataPacket && items().has(packet.runtimeEntityId))
                shownAlight ||= packet.metadata.getGenericFlag(ActorFlags.ONFIRE);
        };
        steveClient.client.on('packet', listener);
        try {
            // The drop key, which the server decodes into the `dropHeldItem` intent.
            java.dropHeldItem();
            await loopback.untilJava(() => hissed > 0, 'Steve never heard the stack burn in the lava', 400);
            expect(hissed).toBe(1);
            expect(shownAlight, 'Steve never saw the stack burning').toBe(true);
        } finally {
            steveClient.client.off('packet', listener);
            await loopback.command(`fill ${pool} minecraft:stone`);
        }
    });
});
