# MOTD

Renders the server list's MOTD from a template: colors, gradients, frames that take turns, and
placeholders such as `{server:online}`. It can also set the second name below the MOTD and the
player counts the list shows. The MOTD shows in Bedrock's server list and LAN view, through the
query protocol and on Java Edition's multiplayer screen. Bedrock clients get it without its colors,
as [Colors](#colors) explains.

## Installing it

From the server console, install the standard placeholders addon first, since it provides the
`server` and `world` tokens a template uses, then the MOTD addon:

```text
addon install standard-placeholders
addon install motd
```

It needs JSPrismarine <!-- fact:addons.motd.minServer -->0.27.0<!-- /fact --> or newer. The pack
also loads on Bedrock Dedicated Server, where `/motd` says the addon needs JSPrismarine, since only
JSPrismarine lets a script change the server list.

## Templates

A template is a shorthand string, such as `&bMy server &7- {server:online} online`, or a tree in
the shape of Bedrock's rawtext, the format `/tellraw` takes, with placeholders, conditions,
animations and gradients as its nodes. [The standard placeholders addon](../standard-placeholders/README.md)
lists the tokens, and [the JSPrismarine script module](../../docs/guide/jsprismarine-module.md#render-a-template)
the node kinds. `&` color codes in shorthand become `§`. On a server with several levels, the level
players join in renders the templates, so a `{world:...}` token reads that level.

The server list is for nobody in particular, so a `{player:...}` token stays as written. A `;` in
what a template renders becomes `:`, since the Bedrock ping separates its fields with `;`.

## Commands

Every command is for operators. A template with spaces goes in quotes, as any command argument
does.

| Command                 | What it does                                                          |
| ----------------------- | --------------------------------------------------------------------- |
| `/motd show`            | Prints what the server list shows now, and the MOTD template.         |
| `/motd set "<template>"` | Sets the MOTD template. |
| `/motd temp set "<text>"` | Shows another MOTD for now, such as for emergency maintenance. |
| `/motd temp clear` | Removes the temporary MOTD. |
| `/motd enable` | Shows what the config file sets. |
| `/motd disable` | Gives the whole server list back to the server, with `config.json`'s `motd` and the real player counts. |

The temporary MOTD takes placeholders and colors too, and keeps what they gave when it was set. It
shows over the config file's MOTD in every level, also while the addon is disabled. Nothing writes
it to a file. It stays through a `/reload`, and a restart ends it.

## The config file

Everything the addon shows lives in `addons/motd.config.json`, beside the addon's folder.
`/motd set` writes the `motd` field, `/motd enable` and `/motd disable` write `enabled`, and an
edit in an editor applies without a reload:

```json
{
    "enabled": true,
    "interval": 20,
    "rotation": "interval",
    "order": "in-order",
    "frameInterval": 60,
    "motd": ["&bMy server &7- {server:online} online", "&eNow with minigames!"],
    "levelName": "Lobby",
    "onlinePlayers": "{server:online}",
    "maxPlayers": 100
}
```

| Field           | What it holds                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| `enabled` | Whether the addon changes the server list. `/motd disable` turns it off. |
| `motd`          | The MOTD: a template, or a list of templates that take turns. |
| `rotation` | What moves a `motd` list on: <!-- fact:addons.motd.rotations -->`interval` or `refresh`<!-- /fact -->, <!-- fact:addons.motd.rotation -->`interval`<!-- /fact --> when left out. |
| `order` | Which template of a list comes next: <!-- fact:addons.motd.orders -->`in-order` or `random`<!-- /fact -->, <!-- fact:addons.motd.order -->`in-order`<!-- /fact --> when left out. |
| `levelName`     | The second name, which a Bedrock client shows below the MOTD for a server on its LAN. A template or a list, which always moves on the interval. |
| `onlinePlayers` | The online count to show: a whole number, which may be negative, or a template that renders to one, such as `{server:online}`.                 |
| `maxPlayers`    | The player limit to show, the same way. The server still turns players away at `config.json`'s `max-players`.    |
| `interval`      | The ticks between two renders, <!-- fact:addons.motd.interval -->20<!-- /fact --> when left out.                  |
| `frameInterval` | The ticks each template of a list shows for on the interval, <!-- fact:addons.motd.frameInterval -->60<!-- /fact --> when left out. |

A field left out leaves the server's own value. A template with an animation renders again when
its frame changes, whatever the interval. A count template that renders to something other than a
whole number keeps the server's own count, and the console says so once. A field of the wrong
shape is left out and named on the console, and the rest of the file still applies.

A client asks for the server list entry when it opens the list and every few seconds after, so a
frame shorter than that may not be seen.

Every change goes when the addon's scripts stop, as on `/reload`, and the list shows the
server's own values again.

### Taking turns

With `"rotation": "interval"`, everyone sees the same template, and the next one shows after
`frameInterval` ticks. With `"rotation": "refresh"`, each client gets another template every time it
asks for the server list entry, whatever the time in between. A Bedrock client also asks on its own
while the list is open, and each of those counts as a refresh.

`"order": "random"` never shows the same template twice in a row, to everyone on the interval or to
one client on a refresh.

The server tells clients apart by IP address, so players behind one address share their place in
the list. It remembers a fixed number of addresses for each way a client can ask. When a new one
needs room, the address that asked longest ago starts over. A flood of pings therefore cannot fill
the server's memory.

## Colors

Java Edition's multiplayer screen and query tools get the colors of a template. Bedrock clients do
not: Bedrock draws its server list with Ore UI, which does not support color codes and does not take
them out either, so `&dWelcome` would show as the text `&dWelcome`. The server takes the codes out of
the MOTD and the second name for Bedrock clients, including those in `config.json`'s `motd`. An `&`
right before a lowercase letter or digit that names a code reads as one there, so write `Rock & roll`
rather than `Rock&roll`.
