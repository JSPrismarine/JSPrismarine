/**
 * The entity-side commands: `/summon`, `/kill`, `/teleport`, `/damage`,
 * `/effect`, `/enchant`, `/gamemode`, `/give`, `/clear`, `/xp`, `/ride`,
 * `/attribute` and `/tag`.
 *
 * Each one is a Brigadier tree whose executor calls `CommandHost.entities`
 * and returns the count `execute store result` captures.
 */
import { CommandPermissionLevel } from '@jsprismarine/minecraft';

import {
    entityArgument,
    enumArgument,
    integerArgument,
    floatArgument,
    nbtCompoundArgument,
    positionArgument,
    relativeValueArgument,
    resourceArgument,
    stringArgument
} from '../argumentTypes';
import type { CommandSource, DamageOrigin, EntityRef } from '../host';
import type { CommandRegistry } from '../tree';
import type { Context } from './support';
import {
    arg,
    command,
    gameModeArgument,
    lit,
    fail,
    report,
    resolvePosition,
    resolveRotation,
    select,
    selectOne,
    source,
    SUCCESS,
    value
} from './support';

/** The three attribute modifier operations Java 26.3 accepts. */
export const ATTRIBUTE_OPERATIONS = ['add_value', 'add_multiplied_base', 'add_multiplied_total'] as const;

const CHEATS = {
    permissionLevel: CommandPermissionLevel.GAME_DIRECTORS,
    requiresCheats: true
} as const;

/**
 * `/ride <target> mount <vehicle>`, refusing in the order Java's `RideCommand.mount` checks: a
 * target that already rides, a player as the vehicle, a vehicle that is the target or rides on it,
 * and a vehicle in another dimension. The host mounts past the seat checks, as Java's forced
 * `startRiding` does, and a vehicle that still takes nobody fails the command.
 *
 * @javaSource RideCommand.mount
 */
const mount = (current: CommandSource, rider: EntityRef, vehicle: EntityRef): number => {
    const entities = current.host.entities;
    const riding = entities.vehicleOf(rider);
    if (riding !== undefined) fail(`${rider.name} is already riding ${riding.name}`);
    if (vehicle.isPlayer) fail("Players can't be ridden");
    for (let below: EntityRef | undefined = vehicle; below !== undefined; below = entities.vehicleOf(below))
        if (below.id === rider.id) fail("Can't mount entity on itself or any of its passengers");
    if (rider.dimension !== vehicle.dimension) fail("Can't mount entity in different dimension");
    if (!entities.ride(rider, vehicle)) fail(`${rider.name} couldn't start riding ${vehicle.name}`);
    current.sendFeedback(`${rider.name} started riding ${vehicle.name}`);
    return SUCCESS;
};

/**
 * `/ride <target> dismount`, which refuses a target that rides nothing.
 *
 * @javaSource RideCommand.dismount
 */
const dismount = (current: CommandSource, rider: EntityRef): number => {
    const vehicle = current.host.entities.vehicleOf(rider);
    if (vehicle === undefined) fail(`${rider.name} is not riding any vehicle`);
    current.host.entities.ride(rider, undefined);
    current.sendFeedback(`${rider.name} stopped riding ${vehicle.name}`);
    return SUCCESS;
};

/** Reports a `/summon`, naming the failure when the host could not create the entity. */
const reportSummon = (current: CommandSource, summoned: unknown): number => {
    if (summoned !== undefined) return report(current, 1, 'Summoned new entity');
    current.sendError('Unable to summon entity');
    return 0;
};

/**
 * `/summon` without an NBT compound, built from how many arguments after the entity type the line
 * carried: the position, then Bedrock's rotation, spawn event and name tag. Each later argument is
 * present only when every earlier one is.
 */
const summon = (context: Context, given: number): number => {
    const current = source(context);
    const summoned = current.host.entities.summon(
        value(context, 'entity'),
        given >= 1 ? resolvePosition(value(context, 'position'), current) : current.position,
        given >= 2 ? resolveRotation(value(context, 'yRot'), value(context, 'xRot'), current) : current.rotation,
        {
            dimension: current.dimension,
            ...(given >= 3 ? { spawnEvent: value<string>(context, 'spawnEvent') } : {}),
            ...(given >= 4 ? { name: value<string>(context, 'nameTag') } : {})
        }
    );
    return reportSummon(current, summoned);
};

