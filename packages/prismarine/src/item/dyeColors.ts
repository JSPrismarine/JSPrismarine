/**
 * Java's two RGB colors for each dye: the one it tints leather and wool with, and the one a
 * firework explodes in. The two differ for every dye: white dyes leather `0xF9FFFE` and makes a
 * `0xF0F0F0` firework. 26.3's `DyeColor` kept both; 26.4 keeps them in `CommonColors` and
 * `FireworkExplosion`, with the same values.
 */
import { DYE_COLORS } from '@jsprismarine/loot';
import { javaDyeColorIndexOf } from '@jsprismarine/mapping';

/**
 * The sixteen default firework colors, by dye in `DyeColor` order, which 26.3 kept as
 * `DyeColor.fireworkColor`.
 *
 * @javaSource DyeColor.$VALUES
 * @javaSee FireworkExplosion.DEFAULT_COLOR_TINTS
 */
const FIREWORK_COLORS: Readonly<Record<string, number>> = {
    white: 15790320,
    orange: 15435844,
    magenta: 12801229,
    light_blue: 6719955,
    yellow: 14602026,
    lime: 4312372,
    pink: 14188952,
    gray: 4408131,
    light_gray: 11250603,
    cyan: 2651799,
    purple: 8073150,
    blue: 2437522,
    brown: 5320730,
    green: 3887386,
    red: 11743532,
    black: 1973019
};

/**
 * Every dye's firework color in Java's `DyeColor` order, which the table above keeps, for a draw
 * of a random dye as `Util.getRandom(DyeColor.values(), random)` makes one.
 */
export const DYE_FIREWORK_COLORS: readonly number[] = Object.values(FIREWORK_COLORS);

/**
 * The color a dye tints leather armor with, Java's `CommonColors.TEXTURE_TINT_COLORS` entry for it.
 *
 * @javaSee CommonColors.TEXTURE_TINT_COLORS
 */
export const dyeTextureRgb = (dyeColor: string): number | undefined => {
    const index = javaDyeColorIndexOf(dyeColor);
    return index === undefined ? undefined : DYE_COLORS[index];
};

/**
 * The color a dye gives a firework star, Java's `FireworkExplosion.defaultFireworkTint`.
 *
 * @javaSee FireworkExplosion.defaultFireworkTint
 */
export const dyeFireworkRgb = (dyeColor: string): number | undefined => FIREWORK_COLORS[dyeColor];

/**
 * The dye whose firework color is nearest an RGB value.
 *
 * Bedrock numbers a firework's colors by dye rather than storing RGB, so a color a command
 * wrote that no dye makes goes out as the closest dye's.
 */
export const nearestFireworkDye = (rgb: number): string => {
    let best = 'white';
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const [dye, candidate] of Object.entries(FIREWORK_COLORS)) {
        const red = ((candidate >> 16) & 0xff) - ((rgb >> 16) & 0xff);
        const green = ((candidate >> 8) & 0xff) - ((rgb >> 8) & 0xff);
        const blue = (candidate & 0xff) - (rgb & 0xff);
        const distance = red * red + green * green + blue * blue;
        if (distance < bestDistance) {
            best = dye;
            bestDistance = distance;
        }
    }
    return best;
};
