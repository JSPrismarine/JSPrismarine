// @module-tag integration

/**
 * What players see of the addons that shape worlds, on one server with all of them installed:
 * Multiverse's damage, PvP and hunger rules, WorldEdit's edits, the hub's bounds and inventories,
 * Multiverse-Portals' trips within a world and between two, and Inventory Lock's refusals.
 *
 * Each addon is compiled from its sources, as in `addons.test.ts`, and the tests skip on a machine
 * without the script host library unless `JSP_SCRIPT_HOST_REQUIRE=1` asks for a failure instead.
 */
import BlockRuntimeIds from '@jsprismarine/prismarine/block/state/BlockRuntimeIds';
import { Vector3 } from '@jsprismarine/math';
import {
    ContainerUiId,
    emptyItemStackDescriptor,
    HandSlot,
    ItemStackRequestActionType,
    ItemUseOnActorActionType,
    PlayerActionType,
    PlayerAuthInputData,
    TransactionType
} from '@jsprismarine/protocol';
import ActorEventPacket from '@jsprismarine/protocol/bedrock/packet/ActorEventPacket';
import ItemRegistryPacket from '@jsprismarine/protocol/bedrock/packet/ItemRegistryPacket';
import InventoryTransactionPacket from '@jsprismarine/protocol/bedrock/packet/InventoryTransactionPacket';
import LevelSoundEventPacket from '@jsprismarine/protocol/bedrock/packet/LevelSoundEventPacket';
import SetActorMotionPacket from '@jsprismarine/protocol/bedrock/packet/SetActorMotionPacket';
import BlockPos from '@jsprismarine/protocol/bedrock/structure/BlockPos';
import ItemStackRequestPacket from '@jsprismarine/protocol/bedrock/packet/ItemStackRequestPacket';
import ItemStackResponsePacket from '@jsprismarine/protocol/bedrock/packet/ItemStackResponsePacket';
import { ContainerClick } from '@jsprismarine/protocol/java/packet/play';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TestContext } from 'vitest';

import type { DecodedPacket } from '../net/ClientPacketRegistry';
import { playerAuthInput } from '../playerAuthInput';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { answersOf, compiledAddon } from './addonScenario.test-utils';
import { EYE_HEIGHT, leaveAndWait, shownCount, useItemOn, wasShown } from './scenarioSupport.test-utils';

const ADDONS = ['multiverse', 'worldedit', 'hub', 'multiverse-portals', 'inventory-lock'] as const;
/** The entry level, which is the lobby. */
const LOBBY = 'world';
/** A level that shares the lobby's inventory. */
const ARENA = 'arena';
/** A level with an inventory of its own. */
const SURVIVAL = 'survival';
/** A level a scenario opens and closes again. */
const CLOSING = 'closing';
/** The top layer of a flat world's grass, and where feet stand on it. */
const GRASS_Y = -61;
const GROUND_Y = GRASS_Y + 1;

let jsp: LoopbackServer;
let folder: string;
/** The item names the server sends a joining client, by the id its stacks carry. */
const itemNames = new Map<number, string>();

beforeAll(async () => {
    folder = mkdtempSync(path.join(tmpdir(), 'jsprismarine-loopback-world-addons-'));
    const packs = await Promise.all(ADDONS.map((name) => compiledAddon(name, folder)));
    // No selector item, so an inventory holds only what a test puts in it.
    writeFileSync(path.join(folder, 'hub.config.json'), JSON.stringify({ selector: false }));
    const flat = { preset: 'minecraft:flat', provider: 'LevelDB', seed: '1' };
    // The Nether's own terrain needs Java's world generation data, which a clean checkout lacks.
    const nether = {
        type: 'minecraft:the_nether',
        generator: {
            type: 'minecraft:flat',
            settings: {
                layers: [
                    { block: 'minecraft:bedrock', height: 1 },
                    { block: 'minecraft:netherrack', height: 3 }
                ],
                biome: 'minecraft:plains',
                lakes: false,
                features: false,
                structure_overrides: []
            }
        }
    };
    jsp = await startLoopbackServer({
        name: 'world-addon-scenarios',
        config: {
            'content-world-packs': packs,
            'java-enabled': true,
            'java-port': 0,
            worlds: {
                [LOBBY]: { ...flat, dimensions: { 'minecraft:the_nether': nether } },
                [ARENA]: flat,
                [SURVIVAL]: flat
            },
            'player-data-groups': { games: { levels: [LOBBY, ARENA], share: ['inventory', 'armor', 'offhand'] } }
        }
    });
    for (const level of [LOBBY, ARENA, SURVIVAL]) {
        await jsp.until(
            () => overworldOf(level)?.getKnownSpawnPosition() != null,
            `${level} never found its spawn`,
            400
        );
    }
    await jsp.command('gamerule doMobSpawning false');
    // A bar moves only when a test moves it.
    await jsp.command('gamerule naturalRegeneration false');
    const { player: reader, joined } = jsp.connect('Reader');
    // The registry arrives during the login, so the listener goes on before the join settles.
    reader.client.on('packet', ({ packet }: DecodedPacket) => {
        if (packet instanceof ItemRegistryPacket)
            for (const { name, runtimeId } of packet.getPacketData()?.items ?? []) itemNames.set(runtimeId, name);
    });
    let settled = false;
    const done = (): void => {
        settled = true;
    };
    void joined.then(done, done);
    await jsp.until(() => settled, 'Reader never joined', 400);
    await joined;
    await jsp.tick(5);
    await leaveAndWait(jsp, reader);
}, 1_200_000);

