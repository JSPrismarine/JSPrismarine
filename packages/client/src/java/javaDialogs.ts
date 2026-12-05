/**
 * What a vanilla Java client sends when the player presses a dialog's button: the button's
 * `minecraft:custom` action as it is, or a `minecraft:dynamic/custom` action's additions with each
 * of the dialog's inputs added under its key. Escape presses a multi-action dialog's exit button,
 * or a notice's one button.
 */
import { NBTTagCompound, Types } from '@jsprismarine/nbt';

/** A value the player sets an input to: text, a check box, a slider's number or an option's id. */
export type JavaDialogInputValue = string | boolean | number;

/** A button press as `Custom Click Action` carries it. */
export interface JavaDialogClick {
    readonly id: string;
    readonly payload: NBTTagCompound | null;
}

/** The compounds of a list, in order. */
const compoundsOf = (list: unknown): NBTTagCompound[] =>
    list instanceof Set ? [...list].filter((entry): entry is NBTTagCompound => entry instanceof NBTTagCompound) : [];

/** A copy of a compound under a new name, its entries shared. */
const copyOf = (compound: NBTTagCompound | null | undefined): NBTTagCompound => {
    const copy = new NBTTagCompound('');
    for (const [key, value] of compound?.entries() ?? []) copy.addValue(key, value);
    return copy;
};

/** The value an input holds: the one the player set, or the input's own initial value. */
const inputValue = (input: NBTTagCompound, set: JavaDialogInputValue | undefined): unknown => {
    switch (input.getString('type', '')) {
        case 'minecraft:text':
            return new Types.StringVal(typeof set === 'string' ? set : input.getString('initial', ''));
        case 'minecraft:boolean':
            return new Types.ByteVal((typeof set === 'boolean' ? set : input.getByte('initial', 0) !== 0) ? 1 : 0);
        case 'minecraft:number_range': {
            const start = input.getFloat('start', 0);
            const end = input.getFloat('end', 0);
            return new Types.FloatVal(typeof set === 'number' ? set : input.getFloat('initial', (start + end) / 2));
        }
        case 'minecraft:single_option': {
            const options = compoundsOf(input.getList('options', false));
            const initial = options.find((option) => option.getByte('initial', 0) !== 0) ?? options[0];
            return new Types.StringVal(typeof set === 'string' ? set : (initial?.getString('id', '') ?? ''));
        }
        default:
            return undefined;
    }
};

/**
 * The click a button's action sends, or undefined for an action that sends none.
 * @param dialog - The dialog the button is on.
 * @param button - The button.
 * @param values - What the player set the inputs to, by key; the rest keep their initial values.
 */
const clickOf = (
    dialog: NBTTagCompound,
    button: NBTTagCompound | undefined,
    values: Readonly<Record<string, JavaDialogInputValue>>
): JavaDialogClick | undefined => {
    const action = button?.getCompound('action', false);
    if (action === null || action === undefined) return undefined;
    const id = action.getString('id', '');
    const type = action.getString('type', '');
    if (type === 'minecraft:custom') {
        const payload: unknown = action.children.get('payload');
        return { id, payload: payload instanceof NBTTagCompound ? copyOf(payload) : null };
    }
    if (type !== 'minecraft:dynamic/custom') return undefined;
    const payload = copyOf(action.getCompound('additions', false));
    for (const input of compoundsOf(dialog.getList('inputs', false))) {
        const key = input.getString('key', '');
        const value = inputValue(input, values[key]);
        if (value !== undefined) payload.addValue(key, value);
    }
    return { id, payload };
};

/**
 * The click a dialog's button sends.
 * @param dialog - The dialog.
 * @param index - The button's place among a multi-action dialog's actions; a notice has one, 0.
 * @param values - What the player set the inputs to, by key.
 * @returns The click, or undefined for a button that sends none or is not there.
 */
export const javaDialogButtonClick = (
    dialog: NBTTagCompound,
    index: number,
    values: Readonly<Record<string, JavaDialogInputValue>> = {}
): JavaDialogClick | undefined => {
    if (dialog.getString('type', '') === 'minecraft:notice') {
        return index === 0 ? clickOf(dialog, dialog.getCompound('action', false) ?? undefined, values) : undefined;
    }
    return clickOf(dialog, compoundsOf(dialog.getList('actions', false))[index], values);
};

/**
 * The click Escape sends: a multi-action dialog's exit button, or a notice's one button.
 * @param dialog - The dialog.
 * @returns The click, or undefined for a dialog Escape closes without one.
 */
export const javaDialogEscapeClick = (dialog: NBTTagCompound): JavaDialogClick | undefined => {
    if (dialog.getByte('can_close_with_escape', 1) === 0) return undefined;
    const exit =
        dialog.getString('type', '') === 'minecraft:notice'
            ? dialog.getCompound('action', false)
            : dialog.getCompound('exit_action', false);
    return clickOf(dialog, exit ?? undefined, {});
};
