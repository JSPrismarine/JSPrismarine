/**
 * The chat and administration commands: `/say`, `/me`, `/tell`, `/tellraw`,
 * `/title`, `/op`, `/deop`, `/kick`, `/list`, `/stop`, `/reload`,
 * `/transfer`, `/help`, `/recipe` and `/tick`.
 *
 * Bedrock splits plain text from rich text where Java does not: `/tell` takes
 * a message and `/tellraw` takes a `rawtext` object, and the same split
 * applies to `/title` against `/titleraw`. The trees here keep the split,
 * because it is what the client parses.
 */
import { CommandPermissionLevel } from '@jsprismarine/minecraft';

import {
    entityArgument,
    enumArgument,
    floatArgument,
    integerArgument,
    jsonArgument,
    messageArgument,
    rawTextArgument,
    stringArgument,
    timeArgument
} from '../argumentTypes';
import type { CommandSource } from '../host';
import type { SelectorModel } from '../selector';
import type { CommandRegistry } from '../tree';
import type { Context } from './support';
import { arg, command, lit, refuse, report, select, selectOne, source, value } from './support';

const ADMIN = { permissionLevel: CommandPermissionLevel.ADMIN } as const;
const OWNER = { permissionLevel: CommandPermissionLevel.OWNER } as const;

