---
title: The JSPrismarine script module
description: Use JSPrismarine-only features from a behavior pack script and keep the pack running on Bedrock Dedicated Server.
group: Documents
category: Guides
---

# The JSPrismarine script module

A behavior pack script can import `@jsprismarine/server` to reach what only JSPrismarine offers.
The same pack still loads on Bedrock Dedicated Server (BDS), as long as it detects the module and
falls back when the module is missing. This page shows that pattern and lists what the module
holds today.

## Detect the module and fall back

Leave `@jsprismarine/server` out of `manifest.json`, and load it with `import()` inside `try`:

```js
import { world } from '@minecraft/server';

/** The JSPrismarine module, or undefined on a server without it. */
const loadJsprismarine = async () => {
    try {
        return await import('@jsprismarine/server');
    } catch {
        return undefined;
    }
};

world.afterEvents.worldLoad.subscribe(async () => {
    const jsp = await loadJsprismarine();
    if (jsp === undefined) {
        world.sendMessage('Running on Bedrock Dedicated Server');
        return;
    }
    const { name, version, minecraftVersion } = jsp.jsprismarine;
    world.sendMessage(`Running on ${name} ${version}, for Minecraft ${minecraftVersion}`);
});
```

On BDS the import rejects with
`ReferenceError: Module [@jsprismarine/server] is unrecognized. If this is a Native module, did you remember to add it to your manifest.json?`,
the `catch` returns `undefined`, and the pack goes on without it. On JSPrismarine the import
resolves to the module.

Each part of the pattern matters on BDS:

- **No manifest entry.** BDS refuses to load a pack that declares a module it does not know, even
  with `"optional": true`. The whole pack fails, and only the content log says why.
- **`import()`, not a static `import`.** BDS rejects a static import of the module too, and the
  file that holds it fails to load. When that file is the pack's entry, none of the pack's scripts
  run. JSPrismarine resolves both forms, because a module whose name starts with `@jsprismarine/`
  needs no manifest entry there.
- **Inside `try`, or with `.catch()`.** A rejection nobody handles ends the callback that awaited
  it.

Every `@minecraft/` module still needs its manifest entry on JSPrismarine, as on BDS. An import of
any other `@jsprismarine/` name rejects with the same message BDS gives.

## What the module holds

Every export is frozen. `jsprismarine` holds plain values that stay the same while the server
runs. `performance`, `getPing`, `bossBars`, `playerList` and `serverList` reach the running
server: each property of `performance` and `serverList` reads the server when the script reads
it, so a script that wants the numbers for the current tick reads them again.

A member that changes the server, such as `bossBars.show`, `config.write`, `permissions.grant`,
`levels.create` or `playerStore.set`, throws a `ReferenceError` in restricted execution: in a
before-event callback or a custom command's callback, as a `@minecraft/server` write does there.
Reads work anywhere. Call the change from `system.run` instead.

