import type {
    Block,
    CustomCommandOrigin,
    CustomCommandResult,
    Dimension,
    Entity,
    ItemStack,
    Player
} from '@minecraft/server';
import { CommandPermissionLevel, CustomCommandParamType, system, world } from '@minecraft/server';

import type { CommandName } from './commands.ts';
import { COMMANDS, docOf, isCommandName, readArguments, usageOf } from './commands.ts';
import { readConfig } from './config.ts';
import { inTurn, makeEdit } from './edits.ts';
import type { Vec } from './region.ts';
import { blockAt, boxOf, shown, volumeOf } from './region.ts';
import { giveWand, RUN } from './run.ts';
import { loadServices, SELECTION_SERVICE, SELECTION_SERVICE_METHODS, SELECTION_SERVICE_VERSION } from './services.ts';
import {
    deselect,
    failure,
    filling,
    forget,
    mayUse,
    positionOf,
    readPattern,
    regionOf,
    select,
    server,
    setPosition
} from './session.ts';

const LOG = '[WorldEdit]';

/** Whether an entity is a player. */
const isPlayer = (entity: Entity | undefined): entity is Player => entity?.typeId === 'minecraft:player';

/** The online player with an entity id. */
const playerWith = (id: unknown): Player | undefined => world.getAllPlayers().find((player) => player.id === id);

/** Runs a command for a player who may use it. */
const run = (name: CommandName, origin: CustomCommandOrigin, words: readonly string[]): CustomCommandResult => {
    const player = origin.sourceEntity;
    if (!isPlayer(player)) return failure('This command must be used with a player.');
    if (!mayUse(player, docOf(name).permission))
        return failure('You are not permitted to do that. Are you in the right mode?');
    const args = readArguments(name, words);
    return args === undefined ? failure(`Usage: ${usageOf(name)}`) : RUN[name]({ name, player, ...args });
};

/** The pack's namespace for its commands, which a player leaves out. */
const NAMESPACE = 'worldedit';

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    const text = ({ name }: { readonly name: string }) => ({ name, type: CustomCommandParamType.String });
    for (const name of Object.keys(COMMANDS).filter(isCommandName)) {
        const { aliases = [], flags, parameters = [], summary } = docOf(name);
        for (const written of [name, ...aliases])
            customCommandRegistry.registerCommand(
                {
                    // `//set` is the command `/set`: the first slash is the chat box's.
                    name: `${NAMESPACE}:${written.slice(1)}`,
                    description: summary.replaceAll('`', ''),
                    permissionLevel: CommandPermissionLevel.Any,
                    mandatoryParameters: parameters.filter(({ optional }) => !optional).map(text),
                    optionalParameters: [
                        ...parameters.filter(({ optional }) => optional),
                        // One for each flag, which may be words of their own.
                        ...Object.keys(flags ?? {}).map((flag) => ({ name: `flag_${flag}` }))
                    ].map(text)
                },
                (origin, ...words: (string | undefined)[]) =>
                    run(
                        name,
                        origin,
                        words.filter((word) => word !== undefined)
                    )
            );
    }
});

/** Whether a player holds the wand, and may select with it. */
const holdsWand = (player: Player, item: ItemStack | undefined): boolean =>
    item?.typeId === server.config.wand && mayUse(player, COMMANDS['//pos1'].permission);

/** Sets a position with the wand, telling the player only when it moved: one click can raise two events. */
const click = (player: Player, which: 'pos1' | 'pos2', block: Block): void => {
    const at = blockAt(block.location);
    const before = positionOf(player, which);
    if (before === undefined || shown(before) !== shown(at)) player.sendMessage(`§d${setPosition(player, which, at)}`);
};

world.beforeEvents.playerBreakBlock.subscribe((event) => {
    if (!holdsWand(event.player, event.itemStack)) return;
    event.cancel = true;
    click(event.player, 'pos1', event.block);
});

