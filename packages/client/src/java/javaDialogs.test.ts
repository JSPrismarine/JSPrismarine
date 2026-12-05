import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { describe, expect, it } from 'vitest';

import { javaDialogButtonClick, javaDialogEscapeClick } from './javaDialogs';

type Entry = Types.StringVal | Types.ByteVal | Types.NumberVal | Types.FloatVal | NBTTagCompound | Set<NBTTagCompound>;

/** A compound of the entries given, each nested compound under its key. */
const compound = (entries: Readonly<Record<string, Entry>>): NBTTagCompound => {
    const made = new NBTTagCompound('');
    for (const [key, value] of Object.entries(entries)) {
        if (value instanceof NBTTagCompound) value.setName(key);
        made.addValue(key, value);
    }
    return made;
};
const text = (value: string) => new Types.StringVal(value);

/** A compound's entries as plain values. */
const plainOf = (tag: NBTTagCompound | null | undefined): Record<string, unknown> =>
    Object.fromEntries(
        [...(tag?.entries() ?? [])].map(([key, value]) => [
            key,
            value instanceof NBTTagCompound
                ? plainOf(value)
                : value instanceof Types.StringVal ||
                    value instanceof Types.NumberVal ||
                    value instanceof Types.ByteVal ||
                    value instanceof Types.FloatVal
                  ? value.getValue()
                  : value
        ])
    );

const custom = (payload: NBTTagCompound) =>
    compound({ type: text('minecraft:custom'), id: text('example:click'), payload });

const DIALOG = compound({
    type: text('minecraft:multi_action'),
    inputs: new Set([
        compound({ type: text('minecraft:text'), key: text('name'), initial: text('Steve') }),
        compound({ type: text('minecraft:boolean'), key: text('loud'), initial: new Types.ByteVal(1) }),
        compound({
            type: text('minecraft:number_range'),
            key: text('volume'),
            start: new Types.FloatVal(0),
            end: new Types.FloatVal(10)
        }),
        compound({
            type: text('minecraft:single_option'),
            key: text('color'),
            options: new Set([
                compound({ id: text('red') }),
                compound({ id: text('green'), initial: new Types.ByteVal(1) })
            ])
        })
    ]),
    actions: new Set([
        compound({
            action: compound({
                type: text('minecraft:dynamic/custom'),
                id: text('example:submit'),
                additions: compound({ form: new Types.NumberVal(4) })
            })
        }),
        compound({ action: custom(compound({ button: new Types.NumberVal(1) })) })
    ]),
    exit_action: compound({ action: custom(compound({ closed: new Types.ByteVal(1) })) })
});

describe('a dialog button press', () => {
    it("sends a custom action's payload as it is", () => {
        const click = javaDialogButtonClick(DIALOG, 1);

        expect(click?.id).toBe('example:click');
        expect(plainOf(click?.payload)).toEqual({ button: 1 });
    });

    it('adds every input to a dynamic action, the ones the player left at their initial values', () => {
        const click = javaDialogButtonClick(DIALOG, 0, { name: 'Alex', volume: 7 });

        expect(click?.id).toBe('example:submit');
        expect(plainOf(click?.payload)).toEqual({ form: 4, name: 'Alex', loud: 1, volume: 7, color: 'green' });
    });

    it('runs the exit button for Escape, and nothing for a button that is not there', () => {
        expect(plainOf(javaDialogEscapeClick(DIALOG)?.payload)).toEqual({ closed: 1 });
        expect(javaDialogButtonClick(DIALOG, 2)).toBeUndefined();
    });
});