afterAll(async () => {
    await jsp?.close();
    if (folder !== undefined) rmSync(folder, { recursive: true, force: true });
}, 60_000);

const overworldOf = (level: string) => jsp.server.getWorldManager().getLevel(level)?.loadedWorld('minecraft:overworld');

/** Skips on a machine whose server runs no scripts, unless CI asks for a failure. */
const requireScripts = (context: TestContext): void => {
    const scripted = jsp.server.getScripts() !== undefined;
    if (!scripted && process.env.JSP_SCRIPT_HOST_REQUIRE !== '1') context.skip();
    expect(scripted, 'the server runs no scripts').toBe(true);
};

const answers = (player: LoopbackPlayer, line: string, expected: string | RegExp): Promise<void> =>
    answersOf(jsp, player, line, expected);

const joinOperator = async (name: string): Promise<LoopbackPlayer> => {
    const player = await jsp.join(name);
    await jsp.command(`op ${name}`);
    await jsp.tick(10);
    return player;
};

const levelOf = (player: LoopbackPlayer): string | undefined => player.session()?.getWorld().getLevel().name;

/** Where the client was told its feet are. */
const feetOf = (player: LoopbackPlayer) => {
    const at = player.world.getPosition();
    if (at === undefined) throw new Error(`${player.name} has no position`);
    return { x: at.x, y: at.y - EYE_HEIGHT, z: at.z };
};

/** Walks a player's feet to a position, a step a tick, as a client moves. */
const walkTo = async (player: LoopbackPlayer, to: { x: number; y: number; z: number }): Promise<void> => {
    const from = feetOf(player);
    const distance = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const steps = Math.max(1, Math.ceil(distance / 0.4));
    const moves = player.world.getTeleportCount();
    for (let step = 1; step <= steps; step++) {
        // A server teleport ends the walk: the client is somewhere else now.
        if (player.world.getTeleportCount() !== moves) return;
        const share = step / steps;
        await player.input({
            position: {
                x: from.x + (to.x - from.x) * share,
                y: from.y + (to.y - from.y) * share + EYE_HEIGHT,
                z: from.z + (to.z - from.z) * share
            }
        });
        await jsp.tick();
    }
};

/** Waits until a player arrived in a level and its client closed the loading screen. */
const arrivesIn = async (player: LoopbackPlayer, level: string): Promise<void> => {
    await jsp.until(
        () => levelOf(player) === level && player.client.getDimensionChange().getPending() === null,
        `${player.name} never arrived in ${level}`,
        400
    );
    await jsp.tick(10);
};

/** The server's name for the block at a position of the lobby. */
const blockAt = (x: number, y: number, z: number): string | undefined =>
    overworldOf(LOBBY)
        ?.getLoadedChunk(x >> 4, z >> 4)
        ?.getBlock(x & 15, y, z & 15).name;

/** The name of the block a player's client was last told of at a position, or undefined when it was told of none. */
const shownBlock = (player: LoopbackPlayer, x: number, y: number, z: number): string | undefined => {
    const runtimeId = player.world.blockAt(x, y, z);
    // The wire carries the id unsigned, and the server keeps it signed.
    return runtimeId === undefined ? undefined : BlockRuntimeIds.getState(runtimeId | 0)?.name;
};

/** The windows a client is shown its inventory and armor in. */
const WINDOWS = { inventory: 0, armor: 120 } as const;

/** The items of one of a player's windows as their client was shown them, as `slot name xcount`. */
const held = (player: LoopbackPlayer, window: keyof typeof WINDOWS = 'inventory'): string[] =>
    player.world
        .inventory(WINDOWS[window])
        .flatMap(({ id, stackSize }, slot) =>
            stackSize === 0 ? [] : [`${slot} ${itemNames.get(id) ?? id} x${stackSize}`]
        );

