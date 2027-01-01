// A pack script as an author writes it against the built declarations. `pnpm run typecheck`
// compiles it, so a declaration that stops matching this use fails the check.

const load = async () => {
    try {
        return await import('@jsprismarine/server');
    } catch {
        return undefined;
    }
};

const jsp = await load();
if (jsp !== undefined) {
    const { jsprismarine } = jsp;
    const name: 'JSPrismarine' = jsprismarine.name;
    const protocol: number = jsprismarine.protocolVersion;
    const slots: number = jsprismarine.maxPlayers;
    const versions: string[] = [jsprismarine.version, jsprismarine.minecraftVersion];
    // @ts-expect-error The module's values are read-only.
    jsprismarine.version = '1.0.0';
    void [name, protocol, versions, slots];

    // A server older than these members leaves them out, so the pack checks before it uses them.
    if ('performance' in jsp && 'getPing' in jsp && 'bossBars' in jsp) {
        const { performance, getPing, bossBars } = jsp;
        const tps: number = performance.tps;
        const averages: readonly number[] = performance.tpsAverages;
        const milliseconds: number[] = [performance.lastTickMs, performance.averageTickMs];
        const heap: number[] = [performance.heapUsedBytes, performance.heapAllocatedBytes, performance.heapLimitBytes];
        // A Player of @minecraft/server fits, since the module names only what it reads.
        const player = { id: '-4294967295', name: 'Steve', isOp: () => false };
        const ping: number | undefined = getPing(player);
        const bar = bossBars.show(player, { text: `TPS: ${tps}`, progress: 0.5, color: 'green' });
        bar.update({ color: 'red' });
        if (bar.isValid) bar.hide();
        // @ts-expect-error A color the module does not name.
        bar.update({ color: 'gold' });
        // @ts-expect-error The list is read-only.
        averages.push(20);
        void [milliseconds, heap, ping, bar.player.id];
    }

    if ('playerList' in jsp) {
        const player = { id: '-4294967295', name: 'Steve', isOp: () => false };
        jsp.playerList.setDisplayName(player, `§a${player.name}`);
        jsp.playerList.reset(player);
        // @ts-expect-error The name is a string.
        jsp.playerList.setDisplayName(player, 7);
    }

    if ('events' in jsp) {
        // A before-event signal as @minecraft/server declares one, with its own event type.
        interface BreakEvent {
            cancel: boolean;
            readonly player: { readonly id: string };
        }
        const playerBreakBlock = {
            subscribe: (callback: (event: BreakEvent) => void) => callback,
            unsubscribe: (_callback: (event: BreakEvent) => void): void => undefined
        };
        const guard = playerBreakBlock.subscribe((event) => {
            event.cancel = true;
        });
        jsp.events.setPriority(playerBreakBlock, guard, 'highest');
        jsp.events.setPriority(playerBreakBlock, guard, 'monitor');
        // @ts-expect-error A priority the module does not name.
        jsp.events.setPriority(playerBreakBlock, guard, 'urgent');
    }

    if ('serverList' in jsp) {
        const { motd, onlinePlayers, maxPlayers } = jsp.serverList;
        jsp.serverList.update({ motd: `${motd} §7${onlinePlayers}/${maxPlayers}`, levelName: 'Lobby' });
        jsp.serverList.update({ maxPlayers: 100 });
        jsp.serverList.update({ motd: { motds: ['One', 'Two'], order: 'random' } });
        const pinned: string | undefined = jsp.serverList.pinnedMotd;
        if (pinned === undefined) jsp.serverList.pinMotd('Down for maintenance');
        else jsp.serverList.unpinMotd();
        // @ts-expect-error An order the module does not name.
        jsp.serverList.update({ motd: { motds: ['One'], order: 'backwards' } });
        const icon: string | undefined = jsp.serverList.icon;
        jsp.serverList.update({ icon: icon ?? null });
        jsp.serverList.update({ icon: new Uint8Array(64 * 64 * 4) });
        jsp.serverList.reset();
        // @ts-expect-error A count is a number.
        jsp.serverList.update({ onlinePlayers: '7' });
    }

    if ('levels' in jsp) {
        const player = { id: '-4294967295' };
        const landed: Promise<boolean> = jsp.levels.transfer(player, 'arena', {
            location: { x: 0, y: 64, z: 0 },
            dimension: 'minecraft:nether',
            rotation: { x: 0, y: 90 }
        });
        const shared: readonly string[] = jsp.levels.sharedParts('lobby', 'arena');
        // @ts-expect-error A location has three coordinates.
        void jsp.levels.transfer(player, 'arena', { location: { x: 0, z: 0 } });
        void [landed, shared];
    }

    if ('players' in jsp) {
        const player = { id: '-4294967295', name: 'Steve', isOp: () => false };
        const identity = jsp.players.identity(player);
        jsp.players.setInventoryLocked(player, true);
        // @ts-expect-error Whether it is locked is a boolean.
        jsp.players.setInventoryLocked(player, 'yes');
        const edition: 'bedrock' | 'java' = identity.edition;
        const connection: [string, number, number] = [identity.address, identity.port, identity.protocolVersion];
        const optional: (string | undefined)[] = [identity.xuid, identity.clientVersion, identity.deviceOs];
        const known = jsp.players.find(identity.key);
        const key: string | undefined = known?.key;
        // @ts-expect-error A known player has no connection.
        void known?.address;
        // @ts-expect-error The identity is read-only.
        identity.name = 'Alex';
        void [edition, connection, optional, key];
    }

    if ('playerStore' in jsp) {
        const player = { id: '-4294967295', name: 'Steve', isOp: () => false };
        jsp.playerStore.set(player, 'character', { level: 3, items: ['sword', null], cosmetic: true });
        const saved = jsp.playerStore.get(player, 'character');
        const kept: readonly string[] = jsp.playerStore.keys(player);
        const removed: boolean = jsp.playerStore.delete(player, 'character');
        // @ts-expect-error A function is not JSON.
        jsp.playerStore.set(player, 'bad', () => 1);
        if (typeof saved === 'object' && saved !== null && !Array.isArray(saved)) {
            // @ts-expect-error A value read back is frozen.
            saved.level = 4;
        }
        void [kept, removed];
    }

    if ('text' in jsp) {
        const player = { id: '-4294967295', name: 'Steve', isOp: () => false };
        const line: import('@jsprismarine/server').TextComponent = {
            text: 'Shop',
            color: 'gold',
            click_event: { action: 'run_command', command: '/shop' },
            hover_event: { action: 'show_text', value: { translate: 'gui.next' } },
            extra: [' closes soon']
        };
        jsp.text.send(player, line);
        jsp.text.broadcast('Hello');
        jsp.text.send(player, jsp.text.fromBedrock(jsp.text.toBedrock(line)));
        // @ts-expect-error A click action the module does not name.
        jsp.text.broadcast({ text: 'x', click_event: { action: 'open_file', path: 'x' } });
    }
}

