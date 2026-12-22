/**
 * The `server` group of the server's `CommandHost`: chat, titles, operators
 * and the lifecycle verbs.
 *
 * Titles go through each player's session presenter, so a client of either
 * edition is shown them.
 */
import type { EntityRef, ServerCommandHost } from '@jsprismarine/commands';
import { toBedrockText } from '@jsprismarine/text/bedrock';
import type { OfflineOperatorChange } from '@jsprismarine/commands/host';

import type Server from '../../Server';
import AnimateEntityPacket from '@jsprismarine/protocol/bedrock/packet/AnimateEntityPacket';
import CameraShakePacket, {
    CameraShakeAction,
    CameraShakeType
} from '@jsprismarine/protocol/bedrock/packet/CameraShakePacket';
import PlayerFogPacket from '@jsprismarine/protocol/bedrock/packet/PlayerFogPacket';
import { reloadPacks } from '../../addons/reloadPacks';
import type { MessageKind } from '../../player/presenter/SessionPresenter';
import { changeRecipes } from './recipes';
import { carryOut, commandLevelOf, entityRefOf, playerSessionOf, resolveEntity, sessionsOf } from './support';
import { aimAssistAllowed, aimAssistPresetNamed, setAimAssist } from '../../editions/bedrock/aimAssist';
import { parseSubject, sameSubject } from '../../identity/Subject';
import { accountLinksToken, userCacheToken } from '../../modules/tokens';
import { playingAs } from '../../identity/playingAs';
import { qualifiedSubject, splitQualified } from '../qualifiedSubject';
import { PrismarineCommandErrors } from '@jsprismarine/errors/prismarine/command';

/**
 * How the client shows each of the four message kinds a command sends.
 *
 * `raw` is the `rawtext` object `/tellraw` takes, which the client parses
 * itself. `emote` has no kind of its own, so `/me` goes out as plain text,
 * which is what the client shows for it anyway.
 */
const MESSAGE_KINDS: Readonly<Record<'chat' | 'whisper' | 'emote' | 'raw', MessageKind>> = {
    chat: 'chat',
    whisper: 'whisper',
    emote: 'raw',
    raw: 'rawText'
};

/** The shake type and action numbers the packet writes, by the name a command spells. */
const SHAKE_TYPES: Readonly<Record<'positional' | 'rotational', CameraShakeType>> = {
    positional: CameraShakeType.Positional,
    rotational: CameraShakeType.Rotational
};

/** One layer of a player's fog stack: what to render, and what `/fog pop` calls it. */
interface FogLayer {
    readonly fogId: string;
    readonly userId: string;
}

/** Drops the topmost layer with one user id, which is what `/fog pop` does. */
const dropLast = (stack: readonly FogLayer[], userId: string): FogLayer[] => {
    const index = stack.findLastIndex((layer) => layer.userId === userId);
    return index < 0 ? [...stack] : [...stack.slice(0, index), ...stack.slice(index + 1)];
};

/**
 * Builds the `server` group.
 *
 * @param server - The live server every verb reads and writes through.
 */
