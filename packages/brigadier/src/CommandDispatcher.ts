import type AmbiguityConsumer from './AmbiguityConsumer';
import ParseResults from './ParseResults';
import type ResultConsumer from './ResultConsumer';
import StringReader from './StringReader';
import type LiteralArgumentBuilder from './builder/LiteralArgumentBuilder';
import type CommandContext from './context/CommandContext';
import CommandContextBuilder from './context/CommandContextBuilder';
import type SuggestionContext from './context/SuggestionContext';
import CommandSyntaxException, { DynamicCommandExceptionType } from './exceptions/CommandSyntaxException';
import LiteralMessage from './LiteralMessage';
import Suggestions from './suggestion/Suggestions';
import SuggestionsBuilder from './suggestion/SuggestionsBuilder';
import type CommandNode from './tree/CommandNode';
import type LiteralCommandNode from './tree/LiteralCommandNode';
import RootCommandNode from './tree/RootCommandNode';
import { asError } from '@jsprismarine/errors/common';

const ARGUMENT_SEPARATOR = ' ';
const USAGE_OPTIONAL_OPEN = '[';
const USAGE_OPTIONAL_CLOSE = ']';
const USAGE_REQUIRED_OPEN = '(';
const USAGE_REQUIRED_CLOSE = ')';
const USAGE_OR = '|';

/**
 * The most contexts one level of a command may fork into, Java's default for the
 * `minecraft:max_command_forks` game rule.
 */
export const DEFAULT_FORK_LIMIT = 65_536;

/** Java's `command.forkLimit`, the error a command that forks too far fails with. */
const FORK_LIMIT_REACHED = new DynamicCommandExceptionType(
    (limit) => new LiteralMessage(`Maximum number of contexts (${String(limit)}) reached`)
);

/** How a dispatcher reads a command line where Bedrock and upstream Brigadier disagree. */
export interface CommandDispatcherOptions {
    /**
     * Reads a run of spaces between two arguments as one separator, as Bedrock does. Upstream
     * Brigadier reads exactly one space, so `time   set` fails there.
     */
    readonly spaceRuns?: boolean;
    /**
     * When no route reads the whole line, reports the route that read farthest, so the error points
     * at the first word no route could read, as Bedrock does. Upstream Brigadier prefers a route
     * that failed without an exception, wherever it stopped.
     */
    readonly farthestFailure?: boolean;
    /**
     * The most contexts one level of `execute` may fork into before the command fails, which
     * keeps `execute as @e as @e as @e` from building every combination. Defaults to
     * {@link DEFAULT_FORK_LIMIT}.
     */
    readonly forkLimit?: number;
    /** Rechecks node requirements before running callbacks, including after redirects. */
    readonly checkRequirementsOnExecute?: boolean;
}

export default class CommandDispatcher<S> {
    private root: RootCommandNode<S>;
    private readonly options: CommandDispatcherOptions;

    private consumer: ResultConsumer<S> = {
        onCommandComplete() {}
    };

    public constructor(root: RootCommandNode<S> | null = null, options: CommandDispatcherOptions = {}) {
        this.root = root || new RootCommandNode<S>();
        this.options = options;
    }

    /**
     * How many characters separate the argument that ends at the reader's cursor from the next
     * one: the run of spaces there, or one space when the dispatcher reads exactly one.
     *
     * @returns 0 when no separator follows, which ends the line or leaves trailing spaces.
     */
    private separatorLength(reader: StringReader): number {
        if (!this.options.spaceRuns) return reader.peek() === ARGUMENT_SEPARATOR ? 1 : 0;
        let length = 0;
        while (reader.canRead(length + 1) && reader.peek(length) === ARGUMENT_SEPARATOR) length++;
        return length;
    }

    public register(command: LiteralArgumentBuilder<S>): LiteralCommandNode<S> {
        let build = command.build();
        this.root.addChild(build);
        return build;
    }

    public setConsumer(consumer: ResultConsumer<S>) {
        this.consumer = consumer;
    }

