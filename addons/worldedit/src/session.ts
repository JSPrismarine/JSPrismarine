/**
 * What the commands share: each player's selection, clipboard and history in this level, their
 * permissions, and the one edit at a time they may run.
 */
import type { Block, BlockPermutation as Permutation, CustomCommandResult, Dimension, Player } from '@minecraft/server';
import { BlockPermutation, CommandPermissionLevel, CustomCommandStatus, system, world } from '@minecraft/server';

import type { Config } from './config.ts';
import { DEFAULT_CONFIG } from './config.ts';
import type { Edit, Outcome, Step } from './edits.ts';
import { inTurn, joined, makeEdit } from './edits.ts';
import { History } from './history.ts';
import type { BlockSpec, Parsed } from './pattern.ts';
import { parseMask, parsePattern, pick } from './pattern.ts';
import type { Box, Shape, Vec } from './region.ts';
import { blocksIn, boxOf, clipHeight, shown, volumeOf } from './region.ts';

/** The members of `@jsprismarine/server` WorldEdit uses when the server has them. */
export type Jsprismarine = Pick<typeof import('@jsprismarine/server'), 'config' | 'permissions'>;

/** What a player selected in this level. A position is missing until they set it. */
interface Selection {
    readonly dimension: string;
    readonly pos1?: Vec;
    readonly pos2?: Vec;
}

/** A selection with both positions set. */
export interface Region {
    readonly dimension: string;
    readonly box: Box;
}

/** What a player copied. */
export interface Clipboard {
    /** The block the player stood in. */
    readonly origin: Vec;
    /** The box that was copied, where it was. */
    readonly box: Box;
    /** Each block, by its way from `origin`. */
    readonly blocks: readonly { readonly offset: Vec; readonly permutation: Permutation }[];
}

/** What the server gave the pack once it loaded: its config, and the module, absent on Bedrock Dedicated Server. */
export const server: { jsp: Jsprismarine | undefined; config: Config } = { jsp: undefined, config: DEFAULT_CONFIG };

/** Each player's copy here, by entity id. */
export const clipboards = new Map<string, Clipboard>();
/** The players with an edit still running, who wait for it before the next. */
export const busy = new Set<string>();
const selections = new Map<string, Selection>();
const histories = new Map<string, History<Edit>>();

/** A command that worked, with its answer in WorldEdit's pink. An empty one answers nothing yet. */
export const success = (message: string): CustomCommandResult => ({
    status: CustomCommandStatus.Success,
    message: message === '' ? '' : `§d${message}`
});
/** A command that did not, with the reason. */
export const failure = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Failure, message });

/** What a command answers while the player's last edit still runs. */
export const STILL_RUNNING = 'Your last edit is still running.';

/** Whether a player holds a permission node, or is an operator where the server has no nodes. */
export const mayUse = (player: Player, node: string): boolean =>
    server.jsp?.permissions.has(player, node) ?? player.commandPermissionLevel >= CommandPermissionLevel.GameDirectors;

/** Tells a player something, if they are still here. */
export const tell = (player: Player, message: string): void => {
    if (player.isValid) player.sendMessage(message);
};

/** The box a player selected, once both positions are set. */
export const regionOf = (id: string): Region | undefined => {
    const selection = selections.get(id);
    if (selection?.pos1 === undefined || selection.pos2 === undefined) return undefined;
    return { dimension: selection.dimension, box: boxOf(selection.pos1, selection.pos2) };
};

/** One position of a player's selection in the dimension they are in. */
export const positionOf = (player: Player, which: 'pos1' | 'pos2'): Vec | undefined => {
    const selection = selections.get(player.id);
    return selection?.dimension === player.dimension.id ? selection[which] : undefined;
};

/** Sets one position, which drops a selection made in another dimension. @returns The line about it. */
export const setPosition = (player: Player, which: 'pos1' | 'pos2', at: Vec): string => {
    const dimension = player.dimension.id;
    const last = selections.get(player.id);
    selections.set(player.id, { ...(last?.dimension === dimension ? last : {}), dimension, [which]: at });
    const region = regionOf(player.id);
    const volume = region === undefined ? '' : ` (${volumeOf(region.box)})`;
    return `${which === 'pos1' ? 'First' : 'Second'} position set to ${shown(at)}${volume}.`;
};

/** Selects a whole box for a player. */
export const select = (id: string, dimension: string, box: Box): void => {
    selections.set(id, { dimension, pos1: box.min, pos2: box.max });
};

