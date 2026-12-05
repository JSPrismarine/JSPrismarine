/**
 * A behavior pack script's `@minecraft/server-ui` form as the Java dialog that shows it, and a
 * dialog's click as the answer a Bedrock client would have sent, so the scripts read a Java
 * player's answer exactly as a Bedrock player's. `docs/plans/java-form-dialogs.md` explains the
 * mapping and what a dialog cannot show.
 *
 * The form arrives as the JSON Bedrock Dedicated Server writes (`@jsprismarine/script-host`'s
 * `buildForm`): an action form is `type: "form"`, a modal form `custom_form` and a message form
 * `modal`. Every button a dialog shows sends {@link FORM_CLICK_ID} with a payload naming the form,
 * so a click on a dialog that was replaced or cleared reads as no answer.
 */
import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import type { JavaText } from '@jsprismarine/protocol/java/wire/javaTypes';

import { isRecord } from '../../utils/isRecord';
import { javaRawTextValueOf } from './javaRawText';

/** The id every form dialog's buttons send. */
export const FORM_CLICK_ID = 'jsprismarine:form';

/** The cancel reasons a Bedrock client sends, as the Script API's `FormCancelationReason` numbers them. */
export const FormCancelReason = { UserClosed: 0, UserBusy: 1 } as const;

/**
 * The most characters a dialog's text field takes. Java's own default is 32, and the client's
 * payload is limited to 32 KiB of NBT, so a form of many fields still fits.
 * @javaSee ServerboundCustomClickActionPacket.UNTRUSTED_TAG_CODEC
 */
export const TEXT_FIELD_LENGTH = 256;

/** A form's answer, as a Bedrock client's `ModalFormResponsePacket` carries it. */
export interface JavaFormAnswer {
    readonly formId: number;
    /** The answer's JSON, or null for a form closed without one. */
    readonly response: string | null;
    /** Why the form closed without an answer, or null when it has one. */
    readonly cancelReason: number | null;
}

/** What a Java player's forms need of the player's session. */
export interface JavaFormHost {
    /** Whether the player is too busy to be shown a form: a container screen is open. */
    busy(): boolean;
    /** Answers a form in the player's place, as the `answerForm` intent the client's answer runs. */
    answer(answer: JavaFormAnswer): void;
}

/** One element of a modal form, as its answer is read. */
type ModalElement =
    | { readonly kind: 'input' }
    | { readonly kind: 'toggle' }
    | { readonly kind: 'slider'; readonly min: number; readonly max: number; readonly step: number }
    | { readonly kind: 'dropdown'; readonly options: number }
    /** A header, label or divider, which a Bedrock client answers with `null`. */
    | { readonly kind: 'text' };

/** A form a dialog shows, with what its answer is read against. */
export type FormDialog =
    | { readonly formId: number; readonly kind: 'action'; readonly buttons: number }
    | { readonly formId: number; readonly kind: 'message' }
    | { readonly formId: number; readonly kind: 'modal'; readonly elements: readonly ModalElement[] };

/** An NBT value, as `NBTTagCompound` keeps one. */
type Tag = Types.StringVal | Types.ByteVal | Types.NumberVal | Types.FloatVal | NBTTagCompound | Set<Tag>;

/** A compound of the entries given, leaving out the undefined ones. */
const compoundOf = (name: string, entries: Readonly<Record<string, Tag | undefined>>): NBTTagCompound => {
    const compound = new NBTTagCompound(name);
    for (const [key, value] of Object.entries(entries)) {
        if (value === undefined) continue;
        // A compound is kept under its own name, which must be the key.
        if (value instanceof NBTTagCompound) value.setName(key);
        compound.addValue(key, value);
    }
    return compound;
};

/** A text component as NBT: a string, or a compound for a translation, as `textComponent` writes it. */
const textTag = (text: JavaText): Tag => {
    if (typeof text === 'string') return new Types.StringVal(text);
    return compoundOf('', {
        translate: new Types.StringVal(text.translate),
        fallback: text.fallback === undefined ? undefined : new Types.StringVal(text.fallback),
        // A list holds one tag type, so each argument is a compound: plain text under `text`.
        with:
            text.with === undefined || text.with.length === 0
                ? undefined
                : new Set(
                      text.with.map((argument) =>
                          typeof argument === 'string'
                              ? compoundOf('', { text: new Types.StringVal(argument) })
                              : textTag(argument)
                      )
                  )
    });
};