<!-- fact:scripting.jspModule.table -->
| Member                                                   | Type                     | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jsprismarine`                                           | object                   | The server the pack runs on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `jsprismarine.name`                                      | `"JSPrismarine"`         | The server software, always `JSPrismarine`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `jsprismarine.version`                                   | string                   | The JSPrismarine version, such as `0.22.0`, without a leading `v`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `jsprismarine.minecraftVersion`                          | string                   | The newest Minecraft Bedrock release the server speaks, the one it advertises.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `jsprismarine.protocolVersion`                           | number                   | The Bedrock network protocol version of `minecraftVersion`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `jsprismarine.maxPlayers`                                | number                   | How many players may be online at once, the server's `max-players` setting.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `performance`                                            | object                   | How fast the server ticks and how much memory its JavaScript heap holds. Each property reads the server when the script reads it.                                                                                                                                                                                                                                                                                                                                                                                                               |
| `performance.tps`                                        | number                   | Ticks per second over the last second. The server aims for 20, and runs above it while it catches up.                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `performance.tpsAverages`                                | `readonly number[]`      | Ticks per second averaged over the windows `/tps` reports, shortest first.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `performance.lastTickMs`                                 | number                   | How long the last tick's work took, in milliseconds, without the wait before the next tick. Zero before the first tick.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `performance.averageTickMs`                              | number                   | How long a tick's work has taken lately, in milliseconds, as a moving average over the recent ticks. Zero before the first tick.                                                                                                                                                                                                                                                                                                                                                                                                                |
| `performance.heapUsedBytes`                              | number                   | The bytes the server's JavaScript heap holds now, garbage not yet collected included. Buffers and native memory outside the heap are not counted.                                                                                                                                                                                                                                                                                                                                                                                               |
| `performance.heapAllocatedBytes`                         | number                   | The bytes the runtime has reserved for the heap, which `heapUsedBytes` fills.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `performance.heapLimitBytes`                             | number                   | The most bytes the heap may grow to before the runtime runs out of memory, which `--max-old-space-size` sets on Node.js.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `getPing(player)`                                        | function                 | The player's round trip time in milliseconds, or `undefined` while their connection has no sample, after they leave, or when their transport measures none.                                                                                                                                                                                                                                                                                                                                                                                     |
| `bossBars`                                               | object                   | Boss bars on one player's screen. A bar belongs to the pack that showed it and goes away when the player leaves or the pack's scripts stop, as on `/reload`.                                                                                                                                                                                                                                                                                                                                                                                    |
| `bossBars.show(player, options)`                         | function                 | Shows a boss bar to one player, alongside every bar already on their screen. A bar for a player who left is never valid.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `playerList`                                             | object                   | The player list every client shows, in the pause menu. A name a pack sets there reverts when the pack's scripts stop, as on `/reload`. Chat and the name above the head keep the login name.                                                                                                                                                                                                                                                                                                                                                    |
| `playerList.setDisplayName(player, name)`                | function                 | Changes the name every client, and every later joiner, shows for the player in its player list, and nothing else. Throws for an empty name. Does nothing for a player who left.                                                                                                                                                                                                                                                                                                                                                                 |
| `playerList.reset(player)`                               | function                 | Gives the player's entry its login name back, at once rather than when the scripts stop.                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `gameRules`                                              | object                   | Custom gamerules the pack registers for this world. A gamerule is per world: each level keeps its own value, and a value persists with the level. Register a rule before reading or writing it. Vanilla `@minecraft/server` gamerules are not registered here.                                                                                                                                                                                                                                                                                  |
| `gameRules.registerBoolean(name, defaultValue)`          | function                 | Registers a boolean gamerule. Does nothing when the rule is already registered with the same type and default. Throws when the name is already registered with a different definition.                                                                                                                                                                                                                                                                                                                                                          |
| `gameRules.registerInteger(name, defaultValue, options)` | function                 | Registers an integer gamerule. Does nothing when the rule is already registered with the same type and default. `min` and `max` clamp writes when given. Throws when the name is already registered with a different definition, or the bounds are invalid.                                                                                                                                                                                                                                                                                     |
| `gameRules.get(name)`                                    | function                 | The rule's value in this world, or its default when it was never set. Throws when the rule is not registered.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `gameRules.set(name, value)`                             | function                 | Sets the rule's value in this world. An integer is truncated and clamped to the rule's bounds. Throws when the rule is not registered or the value is the wrong type.                                                                                                                                                                                                                                                                                                                                                                           |
| `gameRules.isRegistered(name)`                           | function                 | Whether a custom gamerule with this name is registered.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `serverList`                                             | object                   | What a server list shows of the server, over every way a client asks: Bedrock's server list and LAN, the query protocol and Java Edition's multiplayer screen. Each property reads what the list shows now. A change belongs to the pack that made it and goes when the pack's scripts stop, as on `/reload`; where two packs change one property, the one that changed it last shows.                                                                                                                                                          |
| `serverList.motd`                                        | string                   | The MOTD, the server's first line, or the first MOTD of a rotation. `config.json`'s `motd` until a pack changes it. `§` format codes color it on Java Edition; a Bedrock client gets it without them, since its server list shows the codes as text.                                                                                                                                                                                                                                                                                            |
| `serverList.levelName`                                   | string                   | The second name, which a Bedrock client shows below the MOTD for a server on its LAN. `JSPrismarine` until a pack changes it.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `serverList.onlinePlayers`                               | number                   | How many players the list says are online. The players connected over every transport until a pack changes it.                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `serverList.maxPlayers`                                  | number                   | The player limit the list shows. `max-players` until a pack changes it. A change shows in the list only: the server still turns a player away at `max-players`.                                                                                                                                                                                                                                                                                                                                                                                 |
| `serverList.pinnedMotd`                                  | `string \| undefined`    | The MOTD `pinMotd` shows, or `undefined` while none is pinned.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `serverList.icon`                                        | `string \| undefined`    | The icon, as a `data:image/png;base64,` URL, or `undefined` while there is none. The data folder's `server-icon.png` until a pack changes it. Only Java Edition's multiplayer screen shows it.                                                                                                                                                                                                                                                                                                                                                  |
| `serverList.update(options)`                             | function                 | Changes what the server list shows. A property the options leave out keeps the value the pack gave it before, or the server's own. Throws a `TypeError` for a MOTD or second name with a `;`, which the Bedrock ping cannot carry, for a rotation with no MOTD or an unknown order, for a count that is not a whole number from -2147483648 to 2147483647, and for an icon that is not a 64 by 64 picture.                                                                                                                                      |
| `serverList.reset()`                                     | function                 | Takes back every change the pack made, at once rather than when its scripts stop, so the list shows another pack's change or the server's own values again.                                                                                                                                                                                                                                                                                                                                                                                     |
| `serverList.pinMotd(motd)`                               | function                 | Shows a MOTD over every pack's, in every level, whichever pack changes the list later, such as for maintenance. It stays when the pack's scripts stop, as on `/reload`, until a pack takes it out or the server stops. Throws a `TypeError` for a MOTD that is not a string or holds a `;`.                                                                                                                                                                                                                                                     |
| `serverList.unpinMotd()`                                 | function                 | Takes the pinned MOTD out, whichever pack or level pinned it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `config`                                                 | object                   | The pack's config file: `<folder>.config.json` beside the pack's folder, which for an addon installed as `addons/<name>/` is `addons/<name>.config.json`. The owner edits it and the pack reads it. The server parses it; the pack checks the shape itself.                                                                                                                                                                                                                                                                                     |
| `config.value`                                           | `unknown`                | The parsed JSON of the file, as a new frozen value each read, or `undefined` while there is no file. A file that fails to parse keeps the last value, and the content log says so once.                                                                                                                                                                                                                                                                                                                                                         |
| `config.afterEvents`                                     | `AddonConfigEvents`      | What the file does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `config.write(value)`                                    | function                 | Rewrites the file with the value as JSON, so the pack's commands and the owner's editor change the same thing. `change` fires for it as for an edit. Throws a `TypeError` for a value JSON cannot carry.                                                                                                                                                                                                                                                                                                                                        |
| `permissions`                                            | object                   | The groups, nodes and meta of `permissions.json`, resolved as the server resolves them for a command. A write persists to the file as `/perms` would, and `afterEvents.permissionsChange` fires after any write, from a script, `/perms`, `/op` or an edit of the file.                                                                                                                                                                                                                                                                         |
| `permissions.afterEvents`                                | `PermissionsAfterEvents` | The events the permission files raise.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `permissions.has(player, node)`                          | function                 | Whether the player holds the node after resolution: their own nodes, then their groups heaviest first and each group's parents, where a specific node beats a wildcard and a negation wins a tie. An operator holds every node.                                                                                                                                                                                                                                                                                                                 |
| `permissions.groupsOf(player)`                           | function                 | The groups the player holds directly, heaviest first, `default` and an operator's `operator` included.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `permissions.primaryGroupOf(player)`                     | function                 | The heaviest group the player holds directly, or `default`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `permissions.metaOf(player, key)`                        | function                 | The resolved value of a meta key such as `prefix`, `suffix` or `level`: the player's own, then their groups' in resolution order. `undefined` when nothing sets it.                                                                                                                                                                                                                                                                                                                                                                             |
| `permissions.grant(player, node, expires)`               | function                 | Adds a node to the player. Throws a `RangeError` for a node not spelled as `scope.name`, `scope.*` or `*` with at most one leading `-`, or for an expiry that is not an ISO 8601 instant with a time zone in the future.                                                                                                                                                                                                                                                                                                                        |
| `permissions.revoke(player, node)`                       | function                 | Removes a node from the player. Does nothing when they do not have it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `permissions.grantToGroup(group, node, expires)`         | function                 | Adds a node to the group named. Throws as `grant` does for the node and the expiry, and an `Error` for a group the file does not have.                                                                                                                                                                                                                                                                                                                                                                                                          |
| `permissions.revokeFromGroup(group, node)`               | function                 | Removes a node from the group named. Does nothing when it does not have it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `permissions.addToGroup(player, group, expires)`         | function                 | Adds a player to a group, until `expires` when one is given. Throws an `Error` for a group the file does not have.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `permissions.removeFromGroup(player, group)`             | function                 | Removes a player from a group. Does nothing when they are not in it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `levels`                                                 | object                   | The server's levels, each a world of its own with its dimensions, players' records and scripts. A level is named by its name, unique among the attached ones, or by its UUID. The pack's scripts run in one level; a pack that every level loads runs once in each.                                                                                                                                                                                                                                                                             |
| `levels.current`                                         | `LevelInfo`              | The level the pack's scripts run in.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `levels.list()`                                          | function                 | Every level the server knows: the attached ones first, then the detached ones `levels.json` keeps.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `levels.levelOf(player)`                                 | function                 | The level the player is in. Throws a `TypeError` for a player who left.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `levels.arrivalOf(player)`                               | function                 | How the player came to be in the level they are in: by logging in there, or by a move from another level. A login and an arrival both reach the level's scripts as `playerSpawn` with `initialSpawn` set, so this tells them apart. Throws a `TypeError` for a player who left.                                                                                                                                                                                                                                                                 |
| `levels.transfer(player, level, options)`                | function                 | Moves the player to an attached level: to where they last were there, to the place `location` names, or to its spawn when they have never been in it or `toSpawn` is set. In the level they are already in they go to its spawn, or to `location`, and keep what they carry. Otherwise they leave their record behind and pick up the level's, except the parts a `player-data-groups` group shares. Resolves to whether the move landed. Rejects for a level that is not attached and a dimension it lacks.                                    |
| `levels.sharedParts(level, other)`                       | function                 | The parts of a player's record the two levels share through a `player-data-groups` group, such as `inventory` and `armor`, which a player moving between them takes along. Empty for levels in no group together. Throws an `Error` for a level the server does not know.                                                                                                                                                                                                                                                                       |
| `levels.create(name, options)`                           | function                 | Creates a level, records it in `levels.json` and attaches it. Rejects for a name that is taken or not 1 to 64 letters, digits, `_` or `-`.                                                                                                                                                                                                                                                                                                                                                                                                      |
| `levels.attach(level)`                                   | function                 | Attaches a detached level `levels.json` records, so players can go there again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `levels.detach(level)`                                   | function                 | Saves a level, moves its players to the entry level and detaches it. Its files stay. Rejects for the entry level and a level `config.json` names. Detaching the pack's own level stops its scripts there, so the promise never settles.                                                                                                                                                                                                                                                                                                         |
| `levels.delete(level)`                                   | function                 | Deletes a level `levels.json` records, and its folder under `worlds/`. An attached level first detaches as `detach` detaches it. Rejects for the entry level, a level `config.json` names, a folder outside `worlds/` or one another level keeps its files in, and a folder that fails to delete, which leaves the level detached so a second call finishes. Deleting the pack's own level stops its scripts there, so the promise never settles.                                                                                               |
| `events`                                                 | object                   | The order before-event callbacks run in across packs. Bedrock runs them in the order they subscribed; a callback given a priority runs with the others of its priority, lower priorities first, so a protection pack at `highest` decides after the packs at `normal`. Every callback sees the `cancel` and the values the ones before it set. A callback's priority ends when it is unsubscribed or the pack's scripts stop, as on `/reload`. After-events have no priority: they fire only for what happened, so their order changes nothing. |
| `events.setPriority(signal, callback, priority)`         | function                 | Gives a callback the pack subscribed to a before-event signal, such as `world.beforeEvents.playerBreakBlock`, a priority. Every subscription of that callback to that signal gets it. A `monitor` callback runs last and sees the outcome but cannot change it: the server puts back `cancel` and every value it set once it returns. Throws a `TypeError` for an after-event signal, a callback the pack has not subscribed to the signal, or a priority the module does not name.                                                             |
| `players`                                                | object                   | Who a player is beyond the entity id of one login, which changes each time they join: the account, the client and the connection. `key` is the id that stays the same.                                                                                                                                                                                                                                                                                                                                                                          |
| `players.identity(player)`                               | function                 | The account, client and connection of an online player. Throws a `TypeError` for a player who left.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `players.setInventoryLocked(player, locked)`             | function                 | Locks an online player's inventory, or unlocks it: while locked, the player cannot move, drop, swap or craft with anything they hold, and the server shows their client its slots again when they try. They can still use what is in their hand, and commands and scripts can still change the inventory. It stays locked while any pack locks it, until the player leaves the level or the pack's scripts stop. Throws a `TypeError` for a `locked` that is not a boolean, and does nothing for a player who left.                             |
| `players.find(player)`                                   | function                 | A player who joined the server, online or not, by their key, name, XUID or UUID. A name is matched without regard to case; when several accounts joined under it, the one that joined last answers. `undefined` for a player the server does not know, or one whose last join is older than the server's user cache keeps.                                                                                                                                                                                                                      |
| `playerStore`                                            | object                   | JSON entries the pack keeps about a player, the same in every level and saved with the server. Each pack has its own entries, filed by its header UUID, and a linked account reads and writes those of the account it plays as. The player must be online.                                                                                                                                                                                                                                                                                      |
| `playerStore.get(player, key)`                           | function                 | The value under the key, as a new frozen copy each read, or `undefined` when the pack keeps none. Throws a `TypeError` for a player who left or a key that is not a non-empty string.                                                                                                                                                                                                                                                                                                                                                           |
| `playerStore.set(player, key, value)`                    | function                 | Keeps the value under the key, replacing what was there. Throws a `TypeError` naming the path to a part of the value JSON cannot carry, and a `RangeError` when the entry, or the pack's entries for the player together, would pass the server's limits; nothing is written then.                                                                                                                                                                                                                                                              |
| `playerStore.delete(player, key)`                        | function                 | Removes the entry under the key. Answers whether there was one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `playerStore.keys(player)`                               | function                 | The keys of the pack's entries for the player, in no fixed order.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `text`                                                   | object                   | Chat in Java Edition's text components, which a player can click and point at. A Java player gets the component whole. A Bedrock player gets its words, translations, nearest colors, bold, italic and obfuscated, and nothing to click, so write a text that reads right without its clicks.                                                                                                                                                                                                                                                   |
| `text.send(player, component)`                           | function                 | Sends a line of chat to one player. Throws a `TypeError` naming the path to a field that is missing, unknown or not one a Java client accepts, such as a link that is not `http` or `https`; nothing is sent then. Does nothing for a player who left.                                                                                                                                                                                                                                                                                          |
| `text.broadcast(component)`                              | function                 | Sends a line of chat to every player in the pack's level, as `world.sendMessage` does. Throws as `send` does.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `text.toBedrock(component)`                              | function                 | The component as a `RawMessage`, for `sendMessage` and the other members of `@minecraft/server` that take one. Translations stay translations. Clicks, hovers, fallbacks, underline and strikethrough are lost, and a hex color becomes the nearest `§` code. Throws as `send` does.                                                                                                                                                                                                                                                            |
| `text.fromBedrock(message)`                              | function                 | A string with `§` codes or a `RawMessage` as a component. The codes mean what they mean on Bedrock, where a format lasts past a color and `§m` and `§n` are colors. A score or a selector shows nothing.                                                                                                                                                                                                                                                                                                                                        |
| `text.parse(json)`                                       | function                 | Parses a JSON string as a text component and validates it, throwing a `TypeError` naming the path to a field that is missing, unknown or not one a Java client accepts. Nothing is sent.                                                                                                                                                                                                                                                                                                                                                        |
| `text.literal(content)`                                  | function                 | A literal text component from a plain string.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `text.translated(key, ...args)`                          | function                 | A translated text component from a key and its placeholder arguments.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `text.styled(component, style)`                          | function                 | Applies a style to a component and to every part of its `extra`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
<!-- /fact -->

The members take and give these types, which `@jsprismarine/script-types` declares:

<!-- fact:scripting.jspModule.types -->
| Type                                            | Kind                                                             | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TextComponent`                                 | type                                                             | A text as Java Edition writes one: a bare string, literal text or a translation.                                                                                                                                                                                                                                                                                                                                                                         |
| `TextStyle`                                     | interface                                                        | How a text looks and what it answers to. The parts in `extra` inherit it.                                                                                                                                                                                                                                                                                                                                                                                |
| `TextStyle.color?`                              | string                                                           | A color name, such as `gold` or `dark_aqua`, or `#rrggbb`. The names are those of the `§0` to `§f` codes.                                                                                                                                                                                                                                                                                                                                                |
| `TextStyle.bold?`                               | boolean                                                          | Whether it is bold.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `TextStyle.italic?`                             | boolean                                                          | Whether it is italic.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `TextStyle.underlined?`                         | boolean                                                          | Whether it is underlined. Java Edition only.                                                                                                                                                                                                                                                                                                                                                                                                             |
| `TextStyle.strikethrough?`                      | boolean                                                          | Whether it is struck through. Java Edition only.                                                                                                                                                                                                                                                                                                                                                                                                         |
| `TextStyle.obfuscated?`                         | boolean                                                          | Whether its letters keep changing.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `TextStyle.insertion?`                          | string                                                           | Text a shift-click adds to the chat box. Java Edition only.                                                                                                                                                                                                                                                                                                                                                                                              |
| `TextStyle.click_event?`                        | `ClickEvent`                                                     | What a click does. Java Edition only.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `TextStyle.hover_event?`                        | `HoverEvent`                                                     | What pointing at it shows. Java Edition only.                                                                                                                                                                                                                                                                                                                                                                                                            |
| `LiteralText`                                   | type                                                             | Text shown as it is written, then the parts in `extra`.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `TranslatedText`                                | type                                                             | Text each client looks up in its own language, filled with the parts in `with`, then the parts in `extra`. A Java client that lacks the key formats `fallback`.                                                                                                                                                                                                                                                                                          |
| `ClickEvent`                                    | type                                                             | What a click does: opens an `http` or `https` page once the player agrees, runs a command as the player with the player's own permissions, puts text in the chat box, or copies text.                                                                                                                                                                                                                                                                    |
| `HoverEvent`                                    | interface                                                        | What pointing at a text shows.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `HoverEvent.action`                             | `'show_text'`                                                    | Always `show_text`.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `HoverEvent.value`                              | `TextComponent`                                                  | The text of the tooltip.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `RawMessage`                                    | interface                                                        | A `RawMessage` as `@minecraft/server` declares it, as far as `text` reads and writes one.                                                                                                                                                                                                                                                                                                                                                                |
| `RawMessage.rawtext?`                           | `RawMessage[]`                                                   | The parts shown one after another.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `RawMessage.text?`                              | string                                                           | Text, whose `§` codes color it.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `RawMessage.translate?`                         | string                                                           | A key each client looks up.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `RawMessage.with?`                              | `string[] \| RawMessage`                                         | What fills the translation's placeholders.                                                                                                                                                                                                                                                                                                                                                                                                               |
| `Player`                                        | interface                                                        | A `Player` from `@minecraft/server`. The members take only a real one; this names what they read, so the pack's own `Player` type fits.                                                                                                                                                                                                                                                                                                                  |
| `Player.id`                                     | string                                                           | The player's entity id.                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `BossBarColor`                                  | string                                                           | A boss bar's color. One of `pink`, `blue`, `red`, `green`, `yellow`, `purple`, `rebeccaPurple`, `white`.                                                                                                                                                                                                                                                                                                                                                 |
| `BossBarOptions`                                | interface                                                        | What a boss bar shows.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `BossBarOptions.text?`                          | string                                                           | The title above the bar. Empty when a bar is shown without it.                                                                                                                                                                                                                                                                                                                                                                                           |
| `BossBarOptions.progress?`                      | number                                                           | How full the bar is, from 0 to 1, clamped to that range. Full when a bar is shown without it.                                                                                                                                                                                                                                                                                                                                                            |
| `BossBarOptions.color?`                         | `BossBarColor`                                                   | The bar's color. Pink when a bar is shown without it.                                                                                                                                                                                                                                                                                                                                                                                                    |
| `BossBar`                                       | interface                                                        | A boss bar on one player's screen.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `BossBar.player`                                | `Player`                                                         | The player who sees the bar.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `BossBar.isValid`                               | boolean                                                          | Whether the bar is still there: false once it is hidden, once the player leaves and once the pack's scripts stop.                                                                                                                                                                                                                                                                                                                                        |
| `BossBar.update(options)`                       | function                                                         | Changes what the bar shows. A property the options leave out keeps its value. Does nothing to a bar that is no longer valid.                                                                                                                                                                                                                                                                                                                             |
| `BossBar.hide()`                                | function                                                         | Takes the bar off the screen for good. Does nothing to a bar that is no longer valid.                                                                                                                                                                                                                                                                                                                                                                    |
| `LevelInfo`                                     | interface                                                        | One level, as the server knew it when the pack asked.                                                                                                                                                                                                                                                                                                                                                                                                    |
| `LevelInfo.id`                                  | string                                                           | The level's UUID, which stays the same across restarts and renames.                                                                                                                                                                                                                                                                                                                                                                                      |
| `LevelInfo.name`                                | string                                                           | The level's name.                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `LevelInfo.attached`                            | boolean                                                          | Whether the level is attached, so players can be in it.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `LevelInfo.entry`                               | boolean                                                          | Whether players join the server in this level.                                                                                                                                                                                                                                                                                                                                                                                                           |
| `LevelInfo.players`                             | `readonly string[]`                                              | The names of the players in the level, empty for a detached one.                                                                                                                                                                                                                                                                                                                                                                                         |
| `LevelArrival`                                  | interface                                                        | How a player came to be in their level, as `levels.arrivalOf` answers it.                                                                                                                                                                                                                                                                                                                                                                                |
| `LevelArrival.cause`                            | `LevelArrivalCause`                                              | What brought the player into the level.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `LevelArrivalCause`                             | string                                                           | What brought a player into their level: `join` when they logged in there, `transfer` when `levels.transfer`, `/world tp`, a detach or a respawn in another level moved them there. It stays `transfer` until they log out, however many moves follow. One of `join`, `transfer`.                                                                                                                                                                         |
| `LevelTransferOptions`                          | interface                                                        | How `levels.transfer` moves a player.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `LevelTransferOptions.toSpawn?`                 | boolean                                                          | Sends the player to the level's spawn even when they were there before.                                                                                                                                                                                                                                                                                                                                                                                  |
| `LevelTransferOptions.location?`                | `{ readonly x: number; readonly y: number; readonly z: number }` | Where the player's feet go, in place of where they last were or the spawn.                                                                                                                                                                                                                                                                                                                                                                               |
| `LevelTransferOptions.dimension?`               | string                                                           | The dimension `location` is in, such as `minecraft:nether`. `minecraft:overworld` when left out.                                                                                                                                                                                                                                                                                                                                                         |
| `LevelTransferOptions.rotation?`                | `{ readonly x: number; readonly y: number }`                     | The way the player faces at `location`, pitch as `x` and yaw as `y`. As they faced before when left out.                                                                                                                                                                                                                                                                                                                                                 |
| `LevelCreateOptions`                            | interface                                                        | The world a new level gets.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `LevelCreateOptions.preset?`                    | string                                                           | The world preset, such as `minecraft:flat`. `minecraft:normal` when left out.                                                                                                                                                                                                                                                                                                                                                                            |
| `LevelCreateOptions.seed?`                      | string                                                           | The world seed, read as `config.json` reads one. A random seed when left out.                                                                                                                                                                                                                                                                                                                                                                            |
| `PlayerStoreValue`                              | type                                                             | A value `playerStore` keeps: `null`, a boolean, a finite number, a string, or an array or plain object of them.                                                                                                                                                                                                                                                                                                                                          |
| `PlayerEdition`                                 | string                                                           | The edition of Minecraft a player plays. One of `bedrock`, `java`.                                                                                                                                                                                                                                                                                                                                                                                       |
| `KnownPlayer`                                   | interface                                                        | A player who joined the server, as the server last saw them.                                                                                                                                                                                                                                                                                                                                                                                             |
| `KnownPlayer.key`                               | string                                                           | The id that stays the same from one login to the next, the one the server files a player's permissions, operator status and bans under: `xbox:` and the XUID of an Xbox Live account the server verified, `java:` and the profile UUID of a Java Edition account Mojang verified, or `offline:` and the name on an offline-mode server. `/perms`, `/op` and `/deop` take it as a target. Keep a player's own data, such as balances and stats, under it. |
| `KnownPlayer.name`                              | string                                                           | The name the player last joined with.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `KnownPlayer.xuid?`                             | string                                                           | The Xbox Live id, for a Bedrock player the server verified. Absent for any other player.                                                                                                                                                                                                                                                                                                                                                                 |
| `KnownPlayer.uuid`                              | string                                                           | The player's UUID. A Java Edition account's profile id; on an offline-mode Bedrock server the client draws one per install, so it can change.                                                                                                                                                                                                                                                                                                            |
| `KnownPlayer.edition`                           | `PlayerEdition`                                                  | The edition the player joined with.                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `PlayerIdentity`                                | interface                                                        | An online player: their account, as `KnownPlayer` gives it, and the client and connection they joined with.                                                                                                                                                                                                                                                                                                                                              |
| `PlayerIdentity.key`                            | string                                                           | The id that stays the same from one login to the next, as `KnownPlayer.key`.                                                                                                                                                                                                                                                                                                                                                                             |
| `PlayerIdentity.name`                           | string                                                           | The name the player joined with.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `PlayerIdentity.xuid?`                          | string                                                           | The Xbox Live id the login carried. Absent for a Java player and a login without one. On an offline-mode server the client chooses it, so file data under `key` instead.                                                                                                                                                                                                                                                                                 |
| `PlayerIdentity.uuid`                           | string                                                           | The player's UUID, as `KnownPlayer.uuid`.                                                                                                                                                                                                                                                                                                                                                                                                                |
| `PlayerIdentity.edition`                        | `PlayerEdition`                                                  | The edition of the player's client.                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `PlayerIdentity.protocolVersion`                | number                                                           | The network protocol version the client speaks, of the player's edition.                                                                                                                                                                                                                                                                                                                                                                                 |
| `PlayerIdentity.clientVersion?`                 | string                                                           | The game version the client reported, such as `1.26.50`. Absent when it reported none, as a Java client never does.                                                                                                                                                                                                                                                                                                                                      |
| `PlayerIdentity.deviceOs?`                      | string                                                           | The client's operating system as the Bedrock login names it, such as `WIN32`, `GOOGLE` or `IOS`. Absent for a Java player and a simulated one. `ClientSystemInfo.platformType` of `@minecraft/server` gives the coarser platform.                                                                                                                                                                                                                        |
| `PlayerIdentity.address`                        | string                                                           | The IP address the client connected from.                                                                                                                                                                                                                                                                                                                                                                                                                |
| `PlayerIdentity.port`                           | number                                                           | The port the client connected from.                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `GameRuleIntegerOptions`                        | interface                                                        | Bounds for an integer custom gamerule. A write is clamped to the bounds that are given.                                                                                                                                                                                                                                                                                                                                                                  |
| `GameRuleIntegerOptions.min?`                   | number                                                           | The smallest value the rule may have.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GameRuleIntegerOptions.max?`                   | number                                                           | The largest value the rule may have.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `ServerListOptions`                             | interface                                                        | What `serverList.update` changes. A property left out keeps its value.                                                                                                                                                                                                                                                                                                                                                                                   |
| `ServerListOptions.motd?`                       | `string \| ServerListRotation`                                   | The MOTD, without a `;`, or several that take turns as a client refreshes its list.                                                                                                                                                                                                                                                                                                                                                                      |
| `ServerListOptions.levelName?`                  | string                                                           | The second name, without a `;`.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `ServerListOptions.onlinePlayers?`              | number                                                           | The online count to show, a whole number from -2147483648 to 2147483647.                                                                                                                                                                                                                                                                                                                                                                                 |
| `ServerListOptions.maxPlayers?`                 | number                                                           | The player limit to show, a whole number from -2147483648 to 2147483647.                                                                                                                                                                                                                                                                                                                                                                                 |
| `ServerListOptions.icon?`                       | `string \| Uint8Array \| null`                                   | The icon to show: a 64 by 64 PNG of at most 20000 bytes as a `data:image/png;base64,` URL, or the picture itself as 16384 bytes, 64 rows of 64 pixels from the top left with a byte each of red, green, blue and alpha. `null` shows none.                                                                                                                                                                                                               |
| `ServerListRotation`                            | interface                                                        | MOTDs that take turns: each time a client asks for the server list entry, it gets another one. The server remembers the place of a limited number of clients by IP address, and the client that asked longest ago loses its place first.                                                                                                                                                                                                                 |
| `ServerListRotation.motds`                      | `readonly string[]`                                              | The MOTDs, at least one, each without a `;`.                                                                                                                                                                                                                                                                                                                                                                                                             |
| `ServerListRotation.order?`                     | `ServerListOrder`                                                | Which MOTD a client gets next. `in-order` when left out.                                                                                                                                                                                                                                                                                                                                                                                                 |
| `ServerListOrder`                               | string                                                           | Which MOTD of a rotation a client gets next: `in-order` the one after its last, `random` any but its last. One of `in-order`, `random`.                                                                                                                                                                                                                                                                                                                  |
| `AddonConfigEvents`                             | interface                                                        | Events about the pack's config file.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `AddonConfigEvents.change`                      | `AddonConfigChangeSignal`                                        | Fires on the first flush after the server's watch reports the settled change to the file, by an editor or by `config.write`. The watch waits for a burst of writes to settle, so one save gives one event.                                                                                                                                                                                                                                               |
| `AddonConfigChangeSignal`                       | interface                                                        | Subscribes to changes of the config file, as a `@minecraft/server` signal does.                                                                                                                                                                                                                                                                                                                                                                          |
| `AddonConfigChangeSignal.subscribe(callback)`   | function                                                         | Calls the callback after each change, with the new value. Gives the callback back, for `unsubscribe`.                                                                                                                                                                                                                                                                                                                                                    |
| `AddonConfigChangeSignal.unsubscribe(callback)` | function                                                         | Stops calling a callback `subscribe` took.                                                                                                                                                                                                                                                                                                                                                                                                               |
| `AddonConfigChangeEvent`                        | interface                                                        | A change of the config file.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `AddonConfigChangeEvent.value`                  | `unknown`                                                        | The parsed JSON of the file after the change, frozen, or `undefined` when the file is gone. A file that fails to parse gives the last value.                                                                                                                                                                                                                                                                                                             |
| `PermissionsAfterEvents`                        | interface                                                        | The events the permission files raise, after the fact.                                                                                                                                                                                                                                                                                                                                                                                                   |
| `PermissionsAfterEvents.permissionsChange`      | `PermissionsChangeSignal`                                        | Fires after any write to the permission files, whoever made it, and after the files are read again on `/reload` or a change on disk.                                                                                                                                                                                                                                                                                                                     |
| `PermissionsChangeSignal`                       | interface                                                        | Where a pack subscribes to permission changes.                                                                                                                                                                                                                                                                                                                                                                                                           |
| `PermissionsChangeSignal.subscribe(callback)`   | function                                                         | Calls `callback` after each change, with the player and the group it touched, and returns the callback. A pack's subscriptions end when its scripts stop.                                                                                                                                                                                                                                                                                                |
| `PermissionsChangeSignal.unsubscribe(callback)` | function                                                         | Stops calling a callback `subscribe` returned.                                                                                                                                                                                                                                                                                                                                                                                                           |
| `PermissionsChangeEvent`                        | interface                                                        | What a permission change touched.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `PermissionsChangeEvent.target?`                | `PermissionsChangeTarget`                                        | The group or the user the write touched. Absent after the files were read again on `/reload` or a change on disk, which may have changed anything.                                                                                                                                                                                                                                                                                                       |
| `PermissionsChangeTarget`                       | type                                                             | The group a group write touched, by name, or the user a user write touched, by the name their record shows, with their `Player` while they are online.                                                                                                                                                                                                                                                                                                   |
| `EventPriority`                                 | string                                                           | When a before-event callback runs among the others of its signal, earliest first. `normal` until a pack sets another. One of `lowest`, `low`, `normal`, `high`, `highest`, `monitor`.                                                                                                                                                                                                                                                                    |
| `BeforeEventSignal`                             | interface                                                        | A before-event signal of `@minecraft/server`, such as `world.beforeEvents.chatSend`. This names what the module reads, so the pack's own signal types fit.                                                                                                                                                                                                                                                                                               |
| `BeforeEventSignal.subscribe(callback)`         | function                                                         | Adds a callback, as the signal of `@minecraft/server` does. Typed to take any signal's callback.                                                                                                                                                                                                                                                                                                                                                         |
<!-- /fact -->

## Show a boss bar

`bossBars.show` puts a bar on one player's screen and returns it. The pack keeps the bar to change
it with `update` and take it down with `hide`. This one shows the server's ticks per second, the
milliseconds the last tick took and the player's ping, and refreshes once a second:

```js
import { system, world } from '@minecraft/server';