describe('multiverse world rules', () => {
    /** Punches an actor with an empty hand, as a client's attack button does, and ticks. */
    const punch = async (player: LoopbackPlayer, target: LoopbackPlayer): Promise<void> => {
        const position = player.world.getPosition();
        const runtimeId = target.client.getStartGame()?.runtimeEntityId;
        if (position === undefined || runtimeId === undefined) throw new Error('a player is not in the world');
        await player.client.getSession().send(
            new InventoryTransactionPacket({
                legacyRequest: { legacyRequestId: 0, legacySlotChanges: [] },
                transactionType: TransactionType.USE_ITEM_ON_ENTITY,
                inventoryActions: [],
                hand: HandSlot.MAINHAND,
                transactionData: {
                    kind: 'useItemOnEntity',
                    entityRuntimeId: runtimeId,
                    actionType: ItemUseOnActorActionType.ATTACK,
                    hotbarSlot: 0,
                    itemInHand: emptyItemStackDescriptor(),
                    playerPosition: new Vector3(position.x, position.y, position.z),
                    clickPosition: new Vector3(0, 0.5, 0)
                }
            })
        );
        await jsp.tick(3);
    };

    /** The packets that show a hit: a hurt animation, a push and a sound. */
    const HIT_PACKETS = [ActorEventPacket, SetActorMotionPacket, LevelSoundEventPacket] as const;

    it('lets no hit register with damage off, between players only with pvp off, and keeps food full', async (context) => {
        requireScripts(context);
        const attacker = await joinOperator('Attacker');
        const victim = await jsp.join('Victim');
        await jsp.command('gamemode survival @a');
        await jsp.command(`tp Attacker 0 ${GROUND_Y} 0`);
        await jsp.command(`tp Victim 1 ${GROUND_Y} 0`);
        await jsp.tick(5);
        for (const packet of HIT_PACKETS)
            if (!victim.client.getRegistry().has(new packet().getId())) victim.client.getRegistry().register(packet);
        const hits: string[] = [];
        victim.client.on('packet', ({ packet }: DecodedPacket) => {
            if (HIT_PACKETS.some((kind) => packet instanceof kind)) hits.push(packet.constructor.name);
        });
        const health = () => victim.world.health();
        /** Sets a rule of the lobby, and lets the last blow's grace period run out. */
        const rule = async (property: string, value: boolean): Promise<void> => {
            await answers(attacker, `mv modify ${LOBBY} ${property} ${String(value)}`, `Set ${property} of ${LOBBY}`);
            await jsp.tick(20);
            hits.length = 0;
        };

        try {
            await rule('damage', true);
            await punch(attacker, victim);
            expect(health(), 'a punch hurts to begin with').toBeLessThan(20);
            expect(new Set(hits)).toContain('ActorEventPacket');
            const hurt = health();

            await rule('damage', false);
            await punch(attacker, victim);
            await jsp.command('damage Victim 5 minecraft:fall');
            await jsp.tick(3);
            expect(health()).toBe(hurt);
            expect(hits, 'the client was told of a hit').toEqual([]);

            await rule('damage', true);
            await rule('pvp', false);
            await punch(attacker, victim);
            expect(health()).toBe(hurt);
            expect(hits, 'the client was told of a hit').toEqual([]);
            await jsp.command('damage Victim 2 minecraft:magic');
            await jsp.tick(3);
            expect(health(), 'other damage still lands').toBeLessThan(hurt!);

            await jsp.command('effect give Victim minecraft:hunger 30 255');
            await rule('hunger', false);
            await jsp.tick(40);
            expect(victim.world.attribute('minecraft:player.hunger'), 'the hunger bar dropped').toBe(20);

            // With damage off, the void gives a player back to the spawn in place of killing them.
            await rule('damage', false);
            const before = health();
            await jsp.command('tp Victim 0 -200 0');
            await jsp.until(() => feetOf(victim).y > -70, 'the void never gave the player back', 200);
            expect(health()).toBeGreaterThanOrEqual(before!);

            await jsp.command('kill Victim');
            await jsp.tick(3);
            expect(health(), '/kill works whatever the rules say').toBe(0);
        } finally {
            for (const property of ['damage', 'pvp', 'hunger'])
                await jsp.command(`mv modify ${LOBBY} ${property} true`);
            await leaveAndWait(jsp, victim);
            await leaveAndWait(jsp, attacker);
        }
    });
});

describe('a move between the dimensions of one world', () => {
    it('keeps what the player picked up since their last save', async (context) => {
        requireScripts(context);
        const player = await jsp.join('Nethergoer');
        try {
            // A rejoin reads a record, so the world has an older one to go wrong with.
            await leaveAndWait(jsp, player);
            const back = await jsp.join('Nethergoer');
            await jsp.command('execute in minecraft:the_nether run tp Nethergoer 0 4 0');
            const dimension = () => back.session()?.getWorld().getDimension().id;
            await jsp.until(() => dimension() === 'minecraft:the_nether', 'never reached the Nether', 400);
            await arrivesIn(back, LOBBY);
            await jsp.command('give Nethergoer minecraft:diamond 7');
            await jsp.tick(5);

            await answers(back, 'mv spawn', 'Sending you to the spawn');
            await jsp.until(() => dimension() === 'minecraft:overworld', 'never came back to the spawn', 400);
            await arrivesIn(back, LOBBY);
            expect(held(back)).toEqual(['0 minecraft:diamond x7']);
            await leaveAndWait(jsp, back);
        } finally {
            await jsp.tick();
        }
    });
});