/** A form's text, a string or a `rawtext` object, as Java text. */
const formTextOf = (value: unknown): JavaText => {
    if (typeof value === 'string') return value;
    return javaRawTextValueOf(value) ?? '';
};

/** A number in the form's JSON, or the fallback. */
const numberOf = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** The label a dialog's exit button shows, which Escape presses too. */
const EXIT_LABEL: JavaText = { translate: 'gui.cancel' };

/** A modal form's submit button when the form names none. */
const SUBMIT_LABEL: JavaText = { translate: 'gui.done' };

/** A button that sends {@link FORM_CLICK_ID} with a fixed payload. */
const staticButton = (label: JavaText, payload: NBTTagCompound): NBTTagCompound =>
    compoundOf('', {
        label: textTag(label),
        action: compoundOf('', {
            type: new Types.StringVal('minecraft:custom'),
            id: new Types.StringVal(FORM_CLICK_ID),
            payload
        })
    });

/** The payload of a button: the form's id and what the button adds. */
const payloadOf = (formId: number, entries: Readonly<Record<string, Tag>>): NBTTagCompound =>
    compoundOf('', { form: new Types.NumberVal(formId | 0), ...entries });

/** The exit button, which answers the form as closed. Escape presses it too. */
const exitButton = (formId: number): NBTTagCompound =>
    staticButton(EXIT_LABEL, payloadOf(formId, { closed: new Types.ByteVal(1) }));

/** A body of plain messages, one per text, or none. */
const bodyOf = (texts: readonly JavaText[]): Set<Tag> | undefined => {
    const shown = texts.filter((text) => text !== '');
    if (shown.length === 0) return undefined;
    return new Set(
        shown.map((contents) =>
            compoundOf('', { type: new Types.StringVal('minecraft:plain_message'), contents: textTag(contents) })
        )
    );
};

/** A dialog of buttons in one column, the way a Bedrock form lists them, with an exit button. */
const multiAction = (
    formId: number,
    title: JavaText,
    body: readonly JavaText[],
    actions: readonly NBTTagCompound[],
    inputs?: Set<Tag>
): NBTTagCompound =>
    compoundOf('', {
        type: new Types.StringVal('minecraft:multi_action'),
        title: textTag(title),
        body: bodyOf(body),
        inputs,
        actions: new Set(actions),
        columns: new Types.NumberVal(1),
        exit_action: exitButton(formId)
    });

/** The texts of a header or label element, which a dialog shows in its body. */
const elementText = (element: Readonly<Record<string, unknown>>): JavaText | undefined =>
    element.type === 'header' || element.type === 'label' ? formTextOf(element.text) : undefined;

/** The elements of a form's JSON, which is null for a form with none. */
const elementsOf = (value: unknown): Readonly<Record<string, unknown>>[] =>
    Array.isArray(value) ? value.filter(isRecord) : [];

/**
 * An action form: one button per button, in order. A form with no buttons is a notice whose one
 * button closes it, since a multi-action dialog needs a button.
 */
const actionDialog = (formId: number, form: Readonly<Record<string, unknown>>) => {
    const elements = elementsOf(form.elements);
    const body = [formTextOf(form.content), ...elements.flatMap((element) => elementText(element) ?? [])];
    const buttons = elements.filter((element) => element.type === 'button');
    const dialog: FormDialog = { formId, kind: 'action', buttons: buttons.length };
    if (buttons.length === 0) {
        return {
            form: dialog,
            dialog: compoundOf('', {
                type: new Types.StringVal('minecraft:notice'),
                title: textTag(formTextOf(form.title)),
                body: bodyOf(body),
                action: exitButton(formId)
            })
        };
    }
    const actions = buttons.map((button, index) =>
        staticButton(formTextOf(button.text), payloadOf(formId, { button: new Types.NumberVal(index) }))
    );
    return { form: dialog, dialog: multiAction(formId, formTextOf(form.title), body, actions) };
};