// The placeholders live in a module of their own, loaded the same way.
const placeholders = await (async () => {
    try {
        return await import('@jsprismarine/placeholders');
    } catch {
        return undefined;
    }
})();
if (placeholders !== undefined) {
    const { register, resolve, namespaces } = placeholders;
    const player = { id: '-4294967295' };
    const registration = register('demo', {
        keys: ['name', 'slots'],
        // A provider gets the pack's own Player, so every @minecraft/server member is there.
        resolve: (key, who) => (key === 'name' ? who?.name : jsp?.jsprismarine.maxPlayers)
    });
    register('more', { keys: ['tag'], resolve: (_key, who) => who?.getTags().join(',') });
    const text: string = resolve('{demo:name} of {demo:slots}', player);
    const names: string[] = namespaces().flatMap(({ namespace, keys }) => [namespace, ...keys]);
    // @ts-expect-error The list is read-only.
    namespaces().push({ namespace: 'x', keys: [] });
    registration.unregister();
    const template = placeholders.parse('{player:name} &7{player:ping}ms');
    const tree: import('@jsprismarine/placeholders').Template = {
        rawtext: [
            'Hi ',
            { placeholder: 'player:name' },
            { if: '{player:ping} > 150', then: [{ text: ' §c' }], else: [' §7'] },
            { animate: { interval: 10, frames: [[{ text: '.' }], ['..']] } },
            { gradient: { colors: ['#ff0000', '#0000ff'], rawtext: [{ text: 'VIP' }] } },
            { translate: 'commands.op.success', with: ['Steve'] },
            { score: { name: '@s', objective: 'kills' } },
            { selector: '@a' }
        ]
    };
    const rendered = placeholders.render(tree, player);
    const again = placeholders.render('{player:name}');
    const next: number | undefined = rendered.nextChangeTick;
    // @ts-expect-error A node kind the renderer does not know.
    placeholders.render({ rawtext: [{ bold: true }] });
    void [text, names, template.rawtext.length, again.text, next];
}

