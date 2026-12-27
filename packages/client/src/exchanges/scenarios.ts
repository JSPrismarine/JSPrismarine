/**
 * The exchanges every pinned Bedrock Dedicated Server is captured on and JSPrismarine is replayed
 * against ([the verification plan](../../../../docs/plans/bedrock-version-verification.md)).
 *
 * They run in this order on one connection, so a replay meets the same state as the capture: the
 * screens first, then the death, the respawn that ends it, and last the trip to the Nether. Each
 * builds what it needs with commands, at a place it computes from where the player stands, so a
 * capture does not depend on where a server spawned the player. A scenario with a watcher has a
 * second player in the world for its length only.
 */
import { ClientErrors } from '@jsprismarine/errors/client';
import { Vector3 } from '@jsprismarine/math';
import { LevelSoundEvent, PlayerRespawnState, WindowTypes } from '@jsprismarine/minecraft';
import { ActorDataID } from '@jsprismarine/minecraft/ActorDataID';
import { ActorFlags } from '@jsprismarine/minecraft/ActorFlags';
import { Attribute, AttributeIds } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import {
    ContainerUiId,
    emptyItemStackDescriptor,
    HandSlot,
    ItemStackRequestActionType,
    ItemUseActionType,
    PlayerActionPacket,
    PlayerActionType,
    RespawnPacket,
    TransactionType
} from '@jsprismarine/protocol';
import { Metadata } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';
import { PlayerAuthInputData } from '@jsprismarine/protocol/bedrock/wire/structures/PlayerAuthInput';
import ClientCameraAimAssistPacket, {
    ClientCameraAimAssistAction
} from '@jsprismarine/protocol/bedrock/packet/ClientCameraAimAssistPacket';
import ContainerClosePacket from '@jsprismarine/protocol/bedrock/packet/ContainerClosePacket';
import EmoteListPacket from '@jsprismarine/protocol/bedrock/packet/EmoteListPacket';
import EmotePacket from '@jsprismarine/protocol/bedrock/packet/EmotePacket';
import InteractPacket, { InteractAction } from '@jsprismarine/protocol/bedrock/packet/InteractPacket';
import InventoryTransactionPacket from '@jsprismarine/protocol/bedrock/packet/InventoryTransactionPacket';
import LevelSoundEventPacket from '@jsprismarine/protocol/bedrock/packet/LevelSoundEventPacket';
import SetActorLinkPacket from '@jsprismarine/protocol/bedrock/packet/SetActorLinkPacket';
import { SpawnPositionType } from '@jsprismarine/protocol/bedrock/packet/SetSpawnPositionPacket';
import PurchaseReceiptPacket from '@jsprismarine/protocol/bedrock/packet/PurchaseReceiptPacket';
import PlayerToggleCrafterSlotRequestPacket from '@jsprismarine/protocol/bedrock/packet/PlayerToggleCrafterSlotRequestPacket';
import ItemStackRequestPacket from '@jsprismarine/protocol/bedrock/packet/ItemStackRequestPacket';
import ItemStackResponsePacket from '@jsprismarine/protocol/bedrock/packet/ItemStackResponsePacket';
import EditorNetworkPacket from '@jsprismarine/protocol/bedrock/packet/EditorNetworkPacket';

import type { ItemStackDescriptorData, ItemStackRequest } from '@jsprismarine/protocol';

import type Client from '../Client';
import type { DecodedPacket } from '../net/ClientPacketRegistry';
import type { ExchangeDriver, ExchangedPacket, ExchangeLeftover, ExchangeScenario } from './exchange';

/** How far a player's eyes are above its feet. */
const EYE_HEIGHT = 1.62;

/** How far below a whole block a player's feet may read and still stand on that block. */
const FEET_ROUNDING = 1e-3;

/** The Overworld's and the Nether's `Dimension ID`. */
const OVERWORLD = 0;
const NETHER = 1;

/** The world spawn every run sets, at the flat world's surface. */
const WORLD_SPAWN = { x: 0, y: -60, z: 0 } as const;

/** The block position a packet carries for an action that concerns no block. */
const NO_BLOCK = { x: 0, y: 0, z: 0 };