/** A message form: `button1` above `button2`, as a Bedrock client lists them. */
const messageDialog = (formId: number, form: Readonly<Record<string, unknown>>) => {
    const actions = [form.button1, form.button2].map((text, index) =>
        staticButton(formTextOf(text), payloadOf(formId, { button: new Types.NumberVal(index) }))
    );
    return {
        form: { formId, kind: 'message' } satisfies FormDialog,
        dialog: multiAction(formId, formTextOf(form.title), [formTextOf(form.content)], actions)
    };
};

/** The key a modal form's element's value goes under in the submit button's payload. */
const keyOf = (index: number): string => `v${index}`;

/** One modal form element as a dialog input, or undefined for one shown in the body or not at all. */
const modalInput = (
    element: Readonly<Record<string, unknown>>,
    key: string
): { readonly input?: NBTTagCompound; readonly read: ModalElement } => {
    const label = textTag(formTextOf(element.text));
    const typed = (type: string, entries: Readonly<Record<string, Tag | undefined>>): NBTTagCompound =>
        compoundOf('', {
            type: new Types.StringVal(`minecraft:${type}`),
            key: new Types.StringVal(key),
            label,
            ...entries
        });
    switch (element.type) {
        case 'input': {
            const initial = formTextOf(element.default);
            // A text input's initial value is a plain string, so a translation starts it empty.
            const text = typeof initial === 'string' ? initial : '';
            return {
                input: typed('text', {
                    initial: new Types.StringVal(text),
                    max_length: new Types.NumberVal(Math.max(TEXT_FIELD_LENGTH, text.length))
                }),
                read: { kind: 'input' }
            };
        }
        case 'toggle':
            return {
                input: typed('boolean', { initial: new Types.ByteVal(element.default === true ? 1 : 0) }),
                read: { kind: 'toggle' }
            };
        case 'slider': {
            const min = numberOf(element.min, 0);
            const max = Math.max(min, numberOf(element.max, min));
            const step = numberOf(element.step, 0);
            // Java starts a slider in the middle; Bedrock starts one at its minimum.
            const initial = Math.min(max, Math.max(min, numberOf(element.default, min)));
            return {
                input: typed('number_range', {
                    start: new Types.FloatVal(min),
                    end: new Types.FloatVal(max),
                    step: step > 0 ? new Types.FloatVal(step) : undefined,
                    initial: new Types.FloatVal(initial)
                }),
                read: { kind: 'slider', min, max, step }
            };
        }
        case 'dropdown': {
            const options = Array.isArray(element.options) ? element.options : [];
            // Java needs an option to show; a dropdown with none answers its first.
            if (options.length === 0) return { read: { kind: 'dropdown', options: 0 } };
            const selected = numberOf(element.default, 0);
            return {
                input: typed('single_option', {
                    options: new Set(
                        options.map((option: unknown, index) =>
                            compoundOf('', {
                                id: new Types.StringVal(String(index)),
                                display: textTag(formTextOf(option)),
                                initial: index === selected ? new Types.ByteVal(1) : undefined
                            })
                        )
                    )
                }),
                read: { kind: 'dropdown', options: options.length }
            };
        }
        default:
            return { read: { kind: 'text' } };
    }
};

/**
 * A modal form: an input per element and one submit button, whose `minecraft:dynamic/custom`
 * action puts each input's value in its payload. Headers and labels join the body, above the
 * inputs, and dividers are left out.
 */
const modalDialog = (formId: number, form: Readonly<Record<string, unknown>>) => {
    const elements = elementsOf(form.content);
    const read: ModalElement[] = [];
    const inputs: NBTTagCompound[] = [];
    elements.forEach((element, index) => {
        const { input, read: reading } = modalInput(element, keyOf(index));
        read.push(reading);
        if (input !== undefined) inputs.push(input);
    });
    const submit = compoundOf('', {
        label: textTag(form.submit === undefined ? SUBMIT_LABEL : formTextOf(form.submit)),
        action: compoundOf('', {
            type: new Types.StringVal('minecraft:dynamic/custom'),
            id: new Types.StringVal(FORM_CLICK_ID),
            additions: payloadOf(formId, {})
        })
    });
    const body = elements.flatMap((element) => elementText(element) ?? []);
    return {
        form: { formId, kind: 'modal', elements: read } satisfies FormDialog,
        dialog: multiAction(
            formId,
            formTextOf(form.title),
            body,
            [submit],
            inputs.length === 0 ? undefined : new Set(inputs)
        )
    };
};