/** Drops a player's selection. @returns Whether there was one. */
export const deselect = (id: string): boolean => selections.delete(id);

/** A player's edits to undo and redo. */
export const historyOf = (id: string): History<Edit> => {
    let history = histories.get(id);
    if (history === undefined) histories.set(id, (history = new History(() => server.config.history, joined)));
    return history;
};

/** Forgets a player's edits. */
export const clearHistory = (id: string): void => void histories.delete(id);

/** Forgets everything about a player who left. */
export const forget = (id: string): void => {
    for (const kept of [selections, clipboards, histories]) kept.delete(id);
};

/** The block a parsed block names, or why the server has none. */
const resolve = ({ id, states }: BlockSpec): Parsed<Permutation> => {
    try {
        return { value: BlockPermutation.resolve(id, states) };
    } catch (error) {
        return { problem: error instanceof Error ? error.message : String(error) };
    }
};

/** A pattern with its blocks found, as a function that draws one. */
export const readPattern = (text: string): Parsed<() => Permutation | undefined> => {
    const parsed = parsePattern(text);
    if ('problem' in parsed) return parsed;
    const entries: { readonly weight: number; readonly permutation: Permutation }[] = [];
    for (const { block, weight } of parsed.value) {
        const found = resolve(block);
        if ('problem' in found) return found;
        entries.push({ weight, permutation: found.value });
    }
    return { value: () => pick(entries, Math.random())?.permutation };
};

/** A mask as a test of one block, or the first block it names that the server lacks. */
export const readMask = (text: string): Parsed<(block: Block) => boolean> => {
    const parsed = parseMask(text);
    if ('problem' in parsed) return parsed;
    const { blocks, inverted } = parsed.value;
    for (const block of blocks) {
        const found = resolve(block);
        if ('problem' in found) return found;
    }
    return {
        value: ({ permutation }) => blocks.some(({ id, states }) => permutation.matches(id, states)) !== inverted
    };
};

/** The steps that place a pattern in a box, within the dimension's height. */
export const filling = function* (
    dimension: Dimension,
    box: Box,
    shape: Shape,
    draw: () => Permutation | undefined,
    replaces: (block: Block) => boolean = () => true
): Generator<Step, void, void> {
    const { min, max } = dimension.heightRange;
    const clipped = clipHeight(box, min, max);
    if (clipped === undefined) return;
    // A clipped box keeps the shape of the whole one: its cut side is no floor and no ceiling.
    for (const at of blocksIn(box, shape))
        if (at.y >= clipped.min.y && at.y <= clipped.max.y)
            yield { at, next: (block) => (replaces(block) ? draw() : undefined) };
};

/** Runs a player's job over the next ticks, one at a time, and tells them when it throws. */
export const runJob = (player: Player, work: Generator<void, void, void>): CustomCommandResult => {
    if (busy.has(player.id)) return failure(STILL_RUNNING);
    const { id } = player;
    busy.add(id);
    const job = function* (): Generator<void, void, void> {
        try {
            yield* inTurn(work);
        } catch (error) {
            tell(player, `§c${error instanceof Error ? error.message : String(error)}`);
        } finally {
            busy.delete(id);
        }
    };
    // A command's callback cannot change the world, and a job starts after it.
    try {
        system.runJob(job());
    } catch (error) {
        // The pack holds as many jobs as it may, so this one never starts and never ends.
        busy.delete(id);
        return failure(error instanceof Error ? error.message : String(error));
    }
    return success('');
};

/** What an edit says about the blocks it could not reach. */
export const unreached = (blocks: number): string =>
    blocks === 0 ? '' : ` ${blocks} blocks are outside the world or in chunks that are not loaded.`;

/**
 * Makes an edit the player can undo.
 * @param answer - The line that tells them what it did.
 */
export const edit = (
    player: Player,
    dimension: string,
    steps: Iterable<Step>,
    answer: (outcome: Outcome) => string
): CustomCommandResult => {
    const { id } = player;
    return runJob(
        player,
        makeEdit(world.getDimension(dimension), steps, (outcome) => {
            // A player who left took their selection, clipboard and history along.
            if (!player.isValid) return;
            if (outcome.edit.changes.length > 0) historyOf(id).record(outcome.edit);
            tell(player, `§d${answer(outcome)}${unreached(outcome.missed.size)}`);
        })
    );
};