export const serverSideCommandHost = (
    server: Server,
    onStopRequested: (shutdown: Promise<void>) => void
): ServerCommandHost => {
    /**
     * Each player's fog stack, keyed by runtime id.
     *
     * `PlayerFogPacket` carries the whole stack every time, so the server is
     * the thing that remembers it; a client has no way to be asked what it is
     * rendering. A player who leaves takes their runtime id with them and the
     * entry is dead weight, which is why the key is the id rather than the
     * player.
     */
    const fogStacks = new Map<bigint, readonly FogLayer[]>();

    /** Shows every client the tick rate and whether the game is frozen, as vanilla does on a change. */
    const showTicking = (): void => {
        const control = server.getTickControl();
        const ticking = { rate: control.getTickRate(), frozen: control.isFrozen() };
        for (const session of server.getSessionManager().getSessions()) {
            carryOut(session.presenter.showTicking(ticking), undefined);
        }
    };

    /** Shows every client the steps a frozen game runs, or 0 when a step ends. */
    const showTickStep = (ticks: number): void => {
        for (const session of server.getSessionManager().getSessions()) {
            carryOut(session.presenter.showTickStep(ticks), undefined);
        }
    };

    const operator = (ref: EntityRef, op: boolean): boolean => {
        const identity = playerSessionOf(server, ref)?.identity;
        if (identity === undefined) return false;
        if (server.getPermissionManager().isOp(identity.subject) === op) return false;

        return carryOut(server.getPermissionManager().setOp(identity.name, op), true);
    };

    /**
     * Ops or deops the account that last joined under a name, or under the key a qualified form
     * such as `xbox:2535428842768200` gives. A linked account is opped as the account it plays as.
     * The player may be online under another case of the name, or as the account a link makes
     * them, which a selector would not have matched; they are then told at once.
     */
    const offlineOperator = (name: string, op: boolean): OfflineOperatorChange => {
        const users = server.getKernel().get(userCacheToken);
        const split = splitQualified(name);
        const keyed = split === undefined ? undefined : parseSubject(split.kind, split.name);
        const byKey = keyed === undefined ? undefined : users.of(keyed);
        const accounts = byKey === undefined ? users.named(split?.name ?? name) : [byKey];
        const matching = playingAs(
            server.getKernel().get(accountLinksToken),
            accounts.filter(({ subject }) => split === undefined || subject.kind === split.kind)
        );
        const [account] = matching;
        if (account === undefined) return { kind: 'unknown' };
        if (matching.length > 1)
            return { kind: 'ambiguous', accounts: matching.map(({ subject }) => qualifiedSubject(subject)) };

        const permissions = server.getPermissionManager();
        if (permissions.isOp(account.subject) === op) return { kind: 'unchanged' };
        const session = server
            .getSessionManager()
            .getSessions()
            .find(({ identity }) => sameSubject(identity.subject, account.subject));
        const work =
            session === undefined
                ? permissions.setOfflineOp(account, op)
                : permissions.setOp(session.identity.name, op);
        return carryOut(work, { kind: 'changed' });
    };

    return {
        allowList: {
            add: (name) => server.getAllowList().add({ name, ignoresPlayerLimit: false }),
            remove: (name) => server.getAllowList().remove({ name }),
            entries: () => server.getAllowList().getEntries(),
            // Bedrock Dedicated Server refuses to turn the list on without online authentication:
            // a name is all an offline login claims, so anybody could join under a listed one.
            setEnabled: (enabled) => {
                if (enabled && !server.getConfig().getOnlineMode()) return false;
                server.getAllowList().setEnabled(enabled);
                return true;
            },
            reload: () => server.getAllowList().reload()
        },
        addOperator: (player) => operator(player, true),
        removeOperator: (player) => operator(player, false),
        setOfflineOperator: offlineOperator,

        kick: (ref, reason) => {
            const session = playerSessionOf(server, ref);
            if (session === undefined) return false;

            return carryOut(session.kick(reason), true);
        },

        listPlayers: () =>
            server
                .getSessionManager()
                .getSessions()
                .map((session) => entityRefOf(session)),

        // Kept alive on purpose: the process exiting from inside a command
        // would take the dispatch's own feedback with it.
        stop: () => {
            // A failed shutdown fails the command, so the sender is told and the process entry
            // exits with a code that says so.
            const shutdown = server.shutdown({ stayAlive: true }).then((stopped) => {
                if (!stopped) throw new PrismarineCommandErrors.UncleanShutdown();
            });
            onStopRequested(shutdown);
            return carryOut(shutdown, undefined);
        },
        // Bedrock's `/reload`, which `reloadPacks` describes.
        reload: () => carryOut(reloadPacks(server), undefined),

        ticking: {
            rate: () => server.getTickControl().getTickRate(),
            setRate: (rate) => {
                server.getTickControl().setTickRate(rate);
                showTicking();
            },
            tickMs: () => server.getTickMs(),
            measuredRate: () => server.getTPS(),
            frozen: () => server.getTickControl().isFrozen(),
            setFrozen: (frozen) => {
                server.getTickControl().setFrozen(frozen);
                showTicking();
            },
            step: (ticks) => {
                const stepping = server.getTickControl().step(ticks);
                if (stepping) showTickStep(ticks);
                return stepping;
            },
            stopStep: () => {
                const stopped = server.getTickControl().stopStep();
                if (stopped) showTickStep(0);
                return stopped;
            },
            sprint: (ticks) => server.getTickControl().sprint(ticks),
            stopSprint: () => server.getTickControl().stopSprint()
        },

        transfer: (ref, host, port) => {
            const session = playerSessionOf(server, ref);
            if (session === undefined) return false;

            return carryOut(session.presenter.transfer(host, port), true);
        },

        recipes: (players, recipe, give) => changeRecipes(server, server.getContent().recipes, players, recipe, give),

        sendMessage: (targets, kind, text) => {
            // The protocol only sends these messages to connected clients. Mirror public
            // server messages into the logger so the headless console and saved logs can see
            // what the game sent; whispers remain private to their recipients.
            const message = typeof text === 'string' ? text : toBedrockText(text);
            if (kind !== 'whisper') server.getLogger().info(message);
            for (const session of sessionsOf(server, targets)) {
                carryOut(
                    session.sendMessage({
                        message,
                        kind: MESSAGE_KINDS[kind],
                        ...(typeof text === 'string' ? {} : { component: text })
                    }),
                    undefined
                );
            }
        },

        sendTitle: (targets, title) => {
            for (const session of sessionsOf(server, targets)) {
                carryOut(session.presenter.showTitle(title), undefined);
            }
        },

        shakeCamera: (targets, shake) => {
            const sessions = sessionsOf(server, targets);
            for (const session of sessions) {
                const packet = new CameraShakePacket();
                packet.intensity = shake.intensity;
                packet.seconds = shake.seconds;
                packet.shakeType = SHAKE_TYPES[shake.shakeType];
                packet.shakeAction = shake.action === 'stop' ? CameraShakeAction.Stop : CameraShakeAction.Add;
                carryOut(session.send(packet), undefined);
            }
            return sessions.length;
        },

        aimAssistPreset: (name, dimension) =>
            aimAssistPresetNamed(commandLevelOf(server, dimension) ?? server.getWorldManager().getEntryLevel(), name),

        setAimAssist: (targets, settings) =>
            targets.filter((target) => {
                const session = playerSessionOf(server, target);
                if (session === undefined) return false;
                // `set` reaches only a client that reported it allows aim assist, and `clear` every client.
                if (settings !== undefined && !aimAssistAllowed(session)) return false;
                const packet = setAimAssist(
                    session,
                    settings === undefined
                        ? undefined
                        : {
                              presetId: settings.presetId,
                              viewAngle: { x: settings.xAngle, y: settings.yAngle },
                              distance: settings.distance,
                              targetMode: settings.targetMode
                          }
                );
                return carryOut(session.send(packet), true);
            }),

        setFog: (targets, change) => {
            let changed = 0;
            for (const session of sessionsOf(server, targets)) {
                const stack = fogStacks.get(session.runtimeId) ?? [];
                const next =
                    change.mode === 'push'
                        ? [...stack, { fogId: change.fogId, userId: change.userId }]
                        : change.mode === 'remove'
                          ? stack.filter((layer) => layer.userId !== change.userId)
                          : // `pop` takes the topmost layer with that id; `remove`
                            // takes every one of them. Java has neither.
                            dropLast(stack, change.userId);
                if (next.length === stack.length && change.mode !== 'push') continue;

                fogStacks.set(session.runtimeId, next);
                const packet = new PlayerFogPacket({ fogStack: next.map((layer) => layer.fogId) });
                carryOut(session.send(packet), undefined);
                changed += 1;
            }
            return changed;
        },

        playAnimation: (targets, request) => {
            const entities = targets.flatMap((ref) => {
                const entity = resolveEntity(server, ref);
                return entity === undefined ? [] : [entity];
            });
            if (entities.length === 0) return 0;

            const packet = new AnimateEntityPacket({
                animation: request.animation,
                nextState: request.nextState ?? '',
                stopExpression: request.stopExpression ?? '',
                stopExpressionVersion: 0,
                controller: request.controller ?? '',
                blendOutTime: request.blendOutTime ?? 0,
                runtimeIds: entities.map((entity) => entity.getRuntimeId())
            });

            // One packet naming every actor, which is what the field is for.
            // Sent to everyone who can see them, because an animation is drawn
            // by the watching client rather than by the one that owns the mob.
            const world = entities[0]!.getWorld();
            carryOut(Promise.resolve(server.getWorldReplicators().for(world).send(packet)), undefined);
            return entities.length;
        },

        usage: (command, source) => server.getCommandManager().usageLines(command, source)
    };
};
