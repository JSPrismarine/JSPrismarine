import { merchantSlotsOf } from '../inventory/merchantTrade';
import type { InputContext } from '../player/context/HandlerContext';
import type { Intent, IntentKind } from './Intent';

/**
 * The intents that move, drop or make a stack a player holds, which a locked inventory refuses.
 * `clickContainer` is refused in its own handler, which shows the open window back as well. Closing
 * a window is not among them: it only puts back what the pointer held.
 */
const MOVES_STACKS: ReadonlySet<IntentKind> = new Set<IntentKind>([
    'moveStacks',
    'dropHeldItem',
    'swapHands',
    'setCreativeSlot',
    'placeRecipe',
    'selectTrade',
    'pressContainerButton',
    'setBeaconEffects',
    'pickBlock',
    'pickEntity',
    'selectBundleItem'
]);

/** Whether an intent is one the player's locked inventory refuses. */
export const refusedByLock = ({ kind }: Intent, { session }: Pick<InputContext, 'session'>): boolean =>
    MOVES_STACKS.has(kind) && session.inventoryLocked;

/**
 * Shows a client its slots as they are, after a refused intent: it may have moved the stack on its
 * own screen already. A Bedrock client also waits for an answer to each request.
 */
export const showLockedInventory = (intent: Intent, { session, step, services }: InputContext): void => {
    if (intent.kind === 'moveStacks') {
        const answers = session.presenter.answerStackRequests();
        for (const { id } of intent.requests) answers.add({ id, accepted: false, slots: [] });
        step.output(answers.show());
    }
    const open = session.getOpenBlockContainer();
    // A Java client puts the payment in the trade screen's slots itself as it picks an offer.
    if (intent.kind === 'selectTrade' && open?.trade !== undefined)
        step.output(session.presenter.showContainerSlots(open, merchantSlotsOf(open, services.content)));
    step.output(session.sendInventory());
    step.output(session.sendOwnSlot('offhand', 0));
    step.output(session.sendOwnSlot('cursor', 0));
};
