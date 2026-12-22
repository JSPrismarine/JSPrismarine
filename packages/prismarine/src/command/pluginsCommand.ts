/**
 * `/plugins`, Bukkit's list of the extensions a server runs, with its `/pl` alias. Like Bukkit and
 * Paper, everyone may run it: the default `permissions.json` grants its node to every player.
 *
 * It prints Paper's layout, a count and then one heading per kind of extension, so a new kind
 * registered on {@link Server.getPlugins} shows up under its own heading.
 */
import type { CommandRegistry, CommandSource } from '@jsprismarine/commands';
import { command, lit, source } from '@jsprismarine/commands';
import type { TextComponent } from '@jsprismarine/text/component';

import type Server from '../Server';
import type { PluginGroup, ServerPlugin } from '../plugins/PluginRegistry';

/** The node that gates `/plugins`, Bukkit's `bukkit.command.plugins` in this server's namespace. */
export const PLUGINS_COMMAND_PERMISSION = 'jsprismarine.command.plugins';

/** One name, green while it runs and red when it does not, as Bukkit colors it. */
const pluginName = ({ name, enabled }: ServerPlugin): TextComponent => ({
    text: name,
    color: enabled ? 'green' : 'red',
    hover_event: { action: 'show_text', value: { text: enabled ? 'Enabled plugin' : 'Disabled plugin' } }
});

/** How many extensions the groups hold together. */
const countOf = (groups: readonly PluginGroup[]): number =>
    groups.reduce((total, { plugins }) => total + plugins.length, 0);

/** A comma-separated list of plugin names. */
const pluginList = (plugins: readonly ServerPlugin[]): TextComponent => {
    const extra: TextComponent[] = [{ text: ' - ' }];
    plugins.forEach((plugin, index) => {
        if (index > 0) extra.push({ text: ', ', color: 'white' });
        extra.push(pluginName(plugin));
    });
    return { text: '', extra };
};

/**
 * The lines `/plugins` prints: `Server Plugins (n):`, then each kind's heading and a line of
 * its names.
 */
export const describePlugins = (groups: readonly PluginGroup[]): TextComponent[] => [
    { text: `Server Plugins (${countOf(groups)}):` },
    ...groups.flatMap(({ label, plugins }) => [{ text: `${label}:`, color: 'gold' as const }, pluginList(plugins)])
];

/**
 * Registers `/plugins` into the registry the server dispatches.
 * @param server - The server whose extensions it lists, read when the command runs.
 */
export const registerPluginsCommand = (registry: CommandRegistry<CommandSource>, server: Server): void => {
    registry.register(
        lit('plugins').executes(
            command((context) => {
                const current = source(context);
                const groups = server.getPlugins().groups();
                for (const line of describePlugins(groups)) current.sendRichFeedback(line);
                // Brigadier's result is the number of extensions, so `execute store` can count them.
                return countOf(groups);
            })
        ),
        { description: 'Lists the plugins and addons running on the server.', aliases: ['pl'] }
    );
};