/** Java's `/summon <entity> <pos> <nbt>`. */
const summonWithNbt = (context: Context): number => {
    const current = source(context);
    const summoned = current.host.entities.summon(
        value(context, 'entity'),
        resolvePosition(value(context, 'position'), current),
        current.rotation,
        { nbt: value(context, 'nbt'), dimension: current.dimension }
    );
    return reportSummon(current, summoned);
};

/** Registers the 13 entity commands. */
export const registerEntityCommands = (registry: CommandRegistry<CommandSource>): void => {
    const content = registry.getContent();

    registry.register(
        lit('summon').then(
            arg('entity', resourceArgument('minecraft:entity_type', content.entityTypes))
                .executes(command((context) => summon(context, 0)))
                .then(
                    arg('position', positionArgument())
                        .executes(command((context) => summon(context, 1)))
                        .then(arg('nbt', nbtCompoundArgument()).executes(command((context) => summonWithNbt(context))))
                        // Bedrock's spawn-event overload, `<entityType> [spawnPos] [yRot] [xRot]
                        // [spawnEvent] [nameTag]`, as `mojang-commands.json` lists it.
                        .then(
                            arg('yRot', relativeValueArgument()).then(
                                arg('xRot', relativeValueArgument())
                                    .executes(command((context) => summon(context, 2)))
                                    .then(
                                        arg('spawnEvent', stringArgument())
                                            .executes(command((context) => summon(context, 3)))
                                            .then(
                                                arg('nameTag', stringArgument()).executes(
                                                    command((context) => summon(context, 4))
                                                )
                                            )
                                    )
                            )
                        )
                )
        ),
        { description: 'Summons an entity.', ...CHEATS }
    );

    registry.register(
        lit('kill')
            .executes(
                command((context) => {
                    const current = source(context);
                    if (current.entity === undefined) return report(current, 0, 'No entity to kill');
                    return report(current, current.host.entities.kill(current.entity) ? 1 : 0, 'Killed 1 entity');
                })
            )
            .then(
                arg('targets', entityArgument()).executes(
                    command((context) => {
                        const current = source(context);
                        const killed = select(current, value(context, 'targets')).filter((entity) =>
                            current.host.entities.kill(entity)
                        ).length;
                        return report(current, killed, `Killed ${killed} entities`);
                    })
                )
            ),
        { description: 'Kills entities.', ...CHEATS }
    );

    registry.register(
        lit('teleport')
            .then(
                arg('destination', entityArgument()).executes(
                    command((context) => {
                        const current = source(context);
                        if (current.entity === undefined) return report(current, 0, 'No entity to teleport');
                        const to = selectOne(current, value(context, 'destination'));
                        const moved = current.host.entities.teleport(
                            current.entity,
                            to.position,
                            to.rotation,
                            to.dimension
                        );
                        return report(current, moved ? 1 : 0, `Teleported to ${to.name}`);
                    })
                )
            )
            .then(
                arg('location', positionArgument()).executes(
                    command((context) => {
                        const current = source(context);
                        if (current.entity === undefined) return report(current, 0, 'No entity to teleport');
                        const position = resolvePosition(value(context, 'location'), current);
                        const moved = current.host.entities.teleport(
                            current.entity,
                            position,
                            current.entity.rotation,
                            current.dimension
                        );
                        return report(current, moved ? 1 : 0, `Teleported to ${current.entity.name}`);
                    })
                )
            )
            .then(
                arg('targets', entityArgument())
                    .then(
                        arg('destination', entityArgument()).executes(
                            command((context) => {
                                const current = source(context);
                                const to = selectOne(current, value(context, 'destination'));
                                const moved = select(current, value(context, 'targets')).filter((entity) =>
                                    current.host.entities.teleport(entity, to.position, to.rotation, to.dimension)
                                ).length;
                                return report(current, moved, `Teleported ${moved} entities to ${to.name}`);
                            })
                        )
                    )
                    .then(
                        arg('position', positionArgument())
                            .executes(command((context) => teleportTo(context, undefined)))
                            .then(
                                arg('yaw', relativeValueArgument()).then(
                                    arg('pitch', relativeValueArgument()).executes(
                                        command((context) => teleportTo(context, 'rotation'))
                                    )
                                )
                            )
                    )
            ),
        { description: 'Teleports entities.', aliases: ['tp'], ...CHEATS }
    );

    // Java's forms: `damage <target> <amount> [<damageType>]`, then `<damageType> at <location>`,
    // `<damageType> by <entity>` and `<damageType> by <entity> from <cause>`. A bare form has no
    // source entity, so `execute as @p run damage ...` does not make @p the attacker.
    registry.register(
        lit('damage').then(
            arg('target', entityArgument()).then(
                arg('amount', floatArgument({ min: 0 }))
                    .executes(command((context) => damage(context, 'minecraft:generic')))
                    .then(
                        arg('damageType', resourceArgument('minecraft:damage_type', content.damageTypes))
                            .executes(command((context) => damage(context, value(context, 'damageType'))))
                            .then(
                                lit('at').then(
                                    arg('location', positionArgument()).executes(
                                        command((context) => damage(context, value(context, 'damageType'), 'at'))
                                    )
                                )
                            )
                            .then(
                                lit('by').then(
                                    arg('entity', entityArgument())
                                        .executes(
                                            command((context) => damage(context, value(context, 'damageType'), 'by'))
                                        )
                                        .then(
                                            lit('from').then(
                                                arg('cause', entityArgument()).executes(
                                                    command((context) =>
                                                        damage(context, value(context, 'damageType'), 'from')
                                                    )
                                                )
                                            )
                                        )
                                )
                            )
                    )
            )
        ),
        { description: 'Applies damage to entities.', ...CHEATS }
    );

    // What follows `targets` in each form. Java spells the two `effect give <targets> ...` and
    // `effect clear <targets> ...`; Bedrock spells them `effect <targets> <effect> ...` and
    // `effect <targets> clear ...`. Both are registered, so a Bedrock line reads as far as BDS
    // reads it before a syntax error.
    const clearEffects = () =>
        command((context) => {
            const current = source(context);
            const cleared = select(current, value(context, 'targets')).reduce(
                (total, entity) => total + current.host.entities.clearEffect(entity),
                0
            );
            return report(current, cleared, `Cleared ${cleared} effects`);
        });
    const clearEffect = () =>
        arg('effect', resourceArgument('minecraft:mob_effect')).executes(
            command((context) => {
                const current = source(context);
                const effect = value<string>(context, 'effect');
                const cleared = select(current, value(context, 'targets')).reduce(
                    (total, entity) => total + current.host.entities.clearEffect(entity, effect),
                    0
                );
                return report(current, cleared, `Cleared ${cleared} effects`);
            })
        );
    const giveEffectArguments = () =>
        arg('effect', resourceArgument('minecraft:mob_effect'))
            .executes(command((context) => giveEffect(context, 30, 0, false)))
            .then(
                arg('seconds', integerArgument({ min: 0 }))
                    .executes(command((context) => giveEffect(context, value<number>(context, 'seconds'), 0, false)))
                    .then(
                        arg('amplifier', integerArgument({ min: 0, max: 255 }))
                            .executes(
                                command((context) =>
                                    giveEffect(
                                        context,
                                        value<number>(context, 'seconds'),
                                        value<number>(context, 'amplifier'),
                                        false
                                    )
                                )
                            )
                            .then(
                                arg('hideParticles', enumArgument('Boolean', ['true', 'false'] as const)).executes(
                                    command((context) =>
                                        giveEffect(
                                            context,
                                            value<number>(context, 'seconds'),
                                            value<number>(context, 'amplifier'),
                                            value<string>(context, 'hideParticles') === 'true'
                                        )
                                    )
                                )
                            )
                    )
            );

    registry.register(
        lit('effect')
            .then(lit('clear').then(arg('targets', entityArgument()).executes(clearEffects()).then(clearEffect())))
            .then(lit('give').then(arg('targets', entityArgument()).then(giveEffectArguments())))
            .then(
                arg('targets', entityArgument())
                    .then(lit('clear').executes(clearEffects()).then(clearEffect()))
                    .then(giveEffectArguments())
            ),
        { description: 'Adds or removes status effects.', ...CHEATS }
    );

    registry.register(
        lit('enchant').then(
            arg('targets', entityArgument()).then(
                arg('enchantment', resourceArgument('minecraft:enchantment', content.enchantments))
                    .executes(command((context) => enchant(context, 1)))
                    .then(
                        arg('level', integerArgument({ min: 1 })).executes(
                            command((context) => enchant(context, value<number>(context, 'level')))
                        )
                    )
            )
        ),
        { description: 'Enchants a held item.', ...CHEATS }
    );

    registry.register(
        lit('gamemode').then(
            arg('gameMode', gameModeArgument())
                .executes(
                    command((context) => {
                        const current = source(context);
                        if (current.entity === undefined) return report(current, 0, 'No player to change');
                        const changed = current.host.entities.setGameMode(current.entity, value(context, 'gameMode'));
                        return report(current, changed ? 1 : 0, `Set own game mode`);
                    })
                )
                .then(
                    arg('targets', entityArgument()).executes(
                        command((context) => {
                            const current = source(context);
                            const mode = value<string>(context, 'gameMode');
                            const changed = select(current, value(context, 'targets')).filter((entity) =>
                                current.host.entities.setGameMode(entity, mode)
                            ).length;
                            return report(current, changed, `Set the game mode of ${changed} players`);
                        })
                    )
                )
        ),
        { description: "Changes a player's game mode.", ...CHEATS }
    );

    registry.register(
        lit('give').then(
            arg('targets', entityArgument()).then(
                arg('item', resourceArgument('minecraft:item', content.items))
                    .executes(command((context) => give(context, 1, 0)))
                    .then(
                        arg('amount', integerArgument({ min: 1 }))
                            .executes(command((context) => give(context, value<number>(context, 'amount'), 0)))
                            .then(
                                arg('data', integerArgument({ min: 0 })).executes(
                                    command((context) =>
                                        give(context, value<number>(context, 'amount'), value<number>(context, 'data'))
                                    )
                                )
                            )
                    )
            )
        ),
        { description: 'Gives an item to players.', ...CHEATS }
    );

    registry.register(
        lit('clear')
            .executes(command((context) => clear(context, undefined, Number.POSITIVE_INFINITY)))
            .then(
                arg('targets', entityArgument())
                    .executes(command((context) => clear(context, undefined, Number.POSITIVE_INFINITY)))
                    .then(
                        arg('item', resourceArgument('minecraft:item', content.items))
                            .executes(
                                command((context) =>
                                    clear(context, value<string>(context, 'item'), Number.POSITIVE_INFINITY)
                                )
                            )
                            .then(
                                arg('maxCount', integerArgument({ min: 0 })).executes(
                                    command((context) =>
                                        clear(context, value<string>(context, 'item'), value(context, 'maxCount'))
                                    )
                                )
                            )
                    )
            ),
        { description: 'Removes items from inventories.', ...CHEATS }
    );

    registry.register(
        lit('xp')
            .then(
                lit('query').then(
                    arg('targets', entityArgument()).then(
                        arg('unit', enumArgument('ExperienceUnit', ['levels', 'points'] as const)).executes(
                            command((context) => {
                                const current = source(context);
                                const unit = value<'levels' | 'points'>(context, 'unit');
                                const [player] = select(current, value(context, 'targets'));
                                if (player === undefined) return report(current, 0, 'No player was found');
                                const amount = current.host.entities.queryExperience(player, unit);
                                current.sendFeedback(`${player.name} has ${amount} ${unit}`);
                                return amount;
                            })
                        )
                    )
                )
            )
            .then(
                lit('add').then(
                    arg('targets', entityArgument()).then(
                        arg('amount', integerArgument()).then(
                            arg('unit', enumArgument('ExperienceUnit', ['levels', 'points'] as const)).executes(
                                command((context) => changeExperience(context, 'add'))
                            )
                        )
                    )
                )
            )
            .then(
                lit('set').then(
                    arg('targets', entityArgument()).then(
                        arg('amount', integerArgument({ min: 0 })).then(
                            arg('unit', enumArgument('ExperienceUnit', ['levels', 'points'] as const)).executes(
                                command((context) => changeExperience(context, 'set'))
                            )
                        )
                    )
                )
            ),
        { description: 'Adds, sets or queries experience.', aliases: ['experience'], ...CHEATS }
    );

    registry.register(
        lit('ride').then(
            arg('target', entityArgument())
                .then(
                    lit('mount').then(
                        arg('vehicle', entityArgument()).executes(
                            command((context) => {
                                const current = source(context);
                                const rider = selectOne(current, value(context, 'target'));
                                const vehicle = selectOne(current, value(context, 'vehicle'));
                                return mount(current, rider, vehicle);
                            })
                        )
                    )
                )
                .then(
                    lit('dismount').executes(
                        command((context) => {
                            const current = source(context);
                            return dismount(current, selectOne(current, value(context, 'target')));
                        })
                    )
                )
        ),
        { description: 'Mounts and dismounts entities.', ...CHEATS }
    );

    registry.register(
        lit('attribute').then(
            arg('target', entityArgument()).then(
                arg('attribute', resourceArgument('minecraft:attribute'))
                    .then(
                        lit('get').executes(
                            command((context) => {
                                const current = source(context);
                                const entity = selectOne(current, value(context, 'target'));
                                const found = current.host.entities.getAttributeValue(
                                    entity,
                                    value(context, 'attribute')
                                );
                                if (found === undefined) return report(current, 0, 'The entity has no such attribute');
                                current.sendFeedback(`${entity.name} has ${found}`);
                                return Math.trunc(found);
                            })
                        )
                    )
                    .then(
                        lit('base')
                            .then(
                                lit('get').executes(
                                    command((context) => {
                                        const current = source(context);
                                        const entity = selectOne(current, value(context, 'target'));
                                        const found = current.host.entities.getAttributeBase(
                                            entity,
                                            value(context, 'attribute')
                                        );
                                        if (found === undefined) {
                                            return report(current, 0, 'The entity has no such attribute');
                                        }
                                        current.sendFeedback(`${entity.name} has a base of ${found}`);
                                        return Math.trunc(found);
                                    })
                                )
                            )
                            .then(
                                lit('set').then(
                                    arg('value', floatArgument()).executes(
                                        command((context) => {
                                            const current = source(context);
                                            const entity = selectOne(current, value(context, 'target'));
                                            const set = current.host.entities.setAttributeBase(
                                                entity,
                                                value(context, 'attribute'),
                                                value(context, 'value')
                                            );
                                            return report(current, set ? 1 : 0, 'Set the attribute base');
                                        })
                                    )
                                )
                            )
                    )
                    .then(
                        lit('modifier')
                            .then(
                                lit('add').then(
                                    arg('id', stringArgument()).then(
                                        arg('value', floatArgument()).then(
                                            arg(
                                                'operation',
                                                enumArgument('AttributeOperation', ATTRIBUTE_OPERATIONS)
                                            ).executes(
                                                command((context) => {
                                                    const current = source(context);
                                                    const entity = selectOne(current, value(context, 'target'));
                                                    const added = current.host.entities.addAttributeModifier(
                                                        entity,
                                                        value(context, 'attribute'),
                                                        value(context, 'id'),
                                                        value(context, 'value'),
                                                        value(context, 'operation')
                                                    );
                                                    return report(current, added ? 1 : 0, 'Added the modifier');
                                                })
                                            )
                                        )
                                    )
                                )
                            )
                            .then(
                                lit('remove').then(
                                    arg('id', stringArgument()).executes(
                                        command((context) => {
                                            const current = source(context);
                                            const entity = selectOne(current, value(context, 'target'));
                                            const removed = current.host.entities.removeAttributeModifier(
                                                entity,
                                                value(context, 'attribute'),
                                                value(context, 'id')
                                            );
                                            return report(current, removed ? 1 : 0, 'Removed the modifier');
                                        })
                                    )
                                )
                            )
                            .then(
                                lit('value').then(
                                    lit('get').then(
                                        arg('id', stringArgument()).executes(
                                            command((context) => {
                                                const current = source(context);
                                                const entity = selectOne(current, value(context, 'target'));
                                                const found = current.host.entities.getAttributeModifier(
                                                    entity,
                                                    value(context, 'attribute'),
                                                    value(context, 'id')
                                                );
                                                if (found === undefined) {
                                                    return report(current, 0, 'The entity has no such modifier');
                                                }
                                                current.sendFeedback(`The modifier is ${found}`);
                                                return Math.trunc(found);
                                            })
                                        )
                                    )
                                )
                            )
                    )
            )
        ),
        { description: 'Reads and writes entity attributes.', ...CHEATS }
    );

    registry.register(
        lit('tag').then(
            arg('targets', entityArgument())
                .then(
                    lit('add').then(arg('name', stringArgument()).executes(command((context) => tag(context, 'add'))))
                )
                .then(
                    lit('remove').then(
                        arg('name', stringArgument()).executes(command((context) => tag(context, 'remove')))
                    )
                )
                .then(
                    lit('list').executes(
                        command((context) => {
                            const current = source(context);
                            const tags = new Set(
                                select(current, value(context, 'targets')).flatMap((entity) =>
                                    current.host.entities.listTags(entity)
                                )
                            );
                            return report(current, tags.size, `The entities have ${tags.size} tags`);
                        })
                    )
                )
        ),
        { description: 'Adds, removes and lists entity tags.', ...CHEATS }
    );
};