world.afterEvents.worldLoad.subscribe(async () => {
    const jsp = await loadJsprismarine();
    if (jsp === undefined || !('bossBars' in jsp)) return;
    const bars = new Map();
    system.runInterval(() => {
        // A bar is invalid once its player leaves, so dropping those keeps the map to the players online.
        for (const [id, bar] of bars) if (!bar.isValid) bars.delete(id);
        for (const player of world.getAllPlayers()) {
            const { tps, lastTickMs } = jsp.performance;
            const ping = jsp.getPing(player);
            const options = {
                text: `TPS: ${tps.toFixed(1)} MSPT: ${lastTickMs.toFixed(1)} Ping: ${ping ?? '?'}ms`,
                progress: Math.min(1, lastTickMs / 50),
                color: tps >= 19.5 ? 'green' : 'red'
            };
            const bar = bars.get(player.id);
            if (bar?.isValid) bar.update(options);
            else bars.set(player.id, jsp.bossBars.show(player, options));
        }
    }, 20);
});
```

`loadJsprismarine` is the function from [the first example](#detect-the-module-and-fall-back).

A bar belongs to the scripts that showed it. It goes when the player leaves the level, by
disconnecting or by moving to another level. Every bar goes when the scripts stop, on `/reload` or
at shutdown, so a pack never leaves one behind. A player who
has bars from several packs sees the one shown last, and the one before it again once that one is
hidden. `getPing` answers `undefined` until the player's connection has measured a round trip:
RakNet's from the acknowledgments of its datagrams, NetherNet's from SCTP's under the data
channels.

## Rename a player in the player list

`playerList.setDisplayName` changes the name every client shows for a player in the pause menu's
player list, and nothing else: chat and the name above the head keep the login name. A player who
joins later sees the name too. This one shows each player's ping after their name, refreshed once
a second, and sends a name only when it changed:

```js
import { system, world } from '@minecraft/server';

