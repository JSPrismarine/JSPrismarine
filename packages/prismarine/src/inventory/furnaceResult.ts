/**
 * What taking from a cooking station's result does besides moving the stack, whichever edition's
 * client took it.
 */
import type PlayerSession from '../player/PlayerSession';
import type { OpenBlockContainer } from '../player/PlayerSession';
import { windowBlockOf } from './containerViewers';

/**
 * Pays out the experience of everything the open station cooked since it last paid, as orbs at
 * the feet of the player who took from its result.
 * @param session - The player who took from the result.
 * @param open - The station's open screen.
 * @javaSee FurnaceResultSlot.checkTakeAchievements
 */
export const payCookingExperienceTo = (
    session: Pick<PlayerSession, 'getPosition' | 'getFeetY' | 'getWorld'>,
    open: Pick<OpenBlockContainer, 'position'>
): void => {
    const eyes = session.getPosition();
    session
        .getWorld()
        .payCookingExperience(windowBlockOf(open), { x: eyes.getX(), y: session.getFeetY(), z: eyes.getZ() });
};
