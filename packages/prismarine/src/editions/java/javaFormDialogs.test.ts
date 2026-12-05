import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { describe, expect, it } from 'vitest';

import type { JavaFormAnswer } from './javaFormDialogs';
import { FORM_CLICK_ID, FormCancelReason, javaFormAnswerOf, javaFormDialogOf } from './javaFormDialogs';
import { JavaPresenter } from './JavaPresenter';

/** A tag as plain data, so a dialog reads as the JSON a datapack would write it in. */
const plainOf = (tag: unknown): unknown => {
    if (tag instanceof NBTTagCompound) return Object.fromEntries([...tag.entries()].map(([k, v]) => [k, plainOf(v)]));
    if (tag instanceof Set) return [...tag].map(plainOf);
    if (tag instanceof Types.ByteVal) return tag.getValue() !== 0;
    if (tag instanceof Types.StringVal || tag instanceof Types.NumberVal || tag instanceof Types.FloatVal) {
        return tag.getValue();
    }
    return tag;
};

/** A click's payload, as a client builds it from a button's payload and the dialog's inputs. */
const payload = (
    entries: Readonly<Record<string, Types.StringVal | Types.NumberVal | Types.ByteVal | Types.FloatVal>>
) => {
    const compound = new NBTTagCompound('');
    for (const [key, value] of Object.entries(entries)) compound.addValue(key, value);
    return compound;
};

/** The payload a dialog's button sends, read off the dialog as a client reads it. */
const buttonPayload = (dialog: NBTTagCompound | undefined, index: number): unknown => {
    const button: unknown = [...(dialog?.getList('actions', false) ?? [])][index];
    if (!(button instanceof NBTTagCompound)) return undefined;
    return plainOf(button.getCompound('action', false)?.getCompound('payload', false));
};

// The forms as the script host writes them, byte for byte as Bedrock Dedicated Server does.
const ACTION =
    '{"content":"Choose","elements":[{"text":"Shop","type":"header"},{"image":null,"text":"a","type":"button"},' +
    '{"image":{"data":"textures/x","type":"path"},"text":{"rawtext":[{"translate":"gui.done"}]},"type":"button"}],' +
    '"title":"Pick","type":"form"}\n';
const EMPTY_ACTION = '{"content":"Nothing to pick","elements":null,"title":"Pick","type":"form"}\n';
const MESSAGE = '{"button1":"Yes","button2":"No","content":"Sure?","title":"Ask","type":"modal"}\n';
const MODAL =
    '{"content":[{"text":"About you","type":"label"},{"default":"Steve","placeholder":"name","text":"Name","type":"input"},' +
    '{"default":true,"text":"Loud","type":"toggle"},' +
    '{"default":3,"max":10.0,"min":0.0,"step":0.5000000,"text":"Volume","timeout":100.0,"type":"slider"},' +
    '{"default":1,"options":["red","green"],"text":"Color","type":"dropdown"},{"text":"","type":"divider"}],' +
    '"icon":null,"submit":"Send","title":"Settings","type":"custom_form"}\n';

describe('a form as a Java dialog', () => {
    it("lists an action form's buttons in one column, with its header in the body and an exit button", () => {
        const shown = javaFormDialogOf(5, ACTION);
        const dialog = plainOf(shown?.dialog);

        expect(dialog).toMatchObject({
            type: 'minecraft:multi_action',
            title: 'Pick',
            body: [
                { type: 'minecraft:plain_message', contents: 'Choose' },
                { type: 'minecraft:plain_message', contents: 'Shop' }
            ],
            columns: 1,
            actions: [{ label: 'a' }, { label: { translate: 'gui.done' } }],
            exit_action: {
                label: { translate: 'gui.cancel' },
                action: { type: 'minecraft:custom', id: FORM_CLICK_ID, payload: { form: 5, closed: true } }
            }
        });
        expect(buttonPayload(shown?.dialog, 1)).toEqual({ form: 5, button: 1 });
    });

    it('shows an action form without buttons as a notice that closes it', () => {
        expect(plainOf(javaFormDialogOf(2, EMPTY_ACTION)?.dialog)).toMatchObject({
            type: 'minecraft:notice',
            body: [{ contents: 'Nothing to pick' }],
            action: { action: { payload: { form: 2, closed: true } } }
        });
    });

    it("puts a message form's first button above its second", () => {
        const shown = javaFormDialogOf(3, MESSAGE);

        expect(plainOf(shown?.dialog)).toMatchObject({
            actions: [{ label: 'Yes' }, { label: 'No' }],
            body: [{ contents: 'Sure?' }]
        });
        expect(buttonPayload(shown?.dialog, 0)).toEqual({ form: 3, button: 0 });
    });

    it('gives a modal form one input per element and a submit button that sends them all', () => {
        const dialog = plainOf(javaFormDialogOf(4, MODAL)?.dialog);

        expect(dialog).toMatchObject({
            title: 'Settings',
            body: [{ contents: 'About you' }],
            inputs: [
                { type: 'minecraft:text', key: 'v1', label: 'Name', initial: 'Steve', max_length: 256 },
                { type: 'minecraft:boolean', key: 'v2', label: 'Loud', initial: true },
                {
                    type: 'minecraft:number_range',
                    key: 'v3',
                    label: 'Volume',
                    start: 0,
                    end: 10,
                    step: 0.5,
                    initial: 3
                },
                {
                    type: 'minecraft:single_option',
                    key: 'v4',
                    options: [
                        { id: '0', display: 'red' },
                        { id: '1', display: 'green', initial: true }
                    ]
                }
            ],
            actions: [
                {
                    label: 'Send',
                    action: { type: 'minecraft:dynamic/custom', id: FORM_CLICK_ID, additions: { form: 4 } }
                }
            ]
        });
    });

    it('shows no dialog for JSON that is no form', () => {
        expect(javaFormDialogOf(1, '{"type":"something"}')).toBeUndefined();
        expect(javaFormDialogOf(1, 'not json')).toBeUndefined();
    });
});

