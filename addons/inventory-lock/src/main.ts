import type { CustomCommandOrigin, CustomCommandResult } from '@minecraft/server';
import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, system, world } from '@minecraft/server';

import { INVENTORY_LOCK_ACTIONS, INVENTORY_LOCK_DEFAULT, INVENTORY_LOCK_RULE } from './constants.ts';

/**
 * The members of `@jsprismarine/server` the addon needs. It is loaded at runtime because Bedrock
 * Dedicated Server does not know the module name at manifest validation time.
 */
type Jsprismarine = Pick<typeof import('@jsprismarine/server'), 'gameRules' | 'players'>;

const LOG = '[InventoryLock]';
const RULE = INVENTORY_LOCK_RULE;
const ACTIONS = INVENTORY_LOCK_ACTIONS;

let jsp: Jsprismarine | undefined;
/** Whether each player's inventory was locked when the addon last set it, by player id. */
const applied = new Map<string, boolean>();
/** Player IDs locked individually by `/jsp:invlock lock <player>`. */
const lockedPlayers = new Set<string>();

type SelectedEntities = {
    kind?: string;
    entities?: Array<{ id?: string; typeId?: string }>;
};

const success = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Success, message });
const failure = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Failure, message });

/** Whether the world-wide inventory lock gamerule is enabled. */
const lockedGlobally = (): boolean => jsp?.gameRules.get(RULE) === true;

/** Whether this player's inventory is locked. */
const isLockedFor = (player: { id: string }): boolean => lockedGlobally() || lockedPlayers.has(player.id);

/** Player IDs selected by a PlayerSelector argument. */
const selectedPlayerIds = (value: unknown): string[] | undefined => {
    if (value === undefined) return undefined;
    if (typeof value !== 'object' || value === null) return undefined;
    const arg = value as SelectedEntities;
    if (arg.kind !== 'entities' || !Array.isArray(arg.entities)) return undefined;
    return arg.entities.flatMap((entity) => (typeof entity?.id === 'string' ? [entity.id] : []));
};

/** Locks or unlocks the inventory of every player whose lock changed since the last look. */
const applyLocks = (): void => {
    if (jsp === undefined) return;
    for (const player of world.getAllPlayers()) {
        const locked = isLockedFor(player);
        if (applied.get(player.id) === locked) continue;
        applied.set(player.id, locked);
        jsp.players.setInventoryLocked(player, locked);
    }
};

/** Runs `/jsp:invlock`. */
const invlock = (_origin: CustomCommandOrigin, action: string, target?: unknown): CustomCommandResult => {
    if (jsp === undefined)
        return failure('The inventory lock addon needs a JSPrismarine server with custom gamerule support.');

    const playerIds = selectedPlayerIds(target);

    switch (action) {
        case 'lock':
            if (playerIds !== undefined) {
                if (playerIds.length === 0) return failure('No players matched the selector.');
                for (const id of playerIds) lockedPlayers.add(id);
                return success(`Locked ${playerIds.length} player inventory${playerIds.length === 1 ? '' : 'ies'}.`);
            }
            system.run(() => {
                jsp?.gameRules.set(RULE, true);
            });
            return success('Inventory lock scheduled for all players.');
        case 'unlock':
            if (playerIds !== undefined) {
                if (playerIds.length === 0) return failure('No players matched the selector.');
                for (const id of playerIds) lockedPlayers.delete(id);
                return success(`Unlocked ${playerIds.length} player inventory${playerIds.length === 1 ? '' : 'ies'}.`);
            }
            system.run(() => {
                jsp?.gameRules.set(RULE, false);
            });
            return success('Inventory unlock scheduled for all players.');
        case 'status':
            if (playerIds !== undefined) {
                if (playerIds.length === 0) return failure('No players matched the selector.');
                const lockedCount = playerIds.filter((id) => isLockedFor({ id })).length;
                return success(
                    `${lockedCount} of ${playerIds.length} selected player${playerIds.length === 1 ? '' : 's'} ${lockedCount === 1 ? 'is' : 'are'} locked.`
                );
            }
            return success(
                lockedGlobally()
                    ? 'Inventories are locked for all players.'
                    : `Inventories are unlocked globally (${lockedPlayers.size} player${lockedPlayers.size === 1 ? '' : 's'} individually locked).`
            );
        default:
            return failure(`Usage: /jsp:invlock <${ACTIONS.join('|')}> [player]`);
    }
};

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    customCommandRegistry.registerEnum('jsp:invlock_action', [...ACTIONS]);
    customCommandRegistry.registerCommand(
        {
            name: 'jsp:invlock',
            description: 'Locks or unlocks player inventories.',
            permissionLevel: CommandPermissionLevel.GameDirectors,
            mandatoryParameters: [{ name: 'jsp:invlock_action', type: CustomCommandParamType.Enum }],
            optionalParameters: [{ name: 'player', type: CustomCommandParamType.PlayerSelector }]
        },
        invlock
    );
});

// The module is not in the manifest; Bedrock Dedicated Server would reject an unknown module.
// On JSPrismarine it loads and gives access to per-world custom gamerules.
import('@jsprismarine/server').then(
    (module) => {
        if (!('gameRules' in module) || !('players' in module) || !('setInventoryLocked' in module.players)) {
            console.warn(`${LOG} This JSPrismarine server is too old to lock inventories.`);
            return;
        }
        jsp = module;
        module.gameRules.registerBoolean(RULE, INVENTORY_LOCK_DEFAULT);
        console.log(`${LOG} Registered per-world gamerule ${RULE} (default: ${String(INVENTORY_LOCK_DEFAULT)}).`);
    },
    () => {
        console.warn(`${LOG} @jsprismarine/server is not available; inventory locking is disabled.`);
    }
);

// Cancel item pickup while locked.
world.beforeEvents.entityItemPickup.subscribe((event) => {
    const entity = event.entity as unknown as { id?: string };
    if (!lockedGlobally() && !(typeof entity?.id === 'string' && lockedPlayers.has(entity.id))) return;
    event.cancel = true;
});

// Prevent opening containers while locked.
world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
    if (!isLockedFor(event.player)) return;
    const block = event.block as unknown as { getComponent?: (id: string) => unknown };
    if (typeof block.getComponent !== 'function' || block.getComponent('minecraft:inventory') === undefined) return;
    event.cancel = true;
});

// The server refuses a move before it touches an item. The gamerule can change without the addon's
// command, so each tick compares it with what was last set.
system.runInterval(applyLocks);

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    applied.delete(playerId);
    lockedPlayers.delete(playerId);
});
