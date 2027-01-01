/** What each of WorldEdit's commands does. */
import type { Block, BlockPermutation as Permutation, CustomCommandResult, Dimension, Player } from '@minecraft/server';
import { ItemStack, system, world } from '@minecraft/server';

import type { Arguments, CommandName } from './commands.ts';
import { usageOf } from './commands.ts';
import type { Outcome, Step } from './edits.ts';
import { makeEdit, reverting } from './edits.ts';
import { EXISTING } from './pattern.ts';
import type { Box, DirectionName, Shape, Vec } from './region.ts';
import {
    blockAt,
    blocksIn,
    contains,
    contract,
    grow,
    minus,
    movesOf,
    OPPOSITE,
    parseDirections,
    plus,
    shift,
    shown,
    sizeOf,
    stepOf,
    times,
    volumeOf
} from './region.ts';
import type { Clipboard, Region } from './session.ts';
import {
    busy,
    clearHistory,
    clipboards,
    deselect,
    edit,
    failure,
    filling,
    historyOf,
    readMask,
    readPattern,
    regionOf,
    runJob,
    select,
    server,
    setPosition,
    STILL_RUNNING,
    success,
    tell,
    unreached
} from './session.ts';

/** What a command works with: who ran it, and the words after it. */
export interface Call extends Arguments {
    readonly name: CommandName;
    readonly player: Player;
}

/** One command. */
type Run = (call: Call) => CustomCommandResult;
/** A command that works on the selection. */
type RegionRun = (call: Call, region: Region) => CustomCommandResult;

/** How far away `//hpos1` and `//hpos2` find a block. */
const SIGHT = 300;
const EMPTY_CLIPBOARD = 'Your clipboard is empty. Use //copy first.';

/** The line for arguments that do not read. */
const usage = (name: CommandName): CustomCommandResult => failure(`Usage: ${usageOf(name)}`);

/** Runs a command on the selection, or says there is none. */
const onSelection =
    (run: RegionRun): Run =>
    (call) => {
        const region = regionOf(call.player.id);
        return region === undefined ? failure('Make a region selection first.') : run(call, region);
    };

/** Why an edit may not cover so many blocks, or undefined when it may. */
const tooMany = (blocks: number): CustomCommandResult | undefined =>
    blocks > server.config.maxBlocks
        ? failure(`Max blocks changed in an operation reached (${server.config.maxBlocks}).`)
        : undefined;

/** {@link onSelection} for a command that changes the blocks in it, which limits how many they are. */
const onRegion = (run: RegionRun): Run =>
    onSelection((call, region) => tooMany(volumeOf(region.box)) ?? run(call, region));

/** A whole number as a command spells it, `fallback` when it is left out, or undefined for another word. */
const wholeNumber = (text: string | undefined, fallback: number): number | undefined => {
    if (text === undefined) return fallback;
    return /^-?\d+$/.test(text) ? Number(text) : undefined;
};

/** Coordinates as a command spells them: `x,y,z`, where `~` is the player's own and may have a distance after it. */
const coordinatesOf = (text: string, here: Vec): Vec | undefined => {
    const axes = ['x', 'y', 'z'] as const;
    const parts = text.split(',');
    const [x, y, z] = axes.map((axis, index) => {
        const match = /^(~?)(-?\d+)?$/.exec(parts[index] ?? '');
        if (match === null || match[0] === '') return undefined;
        return (match[1] === '~' ? here[axis] : 0) + Number(match[2] ?? 0);
    });
    return parts.length !== axes.length || x === undefined || y === undefined || z === undefined
        ? undefined
        : { x, y, z };
};

/** One step of `//move` or `//stack`: directions, or `x,y,z`. The way the player looks when left out. */
const offsetOf = (player: Player, text = 'me'): Vec | undefined => {
    const directions = parseDirections(text, player.getViewDirection());
    return directions === undefined ? coordinatesOf(text, { x: 0, y: 0, z: 0 }) : stepOf(directions);
};

/** Whether a block is air. */
const isAir = (permutation: Permutation): boolean => permutation.type.id === 'minecraft:air';

/** The block at a position now, or undefined in a chunk that is not loaded or outside the world. */
const permutationAt = (dimension: Dimension, at: Vec): Permutation | undefined => {
    try {
        return dimension.getBlock(at)?.permutation;
    } catch {
        return undefined;
    }
};

const changed = ({ edit: { changes } }: Outcome): string => `${changes.length} blocks have been changed.`;