describe('worldedit', () => {
    /** Starts breaking a block and lets go, as a survival client that hits it once does. */
    const hitBlock = async (player: LoopbackPlayer, at: { x: number; y: number; z: number }): Promise<void> => {
        const position = player.world.getPosition();
        if (position === undefined) throw new Error(`${player.name} has no position to act from`);
        for (const [index, action] of [
            PlayerActionType.StartDestroyBlock,
            PlayerActionType.AbortDestroyBlock
        ].entries()) {
            const packet = playerAuthInput(
                { position, pitch: 0, yaw: 0, headYaw: 0 },
                { tick: 1_000_000n + BigInt(index) }
            );
            const input = packet.getPacketData();
            if (input === null) throw new Error('the input has no data');
            input.inputData.add(PlayerAuthInputData.PERFORM_BLOCK_ACTIONS);
            input.blockActions = [{ action, position: new BlockPos(at.x, at.y, at.z), face: 1 }];
            await player.client.getSession().send(packet);
            await jsp.tick();
        }
    };

    it('fills, replaces, copies and pastes a selection, and undoes and redoes it', async (context) => {
        requireScripts(context);
        const builder = await joinOperator('Builder');
        const bystander = await jsp.join('Bystander');
        const y = GROUND_Y + 5;
        try {
            await jsp.command(`tp Builder 0 ${GROUND_Y} 0`);
            await jsp.tick(5);
            await answers(bystander, '//size', 'You are not permitted to do that.');
            await answers(builder, '//set stone', 'Make a region selection first.');

            await answers(builder, `//pos1 0,${y},0`, `First position set to (0, ${y}, 0).`);
            await answers(builder, `//pos2 2,${y + 1},-2`, `Second position set to (2, ${y + 1}, -2) (18).`);
            await answers(builder, '//set notablock', /notablock/);
            await answers(builder, '//paste -z', 'Usage: //paste [-aosn]');
            await answers(builder, '//set stone', 'Operation completed (18 blocks affected).');
            expect([
                shownBlock(builder, 0, y, 0),
                shownBlock(builder, 2, y + 1, -2),
                shownBlock(builder, 3, y, 0)
            ]).toEqual(['minecraft:stone', 'minecraft:stone', undefined]);

            // Down contracts from the top, as WorldEdit's does.
            await answers(builder, '//contract 1 down', 'Region contracted 9 blocks.');
            await answers(builder, '//re stone 50%glass,50%glass', '9 blocks have been replaced.');
            expect([shownBlock(builder, 1, y, -1), shownBlock(builder, 1, y + 1, -1)]).toEqual([
                'minecraft:glass',
                'minecraft:stone'
            ]);

            await answers(builder, '//copy', '9 blocks affected.');
            await jsp.command(`tp Builder 5 ${GROUND_Y} 0`);
            await jsp.tick(5);
            await answers(builder, '//paste', `The clipboard has been pasted at (5, ${GROUND_Y}, 0).`);
            expect([shownBlock(builder, 5, y, 0), shownBlock(builder, 7, y, -2)]).toEqual([
                'minecraft:glass',
                'minecraft:glass'
            ]);

            await answers(builder, '//undo', 'Undid 1 available edits.');
            expect(shownBlock(builder, 5, y, 0)).toBe('minecraft:air');
            await answers(builder, '/redo', 'Redid 1 available edits.');
            expect(shownBlock(builder, 5, y, 0)).toBe('minecraft:glass');

            // The 9 glass blocks are 3 wide and 1 high: two copies on top, then all of it 4 blocks up.
            await answers(builder, '//stack -a 2 -s up', '18 blocks changed. Undo with //undo');
            expect([shownBlock(builder, 1, y + 2, -1), shownBlock(builder, 1, y + 3, -1)]).toEqual([
                'minecraft:glass',
                undefined
            ]);
            await answers(builder, '//move 4 up dirt', '9 blocks moved.');
            expect([shownBlock(builder, 1, y + 2, -1), shownBlock(builder, 1, y + 6, -1)]).toEqual([
                'minecraft:dirt',
                'minecraft:glass'
            ]);

            await answers(builder, '//undo 10', 'Undid 5 available edits.');
            expect([
                shownBlock(builder, 0, y, 0),
                shownBlock(builder, 1, y + 1, -1),
                shownBlock(builder, 1, y + 6, -1),
                shownBlock(builder, 5, y, 0)
            ]).toEqual(Array(4).fill('minecraft:air'));
            await answers(builder, '//undo', 'Nothing left to undo.');

            // The wand: a hit on a block is the first position and a use the second, and neither
            // breaks nor strips it.
            await jsp.command('gamemode survival Builder');
            await jsp.command('clear Builder');
            await answers(builder, '//desel', 'Selection cleared.');
            await answers(builder, '//wand', 'Left click: select pos #1');
            await jsp.tick(3);
            expect(held(builder)).toEqual(['0 minecraft:wooden_axe x1']);
            await jsp.command(`setblock 6 ${GROUND_Y} 1 minecraft:oak_log`);
            const clicks = shownCount(builder);
            await hitBlock(builder, { x: 6, y: GROUND_Y, z: 1 });
            await jsp.until(
                () => wasShown(builder, `First position set to (6, ${GROUND_Y}, 1).`, clicks),
                'no first position'
            );
            await useItemOn(jsp, builder, { x: 6, y: GROUND_Y, z: 1 }, 0);
            await jsp.until(
                () => wasShown(builder, `Second position set to (6, ${GROUND_Y}, 1) (1).`, clicks),
                'no second position'
            );
            expect(shownBlock(builder, 6, GROUND_Y, 1)).toBe('minecraft:oak_log');
            await jsp.command(`setblock 6 ${GROUND_Y} 1 minecraft:air`);
            await jsp.command('clear Builder');
        } finally {
            await leaveAndWait(jsp, bystander);
            await leaveAndWait(jsp, builder);
        }
    });
});

describe('worldedit for a Java player', () => {
    it('runs a command with two slashes', async (context) => {
        requireScripts(context);
        const java = await jsp.joinJava('JavaBuilder');
        await jsp.command('op JavaBuilder');
        await jsp.tick(10);
        const y = GROUND_Y + 5;
        for (const line of [`//pos1 0,${y},0`, `//pos2 0,${y},0`, '//set gold_block']) {
            java.chat(line);
            // Enough turns for the line to cross the socket before the next.
            let turns = 0;
            await jsp.untilJava(() => ++turns > 20, 'the line was never sent');
        }
        await jsp.untilJava(() => blockAt(0, y, 0) === 'minecraft:gold_block', '//set never ran for the Java player');
        java.disconnect();
        await jsp.command(`setblock 0 ${y} 0 minecraft:air`);
    });
});

