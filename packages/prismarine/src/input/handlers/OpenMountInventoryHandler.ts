import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player asked for the inventory screen of the mount it rides, which opens for a tamed mount
 * that keeps one. Opening files the window before this returns and hands the sends to the step's
 * outputs, as opening the player's own inventory does.
 */
export default class OpenMountInventoryHandler implements IntentHandler<'openMountInventory'> {
    public static readonly Kind = 'openMountInventory';

    /** Opens the mount's screen. */
    public handle(_intent: Intent<'openMountInventory'>, { session, step }: InputContext): undefined {
        const mount = session.getWorld().dataEntities().runtime.mountWithInventoryOf(Number(session.runtimeId));
        if (mount === undefined) return;
        step.output(session.openMountInventory(mount).then(() => undefined));
    }
}