const teleportTo = (context: Context, withRotation: 'rotation' | undefined): number => {
    const current = source(context);
    const position = resolvePosition(value(context, 'position'), current);
    const targets = select(current, value(context, 'targets'));
    const moved = targets.filter((entity) =>
        current.host.entities.teleport(
            entity,
            position,
            withRotation === undefined
                ? entity.rotation
                : resolveRotation(value(context, 'yaw'), value(context, 'pitch'), current),
            current.dimension
        )
    ).length;
    return report(current, moved, `Teleported ${moved} entities`);
};

const damage = (context: Context, damageType: string, clause?: 'at' | 'by' | 'from'): number => {
    const current = source(context);
    const amount = value<number>(context, 'amount');
    // Each clause is optional and single: `by` and `from` must name exactly one entity.
    const origin: DamageOrigin | undefined =
        clause === undefined
            ? undefined
            : clause === 'at'
              ? { at: resolvePosition(value(context, 'location'), current) }
              : {
                    by: selectOne(current, value(context, 'entity')),
                    ...(clause === 'from' ? { from: selectOne(current, value(context, 'cause')) } : {})
                };
    // Java's target is a single entity, so a selector that matches several is refused.
    const target = selectOne(current, value(context, 'target'));
    const hurt = current.host.entities.damage(target, amount, damageType, origin) ? 1 : 0;
    return report(current, hurt, `Damaged ${hurt} entities`);
};

