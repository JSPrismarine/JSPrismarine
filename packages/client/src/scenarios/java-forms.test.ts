// @module-tag integration

/**
 * A behavior pack's `@minecraft/server-ui` forms on a Java Edition client: each form arrives as a
 * dialog, and pressing its buttons, Escape or leaving one open settles `show()` as a Bedrock
 * client's answer does. The pack reports each response back as a line of chat.
 *
 * A machine without the script host library runs no scripts, so each test skips there unless
 * `JSP_SCRIPT_HOST_REQUIRE=1` asks for a failure instead, as CI does on Linux x64.
 */
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TestContext } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** The `/scriptevent` id that shows the player the forms its message names, one per word. */
const FORM_EVENT = 'e2e:form';
/** The `/scriptevent` id that closes the player's forms. */
const CLOSE_EVENT = 'e2e:close';

const MANIFEST = {
    format_version: 2,
    header: {
        name: 'Loopback Java forms',
        uuid: '7a1c2e3d-4b5f-4061-8a7b-9c0d1e2f3a40',
        version: [1, 0, 0],
        min_engine_version: [1, 21, 0]
    },
    modules: [
        {
            type: 'script',
            language: 'javascript',
            uuid: '7a1c2e3d-4b5f-4061-8a7b-9c0d1e2f3a41',
            version: [1, 0, 0],
            entry: 'scripts/main.js'
        }
    ],
    dependencies: [
        { module_name: '@minecraft/server', version: '2.0.0' },
        { module_name: '@minecraft/server-ui', version: '2.3.0' }
    ]
};

const SCRIPT = `import { system, world } from '@minecraft/server';
import { ActionFormData, MessageFormData, ModalFormData, uiManager } from '@minecraft/server-ui';

const forms = {
    action: () => new ActionFormData().title('Pick').body('Which one?').button('a').button('b'),
    message: () => new MessageFormData().title('Ask').body('Sure?').button1('Yes').button2('No'),
    modal: () =>
        new ModalFormData()
            .title('Settings')
            .label('About you')
            .textField('Name', 'name', { defaultValue: 'Steve' })
            .toggle('Loud', { defaultValue: true })
            .slider('Volume', 0, 10, { valueStep: 2, defaultValue: 4 })
            .dropdown('Color', ['red', 'green'], { defaultValueIndex: 1 })
            .submitButton('Send')
};

system.afterEvents.scriptEventReceive.subscribe(({ id, message }) => {
    const [player] = world.getAllPlayers();
    if (id === '${CLOSE_EVENT}') uiManager.closeAllForms(player);
    if (id !== '${FORM_EVENT}') return;
    for (const kind of message.split(' ')) {
        forms[kind]()
            .show(player)
            .then(
                (response) =>
                    world.sendMessage(kind + ' ' + JSON.stringify({
                        canceled: response.canceled,
                        reason: response.cancelationReason,
                        selection: response.selection,
                        values: response.formValues
                    })),
                (error) => world.sendMessage(kind + ' rejected ' + error.reason)
            );
    }
});
`;

describe('script forms on a Java client', () => {
    let jsp: LoopbackServer;
    let java: JavaClient;
    const lines: string[] = [];

    beforeAll(async () => {
        jsp = await startLoopbackServer({
            name: 'java-forms',
            files: { 'pack/manifest.json': JSON.stringify(MANIFEST), 'pack/scripts/main.js': SCRIPT },
            config: (stateRoot) => ({
                'content-world-packs': [path.join(stateRoot, 'pack')],
                'java-enabled': true,
                'java-port': 0
            })
        });
        java = await jsp.joinJava('Wanderer');
        // `world.sendMessage` with a string reaches a Java client as plain text.
        java.on('chat', (content) => {
            if (typeof content === 'string') lines.push(content);
        });
    }, 900_000);

    afterAll(async () => {
        await jsp?.close();
    }, 60_000);

    /** Skips the test on a server that loaded no scripts, unless `JSP_SCRIPT_HOST_REQUIRE=1` asks for a failure. */
    const requireScripts = (context: TestContext): void => {
        const scripted = jsp.server.getScripts() !== undefined;
        if (!scripted && process.env.JSP_SCRIPT_HOST_REQUIRE !== '1') context.skip();
        expect(scripted).toBe(true);
    };

    /** Shows the forms named, and waits until the client has a dialog open. */
    const show = async (forms: string): Promise<void> => {
        expect((await jsp.command(`scriptevent ${FORM_EVENT} ${forms}`)).ran).toBe(true);
        await jsp.untilJava(() => java.getDialog() !== undefined, `the ${forms} dialog never came`);
    };

    /** Waits for the pack to report a response to a form, and reads it. */
    const reported = async (kind: string): Promise<unknown> => {
        const prefix = `${kind} `;
        await jsp.untilJava(() => lines.some((line) => line.startsWith(prefix)), `no ${kind} response`);
        const at = lines.findIndex((line) => line.startsWith(prefix));
        const [line] = lines.splice(at, 1);
        return JSON.parse(line!.slice(prefix.length));
    };

    it("answers an action form with the button's index", async (context) => {
        requireScripts(context);
        await show('action');

        expect(java.pressDialogButton(1)).toBeDefined();

        expect(await reported('action')).toEqual({ canceled: false, selection: 1 });
    });

    it("answers a message form's second button as selection 1", async (context) => {
        requireScripts(context);
        await show('message');

        java.pressDialogButton(1);

        expect(await reported('message')).toEqual({ canceled: false, selection: 1 });
    });

    it("answers a modal form with each input's value, in the form's order", async (context) => {
        requireScripts(context);
        await show('modal');

        // The label is element 0, so the inputs are v1 to v4; the slider snaps to its steps of 2.
        java.pressDialogButton(0, { v1: 'Alex', v2: false, v3: 7.4, v4: '0' });

        expect(await reported('modal')).toEqual({ canceled: false, values: [null, 'Alex', false, 8, 0] });
    });

    it('cancels a form the player closes with Escape as UserClosed', async (context) => {
        requireScripts(context);
        await show('action');

        java.escapeDialog();

        expect(await reported('action')).toEqual({ canceled: true, reason: 'UserClosed' });
    });

    it('cancels a form sent while another dialog is open as UserBusy', async (context) => {
        requireScripts(context);
        await show('action message');

        expect(await reported('message')).toEqual({ canceled: true, reason: 'UserBusy' });

        java.escapeDialog();
        expect(await reported('action')).toEqual({ canceled: true, reason: 'UserClosed' });
    });

    it('clears the dialog for closeAllForms, which frees the player for the next form', async (context) => {
        requireScripts(context);
        await show('action');

        expect((await jsp.command(`scriptevent ${CLOSE_EVENT}`)).ran).toBe(true);
        await jsp.untilJava(() => java.getDialog() === undefined, 'the dialog was never cleared');
        await show('message');
        java.pressDialogButton(0);

        expect(await reported('message')).toEqual({ canceled: false, selection: 0 });
        expect(lines.filter((line) => line.startsWith('action '))).toEqual([]);
    });
});