/** Registers the 14 chat and administration commands. */
export const registerServerCommands = (registry: CommandRegistry<CommandSource>): void => {
    registry.register(
        lit('say').then(
            arg('message', messageArgument()).executes(
                command((context) => {
                    const current = source(context);
                    current.host.server.sendMessage(
                        current.host.server.listPlayers(),
                        'chat',
                        `[${current.entity?.name ?? current.name ?? 'Server'}] ${value<string>(context, 'message')}`
                    );
                    return 1;
                })
            )
        ),
        { description: 'Sends a message to everyone.', permissionLevel: CommandPermissionLevel.GAME_DIRECTORS }
    );

    registry.register(
        lit('me').then(
            arg('message', messageArgument()).executes(
                command((context) => {
                    const current = source(context);
                    current.host.server.sendMessage(
                        current.host.server.listPlayers(),
                        'emote',
                        `${current.entity?.name ?? current.name ?? 'Server'} ${value<string>(context, 'message')}`
                    );
                    return 1;
                })
            )
        ),
        { description: 'Sends an action message.' }
    );

    registry.register(
        lit('tell').then(
            arg('targets', entityArgument()).then(
                arg('message', messageArgument()).executes(
                    command((context) => {
                        const current = source(context);
                        const targets = select(current, value(context, 'targets'));
                        current.host.server.sendMessage(targets, 'whisper', value(context, 'message'));
                        return report(current, targets.length, `Told ${targets.length} players`);
                    })
                )
            )
        ),
        { description: 'Sends a private message.', aliases: ['msg', 'w'] }
    );

    registry.register(
        lit('tellraw').then(
            arg('targets', entityArgument()).then(
                arg('raw', rawTextArgument()).executes(
                    command((context) => {
                        const current = source(context);
                        const targets = select(current, value(context, 'targets'));
                        current.host.server.sendMessage(targets, 'raw', value(context, 'raw'));
                        return report(current, targets.length, `Told ${targets.length} players`);
                    })
                )
            )
        ),
        { description: 'Sends a rawtext message.', permissionLevel: CommandPermissionLevel.GAME_DIRECTORS }
    );

    registry.register(titleTree('title', false), {
        description: 'Shows a title, subtitle or action bar.',
        permissionLevel: CommandPermissionLevel.GAME_DIRECTORS
    });

    registry.register(
        lit('op').then(arg('targets', entityArgument()).executes(command((context) => operators(context, true)))),
        { description: 'Grants operator status.', ...OWNER }
    );

    registry.register(
        lit('deop').then(arg('targets', entityArgument()).executes(command((context) => operators(context, false)))),
        { description: 'Revokes operator status.', ...OWNER }
    );

    registry.register(
        lit('kick').then(
            arg('target', entityArgument())
                .executes(command((context) => kick(context, 'Kicked by an operator')))
                .then(
                    arg('reason', messageArgument()).executes(
                        command((context) => kick(context, value<string>(context, 'reason')))
                    )
                )
        ),
        { description: 'Removes a player from the server.', ...ADMIN }
    );

    registry.register(
        lit('list').executes(
            command((context) => {
                const current = source(context);
                const players = current.host.server.listPlayers();
                const names = players.map((player) => player.name);
                current.sendRichFeedback({
                    text: `There are ${players.length} players online`,
                    extra:
                        players.length === 0
                            ? []
                            : [
                                  { text: ': ' },
                                  ...players.flatMap((player, index) => {
                                      const part = {
                                          text: player.name,
                                          color: 'green' as const,
                                          click_event: {
                                              action: 'suggest_command' as const,
                                              command: `/tell ${player.name} `
                                          },
                                          hover_event: {
                                              action: 'show_text' as const,
                                              value: { text: `Message ${player.name}` }
                                          }
                                      };
                                      return index === 0 ? [part] : [{ text: ', ' }, part];
                                  })
                              ]
                });
                return players.length;
            })
        ),
        { description: 'Lists the players online.' }
    );

    registry.register(
        lit('stop').executes(
            command((context) => {
                const current = source(context);
                current.host.server.stop();
                return report(current, 1, 'Stopping the server');
            })
        ),
        { description: 'Stops the server.', ...OWNER }
    );

    registry.register(
        lit('reload').executes(
            command((context) => {
                const current = source(context);
                current.host.server.reload();
                return report(current, 1, 'Reloaded');
            })
        ),
        { description: 'Reloads the server data.', ...ADMIN }
    );

    registry.register(
        lit('transfer').then(
            arg('host', stringArgument()).then(
                arg('port', integerArgument({ min: 1, max: 65_535 }))
                    .executes(command((context) => transfer(context, false)))
                    .then(arg('targets', entityArgument()).executes(command((context) => transfer(context, true))))
            )
        ),
        { description: 'Sends players to another server.', ...ADMIN }
    );

    registry.register(tickTree(), {
        description: 'Queries or changes the tick rate, freezes the world, steps it or sprints.',
        ...ADMIN
    });

    registry.register(
        lit('help')
            .executes(
                command((context) => {
                    const current = source(context);
                    const lines = current.host.server.usage(undefined, current);
                    for (const line of lines) current.sendRichFeedback(line);
                    return lines.length;
                })
            )
            .then(
                arg('command', messageArgument()).executes(
                    command((context) => {
                        const current = source(context);
                        const lines = current.host.server.usage(value(context, 'command'), current);
                        for (const line of lines) current.sendRichFeedback(line);
                        return lines.length;
                    })
                )
            ),
        { description: 'Shows paged command listings and command syntax.', aliases: ['?'] }
    );

    registry.register(
        lit('recipe')
            .then(
                lit('give').then(
                    arg('targets', entityArgument()).then(
                        arg('recipe', stringArgument()).executes(command((context) => recipes(context, true)))
                    )
                )
            )
            .then(
                lit('take').then(
                    arg('targets', entityArgument()).then(
                        arg('recipe', stringArgument()).executes(command((context) => recipes(context, false)))
                    )
                )
            ),
        { description: 'Unlocks or locks recipes.', permissionLevel: CommandPermissionLevel.GAME_DIRECTORS }
    );
};

/**
 * The tree `/title` and `/titleraw` share.
 *
 * Mojang spells both the same way, four forms over one selector, and the only
 * difference is whether the text is a message or a `rawtext` object. Written
 * once so the two cannot drift: a `times` form on one and not the other is a
 * client that cannot set its fade on half the commands.
 *
 * @param name - The command's own name, which is also its text argument's type.
 * @param raw - Whether the text form takes a `rawtext` JSON object.
 */