world.afterEvents.worldLoad.subscribe(async () => {
    const jsp = await loadJsprismarine();
    if (jsp === undefined || !('playerList' in jsp)) return;
    const shown = new Map();
    system.runInterval(() => {
        for (const player of world.getAllPlayers()) {
            const name = `${player.name} §7${jsp.getPing(player) ?? '?'}ms`;
            if (shown.get(player.id) === name) continue;
            shown.set(player.id, name);
            jsp.playerList.setDisplayName(player, name);
        }
    }, 20);
});
```

An empty name throws a `TypeError`. `playerList.reset(player)` gives the entry its login name
back at once, and every name the scripts set reverts when they stop, on `/reload` or at shutdown.
A name set for a player who left changes nothing, and a player who rejoins starts with their login
name again.

## Change what the server list shows

`serverList` changes what a server list shows of the server: the MOTD, the second name and the
two player counts. The change shows however a client asks, in Bedrock's server list and LAN view, through the query protocol and on Java Edition's multiplayer screen. This one puts
the day in the MOTD, once a second:

```js
import { system, world } from '@minecraft/server';

world.afterEvents.worldLoad.subscribe(async () => {
    const jsp = await loadJsprismarine();
    if (jsp === undefined || !('serverList' in jsp)) return;
    system.runInterval(() => {
        jsp.serverList.update({ motd: `§bMy server §7- day ${world.getDay()}` });
    }, 20);
});
```

A property `update` leaves out keeps its value, and `serverList.reset()` takes every change the
pack made back. The changes also go when the pack's scripts stop, on `/reload` or at shutdown.
Where two packs change one property, the one that changed it last shows, and a reset shows the
other pack's change again. A MOTD or second name with a `;` throws a `TypeError`, since the
Bedrock ping separates its fields with it, and so does a count that is not a whole number. A count
may be negative.

Color codes show on Java Edition and through the query protocol. The server takes them out for
Bedrock clients, whose server list shows a code as text.

`motd` also takes several MOTDs that take turns. Each time a client refreshes its server list it
gets another one, the next in the list or any other at random:

```js
jsp.serverList.update({ motd: { motds: ['§bWelcome!', '§eNow with minigames!'], order: 'random' } });
```

The server remembers the place of a limited number of clients by IP address, so a flood of pings
cannot fill its memory.

`serverList.pinMotd(motd)` shows one MOTD over every pack's, for something like maintenance. Each
level runs its own copy of a pack, and the pinned MOTD covers them all, whichever changes the list
later. It stays through a `/reload`, until `serverList.unpinMotd()` or the server stops.

`icon` changes the picture Java Edition's multiplayer screen shows beside the server, which is the
server's <!-- fact:server.iconFile -->`server-icon.png`<!-- /fact --> until a pack changes it. Give it a <!-- fact:server.iconSize -->64 by 64<!-- /fact --> PNG as a
`data:image/png;base64,` URL, or draw one: a `Uint8Array` of red, green, blue and alpha bytes, row
by row from the top left. `null` shows none. A client asks for the icon when it refreshes its
list, so a changing icon shows there and does not animate. This one fills from the bottom as
players join:

```js
const SIZE = 64;
const drawIcon = (share) => {
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    for (let at = 0; at < pixels.length; at += 4) {
        const row = Math.floor(at / 4 / SIZE);
        pixels.set(SIZE - row <= share * SIZE ? [85, 255, 85, 255] : [40, 40, 40, 255], at);
    }
    return pixels;
};

