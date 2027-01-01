/**
 * WorldEdit's commands, with the names, aliases, arguments, flags and permission nodes they have in
 * [WorldEdit for Java Edition](https://worldedit.enginehub.org/en/latest/commands/). A command is
 * here only when it is there; the ones this addon does not have are missing, never renamed.
 * Nothing here imports a module at run time, so the tests and the docs build load it directly.
 */

/** An argument of a command. */
export interface Parameter {
    readonly name: string;
    readonly optional?: true;
}

/** One command as it is registered and documented. */
export interface CommandDoc {
    /** Its other names, each with its slashes. */
    readonly aliases?: readonly string[];
    readonly permission: string;
    readonly parameters?: readonly Parameter[];
    /** The letters it takes after a `-`, each with what it does. */
    readonly flags?: Readonly<Record<string, string>>;
    readonly summary: string;
}

/** An optional argument. */
const optional = (name: string): Parameter => ({ name, optional: true });
const PATTERN: Parameter = { name: 'pattern' };
const AMOUNTS: readonly Parameter[] = [{ name: 'amount' }, optional('reverseAmount'), optional('direction')];
const SIDES = { h: 'Only horizontally.', v: 'Only vertically.' };

/** Every command, by its name with its slashes, in the order the README lists them. */
export const COMMANDS = {
    '//wand': { permission: 'worldedit.wand', summary: 'Gives you the wand.' },
    '//pos1': {
        permission: 'worldedit.selection.pos',
        parameters: [optional('coordinates')],
        summary: 'Sets position 1 to the block you stand in, or to `x,y,z`.'
    },
    '//pos2': {
        permission: 'worldedit.selection.pos',
        parameters: [optional('coordinates')],
        summary: 'Sets position 2.'
    },
    '//hpos1': { permission: 'worldedit.selection.hpos', summary: 'Sets position 1 to the block you look at.' },
    '//hpos2': { permission: 'worldedit.selection.hpos', summary: 'Sets position 2 to the block you look at.' },
    '//sel': {
        aliases: ['//desel', '//deselect'],
        permission: 'worldedit.selection.pos',
        parameters: [optional('selector')],
        summary: 'Clears the selection. `cuboid` is the only selector.'
    },
    '//size': {
        permission: 'worldedit.selection.size',
        flags: { c: 'Shows the clipboard in its place.' },
        summary: 'Shows the size of the selection.'
    },
    '//expand': {
        permission: 'worldedit.selection.expand',
        parameters: AMOUNTS,
        summary: 'Expands the selection, or with `vert` as the amount, to the full height of the world.'
    },
    '//contract': {
        permission: 'worldedit.selection.contract',
        parameters: AMOUNTS,
        summary: 'Contracts the selection toward a direction: `//contract 10 down` takes 10 blocks off the top.'
    },
    '//shift': {
        permission: 'worldedit.selection.shift',
        parameters: [{ name: 'amount' }, optional('direction')],
        summary: 'Moves the selection, not the blocks in it.'
    },
    '//outset': {
        permission: 'worldedit.selection.outset',
        parameters: [{ name: 'amount' }],
        flags: SIDES,
        summary: 'Expands the selection in every direction.'
    },
    '//inset': {
        permission: 'worldedit.selection.inset',
        parameters: [{ name: 'amount' }],
        flags: SIDES,
        summary: 'Contracts the selection in every direction.'
    },
    '//set': {
        permission: 'worldedit.region.set',
        parameters: [PATTERN],
        summary: 'Sets every block in the selection.'
    },
    '//replace': {
        aliases: ['//re', '//rep'],
        permission: 'worldedit.region.replace',
        parameters: [{ name: 'from' }, optional('to')],
        summary: 'Replaces the blocks the mask `from` names, or with one argument, every block but air.'
    },
    '//walls': {
        permission: 'worldedit.region.walls',
        parameters: [PATTERN],
        summary: 'Builds the four sides of the selection.'
    },
    '//faces': {
        aliases: ['//outline'],
        permission: 'worldedit.region.faces',
        parameters: [PATTERN],
        summary: 'Builds the walls, the ceiling and the floor of the selection.'
    },
    '//move': {
        permission: 'worldedit.region.move',
        parameters: [optional('multiplier'), optional('offset'), optional('replace')],
        flags: { a: 'Leaves out air.', s: 'Moves the selection along.' },
        summary: 'Moves the blocks in the selection, and leaves air or the pattern `replace`.'
    },
    '//stack': {
        permission: 'worldedit.region.stack',
        parameters: [optional('count'), optional('offset')],
        flags: { a: 'Leaves out air.', s: 'Moves the selection to the last copy.' },
        summary: 'Repeats the blocks in the selection.'
    },
    '//copy': { permission: 'worldedit.clipboard.copy', summary: 'Copies the selection to the clipboard.' },
    '//cut': {
        permission: 'worldedit.clipboard.cut',
        parameters: [optional('leavePattern')],
        summary: 'Cuts the selection to the clipboard, and leaves air or a pattern.'
    },
    '//paste': {
        permission: 'worldedit.clipboard.paste',
        flags: {
            a: 'Leaves out air.',
            o: 'Pastes where the copy was made.',
            s: 'Selects the pasted blocks.',
            n: 'Selects them without pasting.'
        },
        summary: 'Pastes the clipboard, as far from you as it was when you copied it.'
    },
    '/clearclipboard': { permission: 'worldedit.clipboard.clear', summary: 'Clears your clipboard.' },
    '/undo': {
        aliases: ['//undo'],
        permission: 'worldedit.history.undo',
        parameters: [optional('times')],
        summary: 'Undoes your last edit.'
    },
    '/redo': {
        aliases: ['//redo'],
        permission: 'worldedit.history.redo',
        parameters: [optional('times')],
        summary: 'Redoes the edit you undid.'
    },
    '/clearhistory': {
        aliases: ['//clearhistory'],
        permission: 'worldedit.history.clear',
        summary: 'Clears your history.'
    }
} as const satisfies Readonly<Record<string, CommandDoc>>;
/** The name of one of the {@link COMMANDS}. */
export type CommandName = keyof typeof COMMANDS;