const titleTree = (name: 'title' | 'titleraw', raw: boolean) => {
    const slots = enumArgument(`${name === 'title' ? 'TitleSet' : 'TitleRawSet'}`, [
        'title',
        'subtitle',
        'actionbar'
    ] as const);

    const showTitle = (context: Context): number => {
        const current = source(context);
        const targets = select(current, value(context, 'targets'));
        current.host.server.sendTitle(targets, {
            kind: value<'actionbar' | 'subtitle' | 'title'>(context, 'titleLocation'),
            text: value(context, 'text'),
            raw
        });
        return report(current, targets.length, `Showed a title to ${targets.length} players`);
    };

    return lit(name).then(
        arg('targets', entityArgument())
            .then(
                arg('titleLocation', slots).then(
                    arg('text', raw ? jsonArgument() : messageArgument()).executes(command(showTitle))
                )
            )
            .then(
                arg('action', enumArgument('TitleAction', ['clear', 'reset'] as const)).executes(
                    command((context) => {
                        const current = source(context);
                        const targets = select(current, value(context, 'targets'));
                        current.host.server.sendTitle(targets, { kind: value<'clear' | 'reset'>(context, 'action') });
                        return report(current, targets.length, `Cleared the title for ${targets.length} players`);
                    })
                )
            )
            .then(
                lit('times').then(
                    arg('fadeIn', timeArgument({ min: 0 })).then(
                        arg('stay', timeArgument({ min: 0 })).then(
                            arg('fadeOut', timeArgument({ min: 0 })).executes(
                                command((context) => {
                                    const current = source(context);
                                    const targets = select(current, value(context, 'targets'));
                                    current.host.server.sendTitle(targets, {
                                        kind: 'times',
                                        fadeIn: value(context, 'fadeIn'),
                                        stay: value(context, 'stay'),
                                        fadeOut: value(context, 'fadeOut')
                                    });
                                    return report(
                                        current,
                                        targets.length,
                                        `Set the title times for ${targets.length} players`
                                    );
                                })
                            )
                        )
                    )
                )
            )
    );
};

/** Registers `/titleraw`, which is `/title` over a `rawtext` object. */
export const registerTitleRaw = (registry: CommandRegistry<CommandSource>): void => {
    registry.register(titleTree('titleraw', true), {
        description: 'Controls screen titles with JSON messages.',
        permissionLevel: CommandPermissionLevel.GAME_DIRECTORS,
        requiresCheats: true
    });
};

/**
 * `/op` and `/deop`. A name that matches nobody online is looked up among the players who joined
 * recently, as Java's game profile argument looks a name up in its user cache, so an operator can
 * be named while they are away.
 * @javaSee GameProfileArgument.getGameProfiles
 */
const operators = (context: Context, grant: boolean): number => {
    const current = source(context);
    const targets = value<SelectorModel>(context, 'targets');
    const online = select(current, targets);
    if (online.length === 0 && targets.literal !== undefined) {
        return offlineOperator(current, targets.literal, grant);
    }
    const changed = online.filter((entity) =>
        grant ? current.host.server.addOperator(entity) : current.host.server.removeOperator(entity)
    ).length;
    return report(current, changed, `${grant ? 'Opped' : 'Deopped'} ${changed} players`);
};

/** `/op` or `/deop` of a player who is offline, by the name they last joined with. */
const offlineOperator = (current: CommandSource, name: string, grant: boolean): number => {
    const change = current.host.server.setOfflineOperator(name, grant);
    switch (change.kind) {
        case 'changed':
            return report(current, 1, `${grant ? 'Opped' : 'Deopped'} 1 players`);
        case 'unchanged':
            return report(current, 0, `${grant ? 'Opped' : 'Deopped'} 0 players`);
        case 'unknown':
            return refuse('That player does not exist');
        case 'ambiguous': {
            const retries = change.accounts.map((account) => `/${grant ? 'op' : 'deop'} ${account}`);
            return refuse(`${name} names more than one player; run one of ${retries.join(', ')}`);
        }
        default:
            return change satisfies never;
    }
};

const kick = (context: Context, reason: string): number => {
    const current = source(context);
    const player = selectOne(current, value(context, 'target'));
    const kicked = current.host.server.kick(player, reason);
    return report(current, kicked ? 1 : 0, `Kicked ${player.name}`);
};

const transfer = (context: Context, hasTargets: boolean): number => {
    const current = source(context);
    const targets = hasTargets
        ? select(current, value(context, 'targets'))
        : current.entity === undefined
          ? []
          : [current.entity];
    const moved = targets.filter((entity) =>
        current.host.server.transfer(entity, value(context, 'host'), value(context, 'port'))
    ).length;
    return report(current, moved, `Transferred ${moved} players`);
};