jsp.serverList.update({ icon: drawIcon(jsp.serverList.onlinePlayers / jsp.serverList.maxPlayers) });
```

An icon of any other size or kind throws a `TypeError` and changes nothing. A JSPrismarine from
before icons ignores the property, so check `'icon' in jsp.serverList` first.

`maxPlayers` changes only what the list shows: the server still turns a player away at
`max-players`. [The MOTD addon](../../addons/motd/README.md) renders the MOTD from
templates with placeholders, colors and animations.

## Identify players

`Player.id` is the entity id of one login, so it changes each time a player joins. `players`
gives a pack the account behind the player instead. `players.identity` reads an online player:
their key, name, XUID and UUID, the edition, protocol version, game version and operating system
of their client, and the address and port they connected from. `players.find` looks up a player
who has joined, online or not. This pack keeps a balance per player under their key:

```js
import { world } from '@minecraft/server';

world.afterEvents.playerSpawn.subscribe(async ({ player, initialSpawn }) => {
    if (!initialSpawn) return;
    const jsp = await loadJsprismarine();
    if (jsp === undefined || !('players' in jsp)) return;
    const { key, edition } = jsp.players.identity(player);
    const balance = world.getDynamicProperty(`balance:${key}`) ?? 0;
    player.sendMessage(`Welcome back to ${edition} play, ${player.name}: ${balance} coins`);
});
```

The key names the account the server files permissions, operator status and bans under, in the
form `/perms`, `/op` and `/deop` take: `xbox:` and the XUID of an account Xbox Live verified,
`java:` and the profile UUID of a Java Edition account Mojang verified, or `offline:` and the name
on an offline-mode server. A [linked account](running.md#linked-accounts) has the key of the
account it plays as. Keep a player's own data under the key rather than under the XUID: on an
offline-mode server the client chooses the XUID it sends. A pack that runs in more than one level
keeps such data in [`playerStore`](#keep-data-about-a-player-in-every-level) instead, which every
level reads.

`players.find` takes a key, a name in any case, an XUID or a UUID, and answers the player's
`key`, `name`, `xuid`, `uuid` and `edition`, or `undefined` for a player it does not know. It
reads [the user cache](running.md#the-user-cache), which forgets an account
<!-- fact:userCache.expiry -->a month<!-- /fact --> after its last join, so a pack that must find
players for longer keeps what it needs under their key. When several accounts joined under one
name, such as an Xbox account and a Java Edition account, the one that joined last answers; look
up a key to pick one.

A value the server does not know is left out: `xuid` for a player without one, `clientVersion`
when the client reported none, and `deviceOs` for a Java or simulated player. `deviceOs` is the
operating system as the Bedrock login names it, such as `WIN32`, `GOOGLE` or `IOS`;
`player.clientSystemInfo.platformType` of `@minecraft/server` gives the coarser platform, and
`player.inputInfo.lastInputModeUsed` the input mode. `players.identity` throws a `TypeError` for a
player who left. Every pack can read a player's address, so install only packs you trust with it.

`players.setInventoryLocked(player, true)` keeps an online player from moving, dropping, swapping or
crafting with what they hold, and `false` lets them again. The server refuses before an item moves
and shows the client its slots as they are. Commands and scripts can still change the inventory.
The lock ends when the player leaves the level or the scripts stop, so set it again in
`playerSpawn`.

## Keep data about a player in every level

A dynamic property is saved with its level, so a pack that runs in two levels keeps two copies.
`playerStore` keeps entries about a player on the server instead, so every level reads the same
ones. A character, a purchase or a quest log written while a player is in one level is there after
`levels.transfer` moves them to another, and on the other edition once they
[link their accounts](running.md#linked-accounts).

```js
import { world } from '@minecraft/server';