describe('inventory-lock', () => {
    /** Gives a player nothing but five torches in the first slot, and sets whether the world locks inventories. */
    const supply = async (name: string, locked: boolean): Promise<void> => {
        await jsp.command('gamerule inventorylock:locked false');
        await jsp.command(`clear ${name}`);
        await jsp.command(`give ${name} minecraft:torch 5`);
        await jsp.command(`gamerule inventorylock:locked ${locked}`);
        await jsp.tick(5);
    };
    /** What a session holds on the server, by container, as `slot xcount`. */
    const holdings = (session: LoopbackPlayer['session'] extends () => infer Session ? Session : never) =>
        (['inventory', 'offhand', 'cursor'] as const).map((name) =>
            (session?.getInventory().container(name).items() ?? []).flatMap((item, slot) =>
                item === null ? [] : [`${slot} x${item.getAmount()}`]
            )
        );
    const UNTOUCHED = [['0 x5'], [], []];

    it('leaves every item where it is when a locked player moves or drops it, and lets go once unlocked', async (context) => {
        requireScripts(context);
        const player = await jsp.join('Prisoner');
        const answers: boolean[] = [];
        const registry = player.client.getRegistry();
        if (!registry.has(new ItemStackResponsePacket().getId())) registry.register(ItemStackResponsePacket);
        player.client.on('packet', ({ packet }: DecodedPacket) => {
            if (packet instanceof ItemStackResponsePacket)
                answers.push(...packet.responses.map(({ result }) => result === 0));
        });
        const slot = (containerId: number, slotId: number, stackNetId = 0) => ({
            container: { containerId, dynamicId: null },
            slotId,
            stackNetId
        });
        const { DROP, PLACE, TAKE } = ItemStackRequestActionType;
        let requestId = 1;
        /** Asks to move the five torches one way, as a client does. */
        const ask = async (kind: 'drop' | 'place' | 'take'): Promise<void> => {
            const stackNetId = player.world.inventory(WINDOWS.inventory)[0]?.stackNetId ?? 0;
            const source = slot(ContainerUiId.HOTBAR, 0, stackNetId);
            const actions = {
                drop: { type: DROP, count: 5, source, randomly: false },
                place: { type: PLACE, count: 5, source, destination: slot(ContainerUiId.HOTBAR, 4) },
                take: { type: TAKE, count: 5, source, destination: slot(ContainerUiId.CURSOR, 0) }
            };
            const packet = new ItemStackRequestPacket();
            packet.requests = [
                { requestId: (requestId -= 2), actions: [actions[kind]], filterStrings: [], filterStringCause: 0 }
            ];
            await player.client.getSession().send(packet);
            await jsp.tick(3);
        };
        try {
            for (const kind of ['drop', 'place', 'take'] as const) {
                await supply('Prisoner', true);
                await ask(kind);
                expect(answers.splice(0), kind).toEqual([false]);
                expect(holdings(player.session()), kind).toEqual(UNTOUCHED);
                expect(held(player), kind).toEqual(['0 minecraft:torch x5']);
            }
            for (const [kind, after] of [
                ['drop', [[], [], []]],
                ['place', [['4 x5'], [], []]],
                ['take', [[], [], ['0 x5']]]
            ] as const) {
                await supply('Prisoner', false);
                await ask(kind);
                expect(answers.splice(0), kind).toEqual([true]);
                expect(holdings(player.session()), kind).toEqual(after);
            }
        } finally {
            await jsp.command('gamerule inventorylock:locked false');
            await jsp.command('kill @e[type=minecraft:item]');
            await leaveAndWait(jsp, player);
        }
    });

    it('locks a player again who visited another world, where they were not', async (context) => {
        requireScripts(context);
        const player = await jsp.join('Visitor');
        const isLocked = () => player.session()?.inventoryLocked;
        try {
            await supply('Visitor', true);
            expect(isLocked()).toBe(true);
            await jsp.command(`world tp ${SURVIVAL} Visitor`);
            await arrivesIn(player, SURVIVAL);
            expect(isLocked()).toBe(false);
            await jsp.command(`world tp ${LOBBY} Visitor`);
            await arrivesIn(player, LOBBY);
            expect(isLocked()).toBe(true);
        } finally {
            await jsp.command('gamerule inventorylock:locked false');
            await jsp.command('clear Visitor');
            await leaveAndWait(jsp, player);
        }
    });

    it('does the same for a Java player who clicks, drops and swaps hands', async (context) => {
        requireScripts(context);
        const java = await jsp.joinJava('JavaPrisoner');
        const session = jsp.server
            .getSessionManager()
            .getSessions()
            .find((each) => each.identity.name === 'JavaPrisoner');
        const act = async (send: () => void): Promise<void> => {
            send();
            let turns = 0;
            await jsp.untilJava(() => ++turns > 20, 'the action was never sent');
        };
        const actions = [
            ['drop', () => java.dropHeldItem(true), [[], [], []]],
            ['swap', () => java.swapHands(), [[], ['0 x5'], []]],
            [
                'click',
                () =>
                    java.send(ContainerClick, {
                        window: 0,
                        stateId: 1,
                        slot: 36,
                        button: 0,
                        input: 'pickup',
                        changed: [],
                        carried: null
                    }),
                [[], [], ['0 x5']]
            ]
        ] as const;
        try {
            for (const locked of [true, false])
                for (const [kind, send, after] of actions) {
                    await supply('JavaPrisoner', locked);
                    await act(send);
                    expect(holdings(session), `${kind}, locked: ${locked}`).toEqual(locked ? UNTOUCHED : after);
                }
        } finally {
            await jsp.command('gamerule inventorylock:locked false');
            await jsp.command('kill @e[type=minecraft:item]');
            java.disconnect();
            await jsp.tick(5);
        }
    });
});

