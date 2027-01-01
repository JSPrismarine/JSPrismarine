/**
 * `events.setPriority` of `@jsprismarine/server`, run as a server runs it: two packs over a memory
 * world, each guarding block breaks, the order they run in and the outcome they leave.
 */
import { rmSync } from 'node:fs';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { ScriptHostLibrary } from '../ScriptEngine';
import { writeInlinePack } from '../testing/inlinePack.test-utils';
import { loadLibrary, scriptHostAvailable, TEST_SERVER } from '../testing/library.test-utils';
import { ManualServer } from '../testing/manualServer.test-utils';
import { MemoryWorld } from '../testing/memoryWorld.test-utils';
import { readScriptConfig } from './pack';
import { WorldScripts } from './WorldScripts';

const directories: string[] = [];
afterAll(() => {
    for (const directory of directories) rmSync(directory, { recursive: true, force: true });
});

/** The block under Steve in a memory world, which a break turns to air. */
const GRASS = { x: 0, y: -61, z: 0 };

/**
 * A pack named `name` whose top level subscribes `guard` to `world.beforeEvents.playerBreakBlock`
 * and, once `@jsprismarine/server` has loaded, runs `then` with the module as `jsp`. `say` prints
 * a line prefixed with the pack's name.
 */
const writePack = (name: string, guard: string, then = '') => {
    const { pack, directory } = writeInlinePack(
        `import { world } from '@minecraft/server';
        const say = (line) => console.warn('${name} ' + line);
        const guard = ${guard};
        world.beforeEvents.playerBreakBlock.subscribe(guard);
        import('@jsprismarine/server').then((jsp) => {
            try { ${then} } catch (error) { say(String(error)); }
        });`,
        { name }
    );
    directories.push(directory);
    return pack;
};