/**
 * `/recipe give` and `/recipe take`. The feedback counts recipes, and names the player when only
 * one player's book changed.
 * @javaSee RecipeCommand.giveRecipes
 * @javaSee RecipeCommand.takeRecipes
 */
const recipes = (context: Context, give: boolean): number => {
    const current = source(context);
    const changed = current.host.server
        .recipes(select(current, value(context, 'targets')), value(context, 'recipe'), give)
        .filter((change) => change.recipes > 0);
    const total = changed.reduce((sum, change) => sum + change.recipes, 0);
    if (total === 0) return report(current, 0, give ? 'No new recipes were learned' : 'No recipes could be forgotten');

    const only = changed.length === 1 ? changed[0]?.player : undefined;
    const whom = only ?? `${changed.length} players`;
    return report(
        current,
        total,
        give ? `Unlocked ${total} recipe(s) for ${whom}` : `Took ${total} recipe(s) from ${whom}`
    );
};

/** The Java `/tick` tree: `query`, `rate`, `freeze`, `unfreeze`, `step` and `sprint`. */
const tickTree = () =>
    lit('tick')
        .then(lit('query').executes(command(queryTick)))
        .then(
            lit('rate').then(
                arg('rate', floatArgument({ min: 1, max: 10_000 })).executes(
                    command((context) => {
                        const current = source(context);
                        const rate = value<number>(context, 'rate');
                        current.host.server.ticking.setRate(rate);
                        return report(current, rate, `Set the target tick rate to ${rate} per second`);
                    })
                )
            )
        )
        .then(
            lit('freeze').executes(
                command((context) => {
                    const current = source(context);
                    current.host.server.ticking.setFrozen(true);
                    return report(current, 1, 'The game is frozen');
                })
            )
        )
        .then(
            lit('unfreeze').executes(
                command((context) => {
                    const current = source(context);
                    current.host.server.ticking.setFrozen(false);
                    return report(current, 1, 'The game is running normally');
                })
            )
        )
        .then(
            lit('step')
                .executes(command((context) => stepTicks(context, 1)))
                .then(lit('stop').executes(command((context) => stopTick(context, 'step'))))
                .then(
                    arg('time', timeArgument({ min: 1 })).executes(
                        command((context) => stepTicks(context, value<number>(context, 'time')))
                    )
                )
        )
        .then(
            lit('sprint')
                .then(lit('stop').executes(command((context) => stopTick(context, 'sprint'))))
                .then(
                    arg('time', timeArgument({ min: 1 })).executes(
                        command((context) => {
                            const current = source(context);
                            const ticks = value<number>(context, 'time');
                            current.host.server.ticking.sprint(ticks);
                            return report(current, ticks, `Sprinting ${ticks} ticks`);
                        })
                    )
                )
        );

const queryTick = (context: Context): number => {
    const current = source(context);
    const ticking = current.host.server.ticking;
    const rate = ticking.rate();
    current.sendFeedback(ticking.frozen() ? 'The game is frozen' : 'The game is running normally');
    current.sendFeedback(`Target tick rate: ${rate} per second`);
    current.sendFeedback(
        `Average time per tick: ${ticking.tickMs().toFixed(1)} ms (Target: ${(1000 / rate).toFixed(1)} ms)`
    );
    return Math.round(ticking.measuredRate());
};

/** Java freezes the world first, so a step works from a running game as well. */
const stepTicks = (context: Context, ticks: number): number => {
    const current = source(context);
    const ticking = current.host.server.ticking;
    ticking.setFrozen(true);
    ticking.step(ticks);
    return report(current, ticks, `Stepping ${ticks} tick${ticks === 1 ? '' : 's'}`);
};

const stopTick = (context: Context, what: 'step' | 'sprint'): number => {
    const current = source(context);
    const ticking = current.host.server.ticking;
    const stopped = what === 'step' ? ticking.stopStep() : ticking.stopSprint();
    return report(
        current,
        stopped ? 1 : 0,
        stopped ? `Stopped ${what === 'step' ? 'stepping' : 'sprinting'}` : `No ${what} in progress`
    );
};