    /**
     * Runs a command or a cached parse. When execution checks requirements, an explicit source
     * replaces the cached parse's source for both authorization and execution.
     */
    public execute(
        input: string | StringReader | ParseResults<S>,
        source: S | null = null
    ): Promise<any> | Promise<any>[] | any {
        if (typeof input === 'string') input = new StringReader(input);

        let parse!: ParseResults<S>; // FIXME: This is a hack to make TypeScript happy.
        if (input instanceof StringReader) {
            if (source) parse = this.parse(input, source);
        } else {
            parse = this.options.checkRequirementsOnExecute && source !== null ? input.copyFor(source) : input;
        }

        if (parse.getReader().canRead()) {
            if (parse.getExceptions().size === 1) {
                throw parse.getExceptions().values().next().value;
            } else if (parse.getContext().getRange().isEmpty()) {
                throw CommandSyntaxException.BUILT_IN_EXCEPTIONS.dispatcherUnknownCommand().createWithContext(
                    parse.getReader()
                );
            } else {
                throw CommandSyntaxException.BUILT_IN_EXCEPTIONS.dispatcherUnknownArgument().createWithContext(
                    parse.getReader()
                );
            }
        }

        let result = [];
        let forked = false;
        let foundCommand = false;
        let command = parse.getReader().getString();
        let original = parse.getContext().build(command);
        let contexts: Array<CommandContext<S>> | null = [];
        contexts.push(original);
        let next: CommandContext<S>[] | null = null;
        while (contexts !== null) {
            for (let i = 0; i < contexts.length; i++) {
                let context = contexts[i]; // FIXME
                if (context && this.options.checkRequirementsOnExecute) {
                    const source = context.getSource();
                    if (
                        !context.getRootNode().canUse(source) ||
                        context.getNodes().some((parsed) => !parsed.getNode().canUse(source))
                    ) {
                        this.consumer.onCommandComplete(context, false, 0);
                        if (!forked) {
                            throw CommandSyntaxException.BUILT_IN_EXCEPTIONS.dispatcherUnknownCommand().create();
                        }
                        continue;
                    }
                }
                let child = context?.getChild();
                if (context && child) {
                    forked = forked || context.isForked();
                    if (child.hasNodes()) {
                        let modifier = context.getRedirectModifier();
                        if (!modifier) {
                            if (!next) next = [];
                            next.push(child.copyFor(context.getSource()));
                        } else {
                            let results: Array<S> | undefined;
                            try {
                                results = modifier.apply(context);
                            } catch (ex: any) {
                                this.consumer.onCommandComplete(context, false, 0);
                                if (!forked) throw ex;
                            }
                            if (results !== undefined) {
                                // Checked before the contexts are made, as Java's `BuildContexts`
                                // does, and thrown outside the fork's catch so the whole command
                                // stops rather than the next fork carrying on.
                                const forkLimit = this.options.forkLimit ?? DEFAULT_FORK_LIMIT;
                                if ((next?.length ?? 0) + results.length >= forkLimit) {
                                    throw FORK_LIMIT_REACHED.create(forkLimit);
                                }
                                if (results.length !== 0) {
                                    if (!next) next = [];

                                    for (let source of results) {
                                        next.push(child.copyFor(source));
                                    }
                                } else {
                                    foundCommand = true;
                                }
                            }
                        }
                    }
                } else if (context?.getCommand()) {
                    foundCommand = true;
                    try {
                        let value = context.getCommand()!(context);
                        result.push(value);
                        this.consumer.onCommandComplete(context, true, value);
                    } catch (ex: any) {
                        this.consumer.onCommandComplete(context, false, 0);
                        if (!forked) throw ex;
                    }
                }
            }

            contexts = next;
            next = null;
        }

        if (!foundCommand && !forked) {
            this.consumer.onCommandComplete(original, false, 0);
            throw CommandSyntaxException.BUILT_IN_EXCEPTIONS.dispatcherUnknownCommand().createWithContext(
                parse.getReader()
            );
        }

        return result;
    }

    public parse(command: string | StringReader, source: S): ParseResults<S> {
        if (typeof command === 'string') command = new StringReader(command);

        let context: CommandContextBuilder<S> = new CommandContextBuilder(this, source, this.root, command.getCursor());
        return this.parseNodes(this.root, command, context);
    }