describe.skipIf(!scriptHostAvailable())('events.setPriority', () => {
    let library: ScriptHostLibrary;
    beforeAll(() => {
        library = loadLibrary();
    });
    const runtimes: WorldScripts[] = [];
    afterEach(() => {
        for (const runtime of runtimes.splice(0)) runtime.shutdown();
    });

    /** Starts the packs in order over a world with Steve in it, and settles their imports. */
    const start = (...packs: ReturnType<typeof writePack>[]) => {
        const world = new MemoryWorld();
        const steve = world.join('Steve');
        const printed: string[] = [];
        const scripts = new WorldScripts({
            server: TEST_SERVER,
            library,
            world,
            packs,
            config: readScriptConfig(undefined),
            log: {
                info: () => {},
                warn: (line) => void printed.push(line.replace('[Scripting] ', '')),
                verbose: () => {},
                error: (line) => void printed.push(`error ${line}`)
            },
            randomSeed: () => 1n,
            members: new ManualServer()
        });
        runtimes.push(scripts);
        scripts.startEarly();
        scripts.startWorld();
        scripts.flush();
        const breakGrass = () => {
            world.setBlock('minecraft:overworld', GRASS, world.resolveBlock('minecraft:grass_block', {}) ?? fail());
            return world.breakBlock(steve, 'minecraft:overworld', GRASS);
        };
        return { scripts, printed, breakGrass };
    };

    const fail = (): never => {
        throw new TypeError('The memory world has no grass block');
    };

    it('runs the callbacks in the order they subscribed while no pack sets a priority', () => {
        const { printed, breakGrass } = start(
            writePack('first', `(event) => { say('cancel ' + event.cancel); event.cancel = true; }`),
            writePack('second', `(event) => { say('cancel ' + event.cancel); event.cancel = false; }`)
        );

        expect(breakGrass()).toBe(true);
        expect(printed).toEqual(['first cancel false', 'second cancel true']);
    });

    it('runs a callback at highest after the other pack’s, so it has the final say', () => {
        const { printed, breakGrass } = start(
            writePack(
                'final',
                `(event) => { say('sees ' + event.cancel); event.cancel = false; }`,
                `jsp.events.setPriority(world.beforeEvents.playerBreakBlock, guard, 'highest');`
            ),
            writePack('other', `(event) => { say('sees ' + event.cancel); event.cancel = true; }`)
        );

        // In subscription order the other pack's cancel would stand.
        expect(breakGrass()).toBe(true);
        expect(printed).toEqual(['other sees false', 'final sees true']);
    });

    it('keeps subscription order within one priority, and runs lowest before them', () => {
        const { printed, breakGrass } = start(
            writePack(
                'a',
                `() => say('ran')`,
                `jsp.events.setPriority(world.beforeEvents.playerBreakBlock, guard, 'high');`
            ),
            writePack(
                'b',
                `() => say('ran')`,
                `jsp.events.setPriority(world.beforeEvents.playerBreakBlock, guard, 'high');`
            ),
            writePack(
                'c',
                `() => say('ran')`,
                `jsp.events.setPriority(world.beforeEvents.playerBreakBlock, guard, 'lowest');`
            )
        );

        breakGrass();
        expect(printed).toEqual(['c ran', 'a ran', 'b ran']);
    });

    it('lets a monitor callback see the outcome but not change it', () => {
        const { printed, breakGrass } = start(
            writePack(
                'logger',
                `(event) => { say('saw ' + event.cancel); event.cancel = false; }`,
                `jsp.events.setPriority(world.beforeEvents.playerBreakBlock, guard, 'monitor');`
            ),
            writePack(
                'late',
                `(event) => say('saw ' + event.cancel)`,
                `jsp.events.setPriority(world.beforeEvents.playerBreakBlock, guard, 'monitor');`
            ),
            writePack('protection', `(event) => { event.cancel = true; }`)
        );

        expect(breakGrass()).toBe(false);
        // The second monitor sees the cancel the first one tried to take back.
        expect(printed).toEqual(['logger saw true', 'late saw true']);
    });

    it('forgets the priority when the callback is unsubscribed, so a new subscription starts at normal', () => {
        const { printed, breakGrass } = start(
            writePack(
                'first',
                `() => say('ran')`,
                `jsp.events.setPriority(world.beforeEvents.playerBreakBlock, guard, 'highest');
                world.beforeEvents.playerBreakBlock.unsubscribe(guard);
                world.beforeEvents.playerBreakBlock.subscribe(guard);`
            ),
            writePack('second', `() => say('ran')`)
        );

        breakGrass();
        // Resubscribed after the second pack's, at normal, so it runs after it in subscription order.
        expect(printed).toEqual(['second ran', 'first ran']);
    });

    it('throws a TypeError for an after-event signal, a callback the pack did not subscribe, and an unknown priority', () => {
        const { printed } = start(
            writePack(
                'probe',
                `() => {}`,
                `const attempts = [
                    () => jsp.events.setPriority(world.afterEvents.playerBreakBlock, guard, 'high'),
                    () => jsp.events.setPriority(world.beforeEvents.playerBreakBlock, () => {}, 'high'),
                    () => jsp.events.setPriority(world.beforeEvents.itemUse, guard, 'high'),
                    () => jsp.events.setPriority(world.beforeEvents.playerBreakBlock, guard, 'urgent'),
                    () => jsp.events.setPriority({}, guard, 'high')
                ];
                for (const attempt of attempts) {
                    try { attempt(); say('accepted'); } catch (error) { say(error.name + ': ' + error.message); }
                }
                say(String('events' in jsp));`
            )
        );

        expect(printed).toEqual([
            'probe TypeError: events.setPriority takes a before-event signal as its signal',
            'probe TypeError: events.setPriority takes a function the pack subscribed to the signal as its callback',
            'probe TypeError: events.setPriority takes a function the pack subscribed to the signal as its callback',
            'probe TypeError: events.setPriority takes one of lowest, low, normal, high, highest, monitor as its priority',
            'probe TypeError: events.setPriority takes a before-event signal as its signal',
            'probe true'
        ]);
    });
});