world.afterEvents.playerSpawn.subscribe(async ({ player, initialSpawn }) => {
    if (!initialSpawn) return;
    const jsp = await loadJsprismarine();
    if (jsp === undefined || !('playerStore' in jsp)) return;
    const character = jsp.playerStore.get(player, 'character') ?? { level: 1, items: [] };
    player.sendMessage(`Level ${character.level}, carrying ${character.items.length} items`);
    jsp.playerStore.set(player, 'character', { ...character, lastSeen: Date.now() });
});
```

| Method                          | What it does                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------- |
| `get(player, key)`              | The value under the key, a new frozen copy each read, or `undefined`.            |
| `set(player, key, value)`       | Keeps the value under the key, replacing what was there.                         |
| `delete(player, key)`           | Removes the entry, and answers whether there was one.                            |
| `keys(player)`                  | The keys of the pack's entries for the player, in no fixed order.                |

Each pack has entries of its own, filed by the UUID in its manifest's header. The server fills in
the pack; no argument names it, so a pack reads and writes only its own entries. A pack that keeps
its header UUID from one version to the next keeps its entries through an update.

**Values.** A value is JSON: `null`, a boolean, a finite number, a string, or an array or plain
object of them. `set` throws a `TypeError` that names the path to the first part it cannot keep,
such as `value.items[2]` for a `NaN`, a function, a `Date` or a loop back to an object already
in the value. A key is a non-empty string.

**Limits.** One entry, its key in UTF-8 plus its value as UTF-8 JSON, may take
<!-- fact:scripting.playerStore.entryLimit -->32 KiB<!-- /fact -->. One pack's entries for one
player may take <!-- fact:scripting.playerStore.packLimit -->256 KiB<!-- /fact --> together. A
`set` past either throws a `RangeError` and changes nothing; delete what the pack no longer needs.

**Players.** The player must be online; every method throws a `TypeError` for a player who left.
Entries are filed under the key the server files the player's saved record under: the XUID when
the login carries one, `java:` and the profile UUID for a Java Edition account, or the name. An
offline Java player's UUID is derived from the name, so a Java player and a Bedrock player of one
name keep separate entries. On an offline-mode server the client chooses the XUID it sends, so a
client that claims another player's XUID reads and writes that player's entries; keep nothing there
that one player must not read or change. A linked account reads and writes the entries of the
account it plays as. Linking moves nothing: the linked account's own entries stay as they were,
and from its next login after `/unlink` it reads them again, while what it wrote during the link
stays with the other account.

**Saving.** A write changes what the server holds at once, so the next `get` in any level reads
it. The server writes the entries to disk on its save cycle: at each autosave, when a management
client asks it to save, and when it stops, after the scripts have stopped. Each pack's entries go
in a file of their own, `<uuid>.json` under
<!-- fact:scripting.playerStore.directory -->`player-store/`<!-- /fact --> beside `config.json`. The
server owns the files and rewrites them whole. A save that fails is logged, and the entries it
could not write stay changed, so the next save writes them again. Scripts are not told of the
failure, and a crash loses every change that no successful save has written, even one made
while the last successful save was running.
Uninstalling a pack leaves its file, so installing it again finds its entries; delete the file
while the server is stopped to remove them.

## The placeholders module

JSPrismarine has a second module, `@jsprismarine/placeholders`, loaded the same way as
`@jsprismarine/server`: left out of the manifest, with one `import()` inside `try`, so the pack
still runs on BDS, where the import rejects.

```js
/** The placeholder registry, or undefined on a server without it. */
const loadPlaceholders = async () => {
    try {
        return await import('@jsprismarine/placeholders');
    } catch {
        return undefined;
    }
};
```

The split follows one rule. `@jsprismarine/server` holds the members that read or change the
running server and its players: its version, how fast it ticks, a player's ping, a boss bar on a
player's screen. A feature with a type vocabulary of its own, one that would stand as a library by
itself, gets its own `@jsprismarine/<name>` module: the placeholders, and the
[services](#call-another-packs-services). An import
of any other `@jsprismarine/` name rejects with the message BDS gives for an unknown module.

A placeholder is a token such as `{player:ping}` in a text. The module is the registry every pack
shares: one pack registers a namespace with the keys it answers, and any pack renders a text
through `resolve`, so a sidebar, a chat format or a tab list shows the same values without talking
to the pack that computes them. The
[standard placeholders addon](../../addons/standard-placeholders/README.md) registers the `player`,
`server` and `world` namespaces most servers want.

<!-- fact:scripting.placeholdersModule.table -->
| Member                          | Type     | What it is                                                                                                                                                                                                                                                                                                                          |
| ------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `register(namespace, provider)` | function | Registers a namespace. Throws a `TypeError` for a namespace or key that is not lowercase letters, digits and underscores starting with a letter, or for a provider with no keys, and an `Error` for a namespace that is registered already.                                                                                         |
| `resolve(text, player)`         | function | Replaces each `{namespace:key}` in the text with its value, for the player when one is given. A token nobody provides, or whose provider gives `undefined` or throws, stays as written, and so does any other text between braces. The watchdog's errors are the exception: a resolver that runs out of the budget ends the render. |
| `namespaces()`                  | function | Every registered namespace with its keys, oldest first, as a new frozen list each call.                                                                                                                                                                                                                                             |
| `parse(shorthand)`              | function | Parses the shorthand `{player:name} &7{player:ping}ms` into a template: each token a `placeholder` node, the rest `text` nodes, and `&` before a format code `§`.                                                                                                                                                                   |
| `render(template, player)`      | function | Renders a template, or a shorthand string, for the player when one is given: the text, and the tick an animation in it next changes the text. Throws a `TypeError` for a node the renderer does not know or a condition that does not parse.                                                                                        |
<!-- /fact -->

Its types, which `@jsprismarine/script-types` declares too. `Player` is `@jsprismarine/server`'s:

<!-- fact:scripting.placeholdersModule.types -->
| Type                                       | Kind                      | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------ | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PlaceholderProvider`                      | interface                 | What a pack registers for a namespace: the keys it answers, and the function that answers them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `PlaceholderProvider.keys`                 | `readonly string[]`       | The keys the provider answers, each lowercase letters, digits and underscores starting with a letter. A token with another key stays as written.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `PlaceholderProvider.resolve(key, player)` | function                  | The value of one key, for the player when the text is rendered for one: the pack's own `Player` of `@minecraft/server`, with every member it has. A number renders through `String()`. `undefined` leaves the token as written, and so does a throw, which the content log reports once per namespace. It runs inside the budget of the script that renders, and the watchdog's errors end the render rather than leaving the token.                                                                                                                                                                                                                                                                                                          |
| `PlaceholderRegistration`                  | interface                 | A namespace a pack registered.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `PlaceholderRegistration.unregister()`     | function                  | Takes the namespace out of the registry, so its tokens stay as written. A pack's namespaces go on their own when its scripts stop.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `PlaceholderNamespace`                     | interface                 | One registered namespace.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `PlaceholderNamespace.namespace`           | string                    | Its name, the part of a token before the colon.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `PlaceholderNamespace.keys`                | `readonly string[]`       | The keys its provider answers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `Template`                                 | interface                 | A template: a tree in the shape of Bedrock's rawtext, the format `/tellraw` takes, with a few more node kinds. `placeholders.parse` makes one from shorthand, and a file or a script can hold one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `Template.rawtext`                         | `readonly TemplateNode[]` | The nodes, rendered in order.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `TemplateNode`                             | type                      | One node of a template: a `text`; a `placeholder` named `namespace:key`; an `if` with a condition over placeholders and literals (`==`, `!=`, `<`, `<=`, `>`, `>=`, `contains`, `startsWith`, joined by `&&` and `\|\|`, with parentheses; two sides that both parse as numbers compare as numbers) and its `then` and `else` nodes; an `animate` with `frames` and an `interval` in ticks; a `gradient` with `#rrggbb` colors over its `rawtext`, each character in the nearest `§` color; and rawtext's `translate`, which renders as its key, `score`, which reads the scoreboard, and `selector`, which reads as the names of the entities the server's selector grammar matches, so `@a[tag=vip]` works. A bare string is a `text` node. |
| `RenderedTemplate`                         | interface                 | What `placeholders.render` gave.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `RenderedTemplate.text`                    | string                    | The rendered text.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `RenderedTemplate.nextChangeTick?`         | number                    | The tick at which an animation in the template next changes the text, so a consumer that refreshes on an interval renders again then. Absent when the template holds no animation with more than one frame.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
<!-- /fact -->

```js
import { world } from '@minecraft/server';

world.afterEvents.worldLoad.subscribe(async () => {
    const [jsp, placeholders] = await Promise.all([loadJsprismarine(), loadPlaceholders()]);
    if (jsp === undefined || placeholders === undefined) return;
    placeholders.register('demo', {
        keys: ['name', 'ping', 'slots'],
        resolve(key, player) {
            if (key === 'slots') return jsp.jsprismarine.maxPlayers;
            if (player === undefined) return undefined;
            return key === 'name' ? player.name : jsp.getPing(player);
        }
    });
});

// Each player who spawns in, the ones online at `worldLoad` included, gets the rendered line.
world.afterEvents.playerSpawn.subscribe(async ({ player, initialSpawn }) => {
    const placeholders = await loadPlaceholders();
    if (!initialSpawn || placeholders === undefined) return;
    player.sendMessage(placeholders.resolve('{demo:name}, your ping is {demo:ping}ms', player));
});
```

A namespace and a key match <!-- fact:scripting.placeholderName -->`[a-z][a-z0-9_]*`<!-- /fact -->: lowercase
letters, digits and underscores, starting with a letter. Any other text between braces is not a
token and stays as written, so there is no escape syntax. A
token nobody provides stays as written too, so a missing addon shows in the text rather than
disappearing from it. The same goes for a key whose resolver gives `undefined`, such as `name`
above when the text is rendered for no player, and for one whose resolver throws: the content log
reports the first throw of each namespace, and the token stays. The watchdog's errors are the
exception: a resolver that runs out of the budget ends the render, as it would end any callback.

A resolver runs inside the budget of the script that renders, so read a value rather than compute
one. A number renders through `String()`. `register` throws a `TypeError` for a malformed name or
a provider without keys, and an `Error` for a namespace that is registered already; `namespaces()`
lists the names in use with their keys. A namespace belongs to the pack that registered it:
`unregister` on the returned registration ends it, and every namespace of a pack goes when its
scripts stop, as on `/reload`.

## Render a template

A template is a tree in the shape of Bedrock's rawtext, the format `/tellraw` takes, with a few
more node kinds, so an owner can write one in a file and a command can take the shorthand.
`placeholders.parse` turns the shorthand `{player:name} &7{player:ping}ms` into a tree, and
`placeholders.render` renders a tree, or the shorthand itself, for a player:

```js
const template = {
    rawtext: [
        { placeholder: 'player:name' },
        { if: '{player:ping} > 150', then: [' §c', { placeholder: 'player:ping' }], else: [' §7', { placeholder: 'player:ping' }] },
        { animate: { interval: 10, frames: [['.'], ['..'], ['...']] } },
        { gradient: { colors: ['#ff5555', '#5555ff'], rawtext: ['VIP'] } }
    ]
};
const { text, nextChangeTick } = placeholders.render(template, player);
```

The node kinds are `text` (a bare string is one), `placeholder`, `if` with `then` and `else`,
`animate` with `frames` and an `interval` in ticks, `gradient` with `#rrggbb` colors over its
`rawtext`, and rawtext's own `translate`, `score` and `selector`. The renderer gives text, so it
renders those three on the server: `translate` as its key, `score` from the scoreboard, and
`selector` as the names of the entities the server's selector grammar matches, so `@a[tag=vip]`
works. A condition compares placeholders and literals with
<!-- fact:scripting.conditionOperators -->`==`, `!=`, `<`, `<=`, `>`, `>=`, `contains` and `startsWith`<!-- /fact -->, joined by
<!-- fact:scripting.conditionJoiners -->`&&` and `||`<!-- /fact --> with parentheses; two sides that both parse
as numbers compare as numbers, otherwise as text. A gradient colors each character with the nearest of Bedrock's `§` colors and ends with
`§r`. `render` throws a `TypeError` for a node it does not know or a condition that does not
parse, and says where in the tree.

`nextChangeTick` is the tick at which an animation in the template next changes the text, the
soonest across every animation with more than one frame the render reached. A consumer that refreshes on an interval
renders again at that tick too, so an animation runs at its own pace and a template without one
costs nothing between refreshes.

## Call another pack's services

The `@jsprismarine/services` module lets one pack call another in the same tick. A pack can
already send another pack a `/scriptevent`, but the event is queued, every pack receives it later,
and nothing comes back. A service answers at once: one pack provides it under an id, and any pack gets
it and calls its methods. Load the module like the other two, with `import()` inside `try`.

```js
/** The service registry, or undefined on a server without it. */
const loadServices = async () => {
    try {
        return await import('@jsprismarine/services');
    } catch {
        return undefined;
    }
};
```

