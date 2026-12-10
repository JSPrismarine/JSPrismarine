/**
 * `/execute` as Java spells it: 14 subcommands that each redirect back to
 * `execute`, 13 `if`/`unless` conditions, 8 `on` relations and 5 `store`
 * targets.
 *
 * This is the shape the rest of the package exists to support. Every
 * subcommand derives a new `CommandSource` and hands control back to the
 * `execute` node, so a chain of any length parses without the tree growing.
 * `as`, `at`, `on` and the two `positioned as`/`rotated as` forms fork, which
 * means one command runs once per matched entity; the Brigadier port's
 * breadth-first loop in `CommandDispatcher.execute` does the fan-out.
 *
 * `store` needs the value a later command returns, which upstream Brigadier
 * carries on the source as a `CommandResultCallback`. The port predates
 * `ContextChain`, so {@link storeCommandResults} installs a `ResultConsumer`
 * on the dispatcher and the sinks on the derived source receive the value
 * from there.
 */
import type { CommandDispatcher, RequiredArgumentBuilder } from '@jsprismarine/brigadier';
import { CommandPermissionLevel } from '@jsprismarine/minecraft';

import {
    blockPositionArgument,
    compareOperatorArgument,
    entityArgument,
    enumArgument,
    floatArgument,
    integerRangeArgument,
    itemPredicateArgument,
    lootPredicateArgument,
    nbtPathArgument,
    positionArgument,
    relativeValueArgument,
    resourceArgument,
    scoreHolderArgument,
    slotSourceArgument,
    softEnumArgument,
    stringArgument
} from '../argumentTypes';
import type { CommandSource, DataTarget, EntityRelation, SlotTarget, Vector3 } from '../host';
import type { CommandRegistry, ContentRegistryIds } from '../tree';
import type { Context } from './support';
import {
    anchorArgument,
    arg,
    command,
    dimensionArgument,
    dimensionSuggestions,
    fail,
    lit,
    resolvePosition,
    resolveRotation,
    scoreHolderOne,
    scoreHolders,
    select,
    selectOne,
    source,
    toBedrockDimensionName,
    toDimensionId,
    value
} from './support';

/** Java's `commands.execute.conditional.fail`, what a condition run on its own that does not hold says. */
const TEST_FAILED = 'Test failed';

/**
 * The Java id of a dimension a command names, refusing one the host does not have, as Java's
 * `argument.dimension.invalid` does, rather than letting the host fall back on the Overworld.
 * @throws {CommandSyntaxException} When the host has no such dimension.
 * @javaSee DimensionArgument.getDimension
 */
const knownDimension = (current: CommandSource, name: string): string => {
    const named = toDimensionId(name);
    // Compared in Bedrock's spelling, so `minecraft:nether` names the host's `minecraft:the_nether`.
    const known = current.host.world.dimensions().map(toBedrockDimensionName);
    if (!known.includes(toBedrockDimensionName(named))) fail(`Unknown dimension '${named}'`);
    return named;
};

/** The eight relationships `execute on` walks. */
export const EXECUTE_ON_RELATIONS: readonly EntityRelation[] = [
    'attacker',
    'controller',
    'leasher',
    'origin',
    'owner',
    'passengers',
    'target',
    'vehicle'
];

/** The 13 conditions `execute if` and `execute unless` accept. */
export const EXECUTE_CONDITIONS: readonly string[] = [
    'biome',
    'block',
    'blocks',
    'data',
    'dimension',
    'entity',
    'function',
    'items',
    'loaded',
    'predicate',
    'score',
    'slots',
    'stopwatch'
];

/** The five things `execute store` writes into. */
export const EXECUTE_STORE_TARGETS: readonly string[] = ['block', 'bossbar', 'entity', 'score', 'storage'];

/** The six NBT types `execute store … <type> <scale>` writes. */
export const STORE_TYPES = ['byte', 'short', 'int', 'long', 'float', 'double'] as const;