/** `//set`, `//walls` and `//faces`. */
const fill = (shape: Shape): Run =>
    onRegion(({ player, values: [pattern = ''] }, { dimension, box }) => {
        const draw = readPattern(pattern);
        if ('problem' in draw) return failure(draw.problem);
        return edit(player, dimension, filling(world.getDimension(dimension), box, shape, draw.value), (outcome) =>
            shape === 'solid'
                ? `Operation completed (${outcome.edit.changes.length} blocks affected).`
                : changed(outcome)
        );
    });

const replace = onRegion(({ player, values: [first = '', second] }, { dimension, box }) => {
    const replaces = readMask(second === undefined ? EXISTING : first);
    if ('problem' in replaces) return failure(replaces.problem);
    const draw = readPattern(second ?? first);
    if ('problem' in draw) return failure(draw.problem);
    const steps = filling(world.getDimension(dimension), box, 'solid', draw.value, replaces.value);
    return edit(player, dimension, steps, (outcome) => `${outcome.edit.changes.length} blocks have been replaced.`);
});

const move = onRegion(({ name, player, values, flags }, { dimension, box }) => {
    const multiplier = wholeNumber(values[0], 1);
    const offset = offsetOf(player, values[1]);
    if (multiplier === undefined || offset === undefined) return usage(name);
    const leave = readPattern(values[2] ?? 'air');
    if ('problem' in leave) return failure(leave.problem);
    const by = times(offset, multiplier);
    const target = shift(box, by);
    const place = world.getDimension(dimension);
    const destinations: Vec[] = [];
    // With -a the air of the selection takes no part, so nothing is left in its place either.
    const left = ({ permutation }: Block) => (flags.has('a') && isAir(permutation) ? undefined : leave.value());
    const steps = function* (): Generator<Step, void, void> {
        for (const { at, from, follows } of movesOf(box, by)) {
            yield {
                at,
                from,
                follows,
                next: (block) => {
                    if (from === undefined) return left(block);
                    const moved = permutationAt(place, from);
                    if (moved === undefined || (flags.has('a') && isAir(moved)))
                        return contains(box, at) ? left(block) : undefined;
                    destinations.push(at);
                    return moved;
                }
            };
        }
    };
    return edit(player, dimension, steps(), ({ missed, held }) => {
        const moved = destinations.filter((at) => !missed.has(at) && !held.has(at)).length;
        if (flags.has('s') && moved > 0) select(player.id, dimension, target);
        return `${moved} blocks moved.`;
    });
});

const stack = onSelection(({ name, player, values, flags }, { dimension, box }) => {
    const count = wholeNumber(values[0], 1);
    const offset = offsetOf(player, values[1]);
    if (count === undefined || count < 1 || offset === undefined) return usage(name);
    const refused = tooMany(volumeOf(box) * count);
    if (refused !== undefined) return refused;
    const by = times(offset, sizeOf(box));
    const place = world.getDimension(dimension);
    const steps = function* (): Generator<Step, void, void> {
        for (let copy = 1; copy <= count; copy++) {
            const away = times(by, copy);
            for (const at of blocksIn(shift(box, away)))
                yield {
                    at,
                    from: minus(at, away),
                    next: () => {
                        const copied = permutationAt(place, minus(at, away));
                        return copied !== undefined && flags.has('a') && isAir(copied) ? undefined : copied;
                    }
                };
        }
    };
    return edit(player, dimension, steps(), (outcome) => {
        if (flags.has('s')) select(player.id, dimension, shift(box, times(by, count)));
        return `${outcome.edit.changes.length} blocks changed. Undo with //undo`;
    });
});

/** `//copy`, and `//cut`, which leaves a pattern where the blocks were. */
const copy = onRegion(({ name, player, values: [pattern = 'air'] }, { dimension, box }) => {
    const leave = name === '//cut' ? readPattern(pattern) : undefined;
    if (leave !== undefined && 'problem' in leave) return failure(leave.problem);
    const origin = blockAt(player.location);
    const blocks: Clipboard['blocks'][number][] = [];
    const steps = function* (): Generator<Step, void, void> {
        for (const at of blocksIn(box))
            yield {
                at,
                next: ({ permutation }) => {
                    blocks.push({ offset: minus(at, origin), permutation });
                    return leave?.value();
                }
            };
    };
    return edit(player, dimension, steps(), () => {
        clipboards.set(player.id, { origin, box, blocks });
        return `${blocks.length} blocks affected.`;
    });
});