    private parseNodes(
        node: CommandNode<S>,
        originalReader: StringReader,
        contextSoFar: CommandContextBuilder<S>
    ): ParseResults<S> {
        let source: S = contextSoFar.getSource();
        let errors: Map<CommandNode<S>, Error> | null = null;
        let potentials: ParseResults<S>[] | null = null;
        let cursor = originalReader.getCursor();
        for (let child of node.getRelevantNodes(originalReader)) {
            if (!child.canUse(source)) continue;

            let context: CommandContextBuilder<S> = contextSoFar.copy();
            let reader: StringReader = new StringReader(originalReader);
            try {
                child.parse(reader, context);

                if (reader.canRead())
                    if (reader.peek() != ARGUMENT_SEPARATOR)
                        throw CommandSyntaxException.BUILT_IN_EXCEPTIONS.dispatcherExpectedArgumentSeparator().createWithContext(
                            reader
                        );
            } catch (ex: unknown) {
                if (errors == null) {
                    errors = new Map();
                }
                errors.set(child, asError(ex));
                reader.setCursor(cursor);
                continue;
            }

            context.withCommand(child.getCommand()!);
            const separator = reader.canRead() ? this.separatorLength(reader) : 0;
            if (separator > 0 && reader.canRead(!child.getRedirect() ? separator + 1 : separator)) {
                reader.setCursor(reader.getCursor() + separator);
                if (child.getRedirect()) {
                    let childContext: CommandContextBuilder<S> = new CommandContextBuilder(
                        this,
                        source,
                        child.getRedirect()!,
                        reader.getCursor()
                    );
                    let parse: ParseResults<S> = this.parseNodes(child.getRedirect()!, reader, childContext);
                    context.withChild(parse.getContext());
                    return new ParseResults(context, parse.getReader(), parse.getExceptions());
                } else {
                    let parse: ParseResults<S> = this.parseNodes(child, reader, context);
                    if (potentials == null) {
                        potentials = [];
                    }

                    potentials.push(parse);
                }
            } else {
                if (potentials == null) {
                    potentials = [];
                }
                potentials.push(new ParseResults(context, reader, new Map()));
            }
        }

        if (potentials) {
            if (potentials.length > 1) {
                potentials.sort((a, b) => {
                    if (!a.getReader().canRead() && b.getReader().canRead()) {
                        return -1;
                    }
                    if (a.getReader().canRead() && !b.getReader().canRead()) {
                        return 1;
                    }
                    if (this.options.farthestFailure && a.getReader().canRead()) {
                        const farther = b.getReader().getCursor() - a.getReader().getCursor();
                        if (farther !== 0) return farther;
                    }
                    if (a.getExceptions().size === 0 && b.getExceptions().size !== 0) {
                        return -1;
                    }
                    if (a.getExceptions().size !== 0 && b.getExceptions().size === 0) {
                        return 1;
                    }
                    return 0;
                });
            }
            return potentials[0]!; // FIXME
        }

        return new ParseResults<S>(contextSoFar, originalReader, errors == null ? new Map() : errors);
    }

    public getAllUsage(node: CommandNode<S>, source: S, restricted: boolean): string[] {
        const result: Array<string> = [];
        this.__getAllUsage(node, source, result, '', restricted);
        return result;
    }

    private __getAllUsage(node: CommandNode<S>, source: S, result: string[], prefix = '', restricted: boolean) {
        if (restricted && !node.canUse(source)) {
            return;
        }

        if (node.getCommand() != null) {
            result.push(prefix);
        }

        if (node.getRedirect() != null) {
            const redirect = node.getRedirect() === this.root ? '...' : '-> ' + node.getRedirect()?.getUsageText();
            result.push(
                prefix.length === 0
                    ? node.getUsageText() + ARGUMENT_SEPARATOR + redirect
                    : prefix + ARGUMENT_SEPARATOR + redirect
            );
        } else if (node.getChildrenCount() > 0) {
            for (let child of node.getChildren()) {
                this.__getAllUsage(
                    child,
                    source,
                    result,
                    prefix.length === 0 ? child.getUsageText() : prefix + ARGUMENT_SEPARATOR + child.getUsageText(),
                    restricted
                );
            }
        }
    }

    public getSmartUsage(node: CommandNode<S>, source: S): Map<CommandNode<S>, string> {
        let result = new Map<CommandNode<S>, string>();

        let optional = node.getCommand() !== null;
        for (let child of node.getChildren()) {
            let usage = this.__getSmartUsage(child, source, optional, false);
            if (usage !== null) {
                result.set(child, usage);
            }
        }

        return result;
    }

