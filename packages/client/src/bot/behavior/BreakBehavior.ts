import { PlayerActionPacket, PlayerActionType } from '@jsprismarine/protocol';
import BlockPos from '@jsprismarine/protocol/bedrock/structure/BlockPos';

import type { Behavior, BehaviorContext } from './Behavior';

/** Ticks between one break attempt and the next. */
const INTERVAL_TICKS = 40;

/** The face of the block being hit. 1 is the top, which is what you hit standing on it. */
const BLOCK_FACE_TOP = 1;

/** How far a player's eyes are above its feet. The bot's position is its eyes, as its input reports it. */
const EYE_HEIGHT = 1.62;

/** How far below a whole block a player's feet may read and still stand on that block. */
const FEET_ROUNDING = 1e-3;

/**
 * Breaks the block underfoot every {@link INTERVAL_TICKS} ticks, as a creative player does.
 *
 * Aimed under the bot rather than at anything in particular, because the client has no
 * terrain model yet - it does not know what is where, only where it is. The server resolves
 * the position itself, so the traffic and the work it causes are real even when the block
 * turns out to be air.
 *
 * The start of the break rides in the tick's `PlayerAuthInput`, where a client of a supported
 * protocol sends every step of mining. The creative break itself follows on the next tick as
 * a `PlayerActionPacket`, which still carries it. Neither step goes anywhere else: the Bedrock
 * Dedicated Server disconnects a client that sends a start in a `PlayerActionPacket`, or a
 * creative break inside the input.
 */
export default class BreakBehavior implements Behavior {
    public readonly name = 'break';
    /** The block whose break started last tick, which this tick's `PlayerActionPacket` finishes. */
    private started: BlockPos | null = null;

    public async tick(context: BehaviorContext): Promise<void> {
        const { bot } = context;

        if (this.started !== null) {
            const target = this.started;
            this.started = null;
            await context.send(
                new PlayerActionPacket({
                    runtimeEntityId: bot.runtimeEntityId,
                    action: PlayerActionType.CreativeDestroyBlock,
                    blockPosition: target,
                    resultPosition: target,
                    blockFace: BLOCK_FACE_TOP
                })
            );
            context.record('break');
            return;
        }

        if (context.tick % INTERVAL_TICKS !== 0 || context.tick === 0) return;

        // The block the feet stand on. Eyes sent as a 32-bit float land a hair under feet plus
        // the eye height, which would floor a block low without the rounding.
        const target = new BlockPos(
            Math.floor(bot.position.x),
            Math.floor(bot.position.y - EYE_HEIGHT + FEET_ROUNDING) - 1,
            Math.floor(bot.position.z)
        );
        context.blockAction({ action: PlayerActionType.StartDestroyBlock, position: target, face: BLOCK_FACE_TOP });
        this.started = target;
    }
}
