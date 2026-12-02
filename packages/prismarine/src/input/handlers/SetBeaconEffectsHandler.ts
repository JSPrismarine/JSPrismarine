import { WindowTypes } from '@jsprismarine/minecraft';

import { normalizeStatusEffectId } from '../../entity/StatusEffect';
import { BEACON_PAYMENT_SLOT, beaconSlotsOf } from '../../inventory/beaconWindow';
import type { InputContext } from '../../player/context/HandlerContext';
import { beaconChoiceRefusal, beaconLevelsIn, beaconScreenDataAt, storeBeaconEffects } from '../../world/beacon';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player chose an open beacon's effects.
 *
 * The choice is paid for with one item out of the beacon's payment slot, which has to hold a
 * payment item, and only a choice the beacon's pyramid offers is taken. The beacon's block entity
 * keeps the effects, the payment slot and the screen's data are shown back, and the beacon gives
 * the effects to the players near it from its next application on. A choice with no beacon open,
 * nothing to pay with or effects the pyramid does not offer changes nothing.
 * @javaSee ServerGamePacketListenerImpl.handleSetBeaconPacket
 * @javaSee BeaconMenu.updateEffects
 */
export default class SetBeaconEffectsHandler implements IntentHandler<'setBeaconEffects'> {
    public static readonly Kind = 'setBeaconEffects';

    /** Spends the payment, keeps the effects on the beacon and shows the screen back. */
    public handle(
        { primary, secondary }: Intent<'setBeaconEffects'>,
        { session, step, log, services }: InputContext
    ): undefined {
        const open = session.getOpenBlockContainer();
        if (open?.screen !== WindowTypes.BEACON) return;

        const world = session.getWorld();
        const at = { x: open.position.getX(), y: open.position.getY(), z: open.position.getZ() };
        const choice = {
            primary: primary === null ? null : normalizeStatusEffectId(primary),
            secondary: secondary === null ? null : normalizeStatusEffectId(secondary)
        };
        const payment = open.inputs[BEACON_PAYMENT_SLOT] ?? null;
        const levels = beaconLevelsIn(services.content.world.blockWorld, world, at);
        const refusal = beaconChoiceRefusal(payment, choice, levels);
        if (payment === null || refusal !== undefined) {
            log.debug(`Refused a beacon's effects: ${refusal ?? 'the payment slot is empty'}`);
            return;
        }

        const left = payment.getAmount() - 1;
        open.inputs[BEACON_PAYMENT_SLOT] = left > 0 ? payment.withCount(left) : null;
        storeBeaconEffects(world, at, choice);
        step.output(session.presenter.showContainerSlots(open, beaconSlotsOf(open)));
        step.output(session.sendContainerData(open.position, beaconScreenDataAt(world, levels, at)));
    }
}