describe('the hub', () => {
    it('brings a player who leaves the bounds back to the spawn alive, and lets a builder out', async (context) => {
        requireScripts(context);
        const owner = await joinOperator('Warden');
        try {
            await jsp.command('gamemode creative Warden');
            await answers(owner, `//pos1 -20,${GROUND_Y - 10},-20`, 'First position');
            await answers(owner, `//pos2 20,${GROUND_Y + 20},20`, 'Second position');
            await answers(owner, 'hub bounds set', 'keeps players from -20');
            await answers(owner, 'hub bounds show', `-20 ${GROUND_Y - 10} -20 to 20 ${GROUND_Y + 20} 20`);

            const visitor = await jsp.join('Visitor');
            await jsp.command('gamemode survival Visitor');
            await jsp.tick(5);
            const spawn = feetOf(visitor);
            await jsp.command('damage Visitor 6 minecraft:magic');
            await jsp.command(`tp Visitor 19 ${GROUND_Y} 0`);
            await jsp.tick(5);
            expect(feetOf(visitor).x, 'the edge is inside').toBeCloseTo(19.5, 1);

            const teleports = visitor.world.getTeleportCount();
            const respawnState = visitor.world.getRespawnState();
            await walkTo(visitor, { x: 23, y: GROUND_Y, z: 0 });
            await jsp.until(() => visitor.world.getTeleportCount() > teleports, 'nobody brought the visitor back');
            await jsp.tick(5);
            expect(feetOf(visitor).x).toBeCloseTo(spawn.x, 0);
            expect(visitor.world.getRespawnState(), 'the client was sent through a respawn').toBe(respawnState);
            expect(visitor.world.health()).toBe(20);

            await jsp.command(`tp Warden 40 ${GROUND_Y} 0`);
            await jsp.tick(20);
            expect(feetOf(owner).x).toBeCloseTo(40.5, 1);
            await leaveAndWait(jsp, visitor);
        } finally {
            await answers(owner, 'hub bounds clear', 'Removed the bounds');
            await jsp.command(`tp Warden 0 ${GROUND_Y} 0`);
            await leaveAndWait(jsp, owner);
        }
    });

    it("gives each arrival the lobby's layout, and takes it away as they leave, where it would follow", async (context) => {
        requireScripts(context);
        const owner = await joinOperator('Stocker');
        try {
            await jsp.command('clear Stocker');
            await jsp.command('replaceitem entity Stocker slot.hotbar 2 minecraft:torch 5', 'bedrock');
            await jsp.command('replaceitem entity Stocker slot.armor.head 0 minecraft:iron_helmet 1', 'bedrock');
            await jsp.tick(5);
            await answers(owner, 'hub inventory save', 'these 2 items');
            await answers(owner, 'hub inventory clearonarrival true', 'Set clearOnArrival');
            await answers(owner, 'hub inventory clearonleave true', 'Set clearOnLeave');
            expect(JSON.parse(readFileSync(path.join(folder, 'hub.config.json'), 'utf8'))).toMatchObject({
                levels: {
                    'hub:lobby': {
                        inventory: {
                            clearOnArrival: true,
                            clearOnLeave: true,
                            items: [
                                { slot: 2, item: 'minecraft:torch', amount: 5 },
                                { slot: 'head', item: 'minecraft:iron_helmet', amount: 1 }
                            ]
                        }
                    }
                }
            });

            // Another level hears of the file once the clock says an editor is done with it. A reload
            // reads it in every level now.
            await jsp.command('reload');
            await jsp.tick(10);

            const guest = await jsp.join('Guest');
            const armor = () => held(guest, 'armor');
            await jsp.tick(5);
            expect(held(guest)).toEqual(['2 minecraft:torch x5']);
            expect(armor()).toEqual(['0 minecraft:iron_helmet x1']);
            await jsp.command('give Guest minecraft:dirt 3');

            // The arena shares the lobby's inventory, so what the guest held there came along.
            await jsp.command(`world tp ${ARENA} Guest`);
            await arrivesIn(guest, ARENA);
            expect(held(guest)).toEqual([]);
            expect(armor()).toEqual([]);

            // Survival has an inventory of its own, which a visit to the lobby leaves alone.
            await jsp.command(`world tp ${SURVIVAL} Guest`);
            await arrivesIn(guest, SURVIVAL);
            await jsp.command('give Guest minecraft:diamond 7');
            await jsp.tick(5);
            await jsp.command(`world tp ${LOBBY} Guest`);
            await arrivesIn(guest, LOBBY);
            expect(held(guest)).toEqual(['2 minecraft:torch x5']);
            await jsp.command(`world tp ${SURVIVAL} Guest`);
            await arrivesIn(guest, SURVIVAL);
            expect(held(guest)).toEqual(['0 minecraft:diamond x7']);
            await jsp.command(`world tp ${LOBBY} Guest`);
            await arrivesIn(guest, LOBBY);

            // A login that lands here since the level they left in is closed clears too.
            await answers(owner, 'hub inventory clearonarrival false', 'Set clearOnArrival');
            await jsp.command(`mv create ${CLOSING} minecraft:flat 1`);
            const isOpen = () => jsp.server.getWorldManager().getLevel(CLOSING) !== undefined;
            // A level is listed before its Overworld has loaded, and refuses a move until then.
            await jsp.until(() => overworldOf(CLOSING)?.getKnownSpawnPosition() != null, 'the level never opened', 400);
            await jsp.command('give Guest minecraft:dirt 3');
            await jsp.command(`world tp ${CLOSING} Guest`);
            await arrivesIn(guest, CLOSING);
            await leaveAndWait(jsp, guest);
            await jsp.command(`mv unload ${CLOSING}`);
            await jsp.until(() => !isOpen(), 'the level never closed', 400);
            const back = await jsp.join('Guest');
            await jsp.tick(5);
            expect(levelOf(back)).toBe(LOBBY);
            expect(held(back)).toEqual(['2 minecraft:torch x5']);
            await leaveAndWait(jsp, back);
        } finally {
            await answers(owner, 'hub inventory clear', 'leaves inventories alone');
            await jsp.command('clear Stocker');
            await leaveAndWait(jsp, owner);
        }
    });
});