describe("a dialog's click as a form's answer", () => {
    const action = javaFormDialogOf(5, ACTION)!.form;
    const message = javaFormDialogOf(3, MESSAGE)!.form;
    const modal = javaFormDialogOf(4, MODAL)!.form;
    const answered = (formId: number, response: string | null, cancelReason: number | null): JavaFormAnswer => ({
        formId,
        response,
        cancelReason
    });

    it("answers an action form with the button's index among the buttons", () => {
        expect(
            javaFormAnswerOf(action, payload({ form: new Types.NumberVal(5), button: new Types.NumberVal(1) }))
        ).toEqual(answered(5, '1', null));
    });

    it('answers a message form as a Bedrock client does: true for the first button, false for the second', () => {
        const pressed = (button: number) =>
            javaFormAnswerOf(message, payload({ form: new Types.NumberVal(3), button: new Types.NumberVal(button) }));

        expect(pressed(0)).toEqual(answered(3, 'true', null));
        expect(pressed(1)).toEqual(answered(3, 'false', null));
    });

    it('answers a modal form with a value per element, null for a label, the slider on its steps', () => {
        const submitted = payload({
            form: new Types.NumberVal(4),
            v1: new Types.StringVal('Alex'),
            v2: new Types.ByteVal(0),
            v3: new Types.FloatVal(7.4),
            v4: new Types.StringVal('0')
        });

        expect(javaFormAnswerOf(modal, submitted)).toEqual(answered(4, '[null,"Alex",false,7.5,0,null]', null));
    });

    it('answers the exit button, or Escape, as closed by the player', () => {
        const closed = payload({ form: new Types.NumberVal(4), closed: new Types.ByteVal(1) });

        expect(javaFormAnswerOf(modal, closed)).toEqual(answered(4, null, FormCancelReason.UserClosed));
    });

    it('takes a click on another form as no answer, and one that does not fit as malformed', () => {
        expect(
            javaFormAnswerOf(action, payload({ form: new Types.NumberVal(9), button: new Types.NumberVal(0) }))
        ).toBe(undefined);
        expect(javaFormAnswerOf(action, null)).toBeUndefined();
        expect(
            javaFormAnswerOf(action, payload({ form: new Types.NumberVal(5), button: new Types.NumberVal(2) }))
        ).toEqual(answered(5, 'null', null));
        expect(javaFormAnswerOf(modal, payload({ form: new Types.NumberVal(4), v1: new Types.ByteVal(1) }))).toEqual(
            answered(4, 'null', null)
        );
    });
});

describe("a Java player's forms", () => {
    const presenter = (busy = false) => {
        const sent: string[] = [];
        const answers: JavaFormAnswer[] = [];
        const java = new JavaPresenter(
            (definition) => void sent.push(definition.name),
            7n,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            { busy: () => busy, answer: (answer) => void answers.push(answer) }
        );
        return { java, sent, answers };
    };
    const click = (form: number, button: number) =>
        payload({ form: new Types.NumberVal(form), button: new Types.NumberVal(button) });

    it('shows a form as a dialog, and takes the click on it as its answer once', async () => {
        const { java, sent } = presenter();

        await java.showForm(5, ACTION);

        expect(sent).toEqual(['Show Dialog (play)']);
        expect(java.answerFormClick('example:other', click(5, 0))).toBeUndefined();
        expect(java.answerFormClick(FORM_CLICK_ID, click(5, 0))).toEqual({
            formId: 5,
            response: '0',
            cancelReason: null
        });
        expect(java.answerFormClick(FORM_CLICK_ID, click(5, 0))).toBeUndefined();
    });

    it('answers UserBusy for a form sent while a dialog or a container is open', async () => {
        const { java, answers } = presenter();
        await java.showForm(5, ACTION);
        await java.showForm(6, MESSAGE);

        expect(answers).toEqual([{ formId: 6, response: null, cancelReason: FormCancelReason.UserBusy }]);

        const inContainer = presenter(true);
        await inContainer.java.showForm(7, MESSAGE);

        expect(inContainer.sent).toEqual([]);
        expect(inContainer.answers).toEqual([{ formId: 7, response: null, cancelReason: FormCancelReason.UserBusy }]);
    });

    it('clears the dialog for closeAllForms, which answers nothing and frees the player for the next', async () => {
        const { java, sent, answers } = presenter();
        await java.showForm(5, ACTION);

        await java.closeForms();
        await java.showForm(6, MESSAGE);

        expect(sent).toEqual(['Show Dialog (play)', 'Clear Dialog (play)', 'Show Dialog (play)']);
        expect(answers).toEqual([]);
        expect(java.answerFormClick(FORM_CLICK_ID, click(5, 0))).toBeUndefined();
    });
});
