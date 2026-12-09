/**
 * The line `CommandManager.enable` logs once it has built the vanilla command trees, one per
 * edition, such as `Registered §b81§r Java and §b79§r Bedrock command(s)`.
 */
const COMMAND_TREE_LINE = /Registered \S*?(\d+)\S* Java and \S*?(\d+)\S* Bedrock command\(s\)/;

/**
 * How many vanilla commands each edition's tree holds, read off a server log line.
 *
 * @param line - One line the server logged.
 * @returns The two counts, or undefined for any other line.
 */
export const readCommandTreeLine = (line: string): { readonly java: number; readonly bedrock: number } | undefined => {
    const match = COMMAND_TREE_LINE.exec(line);
    return match === null ? undefined : { java: Number(match[1]), bedrock: Number(match[2]) };
};
