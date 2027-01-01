import { createContext, runInContext, runInNewContext } from 'node:vm';

import { describe, expect, it } from 'vitest';
import { parse } from '@jsprismarine/text/parse';
import type {
    JSPRISMARINE_HOST_FUNCTIONS,
    JSPRISMARINE_PLACEHOLDERS_HOST_FUNCTIONS,
    JSPRISMARINE_SERVICES_HOST_FUNCTIONS
} from './jsprismarineServer';
import {
    JSPRISMARINE_PLACEHOLDER_TYPES,
    JSPRISMARINE_PLACEHOLDERS,
    JSPRISMARINE_SERVER,
    JSPRISMARINE_SERVICE_TYPES,
    JSPRISMARINE_SERVICES,
    JSPRISMARINE_TYPES,
    jsprismarineServerSource,
    jsprismarineServerTypings,
    placeholdersModuleSource,
    SERVICE_CALLBACK_KEY,
    servicesModuleSource
} from './jsprismarineServer';

const info = { version: '1.2.3', minecraftVersion: '1.26.50', protocolVersion: 2193, maxPlayers: 20 };

const lobby = { id: '11111111-1111-4111-8111-111111111111', name: 'lobby', attached: true, entry: true, players: [] };
const arena = {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'arena',
    attached: true,
    entry: false,
    players: ['Steve']
};

const steve = { key: 'xbox:2535', name: 'Steve', xuid: '2535', uuid: 'steve-uuid', edition: 'bedrock' };

/** A host whose functions record each call and answer from fixed values. */
const recordingHost = () => {
    const calls: unknown[][] = [];
    const record =
        (name: string, answer: (...args: unknown[]) => unknown) =>
        (...args: unknown[]) => {
            calls.push([name, ...args]);
            return answer(...args);
        };
    const performance: Record<string, number | number[]> = { tps: 19.5, tpsAverages: [20, 19, 18], lastTickMs: 12 };
    const host = {
        read: record('read', (name, index) => {
            const value = performance[String(name)];
            return Array.isArray(value) ? value[Number(index)] : value;
        }),
        ping: record('ping', () => 42),
        showBar: record('showBar', () => 7),
        updateBar: record('updateBar', () => undefined),
        hideBar: record('hideBar', () => undefined),
        barValid: record('barValid', (id) => id === 7),
        setListName: record('setListName', () => undefined),
        resetListName: record('resetListName', () => undefined),
        serverListStatus: record('serverListStatus', () =>
            JSON.stringify({ motd: '§aLobby', levelName: 'JSPrismarine', onlinePlayers: 3, maxPlayers: 20 })
        ),
        serverListIcon: record('serverListIcon', () => 'data:image/png;base64,AA=='),
        updateServerList: record('updateServerList', () => undefined),
        resetServerList: record('resetServerList', () => undefined),
        pinServerListMotd: record('pinServerListMotd', () => undefined),
        unpinServerListMotd: record('unpinServerListMotd', () => undefined),
        readConfig: record('readConfig', () => JSON.stringify({ interval: 20, groups: { vip: 'x' } })),
        writeConfig: record('writeConfig', () => undefined),
        onConfigChange: record('onConfigChange', () => undefined),
        offConfigChange: record('offConfigChange', () => undefined),
        setConfigEventMaker: record('setConfigEventMaker', () => undefined),
        hasPermission: record('hasPermission', (_player, node) => node === 'a.b'),
        groupsOf: record('groupsOf', () => JSON.stringify(['vip', 'default'])),
        primaryGroupOf: record('primaryGroupOf', () => 'vip'),
        metaOf: record('metaOf', (_player, key) => (key === 'prefix' ? '[VIP] ' : undefined)),
        grant: record('grant', () => undefined),
        revoke: record('revoke', () => undefined),
        grantToGroup: record('grantToGroup', () => undefined),
        revokeFromGroup: record('revokeFromGroup', () => undefined),
        addToGroup: record('addToGroup', () => undefined),
        removeFromGroup: record('removeFromGroup', () => undefined),
        onPermissionsChange: record('onPermissionsChange', () => undefined),
        levels: record('levels', () => JSON.stringify([lobby, { ...arena, attached: false }])),
        currentLevel: record('currentLevel', () => JSON.stringify(lobby)),
        levelOf: record('levelOf', () => JSON.stringify(arena)),
        arrivalOf: record('arrivalOf', () => 'transfer'),
        sharedLevelParts: record('sharedLevelParts', () => JSON.stringify(['inventory'])),
        transferPlayer: record('transferPlayer', () => undefined),
        createLevel: record('createLevel', () => undefined),
        attachLevel: record('attachLevel', () => undefined),
        detachLevel: record('detachLevel', () => undefined),
        deleteLevel: record('deleteLevel', () => undefined),
        setEventPriority: record('setEventPriority', () => undefined),
        playerIdentity: record('playerIdentity', () => JSON.stringify(steve)),
        setInventoryLocked: record('setInventoryLocked', () => undefined),
        findPlayer: record('findPlayer', (query) => (query === 'Steve' ? JSON.stringify(steve) : undefined)),
        storeGet: record('storeGet', () => JSON.stringify({ coins: 12 })),
        storeSet: record('storeSet', () => undefined),
        storeDelete: record('storeDelete', () => true),
        storeKeys: record('storeKeys', () => JSON.stringify(['coins'])),
        sendText: record('sendText', () => undefined),
        broadcastText: record('broadcastText', () => undefined),
        textToBedrock: record('textToBedrock', () => JSON.stringify({ rawtext: [{ text: 'hi' }] })),
        textFromBedrock: record('textFromBedrock', () => JSON.stringify({ text: 'hi', color: 'red' })),
        textParse: record('textParse', (json) => JSON.stringify(parse(json as string))),
        registerBooleanGameRule: record('registerBooleanGameRule', () => undefined),
        registerIntegerGameRule: record('registerIntegerGameRule', () => undefined),
        getCustomGameRule: record('getCustomGameRule', (name) => (name === 'inventorylock' ? true : undefined)),
        setCustomGameRule: record('setCustomGameRule', () => undefined),
        isCustomGameRuleRegistered: record('isCustomGameRuleRegistered', (name) => name === 'inventorylock')
    } satisfies Record<(typeof JSPRISMARINE_HOST_FUNCTIONS)[number], unknown>;
    const placeholdersHost = {
        register: record('register', () => 3),
        unregister: record('unregister', () => undefined),
        resolve: record('resolve', (text) => String(text).toUpperCase()),
        namespaces: record('namespaces', () => JSON.stringify([{ namespace: 'player', keys: ['name', 'ping'] }])),
        parseTemplate: record('parseTemplate', (shorthand) =>
            JSON.stringify({ rawtext: [{ text: String(shorthand) }] })
        ),
        renderTemplate: record('renderTemplate', (template) =>
            JSON.stringify({ text: String(template).toUpperCase(), nextChangeTick: 20 })
        )
    } satisfies Record<(typeof JSPRISMARINE_PLACEHOLDERS_HOST_FUNCTIONS)[number], unknown>;
    return { host, placeholdersHost, calls };
};

