import type { Vector3 } from '@jsprismarine/math';
import {
    ClientPlayMode,
    HandSlot,
    InputMode,
    NewInteractionModel,
    PlayerActionType,
    PlayerAuthInputData,
    TransactionType
} from '@jsprismarine/protocol';
import InventoryTransactionPacket from '@jsprismarine/protocol/bedrock/packet/InventoryTransactionPacket';
import type PlayerAuthInputPacket from '@jsprismarine/protocol/bedrock/packet/PlayerAuthInputPacket';

import { inventoryTransactionToProtocol } from '../InventoryTransactionAdapter';
import { playerAuthInputFromProtocol } from '../PlayerAuthInputAdapter';
import ItemStackRequestPacket from '@jsprismarine/protocol/bedrock/packet/ItemStackRequestPacket';
import InventoryTransactionHandler from './InventoryTransactionHandler';
import ItemStackRequestHandler from './ItemStackRequestHandler';
import PlayerInputModeChangeEvent from '../../../events/player/PlayerInputModeChangeEvent';
import type PlayerSession from '../../../player/PlayerSession';
import type { InputContext } from '../../../player/context/HandlerContext';
import { MOVEMENT_INTENTS_OF, playerActionIntentsOf } from '../decoder/PlayerActionDecoder';
import { viewOf } from '../decoder/DecodeView';
import type { Intent } from '../../../input/Intent';
import type { InputLaneHandler } from '../../../player/context/SessionHandler';
import { recordPlayerInput } from '../../../scripting/entities/playerInputs';

/**
 * The flags that are an action in their own right, and the action each one is.
 *
 * A jump, a sprint, a sneak and a glide used to arrive as `PlayerActionPacket`s of their own; with
 * server authoritative movement they are bits in the input, and they are the same intents.
 */
const FLAG_ACTIONS: ReadonlyArray<readonly [PlayerAuthInputData, PlayerActionType]> = [
    [PlayerAuthInputData.START_JUMPING, PlayerActionType.StartJump],
    [PlayerAuthInputData.START_SPRINTING, PlayerActionType.StartSprinting],
    [PlayerAuthInputData.STOP_SPRINTING, PlayerActionType.StopSprinting],
    [PlayerAuthInputData.START_SNEAKING, PlayerActionType.StartSneaking],
    [PlayerAuthInputData.STOP_SNEAKING, PlayerActionType.StopSneaking],
    [PlayerAuthInputData.START_GLIDING, PlayerActionType.StartGliding],
    [PlayerAuthInputData.STOP_GLIDING, PlayerActionType.StopGliding]
];

/**
 * The actions `Player Block Actions` may carry.
 *
 * A creative break is not one of them. A creative client's `StartDestroyBlock` here is the break,
 * and its `CreativeDestroyBlock` comes in a standalone `PlayerActionPacket`. The pinned server of
 * protocol 2225 disconnects a client that puts `CreativeDestroyBlock` in the input (#4038), and
 * this drops the input.
 */
const BLOCK_ACTIONS: ReadonlySet<number> = new Set([
    PlayerActionType.StartDestroyBlock,
    PlayerActionType.AbortDestroyBlock,
    PlayerActionType.StopDestroyBlock,
    PlayerActionType.CrackBlock,
    PlayerActionType.PredictDestroyBlock,
    PlayerActionType.ContinueDestroyBlock
]);

/** The input mode each player's last input reported: touch, mouse or gamepad, which only Bedrock has. */
const reportedModes = new WeakMap<PlayerSession, InputMode>();

/**
 * Raises `playerInputModeChange` when the input mode changed since the player's last input. The
 * first input of a session sets what later ones are compared with.
 */
const reportModeChange = ({ session, services }: InputContext, mode: InputMode): void => {
    const before = reportedModes.get(session);
    if (before === mode) return;
    reportedModes.set(session, mode);
    if (before !== undefined)
        services.events.post('playerInputModeChange', new PlayerInputModeChangeEvent(session, before, mode));
};

const isFiniteVector = (vector: Vector3): boolean =>
    Number.isFinite(vector.getX()) && Number.isFinite(vector.getY()) && Number.isFinite(vector.getZ());

/**
 * Why a packet cannot be acted on, or null when every value is one a client can send.
 *
 * The reader stores what is on the wire; this is where the values are held against the docs:
 * every flag an existing `PlayerAuthInputData` member, the three modes below their `Count`,
 * the position and rotation finite numbers (a NaN position would become the player's
 * position), and every block action one of the six the field may carry. A reason is returned
 * rather than thrown because a thrown error reaches the log at error level for each packet,
 * and a client sends twenty of these a second.
 */
