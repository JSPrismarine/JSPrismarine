import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { ScriptHostLibrary } from '../ScriptEngine';
import { loadLibrary, scriptHostAvailable, TEST_SERVER } from '../testing/library.test-utils';
import type { ScriptPack } from './pack';
import { readScriptConfig } from './pack';
import type { CriticalException, WatchdogSettings } from './WorldScripts';
import {
    JOB_STEPS_PER_TICK,
    jobStepsForTick,
    MAX_JOBS_PER_PACK,
    MAX_SUBSCRIPTIONS_PER_PACK,
    MAX_TASKS_PER_PACK,
    STEPS_PER_MILLISECOND,
    WorldScripts
} from './WorldScripts';
import { viewDirection } from './serverEntities';
import type { ScriptValue } from '../values';
import { writeInlinePack } from '../testing/inlinePack.test-utils';
import { MemoryConfigStore } from '../testing/memoryConfigStore.test-utils';
import { MemoryWorld } from '../testing/memoryWorld.test-utils';
import type {
    JsprismarineServerMembers,
    ScriptBossBarState,
    ScriptLevelInfo,
    ScriptLevelMembers,
    ScriptLevelPlace,
    ScriptServerListChanges,
    ScriptServerListMembers,
    ScriptServerListStatus,
    ScriptPerformance,
    ScriptPermissionMembers,
    ScriptPermissionsChange,
    ScriptPlayerIdentity,
    ScriptPlayerMembers,
    ScriptPlayerStoreMembers
} from './jsprismarineMembers';
import type { AddonConfigStore } from './addonConfig';
import { SERVER_BETA } from '../testing/serverBeta.test-utils';

/** What a runtime wrote to the content log, by level. */
class Log {
    public readonly lines: string[] = [];
    public info(message: string): void {
        this.lines.push(`info ${message}`);
    }
    public warn(message: string): void {
        this.lines.push(`warn ${message}`);
    }
    public verbose(message: string): void {
        this.lines.push(`verbose ${message}`);
    }
    public error(message: string): void {
        this.lines.push(`error ${message}`);
    }
    /** What the scripts printed with `console.warn`, without the prefix. */
    public printed(): string[] {
        return this.lines.filter((line) => line.startsWith('warn [Scripting] ')).map((line) => line.slice(17));
    }
}

const directories: string[] = [];
afterAll(() => {
    for (const directory of directories) rmSync(directory, { recursive: true, force: true });
});

/** Writes a pack whose entry is `source`, declaring `@minecraft/server` at `version`, removed after the file's tests. */
const writePack = (source: string, version?: string, name?: string, moduleUuid?: string): ScriptPack => {
    const { pack, directory } = writeInlinePack(source, { version, name, moduleUuid });
    directories.push(directory);
    return pack;
};

