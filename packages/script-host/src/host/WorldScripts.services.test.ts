/**
 * `@jsprismarine/services` in a runtime: packs in the world's order, each in a context of its own,
 * providing, patching and calling services within one tick.
 */
import { rmSync } from 'node:fs';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { ScriptHostLibrary } from '../ScriptEngine';
import { writeInlinePack } from '../testing/inlinePack.test-utils';
import { loadLibrary, scriptHostAvailable, TEST_SERVER } from '../testing/library.test-utils';
import { MemoryWorld } from '../testing/memoryWorld.test-utils';
import { readScriptConfig } from './pack';
import { WorldScripts } from './WorldScripts';

/** What a runtime wrote to the content log. */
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

/**
 * A pack that keeps the services module in `services` and prints with `show`. Its body runs in a
 * `system.runTimeout` at its tick, so the packs act in the order the test gives them.
 */
const servicePack = (name: string, index: number, ticks: Readonly<Record<number, string>>) => {
    const timeouts = Object.entries(ticks)
        .map(([tick, body]) => `system.runTimeout(() => {\n${body}\n}, ${tick});`)
        .join('\n');
    const { pack, directory } = writeInlinePack(
        `import { system } from '@minecraft/server';
        const show = (label, call) => {
            try { console.warn(label, JSON.stringify(call())); } catch (error) { console.warn(label, String(error)); }
        };
        let services;
        import('@jsprismarine/services').then((module) => { services = module; });
        ${timeouts}`,
        { name, moduleUuid: `5f3b0f3e-6f1e-4c1c-9d4a-0b7c0a1a000${index}` }
    );
    directories.push(directory);
    return pack;
};

/** The economy addon's service, provided at tick 1. */
const ECONOMY = `
    const balances = { Steve: 40 };
    services.provide('economy:bank', {
        version: '1.2.0',
        data: { start: 100, currency: { name: 'coin', symbol: 'c' } },
        methods: {
            balance: (name) => balances[name] ?? services.get('economy:bank').data.start,
            pay: (name, amount) => { balances[name] = (balances[name] ?? 0) + amount; return balances[name]; },
            each(names, visit) { for (const name of names) visit({ name, balance: balances[name] ?? 0 }); return names.length; },
            fail() { throw new RangeError('no such account'); },
            date: () => new Date(0),
            // A getter that catches the refusal of a nested call, then throws its own error.
            nested: () => ({
                get total() {
                    try { services.get('economy:bank').call('date'); } catch {}
                    throw new RangeError('no total');
                }
            }),
            context: () => typeof services
        }
    });`;

