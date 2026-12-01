import { Gametype } from '@jsprismarine/minecraft';
import { PlayerActionType } from '@jsprismarine/protocol';
import type PlayerActionPacket from '@jsprismarine/protocol/bedrock/packet/PlayerActionPacket';

import type { Intent, MiningStep } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/** The intents a movement action decodes into. */
type MovementIntentKind = 'jump' | 'setSprinting' | 'setSneaking' | 'setFlying' | 'setGliding' | 'leaveBed';

/** Every intent a player action decodes into. */
export type PlayerActionIntentKind = MovementIntentKind | 'mineBlock' | 'pressRespawn';

/**
 * The actions that are movement, and the intent each one is. A jump, a sprint, a sneak and a glide also
 * arrive as flags of `PlayerAuthInput`, which `PlayerAuthInputHandler` hands to the same intents.
 */
export const MOVEMENT_INTENTS_OF: ReadonlyMap<number, Intent<MovementIntentKind>> = new Map<
    number,
    Intent<MovementIntentKind>
>([
    [PlayerActionType.StartJump, { kind: 'jump' }],
    [PlayerActionType.StartSprinting, { kind: 'setSprinting', sprinting: true }],
    [PlayerActionType.StopSprinting, { kind: 'setSprinting', sprinting: false }],
    [PlayerActionType.StartSneaking, { kind: 'setSneaking', sneaking: true }],
    [PlayerActionType.StopSneaking, { kind: 'setSneaking', sneaking: false }],
    [PlayerActionType.StartFlying, { kind: 'setFlying', flying: true }],
    [PlayerActionType.StopFlying, { kind: 'setFlying', flying: false }],
    [PlayerActionType.StartGliding, { kind: 'setGliding', gliding: true }],
    [PlayerActionType.StopGliding, { kind: 'setGliding', gliding: false }],
    // Not `StartSleeping`: the server lays a player down when it uses a bed, not on its say-so.
    [PlayerActionType.StopSleeping, { kind: 'leaveBed' }]
]);

/**
 * The actions that are steps of mining a block, as the `mineBlock` intent names them. Only these
 * read the block position; every other action concerns no block and arrives carrying the origin,
 * which must not be taken for a position the player is standing nowhere near.
 */
const MINING_STEPS_OF: ReadonlyMap<number, MiningStep> = new Map([
    [PlayerActionType.StartDestroyBlock, 'start'],
    [PlayerActionType.ContinueDestroyBlock, 'continue'],
    [PlayerActionType.AbortDestroyBlock, 'abort'],
    [PlayerActionType.StopDestroyBlock, 'stop'],
    [PlayerActionType.CrackBlock, 'swing'],
    [PlayerActionType.PredictDestroyBlock, 'finish'],
    [PlayerActionType.CreativeDestroyBlock, 'instant']
]);

/**
 * The actions that moved into `PlayerAuthInputPacket` and no longer arrive in a packet of
 * their own.
 *
 * The block-breaking guide puts every start, swing, abort, stop, continuation and prediction
 * of a break in the input's `Player Block Actions`, and a 1.26.51 client sends them nowhere
 * else. A `PlayerActionPacket` carrying one is not that client's doing, so it decodes into
 * nothing rather than sound or break anything on its say-so.
 */
const INPUT_ONLY_ACTIONS: ReadonlySet<number> = new Set([
    PlayerActionType.StartDestroyBlock,
    PlayerActionType.AbortDestroyBlock,
    PlayerActionType.StopDestroyBlock,
    PlayerActionType.CrackBlock,
    PlayerActionType.PredictDestroyBlock,
    PlayerActionType.ContinueDestroyBlock
]);

/**
 * The actions a client sends that the server accepts and does nothing for. The client has already
 * done what each of these says, and the server keeps no swimming, crawling or spin attack
 * state to bring up to date; the docs' expected answers (a `SetActorDataPacket` flag for most) wait
 * on that state existing. `ChangeDimensionAck` is the client echoing the one the server sent in
 * `PlayerSession.changeWorld`; the change itself ends on the `EndLoadingScreen` that follows it.
 * `DenyDestroyBlock` is EDU only. `HandledTeleport` was how a client that moved with `MovePlayer`
 * acknowledged a teleport. That movement mode is gone (protocol 818), and a client now says so
 * with the input flag of the same name, which `holdsMovementForTeleport` reads.
 */