const paste: Run = ({ player, flags }) => {
    const clipboard = clipboards.get(player.id);
    if (clipboard === undefined) return failure(EMPTY_CLIPBOARD);
    const { origin, box, blocks } = clipboard;
    const to = flags.has('o') ? origin : blockAt(player.location);
    const dimension = player.dimension.id;
    const target = shift(box, minus(to, origin));
    if (flags.has('n')) {
        select(player.id, dimension, target);
        return success('Selected clipboard paste region.');
    }
    const refused = tooMany(blocks.length);
    if (refused !== undefined) return refused;
    const steps = blocks
        .filter(({ permutation }) => !(flags.has('a') && isAir(permutation)))
        .map(({ offset, permutation }) => ({ at: plus(to, offset), next: () => permutation }));
    return edit(player, dimension, steps, () => {
        if (flags.has('s')) select(player.id, dimension, target);
        return `The clipboard has been pasted at ${shown(to)}.`;
    });
};

/** `/undo` and `/redo`. */
const travel: Run = ({ name, player, values }) => {
    const count = wholeNumber(values[0], 1);
    if (count === undefined || count < 1) return usage(name);
    const redo = name === '/redo';
    const history = historyOf(player.id);
    const work = function* (): Generator<void, void, void> {
        let made = 0;
        let left = 0;
        while (made < count && left === 0) {
            const last = redo ? history.takeRedo() : history.takeUndo();
            if (last === undefined) break;
            yield* makeEdit(world.getDimension(last.dimension), reverting(last), ({ edit: written, missed }) => {
                const replaced = { ...written, id: last.id };
                // What was out of reach stays to be undone from nearer by, and nothing older goes first.
                const rest = last.changes.filter(({ at }) => missed.has(at));
                left = rest.length;
                if (replaced.changes.length > 0) {
                    if (redo) history.pushUndo(replaced);
                    else history.pushRedo(replaced);
                }
                if (left === 0) return;
                if (redo) history.pushRedo({ ...last, changes: rest });
                else history.pushUndo({ ...last, changes: rest });
            });
            if (left === 0) made++;
        }
        if (left > 0)
            tell(
                player,
                `§c${redo ? 'Redid' : 'Undid'} ${made} available edits.${unreached(left)} Go there and run ${name} again for the rest.`
            );
        else if (made === 0) tell(player, `§cNothing left to ${redo ? 'redo' : 'undo'}.`);
        else tell(player, `§d${redo ? 'Redid' : 'Undid'} ${made} available edits.`);
    };
    return runJob(player, work());
};

const position: Run = ({ name, player, values: [written] }) => {
    const here = blockAt(player.location);
    const at = written === undefined ? here : coordinatesOf(written, here);
    return at === undefined ? usage(name) : success(setPosition(player, name === '//pos1' ? 'pos1' : 'pos2', at));
};

const target: Run = ({ name, player }) => {
    const hit = player.getBlockFromViewDirection({ maxDistance: SIGHT });
    return hit === undefined
        ? failure('No block in sight!')
        : success(setPosition(player, name === '//hpos1' ? 'pos1' : 'pos2', blockAt(hit.block.location)));
};

const selector: Run = ({ player, values: [chosen] }) => {
    if (chosen === undefined) {
        deselect(player.id);
        return success('Selection cleared.');
    }
    return chosen.toLowerCase() === 'cuboid'
        ? success('Cuboid: left click for point 1, right click for point 2')
        : failure('Only cuboid selections are supported.');
};

const size: Run = ({ player, flags }) => {
    const answer = (box: Box, ...first: readonly string[]): CustomCommandResult =>
        success([...first, `Size: ${shown(sizeOf(box))}`, `# of blocks: ${volumeOf(box)}`].join('\n§d'));
    if (flags.has('c')) {
        const clipboard = clipboards.get(player.id);
        return clipboard === undefined
            ? failure(EMPTY_CLIPBOARD)
            : answer(clipboard.box, `Offset: ${shown(minus(clipboard.box.min, clipboard.origin))}`);
    }
    const region = regionOf(player.id);
    return region === undefined
        ? failure('Make a region selection first.')
        : answer(region.box, `Position 1: ${shown(region.box.min)}`, `Position 2: ${shown(region.box.max)}`);
};

/** Changes a box side by side, as long as there is one left. */
const resize = (
    box: Box,
    changes: readonly (readonly [side: DirectionName, amount: number])[],
    change: typeof grow
): Box | undefined =>
    changes.reduce<Box | undefined>(
        (last, [side, amount]) => (last === undefined ? undefined : change(last, side, amount)),
        box
    );

