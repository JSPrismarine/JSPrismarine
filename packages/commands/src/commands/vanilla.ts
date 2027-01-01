/**
 * The vanilla command set as data-driven definitions over the Brigadier port.
 *
 * `registerVanillaCommands` builds one registry holding the 46 command names
 * Java and Bedrock share, the Java-only ones the datapack runtime needs -
 * `/data`, `/item`, `/attribute`, `/random`, `/return`, `/tick`, `/fillbiome` and `/worldborder` - and the
 * Bedrock-only ones a Bedrock operator reaches for. Every command's body is
 * one or more calls into the injected `CommandHost`, so the package holds no
 * world state.
 */
import type { CommandPermissionLevel } from '@jsprismarine/minecraft';

import { bedrockCommand } from '../bedrockTable';
import type { CommandSource } from '../host';
import type { SelectorDialect } from '../selector';
import { CommandRegistry } from '../tree';
import { registerBedrockCommands } from './bedrock';
import { rebuildFromBedrockCommandData } from './bedrockSchema';
import { registerDataCommands } from './data';
import { registerEntityCommands } from './entities';
import { registerExecute, storeCommandResults } from './execute';
import { extendWithJavaCommandData, javaCommandPermissionLevel } from './javaSchema';
import { registerServerCommands } from './server';
import { registerWorldCommands } from './world';
import { customGameruleArgument } from './world';
import { registerWorldBorder } from './worldBorder';

/**
 * The 46 command names Java 26.3 and Bedrock 1.26.50 both have, from the
 * research note's comparison of Mojang's two command sets.
 */
export const SHARED_COMMAND_NAMES: readonly string[] = [
    'clear',
    'clone',
    'damage',
    'deop',
    'difficulty',
    'effect',
    'enchant',
    'execute',
    'fill',
    'function',
    'gamemode',
    'gamerule',
    'give',
    'help',
    'kick',
    'kill',
    'list',
    'locate',
    'loot',
    'me',
    'op',
    'particle',
    'place',
    'playsound',
    'recipe',
    'reload',
    'ride',
    'say',
    'schedule',
    'scoreboard',
    'setblock',
    'setworldspawn',
    'spawnpoint',
    'spreadplayers',
    'stop',
    'stopsound',
    'summon',
    'tag',
    'teleport',
    'tell',
    'tellraw',
    'time',
    'title',
    'transfer',
    'weather',
    'xp'
];

/**
 * The Java-only commands this package implements because the datapack
 * runtime cannot work without them. Bedrock has no parameter type for most of
 * their arguments, so the flattener degrades those to a string and says so.
 */
export const JAVA_ONLY_COMMAND_NAMES: readonly string[] = [
    'attribute',
    'data',
    'fillbiome',
    'item',
    'random',
    'return',
    'tick',
    'worldborder'
];

/**
 * The Bedrock commands Java has no counterpart for that this package
 * implements, from Bedrock's other 38.
 *
 * Four are older spellings of something Java says differently and run the same
 * host verbs as the Java form; the rest are Bedrock's own. See
 * {@link registerBedrockCommands} for why these and not the other 28.
 */
export const BEDROCK_ONLY_COMMAND_NAMES: readonly string[] = [
    'aimassist',
    'allowlist',
    'camerashake',
    'clearspawnpoint',
    'daylock',
    'event',
    'fog',
    'playanimation',
    'replaceitem',
    'testfor',
    'testforblock',
    'testforblocks',
    'tickingarea',
    'titleraw'
];

/**
 * The level a command needs in one edition's tree, as that edition's published data records it:
 * the pinned Bedrock table's level for a Bedrock command, and the level Java's command report asks
 * for a vanilla Java command, on this server's scale. A command that is not the edition's own, such
 * as this server's `/debug` in the Java tree, has no published level.
 *
 * @param dialect - The edition whose tree the command is in.
 * @param name - The command's name.
 * @returns The level, or undefined to keep the level the command registers with.
 */