/** The module's namespace as the source makes it, in a fresh realm. */
const namespaceOf = (host?: object): Record<string, unknown> => {
    // The source is one function expression of JSON values, getters and Object.freeze, which any engine evaluates.
    const make: unknown = runInNewContext(jsprismarineServerSource(info));
    if (typeof make !== 'function') throw new TypeError('The module source is not a function');
    return make(host);
};

/** The `@jsprismarine/placeholders` namespace as the source makes it, in a fresh realm. */
const placeholdersOf = (host: object): Record<string, unknown> => {
    const make: unknown = runInNewContext(placeholdersModuleSource());
    if (typeof make !== 'function') throw new TypeError('The placeholders module source is not a function');
    return make(host);
};

/**
 * The `@jsprismarine/services` namespace as the source makes it, in a fresh realm, over a host that
 * records each call, answers `call` with `answer` and throws for `refuse` as the runtime does.
 */
const servicesOf = (answer: string | undefined) => {
    const calls: unknown[][] = [];
    const bound: { run?: unknown; callback?: unknown; encode?: unknown } = {};
    const host = {
        bind: (run: unknown, callback: unknown, encode: unknown) => Object.assign(bound, { run, callback, encode }),
        provide: (...args: unknown[]) => calls.push(['provide', ...args]) && 1,
        patch: (...args: unknown[]) => calls.push(['patch', ...args]) && 2,
        unregister: (...args: unknown[]) => calls.push(['unregister', ...args]),
        check: (...args: unknown[]) => calls.push(['check', ...args]),
        describe: () => JSON.stringify({ version: '1.0.0', pack: 'economy', data: { start: 1 } }),
        call: (...args: unknown[]) => calls.push(['call', ...args]) && answer,
        callback: (...args: unknown[]) => calls.push(['callback', ...args]) && JSON.stringify('called'),
        list: () => JSON.stringify([{ id: 'economy:bank', methods: ['pay'] }]),
        refuse: (where: unknown, problem: unknown) => {
            throw new TypeError(`${String(where)} is not plain data: ${String(problem)}`);
        }
    } satisfies Record<(typeof JSPRISMARINE_SERVICES_HOST_FUNCTIONS)[number], unknown>;
    const context = createContext();
    const make: unknown = runInContext(servicesModuleSource(), context);
    if (typeof make !== 'function') throw new TypeError('The services module source is not a function');
    const namespace: Record<string, unknown> = make(host);
    /** Evaluates an expression in the module's realm, where a pack's plain objects come from. */
    const realm = (expression: string): unknown => runInContext(`(${expression})`, context);
    return { namespace, calls, bound, realm };
};

/** A property of an object the namespace holds. */
const at = (value: unknown, key: string): unknown =>
    typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;