<!-- fact:scripting.servicesModule.table -->
| Member                 | Type     | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `provide(id, service)` | function | Provides a service under an id such as `economy:bank`. A later pack in the world's pack order that provides the same id replaces it whole, and the pack's patches below that pack stop applying. Throws a `TypeError` for an id that is not `namespace:name`, a version that is not `MAJOR.MINOR.PATCH`, a service without methods, or data that is not plain data, and an `Error` for an id the pack provides already.                                                                                                                                                                                                                                            |
| `patch(id, patch)`     | function | Patches the service an id resolves to, when its version is in the patch's range and the pack comes after its provider in the world's pack order: the patch's methods replace the service's own of the same name, and its data merges into the service's data as a JSON merge patch. A patch outside its range does nothing, and the content log reports it once. A pack's patch applies to its own provider too, whichever it registers first. Throws a `TypeError` for an id that is not `namespace:name`, a range that does not parse, a patch with neither methods nor data, or data that is not plain data, and an `Error` for an id the pack patches already. |
| `get(id, range)`       | function | The service an id resolves to, when its version is in the range, any version when no range is given. Throws an `Error` when no pack provides the service, or when its version is outside the range, naming the version found, and a `TypeError` for an id or range that does not parse. The service is checked again each time it is used, since its provider can change.                                                                                                                                                                                                                                                                                          |
| `list()`               | function | Every service provided, by id, as each resolves now: its version, the pack that provides it, its methods and the packs whose patches apply. A new frozen list each call.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
<!-- /fact -->

Its types, which `@jsprismarine/script-types` declares too:

<!-- fact:scripting.servicesModule.types -->
| Type                               | Kind                                      | What it is                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ServiceMethod`                    | type                                      | A method a pack provides. It runs in the providing pack, with `this` undefined, inside the caller's watchdog budget. Its arguments are copies of plain data, and a function the caller passed arrives as a callback into the caller's pack. It returns plain data or nothing.                                                                                                                      |
| `ServiceDefinition`                | interface                                 | What a pack provides.                                                                                                                                                                                                                                                                                                                                                                              |
| `ServiceDefinition.version`        | string                                    | The service's version, `MAJOR.MINOR.PATCH`, which consumers ask for with a range. Raise the major version when a change breaks its callers.                                                                                                                                                                                                                                                        |
| `ServiceDefinition.methods`        | `Readonly<Record<string, ServiceMethod>>` | The methods other packs call by name. At least one.                                                                                                                                                                                                                                                                                                                                                |
| `ServiceDefinition.data?`          | `unknown`                                 | Plain data the service offers, such as defaults a patch can tune: strings, finite numbers, booleans, `null`, arrays and plain objects. Copied when the service is provided.                                                                                                                                                                                                                        |
| `ServicePatch`                     | interface                                 | What a pack changes of a service another pack provides.                                                                                                                                                                                                                                                                                                                                            |
| `ServicePatch.version`             | string                                    | The range of service versions the patch was written for, such as `^1.2`. Against another version it does nothing.                                                                                                                                                                                                                                                                                  |
| `ServicePatch.methods?`            | `Readonly<Record<string, ServiceMethod>>` | Methods that replace the service's own of the same name, or add to them.                                                                                                                                                                                                                                                                                                                           |
| `ServicePatch.data?`               | `unknown`                                 | A JSON merge patch over the service's data: an object merges key by key, `null` removes a key, and any other value replaces what was there.                                                                                                                                                                                                                                                        |
| `ServiceRegistration`              | interface                                 | A service or patch a pack registered.                                                                                                                                                                                                                                                                                                                                                              |
| `ServiceRegistration.unregister()` | function                                  | Ends the registration. When it was the provider the id resolved to, the next provider down the world's pack order takes over, if any pack still provides the id; a patch stops applying. A pack's registrations end on their own when its scripts stop.                                                                                                                                            |
| `Service`                          | interface                                 | A service as a consumer holds it: the id and the range it was asked for. `version`, `pack`, `data` and `call` resolve the id again each use and throw as `get` does when the service is gone or out of range; `id` stays readable.                                                                                                                                                                 |
| `Service.id`                       | string                                    | The id it was asked for.                                                                                                                                                                                                                                                                                                                                                                           |
| `Service.version`                  | string                                    | The version its provider gives now.                                                                                                                                                                                                                                                                                                                                                                |
| `Service.pack`                     | string                                    | The name of the pack that provides it now.                                                                                                                                                                                                                                                                                                                                                         |
| `Service.data`                     | `unknown`                                 | The provider's data with every patch's merged in, as a new frozen copy each read.                                                                                                                                                                                                                                                                                                                  |
| `Service.call(method, ...args)`    | function                                  | Calls a method in the pack that gave it, the provider or a patch, and returns what it returned, copied. Each argument is plain data, and a function crosses as a callback the provider can call until this pack's scripts stop. Throws an `Error` for a method the service lacks and when the method throws, naming the error, and a `TypeError` for an argument or result that is not plain data. |
| `ServiceInfo`                      | interface                                 | One service as `list` shows it.                                                                                                                                                                                                                                                                                                                                                                    |
| `ServiceInfo.id`                   | string                                    | Its id.                                                                                                                                                                                                                                                                                                                                                                                            |
| `ServiceInfo.version`              | string                                    | Its version.                                                                                                                                                                                                                                                                                                                                                                                       |
| `ServiceInfo.pack`                 | string                                    | The name of the pack that provides it.                                                                                                                                                                                                                                                                                                                                                             |
| `ServiceInfo.methods`              | `readonly string[]`                       | Its methods, patched ones included.                                                                                                                                                                                                                                                                                                                                                                |
| `ServiceInfo.patches`              | `readonly string[]`                       | The names of the packs whose patches apply, in the order they apply.                                                                                                                                                                                                                                                                                                                               |
<!-- /fact -->

An economy addon provides a bank, and a quest addon pays its rewards through it:

```js
// The economy addon.
import { world } from '@minecraft/server';

world.afterEvents.worldLoad.subscribe(async () => {
    const services = await loadServices();
    if (services === undefined) return;
    const balances = new Map();
    // A patch can change the starting balance, so it is read from the service, not a constant.
    const balance = (name) => balances.get(name) ?? services.get('economy:bank').data.start;
    services.provide('economy:bank', {
        version: '1.2.0',
        data: { start: 100 },
        methods: {
            balance,
            pay(name, amount) {
                balances.set(name, balance(name) + amount);
                return balances.get(name);
            }
        }
    });
});

// The quest addon.
const reward = async (player, amount) => {
    const services = await loadServices();
    let bank;
    try {
        bank = services?.get('economy:bank', '^1.2');
    } catch (error) {
        console.warn(`Quests pay no rewards: ${error.message}`);
        return;
    }
    if (bank !== undefined) player.sendMessage(`You have ${bank.call('pay', player.name, amount)} coins`);
};
```

An id matches <!-- fact:scripting.serviceId -->`[a-z][a-z0-9_]*:[a-z][a-z0-9_]*`<!-- /fact -->: a namespace and a name, each lowercase letters, digits and
underscores starting with a letter, as a placeholder namespace is. Use the addon's own name as the
namespace. A version is `MAJOR.MINOR.PATCH`, without a prerelease part; raise the major version
when a change breaks the service's callers.

### Ask for a version

`get` takes a range in a subset of npm's grammar: a version (`1.2.3`), a partial version (`1`, `1.2`, `1.x`),
`*`, a caret (`^1.2`, from 1.2.0 up to the next major version) or a tilde (`~1.2.3`, up to the next
minor version), the comparisons `>=`, `>`, `<=`, `<` and `=`, comparators joined by spaces, and
`||` between alternatives. Other npm forms, such as the hyphen range `1.2.3 - 2.3.4`, do not
parse. `get` without a range takes any version.

`get` throws an `Error` when no pack provides the id, and another when the version found is outside
the range, which names that version. A pack that can run without the service catches either, as
the quest addon does above. The `Service` that `get` returns holds only the id and the range, so it
always reaches the provider registered now: each property and each `call` resolves the id again and
throws the same errors when the provider has gone or changed to a version outside the range.

### Pass data and callbacks

A call's arguments, its result and a service's `data` cross between the packs as JSON. Each is
plain data: strings, finite numbers, booleans, `null`, arrays and objects whose prototype is
`Object.prototype` or `null`. An `undefined` in an array becomes `null`, and an `undefined` property
is left out, as `JSON.stringify` does. Anything else, such as a `Map`, a `Date`, `NaN` or data
nested deeper than <!-- fact:scripting.serviceDataDepth -->64<!-- /fact --> levels, throws a `TypeError` that names the
path to the value, such as `arguments[1].items[0]`. The key <!-- fact:scripting.serviceCallbackKey -->`$jsprismarine:callback`<!-- /fact --> is
reserved. Each side gets its own copy, so a method that changes an argument changes nothing the
caller holds.

A function in a call's arguments, at any depth, crosses as a callback. The method gets a function
that runs the caller's function in the caller's pack, with plain data both ways, and may keep it
and call it later. The callback stays callable until the caller's scripts stop. The module keeps
each function the pack passes, and passing the same function again reuses it, so pass a function
the pack keeps, rather than a new closure on every call, to a method called often.

A method runs in the pack that gave it, with `this` undefined, inside the budget of the script that
calls it. When it throws, the call throws an `Error` that names the service, the method and the
error the method threw. The watchdog's errors end the whole callback instead.

### Replace and patch a service

The packs load in the order the world applies them: the world's own packs, then each installed
addon's. Services follow the rule the [data-driven loader](../data-driven/using-packs.md#precedence-later-pack-wins-whole-replacement)
uses for definitions, in that order:

1. A later pack that provides an id replaces the earlier provider whole: its version, methods and
   data, and every patch below it. The order the packs' scripts happen to run in does not matter.
2. A later pack's patch, when the service's version is in the patch's `version` range, replaces the
   methods it names, adds the ones the service lacks, and merges its `data` into the service's as a
   [JSON merge patch](https://www.rfc-editor.org/rfc/rfc7386): an object merges key by key, `null`
   removes a key, and any other value replaces what was there.
3. A patch whose range does not match does nothing, and the content log says so once. A patch
   below every provider does nothing too, and the log says nothing, since no version was there to
   miss.
4. A pack that provides an id and patches it too has its provider first, so its patch applies
   whichever it registers first.

A private pack on a server tunes a public addon's defaults this way, without copying the addon:

```js
services.patch('economy:bank', { version: '^1', data: { start: 250 } });
```

When the economy addon moves to version 2, the patch stops applying instead of tuning a service it
was not written for. `list` shows which pack provides each service and whose patches apply.

A provider or patch belongs to the pack that registered it. `unregister` ends it. Ending the
provider the id resolves to hands the id to the next provider down the pack order, when a pack
still provides it, and otherwise `get` throws until one does. Ending a patch only stops it applying.
Every one of a pack's services and patches ends when its scripts stop, as on `/reload`, and the
reload provides them again.

## Read the pack's config file

`config` is the pack's config file, `<folder>.config.json` beside the pack's folder, which for an
addon installed as `addons/<name>/` is `addons/<name>.config.json`. `config.value` is the file's
parsed JSON, frozen, or `undefined` while there is no file; `config.write(value)` rewrites it; and
`config.afterEvents.change` fires with the new value on the first flush after the server's watch
reports the change, by an editor or by `write`. The watch waits
<!-- fact:scripting.configSettleMs -->150<!-- /fact --> milliseconds after the last write before it
reads the file once, so an editor's burst of writes gives one event with the final text. A file
that fails to parse keeps the last value, and the content log says so once. `config.write` refuses
to replace a file it cannot read as JSON, leaving the existing file for the owner to repair. The
member parses and nothing more, so the pack checks the shape.
[Writing an addon](writing-addons.md#configure-it) shows the pattern.

## Read and change permissions

`permissions` reads and writes the groups, nodes and meta of `permissions.json`, which
[the running guide](running.md#permissions) describes, resolved the way the server resolves them
for a command. A write persists to the file as `/perms` would, and `afterEvents.permissionsChange`
fires after any write, whoever made it, and after the file is read again. This pack greets a player
with their prefix and primary group, and grants a rank for a day:

```js
import { world } from '@minecraft/server';