const ACCEPTED_ACTIONS: ReadonlySet<number> = new Set([
    PlayerActionType.ChangeDimensionAck,
    PlayerActionType.StartSwimming,
    PlayerActionType.StopSwimming,
    PlayerActionType.StartCrawling,
    PlayerActionType.StopCrawling,
    PlayerActionType.StartSpinAttack,
    PlayerActionType.StopSpinAttack,
    PlayerActionType.StartItemUseOn,
    PlayerActionType.StopItemUseOn,
    PlayerActionType.StartUsingItem,
    PlayerActionType.MissedSwing,
    PlayerActionType.HandledTeleport,
    PlayerActionType.InternalUpdate,
    PlayerActionType.DenyDestroyBlock
]);

/**
 * The intents one player action means, whichever packet it arrived in.
 *
 * A step of mining a block is a `mineBlock` intent. A creative player's `StartDestroyBlock` is the
 * whole break, as the pinned server of protocol 2225 breaks the block for it (#4038) and as a Java
 * creative client's start is: the client takes the block off its screen at once and times nothing.
 * A client that times its own breaks reports one done in an `InventoryTransaction`, which is the
 * `finish` the server takes its word for, so a prediction from it decodes into nothing.
 *
 * @param action - A {@link PlayerActionType}.
 * @param position - The block it concerns, or the origin for those that concern none.
 * @param face - The face of that block.
 * @param view - The sender.
 * @returns The intents, or none for an action that asks nothing of the server.
 */
export const playerActionIntentsOf = (
    action: number,
    position: { readonly x: number; readonly y: number; readonly z: number },
    face: number,
    view: DecodeView
): readonly Intent<PlayerActionIntentKind>[] => {
    const movement = MOVEMENT_INTENTS_OF.get(action);
    if (movement !== undefined) return [movement];

    const miningStep = MINING_STEPS_OF.get(action);
    if (miningStep !== undefined) {
        const serverTimed = view.serverTimedBreaking;
        if (miningStep === 'finish' && !serverTimed) return [];
        const step = miningStep === 'start' && view.gamemode === Gametype.CREATIVE ? 'instant' : miningStep;
        return [
            {
                kind: 'mineBlock',
                step,
                position: { x: position.x, y: position.y, z: position.z },
                face,
                serverTimed,
                breaksIfInstant: false
            }
        ];
    }

    if (action === PlayerActionType.Respawn) return [{ kind: 'pressRespawn' }];
    if (ACCEPTED_ACTIONS.has(action)) return [];

    view.log.verbose(`Dropped action ${action} from ${view.name}: not one a client sends`);
    return [];
};

/**
 * Everything a player does that is not moving, from the standalone packet.
 *
 * `PlayerActionPacket` still brings the actions the docs mark "Sent in Player Action": a respawn,
 * a creative break, a dimension change ack, a flight toggle, the sleeping, swimming, gliding and
 * spin attack pairs. A survival break comes as the block actions of `PlayerAuthInputPacket` since
 * movement went server authoritative, and `PlayerAuthInputHandler` decodes each through
 * {@link playerActionIntentsOf} as this decoder does.
 *
 * This decoder checks what only the standalone packet carries: `Player Runtime ID` has to be the
 * sender's, and a block action that belongs in the input decodes into nothing.
 */
export default class PlayerActionDecoder implements PacketDecoder<PlayerActionPacket, PlayerActionIntentKind> {
    public static readonly PacketName = 'PlayerActionPacket';
    public readonly phases = ['play'] as const;
    public readonly intents = [
        'mineBlock',
        'pressRespawn',
        'jump',
        'setSprinting',
        'setSneaking',
        'setFlying',
        'setGliding',
        'leaveBed'
    ] as const;

    /** Decodes an action about the sender. */
    public decode(packet: PlayerActionPacket, view: DecodeView): readonly Intent<PlayerActionIntentKind>[] {
        const data = packet.getPacketData();
        if (data === null) return [];

        if (data.runtimeEntityId !== view.runtimeId) {
            view.log.debug(
                `Dropped action ${data.action} from ${view.name}: it names runtime id ${data.runtimeEntityId}, not their own`
            );
            return [];
        }

        if (INPUT_ONLY_ACTIONS.has(data.action)) {
            view.log.debug(
                `Ignored action ${data.action} from ${view.name}: block actions arrive in PlayerAuthInputPacket`
            );
            return [];
        }

        return playerActionIntentsOf(data.action, data.blockPosition, data.blockFace, view);
    }
}