export const rejectionReason = (input: ReturnType<typeof playerAuthInputFromProtocol>): string | null => {
    for (const flag of input.inputData) {
        if (!(flag in PlayerAuthInputData)) return `input flag ${flag} does not exist`;
    }

    if (input.inputMode >= InputMode.Count) return `input mode ${input.inputMode} is out of range`;
    if (input.playMode >= ClientPlayMode.NumModes) return `play mode ${input.playMode} is out of range`;
    if (input.interactionModel < 0 || input.interactionModel >= NewInteractionModel.Count) {
        return `interaction model ${input.interactionModel} is out of range`;
    }

    if (!isFiniteVector(input.position)) return 'the position is not finite';
    if (!Number.isFinite(input.pitch) || !Number.isFinite(input.yaw) || !Number.isFinite(input.headYaw))
        return 'the rotation is not finite';
    if (
        input.itemUseTransaction !== null &&
        input.inputData.has(PlayerAuthInputData.PERFORM_ITEM_INTERACTION) &&
        ![input.interactRotation.x, input.interactRotation.y].every(Number.isFinite)
    ) {
        return 'the interaction rotation is not finite';
    }

    for (const { action } of input.blockActions ?? []) {
        if (!BLOCK_ACTIONS.has(action)) return `block action ${action} is not one the input may carry`;
    }

    return null;
};

/** The paddles each player last held down, as bits: 1 the left, 2 the right. */
const rowing = new WeakMap<object, number>();

/** The movement keys each player last held, as bits: 1 forward, 2 back, 4 left, 8 right. */
const steering = new WeakMap<object, number>();

/** How many inputs in a row each player has held jump down for. */
const jumpCharges = new WeakMap<object, number>();

/**
 * The strength of a riding jump held for `inputs` ticks, from 1 to 100: ten a tick, so the bar
 * is full after ten, as a Java client's fills.
 */
const ridingJumpStrength = (inputs: number): number => Math.min(100, inputs * 10);

/** The movement keys an input holds, as `steering` keeps them; a diagonal flag holds both of its keys. */
const moveKeysOf = (flags: ReadonlySet<number>): number => {
    const upLeft = flags.has(PlayerAuthInputData.UP_LEFT);
    const upRight = flags.has(PlayerAuthInputData.UP_RIGHT);
    const downLeft = flags.has(PlayerAuthInputData.DOWN_LEFT);
    const downRight = flags.has(PlayerAuthInputData.DOWN_RIGHT);
    return (
        (upLeft || upRight || flags.has(PlayerAuthInputData.UP) ? 1 : 0) |
        (downLeft || downRight || flags.has(PlayerAuthInputData.DOWN) ? 2 : 0) |
        (upLeft || downLeft || flags.has(PlayerAuthInputData.LEFT) ? 4 : 0) |
        (upRight || downRight || flags.has(PlayerAuthInputData.RIGHT) ? 8 : 0)
    );
};

/**
 * Where the player is and what they pressed, every tick.
 *
 * The one packet a real client moves with, and since movement is not simulated here, the
 * server's whole knowledge of where a player is. It carries three more things when the tick
 * had them (block actions, an item use, an inventory request), and each of those has a
 * handler of its own already, written for the packet the same thing arrives in on its own.
 * Nothing is handled twice: the actions decode as `PlayerActionDecoder` decodes them, the transaction to
 * `InventoryTransactionHandler` and the request to `ItemStackRequestHandler`, each wrapped
 * in the packet that handler expects.
 *
 * Each of those sections is acted on only when its `Input Data` flag is set as well as its
 * presence byte, as the docs describe them: `PerformItemInteraction`,
 * `PerformItemStackRequest` and `PerformBlockActions`. A section without its flag is logged
 * at debug level and skipped.
 *
 * A packet with a value no client can send is dropped whole, at debug level, before anything
 * is done with it. See {@link rejectionReason}.
 *
 * The order is the client's: movement first, then what was done from that position. Each part
 * runs to its end in the handler's unit before the next, so a block placed in the same input
 * as a break goes down after it.
 */
export default class PlayerAuthInputHandler implements InputLaneHandler<PlayerAuthInputPacket> {
    public static PacketName = 'PlayerAuthInputPacket';
    public readonly phases = ['play'] as const;
    public readonly lane = 'input';

    private readonly transactions = new InventoryTransactionHandler();
    private readonly requests = new ItemStackRequestHandler();