/** Selects a resized box and answers with a line about it, or says there would be none. */
const resized = (
    { player }: Call,
    { dimension }: Region,
    box: Box | undefined,
    answer: (box: Box) => string
): CustomCommandResult => {
    if (box === undefined) return failure('The selection is not that large.');
    select(player.id, dimension, box);
    return success(answer(box));
};

/** `//expand` and `//contract`. */
const expand = onSelection((call, region) => {
    const { name, player, values } = call;
    const { dimension, box } = region;
    const before = volumeOf(box);
    if (name === '//expand' && values[0] === 'vert') {
        const { min, max } = world.getDimension(dimension).heightRange;
        const tall = { min: { ...box.min, y: min }, max: { ...box.max, y: max - 1 } };
        return resized(
            call,
            region,
            tall,
            (after) => `Region expanded ${volumeOf(after) - before} blocks (top-to-bottom).`
        );
    }
    // The second argument is a direction when it is no number and nothing follows it.
    const directed = values.length === 2 && wholeNumber(values[1], 0) === undefined;
    const amount = wholeNumber(values[0], 0);
    const reverse = directed ? 0 : wholeNumber(values[1], 0);
    const directions = parseDirections((directed ? values[1] : values[2]) ?? 'me', player.getViewDirection());
    if (amount === undefined || reverse === undefined || directions === undefined) return usage(name);
    const changes = directions.flatMap((way) => [[way, amount] as const, [OPPOSITE[way], reverse] as const]);
    return name === '//expand'
        ? resized(
              call,
              region,
              resize(box, changes, grow),
              (after) => `Region expanded ${volumeOf(after) - before} blocks.`
          )
        : resized(
              call,
              region,
              resize(box, changes, contract),
              (after) => `Region contracted ${before - volumeOf(after)} blocks.`
          );
});

const shiftSelection = onSelection((call, region) => {
    const amount = wholeNumber(call.values[0], 0);
    const directions = parseDirections(call.values[1] ?? 'me', call.player.getViewDirection());
    if (amount === undefined || directions === undefined) return usage(call.name);
    return resized(call, region, shift(region.box, times(stepOf(directions), amount)), () => 'Region shifted.');
});

/** `//outset` and `//inset`. */
const outset = onSelection((call, region) => {
    const amount = wholeNumber(call.values[0], 0);
    if (amount === undefined) return usage(call.name);
    const sides: readonly DirectionName[] = [
        ...(call.flags.has('h') ? [] : (['up', 'down'] as const)),
        ...(call.flags.has('v') ? [] : (['north', 'south', 'east', 'west'] as const))
    ];
    const changes = sides.map((side) => [side, amount] as const);
    return call.name === '//outset'
        ? resized(call, region, resize(region.box, changes, grow), () => 'Region outset.')
        : resized(call, region, resize(region.box, changes, contract), () => 'Region inset.');
});

/** Gives a player the wand, which is the plain item the config names. @returns Whether it fit. */
export const giveWand = (player: Player): boolean => {
    const container = player.getComponent('minecraft:inventory')?.container;
    return container !== undefined && container.addItem(new ItemStack(server.config.wand, 1)) === undefined;
};

const wand: Run = ({ player }) => {
    system.run(() => {
        if (!player.isValid) return;
        try {
            if (!giveWand(player)) tell(player, '§cMake room in your inventory for the wand.');
        } catch {
            tell(player, '§cWand item is mis-configured or disabled.');
        }
    });
    return success('Left click: select pos #1; Right click: select pos #2');
};

/** What runs each command. */
export const RUN: Readonly<Record<CommandName, Run>> = {
    '//wand': wand,
    '//pos1': position,
    '//pos2': position,
    '//hpos1': target,
    '//hpos2': target,
    '//sel': selector,
    '//size': size,
    '//expand': expand,
    '//contract': expand,
    '//shift': shiftSelection,
    '//outset': outset,
    '//inset': outset,
    '//set': fill('solid'),
    '//replace': replace,
    '//walls': fill('walls'),
    '//faces': fill('faces'),
    '//move': move,
    '//stack': stack,
    '//copy': copy,
    '//cut': copy,
    '//paste': paste,
    '/clearclipboard': ({ player }) => {
        // A copy still running would fill it again.
        if (busy.has(player.id)) return failure(STILL_RUNNING);
        clipboards.delete(player.id);
        return success('Clipboard cleared.');
    },
    '/undo': travel,
    '/redo': travel,
    '/clearhistory': ({ player }) => {
        // An undo still running would put its edit back on the stack.
        if (busy.has(player.id)) return failure(STILL_RUNNING);
        clearHistory(player.id);
        return success('History cleared.');
    }
};