    private __getSmartUsage(node: CommandNode<S>, source: S, optional: boolean, deep: boolean): string | null {
        if (!node.canUse(source)) {
            return null;
        }

        let self = optional ? USAGE_OPTIONAL_OPEN + node.getUsageText() + USAGE_OPTIONAL_CLOSE : node.getUsageText();
        let childOptional = node.getCommand() != null;
        let open = childOptional ? USAGE_OPTIONAL_OPEN : USAGE_REQUIRED_OPEN;
        let close = childOptional ? USAGE_OPTIONAL_CLOSE : USAGE_REQUIRED_CLOSE;

        if (!deep) {
            if (node.getRedirect() != null) {
                let redirect = node.getRedirect() == this.root ? '...' : '-> ' + node.getRedirect()?.getUsageText();
                return self + ARGUMENT_SEPARATOR + redirect;
            } else {
                let children: CommandNode<S>[] = [...node.getChildren()].filter((c) => c.canUse(source));
                if (children.length == 1) {
                    let usage = this.__getSmartUsage(
                        children[0]!, // FIXME
                        source,
                        childOptional,
                        childOptional
                    );
                    if (usage !== null) {
                        return self + ARGUMENT_SEPARATOR + usage;
                    }
                } else if (children.length > 1) {
                    let childUsage = new Set<string>();
                    for (let child of children) {
                        let usage = this.__getSmartUsage(child, source, childOptional, true);
                        if (usage !== null) {
                            childUsage.add(usage);
                        }
                    }
                    if (childUsage.size === 1) {
                        let usage = childUsage.values().next().value;
                        return (
                            self +
                            ARGUMENT_SEPARATOR +
                            (childOptional ? USAGE_OPTIONAL_OPEN + usage + USAGE_OPTIONAL_CLOSE : usage)
                        );
                    } else if (childUsage.size > 1) {
                        let builder = open;
                        let count = 0;
                        for (let child of children) {
                            if (count > 0) {
                                builder += USAGE_OR;
                            }
                            builder += child.getUsageText();
                            count++;
                        }
                        if (count > 0) {
                            builder += close;
                            return self + ARGUMENT_SEPARATOR + builder;
                        }
                    }
                }
            }
        }
        return self;
    }

    public async getCompletionSuggestions(
        parse: ParseResults<S>,
        cursor = parse.getReader().getTotalLength()
    ): Promise<Suggestions> {
        let context: CommandContextBuilder<S> = parse.getContext();
        let nodeBeforeCursor: SuggestionContext<S> = context.findSuggestionContext(cursor);
        let parent: CommandNode<S> = nodeBeforeCursor.parent;
        let start = Math.min(nodeBeforeCursor.startPos, cursor);
        let fullInput = parse.getReader().getString();
        let truncatedInput = fullInput.substring(0, cursor);
        let futures = [];
        for (let node of parent.getChildren()) {
            let future = await Suggestions.empty();
            try {
                future = await node.listSuggestions(
                    context.build(truncatedInput),
                    new SuggestionsBuilder(truncatedInput, start)
                );
            } catch {
                // FIXME: We shouldn't catch all errors here.
            } finally {
                futures.push(future);
            }
        }

        return Promise.resolve(Suggestions.merge(fullInput, futures)!);
    }

    public getRoot(): RootCommandNode<S> {
        return this.root;
    }

    public getPath(target: CommandNode<S>): string[] {
        let nodes: Array<Array<CommandNode<S>>> = [];
        this.addPaths(this.root, nodes, []);
        for (let list of nodes) {
            if (list[list.length - 1] === target) {
                let result = [];
                for (let node of list) {
                    if (node !== this.root) {
                        result.push(node.getName());
                    }
                }
                return result;
            }
        }
        return [];
    }

    public findNode(path: string[]): CommandNode<S> | null {
        let node: CommandNode<S> | undefined = this.root;
        for (let name of path) {
            node = node.getChild(name);
            if (!node) return null;
        }
        return node;
    }

    public findAmbiguities(consumer: AmbiguityConsumer<S>, context: any) {
        this.root.findAmbiguities(consumer, context);
    }

    private addPaths(node: CommandNode<S>, result: Array<Array<CommandNode<S>>>, parents: Array<CommandNode<S>>): void {
        let current: Array<CommandNode<S>> = [];
        current.push(...parents);
        current.push(node);
        result.push(current);
        for (let child of node.getChildren()) this.addPaths(child, result, current);
    }
}
