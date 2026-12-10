/**
 * Java's `/worldborder`: reads and changes the world border of the dimension the command runs in.
 *
 * The tree spells each route and argument as Java's command report does, so the report's routes
 * bind to these executors. Feedback and refusals are Java's `commands.worldborder.*` lines.
 */
import { CommandPermissionLevel } from '@jsprismarine/minecraft';

import type { Coordinate } from '../argumentTypes';
import { columnArgument, floatArgument, integerArgument, timeArgument } from '../argumentTypes';
import type { CommandSource, WorldBorderHost } from '../host';
import type { CommandRegistry } from '../tree';
import type { Context } from './support';
import { answer, arg, command, fail, lit, source, value } from './support';

/**
 * The widest a border can be.
 *
 * @javaSource WorldBorder.MAX_SIZE
 */
const MAX_SIZE = 59_999_968;

/**
 * How far out a border's center can be.
 *
 * @javaSource WorldBorder.MAX_CENTER_COORDINATE
 */
const MAX_CENTER = 29_999_984;

/**
 * Java's `(int)` of a double: toward zero, held within an int, and 0 for NaN.
 *
 * @javaSee WorldBorderCommand.setSize
 */
const javaIntOf = (value: number): number =>
    Number.isNaN(value) ? 0 : Math.trunc(Math.min(2 ** 31 - 1, Math.max(-(2 ** 31), value)));

/**
 * A tick count as seconds to two places, Java's `formatTicksToSeconds`.
 *
 * @javaSource WorldBorderCommand.formatTicksToSeconds
 */
const secondsOf = (ticks: number): string => (ticks / 20).toFixed(2);

/**
 * A double of at least 10 million as Java prints one, in scientific notation with at least one
 * decimal: 59999968 is `5.9999968E7`.
 */
const largeDoubleText = (value: number): string => {
    const [mantissa = '', exponent = ''] = value.toExponential().split('e');
    return `${mantissa.includes('.') ? mantissa : `${mantissa}.0`}E${Number(exponent)}`;
};

/**
 * A float argument's value as Java reads it: rounded to a float, and refused when it is too large
 * for one. Brigadier reads such a decimal as infinity and refuses it as above `FloatArgument.MAX`,
 * so the border never holds a value its save cannot write.
 *
 * @javaSee FloatArgument.MAX
 */
const floatValue = (context: Context, name: string): number => {
    const read = Math.fround(value<number>(context, name));
    if (!Number.isFinite(read)) fail(`Float must not be more than 3.4028235E38, found ${read}`);
    return read;
};

/** The two limits the refusals name, as Java prints them. */
const MAX_SIZE_TEXT = largeDoubleText(MAX_SIZE);
const MAX_CENTER_TEXT = largeDoubleText(MAX_CENTER);

/** The border of the dimension the command runs in. */
const borderOf = (current: CommandSource): WorldBorderHost => current.host.world.worldBorder(current.dimension);

/**
 * Sets the size at once, or over `ticks`, refusing a size it already has or one out of range.
 * Answers with how many blocks the size changed by.
 *
 * @javaSource WorldBorderCommand.setSize
 */
const setSize = (current: CommandSource, size: number, ticks: number): number => {
    const border = borderOf(current);
    const before = border.getSize();
    if (before === size) fail('Nothing changed. The world border is already that size');
    if (size < 1) fail('World border cannot be smaller than 1 block wide');
    if (size > MAX_SIZE) fail(`World border cannot be bigger than ${MAX_SIZE_TEXT} blocks wide`);
    const wide = size.toFixed(1);
    if (ticks > 0) {
        border.lerpSizeBetween(before, size, ticks);
        current.sendFeedback(
            size > before
                ? `Growing the world border to ${wide} block(s) wide over ${secondsOf(ticks)} second(s)`
                : `Shrinking the world border to ${wide} block(s) wide over ${secondsOf(ticks)} second(s)`
        );
    } else {
        border.setSize(size);
        current.sendFeedback(`Set the world border to ${wide} block(s) wide`);
    }
    return javaIntOf(size - before);
};

/**
 * Moves the center to a column, which may be written relative to the source.
 *
 * @javaSource WorldBorderCommand.setCenter
 */
const setCenter = (context: Context): number => {
    const current = source(context);
    const [xCoordinate, zCoordinate] = value<readonly [Coordinate, Coordinate]>(context, 'pos');
    const axis = (coordinate: Coordinate, base: number) =>
        Math.fround(coordinate.mode === 'relative' ? base + coordinate.value : coordinate.value);
    const x = axis(xCoordinate, current.position.x);
    const z = axis(zCoordinate, current.position.z);
    const border = borderOf(current);
    if (border.getCenterX() === x && border.getCenterZ() === z)
        fail('Nothing changed. The world border is already centered there');
    if (Math.abs(x) > MAX_CENTER || Math.abs(z) > MAX_CENTER)
        fail(`World border cannot be further out than ${MAX_CENTER_TEXT} blocks`);
    border.setCenter(x, z);
    return answer(current, 0, `Set the center of the world border to ${x.toFixed(2)}, ${z.toFixed(2)}`);
};

