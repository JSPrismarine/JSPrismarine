# Hub

A lobby that leads to the other levels on the server. Players open a destination selector with
`/hub` or the selector item and pick where to go. The owner defines destinations in the config
file or with commands, and other addons register their own.

## The lobby

The lobby is the level `level-name` names, unless the config file's `lobby` names another level by
name or UUID. A new player joins in the `level-name` level and the hub moves them to the lobby
when that is a different level. The hub knows a player is new by a mark it leaves in their record
in the `level-name` level the first time they arrive there, by logging in or by a move from
another level, so a player who first reached that level by a move counts as returning when they
later log in there. When you install the hub on a server that already has players and a separate
lobby, each of them goes to the lobby once, at their first login in that level.

A returning player goes back to the level they logged out in, where they were. The server does
this on its own ([Managing worlds while the server runs](../../docs/guide/running.md#managing-worlds-while-the-server-runs)).
With `alwaysStartInLobby` set, the hub sends every login outside the lobby to the lobby's spawn
instead. A player another level sends over is left where the move put them.

In the lobby every player gets the selector item: by default a
<!-- fact:addons.hub.selectorItem -->`minecraft:compass`<!-- /fact --> named
<!-- fact:addons.hub.selectorName -->Destinations<!-- /fact --> in hotbar slot
<!-- fact:addons.hub.selectorSlot -->4<!-- /fact -->, which stays in the inventory and through
death. When that slot holds something else, the selector goes in the first free slot. When the
inventory is full, the hub moves nothing of the player's: it asks them once to make room and
gives the selector when a slot frees up. Using it opens the selector. Each level keeps its own inventories, so the item stays in the
lobby. `/hub` opens the selector from any level.

## Destinations

The selector lists the destinations a player may use, lowest `order` first. It leaves out hidden
ones, ones that need a permission node the player lacks, and the level the player is in.
Destinations come from three places:

- **The hub.** The lobby itself, <!-- fact:addons.hub.lobbyId -->`hub:lobby`<!-- /fact -->, named
  <!-- fact:addons.hub.lobbyName -->Hub<!-- /fact -->, which leads to the lobby's spawn.
- **The config file.** Each entry under `destinations` whose id has no `:` is a destination of the
  owner's own, leading to a level. Its id is <!-- fact:addons.hub.configIdRule -->1 to 64 lowercase letters, digits, `_` and `-`, starting with a letter<!-- /fact -->, so
  `survival` works and `Survival` does not.
- **Other addons.** A pack registers a destination at run time through the service registry. It
  is never written to the config file, and it goes when the pack's scripts stop, as on `/reload`.
  Its id is `namespace:name`.

A config file id has no namespace and an addon's always has one, so the two never collide. A
config entry whose id is an addon's, or the lobby's, is an override: it renames, reorders, hides or
adds a permission node to that destination, and the config file always wins. An override cannot
change where a destination leads. An override for an addon that is not installed does nothing
until the addon registers the id.

Where several have the same `order`, the lobby comes first, then the config file's destinations in
the file's order, then the addons' in the order they registered.

## Configuration

The config file is `addons/hub.config.json`. The hub reads an edit without a restart. It checks
every setting and entry and writes what it left out to the content log once. A setting or an entry
with a problem keeps the value it last had without one. A new entry leaves out the field it cannot
read, and is left out itself when it lacks its `name` or `level`. An entry whose `permission` cannot be read is never opened to
everyone: a destination of the file's own is left out, and an override hides the destination.

```json
{
    "lobby": "lobby",
    "alwaysStartInLobby": false,
    "selector": { "item": "minecraft:compass", "slot": 4, "name": "Destinations" },
    "destinations": {
        "survival": {
            "name": "Survival",
            "description": "The shared survival world",
            "icon": "textures/blocks/grass_side_carried",
            "level": "survival",
            "order": 10
        },
        "creative": { "name": "Creative", "level": "creative", "toSpawn": true, "permission": "hub.creative" },
        "hearthlands:main": { "name": "Hearthlands", "order": -10 },
        "hub:lobby": { "name": "Spawn" }
    }
}
```

| Key | What it does |
| --- | --- |
| `lobby` | The lobby, by level name or UUID. The `level-name` level when left out, or when the level named is not attached. |
| `alwaysStartInLobby` | `true` sends every login outside the lobby to the lobby. <!-- fact:addons.hub.alwaysStartInLobby -->`false`<!-- /fact --> by default. |
| `selector` | The item, the hotbar slot from 0 to 8 and the name of the selector item. `false` gives no item. |
| `destinations` | The destinations and overrides, by id. |

Every entry may set these fields:

<!-- fact:addons.hub.sharedFields -->
| Field         | What it does                                                                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`        | The text on the selector's button. A destination of the file's own needs one.                                                                                                  |
| `description` | A second line under the name.                                                                                                                                                  |
| `icon`        | A texture path for the button, such as `textures/items/compass`.                                                                                                               |
| `permission`  | A node a player must hold to see and use the destination, spelled as `permissions.json` spells one, such as `hub.staff` or `rpg.*`. On an override it adds to the addon's own. |
| `order`       | Where it sorts. Lower comes first, and `0` when left out.                                                                                                                      |
| `hidden`      | `true` leaves it out of the selector.                                                                                                                                          |
<!-- /fact -->

A destination of the file's own also sets:

<!-- fact:addons.hub.targetFields -->
| Field     | What it does                                                                                        |
| --------- | --------------------------------------------------------------------------------------------------- |
| `level`   | The level it leads to, by name or UUID. Needed.                                                     |
| `toSpawn` | `true` sends the player to the level's spawn. Otherwise they go back to where they last were there. |
<!-- /fact -->

## Commands

`/hub` opens the selector. `/hub destination <action>` changes the destinations:
<!-- fact:addons.hub.actions -->`list`, `add`, `remove`, `edit`, `move` and `reset`<!-- /fact -->.
It needs the permission node <!-- fact:addons.hub.permission -->`hub.command.destination`<!-- /fact -->,
which operators hold. The console may run it too.

Each change is written to the config file through the same path an edit takes, so it outlives a
restart. It runs on the next tick against the file as it is then, so it keeps an edit saved
since, and the command answers once the file is written, or says it could not be. A command aimed at an addon's destination, or the lobby, writes an override and never
changes the addon.

<!-- fact:addons.hub.commands -->
| Command                                      | What it does                                                                                                                                                                                                                                       |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/hub destination list`                      | Lists every destination in the selector's order: its id, where it leads, where it comes from, and whether an override applies. Overrides of destinations no addon registered come last.                                                            |
| `/hub destination add <id> <level> [name]`   | Adds a destination of the file's own. Its id is 1 to 64 lowercase letters, digits, `_` and `-`, starting with a letter. The name is the id unless you give one.                                                                                    |
| `/hub destination remove <id>`               | Removes a destination of the file's own. An addon's destination is hidden with an override.                                                                                                                                                        |
| `/hub destination edit <id> <field> <value>` | Changes one field. `none` clears a field that may be empty. On an addon's destination or the lobby it drops that field from the override, so the destination's own value shows again; a cleared `permission` leaves the addon's own node in force. |
| `/hub destination move <id> <position>`      | Moves a destination to a place in the list, counting from 1, and writes the orders that change.                                                                                                                                                    |
| `/hub destination reset <id>`                | Drops the override of an addon's destination.                                                                                                                                                                                                      |
<!-- /fact -->

`edit` takes these fields:

<!-- fact:addons.hub.fields -->
| Field         | Value                                                                            |
| ------------- | -------------------------------------------------------------------------------- |
| `name`        | the name on the button                                                           |
| `description` | a line under the name, or none                                                   |
| `icon`        | a texture path such as textures/items/compass, or none                           |
| `permission`  | a node a player must hold, or none                                               |
| `order`       | a number; lower sorts first                                                      |
| `hidden`      | true or false                                                                    |
| `level`       | the level it leads to, by name or UUID (the config file's own destinations only) |
| `tospawn`     | true to arrive at the level's spawn (the config file's own destinations only)    |
<!-- /fact -->

## Registering a destination from an addon

The hub provides the service <!-- fact:addons.hub.service -->`hub:destinations`<!-- /fact -->,
version <!-- fact:addons.hub.serviceVersion -->`1.0.0`<!-- /fact -->, through
`@jsprismarine/services`. A pack gets it once every pack has loaded, on `worldLoad`, and calls
`register` with the destination's plain data and up to two callbacks:

```js
import { world } from '@minecraft/server';

world.afterEvents.worldLoad.subscribe(async () => {
    let services;
    try {
        services = await import('@jsprismarine/services');
    } catch {
        return; // a server without the registry
    }
    const hub = services.get('hub:destinations', '^1.0.0');
    // A level destination: the hub moves the player.
    hub.call('register', { id: 'arena:main', name: 'Arena', level: 'arena', toSpawn: true });
    // A destination that needs setup: the pack moves the player itself.
    hub.call(
        'register',
        { id: 'worlds:mine', name: 'My world', description: 'Your own world' },
        (playerId) => {
            // Start the work and return nothing: the call answers at once, and a Promise cannot
            // cross between packs. Handle the work's errors here, since the hub never sees them.
            void createAndSend(playerId).catch((error) => console.warn(String(error)));
        },
        (playerId) => true // who may see it
    );
});
```

The callbacks take the player's entity id; `world.getEntity(playerId)` finds the player. Each
returns at once with plain data: `travel` returns nothing and `canVisit` a boolean. An `async`
function returns a Promise, which the registry refuses to carry, so the hub sees the call fail.
The service's methods:

| Method | What it does |
| --- | --- |
| `register(destination, travel?, canVisit?)` | Adds a destination, or replaces one of the same id. `destination` holds `id`, `name`, and optionally `description`, `icon`, `permission`, `order`, `level` and `toSpawn`. It needs `level` or `travel`. `canVisit` returns whether a player may see and use it. Throws for an id outside `namespace:name`, the hub's own `hub:` namespace, or a missing name. |
| `unregister(id)` | Removes a destination the pack registered. |
| `list()` | Every destination as plain data: `id`, `source`, `name`, `description`, `icon`, `order`, `hidden` and `overridden`. |
| `open(playerId)` | Opens the selector for a player in the pack's level, as an NPC might. |

Each level runs its own copy of every pack, so a destination exists in the levels whose packs
register it. Install a pack that registers destinations in every level, as an addon is, so `/hub`
lists it everywhere.

## Installing it

From the server console:

```text
addon install hub
```

It needs JSPrismarine <!-- fact:addons.hub.minServer -->0.28.1<!-- /fact --> or newer. On Bedrock
Dedicated Server the pack loads, and `/hub` says it needs JSPrismarine.

## What it cannot do yet

- A destination leads to where the player last was in a level, or to its spawn, not to a position
  you choose ([#4205](https://github.com/JSPrismarine/JSPrismarine/issues/4205)).
- Addons register destinations through `@jsprismarine/services`. On a server without that module
  the hub has the lobby and the config file's destinations only.
- `/hub destination list` shows that an addon registered a destination, not which pack did: the
  registry does not tell a provider who called it.