// Outside creative mode a block takes a while to break, so the first hit sets the position.
world.afterEvents.entityHitBlock.subscribe(({ damagingEntity, hitBlock }) => {
    if (!isPlayer(damagingEntity)) return;
    const held = damagingEntity
        .getComponent('minecraft:inventory')
        ?.container.getItem(damagingEntity.selectedSlotIndex);
    if (holdsWand(damagingEntity, held)) click(damagingEntity, 'pos1', hitBlock);
});

world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
    if (!holdsWand(event.player, event.itemStack)) return;
    // Using an axe on a log strips it, so the click does nothing but select.
    event.cancel = true;
    click(event.player, 'pos2', event.block);
});

world.afterEvents.playerLeave.subscribe(({ playerId }) => forget(playerId));

/** A corner another pack passed. @throws TypeError for anything but three finite numbers. */
const cornerOf = (value: unknown): Vec => {
    if (typeof value === 'object' && value !== null && 'x' in value && 'y' in value && 'z' in value) {
        const { x, y, z } = value;
        if (typeof x === 'number' && typeof y === 'number' && typeof z === 'number') return blockAt({ x, y, z });
    }
    throw new TypeError('A corner is an object of numbers x, y and z.');
};

/** A dimension another pack named. @throws TypeError for one the level lacks. */
const dimensionOf = (value: unknown): Dimension => {
    if (typeof value !== 'string') throw new TypeError('A dimension is an id such as minecraft:overworld.');
    return world.getDimension(value);
};

/** Provides {@link SELECTION_SERVICE} where the server has a service registry. */
const provideService = async (): Promise<void> => {
    const services = await loadServices();
    services?.provide(SELECTION_SERVICE, {
        version: SELECTION_SERVICE_VERSION,
        methods: {
            get: (playerId) => {
                const selected = typeof playerId === 'string' ? regionOf(playerId) : undefined;
                return selected === undefined ? null : { dimension: selected.dimension, ...selected.box };
            },
            set: (playerId, dimension, corner1, corner2) => {
                const player = playerWith(playerId);
                if (player === undefined) throw new TypeError('There is no such player in this world.');
                select(player.id, dimensionOf(dimension).id, boxOf(cornerOf(corner1), cornerOf(corner2)));
            },
            clear: (playerId) => typeof playerId === 'string' && deselect(playerId),
            wand: (playerId) => {
                const player = playerWith(playerId);
                return player !== undefined && giveWand(player);
            },
            fill: (dimension, corner1, corner2, pattern, done) => {
                const draw = readPattern(String(pattern));
                if ('problem' in draw) throw new TypeError(draw.problem);
                const box = boxOf(cornerOf(corner1), cornerOf(corner2));
                if (volumeOf(box) > server.config.maxBlocks)
                    throw new RangeError(`One edit may cover ${server.config.maxBlocks} blocks, not ${volumeOf(box)}.`);
                const place = dimensionOf(dimension);
                const work = makeEdit(
                    place,
                    filling(place, box, 'solid', draw.value),
                    ({ edit: { changes }, missed }) => {
                        if (typeof done === 'function') done({ changed: changes.length, skipped: missed.size });
                    }
                );
                system.runJob(inTurn(work));
            }
        } satisfies Record<keyof typeof SELECTION_SERVICE_METHODS, (...args: unknown[]) => unknown>
    });
};

/** Takes the config file's value in and says what it left out. */
const applyConfig = (value: unknown): void => {
    server.config = readConfig(value);
    for (const problem of server.config.problems) console.warn(`${LOG} addons/worldedit.config.json: ${problem}.`);
};

// Not in the manifest, and loaded with import(): Bedrock Dedicated Server refuses a pack that
// declares a module it does not know. There the import rejects, and WorldEdit runs for operators
// with its default config and no service.
import('@jsprismarine/server').then(
    (jsp) => {
        if (!('config' in jsp) || !('permissions' in jsp)) return;
        server.jsp = jsp;
        applyConfig(jsp.config.value);
        jsp.config.afterEvents.change.subscribe(({ value }) => applyConfig(value));
    },
    () => {}
);
void provideService();