export const publishedPermissionLevel = (
    dialect: SelectorDialect,
    name: string
): CommandPermissionLevel | undefined => {
    if (dialect === 'bedrock') return bedrockCommand(name)?.permissionLevel;
    return SHARED_COMMAND_NAMES.includes(name) || JAVA_ONLY_COMMAND_NAMES.includes(name)
        ? javaCommandPermissionLevel(name)
        : undefined;
};

/** Registers the hand-written commands, the ones whose executors call the host. */
const registerHandlers = (registry: CommandRegistry<CommandSource>): void => {
    registerExecute(registry);
    registerEntityCommands(registry);
    registerWorldCommands(registry);
    registerWorldBorder(registry);
    registerDataCommands(registry);
    registerServerCommands(registry);
    registerBedrockCommands(registry);
};

/**
 * Builds one edition's command set.
 *
 * Java's is the hand-written tree without the Bedrock-only commands, with the signatures Mojang's
 * report publishes merged in. Bedrock's is the overloads Mojang's Bedrock metadata publishes, for
 * the commands without Java-only ones. Each data route runs the hand-written form it matches. A
 * command line runs against the tree of the dialect it is written in, so `execute … run` stays in
 * that tree.
 *
 * The dispatcher's `ResultConsumer` is wired to the `execute store` sinks, so
 * `execute store result score ... run ...` captures what the last command
 * returned.
 *
 * @param dialect - The edition whose commands to build.
 * @param registry - The registry to fill; by default a new one whose commands need the levels
 *   {@link publishedPermissionLevel} gives.
 * @returns The registry, ready to dispatch and, for Bedrock, to flatten into a packet.
 */
export const registerVanillaCommands = (
    dialect: SelectorDialect,
    registry: CommandRegistry<CommandSource> = new CommandRegistry<CommandSource>({
        permissionLevelOf: (name) => publishedPermissionLevel(dialect, name)
    })
): CommandRegistry<CommandSource> => {
    registry.setDefaultAuthority((_name, source, required) => source.permissionLevel >= required);
    const leftOut = dialect === 'java' ? BEDROCK_ONLY_COMMAND_NAMES : JAVA_ONLY_COMMAND_NAMES;
    for (const name of leftOut) registry.exclude(name);
    registerHandlers(registry);
    // Each edition's published data owns its syntax. Java's signatures join the hand-written
    // nodes; Bedrock's overloads replace them, since a Bedrock client is sent exactly those.
    if (dialect === 'java') extendWithJavaCommandData(registry, [...SHARED_COMMAND_NAMES, ...JAVA_ONLY_COMMAND_NAMES]);
    else {
        rebuildFromBedrockCommandData(registry, registry.getNames());
        // Bedrock's rebuild replaces `/gamerule`'s hand-written children with routes whose rule
        // values are literals from Mojang's metadata. A custom addon gamerule name is not
        // enumerated, so re-attach the catch-all read/write branch the rebuild replaced. The
        // enumerated rule literals are tried before the argument, so known rules keep their
        // dedicated branches.
        const gamerule = registry.getRoot().getChild('gamerule');
        if (gamerule !== undefined) {
            // The rebuild replaced /gamerule's hand-written children with routes whose rule value
            // is the `rule` argument from Mojang's metadata. That argument has no hand-written
            // executor, so it swallows every custom addon gamerule name (such as
            // `inventorylock:locked`) without running anything, which makes reading a custom rule
            // fail with "Unknown command". Drop it so unmatched names fall through to the
            // catch-all `name` argument below. Known rule literals are tried first and keep their
            // dedicated branches, and publishing the `rule` overload is unchanged.
            const ruleChild = [...gamerule.getChildren()].find((node) => node.getNodeType() === 'argument');
            if (ruleChild !== undefined) gamerule.removeChild(ruleChild.getName());
            gamerule.addChild(customGameruleArgument());
        }
    }
    storeCommandResults(registry.getDispatcher());
    return registry;
};
