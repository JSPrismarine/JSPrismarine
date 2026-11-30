import { editSignText, SIGN_FIELD, signStateOf } from '@jsprismarine/block-behaviors/rules/sign';
import { bedrockBlockEntityIdOf } from '../../blockentity/bedrockBlockEntityIds';
import BlockPosition from '../../world/BlockPosition';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';
import { blockTargetRejection } from './BlockTarget';

/** Whether a block keeps sign text, a standing, wall or hanging sign of any wood. */
const isSign = (name: string): boolean => {
    const id = bedrockBlockEntityIdOf(name);
    return id === 'Sign' || id === 'HangingSign';
};

/**
 * The player wrote a sign's faces.
 *
 * The text goes into the sign's record, which is what other players and the save see; each face
 * keeps its color and glow. An edit of a waxed sign, of a block out of reach or of one that is no
 * longer a sign is dropped at verbose level, as Java's `ServerGamePacketListenerImpl` drops a sign
 * update it will not take.
 */
export default class EditSignHandler implements IntentHandler<'editSign'> {
    public static readonly Kind = 'editSign';

    /** Writes the faces, or drops an edit the sign does not take. */
    public handle({ position, front, back }: Intent<'editSign'>, context: InputContext): undefined {
        const { session, log, services } = context;
        const name = session.identity.name;
        const { x, y, z } = position;
        const rejection = blockTargetRejection(session, new BlockPosition(x, y, z), isSign);
        if (rejection !== null) {
            log.verbose(`Dropped a sign edit from ${name} at ${x}, ${y}, ${z}: ${rejection}`);
            return;
        }

        const world = session.getWorld();
        const blocks = services.content.world.blockWorld.at(world.getDimension().name, world.getLevel().name);
        const data = blocks.getBlockData(position);
        const edited = editSignText(signStateOf(data), front, back);
        if (edited === undefined) {
            log.verbose(`Dropped a sign edit from ${name} at ${x}, ${y}, ${z}: the sign is waxed`);
            return;
        }
        blocks.setBlockData(position, { ...data, [SIGN_FIELD]: edited });
    }
}