describe('the hub without clearing', () => {
    it('gives every stack of a layout once, around what the player has on', async (context) => {
        requireScripts(context);
        const owner = await joinOperator('Outfitter');
        const first = await jsp.join('Collector');
        await jsp.command('replaceitem entity Collector slot.armor.head 0 minecraft:diamond_helmet 1', 'bedrock');
        await jsp.command('replaceitem entity Collector slot.weapon.offhand 0 minecraft:arrow 1', 'bedrock');
        // One torch where the layout has one, which the stack of 64 must not grow from.
        await jsp.command('replaceitem entity Collector slot.hotbar 5 minecraft:torch 1', 'bedrock');
        await jsp.tick(5);
        await leaveAndWait(jsp, first);
        try {
            await jsp.command('clear Outfitter');
            await jsp.command('replaceitem entity Outfitter slot.hotbar 2 minecraft:torch 64', 'bedrock');
            await jsp.command('replaceitem entity Outfitter slot.hotbar 5 minecraft:torch 1', 'bedrock');
            await jsp.command('replaceitem entity Outfitter slot.armor.head 0 minecraft:iron_helmet 1', 'bedrock');
            await jsp.command('replaceitem entity Outfitter slot.weapon.offhand 0 minecraft:arrow 64', 'bedrock');
            await jsp.tick(5);
            await answers(owner, 'hub inventory save', 'these 4 items');

            // The second visit finds everything of the first, and adds nothing.
            for (let visit = 0; visit < 2; visit++) {
                const player = await jsp.join('Collector');
                await jsp.tick(5);
                expect(held(player)).toEqual([
                    '0 minecraft:iron_helmet x1',
                    '2 minecraft:torch x64',
                    '5 minecraft:torch x1'
                ]);
                expect(held(player, 'armor')).toEqual(['0 minecraft:diamond_helmet x1']);
                // Read on the server: the client is not sent its off hand here (#4495).
                expect(player.session()?.getInventory().equipment('offhand')?.getAmount()).toBe(64);
                await leaveAndWait(jsp, player);
            }
        } finally {
            await answers(owner, 'hub inventory clear', 'leaves inventories alone');
            await jsp.command('clear Outfitter');
            await leaveAndWait(jsp, owner);
        }
    });
});