/** One of {@link STORE_TYPES}. */
export type StoreType = (typeof STORE_TYPES)[number];

const INT_MIN = -(2 ** 31);
const INT_MAX = 2 ** 31 - 1;
const LONG_MIN = -(2n ** 63n);
const LONG_MAX = 2n ** 63n - 1n;

/** Java's `(int)` cast of a double: toward zero, saturated, and NaN to 0. */
const javaInt = (value: number): number =>
    Number.isNaN(value) ? 0 : Math.trunc(Math.min(Math.max(value, INT_MIN), INT_MAX));

/** Java's `(long)` cast of a double: toward zero, saturated, and NaN to 0. */
const javaLong = (value: number): bigint => {
    if (Number.isNaN(value)) return 0n;
    if (value >= 2 ** 63) return LONG_MAX;
    if (value <= -(2 ** 63)) return LONG_MIN;
    return BigInt(Math.trunc(value));
};

/**
 * A decimal with a digit after the point when it is whole, so `5` reads `5.0`. An infinity, which
 * a float cast of a large value gives, is `1e999` or `-1e999`: SNBT reads those as infinite numbers,
 * where it would read `Infinity` as a string.
 */
const decimal = (value: number): string => {
    if (value === Number.POSITIVE_INFINITY) return '1e999';
    if (value === Number.NEGATIVE_INFINITY) return '-1e999';
    return Number.isInteger(value) && Math.abs(value) < 1e21 ? value.toFixed(1) : String(value);
};

/**
 * The SNBT of the tag `execute store … <type> <scale>` writes for a value,
 * already multiplied by the scale.
 *
 * Java casts the double to the type: `int` and `long` truncate toward zero and
 * saturate, `byte` and `short` cast through `int` and then wrap, and `float`
 * rounds to single precision.
 */
const storedTag = (type: StoreType, value: number): string => {
    switch (type) {
        case 'byte':
            return `${(javaInt(value) << 24) >> 24}b`;
        case 'short':
            return `${(javaInt(value) << 16) >> 16}s`;
        case 'int':
            return `${javaInt(value)}`;
        case 'long':
            return `${javaLong(value)}L`;
        case 'float':
            return `${decimal(Math.fround(value))}f`;
        case 'double':
            return `${decimal(value)}d`;
    }
};

/**
 * The storage `execute store … bossbar` writes into, since this server has no
 * custom boss bars for it to set: `jsprismarine:bossbar/<namespace>/<path>`.
 * The boss bar's id becomes part of a resource location's path, so the
 * storage id is a valid one whenever the boss bar's id is.
 */
const bossBarStorage = (id: string): string => {
    const colon = id.indexOf(':');
    const namespaced = colon === -1 ? `minecraft/${id}` : `${id.slice(0, colon)}/${id.slice(colon + 1)}`;
    return `jsprismarine:bossbar/${namespaced}`;
};

/** The 14 subcommands of `/execute`. */
export const EXECUTE_SUBCOMMANDS: readonly string[] = [
    'align',
    'anchored',
    'as',
    'at',
    'facing',
    'if',
    'in',
    'on',
    'positioned',
    'rotated',
    'run',
    'store',
    'summon',
    'unless'
];

const positionAt = (context: Context, name: string): Vector3 => resolvePosition(value(context, name), source(context));

/**
 * Builds the `/execute` tree and registers it.
 *
 * @returns The root node, so a caller can hang more subcommands off it.
 */