/** A block position. */
interface BlockAt {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** The block `east` blocks east of the player's feet, on the floor it stands on. */
const besideFeet = ({ world }: ExchangeDriver, east = 2): BlockAt => {
    const eyes = world.getPosition();
    if (eyes === undefined) throw new ClientErrors.ExchangeWithoutPosition({ action: 'build beside' });
    // Eyes sent as a 32-bit float land a hair under feet plus 1.62, which floors a block low.
    const feet = Math.floor(eyes.y - EYE_HEIGHT + FEET_ROUNDING);
    return { x: Math.floor(eyes.x) + east, y: feet, z: Math.floor(eyes.z) };
};

/**
 * The block `south` blocks in front of the player's feet. The client's input always faces south,
 * and a server checks that a player looks toward a block it uses, so a block the player clicks
 * goes here rather than beside it.
 */
const inFront = (driver: ExchangeDriver, south = 2): BlockAt => {
    const feet = besideFeet(driver, 0);
    return { x: feet.x, y: feet.y, z: feet.z + south };
};

/**
 * Puts stone under `at`, so a block that needs support has some whatever the floor's height is
 * where this run's spawn put the player.
 */
const support = (driver: ExchangeDriver, at: BlockAt): Promise<void> =>
    driver.command(`setblock ${at.x} ${at.y - 1} ${at.z} minecraft:stone`);

/** Places `block` at `at` and waits until the client has been sent it. */
const place = async (driver: ExchangeDriver, at: BlockAt, block: string): Promise<void> => {
    await driver.command(`setblock ${at.x} ${at.y} ${at.z} ${block}`);
    await driver.until(() => driver.world.blockAt(at.x, at.y, at.z) !== undefined, `${block} never reached the client`);
};

/** The client's `Player Position` in a transaction: its eyes. */
const playerPosition = ({ world }: ExchangeDriver): Vector3 => {
    const eyes = world.getPosition();
    if (eyes === undefined) throw new ClientErrors.ExchangeWithoutPosition({ action: 'act from' });
    return new Vector3(eyes.x, eyes.y, eyes.z);
};

/** A face a click lands on, and where on the block it lands. */
interface ClickedFace {
    readonly face: number;
    readonly click: BlockAt;
}

/** The top of a block, at its center. */
const TOP: ClickedFace = { face: 1, click: { x: 0.5, y: 1, z: 0.5 } };

/** The north side of a block, which faces a player standing north of it, at its center. */
const NORTH: ClickedFace = { face: 2, click: { x: 0.5, y: 0.5, z: 0 } };

/**
 * Right-clicks a face of a block, the top unless told otherwise, with hotbar slot 0, as a retail client's item use
 * transaction does. The slot is empty unless `held` says what it holds.
 */
const clickBlock = async (
    driver: ExchangeDriver,
    at: BlockAt,
    face: ClickedFace = TOP,
    held: ItemStackDescriptorData = emptyItemStackDescriptor()
): Promise<void> => {
    await driver.client.getSession().send(
        new InventoryTransactionPacket({
            legacyRequest: { legacyRequestId: 0, legacySlotChanges: [] },
            transactionType: TransactionType.USE_ITEM,
            inventoryActions: [],
            hand: HandSlot.MAINHAND,
            transactionData: {
                kind: 'useItem',
                actionType: ItemUseActionType.PLACE,
                triggerType: 1,
                blockPosition: new Vector3(at.x, at.y, at.z),
                blockFace: face.face,
                hotbarSlot: 0,
                hand: HandSlot.MAINHAND,
                itemInHand: held,
                playerPosition: playerPosition(driver),
                clickPosition: new Vector3(face.click.x, face.click.y, face.click.z),
                blockRuntimeId: driver.world.blockAt(at.x, at.y, at.z) ?? 0,
                clientInteractPrediction: 1,
                clientCooldownState: 0
            }
        })
    );
};

/** Closes whatever screen the server opened, as a client does when its player presses escape. */
const closeScreen = async (driver: ExchangeDriver): Promise<void> => {
    const open = driver.world.getOpenContainer();
    if (open === undefined) return;
    const close = new ContainerClosePacket();
    close.containerId = open.windowId;
    close.containerType = open.type;
    close.serverInitiatedClose = false;
    await driver.client.getSession().send(close);
    await driver.wait(2);
};

/** The fields of a screen's open that both editions decide alike. */
const OPENED = { ContainerOpenPacket: ['windowId', 'containerType', 'containerEntityId'] } as const;

/** A crafting table's screen: the open, and what follows it. */
const openCraftingTable: ExchangeScenario = {
    id: 'open-crafting-table',
    description: 'A player right-clicks a crafting table.',
    subjects: { ...OPENED, InventoryContentPacket: ['windowId', 'containerId', 'items.length'] },
    settleTicks: 10,
    run: async (driver) => {
        const at = besideFeet(driver);
        await place(driver, at, 'minecraft:crafting_table');
        driver.record();
        await clickBlock(driver, at);
        await driver.until(() => driver.world.getOpenContainer() !== undefined, 'the crafting table never opened');
        await driver.wait(5);
        await closeScreen(driver);
        await driver.command(`setblock ${at.x} ${at.y} ${at.z} minecraft:air`);
    }
};

/** A chest's screen: the open, and the stack the chest holds. */
const openChest: ExchangeScenario = {
    id: 'open-chest',
    description: 'A player right-clicks a chest that holds three sticks.',
    subjects: { ...OPENED, InventoryContentPacket: ['windowId', 'containerId', 'items.length'] },
    settleTicks: 10,
    run: async (driver) => {
        const at = besideFeet(driver, 3);
        await place(driver, at, 'minecraft:chest');
        await driver.command(`replaceitem block ${at.x} ${at.y} ${at.z} slot.container 0 minecraft:stick 3`);
        driver.record();
        await clickBlock(driver, at);
        await driver.until(() => driver.world.getOpenContainer() !== undefined, 'the chest never opened');
        await driver.wait(5);
        // A chest that opened without its sticks would make a capture of some other exchange.
        const open = driver.world.getOpenContainer();
        if (open === undefined || driver.world.inventory(open.windowId)[0]?.stackSize !== 3) {
            throw new ClientErrors.ExchangeNeverHappened({
                what: 'the chest never showed its three sticks',
                ticks: '5'
            });
        }
        await closeScreen(driver);
        await driver.command(`setblock ${at.x} ${at.y} ${at.z} minecraft:air`);
    }
};

/**
 * The sounds a block makes, by every packet a server could send one with, and the fields of each
 * both servers decide alike: not the position, which is where this run's spawn put the block.
 */
const BLOCK_SOUNDS = {
    // Not `extraData`, the block's runtime id: a door's sound carries the state before its click
    // and a trapdoor's the state after, and either way the client plays the block's material.
    LevelSoundEventPacket: ['sound', 'entityType', 'isBabyMob', 'disableRelativeVolume'],
    PlaySoundPacket: ['name'],
    LevelEventPacket: ['eventId', 'data']
} as const;

/** A block a player opens and closes again with two clicks, and the sound of each. */
const toggleTwice = (id: string, block: string, description: string, face = TOP): ExchangeScenario => ({
    id,
    description,
    subjects: BLOCK_SOUNDS,
    settleTicks: 10,
    run: async (driver) => {
        const at = inFront(driver);
        await support(driver, at);
        await place(driver, at, block);
        // A server refuses a click on a block it placed in the same moment, and resends the blocks around it.
        await driver.wait(20);
        const placed = driver.world.blockAt(at.x, at.y, at.z);
        driver.record();
        await clickBlock(driver, at, face);
        await driver.until(() => driver.world.blockAt(at.x, at.y, at.z) !== placed, `the ${block} never opened`);
        const opened = driver.world.blockAt(at.x, at.y, at.z);
        // A server may send the sound some ticks after the block, so each click waits it out.
        await driver.wait(20);
        await clickBlock(driver, at, face);
        await driver.until(() => driver.world.blockAt(at.x, at.y, at.z) !== opened, `the ${block} never closed`);
        await driver.wait(20);
        // Both blocks at once, so a door's upper half is not left to break on its own.
        await driver.command(`fill ${at.x} ${at.y} ${at.z} ${at.x} ${at.y + 1} ${at.z} minecraft:air`);
    }
});

/** A wooden door's open and close. */
// On its side: the door's upper half covers the top of the lower one.
const toggleDoor = toggleTwice(
    'toggle-door',
    'minecraft:wooden_door',
    'A player opens a wooden door and closes it.',
    NORTH
);

/** A wooden trapdoor's open and close. */
const toggleTrapdoor = toggleTwice(
    'toggle-trapdoor',
    'minecraft:trapdoor',
    'A player opens a wooden trapdoor and closes it.'
);

/** An oak fence gate's open and close. */
const toggleFenceGate = toggleTwice(
    'toggle-fence-gate',
    'minecraft:fence_gate',
    'A player opens an oak fence gate and closes it.'
);

/** A stone button, pressed, and the release when its time runs out. */
const pressButton: ExchangeScenario = {
    id: 'press-button',
    description: 'A player presses a stone button, which releases on its own.',
    subjects: BLOCK_SOUNDS,
    settleTicks: 10,
    run: async (driver) => {
        const at = inFront(driver);
        await support(driver, at);
        // On the floor, facing up, so the top face the click lands on is the button's.
        await place(driver, at, 'minecraft:stone_button ["facing_direction"=1]');
        await driver.wait(20);
        const released = driver.world.blockAt(at.x, at.y, at.z);
        driver.record();
        await clickBlock(driver, at);
        await driver.until(() => driver.world.blockAt(at.x, at.y, at.z) !== released, 'the button never pressed');
        await driver.until(() => driver.world.blockAt(at.x, at.y, at.z) === released, 'the button never released');
        await driver.wait(5);
        await driver.command(`setblock ${at.x} ${at.y} ${at.z} minecraft:air`);
    }
};

/** A stone pressure plate a player steps onto, then off, and the click of each. */
const stepOnPressurePlate: ExchangeScenario = {
    id: 'step-on-pressure-plate',
    description: 'A player is teleported onto a stone pressure plate and off it again.',
    subjects: BLOCK_SOUNDS,
    settleTicks: 10,
    run: async (driver) => {
        const feet = besideFeet(driver, 0);
        const at = inFront(driver);
        await support(driver, at);
        await place(driver, at, 'minecraft:stone_pressure_plate');
        await driver.wait(20);
        const released = driver.world.blockAt(at.x, at.y, at.z);
        driver.record();
        await driver.command(`tp ${driver.name} ${at.x + 0.5} ${at.y} ${at.z + 0.5}`);
        await driver.until(() => driver.world.blockAt(at.x, at.y, at.z) !== released, 'the plate never pressed');
        await driver.wait(20);
        await driver.command(`tp ${driver.name} ${feet.x + 0.5} ${feet.y} ${feet.z + 0.5}`);
        await driver.until(() => driver.world.blockAt(at.x, at.y, at.z) === released, 'the plate never released');
        await driver.wait(20);
        await driver.command(`setblock ${at.x} ${at.y} ${at.z} minecraft:air`);
    }
};

/** How many ticks a dropped stack takes at most to burn away in lava or fire, with some to spare. */
const BURN_TICKS = 100;

/**
 * A stack of dirt dropped into a hazard, and what a server sends while it burns away.
 *
 * The hazard fills five by five on stone, walled in by a ring of stone, so lava stays a pool
 * whether the player's feet are on the floor or a block above it, as a capture of these scenarios
 * alone finds them on Bedrock Dedicated Server.
 * @param heard - The level sound event the burn always plays, which the scenario waits to hear, so
 *   a run that missed it fails rather than recording a capture without it.
 */
const burnDroppedItem = (
    id: string,
    hazard: string,
    description: string,
    heard?: LevelSoundEvent
): ExchangeScenario => ({
    id,
    description,
    subjects: BLOCK_SOUNDS,
    settleTicks: 10,
    run: async (driver) => {
        const at = inFront(driver, 5);
        const source = inFront(driver, 9);
        const square = (radius: number, from: number, to: number, block: string) =>
            driver.command(
                `fill ${at.x - radius} ${from} ${at.z - radius} ${at.x + radius} ${to} ${at.z + radius} ${block}`
            );
        await square(3, at.y - 1, at.y, 'minecraft:stone');
        // Five by five, so a stack that lands off center, or that lava pops about, stays in it.
        await square(2, at.y, at.y, hazard);
        await place(driver, source, 'minecraft:dirt');
        await driver.wait(20);
        const items = () => driver.world.actorsOfType('minecraft:item').length;
        const before = items();
        driver.record();
        let played = false;
        const listener = ({ packet }: DecodedPacket): void => {
            if (packet instanceof LevelSoundEventPacket && packet.sound === heard) played = true;
        };
        driver.client.on('packet', listener);
        try {
            // The dirt `source` drops, mined by a bare hand, which nothing but the hazard can reach.
            await driver.command(
                `loot spawn ${at.x + 0.5} ${at.y + 0.5} ${at.z + 0.5} mine ${source.x} ${source.y} ${source.z}`
            );
            // Long enough for the stack to burn away. A server may burn a stack before it sends the
            // client its actor, so the wait does not start on the client seeing it.
            await driver.wait(BURN_TICKS);
            await driver.until(() => items() === before, `the dirt never burned in the ${hazard}`);
            if (heard !== undefined) {
                await driver.until(() => played, `the dirt burned in the ${hazard} without its sound`);
            }
        } finally {
            driver.client.off('packet', listener);
        }
        await driver.wait(20);
        await square(3, at.y, at.y, 'minecraft:air');
        await driver.command(`setblock ${source.x} ${source.y} ${source.z} minecraft:air`);
    }
});

/** A stack burning away in lava. */
const burnInLava = burnDroppedItem(
    'burn-item-in-lava',
    'minecraft:lava',
    'A stack of dirt drops into lava.',
    LevelSoundEvent.FIZZ
);

/** A stack burning away in fire. */
const burnInFire = burnDroppedItem('burn-item-in-fire', 'minecraft:fire', 'A stack of dirt drops into fire.');

/**
 * A brewing stand's screen: the open, and the properties it shows. The stand holds two blaze
 * powders and nothing to brew, so the only property that moves is the fuel it burns.
 */
const openBrewingStand: ExchangeScenario = {
    id: 'open-brewing-stand',
    description: 'A player right-clicks a brewing stand that holds two blaze powders as fuel.',
    subjects: { ...OPENED, ContainerSetDataPacket: ['containerId', 'id', 'value'] },
    settleTicks: 10,
    run: async (driver) => {
        const at = besideFeet(driver, 5);
        await place(driver, at, 'minecraft:brewing_stand');
        await driver.command(`replaceitem block ${at.x} ${at.y} ${at.z} slot.container 4 minecraft:blaze_powder 2`);
        // The stand burns a powder on the tick it next runs, before anyone opens it.
        await driver.wait(5);
        driver.record();
        await clickBlock(driver, at);
        await driver.until(() => driver.world.getOpenContainer() !== undefined, 'the brewing stand never opened');
        await driver.wait(5);
        await closeScreen(driver);
        await driver.command(`setblock ${at.x} ${at.y} ${at.z} minecraft:air`);
    }
};

/** Sends a crafter slot toggle, as a retail client does when its player clicks an empty slot of the grid. */
const toggleCrafterSlot = async (
    driver: ExchangeDriver,
    at: BlockAt,
    slot: number,
    disabled: boolean
): Promise<void> => {
    const toggle = new PlayerToggleCrafterSlotRequestPacket();
    toggle.posX = at.x;
    toggle.posY = at.y;
    toggle.posZ = at.z;
    toggle.slotIndex = slot;
    toggle.isDisabled = disabled;
    await driver.client.getSession().send(toggle);
};

/**
 * A crafter's slot turned off and on again: what the server answers each toggle with. Only the
 * crafter's `disabled_slots` tag is compared: the rest of the compound names where this run's spawn
 * put the crafter, and the pinned servers send a crafter's update with fewer tags than its save.
 * @bdsSee toggle-crafter-slot
 */
const toggleCrafterSlots: ExchangeScenario = {
    id: 'toggle-crafter-slot',
    description: 'A player opens a crafter, turns its middle slot off and then on again.',
    subjects: {
        ...OPENED,
        BlockActorDataPacket: ['actorDataTags.children.disabled_slots'],
        ContainerSetDataPacket: ['containerId', 'id', 'value']
    },
    settleTicks: 10,
    run: async (driver) => {
        const at = besideFeet(driver, 3);
        await place(driver, at, 'minecraft:crafter');
        // A server refuses a click on a block it placed in the same moment.
        await driver.wait(20);
        driver.record();
        await clickBlock(driver, at);
        await driver.until(() => driver.world.getOpenContainer() !== undefined, 'the crafter never opened');
        await driver.wait(5);
        await toggleCrafterSlot(driver, at, 4, true);
        await driver.wait(5);
        await toggleCrafterSlot(driver, at, 4, false);
        await driver.wait(5);
        await closeScreen(driver);
        await driver.command(`setblock ${at.x} ${at.y} ${at.z} minecraft:air`);
    }
};

/** Bedrock's id for the Speed status effect, which a beacon on a one-level pyramid offers. */
const SPEED = 1;

/** The `Container Name`s a beacon payment names: the hotbar the ingot comes from and the beacon's payment slot. */
const HOTBAR_CONTAINER = ContainerUiId.HOTBAR;
const BEACON_PAYMENT_CONTAINER = ContainerUiId.BEACON_PAYMENT_CONTAINER;

/**
 * The slot a beacon's screen numbers its payment by, which a client names when it puts the payment
 * in and when it spends it.
 */
const BEACON_PAYMENT_SLOT = 27;

/** Sends one item stack request, as a retail client does for each move on a screen. */
const stackRequest = async (driver: ExchangeDriver, request: ItemStackRequest): Promise<void> => {
    const packet = new ItemStackRequestPacket();
    packet.requests = [request];
    await driver.client.getSession().send(packet);
};

/**
 * A beacon paid for: a player puts an iron ingot in a beacon on a pyramid of iron blocks and
 * chooses Speed with it, first spending nothing, then consuming the ingot as a craft's input, then
 * destroying it. What is compared is the server's answer to each request: whether it was taken,
 * and which containers and slots it names and how many each holds, but not the stack ids, which
 * each server hands out its own way.
 */
const beaconPayment: ExchangeScenario = {
    id: 'beacon-payment',
    description: 'A player puts an iron ingot in a beacon on an iron pyramid and pays for Speed with it three ways.',
    subjects: {
        // The open without its window id, which counts the screens every scenario before this one opened.
        ContainerOpenPacket: ['containerType', 'containerEntityId'],
        ItemStackResponsePacket: [
            'responses.length',
            'responses.0.result',
            'responses.0.requestId',
            'responses.0.containers.length',
            'responses.0.containers.0.container.containerId',
            'responses.0.containers.0.slots.length',
            'responses.0.containers.0.slots.0.slot',
            'responses.0.containers.0.slots.0.count',
            'responses.0.containers.1.container.containerId',
            'responses.0.containers.1.slots.length',
            'responses.0.containers.1.slots.0.slot',
            'responses.0.containers.1.slots.0.count'
        ]
    },
    settleTicks: 10,
    run: async (driver) => {
        const base = besideFeet(driver, 3);
        const at = { x: base.x, y: base.y + 1, z: base.z };
        await driver.command(`clear ${driver.name}`);
        await driver.command(
            `fill ${base.x - 1} ${base.y} ${base.z - 1} ${base.x + 1} ${base.y} ${base.z + 1} minecraft:iron_block`
        );
        await place(driver, at, 'minecraft:beacon');
        // A beacon counts its pyramid every 80 ticks and offers no effect before it has, and a
        // server refuses a click on a block it placed in the same moment.
        await driver.wait(100);
        driver.record();
        await clickBlock(driver, at);
        await driver.until(() => driver.world.getOpenContainer() !== undefined, 'the beacon never opened');
        // Given once the screen is open, so the click that opens it is made with an empty hand.
        await driver.command(`give ${driver.name} minecraft:iron_ingot 1`);
        await driver.until(
            () => (driver.world.inventory(0)[0]?.stackSize ?? 0) > 0,
            'the iron ingot never reached the hotbar'
        );
        await driver.wait(5);

        // The id the server gave the ingot once it is in the payment slot, which the step that
        // spends it has to name.
        let paymentId = 0;
        const listen = ({ packet }: DecodedPacket): void => {
            if (!(packet instanceof ItemStackResponsePacket)) return;
            const slot = packet.responses
                .flatMap(({ containers }) => containers)
                .find(({ container }) => container.containerId === BEACON_PAYMENT_CONTAINER)?.slots[0];
            if (slot !== undefined) paymentId = slot.itemStackId;
        };
        driver.client.on('packet', listen);

        await stackRequest(driver, {
            requestId: -1,
            actions: [
                {
                    type: ItemStackRequestActionType.PLACE,
                    count: 1,
                    source: {
                        container: { containerId: HOTBAR_CONTAINER, dynamicId: null },
                        slotId: 0,
                        stackNetId: driver.world.inventory(0)[0]?.stackNetId ?? 0
                    },
                    destination: {
                        container: { containerId: BEACON_PAYMENT_CONTAINER, dynamicId: null },
                        slotId: BEACON_PAYMENT_SLOT,
                        stackNetId: 0
                    }
                }
            ],
            filterStrings: [],
            filterStringCause: 0
        });
        await driver.until(() => paymentId !== 0, 'the payment slot was never answered');
        // The payment slot, under the id the server gave the ingot.
        const payment = {
            container: { containerId: BEACON_PAYMENT_CONTAINER, dynamicId: null },
            slotId: BEACON_PAYMENT_SLOT,
            stackNetId: paymentId
        };
        const choose = { type: ItemStackRequestActionType.BEACON_PAYMENT, primaryEffect: SPEED, secondaryEffect: 0 };
        // The choice with nothing spent, the choice with the payment consumed as a craft's input
        // is, and the choice with the payment destroyed. The pinned servers refuse the first two
        // and take the third, which spends the ingot.
        const requests = [
            [choose],
            [choose, { type: ItemStackRequestActionType.CRAFTING_CONSUME_INPUT, count: 1, source: payment }],
            [choose, { type: ItemStackRequestActionType.DESTROY, count: 1, source: payment }]
        ];
        for (const [index, actions] of requests.entries()) {
            await stackRequest(driver, { requestId: -3 - 2 * index, actions, filterStrings: [], filterStringCause: 0 });
            await driver.wait(5);
        }
        driver.client.off('packet', listen);
        await closeScreen(driver);
        await driver.command(
            `fill ${base.x - 1} ${base.y} ${base.z - 1} ${base.x + 1} ${base.y + 1} ${base.z + 1} minecraft:air`
        );
        await driver.command(`effect ${driver.name} clear`);
        await driver.command(`clear ${driver.name}`);
    }
};

/**
 * What a slot move's answer is compared by: whether it was taken, and which containers and slots
 * it names and how many each holds, but not the stack ids, which each server hands out its own way.
 */
const MOVE_ANSWER = {
    ItemStackResponsePacket: [
        'responses.length',
        'responses.0.result',
        'responses.0.requestId',
        'responses.0.containers.length',
        'responses.0.containers.0.container.containerId',
        'responses.0.containers.0.slots.0.slot',
        'responses.0.containers.0.slots.0.count',
        'responses.0.containers.1.container.containerId',
        'responses.0.containers.1.slots.0.slot',
        'responses.0.containers.1.slots.0.count'
    ]
} as const;

/** One stack a slot move scenario puts from the hotbar into a slot, by the name the request gives it. */
interface SlotMove {
    readonly item: string;
    readonly count: number;
    readonly container: ContainerUiId;
    readonly slot: number;
}

/**
 * Puts each move's stack in a hotbar slot of its own, the first in slot 0, and waits until the
 * client is shown every one.
 */
const giveMoves = async (driver: ExchangeDriver, moves: readonly SlotMove[]): Promise<void> => {
    for (const [slot, { item, count }] of moves.entries()) {
        await driver.command(`replaceitem entity ${driver.name} slot.hotbar ${slot} ${item} ${count}`);
        await driver.until(
            () => driver.world.inventory(0)[slot]?.stackSize === count,
            `${item} never reached hotbar slot ${slot}`
        );
    }
};

/**
 * Sends each move as a request of its own, from the hotbar slot `giveMoves` put its stack in, as a
 * retail client sends a stack put down on a screen's slot.
 */
const sendMoves = async (driver: ExchangeDriver, moves: readonly SlotMove[]): Promise<void> => {
    for (const [slot, move] of moves.entries()) {
        await stackRequest(driver, {
            requestId: -1 - 2 * slot,
            actions: [
                {
                    type: ItemStackRequestActionType.PLACE,
                    count: move.count,
                    source: {
                        container: { containerId: HOTBAR_CONTAINER, dynamicId: null },
                        slotId: slot,
                        stackNetId: driver.world.inventory(0)[slot]?.stackNetId ?? 0
                    },
                    destination: {
                        container: { containerId: move.container, dynamicId: null },
                        slotId: move.slot,
                        stackNetId: 0
                    }
                }
            ],
            filterStrings: [],
            filterStringCause: 0
        });
        await driver.wait(5);
    }
};

/** What a slot move scenario does on a screen before its moves, and the answers to it it compares. */
interface PreparedScreen {
    run(driver: ExchangeDriver, at: BlockAt): Promise<void>;
    readonly subjects: ExchangeScenario['subjects'];
    keeps?: ExchangeScenario['keeps'];
}

/**
 * A scenario that opens a block's screen and puts stacks into its slots that take only some
 * items: each move is a request of its own, the ones the slot should refuse first and one it
 * takes last. The open is compared without its window id, which counts the screens every scenario
 * before it opened.
 * @param id - The scenario's id.
 * @param description - What it does.
 * @param block - The block whose screen opens.
 * @param moves - The moves, in the order they are sent.
 * @param prepared - What to do once the screen is open, before the stacks are given, and the
 * packets it is answered with that the scenario compares too.
 */
const slotMoves = (
    id: string,
    description: string,
    block: string,
    moves: readonly SlotMove[],
    prepared?: PreparedScreen
): ExchangeScenario => ({
    id,
    description,
    subjects: { ContainerOpenPacket: ['containerType'], ...MOVE_ANSWER, ...prepared?.subjects },
    ...(prepared?.keeps === undefined ? {} : { keeps: prepared.keeps }),
    settleTicks: 10,
    run: async (driver) => {
        const at = besideFeet(driver, 3);
        await driver.command(`clear ${driver.name}`);
        await place(driver, at, block);
        // A server refuses a click on a block it placed in the same moment.
        await driver.wait(20);
        driver.record();
        await clickBlock(driver, at);
        await driver.until(() => driver.world.getOpenContainer() !== undefined, `the ${block} never opened`);
        await prepared?.run(driver, at);
        // Given once the screen is open, so the click that opens it is made with an empty hand.
        await giveMoves(driver, moves);
        await driver.wait(5);
        await sendMoves(driver, moves);
        await closeScreen(driver);
        await driver.command(`setblock ${at.x} ${at.y} ${at.z} minecraft:air`);
        await driver.command(`clear ${driver.name}`);
    }
});

/** A move of `count` of `item` into a slot, as a scenario lists it. */
const move = (item: string, count: number, container: ContainerUiId, slot: number): SlotMove => ({
    item,
    count,
    container,
    slot
});

/** The slots a furnace's screen numbers its fuel and its result by, each under a container of its own. */
const FURNACE_FUEL_SLOT = 1;
const FURNACE_RESULT_SLOT = 2;

/**
 * A furnace's result and fuel slots: a stone into the result, a stone into the fuel, which does
 * not burn, then coal, which does.
 */
const furnaceFuelSlot = slotMoves(
    'furnace-fuel-slot',
    "A player puts a stone into a furnace's result slot and into its fuel slot, then coal into its fuel slot.",
    'minecraft:furnace',
    [
        move('minecraft:stone', 1, ContainerUiId.FURNACE_RESULT_CONTAINER, FURNACE_RESULT_SLOT),
        move('minecraft:stone', 1, ContainerUiId.FURNACE_FUEL_CONTAINER, FURNACE_FUEL_SLOT),
        move('minecraft:coal', 1, ContainerUiId.FURNACE_FUEL_CONTAINER, FURNACE_FUEL_SLOT)
    ]
);

/** A stone put into the result slot of a cooking station other than the furnace. */
const cookingResultSlot = (id: string, block: string, name: string): ExchangeScenario =>
    slotMoves(id, `A player puts a stone into a ${name}'s result slot.`, block, [
        move('minecraft:stone', 1, ContainerUiId.FURNACE_RESULT_CONTAINER, FURNACE_RESULT_SLOT)
    ]);

const blastFurnaceResultSlot = cookingResultSlot(
    'blast-furnace-result-slot',
    'minecraft:blast_furnace',
    'blast furnace'
);
const smokerResultSlot = cookingResultSlot('smoker-result-slot', 'minecraft:smoker', 'smoker');

/** A furnace's fuel slot and the empty bucket a lava bucket leaves there: two at once, then one. */
const furnaceFuelBucket = slotMoves(
    'furnace-fuel-bucket',
    "A player puts two empty buckets, then one, into a furnace's fuel slot.",
    'minecraft:furnace',
    [
        move('minecraft:bucket', 2, ContainerUiId.FURNACE_FUEL_CONTAINER, FURNACE_FUEL_SLOT),
        move('minecraft:bucket', 1, ContainerUiId.FURNACE_FUEL_CONTAINER, FURNACE_FUEL_SLOT)
    ]
);

/** A beacon's payment slot: a stone, two iron ingots at once, and one iron ingot. */
const beaconPaymentSlot = slotMoves(
    'beacon-payment-slot',
    "A player puts a stone, two iron ingots and one iron ingot into a beacon's payment slot.",
    'minecraft:beacon',
    [
        move('minecraft:stone', 1, BEACON_PAYMENT_CONTAINER, BEACON_PAYMENT_SLOT),
        move('minecraft:iron_ingot', 2, BEACON_PAYMENT_CONTAINER, BEACON_PAYMENT_SLOT),
        move('minecraft:iron_ingot', 1, BEACON_PAYMENT_CONTAINER, BEACON_PAYMENT_SLOT)
    ]
);

/** The slots an enchanting table's screen numbers its item and its lapis by. */
const ENCHANTING_ITEM_SLOT = 14;
const ENCHANTING_LAPIS_SLOT = 15;

/**
 * An enchanting table's slots: a stone into the lapis slot, two books into the item slot, then
 * lapis and one book.
 */
const enchantingSlots = slotMoves(
    'enchanting-table-slots',
    "A player puts a stone into an enchanting table's lapis slot and two books into its item slot, then lapis and a book.",
    'minecraft:enchanting_table',
    [
        move('minecraft:stone', 1, ContainerUiId.ENCHANTING_MATERIAL_CONTAINER, ENCHANTING_LAPIS_SLOT),
        move('minecraft:book', 2, ContainerUiId.ENCHANTING_INPUT_CONTAINER, ENCHANTING_ITEM_SLOT),
        move('minecraft:lapis_lazuli', 1, ContainerUiId.ENCHANTING_MATERIAL_CONTAINER, ENCHANTING_LAPIS_SLOT),
        move('minecraft:book', 1, ContainerUiId.ENCHANTING_INPUT_CONTAINER, ENCHANTING_ITEM_SLOT)
    ]
);

/** The slots a brewing stand's screen numbers its ingredient, its bottles and its fuel by. */
const BREWING_INGREDIENT_SLOT = 0;
const BREWING_FUEL_SLOT = 4;

/**
 * A brewing stand's slots: a stone into a bottle slot and into the fuel slot and a glass bottle
 * into a bottle slot, then a potion into the first bottle slot and into the last, blaze powder
 * into the fuel slot and a stone into the ingredient slot. The client numbers the ingredient 0,
 * the bottles 1 to 3 and the fuel 4.
 */
const brewingStandSlots = slotMoves(
    'brewing-stand-slots',
    "A player puts stones, potions, a glass bottle and blaze powder into a brewing stand's slots.",
    'minecraft:brewing_stand',
    [
        move('minecraft:stone', 1, ContainerUiId.BREWING_STAND_RESULT_CONTAINER, 1),
        move('minecraft:stone', 1, ContainerUiId.BREWING_STAND_FUEL_CONTAINER, BREWING_FUEL_SLOT),
        move('minecraft:glass_bottle', 1, ContainerUiId.BREWING_STAND_RESULT_CONTAINER, 2),
        move('minecraft:potion', 1, ContainerUiId.BREWING_STAND_RESULT_CONTAINER, 1),
        move('minecraft:potion', 1, ContainerUiId.BREWING_STAND_RESULT_CONTAINER, 3),
        move('minecraft:blaze_powder', 1, ContainerUiId.BREWING_STAND_FUEL_CONTAINER, BREWING_FUEL_SLOT),
        move('minecraft:stone', 1, ContainerUiId.BREWING_STAND_INPUT_CONTAINER, BREWING_INGREDIENT_SLOT)
    ]
);

/** A shulker box's slots: another shulker box, then a stone. */
const shulkerBoxSlots = slotMoves(
    'shulker-box-slots',
    'A player puts a shulker box into a shulker box, then a stone.',
    'minecraft:undyed_shulker_box',
    [
        move('minecraft:undyed_shulker_box', 1, ContainerUiId.SHULKER_BOX_CONTAINER, 0),
        move('minecraft:stone', 1, ContainerUiId.SHULKER_BOX_CONTAINER, 1)
    ]
);

/** Whether the crafter scenario has kept the update that turned its slot off, which its `keeps` reads. */
let crafterTurnedOff = false;

/** The crafter slot the crafter scenario turns off, its middle one. */
const CRAFTER_OFF_SLOT = 4;

/**
 * A crafter's slots: a stone into the middle slot its player turned off, then into its first. A
 * crafter's screen names its slots under `LEVEL_ENTITY_CONTAINER`.
 */
const crafterSlots = slotMoves(
    'crafter-disabled-slot',
    'A player turns off the middle slot of a crafter and puts a stone into it, then into its first slot.',
    'minecraft:crafter',
    [
        move('minecraft:stone', 1, ContainerUiId.LEVEL_ENTITY_CONTAINER, CRAFTER_OFF_SLOT),
        move('minecraft:stone', 1, ContainerUiId.LEVEL_ENTITY_CONTAINER, 0)
    ],
    {
        run: async (driver, at) => {
            crafterTurnedOff = false;
            await toggleCrafterSlot(driver, at, CRAFTER_OFF_SLOT, true);
            await driver.wait(5);
        },
        // The crafter's update that turns the slot off, which shows the slot was off when the stone
        // came. Only the first: what a server sends the crafter after the stones go in is not what
        // the scenario is about.
        subjects: { BlockActorDataPacket: ['actorDataTags.children.disabled_slots'] },
        keeps: (exchanged) => {
            if (exchanged.name !== 'BlockActorDataPacket') return true;
            if (crafterTurnedOff) return false;
            crafterTurnedOff = true;
            return true;
        }
    }
);

/** The armor slot a player's head wears. */
const HEAD_SLOT = 0;

/**
 * A player's head slot, with its inventory open: a stone, a chestplate, then a helmet. Each is a
 * request of its own, as {@link slotMoves} sends them.
 */
const armorSlots: ExchangeScenario = {
    id: 'armor-slots',
    description: "A player opens its inventory and puts a stone, a chestplate and a helmet into its head's armor slot.",
    subjects: MOVE_ANSWER,
    settleTicks: 10,
    run: async (driver) => {
        const moves: readonly SlotMove[] = [
            move('minecraft:stone', 1, ContainerUiId.ARMOR_CONTAINER, HEAD_SLOT),
            move('minecraft:iron_chestplate', 1, ContainerUiId.ARMOR_CONTAINER, HEAD_SLOT),
            move('minecraft:iron_helmet', 1, ContainerUiId.ARMOR_CONTAINER, HEAD_SLOT)
        ];
        await driver.command(`clear ${driver.name}`);
        await giveMoves(driver, moves);
        await driver.wait(5);
        driver.record();
        const open = new InteractPacket();
        open.action = InteractAction.OpenInventory;
        open.target = driver.client.getStartGame()?.runtimeEntityId ?? 0n;
        open.position = new Vector3(0, 0, 0);
        await driver.client.getSession().send(open);
        await driver.wait(5);
        await sendMoves(driver, moves);
        await closeScreen(driver);
        // Taken off by name, as the captured exchange does, so the recorded stream stays what
        // BDS sent. `clear` takes armor off too.
        await driver.command(`replaceitem entity ${driver.name} slot.armor.head 0 minecraft:air`);
        await driver.command(`clear ${driver.name}`);
    }
};

/** The `Action Type` of an entity transaction that interacts with the entity, rather than attacks it. */
const INTERACT_WITH_ENTITY = 0;

/**
 * Clicks an actor with hotbar slot 0, as a retail client does: the `InteractUpdate` its cursor
 * sends on reaching the actor, then the item use transaction. The slot is empty unless `held`
 * says what it holds. The click lands on the actor's chest height, as a position relative to its
 * feet.
 */
const clickActor = async (
    driver: ExchangeDriver,
    runtimeId: bigint,
    held: ItemStackDescriptorData = emptyItemStackDescriptor()
): Promise<void> => {
    const interact = new InteractPacket();
    interact.action = InteractAction.InteractUpdate;
    interact.target = runtimeId;
    interact.position = new Vector3(0, 1.2, -0.3);
    await driver.client.getSession().send(interact);
    await driver.client.getSession().send(
        new InventoryTransactionPacket({
            legacyRequest: { legacyRequestId: 0, legacySlotChanges: [] },
            transactionType: TransactionType.USE_ITEM_ON_ENTITY,
            inventoryActions: [],
            hand: HandSlot.MAINHAND,
            transactionData: {
                kind: 'useItemOnEntity',
                entityRuntimeId: runtimeId,
                actionType: INTERACT_WITH_ENTITY,
                hotbarSlot: 0,
                itemInHand: held,
                playerPosition: playerPosition(driver),
                clickPosition: new Vector3(0, 1.2, -0.3)
            }
        })
    );
};

/** The actor metadata key a villager's job sets, which a client draws its outfit from. */
const VARIANT = 2;

/** The variant a villager is last shown with, so a capture keeps each change of outfit once. */
let shownVariant: unknown;
/** The villager a villager scenario is about, so other mobs' metadata stays out of it. */
let subjectVillager: bigint | undefined;

/** Whether a packet's payload concerns the villager a scenario is about. */
const isSubjectVillager = (payload: unknown): boolean =>
    subjectVillager !== undefined && Reflect.get(Object(payload), 'runtimeEntityId') === subjectVillager;

/** How long a villager scenario waits for its villager to take the job or lie down, in ticks. */
const VILLAGER_TICKS = 2400;

/**
 * Summons a villager with no profession `east` blocks beside the player's feet, on stone, and
 * returns where it stands. The pack's spawn gives a villager a random profession, which
 * `become_unskilled` clears, as Java's summoned villager has none.
 */
const summonVillager = async (driver: ExchangeDriver, east: number): Promise<BlockAt> => {
    const feet = besideFeet(driver, east);
    await support(driver, feet);
    await driver.command(`summon minecraft:villager ${feet.x + 0.5} ${feet.y} ${feet.z + 0.5}`);
    await driver.until(
        () => driver.world.actorsOfType('minecraft:villager_v2').length > 0,
        'the villager never reached the client'
    );
    const [villager] = driver.world.actorsOfType('minecraft:villager_v2');
    await driver.command('event entity @e[family=villager,c=1] minecraft:become_unskilled');
    await driver.wait(5);
    subjectVillager = villager?.runtimeId;
    return feet;
};

/** Takes the scenario's villager away, so a later scenario's bed and mobs are the player's own. */
const removeVillager = async (driver: ExchangeDriver): Promise<void> => {
    await driver.command('kill @e[family=villager]');
    subjectVillager = undefined;
};

/**
 * A villager taking a job: one with no profession, near a bed, claims a lectern put down next to
 * it and is shown in a librarian's outfit. The bed is there because, without one, Bedrock
 * Dedicated Server's villager took no job within the wait. Only that villager's changes of
 * outfit are kept, since every mob around sends `SetActorData` as it moves.
 * @bdsSee take-villager-job
 */
const takeVillagerJob: ExchangeScenario = {
    id: 'take-villager-job',
    description: 'A villager with no profession, near a bed, takes the job of a lectern put down next to it.',
    subjects: {
        SetActorDataPacket: [`metadata.${VARIANT}`]
    },
    keeps: (_packet, payload) => {
        if (!isSubjectVillager(payload)) return false;
        const metadata = Reflect.get(Object(payload), 'metadata');
        const variant = metadata instanceof Metadata ? metadata.getPropertyValue(VARIANT) : undefined;
        if (variant === undefined || variant === null || variant === shownVariant) return false;
        shownVariant = variant;
        return true;
    },
    settleTicks: 20,
    run: async (driver) => {
        shownVariant = undefined;
        // Morning, when both editions' villagers go looking for work.
        await driver.command('time set 3000');
        const bed = await placeBed(driver);
        const feet = await summonVillager(driver, 2);
        await support(driver, { ...feet, x: feet.x + 1 });
        driver.record();
        const lectern = { ...feet, x: feet.x + 1 };
        await place(driver, lectern, 'minecraft:lectern');
        await driver.wait(VILLAGER_TICKS);
        await removeVillager(driver);
        await driver.command(`setblock ${lectern.x} ${lectern.y} ${lectern.z} minecraft:air`);
        await removeBed(driver, bed);
    }
};

/**
 * What a sleeping villager's entity carries about its sleep: the `SLEEPING` flag. Not the bed's
 * position a sleeping player's carries, which Bedrock Dedicated Server never sends for a villager.
 * @bdsSee villager-sleeps-in-bed
 */
const VILLAGER_SLEEP_DATA = [`metadata.flag${ActorFlags.SLEEPING}`] as const;

/** How long a villager scenario waits for its villager to get up once the night is over. */
const WAKE_TICKS = 200;

/** What the villager's entity last said of its sleep. */
let villagerSleepState: Record<string, unknown> = {};

/**
 * A villager going to bed: one two blocks from a bed at dusk walks to it, lies down and gets up
 * in the morning. Only that villager's changes of sleep are kept, a key a packet leaves out
 * saying nothing, as for a sleeping player.
 */
const villagerSleepsInBed: ExchangeScenario = {
    id: 'villager-sleeps-in-bed',
    description: 'A villager two blocks from a bed at dusk walks to it, lies down and gets up in the morning.',
    subjects: {
        SetActorDataPacket: [...VILLAGER_SLEEP_DATA]
    },
    keeps: (exchanged, payload) => {
        if (!isSubjectVillager(payload)) return false;
        const changed = VILLAGER_SLEEP_DATA.filter(
            (field) =>
                exchanged.fields[field] !== undefined &&
                JSON.stringify(exchanged.fields[field]) !== JSON.stringify(villagerSleepState[field])
        );
        for (const field of changed) villagerSleepState = { ...villagerSleepState, [field]: exchanged.fields[field] };
        return changed.length > 0;
    },
    settleTicks: 20,
    run: async (driver) => {
        await driver.command('time set 3000');
        const bed = await placeBed(driver);
        await summonVillager(driver, 2);
        villagerSleepState = { [VILLAGER_SLEEP_DATA[0]]: false };
        driver.record();
        // Past Java's bedtime: the villager schedule rests from 12000.
        await driver.command('time set 13000');
        await driver.wait(VILLAGER_TICKS);
        // Morning, past the schedule's first keyframe of the day at 10, which ends rest.
        await driver.command('time set 1000');
        await driver.wait(WAKE_TICKS);
        await removeVillager(driver);
        await removeBed(driver, bed);
        await driver.command('time set 3000');
    }
};

/** A wandering trader's screen: its offers, and what follows them. */
const openTrade: ExchangeScenario = {
    id: 'open-trade',
    description: 'A player right-clicks a wandering trader.',
    subjects: {
        ...OPENED,
        UpdateTradePacket: ['containerId', 'type', 'traderTier', 'useNewTradeScreen', 'usingEconomyTrade'],
        InventoryContentPacket: ['windowId', 'containerId', 'items.length']
    },
    settleTicks: 10,
    run: async (driver) => {
        // In front of the player, whose input always faces south, close enough to click before
        // it wanders off.
        const feet = besideFeet(driver, 0);
        const at = { x: feet.x + 0.5, y: feet.y, z: feet.z + 2.5 };
        await driver.command(`summon minecraft:wandering_trader ${at.x} ${at.y} ${at.z}`);
        await driver.until(
            () => driver.world.actorsOfType('minecraft:wandering_trader').length > 0,
            'the wandering trader never reached the client'
        );
        const [trader] = driver.world.actorsOfType('minecraft:wandering_trader');
        driver.record();
        await clickActor(driver, trader!.runtimeId);
        await driver.until(() => driver.world.getOpenContainer() !== undefined, "the trader's screen never opened");
        await driver.wait(5);
        await closeScreen(driver);
        // Killed out of the player's reach, so nothing they drop is picked up while the
        // recording settles.
        for (const type of ['wandering_trader', 'trader_llama']) {
            await driver.command(`teleport @e[type=${type}] ${at.x} ${at.y} ${at.z + 64}`);
            await driver.command(`kill @e[type=${type}]`);
        }
    }
};

/**
 * A mob's sounds as it is hurt and killed: the level sound events a server sends for a blow and a
 * death. A snow golem has no call of its own to make in between, and with no mobs about it has
 * nothing to throw at.
 */
const hurtAndKillMob: ExchangeScenario = {
    id: 'hurt-and-kill-mob',
    description: 'A command hurts a snow golem beside the player, then another kills it.',
    subjects: { LevelSoundEventPacket: ['sound', 'entityType', 'isBabyMob', 'disableRelativeVolume'] },
    settleTicks: 20,
    run: async (driver) => {
        const at = besideFeet(driver, 3);
        await driver.command(`summon minecraft:snow_golem ${at.x} ${at.y} ${at.z}`);
        await driver.wait(20);
        driver.record();
        await driver.command('damage @e[type=snow_golem] 1');
        await driver.wait(20);
        await driver.command('damage @e[type=snow_golem] 100');
        await driver.wait(40);
    }
};

/** A death: what the server sends the player who died. */
const death: ExchangeScenario = {
    id: 'death-screen',
    description: 'A player is killed by a command and shown the death screen.',
    subjects: {
        RespawnPacket: ['state', 'runtimeEntityId'],
        DeathInfoPacket: ['cause'],
        SetHealthPacket: ['health']
    },
    settleTicks: 20,
    run: async (driver) => {
        driver.record();
        await driver.command(`kill ${driver.name}`);
        await driver.until(
            () => driver.world.getRespawnState() === PlayerRespawnState.SEARCHING_FOR_SPAWN,
            'the death screen never opened'
        );
    }
};

/** What a respawn exchange compares: the server's `Respawn` states and what brings the player back. */
const RESPAWN_SUBJECTS = {
    RespawnPacket: ['state', 'runtimeEntityId'],
    SetHealthPacket: ['health'],
    PlayStatusPacket: ['status'],
    ChangeDimensionPacket: ['dimension']
} as const;

/**
 * The client's two halves of a respawn from the death screen, recorded from the first: it says it
 * is ready, waits to be told where it comes back, presses the button and waits to be alive.
 */
const respawnFromDeathScreen = async (driver: ExchangeDriver): Promise<void> => {
    // The retail death screen ignores clicks for a moment after it opens.
    await driver.wait(30);
    const runtimeEntityId = driver.client.getStartGame()?.runtimeEntityId ?? 0n;
    driver.record();
    await driver.client.getSession().send(
        new RespawnPacket({
            position: NO_BLOCK,
            state: PlayerRespawnState.CLIENT_READY_TO_SPAWN,
            runtimeEntityId
        })
    );
    await driver.until(
        () => driver.world.getRespawnState() === PlayerRespawnState.READY_TO_SPAWN,
        'the server never said where the player respawns'
    );
    await driver.client.getSession().send(
        new PlayerActionPacket({
            runtimeEntityId,
            action: PlayerActionType.Respawn,
            blockPosition: NO_BLOCK,
            resultPosition: NO_BLOCK,
            blockFace: 0
        })
    );
    await driver.until(() => (driver.world.health() ?? 0) > 0, 'the player never came back to life');
};

/** The respawn that ends a death: the client's two halves and the server's answers. */
const respawn: ExchangeScenario = {
    id: 'respawn',
    description: 'A dead player readies its respawn and presses the button.',
    subjects: RESPAWN_SUBJECTS,
    settleTicks: 20,
    run: respawnFromDeathScreen
};

/**
 * What a sleeper's own entity carries about its sleep: the `SLEEPING` flag, the player flags,
 * which hold the sleep bit, and the bed's position. Not the box the body takes up, which Bedrock
 * Dedicated Server sends in a packet of its own where JSPrismarine sends the whole metadata in
 * one; the box is the server's unit tests' business.
 */
const SLEEPER_DATA = [
    `metadata.flag${ActorFlags.SLEEPING}`,
    `metadata.${ActorDataID.PLAYER_FLAGS}`,
    `metadata.${ActorDataID.BED_POSITION}`
] as const;

/** What the sleeper's entity last said of its sleep, which a `SetActorData` is kept for changing. */
let sleeperState: Record<string, unknown> = {};

/**
 * Whether a `SetActorData` changes what the sleeper's entity says of its sleep. A server may
 * send the whole metadata on any change, as JSPrismarine does, or only what changed, as Bedrock
 * Dedicated Server does, so a key the packet leaves out says nothing.
 */
const changesSleep = (fields: Readonly<Record<string, unknown>>): boolean => {
    const changed = SLEEPER_DATA.filter(
        (field) => fields[field] !== undefined && JSON.stringify(fields[field]) !== JSON.stringify(sleeperState[field])
    );
    for (const field of changed) sleeperState = { ...sleeperState, [field]: fields[field] };
    return changed.length > 0;
};

/** The length of a day, which a night's skip moves the clock to the next whole one of. */
const DAY_TICKS = 24_000;

/** How far a bed's top is above its block, Java's and Bedrock's nine sixteenths. */
const BED_HEIGHT = 0.5625;

/** How long a night's sleep takes to skip it, Java's 100 ticks of deep sleep, with some to spare. */
const NIGHT_SKIP_TICKS = 160;

/**
 * A player alone in the world lies down in a bed at midnight, sleeps until the night skips to
 * morning, and is woken by the skip. The daylight cycle runs for it, since a held clock skips no
 * night.
 */
const sleepThroughNight: ExchangeScenario = {
    id: 'sleep-through-night',
    description: 'A player alone right-clicks a bed at midnight and sleeps until morning.',
    subjects: {
        // Not the runtime id: the player's own, which `keeps` holds to, differs from run to run.
        SetActorDataPacket: [...SLEEPER_DATA],
        AnimatePacket: ['action'],
        SetTimePacket: ['time'],
        SyncWorldClocksPacket: ['data.type', 'data.clocks.0.time'],
        TextPacket: ['type', 'message', 'parameters'],
        LevelEventPacket: ['eventId', 'data'],
        MovePlayerPacket: ['mode'],
        ActorEventPacket: ['event', 'data']
    },
    // Only what concerns the sleeper, among what every entity in view sends, and of the clock
    // only the skip, which lands on a whole day: the resync a server sends every few seconds
    // lands wherever the clock has got to.
    keeps: (exchanged, payload) => {
        switch (exchanged.name) {
            case 'SetActorDataPacket':
                return isOwn(payload) && changesSleep(exchanged.fields);
            case 'AnimatePacket':
                return isOwn(payload);
            case 'SetTimePacket':
                return Number(exchanged.fields['time']) % DAY_TICKS === 0;
            case 'SyncWorldClocksPacket':
                return Number(exchanged.fields['data.clocks.0.time']) % DAY_TICKS === 0;
            default:
                return true;
        }
    },
    settleTicks: 20,
    run: async (driver) => {
        const bed = await placeBed(driver);
        await sleepUntilMorning(driver, bed, () => {
            // Awake, as the player is before the click.
            sleeperState = { [SLEEPER_DATA[0]]: false, [SLEEPER_DATA[1]]: 0 };
            driver.record();
        });
        await removeBed(driver, bed);
        await clearSpawnPoint(driver);
    }
};

/**
 * Lies the player down in `bed` at midnight with the daylight cycle running, as a night's skip
 * needs, and lets it sleep until the skip wakes it. `beforeClick` runs just before the click.
 */
const sleepUntilMorning = async (
    driver: ExchangeDriver,
    { foot, head }: PlacedBed,
    beforeClick: () => void = () => {}
): Promise<void> => {
    await driver.command('gamerule doDaylightCycle true');
    await driver.command('time set 18000');
    await driver.wait(20);
    beforeClick();
    await clickBlock(driver, foot);
    // A retail client draws its player in the bed and reports it there, rather than where it
    // stood. Its input from where it stood reads to a server as getting up: Bedrock
    // Dedicated Server wakes it on the next tick.
    const standing = driver.world.getPosition();
    await driver.wait(2);
    driver.world.setPosition({ x: head.x + 0.5, y: head.y + BED_HEIGHT + EYE_HEIGHT, z: head.z + 0.5 });
    await driver.wait(NIGHT_SKIP_TICKS);
    if (standing !== undefined) driver.world.setPosition(standing);
    await driver.wait(20);
    await driver.command('gamerule doDaylightCycle false');
};

/** A player right-clicks a bed by day, which no server lets it sleep in. */
const bedByDay: ExchangeScenario = {
    id: 'bed-by-day',
    description: 'A player right-clicks a bed at noon.',
    subjects: {
        SetActorDataPacket: [...SLEEPER_DATA],
        TextPacket: ['type', 'message', 'parameters']
    },
    keeps: (exchanged, payload) =>
        exchanged.name !== 'SetActorDataPacket' || (isOwn(payload) && changesSleep(exchanged.fields)),
    settleTicks: 20,
    run: async (driver) => {
        const bed = await placeBed(driver);
        await driver.command('time set noon');
        await driver.wait(20);
        sleeperState = { [SLEEPER_DATA[0]]: false, [SLEEPER_DATA[1]]: 0 };
        driver.record();
        await clickBlock(driver, bed.foot);
        await driver.wait(20);
        await removeBed(driver, bed);
        await clearSpawnPoint(driver);
    }
};

/**
 * A respawn after the player's bed is gone. The player sleeps through a night in a bed raised a
 * block off the ground, which sets its spawn there; the bed is taken away and another put in its place, which the player
 * clicks by day, and that records where it stands beside the bed. That bed is taken away too,
 * and the player dies and respawns. Every pinned server tries the recorded spot first and then
 * falls back to the world spawn, and says so with a `Respawn(SearchingForSpawn)` for each. Without
 * the sleep, or without the click, no spot is recorded, and the loss sends the world spawn alone,
 * as `respawn` does.
 * @bdsSee respawn-at-lost-bed
 */
/**
 * The height the lost bed stands at: a block above the ground, on a stone of its own, so the spot
 * beside it has no floor. The pinned servers record that spot as the scenario needs on a bed at
 * this height; with the bed on the ground, the same steps record none, which is where the player
 * stands after a respawn has put it on the ground
 * ([#4328](https://github.com/JSPrismarine/JSPrismarine/issues/4328)).
 */
const RAISED_BED_Y = WORLD_SPAWN.y + 1;

const respawnAtLostBed: ExchangeScenario = {
    id: 'respawn-at-lost-bed',
    description:
        'A player sleeps in a bed, clicks another in its place by day, that bed is taken away, and the player dies and respawns.',
    subjects: RESPAWN_SUBJECTS,
    settleTicks: 20,
    run: async (driver) => {
        const slept = await placeBed(driver, RAISED_BED_Y);
        await sleepUntilMorning(driver, slept);
        await removeBed(driver, slept);
        await driver.wait(20);
        // Another bed in its place, clicked by day.
        const bed = await placeBed(driver, RAISED_BED_Y);
        await driver.command('time set noon');
        await driver.wait(20);
        await clickBlock(driver, bed.foot);
        await driver.wait(20);
        await removeBed(driver, bed);
        await driver.command(`kill ${driver.name}`);
        await driver.until(
            () => driver.world.getRespawnState() === PlayerRespawnState.SEARCHING_FOR_SPAWN,
            'the death screen never opened'
        );
        await respawnFromDeathScreen(driver);
        await clearSpawnPoint(driver);
    }
};

/** A bed's two halves. */
interface PlacedBed {
    readonly foot: BlockAt;
    readonly head: BlockAt;
}

/**
 * Puts a bed right in front of the player, its foot a block away and facing south, so its head
 * lies a block further on, on stone.
 */
const placeBed = async (driver: ExchangeDriver, y?: number): Promise<PlacedBed> => {
    const front = inFront(driver, 1);
    const foot = y === undefined ? front : { ...front, y };
    const head = { ...foot, z: foot.z + 1 };
    ownRuntimeId = driver.client.getStartGame()?.runtimeEntityId;
    await driver.command(`fill ${foot.x} ${foot.y - 1} ${foot.z} ${head.x} ${head.y - 1} ${head.z} minecraft:stone`);
    // Room for both halves: an earlier scenario's support may stand where the bed goes, such as
    // a bed's stone after a respawn has stood the player a block lower.
    await driver.command(`fill ${foot.x} ${foot.y} ${foot.z} ${head.x} ${head.y} ${head.z} minecraft:air`);
    // Placed from the hand, the way a player does, since that is what builds both halves:
    // Bedrock Dedicated Server's `setblock` and `fill` place one half and refuse the other.
    await driver.command(`replaceitem entity ${driver.name} slot.hotbar 0 minecraft:bed 1`);
    await driver.until(() => (driver.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the bed never reached the hand');
    const item = driver.world.inventory(0)[0];
    // What each half's place held before, which an earlier scenario may have set.
    const before = [foot, head].map((at) => driver.world.blockAt(at.x, at.y, at.z));
    await clickBlock(driver, { ...foot, y: foot.y - 1 }, TOP, item);
    await driver.until(
        () => [foot, head].every((at, index) => driver.world.blockAt(at.x, at.y, at.z) !== before[index]),
        'the bed never stood'
    );
    return { foot, head };
};

/** Takes a bed away again, and anything left of it in the hand. */
const removeBed = async (driver: ExchangeDriver, { foot, head }: PlacedBed): Promise<void> => {
    await driver.command(`fill ${foot.x} ${foot.y} ${foot.z} ${head.x} ${head.y} ${head.z} minecraft:air`);
    await driver.command(`replaceitem entity ${driver.name} slot.hotbar 0 minecraft:air`);
};

/**
 * Clears the spawn point a bed gave the player, which a death would otherwise try first.
 * `clearspawnpoint` tells the client nothing, so the point is first moved to the world spawn,
 * which the client is told, and then cleared.
 */
const clearSpawnPoint = async (driver: ExchangeDriver): Promise<void> => {
    await driver.command(`spawnpoint ${driver.name} ${WORLD_SPAWN.x} ${WORLD_SPAWN.y} ${WORLD_SPAWN.z}`);
    await driver.command(`clearspawnpoint ${driver.name}`);
};

/** The player's own runtime id while a bed scenario runs, which its `keeps` reads. */
let ownRuntimeId: bigint | undefined;

/** Whether a packet's payload concerns the player's own entity. */
const isOwn = (payload: unknown): boolean =>
    typeof payload === 'object' &&
    payload !== null &&
    'runtimeEntityId' in payload &&
    payload.runtimeEntityId === ownRuntimeId;

/** A change of dimension, by a command, until the loading screen closes. */
const toTheNether: ExchangeScenario = {
    id: 'change-dimension',
    description: 'A command teleports a player into the Nether.',
    // Not `NetworkChunkPublisherUpdate`: a server sends one each tick until the chunks are in,
    // so how many a capture holds depends on how fast that server and its host were.
    subjects: {
        ChangeDimensionPacket: ['dimension', 'respawn'],
        StopSoundPacket: ['stopAllSounds'],
        PlayerActionPacket: ['action'],
        PlayStatusPacket: ['status']
    },
    settleTicks: 20,
    run: async (driver) => {
        driver.record();
        await driver.command(`execute in nether run tp ${driver.name} 0 100 0`);
        await driver.until(
            () => driver.world.getDimension() === NETHER && driver.client.getDimensionChange().getPending() === null,
            'the change into the Nether never finished'
        );
    }
};

/**
 * The console lines a world gets before the client joins, on BDS and JSPrismarine alike, so every
 * run starts from the same spawn and nothing moves on its own: the spawn at the flat world's
 * surface, no spread around it, no day, no weather and no mobs.
 */
export const EXCHANGE_SETUP: readonly string[] = [
    'gamerule doDaylightCycle false',
    'gamerule doWeatherCycle false',
    'gamerule domobspawning false',
    'gamerule spawnradius 0',
    `setworldspawn ${WORLD_SPAWN.x} ${WORLD_SPAWN.y} ${WORLD_SPAWN.z}`
];

/** The attribute Speed and Slowness change. */
const MOVEMENT = AttributeIds.Movement;

/** Whether a packet's payload lists the `minecraft:movement` attribute. */
const listsMovement = (payload: unknown): boolean =>
    typeof payload === 'object' &&
    payload !== null &&
    'attributes' in payload &&
    Array.isArray(payload.attributes) &&
    payload.attributes.some((attribute: unknown) => attribute instanceof Attribute && attribute.getName() === MOVEMENT);

/** The Bedrock type of a firework rocket in flight. */
const FIREWORKS_ROCKET = 'minecraft:fireworks_rocket';

/**
 * A firework rocket used on the top of a block: the rocket's actor, the launch, and the explosion
 * that ends its flight. Actor metadata 16 is the rocket's item tag, which the client reads the
 * explosions it draws from, 17 the offset it draws the rocket at, and 18 the entity it is attached
 * to, which a rocket launched from a block has none of. A given rocket flies one stage and carries
 * no stars, so the explosion is the event alone.
 */
const launchFirework: ExchangeScenario = {
    id: 'launch-firework',
    description: 'A player uses a firework rocket on the block in front of it, and the rocket climbs and explodes.',
    subjects: {
        AddActorPacket: ['type', 'metadata.16', 'metadata.17', 'metadata.18'],
        LevelSoundEventPacket: ['sound', 'entityType', 'extraData', 'isBabyMob', 'disableRelativeVolume'],
        ActorEventPacket: ['event', 'data'],
        RemoveActorPacket: []
    },
    settleTicks: 20,
    run: async (driver) => {
        const at = inFront(driver);
        await support(driver, at);
        await driver.command(`give ${driver.name} minecraft:firework_rocket 1`);
        await driver.until(() => (driver.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the rocket was never given');
        await driver.wait(20);
        const rockets = () => driver.world.actorsOfType(FIREWORKS_ROCKET).length;
        driver.record();
        await clickBlock(driver, { x: at.x, y: at.y - 1, z: at.z }, TOP, driver.world.inventory(0)[0]);
        await driver.until(() => rockets() > 0, 'the rocket never launched');
        await driver.until(() => rockets() === 0, 'the rocket never exploded');
        await driver.command(`setblock ${at.x} ${at.y - 1} ${at.z} minecraft:air`);
    }
};

/**
 * A player is given Speed II, then Slowness III, and each is taken away again, one at a time. A
 * server that clears both at once in one tick may send the two changes in one packet.
 */
const speedAndSlowness: ExchangeScenario = {
    id: 'speed-and-slowness',
    description: 'A player is given Speed and Slowness, and each is cleared.',
    subjects: {
        UpdateAttributesPacket: [
            'attributes.length',
            'attributes.0.name',
            'attributes.0.value',
            'attributes.0.default',
            'attributes.0.modifiers'
        ]
    },
    // Of the player's own attributes, only its movement: hunger and the rest may change on their
    // own while the scenario runs.
    keeps: (_exchanged, payload) => isOwn(payload) && listsMovement(payload),
    settleTicks: 20,
    run: async (driver) => {
        ownRuntimeId = driver.client.getStartGame()?.runtimeEntityId;
        driver.record();
        await driver.command(`effect ${driver.name} speed 30 1`);
        await driver.wait(20);
        await driver.command(`effect ${driver.name} slowness 30 2`);
        await driver.wait(20);
        await driver.command(`effect ${driver.name} clear speed`);
        await driver.wait(20);
        await driver.command(`effect ${driver.name} clear slowness`);
    }
};

/** The cauldron the bottle scenario fills, and the state it last kept there, which its `keeps` reads. */
let cauldronAt: BlockAt | undefined;
let cauldronState: unknown;

/**
 * Whether a packet is a block update that changes the cauldron the bottle scenario fills. A
 * Bedrock Dedicated Server sends each change several times over, and the scenario is about the
 * levels, so a repeat of the state last kept is left out.
 */
const changesCauldron = (exchanged: ExchangedPacket, payload: unknown): boolean => {
    if (cauldronAt === undefined || typeof payload !== 'object' || payload === null) return false;
    if (!('x' in payload && 'y' in payload && 'z' in payload)) return false;
    if (payload.x !== cauldronAt.x || payload.y !== cauldronAt.y || payload.z !== cauldronAt.z) return false;
    const state = exchanged.fields['blockRuntimeId'];
    if (state === cauldronState) return false;
    cauldronState = state;
    return true;
};

/**
 * Three water bottles poured into an empty cauldron, one at a time: the `fill_level` each bottle
 * leaves, by the hashed runtime id of the cauldron's state, which both servers hash alike.
 */
const fillCauldronFromBottles: ExchangeScenario = {
    id: 'fill-cauldron-from-bottles',
    description: 'A player pours three water bottles into an empty cauldron, one at a time.',
    subjects: { UpdateBlockPacket: ['blockRuntimeId', 'layer'] },
    keeps: changesCauldron,
    settleTicks: 10,
    run: async (driver) => {
        const at = inFront(driver);
        cauldronAt = at;
        cauldronState = undefined;
        await support(driver, at);
        await place(driver, at, 'minecraft:cauldron');
        await driver.wait(20);
        driver.record();
        for (let bottle = 1; bottle <= 3; bottle++) {
            // Emptied first, so the wait below cannot mistake the last pour's glass bottle for a
            // new water bottle.
            await driver.command(`replaceitem entity ${driver.name} slot.hotbar 0 minecraft:air`);
            await driver.until(() => (driver.world.inventory(0)[0]?.stackSize ?? 0) === 0, 'the hand never emptied');
            await driver.command(`replaceitem entity ${driver.name} slot.hotbar 0 minecraft:potion 1`);
            await driver.until(
                () => (driver.world.inventory(0)[0]?.stackSize ?? 0) > 0,
                'the water bottle was never given'
            );
            const before = driver.world.blockAt(at.x, at.y, at.z);
            await clickBlock(driver, at, TOP, driver.world.inventory(0)[0]);
            await driver.until(
                () => driver.world.blockAt(at.x, at.y, at.z) !== before,
                `bottle ${bottle} never poured`
            );
            await driver.wait(10);
        }
        await driver.command(`setblock ${at.x} ${at.y} ${at.z} minecraft:air`);
        await driver.command(`replaceitem entity ${driver.name} slot.hotbar 0 minecraft:air`);
    }
};

/** The vehicle a riding scenario is about, and the rider, so other actors' packets stay out of it. */
let ridden: { readonly vehicle: bigint; readonly rider: bigint } | undefined;

/** Whether a packet's payload concerns the vehicle or the rider of a riding scenario. */
const concernsRide = (payload: unknown): boolean => {
    const runtimeId = Reflect.get(Object(payload), 'runtimeEntityId');
    return ridden !== undefined && (runtimeId === ridden.vehicle || runtimeId === ridden.rider);
};

/** The actor data key of where a rider sits relative to its vehicle, which the docs leave unnamed. */
const SEAT_OFFSET = ActorDataID.RESERVED_056;

/**
 * What a mount and a dismount change on the rider and the vehicle: the link between them, the
 * `RIDING` and `WASD_CONTROLLED` flags, the seat's offset and its hold on the rider's rotation.
 * The links' actor ids are left out, since a server picks them. Bedrock Dedicated Server sets
 * neither flag on either actor: it sends the rider's seat before the link, only the seat values
 * that changed since the rider's last ride, and leaves them as they are on the dismount.
 * @bdsSee ride-boat
 * @bdsSee ride-minecart
 * @bdsSee ride-pig
 */
const RIDE_SUBJECTS = {
    SetActorLinkPacket: ['link.type', 'link.immediate', 'link.passengerInitiated', 'link.vehicleAngularVelocity'],
    SetActorDataPacket: [
        `metadata.flag${ActorFlags.RIDING}`,
        `metadata.flag${ActorFlags.WASD_CONTROLLED}`,
        `metadata.${SEAT_OFFSET}`,
        `metadata.${ActorDataID.SEAT_LOCK_PASSENGER_ROTATION}`,
        `metadata.${ActorDataID.SEAT_LOCK_PASSENGER_ROTATION_DEGREES}`,
        `metadata.${ActorDataID.SEAT_ROTATION_OFFSET}`,
        `metadata.${ActorDataID.SEAT_ROTATION_OFFSET_DEGREES}`
    ]
} as const;

/**
 * What an actor says of a ride before it is in one: no flags, and a seat that holds nothing. A
 * `SetActorData` that repeats these is about something else, such as a boat starting to move.
 */
const NOT_RIDING: Readonly<Record<string, unknown>> = {
    [`metadata.flag${ActorFlags.RIDING}`]: false,
    [`metadata.flag${ActorFlags.WASD_CONTROLLED}`]: false,
    [`metadata.${ActorDataID.SEAT_LOCK_PASSENGER_ROTATION}`]: 0,
    [`metadata.${ActorDataID.SEAT_LOCK_PASSENGER_ROTATION_DEGREES}`]: 0,
    [`metadata.${ActorDataID.SEAT_ROTATION_OFFSET}`]: 0,
    [`metadata.${ActorDataID.SEAT_ROTATION_OFFSET_DEGREES}`]: 0
};

/** What the rider and the vehicle last said about the ride, by runtime id and field. */
let rideState = new Map<bigint, Readonly<Record<string, unknown>>>();

/** Whether the last link a riding scenario was sent joins the two, rather than parts them. */
let linked = false;

/** The `Type` of a link that parts a rider from its vehicle. */
const UNLINKED = 0;

/**
 * Keeps every link, and a `SetActorData` of the rider or the vehicle that changes what it says of
 * the ride. Every mob around sends `SetActorData` as it moves, and a key a packet leaves out says
 * nothing, as for a sleeping player.
 */
const keepsRide = (exchanged: ExchangedPacket, payload: unknown): boolean => {
    if (exchanged.name === 'SetActorLinkPacket') {
        linked = exchanged.fields['link.type'] !== UNLINKED;
        return true;
    }
    if (!concernsRide(payload)) return false;
    const runtimeId = BigInt(Reflect.get(Object(payload), 'runtimeEntityId'));
    const before = rideState.get(runtimeId) ?? NOT_RIDING;
    const changed = Object.entries(exchanged.fields).filter(
        ([field, value]) => value !== undefined && JSON.stringify(value) !== JSON.stringify(before[field])
    );
    if (changed.length === 0) return false;
    rideState.set(runtimeId, { ...before, ...Object.fromEntries(changed) });
    return true;
};

/** How long a riding scenario sits in the seat before it gets off, in ticks. */
const RIDE_TICKS = 20;

/** Gets off the vehicle, as a client whose player presses sneak does. */
const leaveVehicle = async (driver: ExchangeDriver, vehicle: bigint): Promise<void> => {
    const leave = new InteractPacket();
    leave.action = InteractAction.StopRiding;
    leave.target = vehicle;
    leave.position = new Vector3(0, 0, 0);
    await driver.client.getSession().send(leave);
};

/** Summons `type` on the block `at`, and returns its runtime id once the client has been shown it. */
const summonVehicle = async (driver: ExchangeDriver, type: string, at: BlockAt): Promise<bigint> => {
    await driver.command(`summon ${type} ${at.x + 0.5} ${at.y} ${at.z + 0.5}`);
    await driver.until(() => driver.world.actorsOfType(type).length > 0, `the ${type} never reached the client`);
    const [vehicle] = driver.world.actorsOfType(type);
    if (vehicle === undefined) {
        throw new ClientErrors.ExchangeNeverHappened({ what: `the ${type} never reached the client`, ticks: '0' });
    }
    return vehicle.runtimeId;
};

/**
 * Mounts the vehicle with a click of the empty hand, sits for {@link RIDE_TICKS}, and gets off.
 * The recording starts at the click, so it holds the mount and the dismount.
 */
const rideAndLeave = async (driver: ExchangeDriver, vehicle: bigint): Promise<void> => {
    const rider = driver.client.getStartGame()?.runtimeEntityId ?? 0n;
    ridden = { vehicle, rider };
    rideState = new Map();
    linked = false;
    await driver.wait(10);
    driver.record();
    await clickActor(driver, vehicle);
    await driver.until(() => linked, 'the player never sat down');
    await driver.wait(RIDE_TICKS);
    await leaveVehicle(driver, vehicle);
    await driver.until(() => !linked, 'the player never got off');
};

/** A player gets into an oak boat on the ground in front of it, sits a second and gets out. */
const rideBoat: ExchangeScenario = {
    id: 'ride-boat',
    description: 'A player gets into an oak boat on the ground, sits a second and gets out.',
    subjects: RIDE_SUBJECTS,
    keeps: keepsRide,
    rejoins: true,
    settleTicks: 10,
    run: async (driver) => {
        const at = inFront(driver);
        await support(driver, at);
        const boat = await summonVehicle(driver, 'minecraft:boat', at);
        await rideAndLeave(driver, boat);
        await driver.command('kill @e[type=boat]');
        await driver.command('kill @e[type=item]');
    }
};

/** The actor data a boat's paddles turn by, one for each side. */
const ROW_FIELDS = [`metadata.${ActorDataID.ROW_TIME_LEFT}`, `metadata.${ActorDataID.ROW_TIME_RIGHT}`] as const;

/** What the boat and its rider last said of the paddles, by runtime id and field. */
let rowState = new Map<bigint, Readonly<Record<string, unknown>>>();

/**
 * Keeps a `SetActorData` of the boat or its rider that changes what it says of a paddle from what
 * `state` last held, an `Animate` of either, and every link.
 */
const keepsRowIn = (
    state: Map<bigint, Readonly<Record<string, unknown>>>,
    exchanged: ExchangedPacket,
    payload: unknown
): boolean => {
    if (exchanged.name === 'SetActorLinkPacket') return true;
    if (!concernsRide(payload)) return false;
    if (exchanged.name !== 'SetActorDataPacket') return true;
    const runtimeId = BigInt(Reflect.get(Object(payload), 'runtimeEntityId'));
    const before = state.get(runtimeId) ?? {};
    const changed = Object.entries(exchanged.fields).filter(
        ([field, value]) => value !== undefined && JSON.stringify(value) !== JSON.stringify(before[field])
    );
    if (changed.length === 0) return false;
    state.set(runtimeId, { ...before, ...Object.fromEntries(changed) });
    return true;
};

/** {@link keepsRowIn} for the rower's own packets. */
const keepsRow = (exchanged: ExchangedPacket, payload: unknown): boolean => keepsRowIn(rowState, exchanged, payload);

/** How long a rowing scenario holds each paddle, in ticks. */
const ROW_TICKS = 10;

/**
 * Gets into the boat, rows with the left paddle, then with both, lets go and gets out. The
 * recording starts once the player sits, so it holds what the paddles change.
 */
const rowAndLeave = async (driver: ExchangeDriver, boat: bigint): Promise<void> => {
    const rider = driver.client.getStartGame()?.runtimeEntityId ?? 0n;
    ridden = { vehicle: boat, rider };
    rowState = new Map();
    // Watched apart from the recording, which starts only once the player sits.
    let seated = false;
    const watchLinks = ({ packet }: DecodedPacket): void => {
        if (packet instanceof SetActorLinkPacket) seated = packet.link.type !== UNLINKED;
    };
    driver.client.on('packet', watchLinks);
    try {
        await driver.wait(10);
        await clickActor(driver, boat);
        await driver.until(() => seated, 'the player never sat down');
        await driver.wait(10);
        driver.record();
        driver.hold([PlayerAuthInputData.PADDLING_LEFT]);
        await driver.wait(ROW_TICKS);
        driver.hold([PlayerAuthInputData.PADDLING_LEFT, PlayerAuthInputData.PADDLING_RIGHT]);
        await driver.wait(ROW_TICKS);
        driver.hold([]);
        await driver.wait(ROW_TICKS);
        await leaveVehicle(driver, boat);
        await driver.until(() => !seated, 'the player never got off');
    } finally {
        driver.hold([]);
        driver.client.off('packet', watchLinks);
    }
};

/**
 * A player gets into an oak boat on the ground, rows with the left paddle, then with both, lets
 * go and gets out. The recording starts once it sits, so it holds what the paddles change.
 * Bedrock Dedicated Server sends the rower nothing for it: no paddle times on the boat or the
 * rider, and no row animation, since the rower's own client turns its paddles.
 * {@link rowBoatWatched} records what a second player watching the boat is sent.
 * @bdsSee row-boat
 */
const rowBoat: ExchangeScenario = {
    id: 'row-boat',
    description: 'A player in an oak boat rows with the left paddle, then both, then lets go.',
    subjects: { SetActorDataPacket: ROW_FIELDS, AnimatePacket: ['action', 'data'] },
    keeps: keepsRow,
    rejoins: true,
    settleTicks: 10,
    run: async (driver) => {
        const at = inFront(driver);
        await support(driver, at);
        const boat = await summonVehicle(driver, 'minecraft:boat', at);
        await rowAndLeave(driver, boat);
        await driver.command('kill @e[type=boat]');
        await driver.command('kill @e[type=item]');
    }
};

/** What the watcher of a rowing scenario last saw of the paddles, by runtime id and field. */
let watchedRowState = new Map<bigint, Readonly<Record<string, unknown>>>();

/**
 * A player rows an oak boat as in {@link rowBoat} while a second player stands beside it, and the
 * capture holds what the second player is sent for the paddles and the dismount that ends the
 * rowing. Bedrock Dedicated Server sends the watcher no paddle times on the boat or the rower and
 * no row animation either: only the unlink, so the watcher's client learns nothing of the paddles
 * from the server.
 * @bdsSee row-boat-watched
 */
const rowBoatWatched: ExchangeScenario = {
    id: 'row-boat-watched',
    description: 'A player rows an oak boat as in row-boat while a second player watches from beside it.',
    subjects: {},
    watcher: {
        subjects: {
            SetActorDataPacket: ROW_FIELDS,
            AnimatePacket: ['action', 'data'],
            SetActorLinkPacket: RIDE_SUBJECTS.SetActorLinkPacket
        },
        keeps: (exchanged, payload) => keepsRowIn(watchedRowState, exchanged, payload)
    },
    rejoins: true,
    settleTicks: 10,
    run: async (driver) => {
        const { watcher } = driver;
        if (watcher === undefined) {
            throw new ClientErrors.ExchangeNeverHappened({ what: 'the watcher never joined', ticks: '0' });
        }
        const at = inFront(driver);
        await support(driver, at);
        const boat = await summonVehicle(driver, 'minecraft:boat', at);
        watchedRowState = new Map();
        await driver.command(`tp ${watcher.name} ${at.x + 3.5} ${at.y} ${at.z + 0.5}`);
        await driver.until(
            () => watcher.world.actorsOfType('minecraft:boat').length > 0,
            'the boat never reached the watcher'
        );
        await rowAndLeave(driver, boat);
        await driver.command('kill @e[type=boat]');
        await driver.command('kill @e[type=item]');
    }
};

/** A player gets into a minecart on a rail in front of it, sits a second and gets out. */
const rideMinecart: ExchangeScenario = {
    id: 'ride-minecart',
    description: 'A player gets into a minecart on a rail, sits a second and gets out.',
    subjects: RIDE_SUBJECTS,
    keeps: keepsRide,
    rejoins: true,
    settleTicks: 10,
    run: async (driver) => {
        const at = inFront(driver);
        await support(driver, at);
        await place(driver, at, 'minecraft:rail');
        const cart = await summonVehicle(driver, 'minecraft:minecart', at);
        await rideAndLeave(driver, cart);
        await driver.command('kill @e[type=minecart]');
        await driver.command('kill @e[type=item]');
        await driver.command(`setblock ${at.x} ${at.y} ${at.z} minecraft:air`);
    }
};

/**
 * A player saddles a pig in front of it with the saddle in its hand, then climbs on with the
 * empty hand, sits a second and gets off.
 */
const ridePig: ExchangeScenario = {
    id: 'ride-pig',
    description: 'A player saddles a pig, climbs on, sits a second and gets off.',
    subjects: RIDE_SUBJECTS,
    keeps: keepsRide,
    rejoins: true,
    settleTicks: 10,
    run: async (driver) => {
        const at = inFront(driver);
        await support(driver, at);
        const pig = await summonVehicle(driver, 'minecraft:pig', at);
        await driver.command(`replaceitem entity ${driver.name} slot.hotbar 0 minecraft:saddle 1`);
        await driver.until(() => (driver.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the saddle was never given');
        await clickActor(driver, pig, driver.world.inventory(0)[0]);
        await driver.until(() => (driver.world.inventory(0)[0]?.stackSize ?? 0) === 0, 'the pig was never saddled');
        await rideAndLeave(driver, pig);
        await driver.command('kill @e[type=pig]');
        await driver.command('kill @e[type=item]');
    }
};

/** The window a mount's inventory screen opened as, by its `UpdateEquip`, while it is open. */
let mountWindow: number | undefined;

/**
 * Keeps what a riding scenario keeps, the mount's screen, the contents of that screen's window,
 * and its close. The player's own windows, which a server resends after an interaction, stay out.
 */
const keepsHorse = (exchanged: ExchangedPacket, payload: unknown): boolean => {
    if (exchanged.name === 'UpdateEquipPacket') {
        mountWindow = Number(Reflect.get(Object(payload), 'containerId'));
        return true;
    }
    if (exchanged.name === 'InventoryContentPacket')
        return Number(Reflect.get(Object(payload), 'windowId')) === mountWindow;
    if (exchanged.name === 'ContainerClosePacket' || exchanged.name === 'ItemStackResponsePacket') return true;
    return keepsRide(exchanged, payload);
};

/** Waits for a `type` actor the client was shown, and returns its runtime id. */
const shownActor = async (driver: ExchangeDriver, type: string): Promise<bigint> => {
    await driver.until(() => driver.world.actorsOfType(type).length > 0, `the ${type} never reached the client`);
    return driver.world.actorsOfType(type)[0]?.runtimeId ?? 0n;
};

/** The hotbar slot the saddle goes to when it comes off the horse in its screen. */
const SADDLE_HOTBAR_SLOT = 1;

/**
 * Takes the saddle out of an open horse screen's saddle slot into the hotbar, then puts it back,
 * each as the item stack request a retail client sends.
 */
const moveSaddle = async (driver: ExchangeDriver, window: number): Promise<void> => {
    const saddleSlot = (stackNetId: number) => ({
        container: { containerId: ContainerUiId.HORSE_EQUIP_CONTAINER, dynamicId: null },
        slotId: 0,
        stackNetId
    });
    const hotbarSlot = (stackNetId: number) => ({
        container: { containerId: HOTBAR_CONTAINER, dynamicId: null },
        slotId: SADDLE_HOTBAR_SLOT,
        stackNetId
    });
    // The id the server gave the saddle in the hotbar, which the request that puts it back names.
    let taken = 0;
    const listen = ({ packet }: DecodedPacket): void => {
        if (!(packet instanceof ItemStackResponsePacket)) return;
        const slot = packet.responses
            .flatMap(({ containers }) => containers)
            .find(({ container }) => container.containerId === HOTBAR_CONTAINER)?.slots[0];
        if (slot !== undefined) taken = slot.itemStackId;
    };
    driver.client.on('packet', listen);
    try {
        const saddle = driver.world.inventory(window)[0]?.stackNetId ?? 0;
        await stackRequest(driver, {
            requestId: -1,
            actions: [
                {
                    type: ItemStackRequestActionType.TAKE,
                    count: 1,
                    source: saddleSlot(saddle),
                    destination: hotbarSlot(0)
                }
            ],
            filterStrings: [],
            filterStringCause: 0
        });
        await driver.until(() => taken !== 0, 'the saddle never came off');
        await driver.wait(5);
        await stackRequest(driver, {
            requestId: -3,
            actions: [
                {
                    type: ItemStackRequestActionType.PLACE,
                    count: 1,
                    source: hotbarSlot(taken),
                    destination: saddleSlot(0)
                }
            ],
            filterStrings: [],
            filterStringCause: 0
        });
        await driver.wait(5);
    } finally {
        driver.client.off('packet', listen);
    }
};

/** Summons a `type` with `event` in front of the player, saddles it from the hand and mounts it. */
const saddleAndMount = async (driver: ExchangeDriver, type: string, event: string): Promise<bigint> => {
    const at = inFront(driver);
    await support(driver, at);
    await driver.command(`summon ${type} ${at.x + 0.5} ${at.y} ${at.z + 0.5} 0 0 ${event}`);
    const mount = await shownActor(driver, type);
    const { watcher } = driver;
    if (watcher !== undefined) {
        await driver.command(`tp ${watcher.name} ${at.x + 3.5} ${at.y} ${at.z + 0.5}`);
        await driver.until(() => watcher.world.actorsOfType(type).length > 0, `the ${type} never reached the watcher`);
    }
    await driver.command(`replaceitem entity ${driver.name} slot.hotbar 0 minecraft:saddle 1`);
    await driver.until(() => (driver.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the saddle was never given');
    await driver.wait(5);
    await clickActor(driver, mount, driver.world.inventory(0)[0]);
    await driver.until(() => (driver.world.inventory(0)[0]?.stackSize ?? 0) === 0, `the ${type} was never saddled`);
    await driver.wait(10);
    // Watched apart from the recording, which starts only once the player sits.
    let seated = false;
    const watchLinks = ({ packet }: DecodedPacket): void => {
        if (packet instanceof SetActorLinkPacket) seated = packet.link.type !== UNLINKED;
    };
    driver.client.on('packet', watchLinks);
    try {
        await clickActor(driver, mount);
        await driver.until(() => seated, `the player never sat on the ${type}`);
    } finally {
        driver.client.off('packet', watchLinks);
    }
    linked = true;
    await driver.wait(10);
    return mount;
};

/** Holds jump for `ticks` and lets go, as a rider charging a jump does. */
const chargeJump = async (driver: ExchangeDriver, ticks: number): Promise<void> => {
    const { JUMP_DOWN, JUMPING, JUMP_CURRENT_RAW, JUMP_PRESSED_RAW, START_JUMPING, JUMP_RELEASED_RAW } =
        PlayerAuthInputData;
    driver.hold([JUMP_DOWN, JUMPING, JUMP_CURRENT_RAW, JUMP_PRESSED_RAW, START_JUMPING]);
    await driver.wait(1);
    driver.hold([JUMP_DOWN, JUMPING, JUMP_CURRENT_RAW]);
    await driver.wait(ticks);
    driver.hold([JUMP_RELEASED_RAW]);
    await driver.wait(1);
    driver.hold([]);
};

/** Takes away the mounts of `type` a riding scenario left, without the loot they would drop, and the player's items. */
const clearMounts = async (driver: ExchangeDriver, type: string): Promise<void> => {
    await driver.command('gamerule domobloot false');
    await driver.command(`kill @e[type=${type}]`);
    await driver.command('gamerule domobloot true');
    await driver.command('kill @e[type=item]');
    await driver.command(`clear ${driver.name}`);
};

/**
 * Teleports the player to where its client says it stands, and waits until the client has been
 * sent the teleport. The capture's client does not move its player with a vehicle, so a mount
 * that carried its rider off, as a camel's dash does, leaves the server's player where the mount
 * set it down while the client goes on reporting and building from where it mounted. The next
 * scenario would then summon its mount and click it from a player the server has out of reach.
 */
const returnToClientPosition = async (driver: ExchangeDriver): Promise<void> => {
    const eyes = driver.world.getPosition();
    if (eyes === undefined) throw new ClientErrors.ExchangeWithoutPosition({ action: 'return to' });
    const teleports = driver.world.getTeleportCount();
    await driver.command(`tp ${driver.name} ${eyes.x} ${eyes.y - EYE_HEIGHT} ${eyes.z}`);
    await driver.until(() => driver.world.getTeleportCount() > teleports, 'the player was never teleported back');
};

/** How long a jump scenario holds jump before it lets go, in ticks. */
const JUMP_TICKS = 10;

/**
 * A player uses a saddle on a wild horse, which refuses it and leaves it in the hand, then
 * saddles a tamed adult horse with that saddle, climbs on, holds jump and lets go, opens the
 * horse's inventory, closes it and gets off.
 * @bdsSee ride-horse
 */
const rideHorse: ExchangeScenario = {
    id: 'ride-horse',
    description: 'A player saddles a tame horse with the saddle a wild one refused, jumps it and opens its screen.',
    subjects: {
        ...RIDE_SUBJECTS,
        // Without the window id, which counts the screens every scenario before this one opened.
        UpdateEquipPacket: ['type', 'size'],
        InventoryContentPacket: ['items.length', 'items.0.stackSize', 'items.1.stackSize'],
        ContainerClosePacket: ['containerType', 'serverInitiatedClose'],
        ...MOVE_ANSWER
    },
    keeps: keepsHorse,
    rejoins: true,
    settleTicks: 10,
    run: async (driver) => {
        const at = inFront(driver);
        await support(driver, at);
        const spot = `${at.x + 0.5} ${at.y} ${at.z + 0.5}`;
        try {
            const rider = driver.client.getStartGame()?.runtimeEntityId ?? 0n;
            rideState = new Map();
            linked = false;
            mountWindow = undefined;
            await driver.command(`summon minecraft:horse ${spot} 0 0 minecraft:spawn_adult`);
            const wild = await shownActor(driver, 'minecraft:horse');
            await driver.command(`replaceitem entity ${driver.name} slot.hotbar 0 minecraft:saddle 1`);
            await driver.until(() => (driver.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the saddle was never given');
            await driver.wait(5);
            driver.record();
            await clickActor(driver, wild, driver.world.inventory(0)[0]);
            await driver.wait(10);
            // Without its leather, which the player would pick up into the slot the saddle goes to.
            await driver.command('gamerule domobloot false');
            await driver.command('kill @e[type=horse]');
            await driver.until(
                () => driver.world.actorsOfType('minecraft:horse').length === 0,
                'the wild horse stayed'
            );
            await driver.command('gamerule domobloot true');
            await driver.command(`summon minecraft:horse ${spot} 0 0 minecraft:spawn_tame_adult`);
            const horse = await shownActor(driver, 'minecraft:horse');
            ridden = { vehicle: horse, rider };
            await driver.wait(5);
            // The saddle the wild horse refused, which is still in the hand.
            await clickActor(driver, horse, driver.world.inventory(0)[0]);
            await driver.wait(10);
            await clickActor(driver, horse);
            await driver.until(() => linked, 'the player never sat on the horse');
            await driver.wait(10);
            await chargeJump(driver, JUMP_TICKS);
            await driver.wait(20);
            const open = new InteractPacket();
            open.action = InteractAction.OpenInventory;
            open.target = horse;
            open.position = new Vector3(0, 0, 0);
            await driver.client.getSession().send(open);
            await driver.until(() => mountWindow !== undefined, "the horse's screen never opened");
            await driver.wait(5);
            await moveSaddle(driver, mountWindow ?? 0);
            const close = new ContainerClosePacket();
            close.containerId = mountWindow ?? 0;
            close.containerType = WindowTypes.HORSE;
            close.serverInitiatedClose = false;
            await driver.client.getSession().send(close);
            await driver.wait(5);
            await leaveVehicle(driver, horse);
            await driver.until(() => !linked, 'the player never got off');
        } finally {
            driver.hold([]);
        }
        await clearMounts(driver, 'horse');
    }
};

/** The hotbar slot a chest scenario keeps its dirt in. */
const DIRT_HOTBAR_SLOT = 2;

/** One dirt from the hotbar into the slot a request names, as a retail client's drop of one does. */
const placeDirt = async (driver: ExchangeDriver, container: ContainerUiId, slot: number, requestId: number) => {
    await stackRequest(driver, {
        requestId,
        actions: [
            {
                type: ItemStackRequestActionType.PLACE,
                count: 1,
                source: {
                    container: { containerId: HOTBAR_CONTAINER, dynamicId: null },
                    slotId: DIRT_HOTBAR_SLOT,
                    stackNetId: driver.world.inventory(0)[DIRT_HOTBAR_SLOT]?.stackNetId ?? 0
                },
                destination: { container: { containerId: container, dynamicId: null }, slotId: slot, stackNetId: 0 }
            }
        ],
        filterStrings: [],
        filterStringCause: 0
    });
    await driver.wait(5);
};

/**
 * A chested mount's screen: a tamed `type` is given a chest from the hand, the player climbs on,
 * opens the screen and drops one dirt into each of `slots`, named under `LEVEL_ENTITY_CONTAINER`
 * by the mount's container slot, then closes it and gets off.
 */
const chestedMount = (type: 'donkey' | 'llama', slots: readonly number[]): ExchangeScenario['run'] => {
    return async (driver) => {
        const at = inFront(driver);
        await support(driver, at);
        try {
            const rider = driver.client.getStartGame()?.runtimeEntityId ?? 0n;
            rideState = new Map();
            linked = false;
            mountWindow = undefined;
            await driver.command(
                `summon minecraft:${type} ${at.x + 0.5} ${at.y} ${at.z + 0.5} 0 0 minecraft:spawn_tame_adult`
            );
            const mount = await shownActor(driver, `minecraft:${type}`);
            ridden = { vehicle: mount, rider };
            await driver.command(`replaceitem entity ${driver.name} slot.hotbar 0 minecraft:chest 1`);
            await driver.command(
                `replaceitem entity ${driver.name} slot.hotbar ${DIRT_HOTBAR_SLOT} minecraft:dirt ${slots.length + 1}`
            );
            await driver.until(() => (driver.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the chest was never given');
            await driver.until(
                () => (driver.world.inventory(0)[DIRT_HOTBAR_SLOT]?.stackSize ?? 0) > 0,
                'the dirt was never given'
            );
            await driver.wait(5);
            driver.record();
            await clickActor(driver, mount, driver.world.inventory(0)[0]);
            await driver.until(
                () => (driver.world.inventory(0)[0]?.stackSize ?? 0) === 0,
                `the ${type} never took the chest`
            );
            await driver.wait(10);
            await clickActor(driver, mount);
            await driver.until(() => linked, `the player never sat on the ${type}`);
            await driver.wait(10);
            const open = new InteractPacket();
            open.action = InteractAction.OpenInventory;
            open.target = mount;
            open.position = new Vector3(0, 0, 0);
            await driver.client.getSession().send(open);
            await driver.until(() => mountWindow !== undefined, `the ${type}'s screen never opened`);
            await driver.wait(5);
            for (const [index, slot] of slots.entries()) {
                await placeDirt(driver, ContainerUiId.LEVEL_ENTITY_CONTAINER, slot, -1 - 2 * index);
            }
            const close = new ContainerClosePacket();
            close.containerId = mountWindow ?? 0;
            close.containerType = WindowTypes.HORSE;
            close.serverInitiatedClose = false;
            await driver.client.getSession().send(close);
            await driver.wait(5);
            await leaveVehicle(driver, mount);
            await driver.until(() => !linked, 'the player never got off');
        } finally {
            ridden = undefined;
        }
        await clearMounts(driver, type);
    };
};

/** What a chested mount scenario compares: the ride, the screen's open and the answer to each move. */
const CHESTED_SUBJECTS = {
    ...RIDE_SUBJECTS,
    // Without the window id, which counts the screens every scenario before this one opened.
    UpdateEquipPacket: ['type', 'size'],
    ...MOVE_ANSWER
} as const;

/**
 * A tamed donkey given a chest, whose screen takes one dirt in its first and last chest slots and
 * refuses one in its saddle slot and one past its last. A Bedrock client names a mount's
 * container slots under `LEVEL_ENTITY_CONTAINER` by the container's own numbering, which the
 * screen's window shows whole: the donkey's 16, the saddle at 0 and the chest after it.
 * @bdsSee chest-donkey
 */
const chestDonkey: ExchangeScenario = {
    id: 'chest-donkey',
    description: "A player gives a tamed donkey a chest, rides it and puts dirt in its screen's slots.",
    subjects: { ...CHESTED_SUBJECTS, InventoryContentPacket: ['items.length'] },
    keeps: keepsHorse,
    rejoins: true,
    settleTicks: 10,
    run: chestedMount('donkey', [1, 15, 0, 16])
};

/**
 * A tamed llama given a chest, whose screen takes one dirt in its first chest slot and refuses one
 * in its carpet slot. The llama's container keeps its carpet at 0 and its chest after it, three
 * slots for each point of the strength it was spawned with, which the scenario cannot choose, so
 * the screen's length is not compared.
 * @bdsSee chest-llama
 */
const chestLlama: ExchangeScenario = {
    id: 'chest-llama',
    description: "A player gives a tamed llama a chest, rides it and puts dirt in its screen's slots.",
    subjects: CHESTED_SUBJECTS,
    keeps: keepsHorse,
    rejoins: true,
    settleTicks: 10,
    run: chestedMount('llama', [1, 0])
};

/** What a mount last said of the flag a stance scenario is about, by viewer. */
const stanceShown = new Map<string, unknown>();

/**
 * Keeps a `SetActorData` of the ridden mount that changes `flag` from what `viewer` was last
 * shown of it, from a mount that has the flag clear.
 */
const keepsMountFlag =
    (viewer: string, flag: number) =>
    (exchanged: ExchangedPacket, payload: unknown): boolean => {
        if (ridden === undefined || Reflect.get(Object(payload), 'runtimeEntityId') !== ridden.vehicle) return false;
        const value = exchanged.fields[`metadata.flag${flag}`];
        if (value === undefined || value === (stanceShown.get(viewer) ?? false)) return false;
        stanceShown.set(viewer, value);
        return true;
    };

/** How long a stance scenario waits after a jump, in ticks, past a horse's stand and a camel's dash. */
const LANDING_TICKS = 40;

/**
 * A player rides a tamed, saddled horse while a second player watches, and jumps it twice, held
 * for half a second and then for a tick. The pinned servers rear the horse for every jump, however
 * long it was held: both players are sent its `STANDING` flag as the rider lets go and the flag
 * cleared again a few ticks later. Hurting the horse, ridden or not, never rears it on those
 * servers, which is why the scenario leaves it unhurt: this server rears a hurt horse one blow in
 * three, as Java does.
 * @bdsSee rear-horse
 */
const rearHorse: ExchangeScenario = {
    id: 'rear-horse',
    description: 'A player jumps a tamed, saddled horse twice while a second player watches.',
    subjects: { SetActorDataPacket: [`metadata.flag${ActorFlags.STANDING}`] },
    keeps: keepsMountFlag('player', ActorFlags.STANDING),
    watcher: {
        subjects: { SetActorDataPacket: [`metadata.flag${ActorFlags.STANDING}`] },
        keeps: keepsMountFlag('watcher', ActorFlags.STANDING)
    },
    rejoins: true,
    settleTicks: 10,
    run: async (driver) => {
        const rider = driver.client.getStartGame()?.runtimeEntityId ?? 0n;
        stanceShown.clear();
        try {
            const horse = await saddleAndMount(driver, 'minecraft:horse', 'minecraft:spawn_tame_adult');
            ridden = { vehicle: horse, rider };
            driver.record();
            for (const held of [JUMP_TICKS, 1]) {
                await chargeJump(driver, held);
                await driver.wait(LANDING_TICKS);
            }
            await leaveVehicle(driver, horse);
            await driver.wait(10);
        } finally {
            driver.hold([]);
            // The blow that clears the horse away is not what the scenario is about.
            ridden = undefined;
        }
        await clearMounts(driver, 'horse');
        await returnToClientPosition(driver);
    }
};

/** How long a camel scenario waits for a dash's cooldown to run out, in ticks, Java's 55 and some. */
const DASH_COOLDOWN_TICKS = 70;

/**
 * A player rides a saddled camel while a second player watches: it dashes, tries again while the
 * dash cools down, and dashes once more after. The pinned servers show both players the camel's
 * `HAS_DASH_COOLDOWN` flag from each dash until it can dash again, about 55 ticks, and nothing for
 * the jump in between. They send no flag of the dash itself.
 * @bdsSee dash-camel
 */
const dashCamel: ExchangeScenario = {
    id: 'dash-camel',
    description: 'A player dashes a saddled camel, tries again while it cools down, then dashes again.',
    subjects: { SetActorDataPacket: [`metadata.flag${ActorFlags.HAS_DASH_COOLDOWN}`] },
    keeps: keepsMountFlag('player', ActorFlags.HAS_DASH_COOLDOWN),
    watcher: {
        subjects: { SetActorDataPacket: [`metadata.flag${ActorFlags.HAS_DASH_COOLDOWN}`] },
        keeps: keepsMountFlag('watcher', ActorFlags.HAS_DASH_COOLDOWN)
    },
    rejoins: true,
    settleTicks: 10,
    run: async (driver) => {
        const rider = driver.client.getStartGame()?.runtimeEntityId ?? 0n;
        stanceShown.clear();
        try {
            const camel = await saddleAndMount(driver, 'minecraft:camel', 'minecraft:spawn_adult');
            ridden = { vehicle: camel, rider };
            driver.record();
            await chargeJump(driver, JUMP_TICKS);
            await driver.wait(20);
            await chargeJump(driver, 2);
            await driver.wait(DASH_COOLDOWN_TICKS);
            await chargeJump(driver, JUMP_TICKS);
            await driver.wait(DASH_COOLDOWN_TICKS);
            await leaveVehicle(driver, camel);
            await driver.wait(10);
        } finally {
            driver.hold([]);
            // The blow that clears the camel away is not what the scenario is about.
            ridden = undefined;
        }
        await clearMounts(driver, 'camel');
        await returnToClientPosition(driver);
    }
};

/** The boat the water scenario put down, so its own actor is the one compared. */
const BOAT = 'minecraft:boat';

/**
 * An oak boat used on water: the boat's actor and which way it faces. The player looks south and
 * clicks the top of a water block two in front of it, as a retail client's boat use clicks the
 * water it is aimed at. Bedrock Dedicated Server turns the boat to face along the player's look,
 * a yaw 90 degrees from the player's.
 * @bdsSee place-boat-on-water
 */
const placeBoatOnWater: ExchangeScenario = {
    id: 'place-boat-on-water',
    description: 'A player uses an oak boat on water in front of it.',
    subjects: {
        AddActorPacket: ['type', 'yaw', 'headYaw', 'bodyYaw', 'pitch', `metadata.${ActorDataID.VARIANT}`]
    },
    keeps: (exchanged) => exchanged.fields['type'] === BOAT,
    settleTicks: 10,
    run: async (driver) => {
        const at = inFront(driver);
        const pool = { ...at, y: at.y - 1 };
        const ground = driver.world.blockAt(pool.x, pool.y, pool.z);
        await driver.command(
            `fill ${pool.x - 1} ${pool.y - 1} ${pool.z - 1} ${pool.x + 1} ${pool.y - 1} ${pool.z + 1} minecraft:stone`
        );
        await driver.command(
            `fill ${pool.x - 1} ${pool.y} ${pool.z - 1} ${pool.x + 1} ${pool.y} ${pool.z + 1} minecraft:water`
        );
        // Clear over the pool: the blocks and vehicles earlier scenarios left in front of the
        // player would stand where the boat goes, and Java's boat is refused where it collides.
        await driver.command(
            `fill ${pool.x - 1} ${pool.y + 1} ${pool.z - 1} ${pool.x + 1} ${pool.y + 1} ${pool.z + 1} minecraft:air`
        );
        await driver.command('kill @e[type=boat]');
        await driver.command('kill @e[type=minecart]');
        await driver.until(
            () => driver.world.blockAt(pool.x, pool.y, pool.z) !== ground,
            'the water never reached the client'
        );
        await driver.command(`replaceitem entity ${driver.name} slot.hotbar 0 minecraft:oak_boat 1`);
        await driver.until(() => (driver.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the boat was never given');
        await driver.wait(10);
        driver.record();
        await clickBlock(driver, pool, TOP, driver.world.inventory(0)[0]);
        await driver.until(() => driver.world.actorsOfType(BOAT).length > 0, 'the boat was never put down');
        await driver.wait(10);
        await driver.command('kill @e[type=boat]');
        await driver.command('kill @e[type=item]');
        await driver.command(`replaceitem entity ${driver.name} slot.hotbar 0 minecraft:air`);
        await driver.command(
            `fill ${pool.x - 1} ${pool.y} ${pool.z - 1} ${pool.x + 1} ${pool.y} ${pool.z + 1} minecraft:grass_block`
        );
    }
};

/**
 * A second local player joining through the connection, as a console's split screen adds one, and
 * leaving again. The headers say whose each packet is: the server stamps the split screen
 * player's in the sender bits. Its login gets no encryption handshake and no resource pack
 * exchange; `PlayStatus(LoginSuccess)` is followed by `StartGame`, and the spawn by
 * `PlayStatus(PlayerSpawn)` once it asked for a chunk radius.
 *
 * The `AddPlayer` that shows the split screen player names its sub-client id in the target bits,
 * to the primary's client and to a watcher on a connection of its own alike. Only the primary's
 * own `AddPlayer`s are kept: the split screen player is also shown the players already in, in an
 * order of the server's own.
 */
const subClientJoin: ExchangeScenario = {
    id: 'sub-client-join',
    description: 'A split screen player joins through the connection, spawns and leaves',
    subjects: {
        PlayStatusPacket: ['status', 'header.senderSubClientId', 'header.targetSubClientId'],
        ServerToClientHandshakePacket: ['header.senderSubClientId'],
        ResourcePacksInfoPacket: ['header.senderSubClientId'],
        StartGamePacket: ['header.senderSubClientId', 'header.targetSubClientId'],
        AddPlayerPacket: ['header.senderSubClientId', 'header.targetSubClientId']
    },
    keeps: (exchanged) => exchanged.name !== 'AddPlayerPacket' || exchanged.fields['header.senderSubClientId'] === 0,
    watcher: { subjects: { AddPlayerPacket: ['header.senderSubClientId', 'header.targetSubClientId'] } },
    settleTicks: 20,
    async run(driver) {
        // The split screen player spawns at the world's spawn, and the primary has to be near it to
        // be shown it: the scenarios before this one may have left it elsewhere, even in the Nether.
        // Selected from every dimension, then teleported in the Overworld: Bedrock Dedicated
        // Server's `execute in overworld run tp <name>` found no player in about half the full runs
        // while it stood in the Nether.
        await driver.command(
            `execute as @a[name=${driver.name}] in overworld run tp @s ${WORLD_SPAWN.x} ${WORLD_SPAWN.y} ${WORLD_SPAWN.z}`
        );
        await driver.until(
            () => driver.world.getDimension() === OVERWORLD && driver.client.getDimensionChange().getPending() === null,
            'the primary never got back to the spawn'
        );
        const player = driver.client.subClient({ subClientId: 1, displayName: 'ExchangeSub' });
        driver.record();
        let spawned = false;
        const joining = player.connect().then(() => {
            spawned = true;
        });
        await driver.until(() => spawned, 'the split screen player spawned');
        await joining;
        // Protocol 2259's pinned server shows the player only after it spawned.
        const runtimeId = player.getStartGame()?.runtimeEntityId ?? 0n;
        await driver.until(
            () => driver.world.actor(runtimeId) !== undefined && driver.watcher?.world.actor(runtimeId) !== undefined,
            'the split screen player was shown'
        );
        await player.disconnect();
    }
};

/** An emote piece id of the emote list scenario's own, for each index. */
const emotePiece = (index: number): string => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;

/** Sends `pieces` as the emotes the player with runtime id `runtimeId` has equipped. */
const equipEmotes = (client: Client, runtimeId: bigint, pieces: readonly number[]): Promise<void> =>
    client
        .getSession()
        .send(new EmoteListPacket({ runtimeId, emoteIds: pieces.map((piece) => UUID.fromString(emotePiece(piece))) }));

/** The runtime id a client's player was given. */
const runtimeIdOf = (client: Client): bigint => client.getStartGame()?.runtimeEntityId ?? 0n;

/** What the emote list scenario compares, for the player and the watcher alike. */
const EMOTE_LIST_SUBJECTS = { EmoteListPacket: ['emoteIds'], AddPlayerPacket: [] };

/**
 * Equipped emotes between two players. The player equips two pieces. The watcher equips a list with
 * one of those and a new one, then a list naming the player's runtime id, then one repeating the
 * piece that list named, seven new pieces, and six of those seven. It equips one more from far out
 * of sight, comes back into view, and last the player equips a new piece. Bedrock Dedicated Server
 * tells the other player of each piece once for the whole server, wherever it stands, sends a
 * list's new pieces only, drops a list naming somebody else or longer than six, sends nothing
 * when a player comes into view, and never tells a player of its own list.
 * @bdsSee emote-lists
 */
const emoteLists: ExchangeScenario = {
    id: 'emote-lists',
    description: 'A player and a watcher equip emotes, some new, some seen before, some refused.',
    subjects: EMOTE_LIST_SUBJECTS,
    watcher: { subjects: EMOTE_LIST_SUBJECTS },
    // After the rides, whose seat the player still carries.
    rejoins: true,
    settleTicks: 10,
    run: async (driver) => {
        const { watcher } = driver;
        if (watcher === undefined) {
            throw new ClientErrors.ExchangeNeverHappened({ what: 'the watcher never joined', ticks: '0' });
        }
        const own = runtimeIdOf(driver.client);
        const theirs = runtimeIdOf(watcher.client);
        driver.record();
        await equipEmotes(driver.client, own, [1, 2]);
        await driver.wait(10);
        const steps: readonly (readonly [bigint, readonly number[]])[] = [
            [theirs, [1, 3]],
            [own, [4]],
            [theirs, [4, 4]],
            [theirs, [10, 11, 12, 13, 14, 15, 16]],
            [theirs, [10, 11, 12, 13, 14, 15]]
        ];
        for (const [runtimeId, pieces] of steps) {
            await equipEmotes(watcher.client, runtimeId, pieces);
            await driver.wait(10);
        }
        await driver.command(`tp ${watcher.name} 2000 -60 2000`);
        await driver.wait(10);
        await equipEmotes(watcher.client, theirs, [5]);
        await driver.wait(10);
        await driver.command(`tp ${watcher.name} ${driver.name}`);
        await driver.wait(20);
        await equipEmotes(driver.client, own, [2, 6]);
        await driver.wait(10);
    }
};

/** What the emote scenario compares, for the player and the watcher alike. */
const EMOTE_SUBJECTS = { EmotePacket: ['emoteId', 'emoteLengthTicks', 'flags'] };

/**
 * An emote. The player equips a piece and plays it on itself. Whether Bedrock Dedicated Server
 * sends the emote back to the player who played it, and with which flags, is what decides
 * whether that player's own client shows it.
 * @bdsSee emote
 */
const emote: ExchangeScenario = {
    id: 'emote',
    description: 'A player plays an emote while a watcher stands next to it.',
    subjects: EMOTE_SUBJECTS,
    watcher: { subjects: EMOTE_SUBJECTS },
    settleTicks: 10,
    run: async (driver) => {
        const own = runtimeIdOf(driver.client);
        await equipEmotes(driver.client, own, [30]);
        await driver.wait(10);
        driver.record();
        await driver.client.getSession().send(
            Object.assign(new EmotePacket(), {
                actorRuntimeId: own,
                emoteId: emotePiece(30),
                emoteLengthTicks: 40,
                xuid: '',
                platformId: '',
                flags: 0
            })
        );
        await driver.wait(10);
    }
};

/**
 * Equipped emotes across a restart. The player equips two pieces the other scenarios never use,
 * the server stops and starts again on the same world, both players join back, and the player
 * equips those two and a third. What the watcher is sent says whether the server's set of
 * announced pieces outlived the restart.
 * @bdsSee emote-lists-restart
 */
const emoteListsRestart: ExchangeScenario = {
    id: 'emote-lists-restart',
    description: 'A player equips emotes, the server restarts, and the player equips them again.',
    subjects: { EmoteListPacket: ['emoteIds'] },
    watcher: { subjects: { EmoteListPacket: ['emoteIds'] } },
    settleTicks: 10,
    run: async (driver) => {
        driver.record();
        await equipEmotes(driver.client, runtimeIdOf(driver.client), [20, 21]);
        await driver.wait(10);
        await driver.restart();
        await equipEmotes(driver.client, runtimeIdOf(driver.client), [20, 21, 22]);
        await driver.wait(10);
    }
};

/**
 * Purchase receipts. The player sends two receipts, as a client sends the receipts of the store
 * offers it bought. Bedrock Dedicated Server sends nothing in answer and keeps the player
 * connected, so a disconnect is the one packet the scenario is about.
 * @bdsSee purchase-receipts
 */
const purchaseReceipts: ExchangeScenario = {
    id: 'purchase-receipts',
    description: 'A player sends the receipts for the store offers it bought.',
    subjects: { DisconnectPacket: ['reason'] },
    settleTicks: 20,
    run: async (driver) => {
        driver.record();
        await driver.client
            .getSession()
            .send(
                new PurchaseReceiptPacket({ purchaseReceipts: ['jsprismarine-receipt-1', 'jsprismarine-receipt-2'] })
            );
        await driver.wait(20);
        // A server that drops the connection without a disconnect packet leaves the recording as
        // empty as the capture, so the connection itself is checked.
        if (!driver.client.isConnected()) {
            throw new ClientErrors.ExchangeNeverHappened({ what: 'the player stayed connected', ticks: '20' });
        }
    }
};

/** What the aim assist scenario compares: every field of the packet that sets or clears it. */
const AIM_ASSIST_SUBJECTS = {
    CameraAimAssistPacket: [
        'presetId',
        'viewAngle.x',
        'viewAngle.y',
        'distance',
        'targetMode',
        'action',
        'showDebugRender'
    ]
};

/**
 * Camera aim assist between `/aimassist` and the client's reports. A client reports whether its
 * camera allows aim assist, and with which action. Bedrock Dedicated Server sends `/aimassist set`
 * only to a client whose last report allowed it, and otherwise keeps nothing of the command. It
 * sends `/aimassist clear` to any client. It answers a report with the clear action, and no other:
 * with the player's settings when the report allows aim assist and the player has some, and with
 * a clear otherwise. Settings outlive a report that disallows aim assist.
 * @bdsSee aim-assist
 */
const aimAssist: ExchangeScenario = {
    id: 'aim-assist',
    description:
        'A player gets aim assist by command while its client reports that it allows it, then that it does not.',
    subjects: AIM_ASSIST_SUBJECTS,
    settleTicks: 10,
    run: async (driver) => {
        const command = async (tail: string): Promise<void> => {
            await driver.command(`aimassist ${driver.name} ${tail}`);
            await driver.wait(5);
        };
        const report = async (action: ClientCameraAimAssistAction, allowAimAssist: boolean): Promise<void> => {
            await driver.client.getSession().send(
                new ClientCameraAimAssistPacket({
                    cameraPresetId: 'minecraft:third_person',
                    action,
                    allowAimAssist
                })
            );
            await driver.wait(10);
        };
        const { SET_FROM_CAMERA_PRESET, CLEAR } = ClientCameraAimAssistAction;
        driver.record();
        // The client has reported nothing yet, so the command reaches nobody and leaves nothing
        // for the report after it to be answered with.
        await command('set 20 20 2');
        await report(CLEAR, true);
        await command('set 21 21 3');
        // The settings stay while the client disallows aim assist, and come back with the next report.
        await report(SET_FROM_CAMERA_PRESET, false);
        await report(CLEAR, true);
        await command('set 22 22 4 distance aim_assist_default');
        await report(CLEAR, false);
        await command('set 23 23 5');
        await report(CLEAR, true);
        await command('set');
        await command('clear');
        await report(CLEAR, true);
        // The client's flag is the connection's, so it is put back for the scenarios after this one.
        await report(SET_FROM_CAMERA_PRESET, false);
    }
};

/** The seat values a ride leaves on its rider: the seat's offset and its hold on the rider's rotation. */
const SEAT_DATA = [
    `metadata.${SEAT_OFFSET}`,
    `metadata.${ActorDataID.SEAT_LOCK_PASSENGER_ROTATION}`,
    `metadata.${ActorDataID.SEAT_LOCK_PASSENGER_ROTATION_DEGREES}`,
    `metadata.${ActorDataID.SEAT_ROTATION_OFFSET}`,
    `metadata.${ActorDataID.SEAT_ROTATION_OFFSET_DEGREES}`
] as const;

/** Whether a value is what a player that never rode holds: zero, or a vector of zeros. */
const unset = (value: unknown): boolean =>
    value === 0 || (typeof value === 'object' && value !== null && Object.values(value).every((each) => each === 0));

/** What a `SetSpawnPosition` says of where the player comes back and the block that holds it. */
const SPAWN_FIELDS = [
    'type',
    'position.x',
    'position.y',
    'position.z',
    'blockPosition.x',
    'blockPosition.y',
    'blockPosition.z'
] as const;

/** The block position a `SetSpawnPosition` names when no block holds the point. */
const NO_SPAWN_BLOCK = -(2 ** 31);

/** Whether a `SetSpawnPosition`'s position at `key` is the world spawn. */
const atWorldSpawn = (fields: Readonly<Record<string, unknown>>, key: string): boolean =>
    fields[`${key}.x`] === WORLD_SPAWN.x &&
    fields[`${key}.y`] === WORLD_SPAWN.y &&
    fields[`${key}.z`] === WORLD_SPAWN.z;

/** Whether a `SetSpawnPosition`'s block position at `key` names no block. */
const heldByNoBlock = (fields: Readonly<Record<string, unknown>>, key: string): boolean =>
    [`${key}.x`, `${key}.y`, `${key}.z`].every((field) => fields[field] === NO_SPAWN_BLOCK);

/**
 * The state no scenario may start recording from, since a server keeps it for the player and an
 * earlier scenario's would change what a later one is sent. A scenario that leaves one resets it:
 * a ride's seat by joining the player again, a bed's spawn point by moving it to the world spawn,
 * which the client is told, and clearing it.
 */
export const EXCHANGE_LEFTOVERS: readonly ExchangeLeftover[] = [
    {
        // Bedrock Dedicated Server sends a rider only the seat values that changed since its last
        // ride and leaves them on the dismount, so a ride after another is sent fewer.
        // @bdsSee ride-horse
        what: 'a seat from an earlier ride',
        packet: 'SetActorDataPacket',
        fields: SEAT_DATA,
        leaves: (fields, payload, own) => {
            if (Reflect.get(Object(payload), 'runtimeEntityId') !== own) return undefined;
            const sent = SEAT_DATA.map((field) => fields[field]).filter((value) => value !== undefined);
            return sent.length === 0 ? undefined : !sent.every(unset);
        }
    },
    {
        // A death with a bed spawn behind it is answered differently: see `respawn-at-lost-bed`.
        what: 'a spawn point of its own',
        persists: true,
        packet: 'SetSpawnPositionPacket',
        fields: SPAWN_FIELDS,
        // A point at the world spawn that no block holds is the world spawn again: what
        // `spawnpoint` at the world spawn sends, as a block position of the lowest int32s.
        leaves: (fields) =>
            fields['type'] !== SpawnPositionType.PlayerRespawn
                ? undefined
                : !atWorldSpawn(fields, 'position') ||
                  !(atWorldSpawn(fields, 'blockPosition') || heldByNoBlock(fields, 'blockPosition'))
    }
];

/** Editor bootstrap: the packets a BDS editor server sends an editor client on join. */
const editorBootstrap: ExchangeScenario = {
    id: 'editor-bootstrap',
    description: 'An editor client joins and receives the editor UI bootstrap.',
    editor: true,
    recordOnStart: true,
    subjects: { EditorNetworkPacket: ['routeToManager', 'rawVariantName', 'rawVariantData'] },
    settleTicks: 60,
    run: async (driver) => {
        const ready = new EditorNetworkPacket({
            routeToManager: false,
            rawVariantName: 'Editor::Network::ClientPlayerReadyPayload',
            rawVariantData: ''
        });
        await driver.client.getSession().send(ready);
        await driver.wait(60);
    }
};

/** Editor-only exchanges, captured with an editor-mode client. */
export const EDITOR_EXCHANGE_SCENARIOS: readonly ExchangeScenario[] = [editorBootstrap];

/** Every exchange, in the order a capture and a replay run them. */
export const EXCHANGE_SCENARIOS: readonly ExchangeScenario[] = [
    openChest,
    openCraftingTable,
    toggleDoor,
    toggleTrapdoor,
    toggleFenceGate,
    pressButton,
    stepOnPressurePlate,
    fillCauldronFromBottles,
    burnInLava,
    burnInFire,
    openBrewingStand,
    toggleCrafterSlots,
    openTrade,
    takeVillagerJob,
    villagerSleepsInBed,
    beaconPayment,
    furnaceFuelSlot,
    furnaceFuelBucket,
    blastFurnaceResultSlot,
    smokerResultSlot,
    beaconPaymentSlot,
    enchantingSlots,
    brewingStandSlots,
    shulkerBoxSlots,
    crafterSlots,
    armorSlots,
    hurtAndKillMob,
    sleepThroughNight,
    bedByDay,
    death,
    respawn,
    speedAndSlowness,
    launchFirework,
    placeBoatOnWater,
    rideBoat,
    rowBoat,
    rowBoatWatched,
    rideMinecart,
    ridePig,
    rideHorse,
    rearHorse,
    dashCamel,
    chestDonkey,
    chestLlama,
    emoteLists,
    emoteListsRestart,
    emote,
    purchaseReceipts,
    aimAssist,
    toTheNether,
    subClientJoin,
    respawnAtLostBed
];