describe('multiverse-portals', () => {
    it('takes a player who steps in to a place in another world and through a pair of portals', async (context) => {
        requireScripts(context);
        const owner = await joinOperator('Gatekeeper');
        const select = async (x: number): Promise<void> => {
            await answers(owner, `//pos1 ${x},${GROUND_Y},10`, 'First position');
            await answers(owner, `//pos2 ${x + 1},${GROUND_Y + 2},10`, 'Second position');
        };
        try {
            await answers(owner, 'mvp create gate nowhere', 'There is no world nowhere.');
            await select(10);
            await answers(owner, `mvp create gate ${ARENA}:30.5,${GROUND_Y},-8.5`, 'Created gate, which leads to 30.5');
            await select(-10);
            await answers(owner, 'mvp create west', 'Created west.');
            await select(-4);
            await answers(owner, 'mvp create east p:west', 'leads to the portal west');
            await answers(owner, 'mvp to west p:east', 'west leads to the portal east.');
            await answers(owner, 'mvp list', /gate in world leads to .*arena[\s\S]*west in world/);

            const walker = await jsp.join('Walker');
            await jsp.command('gamemode survival Walker');

            // One half of a pair to the other, which must not send the walker straight back.
            await jsp.command(`tp Walker -3.5 ${GROUND_Y} 7.5`);
            await jsp.tick(5);
            await walkTo(walker, { x: -3.5, y: GROUND_Y, z: 10.5 });
            await jsp.until(() => feetOf(walker).x < -8, 'the east portal never took the walker');
            await jsp.tick(20);
            expect(feetOf(walker).x).toBeCloseTo(-9, 1);
            await walkTo(walker, { x: -9, y: GROUND_Y, z: 7.5 });
            await walkTo(walker, { x: -9, y: GROUND_Y, z: 10.5 });
            await jsp.until(() => feetOf(walker).x > -5, 'the west portal never took the walker back');

            const walkIntoWest = async (): Promise<void> => {
                await walkTo(walker, { x: feetOf(walker).x, y: GROUND_Y, z: 7.5 });
                await walkTo(walker, { x: -9, y: GROUND_Y, z: 7.5 });
                await walkTo(walker, { x: -9, y: GROUND_Y, z: 10.5 });
                await jsp.until(() => feetOf(walker).x > -5, 'the west portal never took the walker');
                await jsp.tick(20);
            };
            // An exact place inside another portal, which must not send the walker on.
            await answers(owner, `mvp to west ${LOBBY}:-3.5,${GROUND_Y},10.5`, 'west leads to -3.5');
            await walkIntoWest();
            expect(feetOf(walker).x).toBeCloseTo(-3.5, 1);

            // Where the owner stands, facing the way they do.
            await jsp.command(`tp Gatekeeper -2.5 ${GROUND_Y} 14.5 90 0`);
            await jsp.tick(5);
            await answers(owner, 'mvp to west here', 'west leads to -2.5');
            await walkIntoWest();
            expect(feetOf(walker).z).toBeCloseTo(14.5, 1);
            expect(walker.session()?.getPlayer().yaw).toBeCloseTo(90, 0);

            // To an exact place in another world.
            await jsp.command(`tp Walker 11 ${GROUND_Y} 7.5`);
            await jsp.tick(5);
            await walkTo(walker, { x: 11, y: GROUND_Y, z: 10.5 });
            await arrivesIn(walker, ARENA);
            expect(feetOf(walker).x).toBeCloseTo(30.5, 1);
            expect(feetOf(walker).z).toBeCloseTo(-8.5, 1);

            // Multiverse's rules hold at the portal: only operators enter a hidden world.
            await jsp.command(`mv modify ${ARENA} hidden true`);
            await jsp.command(`world tp ${LOBBY} Walker`);
            await arrivesIn(walker, LOBBY);
            await jsp.command(`tp Walker 11 ${GROUND_Y} 7.5`);
            await jsp.tick(5);
            const from = shownCount(walker);
            await walkTo(walker, { x: 11, y: GROUND_Y, z: 10.5 });
            await jsp.until(() => wasShown(walker, 'There is no world arena', from), 'the portal said nothing');
            expect(levelOf(walker)).toBe(LOBBY);
            await jsp.command(`mv modify ${ARENA} hidden false`);

            await answers(owner, 'mvp permission gate vip.gate', 'gate needs vip.gate.');
            await walkTo(walker, { x: 11, y: GROUND_Y, z: 7.5 });
            const again = shownCount(walker);
            await walkTo(walker, { x: 11, y: GROUND_Y, z: 10.5 });
            await jsp.until(() => wasShown(walker, 'not open to you', again), 'the portal let the walker in');
            expect(levelOf(walker)).toBe(LOBBY);
            await leaveAndWait(jsp, walker);
        } finally {
            for (const name of ['gate', 'west', 'east']) await owner.runCommand(`mvp remove ${name}`);
            await jsp.tick(5);
            await leaveAndWait(jsp, owner);
        }
    });
});

describe('without WorldEdit', () => {
    let bare: LoopbackServer;
    let bareFolder: string;

    beforeAll(async () => {
        bareFolder = mkdtempSync(path.join(tmpdir(), 'jsprismarine-loopback-no-worldedit-'));
        const packs = await Promise.all(
            (['multiverse', 'hub', 'multiverse-portals'] as const).map((name) => compiledAddon(name, bareFolder))
        );
        const box = (x: number) => ({
            world: 'world',
            dimension: 'minecraft:overworld',
            min: { x, y: GROUND_Y, z: 10 },
            max: { x: x + 1, y: GROUND_Y + 2, z: 10 }
        });
        writeFileSync(
            path.join(bareFolder, 'multiverse-portals.config.json'),
            JSON.stringify({ portals: { gate: { ...box(10), to: { portal: 'exit' } }, exit: box(-10) } })
        );
        writeFileSync(
            path.join(bareFolder, 'hub.config.json'),
            JSON.stringify({ levels: { 'hub:lobby': { bounds: { min: { x: -50 }, max: { x: 50 } } } } })
        );
        bare = await startLoopbackServer({
            name: 'no-worldedit',
            config: {
                'content-world-packs': packs,
                worlds: { world: { preset: 'minecraft:flat', provider: 'LevelDB', seed: '1' } }
            }
        });
    }, 1_200_000);

    afterAll(async () => {
        await bare?.close();
        if (bareFolder !== undefined) rmSync(bareFolder, { recursive: true, force: true });
    }, 60_000);

    it('takes portals and bounds from the config file, and has no commands for them', async (context) => {
        requireScripts(context);
        const owner = await bare.join('Mason');
        await bare.command('op Mason');
        await bare.command('gamemode survival Mason');
        await bare.tick(10);

        await answersOf(bare, owner, 'mvp list', 'Unknown command');
        await answersOf(bare, owner, 'hub bounds show', 'Usage: /hub <destination|inventory>');
        await answersOf(bare, owner, 'hub inventory clear', 'gives no items');

        await bare.command(`tp Mason 11 ${GROUND_Y} 10.5`);
        await bare.until(() => feetOf(owner).x < -8, 'the portal never took the player');
        await bare.tick(5);
        const spawn = bare.server.getWorldManager().getEntryWorld().getKnownSpawnPosition()!;
        await bare.command(`tp Mason 60 ${GROUND_Y} 0`);
        await bare.until(() => Math.abs(feetOf(owner).x - spawn.getX()) < 2, 'the bounds let the player stay');
        owner.leave();
        await bare.tick();
    });
});