export const registerExecute = (registry: CommandRegistry<CommandSource>) => {
    const content = registry.getContent();
    const root = registry.register(lit('execute'), {
        description: 'Runs a command with a changed source, position, rotation or dimension.',
        permissionLevel: CommandPermissionLevel.GAME_DIRECTORS,
        requiresCheats: true
    });

    // --- the spatial subcommands, none of which fork ----------------------

    root.addChild(
        lit('align')
            .then(
                arg('axes', stringArgument()).redirect(root, {
                    apply: (context) => {
                        const axes = value<string>(context, 'axes');
                        const current = source(context);
                        const floorOn = (axis: 'x' | 'y' | 'z') =>
                            axes.includes(axis) ? Math.floor(current.position[axis]) : current.position[axis];
                        return current.withPosition({ x: floorOn('x'), y: floorOn('y'), z: floorOn('z') });
                    }
                })
            )
            .build()
    );

    root.addChild(
        lit('anchored')
            .then(
                arg('anchor', anchorArgument()).redirect(root, {
                    apply: (context) => source(context).withAnchor(value(context, 'anchor'))
                })
            )
            .build()
    );

    root.addChild(
        lit('in')
            .then(
                arg('dimension', dimensionArgument())
                    .suggests(dimensionSuggestions)
                    .redirect(root, {
                        apply: (context) => {
                            const current = source(context);
                            const named = knownDimension(current, value(context, 'dimension'));
                            return current.withDimension(
                                current.host.world.dimensionIn?.(current.dimension, named) ?? named
                            );
                        }
                    })
            )
            .build()
    );

    root.addChild(
        lit('positioned')
            .then(
                arg('position', positionArgument()).redirect(root, {
                    apply: (context) => source(context).withPosition(positionAt(context, 'position'))
                })
            )
            .then(
                lit('as').then(
                    // `positioned as` forks: each matched entity contributes a position.
                    arg('origin', entityArgument()).fork(root, {
                        apply: (context) =>
                            select(source(context), value(context, 'origin')).map((entity) =>
                                source(context).withPosition(entity.position)
                            )
                    })
                )
            )
            .then(
                lit('over').then(
                    arg(
                        'heightmap',
                        enumArgument('Heightmap', [
                            'world_surface',
                            'motion_blocking',
                            'motion_blocking_no_leaves',
                            'ocean_floor'
                        ] as const)
                    ).redirect(root, {
                        apply: (context) => {
                            const current = source(context);
                            const y = current.host.world.heightmap(
                                current.dimension,
                                current.position,
                                value(context, 'heightmap')
                            );
                            return current.withPosition({ ...current.position, y });
                        }
                    })
                )
            )
            .build()
    );

    root.addChild(
        lit('rotated')
            .then(
                arg('yaw', relativeValueArgument()).then(
                    arg('pitch', relativeValueArgument()).redirect(root, {
                        apply: (context) =>
                            source(context).withRotation(
                                resolveRotation(value(context, 'yaw'), value(context, 'pitch'), source(context))
                            )
                    })
                )
            )
            .then(
                lit('as').then(
                    arg('origin', entityArgument()).fork(root, {
                        apply: (context) =>
                            select(source(context), value(context, 'origin')).map((entity) =>
                                source(context).withRotation(entity.rotation)
                            )
                    })
                )
            )
            .build()
    );

    const facingRotation = (from: Vector3, to: Vector3) => {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const dz = to.z - from.z;
        const horizontal = Math.sqrt(dx * dx + dz * dz);
        return {
            yaw: (Math.atan2(-dx, dz) * 180) / Math.PI,
            pitch: (Math.atan2(-dy, horizontal) * 180) / Math.PI
        };
    };

    root.addChild(
        lit('facing')
            .then(
                arg('position', positionArgument()).redirect(root, {
                    apply: (context) => {
                        const current = source(context);
                        return current.withRotation(facingRotation(current.position, positionAt(context, 'position')));
                    }
                })
            )
            .then(
                lit('entity').then(
                    arg('targets', entityArgument()).then(
                        arg('anchor', anchorArgument()).fork(root, {
                            apply: (context) => {
                                const current = source(context).withAnchor(value(context, 'anchor'));
                                return select(current, value(context, 'targets')).map((entity) =>
                                    current.withRotation(facingRotation(current.position, entity.position))
                                );
                            }
                        })
                    )
                )
            )
            .build()
    );

    // --- the forking subcommands ------------------------------------------

    root.addChild(
        lit('as')
            .then(
                // `as` changes who runs the command and leaves the position alone.
                arg('targets', entityArgument()).fork(root, {
                    apply: (context) =>
                        select(source(context), value(context, 'targets')).map((entity) =>
                            source(context).withEntity(entity)
                        )
                })
            )
            .build()
    );

    root.addChild(
        lit('at')
            .then(
                // `at` moves the frame of reference and leaves the runner alone.
                arg('targets', entityArgument()).fork(root, {
                    apply: (context) =>
                        select(source(context), value(context, 'targets')).map((entity) =>
                            source(context)
                                .withPosition(entity.position)
                                .withRotation(entity.rotation)
                                .withDimension(entity.dimension)
                        )
                })
            )
            .build()
    );

    const on = lit('on');
    for (const relation of EXECUTE_ON_RELATIONS) {
        on.then(
            lit(relation).fork(root, {
                apply: (context) => {
                    const current = source(context);
                    if (current.entity === undefined) return [];
                    return current.host.entities
                        .related(current.entity, relation)
                        .map((entity) => current.withEntity(entity));
                }
            })
        );
    }
    root.addChild(on.build());

    root.addChild(
        lit('summon')
            .then(
                arg('entity', resourceArgument('minecraft:entity_type', content.entityTypes)).redirect(root, {
                    apply: (context) => {
                        const current = source(context);
                        const summoned = current.host.entities.summon(
                            value(context, 'entity'),
                            current.position,
                            current.rotation,
                            { dimension: current.dimension }
                        );
                        return summoned === undefined ? current : current.withEntity(summoned);
                    }
                })
            )
            .build()
    );

    // --- run, the terminal -------------------------------------------------

    root.addChild(
        lit('run')
            // The only redirect in the tree that leaves `/execute`. Bedrock
            // spells it `run <command: CODEBUILDERARGS>`; the flattener turns
            // the root redirect into exactly that.
            .redirect(registry.getRoot())
            .build()
    );

    root.addChild(buildConditions(root, 'if', content));
    root.addChild(buildConditions(root, 'unless', content));
    root.addChild(buildStore(root));

    return root;
};

