/**
 * Small readers the loopback scenario files share: the text a player was shown, a wait for a
 * player who left to be gone from the server, a click on a block, and the addon packs a scenario
 * installs.
 */
import { Vector3 } from '@jsprismarine/math';
import { readZip, writeZip } from '@jsprismarine/packs/zip';
import { emptyItemStackDescriptor, HandSlot, ItemUseActionType, TransactionType } from '@jsprismarine/protocol';
import InventoryTransactionPacket from '@jsprismarine/protocol/bedrock/packet/InventoryTransactionPacket';

import type { JavaClient } from '../java/JavaClient';
import { isJavaPacket } from '../java/JavaClient';
import type { JavaPacketDefinition, JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';

import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';

/** How far a player's eyes sit above its feet; positions on the wire are the eyes'. */
export const EYE_HEIGHT = 1.62;

/**
 * Right-clicks the top face of a block with the item in hotbar slot 0, as the client's item use
 * transaction does, and runs a tick. The server reads the item from its own copy of the hand, so
 * the packet's item is empty.
 * @param jsp - The server, which is ticked once after the click.
 * @param player - Who clicks.
 * @param at - The block clicked.
 * @param blockRuntimeId - The runtime id of the block, as the client sends it.
 */
export const useItemOn = async (
    jsp: LoopbackServer,
    player: LoopbackPlayer,
    at: { readonly x: number; readonly y: number; readonly z: number },
    blockRuntimeId: number
): Promise<void> => {
    const position = player.world.getPosition();
    if (position === undefined) throw new Error(`${player.name} has no position to click from`);
    const packet = new InventoryTransactionPacket({
        legacyRequest: { legacyRequestId: 0, legacySlotChanges: [] },
        transactionType: TransactionType.USE_ITEM,
        inventoryActions: [],
        hand: HandSlot.MAINHAND,
        transactionData: {
            kind: 'useItem',
            actionType: ItemUseActionType.PLACE,
            triggerType: 1,
            blockPosition: new Vector3(at.x, at.y, at.z),
            blockFace: 1,
            hotbarSlot: 0,
            hand: HandSlot.MAINHAND,
            itemInHand: emptyItemStackDescriptor(),
            playerPosition: new Vector3(position.x, position.y, position.z),
            clickPosition: new Vector3(0.5, 1, 0.5),
            blockRuntimeId,
            clientInteractPrediction: 1,
            clientCooldownState: 0
        }
    });
    await player.client.getSession().send(packet);
    await jsp.tick();
};

/**
 * Calls `listener` with the fields of every packet of one kind a Java client is sent from now on.
 * @param java - The client.
 * @param definition - The packet.
 * @param listener - What to do with each one.
 */
export const onJavaPacket = <D extends JavaPacketDefinition>(
    java: JavaClient,
    definition: D,
    listener: (payload: JavaPayload<D>) => void
): void => {
    java.on('packet', (received) => {
        if (isJavaPacket(received, definition)) listener(received.payload);
    });
};

/**
 * Ticks the server until a packet a Java client waits for arrives, and gives its fields.
 * @param jsp - The server, ticked until the packet comes.
 * @param waiting - The client's wait, such as `java.next(Commands)`.
 * @param failure - What the test fails with when the packet never comes.
 * @returns The packet's fields.
 */
export const untilJavaReceived = async <T>(jsp: LoopbackServer, waiting: Promise<T>, failure: string): Promise<T> => {
    let received: { readonly value: T } | undefined;
    void waiting.then((value) => {
        received = { value };
    });
    await jsp.untilJava(() => received !== undefined, failure);
    return received!.value;
};

/** Whether a value, such as one parsed from JSON or NBT, is an object with string keys. */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Every line the player was shown, oldest first: chat and system text, then the messages and
 * parameters of each command output, since the server answers a player's command with either.
 * @param player - The player whose screen is read.
 * @param from - How many chat lines and command outputs to skip, from an earlier {@link shownCount}.
 */
export const shownText = (player: LoopbackPlayer, from: ShownCount = { chat: 0, outputs: 0 }): string[] => [
    ...player.world
        .chat()
        .slice(from.chat)
        .map((text) => [text.message, ...(text.parameters ?? [])].join(' ')),
    ...player.world
        .commandOutput()
        .slice(from.outputs)
        .flatMap((output) =>
            output.outputMessages.map((message) => [message.messageId, ...message.parameters].join(' '))
        )
];

/** Where a player's chat and command output stood, for {@link shownText} to read what came after. */
export interface ShownCount {
    readonly chat: number;
    readonly outputs: number;
}

/** How many chat lines and command outputs the player has been shown so far. */
export const shownCount = (player: LoopbackPlayer): ShownCount => ({
    chat: player.world.chat().length,
    outputs: player.world.commandOutput().length
});

/** Whether the player was shown a line containing `text` after `from`. */
export const wasShown = (player: LoopbackPlayer, text: string | RegExp, from?: ShownCount): boolean =>
    shownText(player, from).some((line) => (typeof text === 'string' ? line.includes(text) : text.test(line)));

/**
 * Disconnects a player and ticks until the server no longer has a session for the name, so a
 * rejoin under it finds the record the leave saved.
 */
export const leaveAndWait = async (jsp: LoopbackServer, player: LoopbackPlayer): Promise<void> => {
    player.leave();
    await jsp.until(() => player.session() === undefined, `the server still has a session for ${player.name}`);
    // The leave hands the record's save to work outside the tick, and a rejoin in the very next
    // ticks read the record from before it: a script property and a Nether position came back
    // lost. A retail rejoin takes seconds, so the wait stands in for that.
    await jsp.tick(40);
};

const encoder = new TextEncoder();
/** A value as the bytes of its JSON, as a pack file holds it. */
export const json = (value: unknown): Uint8Array => encoder.encode(JSON.stringify(value));

/** A one-pixel opaque TGA, stored top row first. */
export const tga = (): Uint8Array => {
    const bytes = new Uint8Array(18 + 4);
    bytes[2] = 2;
    bytes[12] = 1;
    bytes[14] = 1;
    bytes[16] = 32;
    bytes[17] = 8 | 0x20;
    bytes.set([0, 128, 255, 255], 18);
    return bytes;
};

/** A pack of one module, as an addon's `.mcpack` holds it. */
export const mcpack = (type: 'data' | 'resources', uuid: string, files: Record<string, Uint8Array>): Uint8Array =>
    writeZip(
        new Map([
            [
                'manifest.json',
                json({
                    format_version: 2,
                    header: { name: `Loopback ${type}`, uuid, version: [1, 0, 0], min_engine_version: [1, 21, 0] },
                    modules: [{ type, uuid: `${uuid.slice(0, -2)}ff`, version: [1, 0, 0] }]
                })
            ],
            ...Object.entries(files)
        ])
    );

/**
 * The files of every pack a Java client loaded, as the client stacks them: a path a higher pack
 * holds comes from it.
 * @param java - The client.
 */
export const javaPackFiles = (java: JavaClient): Map<string, Uint8Array> => {
    const files = new Map<string, Uint8Array>();
    for (const pack of java.getResourcePacks().values())
        for (const [path, bytes] of readZip(pack.bytes)) files.set(path, bytes);
    return files;
};