describe.skipIf(!scriptHostAvailable())('WorldScripts', () => {
    let library: ScriptHostLibrary;
    beforeAll(() => {
        library = loadLibrary();
    });
    const runtimes: WorldScripts[] = [];
    afterEach(() => {
        for (const runtime of runtimes.splice(0)) runtime.shutdown();
    });

    const start = (
        packs: readonly ScriptPack[],
        options: {
            world?: MemoryWorld;
            randomSeed?: () => bigint;
            watchdog?: WatchdogSettings;
            critical?: CriticalException[];
            betaApis?: boolean;
            members?: JsprismarineServerMembers;
            addonConfig?: AddonConfigStore;
        } = {}
    ) => {
        const world = options.world ?? new MemoryWorld();
        const log = new Log();
        const scripts = new WorldScripts({
            server: TEST_SERVER,
            library,
            world,
            packs,
            config: readScriptConfig(undefined),
            log,
            randomSeed: options.randomSeed ?? (() => 1n),
            ...(options.watchdog === undefined ? {} : { watchdog: options.watchdog }),
            ...(options.betaApis === undefined ? {} : { betaApis: options.betaApis }),
            ...(options.members === undefined ? {} : { members: options.members }),
            ...(options.addonConfig === undefined ? {} : { addonConfig: options.addonConfig }),
            onShutdown: (reason) => options.critical?.push(reason)
        });
        runtimes.push(scripts);
        scripts.startEarly();
        scripts.startWorld();
        return { scripts, world, log };
    };

    it('resolves an import without an extension to the .js file, as BDS does', () => {
        const pack = writePack(`import { label } from './helper';
            import { label as again } from './helper.js';
            console.warn(label, again);`);
        writeFileSync(join(pack.directory, 'scripts', 'helper.js'), "export const label = 'helper';");
        const { log } = start([pack]);
        expect(log.lines.filter((line) => line.startsWith('error'))).toEqual([]);
        expect(log.printed()).toEqual(['helper helper']);
    });

    it('reads a bare import from the scripts folder and evaluates a file once however it is spelled, as BDS does', () => {
        const pack = writePack(`import { handler } from './events/melee.events.handler';
            import { item } from 'items/item.handler';
            console.warn(handler.item === item, handler.again === item);`);
        mkdirSync(join(pack.directory, 'scripts', 'events'));
        mkdirSync(join(pack.directory, 'scripts', 'items'));
        writeFileSync(
            join(pack.directory, 'scripts', 'events', 'melee.events.handler.js'),
            `import { item } from 'items/item.handler';
            import { item as again } from '../items/item.handler.js';
            export const handler = { item, again };`
        );
        writeFileSync(
            join(pack.directory, 'scripts', 'items', 'item.handler.js'),
            "console.warn('evaluated'); export const item = {};"
        );
        const { log } = start([pack]);
        expect(log.lines.filter((line) => line.startsWith('error'))).toEqual([]);
        expect(log.printed()).toEqual(['evaluated', 'true true']);
    });

    it('names the pack and the call site of a console call that prints nothing', () => {
        const { log } = start([
            writePack(
                `function onDeath() {\n    console.error(\n    );\n}\nonDeath();\nconsole.warn('');\nconsole.warn('kept');`,
                undefined,
                'Ragdoll'
            )
        ]);
        const [error, empty, kept] = log.lines.filter((line) => !line.startsWith('info '));
        expect(error).toMatch(
            /^error \[Scripting\] \[Ragdoll\] console\.error\(\) printed nothing {4}at onDeath \(.*main\.js:2/
        );
        expect(error).not.toContain('<jsp console>');
        expect(empty).toMatch(/^warn \[Scripting\] \[Ragdoll\] console\.warn\(\) printed nothing/);
        expect(kept).toBe('warn [Scripting] kept');
    });

    it('gives a job the steps its world admits for the tick, and the fixed budget when it admits none', () => {
        /** How far a job that spins between yields gets in two ticks of a world that admits `steps`. */
        const progress = (steps: number | undefined): number => {
            const world = new MemoryWorld();
            if (steps !== undefined) Object.assign(world, { jobSteps: () => steps });
            const { scripts, log } = start(
                [
                    writePack(`import { system } from '@minecraft/server';
                        let done = 0;
                        system.runJob((function* () { for (;;) { for (let i = 0; i < 20000; i++); done++; yield; } })());
                        system.runTimeout(() => console.warn(done), 2);`)
                ],
                { world }
            );
            scripts.flush();
            scripts.flush();
            scripts.flush();
            return Number(log.printed()[0]);
        };

        const fixed = progress(undefined);
        expect(progress(JOB_STEPS_PER_TICK)).toBe(fixed);
        // Four times the steps take a job about four times as far, and the same steps as far.
        expect(progress(4 * JOB_STEPS_PER_TICK)).toBeGreaterThan(3 * fixed);
        expect(progress(4 * JOB_STEPS_PER_TICK)).toBe(progress(4 * JOB_STEPS_PER_TICK));
    });

    it("walks a volume's locations in BDS's order at a cost that does not grow with the volume", () => {
        // A 32 by 4 by 32 box, 4096 locations: x fastest, then z, then y.
        const { scripts, log } = start([
            writePack(`import { BlockVolume, system } from '@minecraft/server';
                system.run(() => {
                    const iterator = new BlockVolume({ x: 0, y: 0, z: 0 }, { x: 31, y: 3, z: 31 }).getBlockLocationIterator();
                    const walked = [];
                    for (const at of iterator) walked.push(at);
                    const [first, second] = walked;
                    const last = walked[walked.length - 1];
                    console.warn(walked.length, JSON.stringify([first, second, walked[32], walked[1024], last]));
                });`)
        ]);
        const before = scripts.stats();
        scripts.flush();
        const after = scripts.stats();

        expect(log.printed()).toEqual([
            '4096 [{"x":0,"y":0,"z":0},{"x":1,"y":0,"z":0},{"x":0,"y":0,"z":1},{"x":0,"y":1,"z":0},{"x":31,"y":3,"z":31}]'
        ]);
        // Each step hands the host the volume and a position, not the locations left: the old
        // iterator's state was the rest of the list, about 44,000 bytes a step here.
        const bytesPerStep = (after.bytesToHost - before.bytesToHost) / 4096;
        expect(bytesPerStep).toBeLessThan(200);
    });

    it('reads a host-made volume from its state, without a host call for each location', () => {
        const { scripts, log } = start([
            writePack(`import { BlockVolume, system, world } from '@minecraft/server';
                system.run(() => {
                    const volume = new BlockVolume({ x: 0, y: -64, z: 0 }, { x: 15, y: -49, z: 15 });
                    console.warn(world.getDimension('overworld').containsBlock(volume, { includeTypes: ['minecraft:bedrock'] }));
                });`)
        ]);
        const before = scripts.stats().hostCalls;
        scripts.flush();

        expect(log.printed()).toEqual(['true']);
        // 4096 locations, and a handful of calls to make the volume, read the filter and answer.
        expect(scripts.stats().hostCalls - before).toBeLessThan(50);
    });

    it('costs one host call for each system.run a script makes', () => {
        const { scripts } = start([
            writePack(`import { system, world } from '@minecraft/server';
                const queue = (count) => { for (let i = 0; i < count; i++) system.run(() => {}); };
                world.afterEvents.worldLoad.subscribe(() => queue(100));
                system.runTimeout(() => queue(1), 1);`)
        ]);
        const before = scripts.stats().hostCalls;
        scripts.flush();
        const afterWorldLoad = scripts.stats().hostCalls;
        scripts.flush();
        // Tick 0 runs the 100 calls, tick 1 the one; the callbacks they queue call nothing.
        expect(afterWorldLoad - before).toBe(100);
        expect(scripts.stats().hostCalls - afterWorldLoad).toBe(1);
    });

    it('stops a callback that never returns at its step budget, at the same step every run', () => {
        const source = `import { system } from '@minecraft/server';
            system.runTimeout(() => { try { while (true) {} } catch { console.warn('caught'); } finally { console.warn('finally'); } }, 1);
            system.runTimeout(() => console.warn('next task'), 2);`;
        const steps: number[] = [];
        for (let run = 0; run < 2; run++) {
            const critical: CriticalException[] = [];
            const { scripts, log } = start([writePack(source)], {
                watchdog: { hangSteps: 40, shutdown: false },
                critical
            });
            for (let tick = 0; tick < 3; tick++) scripts.flush();
            steps.push(scripts.stats().steps);
            expect(log.printed()).toEqual(['next task']);
            expect(log.lines).toContain(
                "error [Scripting] [Watchdog] Unhandled critical exception of type 'Hang' in behavior pack 'probe'"
            );
            expect(critical).toEqual([]);
        }
        expect(steps[0]).toBeGreaterThan(40);
        expect(steps[1]).toBe(steps[0]);
    });

    it('stops a tick whose callbacks keep queuing more at the tick budget, one step for each callback', () => {
        const { scripts, log } = start(
            [
                writePack(`import { system } from '@minecraft/server';
                let chained = 0;
                const again = () => { if (system.currentTick === 0) chained++; system.runTimeout(again, 0); };
                system.run(again);
                system.runTimeout(() => console.warn('tick 0 ran', chained), 1);`)
            ],
            { watchdog: { hangSteps: 50, shutdown: false } }
        );
        scripts.flush();
        scripts.flush();

        const [line] = log.printed();
        const chained = Number(line?.split(' ').at(-1));
        expect(chained).toBeGreaterThan(0);
        expect(chained).toBeLessThanOrEqual(50);
        expect(log.lines).toContain(
            "error [Scripting] [Watchdog] Unhandled critical exception of type 'Hang' in behavior pack 'probe'"
        );
    });

    it('stops a tick whose after-events keep committing more at the tick budget', () => {
        const world = new MemoryWorld();
        const { scripts, log } = start(
            [
                writePack(`import { world, WeatherType } from '@minecraft/server';
                let events = 0;
                world.afterEvents.weatherChange.subscribe((event) => {
                    events++;
                    const next = event.newWeather === WeatherType.Rain ? WeatherType.Clear : WeatherType.Rain;
                    world.getDimension('overworld').setWeather(next);
                });
                world.afterEvents.worldLoad.subscribe(() => world.getDimension('overworld').setWeather(WeatherType.Rain));`)
            ],
            { world, watchdog: { hangSteps: 50, shutdown: false } }
        );
        scripts.flush();

        expect(log.lines).toContain(
            "error [Scripting] [Watchdog] Unhandled critical exception of type 'Hang' in behavior pack 'probe'"
        );
    });

    it('gives a before-event in a later tick a budget of its own, not what the last flush left', () => {
        const source = `import { system, world } from '@minecraft/server';
            const burn = () => { let total = 0; for (let index = 0; index < 500_000; index++) total += index; return total; };
            system.run(() => burn());
            world.beforeEvents.chatSend.subscribe(() => burn());`;
        // Measures the steps the task and the handler each take, on a budget neither reaches.
        const measuring = start([writePack(source, SERVER_BETA)], {
            watchdog: { hangSteps: 1_000_000, shutdown: true },
            betaApis: true
        });
        const player = measuring.world.join('Tester');
        const before = measuring.scripts.stats().steps;
        measuring.scripts.flush();
        const task = measuring.scripts.stats().steps - before;
        measuring.world.chat(player, 'hello');
        const handler = measuring.scripts.stats().steps - before - task;
        expect(task).toBeGreaterThan(0);
        expect(handler).toBeGreaterThan(0);

        // A budget either one fits in, and both together do not.
        const critical: CriticalException[] = [];
        const { scripts, world, log } = start([writePack(source, SERVER_BETA)], {
            watchdog: { hangSteps: Math.max(task, handler) + 5, shutdown: true },
            critical,
            betaApis: true
        });
        expect(Math.max(task, handler) + 5).toBeLessThan(task + handler);
        scripts.flush();
        world.chat(world.join('Tester'), 'hello');

        expect(log.lines.filter((line) => line.includes('Watchdog'))).toEqual([]);
        expect(critical).toEqual([]);
        expect(world.chats).toHaveLength(1);
    });

    it('refuses a task past the per-pack limit with an error the script catches, and frees its callback', () => {
        const { scripts, log } = start(
            [
                writePack(`import { system, world } from '@minecraft/server';
                let queued = 0;
                try {
                    for (;;) { system.runTimeout(() => {}, 1_000_000_000); queued++; }
                } catch (error) {
                    console.warn(queued, error.name, error.message);
                }
                world.afterEvents.worldLoad.subscribe(() => {
                    let refused = 0;
                    for (let index = 0; index < 100; index++) {
                        try { system.runTimeout(() => {}, 1); } catch { refused++; }
                    }
                    console.warn('refused', refused);
                });`)
            ],
            { watchdog: { hangSteps: 10_000_000, shutdown: false } }
        );
        const handles = scripts.stats().handles;
        scripts.flush();

        expect(log.printed()).toEqual([
            `${MAX_TASKS_PER_PACK} RangeError A pack may have at most ${MAX_TASKS_PER_PACK} queued tasks at once`,
            'refused 100'
        ]);
        expect(scripts.stats().handles).toBe(handles);
    });

    it('refuses a job or a subscription past the per-pack limit, and takes more once one leaves', () => {
        const { log } = start(
            [
                writePack(`import { system, world } from '@minecraft/server';
                const fill = (label, add) => {
                    let added = 0;
                    try { for (;;) { add(); added++; } } catch (error) { console.warn(label, added, error.message); }
                };
                const ids = [];
                fill('jobs', () => ids.push(system.runJob((function* () { yield; })())));
                system.clearJob(ids[0]);
                system.runJob((function* () {})());
                const callbacks = [];
                fill('subscriptions', () => {
                    const callback = () => {};
                    world.afterEvents.worldLoad.subscribe(callback);
                    callbacks.push(callback);
                });
                world.afterEvents.worldLoad.unsubscribe(callbacks[0]);
                world.afterEvents.worldLoad.subscribe(() => {});
                console.warn('took more');`)
            ],
            { watchdog: { hangSteps: 10_000_000, shutdown: false } }
        );

        expect(log.printed()).toEqual([
            `jobs ${MAX_JOBS_PER_PACK} A pack may have at most ${MAX_JOBS_PER_PACK} queued jobs at once`,
            `subscriptions ${MAX_SUBSCRIPTIONS_PER_PACK} A pack may have at most ${MAX_SUBSCRIPTIONS_PER_PACK} event subscriptions at once`,
            'took more'
        ]);
    });

    it('asks for a shutdown after a hang or a caught stack overflow while the watchdog says to', () => {
        const critical: CriticalException[] = [];
        const { scripts } = start(
            [
                writePack(`import { system } from '@minecraft/server';
                system.run(() => { const recurse = () => recurse() + 1; try { recurse(); } catch {} });`)
            ],
            { watchdog: { hangSteps: 1000, shutdown: true }, critical }
        );
        scripts.flush();
        expect(critical).toEqual(['StackOverflow']);
    });

    it('draws Math.random from the seed of the load, the same numbers for the same seed', () => {
        const draws = (seed: bigint): string[] => {
            const { scripts, log } = start(
                [
                    writePack(
                        `import { system } from '@minecraft/server'; system.run(() => console.warn([Math.random(), Math.random()].join()));`
                    )
                ],
                { randomSeed: () => seed }
            );
            scripts.flush();
            return log.printed();
        };
        const first = draws(42n);
        expect(draws(42n)).toEqual(first);
        expect(draws(43n)).not.toEqual(first);
        for (const value of (first[0] ?? '').split(',').map(Number)) {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThan(1);
        }
    });

    it('draws a new seed at each reload, and repeats the numbers only when the seed repeats', () => {
        const reloaded = (seeds: readonly bigint[]): string[] => {
            const drawn = [...seeds];
            const { scripts, log } = start(
                [
                    writePack(
                        `import { system } from '@minecraft/server'; system.run(() => console.warn(String(Math.random())));`
                    )
                ],
                { randomSeed: () => drawn.shift() ?? 0n }
            );
            scripts.flush();
            scripts.reload();
            scripts.flush();
            return log.printed();
        };
        const [first, second] = reloaded([7n, 8n]);
        expect(second).not.toEqual(first);
        const [fixed, again] = reloaded([7n, 7n]);
        expect(fixed).toEqual(first);
        expect(again).toEqual(fixed);
    });

    it('gives Date the clock the world admitted for the tick, not the host’s', () => {
        const world = new MemoryWorld();
        const { scripts, log } = start(
            [
                writePack(
                    `import { system } from '@minecraft/server'; system.runInterval(() => console.warn(Date.now(), new Date().getTime(), Date().length > 0), 1);`
                )
            ],
            { world }
        );
        world.now = 1000;
        scripts.flush();
        scripts.flush();
        world.now = 2000;
        scripts.flush();
        expect(log.printed()).toEqual(['1000 1000 true', '2000 2000 true']);
    });

    it('keeps a Date subclass and its clock, even after a script replaces Reflect.construct', () => {
        const world = new MemoryWorld();
        world.now = 1000;
        const { scripts, log } = start(
            [
                writePack(`import { system } from '@minecraft/server';
                class Stamp extends Date { kind() { return 'stamp'; } }
                system.run(() => {
                    const now = new Stamp();
                    console.warn(now.kind(), now instanceof Stamp, now.getTime(), new Stamp(5).getTime());
                    Reflect.construct = () => ({});
                    console.warn(new Stamp().kind(), new Date().getTime(), new Date(7).getTime());
                });`)
            ],
            { world }
        );
        scripts.flush();

        expect(log.printed()).toEqual(['stamp true 1000 5', 'stamp 1000 7']);
    });

    it('sends system.beforeEvents.watchdogTerminate before a shutdown, which a cancel stops', () => {
        const source = `import { system } from '@minecraft/server';
            system.beforeEvents.watchdogTerminate.subscribe((event) => {
                console.warn('terminate', event.terminateReason);
                event.cancel = true;
            });
            system.runTimeout(() => { while (true) {} }, 1);
            system.runTimeout(() => { const recurse = () => recurse() + 1; try { recurse(); } catch {} }, 2);
            system.runTimeout(() => console.warn('still running'), 3);`;
        const critical: CriticalException[] = [];
        const { scripts, log } = start([writePack(source, SERVER_BETA)], {
            watchdog: { hangSteps: 40, shutdown: true },
            critical,
            betaApis: true
        });
        for (let tick = 0; tick < 4; tick++) scripts.flush();

        expect(log.printed()).toEqual(['terminate Hang', 'terminate StackOverflow', 'still running']);
        expect(critical).toEqual([]);
        expect(log.lines.filter((line) => line.includes('Unhandled critical exception'))).toEqual([]);
    });

    it('shuts down after a watchdogTerminate no script cancels', () => {
        const source = `import { system } from '@minecraft/server';
            system.beforeEvents.watchdogTerminate.subscribe((event) => console.warn('terminate', event.terminateReason));
            system.runTimeout(() => { while (true) {} }, 1);`;
        const critical: CriticalException[] = [];
        const { scripts, log } = start([writePack(source, SERVER_BETA)], {
            watchdog: { hangSteps: 40, shutdown: true },
            critical,
            betaApis: true
        });
        for (let tick = 0; tick < 3; tick++) scripts.flush();

        expect(log.printed()).toEqual(['terminate Hang']);
        expect(critical).toEqual(['Hang']);
    });

    it('sends the text of a message, and stops a message whose length never ends at the step budget', () => {
        const world = new MemoryWorld();
        const { scripts, log } = start(
            [
                writePack(`import { system, world } from '@minecraft/server';
                system.run(() => world.sendMessage(['a', { text: 'b' }, { rawtext: [{ text: 'c' }, 'd'] }]));
                system.run(() => world.sendMessage([{ text: '§a' }, { translate: 'k', with: ['x', 'y'] }]));
                system.run(() => world.sendMessage({ translate: 'k', with: { rawtext: [{ text: 'x' }, { rawtext: ['y', { translate: 'z' }] }] } }));
                system.runTimeout(() => world.sendMessage({ rawtext: { length: Infinity } }), 1);
                system.runTimeout(() => console.warn('next task'), 2);`)
            ],
            { world, watchdog: { hangSteps: 1000, shutdown: false } }
        );
        for (let tick = 0; tick < 3; tick++) scripts.flush();

        // A message with a translation goes out whole, for each client to look the key up.
        expect(world.messages).toEqual([
            'abcd',
            '{"rawtext":[{"text":"§a"},{"translate":"k","with":{"rawtext":[{"text":"x"},{"text":"y"}]}}]}',
            '{"rawtext":[{"translate":"k","with":{"rawtext":[{"text":"x"},{"rawtext":[{"text":"y"},{"translate":"z"}]}]}}]}'
        ]);
        expect(log.lines).toContain(
            "error [Scripting] [Watchdog] Unhandled critical exception of type 'Hang' in behavior pack 'probe'"
        );
        expect(log.printed()).toEqual(['next task']);
    });

    it('shuts down once, without sending watchdogTerminate again, when its handler itself hangs', () => {
        const source = `import { system } from '@minecraft/server';
            system.beforeEvents.watchdogTerminate.subscribe(() => { console.warn('terminate'); while (true) {} });
            system.runTimeout(() => { while (true) {} }, 1);`;
        const critical: CriticalException[] = [];
        const { scripts, log } = start([writePack(source, SERVER_BETA)], {
            watchdog: { hangSteps: 40, shutdown: true },
            critical,
            betaApis: true
        });
        for (let tick = 0; tick < 3; tick++) scripts.flush();

        expect(log.printed()).toEqual(['terminate']);
        expect(critical).toEqual(['Hang']);
        expect(log.lines.filter((line) => line.includes('Watchdog shutting down server'))).toHaveLength(1);
    });

    it('frees a runtime the watchdog stopped when it shuts down, without sending shutdown', () => {
        const world = new MemoryWorld();
        const critical: CriticalException[] = [];
        const { scripts, log } = start(
            [
                writePack(`import { system } from '@minecraft/server';
                system.beforeEvents.shutdown.subscribe(() => console.warn('shutdown'));
                system.runTimeout(() => { while (true) {} }, 1);`)
            ],
            { world, watchdog: { hangSteps: 40, shutdown: true }, critical }
        );
        for (let tick = 0; tick < 2; tick++) scripts.flush();
        expect(critical).toEqual(['Hang']);
        // The weather, chat, block break and item use guards.
        expect(world.guardCount()).toBe(4);

        scripts.shutdown();

        expect(world.guardCount()).toBe(0);
        expect(() => scripts.stats()).toThrow();
        expect(log.printed()).toEqual([]);
    });

    it('does not call a callback an earlier callback of the same event unsubscribed', () => {
        const { scripts, log } = start([
            writePack(`import { world } from '@minecraft/server';
                const second = () => console.warn('second');
                world.afterEvents.worldLoad.subscribe(() => {
                    console.warn('first');
                    world.afterEvents.worldLoad.unsubscribe(second);
                });
                world.afterEvents.worldLoad.subscribe(second);`)
        ]);
        scripts.flush();

        expect(log.printed()).toEqual(['first']);
    });

    it('raises the 1.19.0 itemUseOn events for a block click with an item in hand, which can cancel it', () => {
        const world = new MemoryWorld();
        const player = world.join('Tester');
        const { scripts, log } = start(
            [
                writePack(
                    `import { world } from '@minecraft/server';
                    world.beforeEvents.itemUseOn.subscribe((event) => {
                        console.warn('before', event.source.name, event.block.typeId, event.blockFace, JSON.stringify(event.faceLocation), event.itemStack.typeId, event.isFirstEvent);
                        event.cancel = event.itemStack.amount === 1;
                    });
                    world.afterEvents.itemUseOn.subscribe((event) => console.warn('after', event.itemStack.typeId, event.itemStack.amount));`,
                    '1.19.0'
                )
            ],
            { world }
        );
        const click = {
            player,
            block: { dimension: 'minecraft:overworld', x: 0, y: -61, z: 0 },
            face: 'Up',
            faceLocation: { x: 0.5, y: 1, z: 0.5 }
        } as const;
        expect(world.interactWithBlock(click)).toBe(true);
        expect(world.interactWithBlock({ ...click, item: { typeId: 'minecraft:stone', amount: 1 } })).toBe(false);
        expect(world.interactWithBlock({ ...click, item: { typeId: 'minecraft:stone', amount: 2 } })).toBe(true);
        scripts.flush();

        expect(log.lines.filter((line) => line.startsWith('error'))).toEqual([]);
        expect(log.printed()).toEqual([
            'before Tester minecraft:grass_block Up {"x":0.5,"y":1,"z":0.5} minecraft:stone true',
            'before Tester minecraft:grass_block Up {"x":0.5,"y":1,"z":0.5} minecraft:stone true',
            'after minecraft:stone 2'
        ]);
    });

    it('gives a player who takes a leaving player’s place a Player object of their own', () => {
        const world = new MemoryWorld();
        const first = world.join('First');
        const { scripts, log } = start(
            [
                writePack(
                    `import { system, world } from '@minecraft/server';
                    let listed, sender;
                    world.beforeEvents.chatSend.subscribe((event) => {
                        if (sender === undefined) sender = event.sender;
                        else console.warn('same sender', event.sender === sender, event.sender === world.getAllPlayers()[0]);
                    });
                    system.run(() => { listed = world.getAllPlayers()[0]; });
                    system.runTimeout(() => console.warn('same listed', world.getAllPlayers()[0] === listed), 1);`,
                    SERVER_BETA
                )
            ],
            { world, betaApis: true }
        );
        world.chat(first, 'hello');
        scripts.flush();
        world.leave(first);
        world.chat(world.join('Second'), 'hello');
        scripts.flush();

        expect(log.printed()).toEqual(['same sender false true', 'same listed false']);
    });

    it("lets world.beforeEvents.chatSend cancel a player's chat, in restricted execution", () => {
        const world = new MemoryWorld();
        world.join('Alex');
        const steve = world.join('Steve');
        const { log } = start(
            [
                writePack(
                    `import { Player, world } from '@minecraft/server';
                    world.beforeEvents.chatSend.subscribe((event) => {
                        console.warn(event.message, event.sender instanceof Player, event.sender === world.getAllPlayers()[1]);
                        try { world.playMusic('record.cat'); } catch (error) { console.warn(String(error)); }
                        if (event.message === 'cancel me') event.cancel = true;
                    });`,
                    SERVER_BETA
                )
            ],
            { world, betaApis: true }
        );

        world.chat(steve, 'hello');
        world.chat(steve, 'cancel me');

        expect(world.chats).toEqual([`${steve}: hello`]);
        const restricted = 'ReferenceError: Native function [World::playMusic] cannot be used in restricted execution.';
        expect(log.printed()).toEqual(['hello true true', restricted, 'cancel me true true', restricted]);
    });

    it('lets a before-event veto or change the world’s action, and sends the after-event in the flush', () => {
        const world = new MemoryWorld();
        const { scripts, log } = start(
            [
                writePack(`import { system, world, WeatherType } from '@minecraft/server';
                world.beforeEvents.weatherChange.subscribe((event) => {
                    console.warn('before', event.newWeather);
                    if (event.newWeather === WeatherType.Thunder) event.cancel = true;
                    if (event.newWeather === WeatherType.Rain) event.newWeather = WeatherType.Thunder;
                });
                world.afterEvents.weatherChange.subscribe((event) => console.warn('after', event.dimension, event.previousWeather, event.newWeather));
                system.run(() => { const overworld = world.getDimension('overworld'); overworld.setWeather(WeatherType.Thunder); console.warn('weather', world.getDimension('minecraft:overworld').id); });
                system.runTimeout(() => {
                    const overworld = world.getDimension('overworld');
                    overworld.setWeather(WeatherType.Clear, 100);
                    overworld.setWeather(WeatherType.Rain, 100);
                }, 1);`)
            ],
            { world }
        );
        scripts.flush();
        expect(world.weather()).toBe('Clear');
        scripts.flush();
        expect(world.weather()).toBe('Thunder');
        // The Clear asked for while it is Clear changes nothing, so no guard or event sees it.
        expect(log.printed()).toEqual([
            'before Thunder',
            'weather minecraft:overworld',
            'before Rain',
            'after overworld Clear Thunder'
        ]);
    });

    it('reloads every pack: shutdown first, then the top level, startup and worldLoad again, at the current tick', () => {
        const { scripts, log } = start([
            writePack(`import { system, world } from '@minecraft/server';
                console.warn('top level', system.currentTick);
                system.beforeEvents.startup.subscribe(() => console.warn('startup'));
                system.beforeEvents.shutdown.subscribe(() => console.warn('shutdown'));
                world.afterEvents.worldLoad.subscribe(() => console.warn('worldLoad', system.currentTick));
                system.runInterval(() => {}, 1);`)
        ]);
        for (let tick = 0; tick < 3; tick++) scripts.flush();
        scripts.reload();
        scripts.flush();
        expect(log.printed()).toEqual([
            'top level 0',
            'startup',
            'worldLoad 0',
            'shutdown',
            'top level 3',
            'startup',
            'worldLoad 3'
        ]);
        expect(scripts.currentTick).toBe(4);
    });

    it('prints how much of what a pack uses is implemented when it loads', () => {
        const { log } = start([
            writePack(
                `import { system, world } from '@minecraft/server'; system.run(() => world.getAllPlayers()); world.structureManager.placeJigsaw;`
            )
        ]);
        const coverage = log.lines.find((line) => line.includes('Script API members'));
        expect(coverage).toMatch(
            /^warn \[Scripting\] \[probe\] uses 4 Script API members, 3 of them implemented \(@minecraft\/server 2\.12\.0: \d+ of \d+\), missing: placeJigsaw/
        );
    });

    it("binds each pack's API in the pack's own context, so its errors and objects are of that context", () => {
        const { log } = start([
            writePack(`import { system, world } from '@minecraft/server';
                Object.getPrototypeOf(Object.getPrototypeOf(world)).pollutedByFirst = true;
                try { system.run(42); } catch (error) { console.warn('first', error instanceof TypeError, error instanceof Error); }`),
            writePack(
                `import { world } from '@minecraft/server';
                console.warn('second', 'pollutedByFirst' in world);`,
                '2.0.0',
                'second'
            )
        ]);
        expect(log.printed()).toEqual(['first true true', 'second false']);
    });

    it('gives a debugger the pack its script module UUID picks, which alone stops at its breakpoints', () => {
        const uuids = ['4f2b6b3a-0000-4000-8000-000000000001', '4f2b6b3a-0000-4000-8000-000000000002'];
        const source = (label: string) => `import { system } from '@minecraft/server';
system.run(() => {
    const label = '${label}';
    console.warn(label);
});`;
        const { scripts, log } = start([
            writePack(source('first'), '2.0.0', 'first', uuids[0]),
            writePack(source('second'), '2.0.0', 'second', uuids[1])
        ]);
        const target = scripts.debugTarget(uuids[1]?.toUpperCase() ?? '');
        if (target === undefined) throw new Error('the second pack is loaded');
        const stops: ScriptValue[] = [];
        const debug = target.engine.attachDebugger(
            {
                paused: () => {
                    stops.push(debug.evaluate(0, 'label'));
                    return 'resume';
                },
                poll: () => undefined
            },
            { context: target.context }
        );
        debug.setBreakpoints('scripts/main.js', [4]);

        scripts.flush();

        expect(stops).toEqual(['second']);
        expect(log.printed()).toEqual(['first', 'second']);
        expect(scripts.debugTarget('4f2b6b3a-0000-4000-8000-00000000ffff')).toBeUndefined();
    });

    it('names each pack once its context is ready, so a debugger attached there stops at its first line', () => {
        const uuid = '4f2b6b3a-0000-4000-8000-000000000003';
        const pack = writePack(`const label = 'top level';\nconsole.warn(label);`, '2.0.0', 'early', uuid);
        const log = new Log();
        const lines: number[] = [];
        const scripts = new WorldScripts({
            server: TEST_SERVER,
            library,
            world: new MemoryWorld(),
            packs: [pack],
            config: readScriptConfig(undefined),
            log,
            randomSeed: () => 1n,
            onPackLoaded: (moduleUuid, target) => {
                expect(moduleUuid).toBe(uuid);
                const debug = target.engine.attachDebugger(
                    {
                        paused: () => {
                            lines.push(debug.frames()[0]?.line ?? 0);
                            debug.detach();
                            return 'resume';
                        },
                        poll: () => undefined
                    },
                    { context: target.context }
                );
                debug.setBreakpoints('scripts/main.js', [1]);
            }
        });
        runtimes.push(scripts);

        scripts.startEarly();

        expect(lines).toEqual([1]);
        expect(log.printed()).toEqual(['top level']);
    });

    it('refuses a pack the config does not allow a module, with BDS’s message', () => {
        const pack = writePack(`console.warn('ran');`, '2.0.0', 'refused');
        const log = new Log();
        const scripts = new WorldScripts({
            server: TEST_SERVER,
            library,
            world: new MemoryWorld(),
            packs: [
                {
                    ...pack,
                    dependencies: [...pack.dependencies, { module_name: '@minecraft/server-net', version: '1.0.0' }]
                }
            ],
            config: readScriptConfig(undefined),
            log,
            randomSeed: () => 1n
        });
        runtimes.push(scripts);
        scripts.startEarly();
        expect(log.printed()).toEqual([]);
        expect(log.lines).toContain(
            'error [Scripting] Plugin [refused - 1.0.0] - requesting dependency on module [@minecraft/server-net] but it is not configured to use it.'
        );
    });

    it('runs a pack that declares the beta BDS ships only while the Beta APIs experiment is on', () => {
        const source = `import { WorldBeforeEvents } from '@minecraft/server'; console.warn(typeof WorldBeforeEvents);`;
        const on = start([writePack(source, SERVER_BETA, 'beta')], { betaApis: true });
        const off = start([writePack(source, SERVER_BETA, 'beta')]);

        expect(on.log.printed()).toEqual(['function']);
        expect(off.log.printed()).toEqual([]);
        expect(off.log.lines).toContain(
            `error [Scripting] Plugin [beta - 1.0.0] - requesting dependency on beta APIs [@minecraft/server - ${SERVER_BETA}], but the Beta APIs experiment is not enabled.`
        );
    });

    it('logs that it made no context for a pack with an unknown version, and that the pack did not run', () => {
        const { log } = start(
            [
                writePack('', '2.14.0-beta', 'newer'),
                writePack('', '2.13.0', 'unshipped'),
                writePack(`console.warn('ran');`, '2.0.0', 'stable')
            ],
            { betaApis: true }
        );
        const refusals = log.lines
            .filter((line) => line.startsWith('error [Scripting] Plugin ['))
            .map((line) => line.split('\n')[0]);

        expect(refusals).toEqual([
            'error [Scripting] Plugin [newer - 1.0.0] - failed to create context.',
            'error [Scripting] Plugin [newer] - module [newer - 1.0.0] requested invalid version [2.14.0-beta] of [@minecraft/server].',
            'error [Scripting] Plugin [unshipped - 1.0.0] - failed to create context.',
            'error [Scripting] Plugin [unshipped] - module [unshipped - 1.0.0] requested invalid version [2.13.0] of [@minecraft/server].',
            'error [Scripting] Plugin [newer - 1.0.0] - run failed, no runtime or context available.',
            'error [Scripting] Plugin [unshipped - 1.0.0] - run failed, no runtime or context available.'
        ]);
        expect(log.printed()).toEqual(['ran']);
    });

    it("continues an async callback after its await in the flush, with the pack's promise jobs", () => {
        const { scripts, log } = start([
            writePack(`import { system, world } from '@minecraft/server';
                system.run(async () => { await null; console.warn('system.run'); });
                world.afterEvents.worldLoad.subscribe(async () => { await null; console.warn('worldLoad'); });`)
        ]);
        scripts.flush();

        expect(log.printed()).toEqual(['system.run', 'worldLoad']);
    });

    describe('@jsprismarine/server', () => {
        it('resolves a dynamic import without a manifest entry, to frozen values the server supplied', () => {
            const { scripts, log } = start([
                writePack(`import { world } from '@minecraft/server';
                    world.afterEvents.worldLoad.subscribe(async () => {
                        const jsp = await import('@jsprismarine/server');
                        const again = await import('@jsprismarine/server');
                        console.warn(JSON.stringify(Object.keys(jsp)));
                        console.warn(JSON.stringify(jsp.jsprismarine));
                        console.warn(Object.isFrozen(jsp.jsprismarine), jsp.jsprismarine instanceof Object, jsp === again);
                    });`)
            ]);
            scripts.flush();

            expect(log.printed()).toEqual([
                '["jsprismarine"]',
                JSON.stringify({ name: 'JSPrismarine', ...TEST_SERVER }),
                'true true true'
            ]);
        });

        it('resolves a static import too, since a module under @jsprismarine/ needs no manifest entry', () => {
            const { log } = start([
                writePack(`import { jsprismarine } from '@jsprismarine/server'; console.warn(jsprismarine.name);`)
            ]);

            expect(log.printed()).toEqual(['JSPrismarine']);
        });

        /** A server whose performance and pings the test sets, and which records every boss bar call. */
        /** The permission files as a double: one group list per player, `vip` with a prefix, and every write recorded. */
        class RecordingPermissions implements ScriptPermissionMembers {
            public readonly groups = new Map<string, string[]>();
            public readonly writes: string[] = [];
            public readonly listeners = new Set<(change: ScriptPermissionsChange) => void>();
            public has(player: string, node: string): boolean {
                return node === 'minecraft.command.me' && this.groupsOf(player).includes('vip');
            }
            public groupsOf(player: string): readonly string[] {
                return [...(this.groups.get(player) ?? []), 'default'];
            }
            public primaryGroupOf(player: string): string {
                return this.groupsOf(player)[0] ?? 'default';
            }
            public metaOf(player: string, key: string): string | undefined {
                return key === 'prefix' && this.groupsOf(player).includes('vip') ? '[VIP] ' : undefined;
            }
            public weightOf(player: string): number {
                return this.primaryGroupOf(player) === 'vip' ? 10 : 0;
            }
            public grant(player: string, node: string, expires?: string): void {
                if (node.includes(' ')) throw new RangeError(`Permission node "${node}" is not spelled as scope.name`);
                this.writes.push(`grant ${player} ${node} ${expires ?? ''}`.trimEnd());
            }
            public revoke(player: string, node: string): void {
                this.writes.push(`revoke ${player} ${node}`);
            }
            public grantToGroup(group: string, node: string, expires?: string): void {
                if (group === 'nobody') throw new Error(`No permission group named "${group}"`);
                this.writes.push(`grantToGroup ${group} ${node} ${expires ?? ''}`.trimEnd());
            }
            public revokeFromGroup(group: string, node: string): void {
                this.writes.push(`revokeFromGroup ${group} ${node}`);
            }
            public addToGroup(player: string, group: string, expires?: string): void {
                if (group === 'nobody') throw new Error(`No permission group named "${group}"`);
                this.groups.set(player, [group, ...(this.groups.get(player) ?? [])]);
                this.writes.push(`addToGroup ${player} ${group} ${expires ?? ''}`.trimEnd());
                this.changed({ target: { name: 'Steve', player } });
            }
            public removeFromGroup(player: string, group: string): void {
                this.writes.push(`removeFromGroup ${player} ${group}`);
            }
            public onChange(listener: (change: ScriptPermissionsChange) => void): () => void {
                this.listeners.add(listener);
                return () => void this.listeners.delete(listener);
            }
            public changed(change: ScriptPermissionsChange): void {
                for (const listener of this.listeners) listener(change);
            }
        }

        class RecordingMembers implements JsprismarineServerMembers {
            public current: ScriptPerformance = {
                tps: 20,
                tpsAverages: [20, 20, 20],
                lastTickMs: 0,
                averageTickMs: 0,
                heapUsedBytes: 0,
                heapAllocatedBytes: 0,
                heapLimitBytes: 0
            };
            public readonly pings = new Map<string, number>();
            public readonly calls: string[] = [];
            public permissions?: RecordingPermissions;
            public levels?: ScriptLevelMembers;
            public serverList?: ScriptServerListMembers;
            public players?: ScriptPlayerMembers;
            public playerStore?: ScriptPlayerStoreMembers;
            public performance(): ScriptPerformance {
                return this.current;
            }
            public ping(player: string): number | undefined {
                return this.pings.get(player);
            }
            public showBossBar(player: string, bar: number, state: ScriptBossBarState): void {
                this.calls.push(`show ${player} ${bar} ${JSON.stringify(state)}`);
            }
            public updateBossBar(player: string, bar: number, state: ScriptBossBarState): void {
                this.calls.push(`update ${player} ${bar} ${JSON.stringify(state)}`);
            }
            public hideBossBar(player: string, bar: number): void {
                this.calls.push(`hide ${player} ${bar}`);
            }
            public setPlayerListName(player: string, name: string): void {
                this.calls.push(`name ${player} ${JSON.stringify(name)}`);
            }
            public resetPlayerListName(player: string): void {
                this.calls.push(`unname ${player}`);
            }
        }

        /** A server list that records each change and shows the last one. */
        class RecordingServerList implements ScriptServerListMembers {
            private static readonly BASE: ScriptServerListStatus = {
                motd: 'A JSPrismarine server',
                levelName: 'JSPrismarine',
                onlinePlayers: 2,
                maxPlayers: 20
            };
            public readonly calls: string[] = [];
            private shown = RecordingServerList.BASE;
            public current(): ScriptServerListStatus {
                return this.shown;
            }
            public readonly icons: ScriptServerListChanges['icon'][] = [];
            public update(_owner: object, { motd, icon, ...fields }: ScriptServerListChanges): void {
                this.calls.push(`update ${JSON.stringify({ ...(motd === undefined ? {} : { motd }), ...fields })}`);
                if (icon !== undefined) this.icons.push(icon);
                this.shown = { ...this.shown, ...fields, ...(typeof motd === 'string' ? { motd } : {}) };
            }
            public reset(): void {
                this.calls.push('reset');
                this.shown = RecordingServerList.BASE;
            }
            public pinMotd(motd: string | undefined): void {
                this.calls.push(motd === undefined ? 'unpin' : `pin ${motd}`);
            }
        }

        /** Each bar call the server got, as its kind, its player and the bar's id. */
        const barCalls = (members: RecordingMembers) =>
            members.calls.map((call) => {
                const [kind, player, id] = call.split(' ');
                return { kind, player, id: Number(id) };
            });

        /** Starts a pack whose top level keeps the module and the world's players in globals. */
        const startWithMembers = (body: string) => {
            const members = new RecordingMembers();
            const world = new MemoryWorld();
            const { scripts, log } = start(
                [
                    writePack(`import { system, world } from '@minecraft/server';
                        const show = (label, call) => {
                            try { console.warn(label, JSON.stringify(call())); } catch (error) { console.warn(label, String(error)); }
                        };
                        let jsp;
                        import('@jsprismarine/server').then((module) => { jsp = module; });
                        ${body}`)
                ],
                { world, members }
            );
            return { scripts, world, log, members };
        };

        it('reads performance from the server each time a script reads it', () => {
            const { scripts, log, members } = startWithMembers(`
                system.runInterval(() => show('tick', () => {
                    const { performance } = jsp;
                    return [performance.tps, performance.tpsAverages, performance.lastTickMs, performance.averageTickMs, Object.isFrozen(performance.tpsAverages), performance.heapUsedBytes, performance.heapAllocatedBytes, performance.heapLimitBytes];
                }), 1);`);
            scripts.flush();
            scripts.flush();
            members.current = {
                tps: 12.5,
                tpsAverages: [19, 18.5, 18],
                lastTickMs: 80,
                averageTickMs: 61.25,
                heapUsedBytes: 300_000_000,
                heapAllocatedBytes: 400_000_000,
                heapLimitBytes: 4_000_000_000
            };
            scripts.flush();

            expect(log.printed()).toEqual([
                'tick [20,[20,20,20],0,0,true,0,0,0]',
                'tick [12.5,[19,18.5,18],80,61.25,true,300000000,400000000,4000000000]'
            ]);
        });

        it("gives a player's ping, undefined without a sample or once they left, and refuses what is not a player", () => {
            const { scripts, world, log, members } = startWithMembers(`
                let players;
                const pings = () => players.map((player) => jsp.getPing(player) ?? 'none');
                system.runTimeout(() => {
                    players = world.getAllPlayers();
                    show('pings', pings);
                }, 1);
                system.runTimeout(() => {
                    show('after Steve left', pings);
                    show('not a player', () => jsp.getPing({ id: players[1].id }));
                }, 2);`);
            const steve = world.join('Steve');
            const alex = world.join('Alex');
            // A third player, whose connection has no sample yet.
            world.join('Nobody');
            members.pings.set(steve, 42);
            members.pings.set(alex, 30);
            scripts.flush();
            scripts.flush();
            world.leave(steve);
            scripts.flush();

            expect(log.printed()).toEqual([
                'pings [42,30,"none"]',
                'after Steve left ["none",30,"none"]',
                'not a player TypeError: getPing takes a Player as its player'
            ]);
        });

        it('shows, updates and hides a boss bar, with what the options leave out kept', () => {
            const { scripts, world, log, members } = startWithMembers(`
                let bar;
                system.runTimeout(() => {
                    bar = jsp.bossBars.show(world.getAllPlayers()[0], { text: 'TPS: 20' });
                    show('shown', () => [bar.isValid, bar.player === world.getAllPlayers()[0]]);
                    bar.update({ progress: 1.5, color: 'red' });
                    bar.update({ text: 'TPS: 12' });
                }, 1);
                system.runTimeout(() => {
                    bar.hide();
                    show('hidden', () => bar.isValid);
                    bar.update({ text: 'gone' });
                    bar.hide();
                }, 2);`);
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();
            scripts.flush();

            expect(log.printed()).toEqual(['shown [true,true]', 'hidden false']);
            const id = barCalls(members)[0]?.id;
            expect(members.calls).toEqual([
                `show ${steve} ${id} {"text":"TPS: 20","progress":1,"color":"pink"}`,
                `update ${steve} ${id} {"text":"TPS: 20","progress":1,"color":"red"}`,
                `update ${steve} ${id} {"text":"TPS: 12","progress":1,"color":"red"}`,
                `hide ${steve} ${id}`
            ]);
        });

        it('refuses boss bar options of the wrong type, naming the member and the property', () => {
            const { scripts, world, log, members } = startWithMembers(`
                system.runTimeout(() => {
                    const player = world.getAllPlayers()[0];
                    show('color', () => jsp.bossBars.show(player, { color: 'gold' }));
                    show('progress', () => jsp.bossBars.show(player, { progress: Number.NaN }));
                    show('text', () => jsp.bossBars.show(player, { text: 20 }));
                    show('update', () => jsp.bossBars.show(player).update(7));
                }, 1);`);
            world.join('Steve');
            scripts.flush();
            scripts.flush();

            expect(log.printed()).toEqual([
                'color TypeError: bossBars.show takes one of pink, blue, red, green, yellow, purple, rebeccaPurple, white as its color',
                'progress TypeError: bossBars.show takes a finite number as its progress',
                'text TypeError: bossBars.show takes a string as its text',
                'update TypeError: BossBar.update takes an object as its options'
            ]);
            expect(members.calls).toHaveLength(1);
        });

        it("takes a player's bars down as they leave, and shows none to a player who left", () => {
            const { scripts, world, log, members } = startWithMembers(`
                let bar;
                let steve;
                system.runTimeout(() => {
                    steve = world.getAllPlayers()[0];
                    bar = jsp.bossBars.show(steve, { text: 'one' });
                }, 1);
                system.runTimeout(() => {
                    show('after leaving', () => [bar.isValid, jsp.bossBars.show(steve).isValid]);
                }, 2);`);
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();
            world.leave(steve);
            scripts.flush();

            expect(log.printed()).toEqual(['after leaving [false,false]']);
            const id = barCalls(members)[0]?.id;
            expect(members.calls).toEqual([
                `show ${steve} ${id} {"text":"one","progress":1,"color":"pink"}`,
                `hide ${steve} ${id}`
            ]);
        });

        it("takes a player's bars down as they move to another level", () => {
            const { scripts, world, log, members } = startWithMembers(`
                let bar;
                system.runTimeout(() => { bar = jsp.bossBars.show(world.getAllPlayers()[0], { text: 'one' }); }, 1);
                world.afterEvents.playerLeave.subscribe(() => show('left', () => bar.isValid));`);
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();
            world.moveAway(steve);
            scripts.flush();

            expect(log.printed()).toEqual(['left false']);
            expect(members.calls.at(-1)).toBe(`hide ${steve} ${barCalls(members)[0]?.id}`);
        });

        it('takes every bar down when the scripts stop, and gives the next runtime new bar ids', () => {
            const { scripts, world, members } = startWithMembers(`
                system.runTimeout(() => {
                    const player = world.getAllPlayers()[0];
                    jsp.bossBars.show(player, { text: 'one' });
                    jsp.bossBars.show(player, { text: 'two' });
                }, 1);`);
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();
            scripts.reload();
            scripts.flush();
            scripts.flush();
            scripts.shutdown();

            const calls = barCalls(members);
            expect(calls.map(({ kind, player }) => `${kind} ${player}`)).toEqual([
                ...Array<string>(2).fill(`show ${steve}`),
                ...Array<string>(2).fill(`hide ${steve}`),
                ...Array<string>(2).fill(`show ${steve}`),
                ...Array<string>(2).fill(`hide ${steve}`)
            ]);
            const ids = calls.map(({ id }) => id);
            // Each runtime's stop hides the bars it showed, and the next runtime's bars are new.
            expect(ids.slice(2, 4)).toEqual(ids.slice(0, 2));
            expect(ids.slice(6, 8)).toEqual(ids.slice(4, 6));
            expect(new Set(ids).size).toBe(4);
        });

        it('takes every bar down when the watchdog stops the scripts', () => {
            const members = new RecordingMembers();
            const world = new MemoryWorld();
            const { scripts } = start(
                [
                    writePack(`import { system, world } from '@minecraft/server';
                        let jsp;
                        import('@jsprismarine/server').then((module) => { jsp = module; });
                        system.runTimeout(() => jsp.bossBars.show(world.getAllPlayers()[0], { text: 'one' }), 1);
                        system.runTimeout(() => { const recurse = () => recurse() + 1; try { recurse(); } catch {} }, 2);`)
                ],
                { world, members, watchdog: { hangSteps: 1000, shutdown: true } }
            );
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();
            scripts.flush();

            const [shown] = barCalls(members);
            expect(barCalls(members)).toEqual([shown, { kind: 'hide', player: steve, id: shown!.id }]);
        });

        it('sets and resets a player list name, refusing an empty name and leaving a player who left alone', () => {
            const { scripts, world, log, members } = startWithMembers(`
                let steve;
                system.runTimeout(() => {
                    steve = world.getAllPlayers()[0];
                    jsp.playerList.setDisplayName(steve, '§aSteve');
                    show('empty', () => jsp.playerList.setDisplayName(steve, ''));
                    show('number', () => jsp.playerList.setDisplayName(steve, 7));
                    show('not a player', () => jsp.playerList.setDisplayName({ id: steve.id }, 'x'));
                    jsp.playerList.reset(steve);
                    // A reset of a name no pack set reaches nothing.
                    jsp.playerList.reset(steve);
                }, 1);
                system.runTimeout(() => {
                    jsp.playerList.setDisplayName(steve, 'gone');
                    jsp.playerList.reset(steve);
                }, 2);`);
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();
            world.leave(steve);
            scripts.flush();

            expect(log.printed()).toEqual([
                'empty TypeError: playerList.setDisplayName takes a non-empty string as its name',
                'number TypeError: playerList.setDisplayName takes a non-empty string as its name',
                'not a player TypeError: playerList.setDisplayName takes a Player as its player'
            ]);
            expect(members.calls).toEqual([`name ${steve} "§aSteve"`, `unname ${steve}`]);
        });

        it('changes the server list for the pack, refusing what the ping cannot carry, and takes it back when the scripts stop', () => {
            const members = new RecordingMembers();
            const list = new RecordingServerList();
            members.serverList = list;
            const { scripts, log } = start(
                [
                    writePack(`import { system } from '@minecraft/server';
                        const show = (label, call) => {
                            try { console.warn(label, JSON.stringify(call())); } catch (error) { console.warn(label, String(error)); }
                        };
                        let jsp;
                        import('@jsprismarine/server').then((module) => { jsp = module; });
                        const read = () => [jsp.serverList.motd, jsp.serverList.levelName, jsp.serverList.onlinePlayers, jsp.serverList.maxPlayers];
                        system.runTimeout(() => {
                            show('before', read);
                            jsp.serverList.update({ motd: '§aLobby', maxPlayers: 100 });
                            show('after', read);
                            show('semicolon', () => jsp.serverList.update({ motd: 'a;b' }));
                            show('fraction', () => jsp.serverList.update({ onlinePlayers: 1.5 }));
                            show('range', () => jsp.serverList.update({ maxPlayers: -2147483649 }));
                            show('no motds', () => jsp.serverList.update({ motd: { motds: [] } }));
                            show('NaN motds', () => jsp.serverList.update({ motd: { motds: { length: NaN } } }));
                            show('rotated semicolon', () => jsp.serverList.update({ motd: { motds: ['a', 'b;c'] } }));
                            show('order', () => jsp.serverList.update({ motd: { motds: ['a'], order: 'backwards' } }));
                            show('options', () => jsp.serverList.update('motd'));
                            show('pinned semicolon', () => jsp.serverList.pinMotd('a;b'));
                            show('frozen', () => Object.isFrozen(jsp.serverList));
                        }, 1);
                        system.runTimeout(() => {
                            jsp.serverList.reset();
                            // A reset of a pack that changed nothing since reaches nothing.
                            jsp.serverList.reset();
                            jsp.serverList.update({ onlinePlayers: -3 });
                            jsp.serverList.update({ motd: { motds: ['one', 'two'] } });
                            jsp.serverList.update({ motd: { motds: ['one', 'two'], order: 'random' } });
                            jsp.serverList.pinMotd('down');
                            jsp.serverList.unpinMotd();
                        }, 2);`)
                ],
                { members }
            );
            for (let tick = 0; tick < 3; tick++) scripts.flush();
            scripts.shutdown();

            expect(log.printed()).toEqual([
                'before ["A JSPrismarine server","JSPrismarine",2,20]',
                'after ["§aLobby","JSPrismarine",2,100]',
                'semicolon TypeError: serverList.update takes a string without `;` as its motd',
                'fraction TypeError: serverList.update takes a whole number from -2147483648 to 2147483647 as its onlinePlayers',
                'range TypeError: serverList.update takes a whole number from -2147483648 to 2147483647 as its maxPlayers',
                'no motds TypeError: serverList.update takes a list of at least one string without `;` as its motd.motds',
                'NaN motds TypeError: serverList.update takes a list of at least one string without `;` as its motd.motds',
                'rotated semicolon TypeError: serverList.update takes a list of at least one string without `;` as its motd.motds',
                'order TypeError: serverList.update takes one of in-order, random as its motd.order',
                'options TypeError: serverList.update takes an object as its options',
                'pinned semicolon TypeError: serverList.pinMotd takes a string without `;` as its motd',
                'frozen true'
            ]);
            expect(list.calls).toEqual([
                'update {"motd":"§aLobby","maxPlayers":100}',
                'reset',
                'update {"onlinePlayers":-3}',
                'update {"motd":{"motds":["one","two"],"order":"in-order"}}',
                'update {"motd":{"motds":["one","two"],"order":"random"}}',
                'pin down',
                'unpin',
                'reset'
            ]);
        });

        it("takes the server list's icon as a PNG URL, drawn pixels or null, and refuses anything else", () => {
            const members = new RecordingMembers();
            const list = new RecordingServerList();
            members.serverList = list;
            const { scripts, log } = start(
                [
                    writePack(`import { system } from '@minecraft/server';
                        const show = (label, icon) => {
                            try { jsp.serverList.update({ icon }); } catch (error) { console.warn(label, String(error)); }
                        };
                        let jsp;
                        import('@jsprismarine/server').then((module) => { jsp = module; });
                        system.runTimeout(() => {
                            console.warn('own', String(jsp.serverList.icon));
                            show('png', 'data:image/png;base64,AQID');
                            const pixels = new Uint8Array(64 * 64 * 4).fill(171);
                            pixels[0] = 5;
                            show('pixels', pixels);
                            show('none', null);
                            show('short', new Uint8Array(4));
                            show('wide', new Uint32Array(64 * 64 * 4));
                            show('text', 'https://example.org/icon.png');
                        }, 1);`)
                ],
                { members }
            );
            scripts.flush();
            scripts.flush();
            scripts.shutdown();

            const refusal =
                'TypeError: serverList.update takes a `data:image/png;base64,` URL, a Uint8Array of 16384 bytes or null as its icon';
            expect(log.printed()).toEqual(['own undefined', `short ${refusal}`, `wide ${refusal}`, `text ${refusal}`]);
            const [png, drawn, none] = list.icons;
            expect(list.icons).toHaveLength(3);
            expect(png).toEqual({ png: Buffer.from([1, 2, 3]) });
            expect(drawn).toEqual({ pixels: Buffer.alloc(64 * 64 * 4, 171).fill(5, 0, 1) });
            expect(none).toBeNull();
        });

        it('gives every player list name back when the scripts stop, and only the ones still set', () => {
            const { scripts, world, members } = startWithMembers(`
                system.runTimeout(() => {
                    const [steve, alex] = world.getAllPlayers();
                    jsp.playerList.setDisplayName(steve, 'one');
                    jsp.playerList.setDisplayName(steve, 'two');
                    jsp.playerList.setDisplayName(alex, 'three');
                    jsp.playerList.reset(alex);
                }, 1);`);
            const steve = world.join('Steve');
            const alex = world.join('Alex');
            scripts.flush();
            scripts.flush();
            scripts.reload();
            scripts.flush();
            scripts.flush();
            scripts.shutdown();

            const stop = [`name ${steve} "one"`, `name ${steve} "two"`, `name ${alex} "three"`, `unname ${alex}`];
            expect(members.calls).toEqual([...stop, `unname ${steve}`, ...stop, `unname ${steve}`]);
        });

        /** Two packs that keep the module in a global: `provider`, which registers `demo`, and `consumer`. */
        const startTwoPacks = (providerBody: string, consumerBody: string) => {
            const members = new RecordingMembers();
            const world = new MemoryWorld();
            const pack = (name: string, uuid: string, body: string) =>
                writePack(
                    `import { system, world } from '@minecraft/server';
                    const show = (label, call) => {
                        try { console.warn(label, JSON.stringify(call())); } catch (error) { console.warn(label, String(error)); }
                    };
                    let jsp;
                    let placeholders;
                    import('@jsprismarine/server').then((module) => { jsp = module; });
                    import('@jsprismarine/placeholders').then((module) => { placeholders = module; });
                    ${body}`,
                    '2.0.0',
                    name,
                    uuid
                );
            const { scripts, log } = start(
                [
                    pack('provider', '5f3b0f3e-6f1e-4c1c-9d4a-0b7c0a1a0001', providerBody),
                    pack('consumer', '5f3b0f3e-6f1e-4c1c-9d4a-0b7c0a1a0002', consumerBody)
                ],
                { world, members }
            );
            return { scripts, world, log };
        };

        it('renders the tokens of another pack, with the player as the provider\u2019s own object', () => {
            const { scripts, world, log } = startTwoPacks(
                `system.runTimeout(() => {
                    placeholders.register('demo', {
                        keys: ['name', 'same', 'ping', 'nothing', 'count'],
                        resolve(key, player) {
                            if (key === 'name') return player?.name;
                            if (key === 'same') return player === world.getAllPlayers()[0] ? 'own object' : 'copy';
                            if (key === 'ping') return player === undefined ? undefined : jsp.getPing(player);
                            if (key === 'count') return this.keys.length;
                            return undefined;
                        }
                    });
                }, 1);`,
                `system.runTimeout(() => {
                    const steve = world.getAllPlayers()[0];
                    show('for Steve', () => placeholders.resolve('{demo:name} {demo:same} {demo:ping}ms {demo:count}', steve));
                    show('for no one', () => placeholders.resolve('{demo:name} {demo:ping} {demo:count} {demo:nothing} {demo:other} {other:name} {Demo:name} {demo}', undefined));
                    show('namespaces', () => placeholders.namespaces());
                    show('frozen', () => [Object.isFrozen(placeholders.namespaces()), Object.isFrozen(placeholders.namespaces()[0]), Object.isFrozen(placeholders.namespaces()[0].keys)]);
                }, 2);`
            );
            world.join('Steve');
            scripts.flush();
            scripts.flush();
            scripts.flush();

            expect(log.printed()).toEqual([
                'for Steve "Steve own object {demo:ping}ms 5"',
                'for no one "{demo:name} {demo:ping} 5 {demo:nothing} {demo:other} {other:name} {Demo:name} {demo}"',
                'namespaces [{"namespace":"demo","keys":["name","same","ping","nothing","count"]}]',
                'frozen [true,true,true]'
            ]);
        });

        it('leaves the token of a resolver that throws and logs the throw once per namespace', () => {
            const { scripts, log } = startTwoPacks(
                `system.runTimeout(() => {
                    placeholders.register('bad', { keys: ['boom', 'fine'], resolve: (key) => { if (key === 'boom') throw new RangeError('no value'); return 'ok'; } });
                }, 1);`,
                `system.runTimeout(() => {
                    show('first', () => placeholders.resolve('{bad:boom} {bad:fine} {bad:boom}'));
                    show('second', () => placeholders.resolve('{bad:boom}'));
                }, 2);`
            );
            scripts.flush();
            scripts.flush();
            scripts.flush();

            expect(log.printed()).toEqual(['first "{bad:boom} ok {bad:boom}"', 'second "{bad:boom}"']);
            const reported = log.lines.filter((line) => line.includes('placeholder provider'));
            expect(reported).toHaveLength(1);
            expect(reported[0]).toMatch(
                /^error \[Scripting\] \[provider\] The placeholder provider of bad threw, and its tokens stay as written: RangeError: no value/
            );
        });

        it('refuses a malformed registration, a namespace in use and arguments of the wrong type, naming the member', () => {
            const { scripts, log } = startTwoPacks(
                `system.runTimeout(() => {
                    show('ok', () => Object.keys(placeholders.register('demo', { keys: ['a'], resolve: () => 1 })));
                    show('taken', () => placeholders.register('demo', { keys: ['a'], resolve: () => 1 }));
                    show('namespace', () => placeholders.register('Demo', { keys: ['a'], resolve: () => 1 }));
                    show('key', () => placeholders.register('other', { keys: ['a-b'], resolve: () => 1 }));
                    show('no keys', () => placeholders.register('other', { keys: [], resolve: () => 1 }));
                    show('keys', () => placeholders.register('other', { keys: 'a', resolve: () => 1 }));
                    show('key object', () => placeholders.register('other', { keys: [{}], resolve: () => 1 }));
                    show('resolve', () => placeholders.register('other', { keys: ['a'] }));
                    show('resolve object', () => placeholders.register('other', { keys: ['a'], resolve: {} }));
                    show('provider', () => placeholders.register('other', 7));
                    show('name', () => placeholders.register(7, { keys: ['a'], resolve: () => 1 }));
                    show('text', () => placeholders.resolve(7));
                    show('player', () => placeholders.resolve('x', { id: '1' }));
                }, 1);`,
                `system.runTimeout(() => {
                    show('other pack', () => placeholders.register('demo', { keys: ['a'], resolve: () => 1 }));
                    show('still one', () => placeholders.namespaces().map(({ namespace }) => namespace));
                }, 2);`
            );
            scripts.flush();
            scripts.flush();
            scripts.flush();

            expect(log.printed()).toEqual([
                'ok ["unregister"]',
                'taken Error: The placeholder namespace demo is registered already',
                'namespace TypeError: namespace Demo is not a placeholder name: use lowercase letters, digits and underscores, starting with a letter',
                'key TypeError: key a-b is not a placeholder name: use lowercase letters, digits and underscores, starting with a letter',
                'no keys TypeError: The placeholder namespace other lists no keys',
                'keys TypeError: register takes a list of strings as its keys',
                'key object TypeError: register takes a list of strings as its keys',
                'resolve TypeError: register takes a function as its resolve',
                'resolve object TypeError: register takes a function as its resolve',
                'provider TypeError: register takes an object as its provider',
                'name TypeError: register takes a string as its namespace',
                'text TypeError: resolve takes a string as its text',
                'player TypeError: resolve takes a Player as its player',
                'other pack Error: The placeholder namespace demo is registered already',
                'still one ["demo"]'
            ]);
        });

        it('ends a namespace on unregister and when the scripts stop, so a reload starts with none', () => {
            const { scripts, log } = startTwoPacks(
                `let registration;
                system.runTimeout(() => {
                    show('before registering', () => placeholders.namespaces().length);
                    registration = placeholders.register('demo', { keys: ['a'], resolve: () => 'A' });
                    placeholders.register('kept', { keys: ['b'], resolve: () => 'B' });
                }, 1);
                system.runTimeout(() => { registration.unregister(); registration.unregister(); }, 3);`,
                `system.runInterval(() => show('tick ' + system.currentTick, () => placeholders.resolve('{demo:a}{kept:b}')), 1);`
            );
            scripts.flush();
            scripts.flush();
            scripts.flush();
            scripts.flush();
            scripts.reload();
            scripts.flush();
            scripts.flush();

            // The second runtime registers both again, which a `kept` left behind would refuse.
            expect(log.printed()).toEqual([
                'before registering 0',
                'tick 1 "AB"',
                'tick 2 "AB"',
                'tick 3 "{demo:a}B"',
                'before registering 0',
                'tick 5 "AB"'
            ]);
        });

        it('parses shorthand into a frozen tree and renders a tree or shorthand for a player, with the next change tick', () => {
            const { scripts, world, log } = startTwoPacks(
                `system.runTimeout(() => {
                    placeholders.register('demo', { keys: ['name', 'ping'], resolve: (key, player) => player === undefined ? undefined : key === 'name' ? player.name : 180 });
                }, 1);`,
                `system.runTimeout(() => {
                    const steve = world.getAllPlayers()[0];
                    const template = placeholders.parse('{demo:name} &7{demo:ping}ms');
                    show('parsed', () => template);
                    show('frozen', () => [Object.isFrozen(template), Object.isFrozen(template.rawtext), Object.isFrozen(template.rawtext[0])]);
                    show('tree', () => placeholders.render(template, steve));
                    show('shorthand', () => placeholders.render('{demo:name} &7{demo:ping}ms', steve));
                    show('no player', () => placeholders.render(template));
                    const animated = { rawtext: [
                        { if: '{demo:ping} > 150', then: ['§c', { placeholder: 'demo:ping' }], else: ['§7fast'] },
                        { animate: { interval: 10, frames: [['.'], ['..']] } },
                        { gradient: { colors: ['#ff5555', '#5555ff'], rawtext: ['VIP'] } },
                        { score: { name: '@s', objective: 'kills' } }, ' ', { score: { name: 'Nobody', objective: 'kills' } },
                        ' ', { selector: '@s' }, '|', { selector: '@a' }, '|', { selector: 'Alex' }, '|', { selector: '@e[type=pig]' },
                        ' ', { translate: 'commands.op.success', with: ['x'] }
                    ] };
                    show('animated', () => placeholders.render(animated, steve));
                    show('rendered frozen', () => Object.isFrozen(placeholders.render(animated, steve)));
                    show('bad node', () => placeholders.render({ rawtext: [{ bold: true }] }));
                    show('bad condition', () => placeholders.render({ rawtext: [{ if: '{demo:ping} >', then: [] }] }));
                    show('not a template', () => placeholders.render(7));
                    show('not a player', () => placeholders.render('x', { id: '1' }));
                    show('not shorthand', () => placeholders.parse(7));
                }, 2);`
            );
            const steve = world.join('Steve');
            world.join('Alex');
            world.scoreboard.addObjective('kills', 'Kills');
            world.scoreboard.setScore('kills', { entity: steve }, 7);
            scripts.flush();
            scripts.flush();
            scripts.flush();

            expect(log.printed()).toEqual([
                'parsed {"rawtext":[{"placeholder":"demo:name"},{"text":" §7"},{"placeholder":"demo:ping"},{"text":"ms"}]}',
                'frozen [true,true,true]',
                'tree {"text":"Steve §7180ms"}',
                'shorthand {"text":"Steve §7180ms"}',
                'no player {"text":"{demo:name} §7{demo:ping}ms"}',
                'animated {"text":"§c180.§cV§uI§9P§r7  Steve|Steve, Alex|Alex| commands.op.success","nextChangeTick":10}',
                'rendered frozen true',
                'bad node TypeError: The template node at template.rawtext[0] must be a text, placeholder, if, animate, gradient, translate, score or selector node',
                'bad condition TypeError: The condition {demo:ping} > expects a value, a placeholder or a quoted text at its end',
                'not a template TypeError: The template node at template must be an object with a rawtext list',
                'not a player TypeError: render takes a Player as its player',
                'not shorthand TypeError: parse takes a string as its shorthand'
            ]);
        });

        it('reads, writes and follows the config file through the store, one event per flush, until the scripts stop', () => {
            const store = new MemoryConfigStore();
            const members = new RecordingMembers();
            const pack = writePack(`import { system, world } from '@minecraft/server';
                const show = (label, call) => {
                    try { console.warn(label, JSON.stringify(call())); } catch (error) { console.warn(label, String(error)); }
                };
                let jsp;
                import('@jsprismarine/server').then((module) => { jsp = module; });
                const seen = (event) => show('change', () => [event.value, Object.isFrozen(event.value), Object.isFrozen(event)]);
                system.runTimeout(() => {
                    show('absent', () => [jsp.config.value, 'config' in jsp]);
                    jsp.config.afterEvents.change.subscribe(seen);
                    const other = jsp.config.afterEvents.change.subscribe((event) => show('other', () => event.value));
                    jsp.config.afterEvents.change.unsubscribe(other);
                    jsp.config.write({ interval: 40, groups: { vip: 'x' } });
                    show('after write', () => [jsp.config.value, Object.isFrozen(jsp.config.value.groups)]);
                }, 1);
                system.runTimeout(() => {
                    show('bad write', () => jsp.config.write(undefined));
                    show('bad callback', () => jsp.config.afterEvents.change.subscribe(7));
                }, 3);`);
            const { scripts, log } = start([pack], { members, addonConfig: store });
            scripts.flush();
            scripts.flush();
            // Two changes in one tick give one event, with the value read then.
            store.changedOnDisk(pack, { interval: 10 });
            store.changedOnDisk(pack, { interval: 15 });
            scripts.flush();
            store.changedOnDisk(pack, undefined);
            scripts.flush();
            scripts.reload();
            store.changedOnDisk(pack, { interval: 99 });
            scripts.flush();
            scripts.flush();

            // The second runtime's tick 1 writes again, as the first did.
            expect(store.writes).toEqual(Array<string>(2).fill('probe {"interval":40,"groups":{"vip":"x"}}'));
            expect(log.printed()).toEqual([
                'absent [null,true]',
                'after write [{"interval":40,"groups":{"vip":"x"}},true]',
                'change [{"interval":40,"groups":{"vip":"x"}},true,true]',
                'change [{"interval":15},true,true]',
                'bad write TypeError: config.write takes a value JSON can carry as its value',
                'bad callback TypeError: config.afterEvents.change.subscribe takes a function as its callback',
                'change [null,true,true]',
                // The new runtime subscribes again at its own tick 1, after the change at 99 came in.
                'absent [{"interval":99},true]',
                'after write [{"interval":40,"groups":{"vip":"x"}},true]',
                'change [{"interval":40,"groups":{"vip":"x"}},true,true]'
            ]);
            expect(store.watching.size).toBe(1);
            scripts.shutdown();
            expect(store.watching.size).toBe(0);
        });

        it('refuses a listener that is not a function, drops every subscription of a callback, and stops the watch with the last one', () => {
            const store = new MemoryConfigStore();
            const pack = writePack(`import { system } from '@minecraft/server';
                const show = (label, call) => {
                    try { console.warn(label, JSON.stringify(call())); } catch (error) { console.warn(label, String(error)); }
                };
                let jsp;
                import('@jsprismarine/server').then((module) => { jsp = module; });
                const seen = (event) => show('change', () => event.value);
                const other = (event) => show('other', () => event.value);
                system.runTimeout(() => {
                    show('object', () => jsp.config.afterEvents.change.subscribe({}));
                    jsp.config.afterEvents.change.subscribe(seen);
                    jsp.config.afterEvents.change.subscribe(seen);
                    jsp.config.afterEvents.change.subscribe(other);
                }, 1);
                system.runTimeout(() => jsp.config.afterEvents.change.unsubscribe(seen), 3);
                system.runTimeout(() => jsp.config.afterEvents.change.unsubscribe(other), 5);`);
            const { scripts, log } = start([pack], { members: new RecordingMembers(), addonConfig: store });
            scripts.flush();
            scripts.flush();
            store.changedOnDisk(pack, 1);
            scripts.flush();
            scripts.flush();
            store.changedOnDisk(pack, 2);
            scripts.flush();
            expect(store.watching.size).toBe(1);
            scripts.flush();
            store.changedOnDisk(pack, 3);
            scripts.flush();
            scripts.flush();

            expect(log.printed()).toEqual([
                'object TypeError: config.afterEvents.change.subscribe takes a function as its callback',
                'change 1',
                'change 1',
                'other 1',
                'other 2'
            ]);
            expect(store.watching.size).toBe(0);
        });

        it('spreads a change over flushes within the budget, running each callback once', () => {
            const store = new MemoryConfigStore();
            const pack = writePack(`import { system } from '@minecraft/server';
                let jsp;
                import('@jsprismarine/server').then((module) => { jsp = module; });
                const seen = new Set();
                system.runTimeout(() => {
                    for (let index = 0; index < 1500; index++) {
                        jsp.config.afterEvents.change.subscribe(() => { if (seen.has(index)) console.warn('twice ' + index); seen.add(index); });
                    }
                }, 1);
                system.runInterval(() => console.warn('seen ' + seen.size), 1);`);
            const { scripts, log } = start([pack], {
                members: new RecordingMembers(),
                addonConfig: store,
                watchdog: { hangSteps: 1000, shutdown: false }
            });
            scripts.flush();
            scripts.flush();
            store.changedOnDisk(pack, 1);
            scripts.flush();
            scripts.flush();
            scripts.flush();

            const counts = log
                .printed()
                .filter((line) => line.startsWith('seen '))
                .map((line) => Number(line.slice(5)));
            expect(log.printed().filter((line) => line.startsWith('twice'))).toEqual([]);
            // The budget of 1000 entries per flush spreads the 1500 callbacks over two flushes, none repeated.
            // The interval's own callback takes one of the 1000 entries, the delivery the other 999.
            expect(counts).toEqual([0, 0, 999, 1500]);
        });

        it('leaves config out when the server keeps no config files', () => {
            const { scripts, log } = startWithMembers(`
                system.runTimeout(() => show('config', () => ['config' in jsp, Object.keys(jsp)]), 1);`);
            scripts.flush();
            scripts.flush();

            // A module namespace lists its exports in name order.
            expect(log.printed()).toEqual([
                'config [false,["bossBars","events","getPing","jsprismarine","performance","playerList","text"]]'
            ]);
        });

        /** A pack over members whose permission files are the recording double. */
        const startWithPermissions = (body: string) => {
            const members = new RecordingMembers();
            members.permissions = new RecordingPermissions();
            const world = new MemoryWorld();
            const { scripts, log } = start(
                [
                    writePack(`import { system, world } from '@minecraft/server';
                        const show = (label, call) => {
                            try { console.warn(label, JSON.stringify(call())); } catch (error) { console.warn(label, String(error)); }
                        };
                        let jsp;
                        let placeholders;
                        import('@jsprismarine/server').then((module) => { jsp = module; });
                        import('@jsprismarine/placeholders').then((module) => { placeholders = module; });
                        ${body}`)
                ],
                { world, members }
            );
            return { scripts, world, log, permissions: members.permissions };
        };

        /** Level operations that finish when the test says so. */
        class RecordingLevels implements ScriptLevelMembers {
            public readonly started: string[] = [];
            public readonly finish: Array<(outcome: { value?: unknown; error?: Error }) => void> = [];
            private readonly lobby: ScriptLevelInfo = {
                id: 'lobby-id',
                name: 'lobby',
                attached: true,
                entry: true,
                players: []
            };
            public current(): ScriptLevelInfo {
                return this.lobby;
            }
            public list(): readonly ScriptLevelInfo[] {
                return [this.lobby];
            }
            public levelOf(): ScriptLevelInfo {
                return this.lobby;
            }
            /** The players a transfer brought here, by entity id; the rest logged in here. */
            public readonly transferred = new Set<string>();
            public arrivalOf(player: string): 'join' | 'transfer' {
                return this.transferred.has(player) ? 'transfer' : 'join';
            }
            private later<T>(call: string): Promise<T> {
                this.started.push(call);
                return new Promise<T>((resolve, reject) => {
                    this.finish.push(({ value, error }) =>
                        // The test passes the value the operation answers.
                        error === undefined ? resolve(value as T) : reject(error)
                    );
                });
            }
            public sharedParts(level: string, other: string): readonly string[] {
                return level === other ? ['inventory', 'armor'] : [];
            }
            public transfer(
                player: string,
                level: string,
                toSpawn: boolean,
                place?: ScriptLevelPlace
            ): Promise<boolean> {
                return this.later(
                    `transfer ${player} ${level} ${toSpawn}${place === undefined ? '' : ` ${JSON.stringify(place)}`}`
                );
            }
            public create(name: string, preset?: string, seed?: string): Promise<ScriptLevelInfo> {
                return this.later(`create ${name} ${preset} ${seed}`);
            }
            public attach(level: string): Promise<ScriptLevelInfo> {
                return this.later(`attach ${level}`);
            }
            public detach(level: string): Promise<void> {
                return this.later(`detach ${level}`);
            }
            public delete(level: string): Promise<void> {
                return this.later(`delete ${level}`);
            }
        }

        it('settles a level operation on the flush after the server finishes it, rejecting with its message', async () => {
            const members = new RecordingMembers();
            const levels = new RecordingLevels();
            members.levels = levels;
            const { scripts, log } = start(
                [
                    writePack(`import { system } from '@minecraft/server';
                        import('@jsprismarine/server').then(({ levels }) => {
                            console.warn('current', levels.current.name, Object.isFrozen(levels.current));
                            levels.create('skyblock', { preset: 'minecraft:flat' }).then((level) => console.warn('created', level.id, Object.isFrozen(level)));
                            levels.detach('lobby').catch((error) => console.warn('refused', error.message));
                            levels.delete('archive').then((value) => console.warn('deleted', value));
                        });`)
                ],
                { members }
            );
            scripts.flush();
            expect(levels.started).toEqual([
                'create skyblock minecraft:flat undefined',
                'detach lobby',
                'delete archive'
            ]);
            expect(log.printed()).toEqual(['current lobby true']);

            levels.finish[0]?.({
                value: { id: 'sky-id', name: 'skyblock', attached: true, entry: false, players: [] }
            });
            levels.finish[1]?.({ error: new Error('Level lobby is the level players join first') });
            levels.finish[2]?.({});
            await Promise.resolve();
            expect(log.printed()).toEqual(['current lobby true']);

            scripts.flush();
            expect(log.printed()).toEqual([
                'current lobby true',
                'created sky-id true',
                'refused Level lobby is the level players join first',
                'deleted undefined'
            ]);
        });

        it("keeps each pack's player entries apart, checking keys and values before they reach the server", () => {
            const members = new RecordingMembers();
            const entries = new Map<string, string>();
            const at = (pack: { uuid: string }, player: string, key: string) => `${pack.uuid} ${player} ${key}`;
            members.playerStore = {
                get: (pack, player, key) => entries.get(at(pack, player, key)),
                set: (pack, player, key, json) => {
                    if (json.length > 20) throw new RangeError('too large');
                    entries.set(at(pack, player, key), json);
                },
                delete: (pack, player, key) => entries.delete(at(pack, player, key)),
                keys: (pack, player) =>
                    [...entries.keys()]
                        .filter((entry) => entry.startsWith(`${pack.uuid} ${player} `))
                        .map((entry) => entry.split(' ')[2] ?? '')
            };
            const prelude = `import { system, world } from '@minecraft/server';
                const show = (label, call) => {
                    try { console.warn(label, JSON.stringify(call())); } catch (error) { console.warn(label, error.name, error.message.includes('value.a[1]')); }
                };
                let jsp;
                import('@jsprismarine/server').then((module) => { jsp = module; });`;
            const world = new MemoryWorld();
            const shop = writePack(
                `${prelude}
                system.runTimeout(() => {
                    const steve = world.getAllPlayers()[0];
                    const store = jsp.playerStore;
                    store.set(steve, 'coins', 12);
                    store.set(steve, 'bag', { a: ['x', null] });
                    show('get', () => [store.get(steve, 'bag'), Object.isFrozen(store.get(steve, 'bag').a), store.get(steve, 'none')]);
                    show('nan', () => store.set(steve, 'bad', { a: [1, NaN] }));
                    show('function', () => store.set(steve, 'bad', { a: [1, () => 1] }));
                    show('date', () => store.set(steve, 'bad', { a: [1, new Date(0)] }));
                    const cycle = { a: [] };
                    cycle.a.push(1, cycle);
                    show('cycle', () => store.set(steve, 'bad', cycle));
                    show('undefined', () => store.set(steve, 'bad', undefined));
                    show('limit', () => store.set(steve, 'bad', 'x'.repeat(30)));
                    show('key', () => store.get(steve, ''));
                    show('player', () => store.get({ id: '1' }, 'coins'));
                    show('keys', () => store.keys(steve));
                    show('delete', () => [store.delete(steve, 'bag'), store.delete(steve, 'bag')]);
                    let reads = 0;
                    store.set(steve, 'getter', { get amount() { return reads++ === 0 ? 1 : NaN; } });
                    show('getter', () => [store.get(steve, 'getter'), reads, store.delete(steve, 'getter')]);
                }, 1);`
            );
            const quests = {
                // A pack of its own, whose header UUID the host files its entries by.
                ...writePack(
                    `${prelude}
                system.runTimeout(() => {
                    const steve = world.getAllPlayers()[0];
                    show('other pack', () => [jsp.playerStore.get(steve, 'coins') === undefined, jsp.playerStore.keys(steve)]);
                    jsp.playerStore.set(steve, 'coins', 3);
                }, 2);`
                ),
                uuid: '5d0e6c2a-7f53-4d9a-9b1e-0c3c2b8f4a11'
            };
            const { scripts, log } = start([shop, quests], { world, members });
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();
            scripts.flush();

            expect(log.printed()).toEqual([
                'get [{"a":["x",null]},true,null]',
                'nan TypeError true',
                'function TypeError true',
                'date TypeError true',
                'cycle TypeError true',
                'undefined TypeError false',
                'limit RangeError false',
                'key TypeError false',
                'player TypeError false',
                'keys ["coins","bag"]',
                'delete [true,false]',
                'getter [{"amount":1},1,true]',
                'other pack [true,[]]'
            ]);
            expect([...entries]).toEqual([
                [at(shop, steve, 'coins'), '12'],
                [at(quests, steve, 'coins'), '3']
            ]);
        });

        it('refuses a change from a before-event, as a Script API write is refused there, and lets reads through', () => {
            const members = new RecordingMembers();
            const entries = new Map<string, string>();
            members.playerStore = {
                get: (_pack, player, key) => entries.get(`${player} ${key}`),
                set: (_pack, player, key, json) => void entries.set(`${player} ${key}`, json),
                delete: (_pack, player, key) => entries.delete(`${player} ${key}`),
                keys: () => []
            };
            const world = new MemoryWorld();
            const { scripts, log } = start(
                [
                    writePack(
                        `import { system, world } from '@minecraft/server';
                        let jsp;
                        import('@jsprismarine/server').then((module) => { jsp = module; });
                        const attempt = (label, call) => {
                            try { console.warn(label, JSON.stringify(call())); } catch (error) { console.warn(label, String(error)); }
                        };
                        world.beforeEvents.chatSend.subscribe(({ sender }) => {
                            attempt('set', () => jsp.playerStore.set(sender, 'coins', 1));
                            attempt('delete', () => jsp.playerStore.delete(sender, 'coins'));
                            attempt('bar', () => jsp.bossBars.show(sender, { title: 'hi' }));
                            attempt('get', () => jsp.playerStore.get(sender, 'coins'));
                            system.run(() => attempt('later', () => jsp.playerStore.set(sender, 'coins', 2)));
                        });`,
                        SERVER_BETA
                    )
                ],
                { world, members, betaApis: true }
            );
            const steve = world.join('Steve');
            scripts.flush();
            world.chat(steve, 'hello');
            scripts.flush();

            const refused = (member: string) => `ReferenceError: ${member} cannot be used in restricted execution.`;
            expect(log.printed()).toEqual([
                `set ${refused('playerStore.set')}`,
                `delete ${refused('playerStore.delete')}`,
                `bar ${refused('bossBars.show')}`,
                'get undefined',
                'later undefined'
            ]);
            expect([...entries]).toEqual([[`${steve} coins`, '2']]);
        });

        it('sends a player to a place in a level, refusing one without coordinates, and answers what levels share', () => {
            const members = new RecordingMembers();
            const levels = new RecordingLevels();
            members.levels = levels;
            const { scripts, world, log } = start(
                [
                    writePack(`import { system, world } from '@minecraft/server';
                        let jsp;
                        import('@jsprismarine/server').then((module) => { jsp = module; });
                        const go = (options) => {
                            const [steve] = world.getAllPlayers();
                            jsp.levels.transfer(steve, 'arena', options).catch((error) => console.warn(String(error)));
                        };
                        system.runTimeout(() => {
                            go({ location: { x: 1.5, y: 64, z: -3 } });
                            go({ location: { x: 0, y: 0, z: 0 }, dimension: 'minecraft:nether', rotation: { x: 10, y: 90 } });
                            go({ location: { x: 0, y: 0 } });
                            go({ location: { x: 0, y: 0, z: 0 }, dimension: () => 'minecraft:nether' });
                            go({ location: { x: 0, y: 0, z: 0 }, rotation: { x: 0 } });
                            console.warn(JSON.stringify([jsp.levels.sharedParts('a', 'a'), jsp.levels.sharedParts('a', 'b')]));
                        }, 1);`)
                ],
                { members }
            );
            const steve = world.join('Steve');
            for (let tick = 0; tick < 3; tick++) scripts.flush();

            expect(levels.started).toEqual([
                `transfer ${steve} arena false {"location":{"x":1.5,"y":64,"z":-3}}`,
                `transfer ${steve} arena false {"location":{"x":0,"y":0,"z":0},"dimension":"minecraft:nether","rotation":{"x":10,"y":90}}`
            ]);
            expect(log.printed()).toEqual([
                '[["inventory","armor"],[]]',
                'TypeError: levels.transfer takes an object of finite numbers x, y and z as its location',
                'TypeError: levels.transfer takes a string as its dimension',
                'TypeError: levels.transfer takes an object of finite numbers x and y as its rotation'
            ]);
            scripts.shutdown();
        });

        it('sends components, refuses one a client would, and converts both ways', () => {
            const { scripts, world, log } = startWithMembers(`
                system.runTimeout(() => {
                    const { text } = jsp;
                    const [steve] = world.getAllPlayers();
                    const link = { text: 'Site', color: 'aqua', click_event: { action: 'open_url', url: 'https://example.com' } };
                    show('send', () => text.send(steve, link));
                    show('broadcast', () => text.broadcast(['not a component']));
                    show('broadcast', () => text.broadcast('hello'));
                    show('bad link', () => text.send(steve, { ...link, click_event: { action: 'open_url', url: 'javascript:1' } }));
                    show('bad bold', () => text.send(steve, { text: 'hello', bold: () => true }));
                    show('bad bold broadcast', () => text.broadcast({ text: 'hello', bold: () => true }));
                    show('bad bold toBedrock', () => text.toBedrock({ text: 'hello', bold: () => true }));
                    show('nothing', () => text.send(steve));
                    show('not a player', () => text.send({ id: '1' }, 'x'));
                    show('to', () => text.toBedrock({ text: '', extra: [link, { translate: 'gui.done' }] }));
                    show('from', () => text.fromBedrock({ rawtext: [{ text: '§lA§cB' }] }));
                    show('frozen', () => Object.isFrozen(text.fromBedrock('§aA')));
                    show('from nothing', () => text.fromBedrock(7));
                    world.sendMessage(text.toBedrock({ translate: 'gui.done' }));
                }, 1);`);
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();

            expect(world.texts).toEqual([
                {
                    text: {
                        text: 'Site',
                        color: 'aqua',
                        click_event: { action: 'open_url', url: 'https://example.com' }
                    },
                    player: steve
                },
                { text: 'hello', player: undefined }
            ]);
            expect(world.messages).toEqual(['{"rawtext":[{"translate":"gui.done"}]}']);
            const component = 'TypeError: The text component at component';
            expect(log.printed()).toEqual([
                'send undefined',
                `broadcast ${component} must be a string or an object with text or translate`,
                'broadcast undefined',
                `bad link ${component}.click_event.url must be an http or https URL, with special characters percent-encoded`,
                `bad bold ${component}.bold must be true or false`,
                `bad bold broadcast ${component}.bold must be true or false`,
                `bad bold toBedrock ${component}.bold must be true or false`,
                `nothing ${component} must be a string or an object with text or translate`,
                'not a player TypeError: text.send takes a Player as its player',
                'to {"rawtext":[{"text":"§bSite§r"},{"translate":"gui.done"}]}',
                'from {"text":"","extra":[{"text":"A","bold":true},{"text":"B","bold":true,"color":"red"}]}',
                'frozen true',
                'from nothing TypeError: text.fromBedrock takes a string or a RawMessage as its message'
            ]);
        });

        it("tells a player's login from a transfer into the level, and refuses a player who is gone", () => {
            const members = new RecordingMembers();
            const levels = new RecordingLevels();
            members.levels = levels;
            const world = new MemoryWorld();
            const { scripts, log } = start(
                [
                    writePack(`import { system, world } from '@minecraft/server';
                        let jsp;
                        import('@jsprismarine/server').then((module) => { jsp = module; });
                        world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
                            const arrival = jsp.levels.arrivalOf(player);
                            console.warn(player.name, initialSpawn, arrival.cause, Object.isFrozen(arrival));
                        });
                        system.runTimeout(() => {
                            try { jsp.levels.arrivalOf({ id: 'gone' }); } catch (error) { console.warn(String(error)); }
                        }, 1);`)
                ],
                { world, members }
            );
            world.join('Steve');
            levels.transferred.add(world.join('Alex'));
            scripts.flush();
            scripts.flush();
            expect(log.printed()).toEqual([
                'Steve true join true',
                'Alex true transfer true',
                'TypeError: levels.arrivalOf takes a Player as its player'
            ]);
        });

        it('locks an inventory while any pack does, and lets go as the scripts stop', () => {
            const members = new RecordingMembers();
            /** Each change the server was asked for, with the flush it came in. */
            const locks: [number, string][] = [];
            let flushes = 0;
            members.players = {
                identity: () => undefined,
                find: () => undefined,
                setInventoryLocked: (_player, locked) => void locks.push([flushes, locked ? 'locked' : 'unlocked'])
            };
            const world = new MemoryWorld();
            const pack = (steps: string) =>
                writePack(`import { system, world } from '@minecraft/server';
                    let jsp;
                    import('@jsprismarine/server').then((module) => { jsp = module; });
                    const lock = (locked) => jsp.players.setInventoryLocked(world.getAllPlayers()[0], locked);
                    ${steps}`);
            const { scripts, log } = start(
                [
                    pack(`system.runTimeout(() => { lock(true); lock(true); }, 1);
                        system.runTimeout(() => lock(false), 2);
                        system.runTimeout(() => { try { lock('yes'); } catch (error) { console.warn(String(error)); } }, 2);`),
                    pack(`system.runTimeout(() => lock(true), 1);
                        system.runTimeout(() => lock(false), 3);
                        system.runTimeout(() => lock(true), 4);`)
                ],
                { world, members }
            );
            world.join('Steve');
            for (; flushes < 6; flushes++) scripts.flush();
            scripts.shutdown();

            const [[first = 0] = []] = locks;
            // The pack that unlocks a tick after both locked it leaves the other's lock in place.
            expect(locks).toEqual([
                [first, 'locked'],
                [first + 2, 'unlocked'],
                [first + 3, 'locked'],
                [6, 'unlocked']
            ]);
            expect(log.printed()).toEqual(['TypeError: players.setInventoryLocked takes a boolean as its locked']);
        });

        it('leaves the lock of a player who moved to another level alone as the scripts stop', () => {
            const members = new RecordingMembers();
            const locks: string[] = [];
            members.players = {
                identity: () => undefined,
                find: () => undefined,
                setInventoryLocked: (player, locked) => void locks.push(`${player} ${locked}`)
            };
            const world = new MemoryWorld();
            const { scripts } = start(
                [
                    writePack(`import { world } from '@minecraft/server';
                        let jsp;
                        import('@jsprismarine/server').then((module) => { jsp = module; });
                        world.afterEvents.playerSpawn.subscribe(({ player }) => jsp.players.setInventoryLocked(player, true));`)
                ],
                { world, members }
            );
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();
            expect(locks).toEqual([`${steve} true`]);

            world.moveAway(steve);
            scripts.flush();
            scripts.shutdown();
            expect(locks).toEqual([`${steve} true`]);
        });

        it("reads an online player's identity and finds a known player, leaving out what the server does not know", () => {
            const members = new RecordingMembers();
            const online = new Map<string, ScriptPlayerIdentity>();
            const asked: string[] = [];
            members.players = {
                identity: (player) => online.get(player),
                setInventoryLocked: () => {},
                find: (query) => {
                    asked.push(query);
                    return query === 'alex'
                        ? { key: 'offline:Alex', name: 'Alex', uuid: 'alex-uuid', edition: 'java' }
                        : undefined;
                }
            };
            const world = new MemoryWorld();
            const { scripts, log } = start(
                [
                    writePack(`import { system, world } from '@minecraft/server';
                        const show = (label, call) => {
                            try { console.warn(label, JSON.stringify(call())); } catch (error) { console.warn(label, String(error)); }
                        };
                        let jsp;
                        import('@jsprismarine/server').then((module) => { jsp = module; });
                        system.runTimeout(() => {
                            const steve = world.getAllPlayers()[0];
                            const identity = jsp.players.identity(steve);
                            show('identity', () => [identity, Object.isFrozen(identity)]);
                            show('found', () => jsp.players.find('alex'));
                            show('unknown', () => jsp.players.find('nobody'));
                            show('empty', () => jsp.players.find(''));
                            show('number', () => jsp.players.find(7));
                            show('not a player', () => jsp.players.identity({ id: '1' }));
                        }, 1);
                        system.runTimeout(() => show('left', () => jsp.players.identity(world.getAllPlayers()[0] ?? { id: 'x' })), 2);`)
                ],
                { world, members }
            );
            const steve = world.join('Steve');
            online.set(steve, {
                key: 'xbox:2535',
                name: 'Steve',
                xuid: '2535',
                uuid: 'steve-uuid',
                edition: 'bedrock',
                protocolVersion: 2225,
                address: '127.0.0.1',
                port: 19133
            });
            scripts.flush();
            scripts.flush();

            expect(log.printed()).toEqual([
                'identity [{"key":"xbox:2535","name":"Steve","xuid":"2535","uuid":"steve-uuid","edition":"bedrock","protocolVersion":2225,"address":"127.0.0.1","port":19133},true]',
                'found {"key":"offline:Alex","name":"Alex","uuid":"alex-uuid","edition":"java"}',
                'unknown undefined',
                'empty TypeError: players.find takes a non-empty string as its player',
                'number TypeError: players.find takes a non-empty string as its player',
                'not a player TypeError: players.identity takes a Player as its player'
            ]);
            expect(asked).toEqual(['alex', 'nobody']);

            online.clear();
            scripts.flush();
            expect(log.printed().at(-1)).toBe(
                'left TypeError: players.identity takes a Player who is online as its player'
            );
        });

        it('reads and writes permissions through the server, naming the member in an argument error', () => {
            const { scripts, world, log, permissions } = startWithPermissions(
                `system.runTimeout(() => {
                    const steve = world.getAllPlayers()[0];
                    show('before', () => [jsp.permissions.has(steve, 'minecraft.command.me'), jsp.permissions.groupsOf(steve), jsp.permissions.primaryGroupOf(steve), jsp.permissions.metaOf(steve, 'prefix')]);
                    jsp.permissions.addToGroup(steve, 'vip', '30d');
                    show('after', () => [jsp.permissions.has(steve, 'minecraft.command.me'), jsp.permissions.groupsOf(steve), jsp.permissions.primaryGroupOf(steve), jsp.permissions.metaOf(steve, 'prefix')]);
                    show('frozen', () => Object.isFrozen(jsp.permissions.groupsOf(steve)));
                    jsp.permissions.grant(steve, 'minecraft.command.kick', '2030-01-01T00:00:00Z');
                    jsp.permissions.grantToGroup('vip', 'minecraft.command.*');
                    jsp.permissions.revokeFromGroup('vip', 'minecraft.command.*');
                    jsp.permissions.revoke(steve, 'minecraft.command.kick');
                    jsp.permissions.removeFromGroup(steve, 'vip');
                    show('bad node', () => jsp.permissions.grant(steve, 'bad node'));
                    show('bad group', () => jsp.permissions.grantToGroup('nobody', 'a.b'));
                    show('subject', () => jsp.permissions.grant('vip', 'a.b'));
                    show('group', () => jsp.permissions.grantToGroup(steve, 'a.b'));
                    show('node', () => jsp.permissions.has(steve, 7));
                    show('player', () => jsp.permissions.has({ id: '1' }, 'a.b'));
                    show('perms', () => placeholders.resolve('{perms:primary_group} {perms:groups} {perms:prefix}{perms:suffix} {perms:weight}', steve));
                    show('no one', () => placeholders.resolve('{perms:primary_group}'));
                }, 1);`
            );
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();

            expect(log.printed()).toEqual([
                'before [false,["default"],"default",null]',
                'after [true,["vip","default"],"vip","[VIP] "]',
                'frozen true',
                'bad node RangeError: Permission node "bad node" is not spelled as scope.name',
                'bad group Error: No permission group named "nobody"',
                'subject TypeError: permissions.grant takes a Player as its player',
                'group TypeError: permissions.grantToGroup takes a string as its group',
                'node TypeError: permissions.has takes a string as its node',
                'player TypeError: permissions.has takes a Player as its player',
                'perms "vip vip, default [VIP]  10"',
                'no one "{perms:primary_group}"'
            ]);
            expect(permissions.writes).toEqual([
                `addToGroup ${steve} vip 30d`,
                `grant ${steve} minecraft.command.kick 2030-01-01T00:00:00Z`,
                'grantToGroup vip minecraft.command.*',
                'revokeFromGroup vip minecraft.command.*',
                `revoke ${steve} minecraft.command.kick`,
                `removeFromGroup ${steve} vip`
            ]);
        });

        it("tells permissionsChange subscribers of each change with the pack's own player object, until they unsubscribe or the scripts stop", () => {
            const { scripts, world, log, permissions } = startWithPermissions(
                `let seen = 0;
                const callback = jsp === undefined ? undefined : undefined;
                system.runTimeout(() => {
                    const steve = world.getAllPlayers()[0];
                    const subscribed = jsp.permissions.afterEvents.permissionsChange.subscribe((event) => {
                        seen += 1;
                        const target = event.target;
                        const who = target === undefined ? 'reload' : 'group' in target ? 'group ' + target.group : target.name + ' ' + (target.player === steve ? 'own object' : target.player === undefined ? 'offline' : 'copy');
                        show('change ' + seen, () => [who, Object.isFrozen(event), target === undefined || Object.isFrozen(target)]);
                        if (seen === 3) jsp.permissions.afterEvents.permissionsChange.unsubscribe(subscribed);
                    });
                }, 1);`
            );
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();
            permissions.changed({ target: { name: 'Steve', player: steve } });
            permissions.changed({ target: { group: 'vip' } });
            permissions.changed({ target: { name: 'Alex', player: '999' } });
            permissions.changed({});
            permissions.changed({ target: { name: 'Steve', player: steve } });
            scripts.reload();
            scripts.flush();
            scripts.flush();
            permissions.changed({ target: { name: 'Steve', player: steve } });

            // The reloaded pack subscribes again at its first tick and hears the last change.
            expect(log.printed()).toEqual([
                'change 1 ["Steve own object",true,true]',
                'change 2 ["group vip",true,true]',
                'change 3 ["Alex offline",true,true]',
                'change 1 ["Steve own object",true,true]'
            ]);
            expect(permissions.listeners.size).toBe(1);
            scripts.shutdown();
            expect(permissions.listeners.size).toBe(0);
        });

        it('leaves permissions out when the server has no permission files', () => {
            const { scripts, log } = startWithMembers(
                `system.runTimeout(() => show('members', () => ['permissions' in jsp, 'bossBars' in jsp]), 1);`
            );
            scripts.flush();
            scripts.flush();

            expect(log.printed()).toEqual(['members [false,true]']);
        });

        it("renders a selector node through the world's selector grammar, filters included", () => {
            const { scripts, world, log } = startTwoPacks(
                '',
                `system.runTimeout(() => {
                    const steve = world.getAllPlayers()[0];
                    const render = (selector, player) => placeholders.render({ rawtext: [{ selector }] }, player).text;
                    show('selectors', () => ['@a', '@a[tag=vip]', '@s', 'Alex', '@e[type=pig]', '@e[type=minecraft:pig]', '@e[type=cow]', '@a[bogus=1]', '@a[tag=vip'].map((selector) => render(selector, steve)));
                    show('one of them', () => ['@p', '@r[tag=vip]', '@p[tag=vip]', '@s[tag=vip]'].map((selector) => render(selector, steve)));
                    show('from the console', () => ['@s', '@a'].map((selector) => render(selector, undefined)));
                }, 1);`
            );
            world.join('Steve');
            const alex = world.join('Alex');
            world.addTag(alex, 'vip');
            const pig = world.spawnEntity('minecraft:overworld', 'minecraft:pig', { x: 0, y: 64, z: 0 });
            world.setNameTag(pig, 'Porky');
            scripts.flush();
            scripts.flush();

            // A selector the grammar refuses renders as nothing, as an unmatched one does, and
            // `@s` for the console names nobody.
            // The filter runs before `@p` and `@r` pick one, so an untagged Steve still finds Alex.
            expect(log.printed()).toEqual([
                'selectors ["Steve, Alex","Alex","Steve","Alex","Porky","Porky","","",""]',
                'one of them ["Steve","Alex","Alex",""]',
                'from the console ["","Steve, Alex"]'
            ]);
        });

        it('passes no player to a resolver for a player who left', () => {
            const { scripts, world, log } = startTwoPacks(
                `system.runTimeout(() => {
                    placeholders.register('demo', { keys: ['who'], resolve: (key, player) => player === undefined ? 'no one' : player.name });
                }, 1);`,
                `let steve;
                system.runTimeout(() => { steve = world.getAllPlayers()[0]; show('present', () => placeholders.resolve('{demo:who}', steve)); }, 2);
                system.runTimeout(() => show('gone', () => placeholders.resolve('{demo:who}', steve)), 3);`
            );
            const steve = world.join('Steve');
            scripts.flush();
            scripts.flush();
            scripts.flush();
            world.leave(steve);
            scripts.flush();

            expect(log.printed()).toEqual(['present "Steve"', 'gone "no one"']);
        });

        it('leaves the members that reach the server out when the server gives none', () => {
            const { scripts, log } = start([
                writePack(`import { world } from '@minecraft/server';
                    world.afterEvents.worldLoad.subscribe(async () => {
                        const jsp = await import('@jsprismarine/server');
                        console.warn(JSON.stringify(Object.keys(jsp)), 'performance' in jsp);
                    });`)
            ]);
            scripts.flush();

            expect(log.printed()).toEqual(['["jsprismarine"] false']);
        });

        it('resolves @jsprismarine/placeholders without a manifest entry, once per pack, with or without the server members', () => {
            const { scripts, log } = start([
                writePack(`import { world } from '@minecraft/server';
                    world.afterEvents.worldLoad.subscribe(async () => {
                        const placeholders = await import('@jsprismarine/placeholders');
                        const again = await import('@jsprismarine/placeholders');
                        const jsp = await import('@jsprismarine/server');
                        console.warn(JSON.stringify(Object.keys(placeholders).sort()), placeholders === again, 'placeholders' in jsp);
                        console.warn(JSON.stringify(placeholders.namespaces()), Object.isFrozen(placeholders.namespaces()));
                    });`)
            ]);
            scripts.flush();

            expect(log.printed()).toEqual([
                '["namespaces","parse","register","render","resolve"] true false',
                '[] true'
            ]);
        });

        it('rejects another @jsprismarine/ module and an undeclared @minecraft/ one with BDS’s message', () => {
            const { scripts, log } = start([
                writePack(`import { world } from '@minecraft/server';
                    const attempt = (name) => import(name).then(() => console.warn(name + ' resolved'), (error) => console.warn(String(error)));
                    world.afterEvents.worldLoad.subscribe(() => attempt('@jsprismarine/other').then(() => attempt('@minecraft/server-net')));`)
            ]);
            scripts.flush();

            expect(log.printed()).toEqual([
                'ReferenceError: Module [@jsprismarine/other] is unrecognized. If this is a Native module, did you remember to add it to your manifest.json?',
                'ReferenceError: Module [@minecraft/server-net] is unrecognized. If this is a Native module, did you remember to add it to your manifest.json?'
            ]);
        });
    });

    describe('the core members', () => {
        /** Runs `body` once the world has loaded, printing each line it returns through `console.warn`. */
        const run = (body: string, world = new MemoryWorld()) => {
            const { scripts, log } = start(
                [
                    writePack(`import * as mc from '@minecraft/server';
                    const { world, system, ItemStack, BlockPermutation } = mc;
                    const show = (label, call) => {
                        try { console.warn(label, JSON.stringify(call())); } catch (error) { console.warn(label, JSON.stringify(String(error))); }
                    };
                    world.afterEvents.worldLoad.subscribe(() => { ${body} });`)
                ],
                { world }
            );
            scripts.flush();
            return { scripts, world, printed: log.printed() };
        };

        it('reads an entity with one host call and one world read per member', () => {
            const world = new MemoryWorld();
            const { scripts } = start(
                [
                    writePack(`import { system, world } from '@minecraft/server';
                        let stand;
                        world.afterEvents.worldLoad.subscribe(() => {
                            stand = world.getDimension('overworld').spawnEntity('minecraft:armor_stand', { x: 0, y: -60, z: 0 });
                        });
                        system.runTimeout(() => { for (let i = 0; i < 10; i++) stand.location.y; }, 1);`)
                ],
                { world }
            );
            scripts.flush();
            const calls = scripts.stats().hostCalls;
            const reads = world.reads.entity;
            scripts.flush();

            expect(scripts.stats().hostCalls - calls).toBe(10);
            expect(world.reads.entity - reads).toBe(10);
        });

        it('gives an entity its members, and throws BDS errors once it is killed', () => {
            const { printed } = run(`
                const overworld = world.getDimension('overworld');
                show('unknown', () => overworld.spawnEntity('jsp_nothing', { x: 0, y: -60, z: 0 }));
                show('unloaded', () => overworld.spawnEntity('armor_stand', { x: 9999.5, y: -60, z: 0 }));
                const stand = overworld.spawnEntity('armor_stand', { x: 0.5, y: -60, z: 0.5 });
                show('read', () => [stand.typeId, stand.location, stand.dimension === overworld, stand.isValid, stand.nameTag]);
                stand.nameTag = 'Named';
                show('tags', () => [stand.addTag('a'), stand.addTag('a'), stand.hasTag('a'), stand.getTags(), stand.removeTag('a'), stand.removeTag('a')]);
                stand.teleport({ x: 2.5, y: -60, z: 3.5 });
                show('query', () => [
                    overworld.getEntities({ type: 'armor_stand' })[0] === stand,
                    overworld.getEntities({ name: 'Named' }).length,
                    overworld.getEntities({ location: { x: 0, y: -60, z: 0 }, maxDistance: 2 }).length,
                    stand.location
                ]);
                show('kill', () => [stand.kill(), stand.isValid, stand.id, stand.typeId]);
                show('location', () => stand.location);
                show('nameTag', () => { stand.nameTag = 'x'; });
                show('addTag', () => stand.addTag('b'));`);

            expect(printed).toEqual([
                `unknown "InvalidArgumentError: Invalid value passed to argument [0]. 'minecraft:jsp_nothing' is not a valid entity type."`,
                'unloaded "LocationInUnloadedChunkError: Trying to access location (9999.0, -60.0, 0.0) which is not in a chunk currently loaded and ticking."',
                'read ["minecraft:armor_stand",{"x":0.5,"y":-60,"z":0.5},true,true,""]',
                'tags [true,false,true,["a"],true,false]',
                'query [true,1,0,{"x":2.5,"y":-60,"z":3.5}]',
                'kill [true,false,"1","minecraft:armor_stand"]',
                `location "InvalidEntityError: Failed to get property 'location' due to Entity being invalid (has the Entity been removed?)."`,
                `nameTag "InvalidEntityError: Failed to set property 'nameTag' due to Entity being invalid (has the Entity been removed?)."`,
                `addTag "InvalidEntityError: Failed to call function 'addTag' due to Entity being invalid (has the Entity been removed?)."`
            ]);
        });

        it('turns an entity the way the rotation of a teleport says, and leaves it facing as it did without one', () => {
            const { printed } = run(`
                const stand = world.getDimension('overworld').spawnEntity('armor_stand', { x: 0, y: -60, z: 0 });
                stand.teleport({ x: 1, y: -60, z: 0 }, { rotation: { x: 10, y: 90 } });
                show('turned', () => stand.getRotation());
                stand.teleport({ x: 2, y: -60, z: 0 });
                show('kept', () => stand.getRotation());
                show('half', () => stand.teleport({ x: 9, y: -60, z: 0 }, { rotation: { x: 10 } }));
                show('still', () => stand.location.x);`);

            expect(printed).toEqual([
                'turned {"x":10,"y":90}',
                'kept {"x":10,"y":90}',
                expect.stringContaining('half "TypeError: Native type conversion failed.'),
                'still 2'
            ]);
        });

        it("reads and writes an entity's inventory through copies of its stacks", () => {
            const { printed } = run(`
                const cart = world.getDimension('overworld').spawnEntity('chest_minecart', { x: 0, y: -60, z: 0 });
                const container = cart.getComponent('inventory').container;
                container.setItem(3, new ItemStack('apple', 5));
                container.getItem(3).amount = 1;
                show('slots', () => [container.size, container.emptySlotsCount, container.getItem(3).amount, container.getItem(0)]);
                show('out of range', () => container.setItem(27));
                cart.remove();
                show('gone', () => [container.isValid, cart.isValid]);
                show('size', () => container.size);`);

            expect(printed).toEqual([
                'slots [27,26,5,null]',
                `out of range "Error: Invalid container slot provided '27'. Maximum slot is '26'."`,
                'gone [false,false]',
                `size "Error: Failed to get property 'size'."`
            ]);
        });

        it('reads, sets and resolves blocks', () => {
            const { printed } = run(`
                const overworld = world.getDimension('overworld');
                const grass = overworld.getBlock({ x: 0.5, y: -61, z: -0.5 });
                show('read', () => [grass.typeId, grass.location, grass.dimension === overworld, grass.permutation.type.id]);
                show('unloaded', () => overworld.getBlock({ x: 9999, y: 0, z: 0 }) === undefined);
                show('below', () => overworld.getBlock({ x: 0, y: -65, z: 0 }));
                grass.setType('stone');
                show('setType', () => [grass.typeId, overworld.getBlock({ x: 0, y: -61, z: -1 }).typeId]);
                show('unknown type', () => grass.setType('jsp_nothing'));
                const log = BlockPermutation.resolve('oak_log', { pillar_axis: 'x' });
                grass.setPermutation(log);
                show('permutation', () => [grass.permutation.getAllStates(), grass.permutation.getState('pillar_axis')]);
                show('bad value', () => BlockPermutation.resolve('oak_log', { pillar_axis: 'w' }).getAllStates());
                show('unknown block', () => BlockPermutation.resolve('jsp_nothing'));
                show('unknown state', () => BlockPermutation.resolve('oak_log', { jsp: 1 }));`);

            expect(printed).toEqual([
                'read ["minecraft:grass_block",{"x":0,"y":-61,"z":-1},true,"minecraft:grass_block"]',
                'unloaded true',
                'below "LocationOutOfWorldBoundariesError: Trying to access location (0.0, -65.0, 0.0) which is outside of the world boundaries."',
                'setType ["minecraft:stone","minecraft:stone"]',
                'unknown type "Error: Block type minecraft:jsp_nothing not found."',
                'permutation [{"pillar_axis":"x"},"x"]',
                'bad value {"pillar_axis":"y"}',
                'unknown block "Error: Failed to resolve block \\"minecraft:jsp_nothing\\"."',
                'unknown state "Error: Failed to resolve block \\"minecraft:oak_log\\" with properties: {\\"jsp\\":1}\\n"'
            ]);
        });

        it('makes item stacks that keep what a script writes', () => {
            const { printed } = run(`
                const apple = new ItemStack('apple', 3);
                show('new', () => [apple.typeId, apple.amount, apple.nameTag === undefined, apple.getLore()]);
                apple.nameTag = 'Named';
                apple.setLore(['a', 'b']);
                apple.amount = 65;
                show('written', () => [apple.nameTag, apple.getLore(), apple.amount]);
                show('amount 0', () => { apple.amount = 0; });
                show('unknown', () => new ItemStack('jsp_nothing'));`);

            expect(printed).toEqual([
                'new ["minecraft:apple",3,true,[]]',
                'written ["Named",["a","b"],64]',
                'amount 0 "PropertyOutOfBoundsError: Unsupported or out of bounds value set on Property: amount, Value: 0, Property bounds: [1, 255]"',
                `unknown "Error: Invalid item identifier 'minecraft:jsp_nothing'."`
            ]);
        });

        it('sends the player events, finds players, and keeps one object per player', () => {
            const world = new MemoryWorld();
            const { scripts, log } = start(
                [
                    writePack(`import { world } from '@minecraft/server';
                        world.afterEvents.playerJoin.subscribe((event) => console.warn('join', event.playerName));
                        world.afterEvents.playerSpawn.subscribe((event) => console.warn('spawn', event.player.name, event.initialSpawn, event.player === world.getAllPlayers()[0]));
                        world.beforeEvents.playerLeave.subscribe((event) => console.warn('leaving', event.player.name));
                        world.afterEvents.playerLeave.subscribe((event) => console.warn('left', event.playerName, world.getPlayers({ name: 'Alex' }).length));
                        world.afterEvents.playerSpawn.subscribe((event) => {
                            event.player.sendMessage('hi');
                            try { world.getPlayers({ type: 'player' }); } catch (error) { console.warn(String(error)); }
                        });`)
                ],
                { world }
            );
            const alex = world.join('Alex');
            scripts.flush();
            world.leave(alex);
            scripts.flush();

            expect(log.printed()).toEqual([
                'join Alex',
                'spawn Alex true true',
                'CommandError: Error occurred with parsing command params: Type argument applied to player-only selector',
                'leaving Alex',
                'left Alex 0'
            ]);
            expect(world.messages).toEqual([`${alex}> hi`]);
        });

        it('runs commands and sends scriptEventReceive for /scriptevent', () => {
            const { world, printed } = run(`
                system.afterEvents.scriptEventReceive.subscribe((event) =>
                    console.warn('event', event.id, event.message, event.sourceType, event.sourceEntity === undefined));
                const overworld = world.getDimension('overworld');
                show('scriptevent', () => overworld.runCommand('/scriptevent jsp:hello hi there').successCount);
                show('unknown', () => overworld.runCommand('jspnothing'));`);

            // The event comes in the same flush, after the callback that ran the command, as on BDS.
            expect(printed).toEqual([
                'scriptevent 1',
                'unknown "CommandError: Error occurred with parsing command params: Syntax error: Unexpected \\"jspnothing\\": at \\">>jspnothing<<\\""',
                'event jsp:hello hi there Server true'
            ]);
            expect(world.commands).toEqual([
                'minecraft:overworld: scriptevent jsp:hello hi there',
                'minecraft:overworld: jspnothing'
            ]);
        });

        it('finds an entity by id, and reads its rotation, head and view', () => {
            const world = new MemoryWorld();
            const { printed } = run(
                `
                const overworld = world.getDimension('overworld');
                const stand = overworld.spawnEntity('armor_stand', { x: 0.5, y: -60, z: 0.5 });
                show('getEntity', () => [world.getEntity(stand.id) === stand, world.getEntity('-5'), world.getEntity('x1')]);
                show('getPlayers', () => overworld.getPlayers().length);
                show('look', () => [stand.getRotation(), stand.getHeadLocation(), stand.getViewDirection(), stand.isSneaking]);
                globalThis.stand = stand;`,
                world
            );

            expect(printed).toEqual([
                `getEntity "Error: Entity id 'x1' is invalid."`,
                'getPlayers 0',
                'look [{"x":0,"y":0},{"x":0.5,"y":-58.5,"z":0.5},{"x":0,"y":0,"z":1},false]'
            ]);
        });

        it('turns a rotation into the direction BDS gives', () => {
            const near = (vector: { x: number; y: number; z: number }) =>
                [vector.x, vector.y, vector.z].map((part) => Math.round(part * 1000) / 1000);
            expect(near(viewDirection({ x: 0, y: 90 }))).toEqual([-1, 0, 0]);
            expect(near(viewDirection({ x: -90, y: 0 }))).toEqual([0, 1, 0]);
            expect(near(viewDirection({ x: 0, y: 180 }))).toEqual([-0, 0, -1]);
        });

        it('adds items onto matching stacks first, then into empty slots, and hands back the rest', () => {
            const { printed } = run(`
                const cart = world.getDimension('overworld').spawnEntity('chest_minecart', { x: 0, y: -60, z: 0 });
                const container = cart.getComponent('inventory').container;
                const slot = (index) => { const item = container.getItem(index); return item && [item.typeId, item.amount, item.nameTag]; };
                container.setItem(2, new ItemStack('apple', 60));
                show('merge', () => [container.addItem(new ItemStack('apple', 10)), slot(0), slot(2)]);
                const named = new ItemStack('apple', 2);
                named.nameTag = 'Shiny';
                container.addItem(named);
                show('named', () => [slot(0), slot(1)]);
                for (let index = 0; index < 27; index++) container.setItem(index, new ItemStack('stone', 64));
                container.setItem(26, new ItemStack('stone', 60));
                show('full', () => { const left = container.addItem(new ItemStack('stone', 10)); return [left.typeId, left.amount, slot(26)]; });
                cart.remove();
                show('gone', () => container.addItem(new ItemStack('apple')));`);

            expect(printed).toEqual([
                'merge [null,["minecraft:apple",6,null],["minecraft:apple",64,null]]',
                'named [["minecraft:apple",6,null],["minecraft:apple",2,"Shiny"]]',
                'full ["minecraft:stone",6,["minecraft:stone",64,null]]',
                `gone "Error: Failed to call function 'addItem'."`
            ]);
        });

        it("reads and sets a player's game mode and hotbar slot", () => {
            const world = new MemoryWorld();
            const { scripts, log } = start(
                [
                    writePack(`import { world } from '@minecraft/server';
                        world.afterEvents.playerSpawn.subscribe(({ player }) => {
                            console.warn(player.getGameMode(), player.selectedSlotIndex);
                            player.setGameMode('Creative');
                            player.selectedSlotIndex = 4;
                            console.warn(player.getGameMode(), player.selectedSlotIndex);
                            try { player.selectedSlotIndex = 9; } catch (error) { console.warn(String(error)); }
                            console.warn(player.dimension.getPlayers().map((each) => each.name).join());
                        });`)
                ],
                { world }
            );
            world.join('Alex');
            scripts.flush();

            expect(log.printed()).toEqual([
                'Survival 0',
                'Creative 4',
                'PropertyOutOfBoundsError: Unsupported or out of bounds value set on Property: selectedSlot, Value: 9, Property bounds: [0, 8]',
                'Alex'
            ]);
        });

        it('sends entitySpawn, entityHurt and entityDie with the damage source', () => {
            const { printed } = run(`
                const name = (entity) => entity === undefined ? 'none' : entity.typeId;
                const source = ({ cause, damagingEntity, damagingProjectile }) => [cause, name(damagingEntity), name(damagingProjectile)].join(' ');
                world.afterEvents.entitySpawn.subscribe((event) => console.warn('spawn', event.entity.typeId, event.cause));
                world.afterEvents.entityHurt.subscribe((event) => console.warn('hurt', event.hurtEntity.typeId, event.damage, source(event.damageSource)));
                world.afterEvents.entityDie.subscribe((event) => console.warn('die', event.deadEntity.typeId, event.deadEntity.isValid, source(event.damageSource)));
                const overworld = world.getDimension('overworld');
                const stand = overworld.spawnEntity('armor_stand', { x: 0, y: -60, z: 0 });
                const pig = overworld.spawnEntity('pig', { x: 2, y: -60, z: 0 });
                show('hurt', () => [pig.applyDamage(3), pig.applyDamage(0), pig.applyDamage(2, { cause: 'entityAttack', damagingEntity: stand })]);
                show('fatal', () => [pig.applyDamage(50, { cause: 'fall' }), pig.isValid]);
                show('dead', () => pig.applyDamage(1));`);

            expect(printed).toEqual([
                'hurt [true,false,true]',
                'fatal [true,false]',
                `dead "InvalidEntityError: Failed to call function 'applyDamage' due to Entity being invalid (has the Entity been removed?)."`,
                'spawn minecraft:armor_stand Spawned',
                'spawn minecraft:pig Spawned',
                'hurt minecraft:pig 3 none none none',
                'hurt minecraft:pig 2 entityAttack minecraft:armor_stand none',
                'hurt minecraft:pig 50 fall none none',
                'die minecraft:pig false fall none none'
            ]);
        });

        it('frees the handles of the arrays and objects it returns', () => {
            const { scripts } = run(`
                const overworld = world.getDimension('overworld');
                overworld.spawnEntity('armor_stand', { x: 0, y: -60, z: 0 });
                globalThis.query = () => { for (let i = 0; i < 50; i++) { overworld.getEntities(); overworld.getBlock({ x: 0, y: -61, z: 0 }).permutation; } };
                query();`);
            const before = scripts.stats().handles;
            scripts.flush();
            expect(scripts.stats().handles).toBe(before);
        });
    });
});

describe('jobStepsForTick', () => {
    const period = 50;

    it("gives an idle tick's jobs the whole period", () => {
        expect(jobStepsForTick({ periodMs: period, lastTickMs: 0, lastJobSteps: 0 })).toBe(
            period * STEPS_PER_MILLISECOND
        );
    });

    it('gives the jobs what the rest of the last tick left of the period, counting their own steps out', () => {
        // 40 ms, 10 of them the jobs' 100 steps: the rest took 30, which leaves 20 ms.
        expect(jobStepsForTick({ periodMs: period, lastTickMs: 40, lastJobSteps: 100 })).toBe(
            20 * STEPS_PER_MILLISECOND
        );
    });

    it('keeps the fixed budget for a tick that ran over its period', () => {
        expect(jobStepsForTick({ periodMs: period, lastTickMs: 80, lastJobSteps: 0 })).toBe(JOB_STEPS_PER_TICK);
    });
});
