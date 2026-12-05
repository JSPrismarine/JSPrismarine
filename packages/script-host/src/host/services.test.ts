import { describe, expect, it } from 'vitest';

import type { ServiceOwner } from './services';
import { ScriptServices } from './services';

/** A pack at a place in the world's pack order. */
const pack = (name: string, rank: number): ServiceOwner => ({ name, rank });

/** A registry whose methods are their names, recording what it disposes and skips. */
const setup = () => {
    const disposed: string[] = [];
    const skipped: string[] = [];
    const services = new ScriptServices<string>({
        dispose: (method) => disposed.push(method),
        skipped: (owner, id, version) => skipped.push(`${owner.name} ${id} ${version}`)
    });
    return { services, disposed, skipped };
};

/** Methods named for the pack that gives them. */
const methods = (owner: string, ...names: string[]): Map<string, string> =>
    new Map(names.map((name) => [name, `${owner}.${name}`]));

/** The resolved service as plain values: version, provider, data, and each method's own name. */
const shape = (services: ScriptServices<string>, id: string, range = '*') => {
    const resolved = services.get(id, range);
    return {
        version: resolved.version,
        pack: resolved.owner.name,
        data: resolved.data,
        methods: Object.fromEntries([...resolved.methods].map(([name, { method }]) => [name, method])),
        patches: resolved.patches.map((owner) => owner.name)
    };
};