type Condition = (context: Context) => boolean;

/** Any node a condition can end on. */
type ConditionTerminal = RequiredArgumentBuilder<CommandSource, unknown>;

const dataTargetOf = (context: Context, kind: 'block' | 'entity' | 'storage'): DataTarget => {
    const current = source(context);
    if (kind === 'block') {
        return { kind, dimension: current.dimension, position: positionAt(context, 'sourcePos') };
    }
    if (kind === 'entity') return { kind, entity: selectOne(current, value(context, 'source')) };
    return { kind, id: value(context, 'source') };
};

const buildConditions = (
    root: ReturnType<CommandRegistry<CommandSource>['register']>,
    keyword: 'if' | 'unless',
    content: ContentRegistryIds
) => {
    const positive = keyword === 'if';
    const node = lit(keyword);

    /**
     * Wires one condition as both a terminal command and a chaining fork.
     *
     * `execute if entity @e` runs on its own and `execute if entity @e run ...`
     * continues, so the node needs an executor and a redirect. The executor
     * goes on first: a node with a redirect refuses children, and `fork`
     * installs the redirect. Run on its own, a condition that does not hold fails the command,
     * as Java's `commands.execute.conditional.fail` does.
     */
    const attach = (builder: ConditionTerminal, condition: Condition): ConditionTerminal => {
        builder.executes(
            command((context) => {
                if (condition(context) !== positive) fail(TEST_FAILED);
                source(context).sendFeedback('Test passed');
                return 1;
            })
        );
        return builder.fork(root, {
            apply: (context) => (condition(context) === positive ? [source(context)] : [])
        });
    };

    node.then(
        lit('entity').then(
            attach(
                arg('targets', entityArgument()),
                (context) => select(source(context), value(context, 'targets')).length > 0
            )
        )
    );

    node.then(
        lit('block').then(
            arg('pos', blockPositionArgument()).then(
                attach(arg('block', resourceArgument('minecraft:block', content.blocks)), (context) => {
                    const current = source(context);
                    const found = current.host.world.getBlock(current.dimension, positionAt(context, 'pos'));
                    return found?.identifier === value<string>(context, 'block');
                })
            )
        )
    );

    node.then(
        lit('blocks').then(
            arg('begin', blockPositionArgument()).then(
                arg('end', blockPositionArgument()).then(
                    arg('destination', blockPositionArgument()).then(
                        attach(
                            arg('scanMode', enumArgument('BlocksScanMode', ['all', 'masked'] as const)),
                            (context) => {
                                const current = source(context);
                                return (
                                    current.host.world.compareRegions(
                                        current.dimension,
                                        positionAt(context, 'begin'),
                                        positionAt(context, 'end'),
                                        positionAt(context, 'destination'),
                                        value<string>(context, 'scanMode') === 'masked'
                                    ) !== undefined
                                );
                            }
                        )
                    )
                )
            )
        )
    );

    const scoreOf = (context: Context, targetKey: string, objectiveKey: string): number | undefined => {
        const current = source(context);
        return current.host.scoreboard.getScore(
            scoreHolderOne(current, value(context, targetKey)),
            value<string>(context, objectiveKey)
        );
    };

    node.then(
        lit('score').then(
            arg('target', scoreHolderArgument()).then(
                arg('targetObjective', softEnumArgument('ScoreboardObjectives'))
                    .then(
                        lit('matches').then(
                            attach(arg('range', integerRangeArgument()), (context) => {
                                const score = scoreOf(context, 'target', 'targetObjective');
                                const range = value<{ min?: number; max?: number }>(context, 'range');
                                return (
                                    score !== undefined &&
                                    score >= (range.min ?? Number.NEGATIVE_INFINITY) &&
                                    score <= (range.max ?? Number.POSITIVE_INFINITY)
                                );
                            })
                        )
                    )
                    .then(
                        arg('operation', compareOperatorArgument()).then(
                            arg('source', scoreHolderArgument()).then(
                                attach(arg('sourceObjective', softEnumArgument('ScoreboardObjectives')), (context) => {
                                    const left = scoreOf(context, 'target', 'targetObjective');
                                    const right = scoreOf(context, 'source', 'sourceObjective');
                                    if (left === undefined || right === undefined) return false;
                                    switch (value<string>(context, 'operation')) {
                                        case '<':
                                            return left < right;
                                        case '<=':
                                            return left <= right;
                                        case '>':
                                            return left > right;
                                        case '>=':
                                            return left >= right;
                                        default:
                                            return left === right;
                                    }
                                })
                            )
                        )
                    )
            )
        )
    );

    node.then(
        lit('dimension').then(
            attach(arg('dimension', dimensionArgument()).suggests(dimensionSuggestions), (context) => {
                const current = source(context);
                const named = knownDimension(current, value(context, 'dimension'));
                return current.dimension === (current.host.world.dimensionIn?.(current.dimension, named) ?? named);
            })
        )
    );

    node.then(
        lit('biome').then(
            arg('pos', blockPositionArgument()).then(
                attach(arg('biome', resourceArgument('minecraft:worldgen/biome')), (context) => {
                    const current = source(context);
                    return (
                        current.host.world.getBiome(current.dimension, positionAt(context, 'pos')) ===
                        value<string>(context, 'biome')
                    );
                })
            )
        )
    );

    node.then(
        lit('loaded').then(
            attach(arg('pos', blockPositionArgument()), (context) => {
                const current = source(context);
                return current.host.world.isLoaded(current.dimension, positionAt(context, 'pos'));
            })
        )
    );

    node.then(
        lit('predicate').then(
            attach(arg('predicate', lootPredicateArgument()), (context) =>
                source(context).host.data.testPredicate(value(context, 'predicate'), source(context))
            )
        )
    );

    node.then(
        lit('function').then(
            attach(
                arg('name', stringArgument()),
                // The 1.20.3 rule: a function matches when it returned a
                // non-zero value through `/return`, so one that ran forty
                // lines and never returned does not match. A tag runs every
                // member and matches when any of them did.
                (context) => source(context).host.data.runFunction(value(context, 'name'), source(context)).matched
            )
        )
    );

    for (const [keywordName, kind] of [
        ['block', 'block'],
        ['entity', 'entity'],
        ['storage', 'storage']
    ] as const) {
        node.then(
            lit('data').then(
                lit(keywordName).then(
                    arg<unknown>(
                        kind === 'block' ? 'sourcePos' : 'source',
                        kind === 'block'
                            ? blockPositionArgument()
                            : kind === 'entity'
                              ? entityArgument()
                              : stringArgument()
                    ).then(
                        attach(
                            arg('path', nbtPathArgument()),
                            (context) =>
                                source(context).host.data.countData(
                                    dataTargetOf(context, kind),
                                    value(context, 'path')
                                ) > 0
                        )
                    )
                )
            )
        );
    }

    /**
     * Wires a condition that counts, which is Java's `createNumericConditionalHandler`: run on its
     * own, `if` returns the count and `unless` returns 1 when it is zero, and a count on the
     * wrong side of zero fails the command.
     * @javaSee net/minecraft/server/commands/ExecuteCommand.createNumericConditionalHandler
     */
    const attachCount = (builder: ConditionTerminal, count: (context: Context) => number): ConditionTerminal => {
        builder.executes(
            command((context) => {
                const found = count(context);
                const current = source(context);
                if (positive) {
                    if (found <= 0) fail(TEST_FAILED);
                    current.sendFeedback(`Test passed. Count: ${found}`);
                    return found;
                }
                if (found !== 0) fail(`Test failed. Count: ${found}`);
                current.sendFeedback('Test passed');
                return 1;
            })
        );
        return builder.fork(root, {
            apply: (context) => (count(context) > 0 === positive ? [source(context)] : [])
        });
    };

    /** The block or every entity the `source` argument of an `items` or `slots` condition names. */
    const slotSources = (context: Context, kind: 'block' | 'entity'): readonly SlotTarget[] => {
        const current = source(context);
        return kind === 'block'
            ? [{ kind, dimension: current.dimension, position: positionAt(context, 'source') }]
            : select(current, value(context, 'source')).map((entity) => ({ kind, entity }));
    };

    const items = lit('items');
    const slots = lit('slots');
    for (const kind of ['block', 'entity'] as const) {
        const sourceArgument = () =>
            arg<unknown>('source', kind === 'block' ? blockPositionArgument() : entityArgument());
        items.then(
            lit(kind).then(
                sourceArgument().then(
                    arg('slots', slotSourceArgument()).then(
                        attachCount(arg('item_predicate', itemPredicateArgument()), (context) =>
                            source(context).host.data.countSlotItems(
                                slotSources(context, kind),
                                value(context, 'slots'),
                                value(context, 'item_predicate'),
                                source(context)
                            )
                        )
                    )
                )
            )
        );
        slots.then(
            lit(kind).then(
                sourceArgument().then(
                    attachCount(arg('slots', slotSourceArgument()), (context) =>
                        source(context).host.data.countSlots(
                            slotSources(context, kind),
                            value(context, 'slots'),
                            source(context)
                        )
                    )
                )
            )
        );
    }
    node.then(items);

    // The executor's own slots and an item, the form this server had before Java 26.3's. The
    // literals above take `block` and `entity`, so a slot name reaches only this one.
    slots.then(
        arg('slots', slotSourceArgument()).then(
            attach(arg('item', itemPredicateArgument()), (context) => {
                const current = source(context);
                if (current.entity === undefined) return false;
                return (
                    current.host.data.countSlotItems(
                        [{ kind: 'entity', entity: current.entity }],
                        value(context, 'slots'),
                        value(context, 'item'),
                        current
                    ) > 0
                );
            })
        )
    );
    node.then(slots);

    node.then(
        lit('stopwatch').then(
            arg('id', stringArgument()).then(attach(arg('range', integerRangeArgument()), () => false))
        )
    );

    return node.build();
};