/**
 * Sets the damage per block past the buffer.
 *
 * @javaSource WorldBorderCommand.setDamageAmount
 */
const setDamageAmount = (context: Context): number => {
    const current = source(context);
    const damage = floatValue(context, 'damagePerBlock');
    const border = borderOf(current);
    if (border.getDamagePerBlock() === damage) fail('Nothing changed. The world border damage is already that amount');
    border.setDamagePerBlock(damage);
    return answer(
        current,
        javaIntOf(damage),
        `Set the world border damage to ${damage.toFixed(2)} per block each second`
    );
};

/**
 * Sets the buffer past the border before it hurts.
 *
 * @javaSource WorldBorderCommand.setDamageBuffer
 */
const setDamageBuffer = (context: Context): number => {
    const current = source(context);
    const blocks = floatValue(context, 'distance');
    const border = borderOf(current);
    if (border.getSafeZone() === blocks)
        fail('Nothing changed. The world border damage buffer is already that distance');
    border.setSafeZone(blocks);
    return answer(current, javaIntOf(blocks), `Set the world border damage buffer to ${blocks.toFixed(2)} block(s)`);
};

/**
 * Sets how many ticks before a shrinking border arrives a client is warned.
 *
 * @javaSource WorldBorderCommand.setWarningTime
 */
const setWarningTime = (context: Context): number => {
    const current = source(context);
    const ticks = value<number>(context, 'time');
    const border = borderOf(current);
    if (border.getWarningTime() === ticks)
        fail('Nothing changed. The world border warning is already that amount of time');
    border.setWarningTime(ticks);
    return answer(current, ticks, `Set the world border warning time to ${secondsOf(ticks)} second(s)`);
};

/**
 * Sets how many blocks from the border a client is warned.
 *
 * @javaSource WorldBorderCommand.setWarningDistance
 */
const setWarningDistance = (context: Context): number => {
    const current = source(context);
    const blocks = value<number>(context, 'distance');
    const border = borderOf(current);
    if (border.getWarningBlocks() === blocks)
        fail('Nothing changed. The world border warning is already that distance');
    border.setWarningBlocks(blocks);
    return answer(current, blocks, `Set the world border warning distance to ${blocks} block(s)`);
};

/**
 * Says how wide the border is, and answers with that width rounded.
 *
 * @javaSource WorldBorderCommand.getSize
 */
const getSize = (context: Context): number => {
    const current = source(context);
    const size = borderOf(current).getSize();
    return answer(current, Math.floor(size + 0.5), `The world border is currently ${size.toFixed(0)} block(s) wide`);
};

/**
 * Registers `/worldborder`: `add`, `center`, `damage amount`, `damage buffer`, `get`, `set`,
 * `warning distance` and `warning time`. `add` with a time adds it to what a change in progress
 * has left.
 *
 * @javaSource WorldBorderCommand.register
 */
export const registerWorldBorder = (registry: CommandRegistry<CommandSource>): void => {
    const distance = () => floatArgument({ min: -MAX_SIZE, max: MAX_SIZE });
    registry.register(
        lit('worldborder')
            .then(
                lit('add').then(
                    arg('distance', distance())
                        .executes(
                            command((context) => {
                                const current = source(context);
                                const border = borderOf(current);
                                return setSize(current, border.getSize() + value<number>(context, 'distance'), 0);
                            })
                        )
                        .then(
                            arg('time', timeArgument({ min: 0 })).executes(
                                command((context) => {
                                    const current = source(context);
                                    const border = borderOf(current);
                                    return setSize(
                                        current,
                                        border.getSize() + value<number>(context, 'distance'),
                                        border.getLerpTime() + value<number>(context, 'time')
                                    );
                                })
                            )
                        )
                )
            )
            .then(
                lit('set').then(
                    arg('distance', distance())
                        .executes(command((context) => setSize(source(context), value(context, 'distance'), 0)))
                        .then(
                            arg('time', timeArgument({ min: 0 })).executes(
                                command((context) =>
                                    setSize(source(context), value(context, 'distance'), value(context, 'time'))
                                )
                            )
                        )
                )
            )
            .then(lit('center').then(arg('pos', columnArgument()).executes(command(setCenter))))
            .then(
                lit('damage')
                    .then(
                        lit('amount').then(
                            arg('damagePerBlock', floatArgument({ min: 0 })).executes(command(setDamageAmount))
                        )
                    )
                    .then(
                        lit('buffer').then(
                            arg('distance', floatArgument({ min: 0 })).executes(command(setDamageBuffer))
                        )
                    )
            )
            .then(lit('get').executes(command(getSize)))
            .then(
                lit('warning')
                    .then(
                        lit('distance').then(
                            arg('distance', integerArgument({ min: 0 })).executes(command(setWarningDistance))
                        )
                    )
                    .then(lit('time').then(arg('time', timeArgument({ min: 0 })).executes(command(setWarningTime))))
            ),
        {
            description: 'Manages the world border.',
            permissionLevel: CommandPermissionLevel.GAME_DIRECTORS,
            requiresCheats: true
        }
    );
};