describe('ScriptServices', () => {
    const economy = pack('economy', 0);
    const rival = pack('rival', 1);
    const tuning = pack('tuning', 2);

    it('gives a provided service to a range that matches its version', () => {
        const { services } = setup();
        services.provide(economy, 'economy:bank', {
            version: '1.2.0',
            methods: methods('economy', 'balance', 'pay'),
            data: { start: 100 }
        });

        expect(shape(services, 'economy:bank', '^1.0.0')).toEqual({
            version: '1.2.0',
            pack: 'economy',
            data: { start: 100 },
            methods: { balance: 'economy.balance', pay: 'economy.pay' },
            patches: []
        });
    });

    it('throws for a missing service and for one outside the range, naming the version found', () => {
        const { services } = setup();
        expect(() => services.get('economy:bank', '*')).toThrow('No pack provides the service economy:bank');
        services.provide(economy, 'economy:bank', { version: '1.2.0', methods: methods('economy', 'balance') });
        expect(() => services.get('economy:bank', '^2')).toThrow(
            'The service economy:bank is at version 1.2.0, outside the range ^2'
        );
    });

    it('lets a later pack replace a service whole, whatever order they provide in', () => {
        for (const order of [
            [economy, rival],
            [rival, economy]
        ]) {
            const { services } = setup();
            for (const owner of order) {
                services.provide(owner, 'economy:bank', {
                    version: owner === rival ? '2.0.0' : '1.0.0',
                    methods: methods(owner.name, owner === rival ? 'balance' : 'pay'),
                    data: owner === rival ? { rival: true } : { start: 100 }
                });
            }

            expect(shape(services, 'economy:bank')).toEqual({
                version: '2.0.0',
                pack: 'rival',
                data: { rival: true },
                methods: { balance: 'rival.balance' },
                patches: []
            });
        }
    });

    it('gives the earlier provider back when the later one unregisters', () => {
        const { services, disposed } = setup();
        services.provide(economy, 'economy:bank', { version: '1.0.0', methods: methods('economy', 'pay') });
        const id = services.provide(rival, 'economy:bank', { version: '2.0.0', methods: methods('rival', 'pay') });
        services.unregister(id, economy);
        expect(shape(services, 'economy:bank').pack).toBe('rival');

        services.unregister(id, rival);

        expect(shape(services, 'economy:bank').pack).toBe('economy');
        expect(disposed).toEqual(['rival.pay']);
    });

    it('applies a later patch: its methods replace by name and its data merges', () => {
        const { services } = setup();
        services.provide(economy, 'economy:bank', {
            version: '1.4.0',
            methods: methods('economy', 'balance', 'pay'),
            data: { start: 100, currency: { name: 'coin', symbol: 'c' }, bonus: 5 }
        });
        services.patch(tuning, 'economy:bank', {
            range: '^1.2',
            methods: methods('tuning', 'pay'),
            data: { start: 250, currency: { symbol: '$' }, bonus: null }
        });

        expect(shape(services, 'economy:bank')).toEqual({
            version: '1.4.0',
            pack: 'economy',
            data: { start: 250, currency: { name: 'coin', symbol: '$' } },
            methods: { balance: 'economy.balance', pay: 'tuning.pay' },
            patches: ['tuning']
        });
        expect(services.get('economy:bank', '*').methods.get('pay')?.owner).toBe(tuning);
    });

    it("applies a pack's patch to its own provider, whichever it registers first", () => {
        for (const order of [
            ['patch', 'provide'],
            ['provide', 'patch']
        ] as const) {
            const { services } = setup();
            for (const kind of order) {
                if (kind === 'provide')
                    services.provide(economy, 'economy:bank', { version: '1.0.0', methods: methods('economy', 'pay') });
                else services.patch(economy, 'economy:bank', { range: '^1', data: { start: 250 } });
            }
            expect(shape(services, 'economy:bank')).toMatchObject({ data: { start: 250 }, patches: ['economy'] });
        }
    });

    it('merges a __proto__ key of a patch as a key like any other', () => {
        const { services } = setup();
        services.provide(economy, 'economy:bank', { version: '1.0.0', methods: methods('economy', 'pay'), data: {} });
        // Parsed JSON, as the runtime hands the registry, holds `__proto__` as its own key.
        services.patch(tuning, 'economy:bank', { range: '*', data: JSON.parse('{"__proto__":{"flag":true}}') });

        expect(JSON.stringify(services.get('economy:bank', '*').data)).toBe('{"__proto__":{"flag":true}}');
    });

    it('drops the patches below a later provider, which replaces the service whole', () => {
        const { services } = setup();
        services.provide(economy, 'economy:bank', { version: '1.0.0', methods: methods('economy', 'pay') });
        services.patch(pack('middle', 1), 'economy:bank', { range: '*', data: { start: 1 } });
        services.provide(tuning, 'economy:bank', { version: '1.1.0', methods: methods('tuning', 'pay') });

        expect(shape(services, 'economy:bank')).toMatchObject({ pack: 'tuning', data: undefined, patches: [] });
    });

    it('skips a patch outside its range, reporting it once, and a patch with no provider below it', () => {
        const { services, skipped } = setup();
        services.patch(economy, 'economy:bank', { range: '*', data: { early: true } });
        services.provide(rival, 'economy:bank', { version: '2.0.0', methods: methods('rival', 'pay') });
        services.patch(tuning, 'economy:bank', { range: '^1', data: { start: 1 } });

        expect(shape(services, 'economy:bank')).toMatchObject({ version: '2.0.0', data: undefined, patches: [] });
        shape(services, 'economy:bank');
        expect(skipped).toEqual(['tuning economy:bank 2.0.0']);
    });

    it('releases every registration of a pack, as its scripts stop', () => {
        const { services, disposed } = setup();
        services.provide(economy, 'economy:bank', { version: '1.0.0', methods: methods('economy', 'pay') });
        services.provide(economy, 'economy:shop', { version: '1.0.0', methods: methods('economy', 'buy') });
        services.patch(tuning, 'economy:bank', { range: '*', methods: methods('tuning', 'pay') });

        services.release(economy);

        expect(disposed).toEqual(['economy.pay', 'economy.buy']);
        expect(() => services.get('economy:bank', '*')).toThrow('No pack provides the service economy:bank');
        expect(services.list()).toEqual([]);
    });

    it('lists the services as they resolve, by id', () => {
        const { services } = setup();
        services.provide(economy, 'economy:shop', { version: '1.0.0', methods: methods('economy', 'buy') });
        services.provide(economy, 'economy:bank', { version: '1.0.0', methods: methods('economy', 'pay') });

        expect(services.list().map(({ id, version, owner }) => `${id} ${version} ${owner.name}`)).toEqual([
            'economy:bank 1.0.0 economy',
            'economy:shop 1.0.0 economy'
        ]);
    });

    it('refuses a malformed id, version or range, an empty registration and a second one of a pack', () => {
        const { services } = setup();
        const one = { version: '1.0.0', methods: methods('economy', 'pay') };
        expect(() => services.provide(economy, 'bank', one)).toThrow(TypeError);
        expect(() => services.provide(economy, 'Economy:bank', one)).toThrow('Economy:bank is not a service id');
        expect(() => services.provide(economy, 'economy:bank', { ...one, version: '1.0' })).toThrow(
            'The service version 1.0 is not MAJOR.MINOR.PATCH'
        );
        expect(() => services.provide(economy, 'economy:bank', { version: '1.0.0', methods: new Map() })).toThrow(
            'The service provider for economy:bank has no methods'
        );
        expect(() => services.patch(economy, 'economy:bank', { range: '*' })).toThrow(
            'The service patch for economy:bank has no methods or data'
        );
        expect(() => services.patch(economy, 'economy:bank', { range: 'one', data: {} })).toThrow(
            'The version range one does not parse'
        );
        services.provide(economy, 'economy:bank', one);
        services.patch(economy, 'economy:bank', { range: '*', data: {} });
        expect(() => services.provide(economy, 'economy:bank', one)).toThrow(
            'The pack already provides the service economy:bank'
        );
        expect(() => services.patch(economy, 'economy:bank', { range: '*', data: {} })).toThrow(
            'The pack already patches the service economy:bank'
        );
        expect(() => services.get('economy', '*')).toThrow('economy is not a service id');
    });
});