describe('@jsprismarine/server', () => {
    it('reads and writes permissions through the host, and dispatches a change to its subscribers', () => {
        const { host, calls } = recordingHost();
        const namespace = namespaceOf(host);
        const permissions = namespace.permissions;
        const dispatch = calls.find(([name]) => name === 'onPermissionsChange')?.[1];
        if (typeof dispatch !== 'function') throw new TypeError('The member did not hand the host a dispatcher');
        const player = { id: '7' };
        const seen: unknown[] = [];
        const callback = (event: unknown) => void seen.push(event);

        const has = at(permissions, 'has');
        const groupsOf = at(permissions, 'groupsOf');
        const grant = at(permissions, 'grantToGroup');
        const signal = at(at(permissions, 'afterEvents'), 'permissionsChange');
        const subscribe = at(signal, 'subscribe');
        const unsubscribe = at(signal, 'unsubscribe');
        if (
            typeof has !== 'function' ||
            typeof groupsOf !== 'function' ||
            typeof grant !== 'function' ||
            typeof subscribe !== 'function' ||
            typeof unsubscribe !== 'function'
        ) {
            throw new TypeError('The member lacks a function');
        }

        expect(has(player, 'a.b')).toBe(true);
        expect(groupsOf(player)).toEqual(['vip', 'default']);
        expect(Object.isFrozen(groupsOf(player))).toBe(true);
        grant('vip', 'a.b', '2030-01-01T00:00:00Z');
        expect(subscribe(callback)).toBe(callback);
        dispatch('vip', undefined, undefined);
        dispatch(undefined, 'Steve', player);
        dispatch(undefined, undefined, undefined);
        unsubscribe(callback);
        dispatch('vip', undefined, undefined);

        expect(seen).toEqual([{ target: { group: 'vip' } }, { target: { name: 'Steve', player } }, {}]);

        // A subscriber that throws does not keep the ones after it from hearing of the change.
        const after: unknown[] = [];
        subscribe(() => {
            throw new Error('first');
        });
        subscribe((event: unknown) => void after.push(event));
        expect(() => dispatch('vip', undefined, undefined)).toThrow('first');
        expect(after).toEqual([{ target: { group: 'vip' } }]);
        expect(seen.every((event) => Object.isFrozen(event))).toBe(true);
        expect(Object.isFrozen(at(seen[0], 'target'))).toBe(true);
        expect(calls.filter(([name]) => name === 'grantToGroup')).toEqual([
            ['grantToGroup', 'vip', 'a.b', '2030-01-01T00:00:00Z']
        ]);
        expect(Object.isFrozen(permissions)).toBe(true);
        expect(Object.isFrozen(signal)).toBe(true);
    });

    it('rethrows the first value a subscriber threw, `undefined` and `null` included, after the others heard the change', () => {
        for (const value of [undefined, null]) {
            const { host, calls } = recordingHost();
            const namespace = namespaceOf(host);
            const dispatch = calls.find(([name]) => name === 'onPermissionsChange')?.[1];
            const subscribe = at(at(at(namespace.permissions, 'afterEvents'), 'permissionsChange'), 'subscribe');
            if (typeof dispatch !== 'function' || typeof subscribe !== 'function') throw new TypeError('no dispatcher');
            const heard: unknown[] = [];
            subscribe(() => {
                throw value;
            });
            subscribe(() => {
                throw new Error('second');
            });
            subscribe((event: unknown) => void heard.push(event));

            let threw = false;
            let thrown: unknown = 'nothing';
            try {
                dispatch('vip', undefined, undefined);
            } catch (error) {
                threw = true;
                thrown = error;
            }

            expect(threw).toBe(true);
            expect(thrown).toBe(value);
            expect(heard).toEqual([{ target: { group: 'vip' } }]);
        }
    });

    it('leaves permissions out of a namespace whose host has no permission functions', () => {
        const { host } = recordingHost();
        const { hasPermission: _hasPermission, ...without } = host;

        const namespace = namespaceOf(without);

        expect('permissions' in namespace).toBe(false);
        expect('bossBars' in namespace).toBe(true);
    });

    it('reads levels through the host as frozen values, and settles an operation when the host calls back', async () => {
        const { host, calls } = recordingHost();
        const levels = namespaceOf(host).levels;
        const player = { id: '7' };

        expect(at(levels, 'current')).toEqual(lobby);
        expect(Object.isFrozen(at(levels, 'current'))).toBe(true);
        const list = at(levels, 'list');
        const levelOf = at(levels, 'levelOf');
        const arrivalOf = at(levels, 'arrivalOf');
        const transfer = at(levels, 'transfer');
        const create = at(levels, 'create');
        const detach = at(levels, 'detach');
        const remove = at(levels, 'delete');
        if (
            typeof list !== 'function' ||
            typeof levelOf !== 'function' ||
            typeof arrivalOf !== 'function' ||
            typeof transfer !== 'function' ||
            typeof create !== 'function' ||
            typeof detach !== 'function' ||
            typeof remove !== 'function'
        )
            throw new TypeError('levels lacks a method');
        const listed: unknown = list();
        expect(listed).toEqual([lobby, { ...arena, attached: false }]);
        expect(Object.isFrozen(at(listed, '0'))).toBe(true);
        expect(levelOf(player)).toEqual(arena);
        const arrival: unknown = arrivalOf(player);
        expect(arrival).toEqual({ cause: 'transfer' });
        expect(Object.isFrozen(arrival)).toBe(true);

        const moved: unknown = transfer(player, 'arena', { toSpawn: true });
        const made: unknown = create('skyblock', { preset: 'minecraft:flat' });
        const refused: unknown = detach('lobby');
        const deleted: unknown = remove('arena');
        const settle = (name: string, ...outcome: unknown[]) => {
            const call = calls.find(([called]) => called === name);
            const callback = call?.at(-1);
            if (typeof callback !== 'function') throw new TypeError(`${name} handed the host no callback`);
            callback(...outcome);
            return call?.slice(1, -1);
        };
        expect(settle('transferPlayer', undefined, 'true')).toEqual([player, 'arena', true, undefined]);
        expect(settle('createLevel', undefined, JSON.stringify(arena))).toEqual([
            'skyblock',
            'minecraft:flat',
            undefined
        ]);
        settle('detachLevel', 'Level lobby is the level players join first, so it cannot be detached');
        expect(settle('deleteLevel', undefined, undefined)).toEqual(['arena']);

        await expect(moved).resolves.toBe(true);
        await expect(made).resolves.toEqual(arena);
        await expect(refused).rejects.toThrow('cannot be detached');
        await expect(deleted).resolves.toBeUndefined();
    });

    it('reads players through the host as frozen values', () => {
        const { host, calls } = recordingHost();
        const players = namespaceOf(host).players;
        const player = { id: '7' };
        const identity = at(players, 'identity');
        const find = at(players, 'find');
        if (typeof identity !== 'function' || typeof find !== 'function') throw new TypeError('players lacks a method');

        const own: unknown = identity(player);
        expect(own).toEqual(steve);
        expect(Object.isFrozen(own)).toBe(true);
        expect(find('Steve')).toEqual(steve);
        expect(find('Alex')).toBeUndefined();
        expect(calls).toContainEqual(['playerIdentity', player]);
        const lock = at(players, 'setInventoryLocked');
        if (typeof lock !== 'function') throw new TypeError('players lacks setInventoryLocked');
        lock(player, true);
        expect(calls).toContainEqual(['setInventoryLocked', player, true]);
    });

    it('leaves players out of a namespace whose host has no player functions', () => {
        const { host } = recordingHost();
        const { playerIdentity: _playerIdentity, ...without } = host;

        expect('players' in namespaceOf(without)).toBe(false);
    });

    it('forwards text calls to the host and gives builders and a JSON parser', () => {
        const { host, calls } = recordingHost();
        const text = namespaceOf(host).text as any;

        expect(typeof text.send).toBe('function');
        expect(typeof text.broadcast).toBe('function');
        expect(typeof text.toBedrock).toBe('function');
        expect(typeof text.fromBedrock).toBe('function');
        expect(typeof text.parse).toBe('function');
        expect(typeof text.literal).toBe('function');
        expect(typeof text.translated).toBe('function');
        expect(typeof text.styled).toBe('function');

        expect(text.literal('hi')).toEqual({ text: 'hi' });
        expect(text.translated('key')).toEqual({ translate: 'key' });
        expect(text.translated('key', text.literal('a'))).toEqual({ translate: 'key', with: [{ text: 'a' }] });
        expect(text.styled({ text: 'a', extra: [{ text: 'b' }] }, { color: 'red' })).toEqual({
            text: 'a',
            color: 'red',
            extra: [{ text: 'b', color: 'red' }]
        });

        expect(text.parse('{ "text": "hi" }')).toEqual({ text: 'hi' });
        const parseCall = calls.find(([name]) => name === 'textParse');
        expect(parseCall).toBeDefined();
        expect(parseCall![1]).toBe('{ "text": "hi" }');

        expect(() => text.parse('{ not json }')).toThrow(TypeError);
        expect(() => text.parse('{ not json }')).toThrow('component');
    });

    it('leaves levels out of a namespace whose host has no level functions', () => {
        const { host } = recordingHost();
        const { levels: _levels, ...without } = host;

        expect('levels' in namespaceOf(without)).toBe(false);
    });

    it('makes only the fixed values and the ones the server supplied without a host', () => {
        const namespace = namespaceOf();

        expect(JSON.stringify(namespace)).toBe(JSON.stringify({ jsprismarine: { name: 'JSPrismarine', ...info } }));
        expect(Object.isFrozen(namespace)).toBe(true);
        expect(Object.isFrozen(namespace.jsprismarine)).toBe(true);
    });

    it('makes every member it defines with a host, each frozen', () => {
        const namespace = namespaceOf(recordingHost().host);

        expect(Object.keys(namespace)).toEqual(Object.keys(JSPRISMARINE_SERVER));
        for (const value of Object.values(namespace)) expect(Object.isFrozen(value)).toBe(true);
    });

    it('reads performance from the host on every read, a list as a frozen copy', () => {
        const { host, calls } = recordingHost();
        const { performance } = namespaceOf(host);

        expect(Object.keys(performance ?? {})).toEqual(Object.keys(JSPRISMARINE_SERVER.performance.properties));
        expect(at(performance, 'tps')).toBe(19.5);
        expect(at(performance, 'tps')).toBe(19.5);
        expect(calls.filter(([name]) => name === 'read')).toHaveLength(2);

        const averages = at(performance, 'tpsAverages');
        expect(averages).toEqual([20, 19, 18]);
        expect(Object.isFrozen(averages)).toBe(true);
        expect(at(performance, 'lastTickMs')).toBe(12);
    });

    it('forwards getPing and the boss bar calls to the host', () => {
        const { host, calls } = recordingHost();
        const { getPing, bossBars } = namespaceOf(host);
        const player = { id: '-4294967295' };

        expect(typeof getPing === 'function' && getPing(player)).toBe(42);
        const show = at(bossBars, 'show');
        if (typeof show !== 'function') throw new TypeError('bossBars.show is not a function');
        const bar: unknown = show(player, { text: 'TPS' });

        const declared = JSPRISMARINE_TYPES.BossBar;
        expect(Object.keys(bar ?? {}).sort()).toEqual(
            [...Object.keys(declared.properties), ...Object.keys(declared.methods)].sort()
        );
        expect(Object.isFrozen(bar)).toBe(true);
        expect(at(bar, 'player')).toBe(player);
        expect(at(bar, 'isValid')).toBe(true);
        const update = at(bar, 'update');
        const hide = at(bar, 'hide');
        if (typeof update !== 'function' || typeof hide !== 'function') throw new TypeError('A bar has no methods');
        update({ progress: 0.5 });
        hide();

        expect(calls.filter(([name]) => name !== 'onPermissionsChange')).toEqual([
            // Making the namespace registers the config event maker before any call of the test's.
            ['setConfigEventMaker', expect.any(Function)],
            ['ping', player],
            ['showBar', player, { text: 'TPS' }],
            ['barValid', 7],
            ['updateBar', 7, { progress: 0.5 }],
            ['hideBar', 7]
        ]);
    });

    it('forwards the player list calls to the host', () => {
        const { host, calls } = recordingHost();
        const { playerList } = namespaceOf(host);
        const player = { id: '-4294967295' };

        expect(Object.keys(playerList ?? {}).sort()).toEqual(
            Object.keys(JSPRISMARINE_SERVER.playerList.methods).sort()
        );
        const setDisplayName = at(playerList, 'setDisplayName');
        const reset = at(playerList, 'reset');
        if (typeof setDisplayName !== 'function' || typeof reset !== 'function')
            throw new TypeError('playerList has no methods');
        setDisplayName(player, '§aSteve');
        reset(player);

        expect(calls.filter(([name]) => name !== 'onPermissionsChange')).toEqual([
            // Making the namespace registers the config event maker before any call of the test's.
            ['setConfigEventMaker', expect.any(Function)],
            ['setListName', player, '§aSteve'],
            ['resetListName', player]
        ]);
    });

    it('forwards a priority to the host with the signal and the callback the pack passed', () => {
        const { host, calls } = recordingHost();
        const { events } = namespaceOf(host);
        const signal = { subscribe: (callback: unknown) => callback };
        const callback = () => undefined;

        expect(Object.keys(events ?? {})).toEqual(Object.keys(JSPRISMARINE_SERVER.events.methods));
        const setPriority = at(events, 'setPriority');
        if (typeof setPriority !== 'function') throw new TypeError('events has no setPriority');
        setPriority(signal, callback, 'highest');

        expect(calls.filter(([name]) => name === 'setEventPriority')).toEqual([
            ['setEventPriority', signal, callback, 'highest']
        ]);
    });

    it('reads the server list through the host on every read, and forwards its changes', () => {
        const { host, calls } = recordingHost();
        const { serverList } = namespaceOf(host);

        expect(Object.keys(serverList ?? {}).sort()).toEqual(
            [
                ...Object.keys(JSPRISMARINE_SERVER.serverList.properties),
                ...Object.keys(JSPRISMARINE_SERVER.serverList.methods)
            ].sort()
        );
        expect(['motd', 'levelName', 'onlinePlayers', 'maxPlayers'].map((key) => at(serverList, key))).toEqual([
            '§aLobby',
            'JSPrismarine',
            3,
            20
        ]);
        expect(at(serverList, 'icon')).toBe('data:image/png;base64,AA==');
        const update = at(serverList, 'update');
        const reset = at(serverList, 'reset');
        if (typeof update !== 'function' || typeof reset !== 'function')
            throw new TypeError('serverList has no methods');
        const options = { motd: 'x' };
        update(options);
        reset();

        expect(calls.filter(([name]) => name === 'updateServerList' || name === 'resetServerList')).toEqual([
            ['updateServerList', options, undefined, undefined],
            ['resetServerList']
        ]);
        expect(calls.filter(([name]) => name === 'serverListStatus')).toHaveLength(4);
    });

    it('leaves serverList out of a namespace whose host has no server list functions', () => {
        const { host } = recordingHost();
        const { serverListStatus: _serverListStatus, ...without } = host;

        expect('serverList' in namespaceOf(without)).toBe(false);
    });

    it('makes @jsprismarine/placeholders with every member it defines, forwarding each call to its host', () => {
        const { placeholdersHost, calls } = recordingHost();
        const placeholders = placeholdersOf(placeholdersHost);
        const player = { id: '-4294967295' };
        const provider = { keys: ['name'], resolve: () => 'Steve' };

        expect(Object.keys(placeholders).sort()).toEqual(Object.keys(JSPRISMARINE_PLACEHOLDERS).sort());
        expect(Object.isFrozen(placeholders)).toBe(true);
        const { register, resolve, namespaces } = placeholders;
        if (typeof register !== 'function' || typeof resolve !== 'function' || typeof namespaces !== 'function') {
            throw new TypeError('placeholders has no functions');
        }
        const registration: unknown = register('demo', provider);
        expect(Object.isFrozen(registration)).toBe(true);
        expect(resolve('{demo:name}', player)).toBe('{DEMO:NAME}');
        const unregister = at(registration, 'unregister');
        if (typeof unregister !== 'function') throw new TypeError('A registration has no unregister');
        unregister();

        const listed: unknown = namespaces();
        expect(listed).toEqual([{ namespace: 'player', keys: ['name', 'ping'] }]);
        expect(Object.isFrozen(listed)).toBe(true);
        expect(Object.isFrozen(at(listed, '0'))).toBe(true);
        expect(Object.isFrozen(at(at(listed, '0'), 'keys'))).toBe(true);
        expect(namespaces()).not.toBe(listed);

        expect(calls.filter(([name]) => name !== 'onPermissionsChange')).toEqual([
            ['register', 'demo', provider],
            ['resolve', '{demo:name}', player],
            ['unregister', 3],
            ['namespaces'],
            ['namespaces']
        ]);
    });

    it('makes @jsprismarine/services with every member it defines, encoding plain data and callbacks as JSON', () => {
        const { namespace, calls, bound, realm } = servicesOf(JSON.stringify({ paid: 5 }));
        expect(Object.keys(namespace).sort()).toEqual(Object.keys(JSPRISMARINE_SERVICES).sort());
        expect(Object.isFrozen(namespace)).toBe(true);
        const { provide, get, list } = namespace;
        if (typeof provide !== 'function' || typeof get !== 'function' || typeof list !== 'function') {
            throw new TypeError('services has no functions');
        }
        const definition = realm(
            "{ version: '1.0.0', methods: { pay: () => 1 }, data: { start: 1, skip: undefined } }"
        );
        const registration: unknown = provide('economy:bank', definition);
        const unregister = at(registration, 'unregister');
        if (typeof unregister !== 'function') throw new TypeError('A registration has no unregister');
        unregister();

        const bank: unknown = get('economy:bank', '^1');
        const call = at(bank, 'call');
        if (typeof call !== 'function') throw new TypeError('A service has no call');
        const visit = realm('() => undefined');
        expect(call('pay', 'Steve', realm('[1, undefined]'), visit, realm('{}'))).toEqual({ paid: 5 });
        expect(() => call('pay', new Map())).toThrow(
            'arguments[0] is not plain data: it is not a plain object or array'
        );
        expect(at(bank, 'data')).toEqual({ start: 1 });
        expect(Object.isFrozen(at(bank, 'data'))).toBe(true);
        expect(list()).toEqual([{ id: 'economy:bank', methods: ['pay'] }]);

        const marker = { [SERVICE_CALLBACK_KEY]: 0 };
        expect(calls).toEqual([
            ['provide', 'economy:bank', definition, '1.0.0', at(definition, 'methods'), '["pay"]', '{"start":1}'],
            ['unregister', 1],
            ['check', 'economy:bank', '^1'],
            ['call', 'economy:bank', '^1', 'pay', JSON.stringify(['Steve', [1, null], marker, {}])]
        ]);

        // The provider's side: a method gets the arguments with each marker a function back to the consumer.
        const { run } = bound;
        if (typeof run !== 'function') throw new TypeError('The module bound no run');
        const method = realm('(name, callback) => ({ name, answer: callback(name) })');
        const { encode } = bound;
        if (typeof encode !== 'function') throw new TypeError('The module bound no encode');
        const result: unknown = run(method, JSON.stringify(['Steve', marker]), 7);
        expect(encode(result)).toBe('{"name":"Steve","answer":"called"}');
        expect(() => encode(new Map())).toThrow('result is not plain data: it is not a plain object or array');
        expect(calls.at(-1)).toEqual(['callback', 7, 0, '["Steve"]']);
    });

    it('keeps no function from a call whose arguments it refused', () => {
        const { namespace, calls, bound } = servicesOf(undefined);
        const { get } = namespace;
        if (typeof get !== 'function') throw new TypeError('services has no get');
        const call = at(get('economy:bank'), 'call');
        const { callback } = bound;
        if (typeof call !== 'function' || typeof callback !== 'function') throw new TypeError('No call or callback');
        const ran: string[] = [];

        expect(() => call('pay', () => ran.push('refused'), Number.NaN)).toThrow('it is not a finite number');
        call('pay', () => ran.push('kept'));
        const [, , , , json] = calls.at(-1) ?? [];
        if (typeof json !== 'string') throw new TypeError('The call sent no arguments');
        const args: unknown = JSON.parse(json);
        const index = at(at(args, '0'), SERVICE_CALLBACK_KEY);

        // Every index the module ever gave, the refused call's included.
        for (let reached = 0; typeof index === 'number' && reached <= index; reached++) {
            try {
                callback(reached, '[]');
            } catch {
                // An index no delivered call gave has no function behind it.
            }
        }
        expect(ran).toEqual(['kept']);
    });

    it("encodes arrays the same however a pack changes the realm's Array.prototype", () => {
        const { namespace, calls, realm } = servicesOf(undefined);
        const { provide, get } = namespace;
        if (typeof provide !== 'function' || typeof get !== 'function')
            throw new TypeError('services has no functions');
        // A hook that would forge a callback marker, which `plain` refuses in a pack's own objects.
        const hook = realm('(toJSON) => { Array.prototype.toJSON = toJSON; }');
        if (typeof hook !== 'function') throw new TypeError('The realm made no hook');
        hook(() => ({ [SERVICE_CALLBACK_KEY]: 0 }));

        provide('economy:bank', realm("{ version: '1.0.0', methods: { pay: () => 1 } }"));
        const call = at(get('economy:bank'), 'call');
        if (typeof call !== 'function') throw new TypeError('A service has no call');
        call('pay', realm('[1, 2]'));

        expect(calls[0]?.[5]).toBe('["pay"]');
        expect(calls.at(-1)?.[4]).toBe('[[1,2]]');
    });

    it('passes templates to the host as JSON, shorthand as it is, and gives frozen trees back', () => {
        const { placeholdersHost, calls } = recordingHost();
        const { parse, render } = placeholdersOf(placeholdersHost);
        const player = { id: '-4294967295' };
        if (typeof parse !== 'function' || typeof render !== 'function')
            throw new TypeError('placeholders has no parse');

        const template: unknown = parse('{player:name}');
        expect(template).toEqual({ rawtext: [{ text: '{player:name}' }] });
        expect(Object.isFrozen(template)).toBe(true);
        expect(Object.isFrozen(at(template, 'rawtext'))).toBe(true);
        expect(Object.isFrozen(at(at(template, 'rawtext'), '0'))).toBe(true);
        const rendered: unknown = render(template, player);
        expect(rendered).toEqual({ text: '{"RAWTEXT":[{"TEXT":"{PLAYER:NAME}"}]}', nextChangeTick: 20 });
        expect(Object.isFrozen(rendered)).toBe(true);
        render('{player:name}');

        expect(calls).toEqual([
            ['parseTemplate', '{player:name}'],
            ['renderTemplate', '{"rawtext":[{"text":"{player:name}"}]}', false, player],
            ['renderTemplate', '{player:name}', true, undefined]
        ]);
    });

    it('reads the config through the host as a frozen value, writes it as JSON, and forwards the subscriptions', () => {
        const { host, calls } = recordingHost();
        const { config } = namespaceOf(host);
        const value = at(config, 'value');
        expect(value).toEqual({ interval: 20, groups: { vip: 'x' } });
        expect(Object.isFrozen(value)).toBe(true);
        expect(Object.isFrozen(at(value, 'groups'))).toBe(true);
        expect(at(config, 'value')).not.toBe(value);

        const write = at(config, 'write');
        const signal = at(at(config, 'afterEvents'), 'change');
        const subscribe = at(signal, 'subscribe');
        const unsubscribe = at(signal, 'unsubscribe');
        if (typeof write !== 'function' || typeof subscribe !== 'function' || typeof unsubscribe !== 'function') {
            throw new TypeError('config has no methods');
        }
        write({ interval: 40 });
        const callback = () => {};
        expect(subscribe(callback)).toBe(callback);
        unsubscribe(callback);

        expect(calls.filter(([name]) => name !== 'onPermissionsChange')).toEqual([
            ['setConfigEventMaker', expect.any(Function)],
            ['readConfig'],
            ['readConfig'],
            ['writeConfig', '{"interval":40}'],
            ['onConfigChange', callback],
            ['offConfigChange', callback]
        ]);
    });

    it('leaves config out of a host without the config functions', () => {
        const { host } = recordingHost();
        const {
            readConfig: _read,
            writeConfig: _write,
            onConfigChange: _on,
            offConfigChange: _off,
            setConfigEventMaker: _maker,
            ...without
        } = host;
        const namespace = namespaceOf(without);

        expect('config' in namespace).toBe(false);
        expect('bossBars' in namespace).toBe(true);
    });

    it('registers and reads custom gamerules through the host', () => {
        const { host, calls } = recordingHost();
        const namespace = namespaceOf(host);
        const gameRules = namespace.gameRules as {
            registerBoolean(name: string, defaultValue: boolean): void;
            registerInteger(name: string, defaultValue: number, options?: { min?: number; max?: number }): void;
            get(name: string): boolean | number;
            set(name: string, value: boolean | number): void;
            isRegistered(name: string): boolean;
        };

        gameRules.registerBoolean('inventorylock', false);
        gameRules.registerInteger('maxHomes', 3, { min: 1, max: 10 });
        expect(gameRules.get('inventorylock')).toBe(true);
        expect(gameRules.isRegistered('inventorylock')).toBe(true);
        gameRules.set('inventorylock', false);

        expect(calls).toContainEqual(['registerBooleanGameRule', 'inventorylock', false]);
        expect(calls).toContainEqual(['registerIntegerGameRule', 'maxHomes', 3, 1, 10]);
        expect(calls).toContainEqual(['getCustomGameRule', 'inventorylock']);
        expect(calls).toContainEqual(['isCustomGameRuleRegistered', 'inventorylock']);
        expect(calls).toContainEqual(['setCustomGameRule', 'inventorylock', false]);
    });

    it('declares every member, property and type it defines, under the module name, with its summary', () => {
        const typings = jsprismarineServerTypings();

        expect(typings).toContain("declare module '@jsprismarine/server' {");
        expect(typings).toContain(
            `    /** ${JSPRISMARINE_SERVER.jsprismarine.summary} */\n    export const jsprismarine: {`
        );
        for (const [key, property] of Object.entries(JSPRISMARINE_SERVER.jsprismarine.properties)) {
            const type = 'value' in property ? JSON.stringify(property.value) : property.type;
            expect(typings).toContain(`        /** ${property.summary} */\n        readonly ${key}: ${type};`);
        }
        expect(typings).toContain('        readonly tpsAverages: readonly number[];');
        expect(typings).toContain('    export function getPing(player: Player): number | undefined;');
        expect(typings).toContain('        show(player: Player, options?: BossBarOptions): BossBar;');
        expect(typings).toContain('        setDisplayName(player: Player, name: string): void;');
        expect(typings).toContain('        reset(player: Player): void;');
        expect(typings).toContain('        update(options: ServerListOptions): void;');
        expect(typings).toContain('        readonly onlinePlayers?: number;');
        for (const [name, type] of Object.entries(JSPRISMARINE_TYPES)) {
            const declaration = type.kind === 'interface' ? `export interface ${name} {` : `export type ${name} =`;
            expect(typings).toContain(`    /** ${type.summary} */\n    ${declaration}`);
        }
        expect(typings).toContain('        readonly color?: BossBarColor;');
        expect(typings).toContain('        hide(): void;');
        expect(typings).toContain('        readonly maxPlayers: number;');
        expect(typings).toContain("declare module '@jsprismarine/placeholders' {");
        expect(typings).toContain("    import type { Player } from '@jsprismarine/server';");
        for (const [name, member] of Object.entries(JSPRISMARINE_PLACEHOLDERS)) {
            expect(typings).toContain(
                `    /** ${member.summary} */\n    export function ${name}(${member.parameters}): ${member.returns};`
            );
        }
        for (const [name, type] of Object.entries(JSPRISMARINE_PLACEHOLDER_TYPES)) {
            const declaration = type.kind === 'interface' ? `export interface ${name} {` : `export type ${name} =`;
            expect(typings).toContain(`    /** ${type.summary} */\n    ${declaration}`);
        }
        expect(typings).toContain(
            '        resolve(key: string, player?: MinecraftPlayer): string | number | undefined;'
        );
        expect(typings).toContain("    import type { Player as MinecraftPlayer } from '@minecraft/server';");
        expect(typings).toContain('    export type TemplateNode =\n        | { readonly text: string }');
        expect(typings).toContain('        readonly nextChangeTick?: number;');
        expect(typings).toContain("declare module '@jsprismarine/services' {");
        for (const [name, member] of Object.entries(JSPRISMARINE_SERVICES)) {
            expect(typings).toContain(
                `    /** ${member.summary} */\n    export function ${name}(${member.parameters}): ${member.returns};`
            );
        }
        for (const [name, type] of Object.entries(JSPRISMARINE_SERVICE_TYPES)) {
            const declaration = type.kind === 'interface' ? `export interface ${name} {` : `export type ${name} =`;
            expect(typings).toContain(`    /** ${type.summary} */\n    ${declaration}`);
        }
        expect(typings).toContain('        call(method: string, ...args: unknown[]): unknown;');
        expect(typings).toContain('    export const config: {\n');
        expect(typings).toContain('        readonly value: unknown;');
        expect(typings).toContain('        readonly afterEvents: AddonConfigEvents;');
        expect(typings).toContain('        write(value: unknown): void;');
        expect(typings).toContain(
            '        subscribe(callback: (event: AddonConfigChangeEvent) => void): (event: AddonConfigChangeEvent) => void;'
        );
    });
});
