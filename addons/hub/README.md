# Hub

A lobby that leads to the other levels on the server. Players open a destination selector with
`/hub` or the selector item and pick where to go. The owner defines destinations in the config
file or with commands, and other addons register their own. The hub also hands out a set inventory
and keeps players inside an area, in the lobby or in any other level.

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

<!-- fact:addons.hub.configKeys -->
| Key                  | What it does                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `lobby`              | The lobby, by level name or UUID. The `level-name` level when left out, or when the level named is not attached. |
| `alwaysStartInLobby` | `true` sends every login outside the lobby to the lobby. `false` by default.                                     |
| `selector`           | The item, the hotbar slot from 0 to 8 and the name of the selector item. `false` gives no item.                  |
| `destinations`       | The destinations and overrides, by id.                                                                           |
| `levels`             | The inventory and the bounds of single levels ([below](#levels-in-the-config-file)).                             |
<!-- /fact -->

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

## Inventories

A level can give every player who arrives the same items in the same slots. Stand in the level,
arrange your own inventory and armor the way players should get them, and run
`/hub inventory save`. The hub leaves its selector item out of what it saves, and gives it as
before in the slot `selector` names, or in the next free one when your layout uses that slot.

Players get the items when they join in the level, arrive there from another, or respawn there.
Without clearing, the hub gives an item only to a player who does not hold it, tops up a stack that
ran low, and puts it in a free slot when something of the player's is in its place. These
settings clear the inventory, the armor and the offhand:

- `clearOnArrival` empties them before the items go in, so players have those items and nothing
  else. It applies to joining and arriving, not to a respawn.
- `clearOnLeave` takes away what players hold in the level when they move to another, picked up
  there or given by the hub.

Each level keeps its own inventory for a player, so what they hold in survival is safe while they
are in the lobby. Levels in one
[`player-data-groups`](../../docs/data-driven/dimensions.md#the-runtime-model) group share the parts
the group lists, and the inventory, the armor and the offhand are each a part of their own. For a
shared part `clearOnArrival` empties the only one they have, and `clearOnLeave` is what keeps the
lobby's items out of the other levels. Nothing is put back afterward, so check which parts your groups
share first.

`/hub inventory` needs the permission node
<!-- fact:addons.hub.inventoryPermission -->`hub.command.inventory`<!-- /fact -->, which operators hold. It acts on the level you are in:

<!-- fact:addons.hub.inventoryCommands -->
| Command                                       | What it does                                                           |
| --------------------------------------------- | ---------------------------------------------------------------------- |
| `/hub inventory save`                         | Makes what you hold and wear now what every player gets in this level. |
| `/hub inventory clearonarrival <true\|false>` | Whether players arrive in this level with nothing but those items.     |
| `/hub inventory clearonleave <true\|false>`   | Whether what they hold here is gone once they leave.                   |
| `/hub inventory clear`                        | Removes the level's items and both settings.                           |
<!-- /fact -->

## Bounds

A level can have an area players stay in. A player who leaves it, by walking, flying or falling, is
back at the level's spawn at once. They come back as from a respawn, with full health, no fire
and no effects, but they did not die: there is no death screen, and they keep their items.

Bounds live in the [config file](#levels-in-the-config-file). Each limit can be left out,
so `{ "min": { "y": 50 } }` catches only those who fall.

With [WorldEdit](../worldedit/README.md) installed there are commands too. Select the area with its wand
and run `/hub bounds set`, or `/hub bounds set xz` to limit how far players go at any height.

Players in creative and spectator mode may leave, so builders can work outside. Bounds apply in one
dimension of the level. The hub ignores bounds that leave out the level's spawn, and says so in the
log.

`/hub bounds` is there only with WorldEdit installed. It needs the permission node <!-- fact:addons.hub.boundsPermission -->`hub.command.bounds`<!-- /fact -->. It acts on the level you
are in:

<!-- fact:addons.hub.boundsCommands -->
| Command                  | What it does                                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `/hub bounds set [axes]` | Keeps players inside the area you selected with WorldEdit. `axes` names the axes to limit, such as `xz` for any height. |
| `/hub bounds show`       | Shows the bounds of this level.                                                                                         |
| `/hub bounds clear`      | Removes them.                                                                                                           |
<!-- /fact -->

## Levels in the config file

Both settings live under `levels`, by level name, by UUID, or as
<!-- fact:addons.hub.lobbyKey -->`hub:lobby`<!-- /fact --> for whichever level is the lobby:

```json
{
    "levels": {
        "hub:lobby": {
            "inventory": {
                "clearOnArrival": true,
                "clearOnLeave": true,
                "items": [
                    { "slot": 0, "item": "minecraft:clock", "name": "§eWelcome", "lock": "slot" },
                    { "slot": 8, "item": "minecraft:firework_rocket", "amount": 16 },
                    { "slot": "chest", "item": "minecraft:elytra", "keepOnDeath": true }
                ]
            },
            "bounds": {
                "min": { "x": -100, "y": 50, "z": -100 },
                "max": { "x": 100, "z": 100 }
            }
        },
        "minigames": {
            "inventory": { "clearOnArrival": true }
        }
    }
}
```

`min` and `max` name blocks, both inside. `bounds` also takes a `dimension`,
<!-- fact:addons.hub.boundsDimension -->`minecraft:overworld`<!-- /fact --> when left out. Each item takes these fields:

<!-- fact:addons.hub.itemFields -->
| Field          | What it does                                                                                |
| -------------- | ------------------------------------------------------------------------------------------- |
| `slot`         | 0 to 35, where 0 to 8 is the hotbar, or `head`, `chest`, `legs`, `feet`, `offhand`. Needed. |
| `item`         | The item id, such as `minecraft:iron_sword`. Needed.                                        |
| `amount`       | How many. 1 when left out.                                                                  |
| `name`         | The name it shows.                                                                          |
| `lore`         | A list of lines under the name.                                                             |
| `lock`         | `slot` keeps it where it is, and `inventory` lets the player move it but not drop it.       |
| `keepOnDeath`  | `true` keeps it through death.                                                              |
| `enchantments` | Levels by enchantment id, such as `{ "sharpness": 3 }`.                                     |
<!-- /fact -->

Potions, written books and other items whose contents are more than these fields come out empty.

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

It needs JSPrismarine <!-- fact:addons.hub.minServer -->0.30.4<!-- /fact --> or newer. On Bedrock
Dedicated Server the pack loads, and `/hub` says it needs JSPrismarine.

## What it cannot do yet

- A destination leads to where the player last was in a level, or to its spawn, not to a position
  you choose ([#4205](https://github.com/JSPrismarine/JSPrismarine/issues/4205)).
- Addons register destinations through `@jsprismarine/services`. On a server without that module
  the hub has the lobby and the config file's destinations only.
- `/hub destination list` shows that an addon registered a destination, not which pack did: the
  registry does not tell a provider who called it.
