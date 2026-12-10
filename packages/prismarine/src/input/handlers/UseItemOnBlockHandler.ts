import { BLOCK_FACES } from '@jsprismarine/blocks';
import { FACE_OFFSETS } from '@jsprismarine/item-behaviors/behaviors/placement';
import { Gametype } from '@jsprismarine/minecraft';
import { Vector3 } from '@jsprismarine/math';

import { MAX_BLOCK_TARGET_DISTANCE } from './BlockTarget';
import { contentUseOnBlock } from './contentUseOnBlock';
import { ENDER_EYE, enderEyeEcho } from './eyeOfEnderEcho';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player used the item in hand on a block: the block's and the item's behaviors get the
 * click, and the block in hand goes down when neither takes it. What is placed is the item the
 * server has in the player's hand, not what the client believes it holds.
 */
export default class UseItemOnBlockHandler implements IntentHandler<'useItemOnBlock'> {
    public static readonly Kind = 'useItemOnBlock';

    /** Offers the click to the content, for a block within reach in a loaded chunk. */
    public handle(intent: Intent<'useItemOnBlock'>, context: InputContext): undefined {
        const { session, log, step } = context;
        const { position, face, faceLocation, rotation } = intent;
        // A spectator touches nothing, as it breaks nothing.
        if (session.getPlayer().gamemode === Gametype.SPECTATOR) return;

        const distance = session
            .getPlayer()
            .getPosition()
            .distanceTo(new Vector3(position.x, position.y, position.z));
        if (!Number.isFinite(distance) || distance > MAX_BLOCK_TARGET_DISTANCE) {
            log.verbose(`Dropped a use on a block ${distance.toFixed(1)} away from ${session.identity.name}`);
            return;
        }
        // Only in a chunk the world already holds, as ADR 0014 has an input do.
        if (session.getWorld().getLoadedChunk(position.x >> 4, position.z >> 4) === null) {
            log.verbose(`Dropped a use on a block in a chunk that is not loaded from ${session.identity.name}`);
            return;
        }
        // No block outside the world border is used or built on, Java's `ServerLevel.mayInteract`.
        // Java checks the clicked block alone, so a block placed against the face of one inside
        // goes down even where that face looks out past the border. The client is told what
        // stands at the block it clicked and the one beside it, where its own prediction may have
        // put a block, and what its hand holds, which that prediction already spent.
        const world = session.getWorld();
        if (!world.getWorldBorder().isWithinBounds(position.x, position.z)) {
            log.verbose(`Refused a use on a block outside the world border from ${session.identity.name}`);
            const side = BLOCK_FACES[face];
            const [dx, dy, dz] = side === undefined ? [0, 0, 0] : FACE_OFFSETS[side];
            world.resendBlock(position.x, position.y, position.z);
            world.resendBlock(position.x + dx, position.y + dy, position.z + dz);
            step.output(session.sendInventory());
            return;
        }
        // The block's and the item's behavior families get the click, and the block in hand goes
        // down when neither takes it. A click they all decline places nothing.
        const eye = session.getPlayer().getInventory().equipment('mainhand')?.getName() === ENDER_EYE;
        const used = contentUseOnBlock(context, session, { position, face, faceLocation }, rotation);
        // Only an eye a block took, as a portal frame does, leaves an air use to refuse. One the
        // block declined is thrown by the air use that follows, as both editions' clients send it.
        if (eye && used === 'handled') enderEyeEcho.usedOnBlock(session.runtimeId, step.tick);
    }
}