if (jsp !== undefined && 'config' in jsp) {
    const { config } = jsp;
    const value: unknown = config.value;
    const callback = config.afterEvents.change.subscribe((event) => {
        const changed: unknown = event.value;
        void changed;
    });
    config.afterEvents.change.unsubscribe(callback);
    config.write({ interval: 20 });
    // @ts-expect-error The value is read-only; `write` changes the file.
    config.value = {};
    void value;
}

export {};

if (jsp !== undefined && 'permissions' in jsp) {
    const { permissions } = jsp;
    const player = { id: '-4294967295' };
    const allowed: boolean = permissions.has(player, 'minecraft.command.kick');
    const groups: readonly string[] = permissions.groupsOf(player);
    const primary: string = permissions.primaryGroupOf(player);
    const prefix: string | undefined = permissions.metaOf(player, 'prefix');
    permissions.grant(player, 'minecraft.command.me', '2030-01-01T00:00:00Z');
    permissions.revoke(player, 'minecraft.command.me');
    permissions.grantToGroup('vip', 'minecraft.command.*');
    permissions.revokeFromGroup('vip', 'minecraft.command.*');
    permissions.addToGroup(player, 'vip', '30d');
    permissions.removeFromGroup(player, 'vip');
    const callback = permissions.afterEvents.permissionsChange.subscribe(({ target }) => {
        const changed: string | undefined =
            target === undefined ? undefined : 'group' in target ? target.group : (target.player?.id ?? target.name);
        void changed;
    });
    permissions.afterEvents.permissionsChange.unsubscribe(callback);
    // @ts-expect-error A user write takes a Player, not a group name.
    permissions.grant('vip', 'a.b');
    void [allowed, groups, primary, prefix];
}

// The services live in a module of their own too.
const services = await (async () => {
    try {
        return await import('@jsprismarine/services');
    } catch {
        return undefined;
    }
})();
if (services !== undefined) {
    const registration = services.provide('economy:bank', {
        version: '1.0.0',
        data: { start: 100 },
        methods: { balance: (name: string) => name.length, each: (visit: (name: string) => void) => visit('Steve') }
    });
    services.patch('economy:bank', { version: '^1', data: { start: 250 } });
    const bank = services.get('economy:bank', '^1');
    const fields: string[] = [bank.id, bank.version, bank.pack];
    const balance: unknown = bank.call('balance', 'Steve');
    bank.call('each', (name: string) => void name);
    const listed: readonly string[] = services.list().flatMap(({ methods, patches }) => [...methods, ...patches]);
    registration.unregister();
    // @ts-expect-error A service has a version.
    services.provide('economy:shop', { methods: {} });
    void [fields, balance, listed, bank.data];
}