describe.skipIf(!scriptHostAvailable())('@jsprismarine/services', () => {
    let library: ScriptHostLibrary;

    beforeAll(() => {
        library = loadLibrary();
    });

    const runtimes: WorldScripts[] = [];

    afterEach(() => {
        for (const runtime of runtimes.splice(0)) runtime.shutdown();
    });

    /** Starts the packs in the world's order and runs `ticks` flushes. */
    const run = (packs: ReturnType<typeof servicePack>[], ticks = 4) => {
        const log = new Log();
        const scripts = new WorldScripts({
            server: TEST_SERVER,
            library,
            world: new MemoryWorld(),
            packs,
            config: readScriptConfig(undefined),
            log,
            randomSeed: () => 1n
        });
        runtimes.push(scripts);
        scripts.startEarly();
        scripts.startWorld();
        for (let tick = 0; tick < ticks; tick++) scripts.flush();
        return { scripts, log };
    };

    it('calls another pack within the tick, with plain data and callbacks both ways', () => {
        const { log } = run([
            servicePack('economy', 1, { 1: ECONOMY }),
            servicePack('quests', 2, {
                2: `
                const bank = services.get('economy:bank', '^1.0');
                const seen = [];
                show('balance', () => bank.call('balance', 'Steve'));
                show('default', () => bank.call('balance', 'Alex'));
                show('pay', () => bank.call('pay', 'Alex', 5));
                show('each', () => bank.call('each', ['Steve', 'Alex'], (account) => { seen.push(account); }));
                show('seen', () => seen);
                show('own context', () => bank.call('context'));
                show('service', () => [bank.id, bank.version, bank.pack, bank.data]);
                show('frozen', () => Object.isFrozen(bank.data.currency));
                show('list', () => services.list());`
            })
        ]);

        expect(log.printed()).toEqual([
            'balance 40',
            'default 100',
            'pay 5',
            'each 2',
            'seen [{"name":"Steve","balance":40},{"name":"Alex","balance":5}]',
            'own context "object"',
            'service ["economy:bank","1.2.0","economy",{"start":100,"currency":{"name":"coin","symbol":"c"}}]',
            'frozen true',
            'list [{"id":"economy:bank","version":"1.2.0","pack":"economy","methods":["balance","pay","each","fail","date","nested","context"],"patches":[]}]'
        ]);
    });

    it('throws a clear error for a missing or incompatible service, a missing method and one that throws', () => {
        const { log } = run([
            servicePack('economy', 1, { 1: ECONOMY }),
            servicePack('quests', 2, {
                2: `
                show('missing', () => services.get('guilds:roster'));
                show('incompatible', () => services.get('economy:bank', '^2'));
                show('range', () => services.get('economy:bank', 'latest'));
                show('id', () => services.get('bank'));
                const bank = services.get('economy:bank', '1.x');
                show('no method', () => bank.call('refund'));
                show('throws', () => bank.call('fail'));
                show('class result', () => bank.call('date'));
                show('caught refusal', () => bank.call('nested'));
                show('map argument', () => bank.call('pay', new Map(), 1));
                show('nan argument', () => bank.call('pay', 'Alex', NaN));
                show('reserved', () => bank.call('pay', { '$jsprismarine:callback': 0 }, 1));
                show('function data', () => services.provide('quests:log', { version: '1.0.0', methods: { add() {} }, data: { add() {} } }));
                show('no methods', () => services.provide('quests:log', { version: '1.0.0', methods: {} }));
                show('method', () => services.provide('quests:log', { version: '1.0.0', methods: { add: 1 } }));
                show('version', () => services.provide('quests:log', { version: '1', methods: { add() {} } }));
                show('definition', () => services.provide('quests:log', 7));
                show('still none', () => services.list().map(({ id }) => id));`
            })
        ]);

        expect(log.printed()).toEqual([
            'missing Error: No pack provides the service guilds:roster',
            'incompatible Error: The service economy:bank is at version 1.2.0, outside the range ^2',
            'range TypeError: The version range latest does not parse: latest is not a version',
            'id TypeError: bank is not a service id: use namespace:name, each part lowercase letters, digits and underscores starting with a letter',
            'no method Error: The service economy:bank has no method refund',
            'throws Error: The method fail of the service economy:bank threw RangeError: no such account',
            'class result TypeError: result is not plain data: it is not a plain object or array',
            'caught refusal Error: The method nested of the service economy:bank threw RangeError: no total',
            'map argument TypeError: arguments[0] is not plain data: it is not a plain object or array',
            'nan argument TypeError: arguments[1] is not plain data: it is not a finite number',
            'reserved TypeError: arguments[0].$jsprismarine:callback is not plain data: the key is reserved',
            'function data TypeError: data.add is not plain data: a function crosses only in the arguments of a call',
            'no methods TypeError: The service provider for quests:log has no methods',
            'method TypeError: provide takes a function as its methods.add',
            'version TypeError: The service version 1 is not MAJOR.MINOR.PATCH',
            'definition TypeError: provide takes an object as its service',
            'still none ["economy:bank"]'
        ]);
    });

    it('lets a later pack patch the service and an earlier pack never replace it', () => {
        const { log } = run(
            [
                servicePack('rival', 1, {
                    1: `services.provide('economy:bank', { version: '0.9.0', methods: { balance: () => -1 } });`
                }),
                servicePack('economy', 2, { 1: ECONOMY }),
                servicePack('quests', 3, {
                    2: `
                const bank = services.get('economy:bank', '^1');
                show('patched', () => [bank.call('balance', 'Alex'), bank.call('balance', 'Steve'), bank.data]);
                show('list', () => services.list().map(({ pack, patches }) => [pack, patches]));`,
                    4: `
                const bank = services.get('economy:bank', '^1');
                show('unpatched', () => [bank.call('balance', 'Alex'), bank.data.start]);`
                }),
                servicePack('tuning', 4, {
                    1: `
                const patch = services.patch('economy:bank', {
                    version: '^1.1',
                    data: { start: 250, currency: { symbol: '$' } },
                    methods: { balance: (name) => (name === 'Steve' ? 1000 : services.get('economy:bank').data.start) }
                });
                system.runTimeout(() => patch.unregister(), 2);`
                })
            ],
            6
        );

        expect(log.printed()).toEqual([
            'patched [250,1000,{"start":250,"currency":{"name":"coin","symbol":"$"}}]',
            'list [["economy",["tuning"]]]',
            'unpatched [100,100]'
        ]);
        expect(log.lines.filter((line) => line.includes('does not apply'))).toEqual([]);
    });

    it('reports a patch for another major version once, and ends every registration on a reload', () => {
        const { scripts, log } = run([
            servicePack('economy', 1, { 1: ECONOMY }),
            servicePack('tuning', 2, {
                1: `services.patch('economy:bank', { version: '^2', data: { start: 0 } });`,
                2: `
                show('start', () => services.get('economy:bank').data.start);
                show('again', () => services.get('economy:bank').data.start);
                show('twice', () => services.patch('economy:bank', { version: '^2', data: {} }));`
            })
        ]);
        scripts.reload();
        for (let tick = 0; tick < 4; tick++) scripts.flush();

        // The second run provides and patches the same ids again, which it could not had the first
        // run's registrations outlived its scripts.
        const round = [
            '[tuning] The patch of economy:bank is for ^2, and the service is at 1.2.0, so it does not apply',
            'start 100',
            'again 100',
            'twice Error: The pack already patches the service economy:bank'
        ];
        expect(log.printed()).toEqual([...round, ...round]);
    });
});