    public handle(packet: PlayerAuthInputPacket, context: InputContext): undefined {
        const { session, log } = context;
        const packetData = packet.getPacketData();
        if (packetData === null) return;
        const input = playerAuthInputFromProtocol(packetData, session.getConnection().codec.context);

        const reason = rejectionReason(input);
        if (reason !== null) {
            log.debug(`Dropped an input from ${session.identity.name}: ${reason}`);
            return;
        }

        // Before anything else, so every packet sent about this player from here on carries
        // the tick as its `PlayerInputTick`, whatever else this input turns out to do.
        session.recordInputTick(input.tick);
        recordPlayerInput(session, input);

        // Until the client closes the dimension change screen it was given, its positions are
        // the old world's, the same rule the docs state for `HandledTeleport`. Nothing in the
        // packet is acted on: a block action or an item use from there names the old world too.
        // The end credits hold the player the same way: the world change they end in has not
        // been sent yet, so acting on input would move a player the server is about to move.
        if (session.pendingDimensionChange() !== undefined || session.pendingCreditsArrival() !== undefined) return;

        if (!session.isConnected()) return;

        const { intents } = context.services;
        const run = (intent: Intent): void => {
            const result = intents.handle(intent, context);
            if (result instanceof Promise) context.step.output(result);
        };
        run({
            kind: 'move',
            position: { x: input.position.getX(), y: input.position.getY(), z: input.position.getZ() },
            pitch: input.pitch,
            yaw: input.yaw,
            headYaw: input.headYaw,
            // The input has no "on ground" bit. A vertical collision is the nearest thing it
            // says: the ground pushing back, every tick the player stands on it.
            onGround: input.inputData.has(PlayerAuthInputData.VERTICAL_COLLISION),
            handledTeleport: input.inputData.has(PlayerAuthInputData.HANDLED_TELEPORT)
        });

        reportModeChange(context, input.inputMode);
        const jump = input.inputData.has(PlayerAuthInputData.JUMP_DOWN);
        run({ kind: 'holdButtons', jump, sneak: input.inputData.has(PlayerAuthInputData.SNEAK_DOWN) });

        // A rider charges its mount's leap while it holds jump and leaps as it lets go. A Bedrock
        // client sends no packet of its own for it, only the jump its input holds. A player who
        // rides nothing jumps as ever, and the intent changes nothing for it.
        const charge = jumpCharges.get(session) ?? 0;
        if (jump) jumpCharges.set(session, charge + 1);
        else if (charge > 0) {
            jumpCharges.delete(session);
            run({ kind: 'startRidingJump', strength: ridingJumpStrength(charge) });
        }

        // The paddles a rower holds down, each time they change.
        const left = input.inputData.has(PlayerAuthInputData.PADDLING_LEFT);
        const right = input.inputData.has(PlayerAuthInputData.PADDLING_RIGHT);
        const paddles = (left ? 1 : 0) | (right ? 2 : 0);
        if ((rowing.get(session) ?? 0) !== paddles) {
            rowing.set(session, paddles);
            run({ kind: 'paddleBoat', left, right });
        }

        // The movement keys, each time they change, which push a minecart the player rides.
        const keys = moveKeysOf(input.inputData);
        if ((steering.get(session) ?? 0) !== keys) {
            steering.set(session, keys);
            run({
                kind: 'holdMoveKeys',
                forward: (keys & 1) !== 0,
                backward: (keys & 2) !== 0,
                left: (keys & 4) !== 0,
                right: (keys & 8) !== 0
            });
        }

        for (const [flag, action] of FLAG_ACTIONS) {
            if (!input.inputData.has(flag)) continue;
            const intent = MOVEMENT_INTENTS_OF.get(action);
            if (intent !== undefined) run(intent);
        }

        if (
            input.blockActions !== null &&
            this.flagged(input, PlayerAuthInputData.PERFORM_BLOCK_ACTIONS, 'Player Block Actions', context)
        ) {
            const view = viewOf(context);
            for (const { action, position, face } of input.blockActions) {
                const at = { x: position.getX(), y: position.getY(), z: position.getZ() };
                for (const intent of playerActionIntentsOf(action, at, face, view)) run(intent);
            }
        }

        if (
            input.itemUseTransaction !== null &&
            this.flagged(input, PlayerAuthInputData.PERFORM_ITEM_INTERACTION, 'Item Use Transaction', context)
        ) {
            const transaction = new InventoryTransactionPacket(
                inventoryTransactionToProtocol(
                    {
                        legacyRequest: {
                            legacyRequestId: input.itemUseTransaction.legacyRequestId,
                            legacySlotChanges: input.itemUseTransaction.legacySlotChanges
                        },
                        transactionType: TransactionType.USE_ITEM,
                        inventoryActions: input.itemUseTransaction.actions,
                        transactionData: input.itemUseTransaction.data,
                        hand: HandSlot.MAINHAND
                    },
                    session.getConnection().codec.context
                )
            );
            const rotation = { pitch: input.interactRotation.x, yaw: input.interactRotation.y };
            this.transactions.handle(transaction, context, rotation);
        }

        if (
            input.itemStackRequest !== null &&
            this.flagged(input, PlayerAuthInputData.PERFORM_ITEM_STACK_REQUEST, 'Item Stack Request', context)
        ) {
            const request = new ItemStackRequestPacket();
            request.requests = [input.itemStackRequest];
            this.requests.handle(request, context);
        }
    }

    /**
     * Whether a present section also has the flag the docs gate it on. Logs the mismatch at
     * debug level when it does not.
     */
    private flagged(
        input: ReturnType<typeof playerAuthInputFromProtocol>,
        flag: PlayerAuthInputData,
        section: string,
        { session, log }: Pick<InputContext, 'session' | 'log'>
    ): boolean {
        if (input.inputData.has(flag)) return true;

        log.debug(
            `Ignored the ${section} of an input from ${session.identity.name}: the ${PlayerAuthInputData[flag]} flag is not set`
        );
        return false;
    }
}