world.afterEvents.playerSpawn.subscribe(async ({ player, initialSpawn }) => {
    if (!initialSpawn) return;
    const jsp = await loadJsprismarine();
    if (jsp === undefined || !('permissions' in jsp)) return;
    const { permissions } = jsp;
    const prefix = permissions.metaOf(player, 'prefix') ?? '';
    player.sendMessage(`Welcome, ${prefix}${player.name} of ${permissions.primaryGroupOf(player)}`);
    if (!permissions.has(player, 'minecraft.command.me')) {
        const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        permissions.addToGroup(player, 'trial', tomorrow);
    }
});
```

`loadJsprismarine` is the function from [the first example](#detect-the-module-and-fall-back).
`grant`, `revoke`, `addToGroup` and `removeFromGroup` take a `Player` and write that player's
record; `grantToGroup` and `revokeFromGroup` take a group's name and write the group. A bad node
or expiry throws a `RangeError` at the call, a group the file lacks an `Error`, and a `Player` who
left a `TypeError`, before anything is written. The write itself lands later: it joins the
server's queue of permission writes, reaches the file and then the server's own view, so `has`
right after `grant` can still answer the old value. Subscribe to `afterEvents.permissionsChange`
to act once a write has landed; a write that fails to reach the file is logged by the server and
does not throw at the call. The server also
registers the `perms` placeholder namespace with `primary_group`, `groups`, `prefix`, `suffix`
and `weight`, so a tab list or chat format reads a rank through `placeholders.resolve` without a
call; an unset prefix or suffix renders as empty text.

## Manage levels

`levels` lists the server's levels and moves players between them, and creates, attaches and
detaches levels as `/world` does ([Managing worlds while the server
runs](running.md#managing-worlds-while-the-server-runs)). It also deletes a level created while
the server ran, with its files. A level is named by its name or its UUID. This pack sends a
player who types `!arena` to a level, creating it the first time:

```js
import { world } from '@minecraft/server';

world.beforeEvents.chatSend.subscribe((event) => {
    if (event.message !== '!arena') return;
    event.cancel = true;
    void (async () => {
        const jsp = await loadJsprismarine();
        if (jsp === undefined || !('levels' in jsp)) return;
        const { levels } = jsp;
        if (!levels.list().some((level) => level.name === 'arena')) {
            await levels.create('arena', { preset: 'minecraft:flat' });
        }
        await levels.transfer(event.sender, 'arena');
    })();
});
```

A player who logs in and a player another level sends over both reach a level's scripts as
`playerSpawn` with `initialSpawn` set. `levels.arrivalOf(player).cause` tells them apart: `join`
for a login in this level, `transfer` once a move from another level brought the player here.

`transfer` also takes an exact place: `location` for the player's feet, `dimension` for the one it
is in, and `rotation`. Without `location` the player goes to where they last were, or to the spawn
with `toSpawn` or on a first visit. Between levels whose group shares the position, they keep the
one they have. A player who is already in the level goes to its spawn without `location`, and keeps
what they carry:

```js
await levels.transfer(player, 'arena', {
    location: { x: 0.5, y: 70, z: 12.5 },
    dimension: 'minecraft:overworld',
    rotation: { x: 0, y: 180 }
});
```

Each level keeps its own inventory for a player, unless a
[`player-data-groups`](../data-driven/dimensions.md#the-runtime-model) group shares it.
`levels.sharedParts(one, other)` names what two levels share, such as `inventory`, so a pack that
hands out items in one level knows whether a player carries them into the next.

The members of `levels` that read answer at once. Those that move a player or change a level take a
while, so each answers a promise that settles on a script tick after the server finishes. A promise rejects with the server's message for a level that is not attached, a name
that is taken, or a level that cannot be detached or deleted. Scripts run once in each level, so a
pack every level loads sees each level's `current`. Detaching or deleting the pack's own level
stops its scripts there, and that promise never settles.

`delete` follows the rules of `detach`: it refuses the entry level and a level `config.json`
names, and an attached level's players move to the entry level and the level saves and closes
before anything is deleted. Then its folder under `worlds/` goes, and last its entry in
`levels.json`. It refuses a folder that `levels.json` places outside `worlds/`, directly or
through a link, and a folder another level keeps its files in. When the folder fails to delete,
such as when another program holds a file in it open, some files may be gone but the level stays
detached in `levels.json`, and deleting it again finishes the job. A deleted level's UUID is never
given to another level; its name and folder are free for a new one. This pack gives each player a
world of their own and deletes it when they leave:

```js
import { world } from '@minecraft/server';

const personal = (name) => `home-${name.replace(/[^A-Za-z0-9_-]/g, '')}`;

loadJsprismarine().then((jsp) => {
    if (jsp === undefined || !('levels' in jsp)) return;
    const { levels } = jsp;
    world.afterEvents.playerSpawn.subscribe(async ({ player, initialSpawn }) => {
        if (!initialSpawn) return;
        await levels.create(personal(player.name), { preset: 'minecraft:flat' });
        await levels.transfer(player, personal(player.name));
    });
    world.afterEvents.playerLeave.subscribe(({ playerName }) => {
        void levels.delete(personal(playerName));
    });
});
```

## Order before-event callbacks across packs

Bedrock runs the callbacks of a before-event in the order they subscribed, whichever pack they
come from. Every callback gets the same event, so one sees the `cancel` and the values the ones
before it set, and the last one to write decides. `events.setPriority` lets a pack choose where
its callback runs. This protection pack has the final say over block breaks near the world's
center, whatever another pack's callback decided:

```js
import { world } from '@minecraft/server';

const protect = (event) => {
    const { x, z } = event.block.location;
    if (Math.abs(x) < 64 && Math.abs(z) < 64 && !event.player.hasTag('builder')) event.cancel = true;
};
world.beforeEvents.playerBreakBlock.subscribe(protect);

loadJsprismarine().then((jsp) => {
    if (jsp !== undefined && 'events' in jsp) {
        jsp.events.setPriority(world.beforeEvents.playerBreakBlock, protect, 'highest');
    }
});
```

Subscribe the callback as usual, then give it a priority. On Bedrock Dedicated Server the module
is absent, the pack skips the call, and the callback runs in subscription order.

The priorities, from first to last, are
<!-- fact:scripting.eventPriorities -->`lowest`, `low`, `normal`, `high`, `highest` and `monitor`<!-- /fact -->.
A callback starts at `normal`, so with no priority set the order is Bedrock's. Callbacks of one
priority keep the order they subscribed in. A `monitor` callback runs last and sees the outcome
but cannot change it: once it returns, the server puts back `cancel` and every value it set, such
as a chat message, so the next callback and the server see the outcome the others left. Use it to
log or count what happens.

A priority belongs to the subscription. `unsubscribe` ends it, and subscribing the callback again
starts at `normal`. After-events take no priority: they fire only for what happened, so their
order changes nothing. `setPriority` throws a `TypeError` for an after-event signal, a callback the
pack has not subscribed to the signal, and a priority not on the list.

Later JSPrismarine versions add members. To use one that an older server may lack, check for it
before you call it, the same way you check for the module:

```js
const jsp = await loadJsprismarine();
if (jsp !== undefined && 'someNewMember' in jsp) {
    // JSPrismarine new enough to have it
}
```

## Types for TypeScript

`@jsprismarine/script-types` holds the declarations of every module this guide describes. The npm name
`@jsprismarine/server` belongs to the server package, so the declarations package has its own name
and declares the modules inside. Add it to `types` in your `tsconfig.json`, and
`import('@jsprismarine/server')`, `import('@jsprismarine/placeholders')` and
`import('@jsprismarine/services')` are typed:

```json
{
    "compilerOptions": {
        "types": ["@jsprismarine/script-types"]
    }
}
```

Install it as a development dependency of your pack's project:

```bash
npm install --save-dev @jsprismarine/script-types
```

Its `dist/index.d.ts` comes from the same definition the server builds the module from.