/** One of the {@link COMMANDS} with the fields every command may have. */
export const docOf = (name: CommandName): CommandDoc => COMMANDS[name];

/** Whether a text names one of the {@link COMMANDS}. */
export const isCommandName = (name: string): name is CommandName => Object.hasOwn(COMMANDS, name);

/** How a command is written, such as `//paste [-aosn]`. */
export const usageOf = (name: CommandName): string => {
    const { flags, parameters = [] } = docOf(name);
    return [
        name,
        ...(flags === undefined ? [] : [`[-${Object.keys(flags).join('')}]`]),
        ...parameters.map((parameter) => (parameter.optional ? `[${parameter.name}]` : `<${parameter.name}>`))
    ].join(' ');
};

/** The words after a command, sorted into arguments and flags. */
export interface Arguments {
    readonly values: readonly string[];
    /** The letters given, in any order and of any number of words. */
    readonly flags: ReadonlySet<string>;
}

/**
 * Sorts the words after a command. A flag is a `-` with letters, anywhere among them, so a negative
 * number stays an argument.
 * @returns The arguments, or undefined when a flag is not one of the command's or a needed argument
 * is missing.
 */
export const readArguments = (name: CommandName, words: readonly string[]): Arguments | undefined => {
    const { flags: known = {}, parameters = [] } = docOf(name);
    const values: string[] = [];
    const flags = new Set<string>();
    for (const word of words) {
        if (!/^-[a-z]+$/i.test(word)) values.push(word);
        else for (const letter of word.slice(1)) flags.add(letter);
    }
    const needed = parameters.filter((parameter) => !parameter.optional).length;
    const fits = values.length >= needed && values.length <= parameters.length;
    return fits && [...flags].every((flag) => Object.hasOwn(known, flag)) ? { values, flags } : undefined;
};