const giveEffect = (context: Context, seconds: number, amplifier: number, hideParticles: boolean): number => {
    const current = source(context);
    const effect = value<string>(context, 'effect');
    const affected = select(current, value(context, 'targets')).filter((entity) =>
        current.host.entities.addEffect(entity, effect, seconds, amplifier, hideParticles)
    ).length;
    return report(current, affected, `Applied ${effect} to ${affected} entities`);
};

const enchant = (context: Context, level: number): number => {
    const current = source(context);
    const enchantment = value<string>(context, 'enchantment');
    const enchanted = select(current, value(context, 'targets')).filter((entity) =>
        current.host.entities.enchant(entity, enchantment, level)
    ).length;
    return report(current, enchanted, `Enchanted ${enchanted} entities`);
};

const give = (context: Context, amount: number, data: number): number => {
    const current = source(context);
    const item = value<string>(context, 'item');
    const given = select(current, value(context, 'targets')).reduce(
        (total, entity) => total + current.host.entities.giveItem(entity, item, amount, data),
        0
    );
    return report(current, given, `Gave ${given} items`);
};

const clear = (context: Context, item: string | undefined, maxCount: number): number => {
    const current = source(context);
    const targets = context.getNodes().some((node) => node.getNode().getName() === 'targets')
        ? select(current, value(context, 'targets'))
        : current.entity === undefined
          ? []
          : [current.entity];
    // A max count of 0 is Java's query form: it removes nothing and reports
    // how many matching items the targets hold, so a command can count a
    // stack without changing it.
    if (maxCount === 0) {
        const found = targets.reduce(
            (total, entity) => total + current.host.entities.countItems(entity, item, undefined),
            0
        );
        return report(current, found, `Found ${found} matching item${found === 1 ? '' : 's'}`);
    }
    const removed = targets.reduce(
        (total, entity) => total + current.host.entities.clearItems(entity, item, undefined, maxCount),
        0
    );
    return report(current, removed, `Removed ${removed} items`);
};

const changeExperience = (context: Context, mode: 'add' | 'set'): number => {
    const current = source(context);
    const amount = value<number>(context, 'amount');
    const unit = value<'levels' | 'points'>(context, 'unit');
    const players = select(current, value(context, 'targets'));
    for (const player of players) current.host.entities.changeExperience(player, amount, unit, mode);
    const verb = mode === 'add' ? 'Gave' : 'Set';
    return report(current, players.length, `${verb} ${amount} ${unit} for ${players.length} players`);
};

const tag = (context: Context, action: 'add' | 'remove'): number => {
    const current = source(context);
    const name = value<string>(context, 'name');
    const changed = select(current, value(context, 'targets')).filter((entity) =>
        action === 'add' ? current.host.entities.addTag(entity, name) : current.host.entities.removeTag(entity, name)
    ).length;
    return report(current, changed, `${action === 'add' ? 'Added' : 'Removed'} the tag on ${changed} entities`);
};
