/**
 * A Java client's `Player Action` as the intents a Bedrock client's actions decode into: the
 * `mineBlock` its block actions do, the `dropHeldItem` of the drop key and the `releaseItem` of
 * letting go of the use button ([ADR 0027](../../../../../docs/adr/0027-player-inputs-are-decoded-into-intents.md)).
 */
import { DEFAULT_BLOCK_BREAK_SPEED } from '@jsprismarine/item-behaviors';
import { Gametype } from '@jsprismarine/minecraft';
import type { JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import type { PlayerAction, UpdateAttributes } from '@jsprismarine/protocol/java/packet/play';
import { PlayerActionStatus } from '@jsprismarine/protocol/java/packet/play';

import type { Intent, MiningStep } from '../../input/Intent';

/** The `Player Action` fields, as the packet decodes. */
type PlayerActionFields = JavaPayload<typeof PlayerAction>;

/**
 * The mining step a status stands for. A creative player's start is the whole break, as a Java
 * client in creative sends nothing more; a survival client says it finished with `Stop`.
 * @param status - The packet's status.
 * @param gamemode - The player's game mode.
 * @returns The step, or undefined for a status that is not mining, or that the server does not
 *   act on, such as a change of the face mined.
 */
const stepOf = (status: number, gamemode: Gametype): MiningStep | undefined => {
    switch (status) {
        case PlayerActionStatus.StartDestroyBlock:
            return gamemode === Gametype.CREATIVE ? 'instant' : 'start';
        case PlayerActionStatus.AbortDestroyBlock:
            return 'abort';
        case PlayerActionStatus.StopDestroyBlock:
            return 'finish';
        default:
            return undefined;
    }
};

/**
 * Whether a status is one of the block statuses, which the client numbered for a `Block Changed
 * Ack` and waits on, whether the server acted on it or not.
 * @param status - The packet's status.
 */
export const isBlockStatus = (status: number): boolean => status <= PlayerActionStatus.StopDestroyBlock;

/**
 * The intent a `Player Action` decodes into. The server times every Java break, and a Java
 * client breaks a block that gives way at once on the start alone.
 * @param action - The packet.
 * @param gamemode - The player's game mode.
 * @param borrowed - Whether the block is a borrowed state, which the client cannot time, so the
 *   server breaks it once its time is up.
 * @returns The intent, or undefined for a status that is not mining.
 */
export const javaMiningIntentOf = (
    { status, position, face }: PlayerActionFields,
    gamemode: Gametype,
    borrowed = false
): Intent<'mineBlock'> | undefined => {
    const step = stepOf(status, gamemode);
    if (step === undefined) return undefined;
    return {
        kind: 'mineBlock',
        step,
        position,
        face,
        serverTimed: true,
        breaksIfInstant: true,
        ...(borrowed && step === 'start' ? { serverBreaks: true } : {})
    };
};

/** The modifier that stops a Java player's own mining while it mines a borrowed state. */
export const BORROWED_BLOCK_MINING = 'jsprismarine:borrowed_block_mining';

/**
 * The `Update Attributes` that stops a Java player's client from mining on its own, or lets it
 * again. A borrowed state breaks as the vanilla block it borrows, so a client left to it would
 * break the block too soon or too late; with its break speed at nothing, it never breaks the
 * block, and is shown the cracks and the break the server times.
 * @param entityId - The player's entity id.
 * @param stopped - Whether the client's mining is stopped.
 */
export const javaBreakSpeedOf = (entityId: number, stopped: boolean): JavaPayload<typeof UpdateAttributes> => ({
    entityId,
    attributes: [
        {
            attribute: 'minecraft:block_break_speed',
            base: DEFAULT_BLOCK_BREAK_SPEED,
            modifiers: stopped ? [{ id: BORROWED_BLOCK_MINING, amount: -1, operation: 'add_multiplied_total' }] : []
        }
    ]
});

/**
 * The intent a `Player Action`'s drop key decodes into: one item, or the whole stack with Ctrl.
 * @param status - The packet's status.
 * @returns The intent, or undefined for a status that is not a drop.
 */
export const javaDropIntentOf = (status: number): Intent<'dropHeldItem'> | undefined => {
    if (status === PlayerActionStatus.DropItem) return { kind: 'dropHeldItem', all: false };
    if (status === PlayerActionStatus.DropAllItems) return { kind: 'dropHeldItem', all: true };
    return undefined;
};

/**
 * The intent a `Player Action` that lets go of the use button decodes into, which looses a drawn
 * bow's arrow or cuts a meal short.
 * @param status - The packet's status.
 * @returns The intent, or undefined for any other status.
 */
export const javaReleaseIntentOf = (status: number): Intent<'releaseItem'> | undefined =>
    status === PlayerActionStatus.ReleaseUseItem ? { kind: 'releaseItem', action: 'release' } : undefined;

/**
 * The intent a `Player Action` of the swap hands key decodes into.
 * @param status - The packet's status.
 * @returns The intent, or undefined for any other status.
 */
export const javaSwapHandsIntentOf = (status: number): Intent<'swapHands'> | undefined =>
    status === PlayerActionStatus.SwapItemWithOffhand ? { kind: 'swapHands' } : undefined;

/**
 * The intent a `Player Action` of a spear's stab decodes into.
 * @param status - The packet's status.
 * @returns The intent, or undefined for any other status.
 */
export const javaStabIntentOf = (status: number): Intent<'stab'> | undefined =>
    status === PlayerActionStatus.Stab ? { kind: 'stab' } : undefined;

/** The stage a `Set Block Destroy Stage` clears a block's cracks with: any byte past 9. */
export const CLEARED_CRACKS = 255;

/**
 * The breaker a block's cracks are sent as: a negative id no entity has, one per block, so a
 * client's own player, whose cracks its client predicts and clears while it mines, is never it.
 * @param x - The block's x.
 * @param y - Its y.
 * @param z - Its z.
 */
export const javaCrackBreakerOf = (x: number, y: number, z: number): number =>
    -1 - ((Math.imul(Math.imul(x, 31) + y, 31) + z) & 0x3fff_ffff);
