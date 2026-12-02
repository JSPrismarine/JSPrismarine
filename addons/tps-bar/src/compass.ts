/**
 * What the compass bar shows: the strip of directions around where the player faces, as Purpur's
 * compass bar draws it ([Purpur Bars](https://github.com/SerlithNetwork/PurpurBars), MIT).
 */
import type { BossBarOptions } from '@jsprismarine/server';

/** One turn of directions from south, the half of Purpur's default title. */
const TURN =
    'S  ·  ◈  ·  ◈  ·  ◈  ·  SW  ·  ◈  ·  ◈  ·  ◈  ·  W  ·  ◈  ·  ◈  ·  ◈  ·  NW  ·  ◈  ·  ◈  ·  ◈  ·  ' +
    'N  ·  ◈  ·  ◈  ·  ◈  ·  NE  ·  ◈  ·  ◈  ·  ◈  ·  E  ·  ◈  ·  ◈  ·  ◈  ·  SE  ·  ◈  ·  ◈  ·  ◈  ·  ';

/** Two turns, Purpur's default title, so the window around any facing lies inside the strip. */
export const COMPASS_STRIP = TURN.repeat(2);

/** How many characters of the strip show on each side of the facing. */
const HALF_WIDTH = 25;

/** A yaw in degrees brought into -180 to 180. */
const normalize = (yaw: number): number => ((((yaw + 180) % 360) + 360) % 360) - 180;

/**
 * The boss bar options for a player's facing. The bar is a full blue one, and its text is the part
 * of the strip centered on the facing.
 * @param yaw - The player's yaw in degrees, where 0 faces south and 90 west, as both editions measure it.
 * @returns The text, progress and color to show.
 */
export const compassBarOptions = (yaw: number): Required<BossBarOptions> => {
    const length = COMPASS_STRIP.length;
    const center = Math.trunc(normalize(yaw) * (length / 720) + length / 2);
    return {
        text: COMPASS_STRIP.slice(center - HALF_WIDTH, center + HALF_WIDTH),
        progress: 1,
        color: 'blue'
    };
};