/**
 * The dialog that shows a form, and what its answer is read against.
 * @param formId - The id the form's answer names.
 * @param json - The form as Bedrock Dedicated Server writes it.
 * @returns The dialog, or undefined for JSON that is no form.
 */
export const javaFormDialogOf = (
    formId: number,
    json: string
): { readonly dialog: NBTTagCompound; readonly form: FormDialog } | undefined => {
    let parsed: unknown;
    try {
        // The script host wrote it; a form is never code.
        parsed = JSON.parse(json);
    } catch {
        return undefined;
    }
    if (!isRecord(parsed)) return undefined;
    if (parsed.type === 'form') return actionDialog(formId, parsed);
    if (parsed.type === 'modal') return messageDialog(formId, parsed);
    if (parsed.type === 'custom_form') return modalDialog(formId, parsed);
    return undefined;
};

/** An answer the scripts read as malformed, for a payload that does not fit its form. */
const malformed = (formId: number): JavaFormAnswer => ({ formId, response: 'null', cancelReason: null });

/** A slider's value, on the slider's steps and within its range, without the float's noise. */
const sliderValue = (value: number, { min, max, step }: { min: number; max: number; step: number }): number => {
    const stepped = step > 0 ? min + Math.round((value - min) / step) * step : value;
    // A float has about seven significant digits; the rest is the float's rounding, not the player's pick.
    return Number(Math.min(max, Math.max(min, stepped)).toPrecision(7));
};

/** A modal form's answer: one value per element, in order, as a Bedrock client sends it. */
const modalValues = (elements: readonly ModalElement[], payload: NBTTagCompound): unknown[] | undefined => {
    const values: unknown[] = [];
    for (const [index, element] of elements.entries()) {
        const value: unknown = payload.children.get(keyOf(index));
        switch (element.kind) {
            case 'text':
                values.push(null);
                break;
            case 'input':
                if (!(value instanceof Types.StringVal)) return undefined;
                values.push(value.getValue());
                break;
            case 'toggle':
                if (!(value instanceof Types.ByteVal)) return undefined;
                values.push(value.getValue() !== 0);
                break;
            case 'slider':
                if (!(value instanceof Types.FloatVal)) return undefined;
                values.push(sliderValue(value.getValue(), element));
                break;
            case 'dropdown': {
                if (element.options === 0) {
                    values.push(0);
                    break;
                }
                const picked = value instanceof Types.StringVal ? Number(value.getValue()) : Number.NaN;
                if (!Number.isInteger(picked) || picked < 0 || picked >= element.options) return undefined;
                values.push(picked);
                break;
            }
        }
    }
    return values;
};

/**
 * The answer a click on a form's dialog gives, as a Bedrock client would have sent it. A payload
 * that names another form is no answer, since its dialog is gone; one that names this form but
 * does not fit it answers as malformed, which rejects `show()` as a Bedrock client's would.
 * @param form - The form the player has open.
 * @param payload - The click's payload.
 * @returns The answer, or undefined when the click is not one.
 */
export const javaFormAnswerOf = (form: FormDialog, payload: NBTTagCompound | null): JavaFormAnswer | undefined => {
    const { formId } = form;
    const named: unknown = payload?.children.get('form');
    if (payload === null || !(named instanceof Types.NumberVal) || named.getValue() !== (formId | 0)) return undefined;
    if (payload.getByte('closed', 0) !== 0)
        return { formId, response: null, cancelReason: FormCancelReason.UserClosed };
    if (form.kind === 'modal') {
        const values = modalValues(form.elements, payload);
        return values === undefined
            ? malformed(formId)
            : { formId, response: JSON.stringify(values), cancelReason: null };
    }
    const pressed: unknown = payload.children.get('button');
    const button = pressed instanceof Types.NumberVal ? pressed.getValue() : -1;
    const buttons = form.kind === 'action' ? form.buttons : 2;
    if (button < 0 || button >= buttons) return malformed(formId);
    // A Bedrock client answers a message form's first button with true and its second with false.
    const response = form.kind === 'action' ? String(button) : String(button === 0);
    return { formId, response, cancelReason: null };
};
