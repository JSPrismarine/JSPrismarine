import { Gametype } from '@jsprismarine/minecraft';

import { BOW } from '../../entity/Archery';
import { BundleEdit } from '../../item/bundleContents';
import { Item } from '../../item/Item';
import { consumeTicksOf, useItemInAir } from '../../item/interaction';
import { contentStackOf } from '../../item/contentStack';
import type { InteractionResult } from '../../item/interaction';
import { HELD_USE_TICKS, startItemUse } from '../../item/itemUse';
import type { InputContext } from '../../player/context/HandlerContext';
import type PlayerSession from '../../player/PlayerSession';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';
import { runContentUse } from './contentUse';
import { ENDER_EYE, enderEyeEcho } from './eyeOfEnderEcho';

/**
 * One right click on nothing, offered to the item in hand.
 *
 * @returns Whether a behavior consumed the click. A behavior that throws is logged and declines,
 *   and what it wrote is undone.
 */
const contentUseInAir = (
    { services, log }: InputContext,
    player: PlayerSession,
    useDuration: number
): InteractionResult => {
    const { content } = services;
    const world = player.getWorld();
    const actors = services.contentWorld.actorsAt(world.getDimension().name, world.getLevel().name);

    return runContentUse(world, log, () => useItemInAir({ content, actors, player }, useDuration));
};

/** When a held use began for a session, to measure how long the button has been held down. */
const useStartedAt = new WeakMap<PlayerSession, number>();

/**
 * Starts the clock on eating or drinking the item in hand, if it is a consumable.
 *
 * The client reports the start of a meal and nothing at its end, so the player finishes it
 * itself once the item's `consume_seconds` have passed.
 */
const startMeal = ({ services, step }: InputContext, session: PlayerSession): void => {
    const player = session.getPlayer();
    const ticks = consumeTicksOf(services.content, player);
    if (ticks === undefined) return;

    if (session.inputs().beginPlayerMeal(player, ticks))
        startItemUse(session, player.getInventory().equipment('mainhand') ?? Item.air(), ticks, step.tick);
};

/**
 * How long the current held use has lasted, in ticks: zero on the first tick of a use, and the
 * ticks since it began on every tick the client reports the button still held. Forgets the start
 * when the button is released, so a stale start never measures a later use.
 */
const heldUseTicks = (session: PlayerSession, held: boolean, tick: number): number => {
    if (!held) {
        useStartedAt.set(session, tick);
        return 0;
    }
    const started = useStartedAt.get(session);
    return started === undefined ? 0 : Math.max(0, tick - started);
};

/**
 * The player used the item in hand at nothing: a bow starts its draw, a meal begins, and the
 * item's own `onUse` runs, which is how an eye of ender or a snowball leaves the hand.
 */
export default class UseItemHandler implements IntentHandler<'useItem'> {
    public static readonly Kind = 'useItem';

    /** Runs the use for anyone but a spectator, who touches nothing. */
    public handle({ held }: Intent<'useItem'>, context: InputContext): undefined {
        const { session, step, services } = context;
        const player = session.getPlayer();
        if (player.gamemode === Gametype.SPECTATOR) return;
        const inHand = player.getInventory().equipment('mainhand');
        const inventory = player.getInventory();

        // A held button is not a new eye of ender click, and neither is the air-use report of a
        // click that was just used on a block. After the frame takes an eye, neither may throw it.
        if (inHand?.getName() === ENDER_EYE && (held || enderEyeEcho.isEcho(session.runtimeId, step.tick))) return;

        // Neither edition says how long a bow was drawn for. A client says the draw started here
        // and let go in `releaseItem`, and the gap between the two is the charge, so the clock
        // starts here, on the click. A Bedrock client reports the button held each tick of the
        // draw, and restarting the clock on those would leave the arrow a tick's charge.
        if (inHand?.getName() === BOW && !held) {
            player.beginItemUse(step.tick);
            startItemUse(session, inHand, HELD_USE_TICKS, step.tick);
        }

        // A held bundle empties one item a tick into the player's inventory (Java's
        // BundleItem.onUseTick). The live held stack carries its contents, so the depletion
        // and the extracted-item delivery happen here rather than in the onUse hook, whose
        // stack carries no bundle contents and whose writeback reapplies only the outer count.
        if (
            held &&
            inHand !== null &&
            inHand.getName() === 'minecraft:bundle' &&
            player.gamemode !== Gametype.CREATIVE
        ) {
            const contents = inHand.rawComponent('minecraft:bundle_contents');
            if (Array.isArray(contents) && contents.length > 0) {
                const world = session.getWorld();
                const actors = services.contentWorld.actorsAt(world.getDimension().name, world.getLevel().name);
                const edit = BundleEdit.of(inHand);
                if (edit !== undefined) {
                    const taken = edit.takeOne();
                    if (taken !== undefined) {
                        const stack = contentStackOf(services.content, taken);
                        const source = { identifier: 'minecraft:player', runtimeId: Number(player.getRuntimeId()) };
                        if (stack !== undefined) {
                            actors.perform({ kind: 'give-item', source, item: stack });
                        }
                        inventory.setEquipment('mainhand', edit.bundle());
                    }
                }
            }
        }

        const useDuration = heldUseTicks(session, held, step.tick);
        if (contentUseInAir(context, session, useDuration) === 'handled') startMeal(context, session);
    }
}
