import { writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { readAddon } from './addon';
import { copyHello } from './fixture.test-utils';
import { readAddonCommands } from './scriptCommands';

/** The `hello` fixture with its `scripts/main.js` replaced. */
const helloWith = async (script: string) => {
    const { addon } = await copyHello();
    await writeFile(path.join(addon, 'scripts', 'main.js'), script);
    return readAddon(addon);
};

describe('readAddonCommands', () => {
    it('reads each command startup registers, with its level and parameters', async () => {
        const addon = await helloWith(`
import { CommandPermissionLevel, CustomCommandParamType, system, world } from '@minecraft/server';
import { greeting } from './greeting.js';

world.afterEvents.playerSpawn.subscribe(() => {});
system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    customCommandRegistry.registerEnum('demo:mode', ['loud', 'quiet']);
    for (const name of ['hello', 'bye']) {
        customCommandRegistry.registerCommand(
            {
                name: 'demo:' + name,
                description: greeting(name),
                permissionLevel: name === 'hello' ? CommandPermissionLevel.Any : CommandPermissionLevel.Admin,
                mandatoryParameters: [{ name: 'demo:mode', type: CustomCommandParamType.Enum }],
                optionalParameters: [{ name: 'target', type: CustomCommandParamType.PlayerSelector }]
            },
            () => undefined
        );
    }
    customCommandRegistry.registerCommand({ name: 'demo:cheat', description: '', permissionLevel: 1, cheatsRequired: true }, () => undefined);
});
`);
        const files = new Map(addon.files);
        files.set(
            'scripts/greeting.js',
            new TextEncoder().encode("export const greeting = (name) => 'Says ' + name + '.';")
        );

        const read = await readAddonCommands({ ...addon, files });

        const parameters = [
            { name: 'demo:mode', type: 'Enum', optional: false, values: ['loud', 'quiet'] },
            { name: 'target', type: 'PlayerSelector', optional: true }
        ];
        expect(read).toEqual({
            commands: [
                {
                    name: 'demo:hello',
                    description: 'Says hello.',
                    permissionLevel: 0,
                    cheatsRequired: false,
                    parameters
                },
                { name: 'demo:bye', description: 'Says bye.', permissionLevel: 2, cheatsRequired: false, parameters },
                { name: 'demo:cheat', description: '', permissionLevel: 1, cheatsRequired: true, parameters: [] }
            ]
        });
    });

    it('reads none from a pack that registers none', async () => {
        const { addon } = await copyHello();

        expect(await readAddonCommands(await readAddon(addon))).toEqual({ commands: [] });
    });

    it('lets an import of a module only JSPrismarine has wait, as it does before the server loads it', async () => {
        const addon = await helloWith(`
import { system } from '@minecraft/server';
import('@jsprismarine/server').then(() => { throw new Error('loaded'); });
system.beforeEvents.startup.subscribe(({ customCommandRegistry }) =>
    customCommandRegistry.registerCommand({ name: 'demo:jsp', description: 'Needs JSPrismarine.', permissionLevel: 0 }, () => undefined)
);
`);

        const read = await readAddonCommands(addon);

        expect(read).toEqual({
            commands: [
                {
                    name: 'demo:jsp',
                    description: 'Needs JSPrismarine.',
                    permissionLevel: 0,
                    cheatsRequired: false,
                    parameters: []
                }
            ]
        });
    });

    it('serves the names a script imports by default, by name and through a namespace', async () => {
        const addon = await helloWith(`
import * as mc from '@minecraft/server';
import ui, { ActionFormData as Form } from "@minecraft/server-ui";
new Form();
ui.something;
mc.system.beforeEvents.startup.subscribe(({ customCommandRegistry }) =>
    customCommandRegistry.registerCommand(
        { name: 'demo:ns', description: '', permissionLevel: mc.CommandPermissionLevel.Host },
        () => undefined
    )
);
`);

        expect(await readAddonCommands(addon)).toEqual({
            commands: [{ name: 'demo:ns', description: '', permissionLevel: 3, cheatsRequired: false, parameters: [] }]
        });
    });

    it('serves the names a script destructures from a namespace import', async () => {
        const addon = await helloWith(`
import * as $mc from '@minecraft/server';
const { system, CommandPermissionLevel: Level } = $mc;
system.beforeEvents.startup.subscribe(({ customCommandRegistry }) =>
    customCommandRegistry.registerCommand({ name: 'demo:destructured', description: '', permissionLevel: Level.Owner }, () => undefined)
);
`);

        expect(await readAddonCommands(addon)).toEqual({
            commands: [
                {
                    name: 'demo:destructured',
                    description: '',
                    permissionLevel: 4,
                    cheatsRequired: false,
                    parameters: []
                }
            ]
        });
    });

    it('scans a script full of import keywords with no source quickly enough to finish', async () => {
        const addon = await helloWith(`/* ${'import '.repeat(20_000)} */\nexport {};`);

        expect(await readAddonCommands(addon)).toEqual({ commands: [] });
    });

    it('says why when a script throws while it loads', async () => {
        const addon = await helloWith(`throw new Error('broken');`);

        const read = await readAddonCommands(addon);

        expect(read).toEqual({ problem: expect.stringContaining('broken') });
    });

    it('says why when startup registers a level the Script API does not have', async () => {
        const addon = await helloWith(`
import { CommandPermissionLevel, system } from '@minecraft/server';
system.beforeEvents.startup.subscribe(({ customCommandRegistry }) =>
    customCommandRegistry.registerCommand({ name: 'demo:odd', description: '', permissionLevel: CommandPermissionLevel.Wizard }, () => undefined)
);
`);

        expect(await readAddonCommands(addon)).toEqual({ problem: expect.any(String) });
    });
});