const buildStore = (root: ReturnType<CommandRegistry<CommandSource>['register']>) => {
    const node = lit('store');

    for (const which of ['result', 'success'] as const) {
        const kind = lit(which);
        const pick = (outcome: { success: boolean; value: number }) =>
            which === 'result' ? outcome.value : outcome.success ? 1 : 0;

        kind.then(
            lit('score').then(
                arg('targets', scoreHolderArgument()).then(
                    arg('objective', softEnumArgument('ScoreboardObjectives')).redirect(root, {
                        apply: (context) => {
                            const current = source(context);
                            const holders = scoreHolders(current, value(context, 'targets'));
                            const objective = value<string>(context, 'objective');
                            return current.withStore((outcome) => {
                                for (const holder of holders) {
                                    current.host.scoreboard.setScore(holder, objective, pick(outcome));
                                }
                            });
                        }
                    })
                )
            )
        );

        // `value` and `max` are literals, as in Java's tree, so the Java routes merged in later
        // land on these nodes and keep the redirect that installs the store.
        const bossBarId = arg('id', stringArgument());
        for (const field of ['value', 'max'] as const) {
            bossBarId.then(
                lit(field).redirect(root, {
                    apply: (context) => {
                        const current = source(context);
                        const id = bossBarStorage(value<string>(context, 'id'));
                        return current.withStore((outcome) => {
                            current.host.data.modifyData({ kind: 'storage', id }, field, 'set', {
                                kind: 'value',
                                snbt: String(pick(outcome))
                            });
                        });
                    }
                })
            );
        }
        kind.then(lit('bossbar').then(bossBarId));

        for (const where of ['block', 'entity', 'storage'] as const) {
            const holder = lit(where);
            const targetArgument: RequiredArgumentBuilder<CommandSource, unknown> =
                where === 'block'
                    ? arg('sourcePos', blockPositionArgument())
                    : where === 'entity'
                      ? arg('source', entityArgument())
                      : arg('source', stringArgument());

            holder.then(
                targetArgument.then(
                    arg('path', nbtPathArgument()).then(
                        arg('type', enumArgument('StoreType', STORE_TYPES)).then(
                            arg('scale', floatArgument()).redirect(root, {
                                apply: (context) => {
                                    const current = source(context);
                                    const target = dataTargetOf(context, where);
                                    const path = value<string>(context, 'path');
                                    const type = value<StoreType>(context, 'type');
                                    const scale = value<number>(context, 'scale');
                                    return current.withStore((outcome) => {
                                        current.host.data.modifyData(target, path, 'set', {
                                            kind: 'value',
                                            snbt: storedTag(type, pick(outcome) * scale)
                                        });
                                    });
                                }
                            })
                        )
                    )
                )
            );
            kind.then(holder);
        }

        node.then(kind);
    }

    return node.build();
};

/**
 * Feeds every command result back to the `execute store` sinks waiting on its
 * source.
 *
 * The Brigadier port predates upstream's `ContextChain`, so there is no
 * staged execution to hang a `CommandResultCallback` off. The dispatcher's
 * `ResultConsumer` sees the same thing, one call per executed context, so
 * `store` is wired through it. Call this once per dispatcher.
 *
 * @throws Nothing. A result the port passes as an exception rather than a
 *   number, which it does on a failed branch, is recorded as a failure with
 *   value 0.
 */
export const storeCommandResults = (dispatcher: CommandDispatcher<CommandSource>): void => {
    dispatcher.setConsumer({
        onCommandComplete: (context, success, result) => {
            const current = context.getSource();
            if (current.stores.length === 0) return;
            const value = typeof result === 'number' ? result : 0;
            for (const sink of current.stores) sink({ success, value });
        }
    });
};
