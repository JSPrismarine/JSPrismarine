# Multiverse

Creates worlds and moves players between them, each world with its own game mode, damage, PvP,
hunger and access. It
brings the core of [Multiverse-Core](https://www.spigotmc.org/resources/multiverse-core.390/) from
Java Edition servers to JSPrismarine.

## Worlds

A world is one of the server's levels: a world of its own, with an Overworld, a Nether and an End,
its own spawn, and each player's inventory, health and position in it
([Managing worlds while the server runs](../../docs/guide/running.md#managing-worlds-while-the-server-runs)
describes them). The level `level-name` names is the one players join first. `/mv create` makes a
new level, `/mv unload` detaches one and keeps its files, and `/mv load` brings it back, as
`/world` does. A player moving to another world leaves their inventory behind and picks up the one
they had there, unless the server's `player-data-groups` share it.

Multiverse runs in every level, so `/mv` acts in the world the player who types it is in.

## Commands

`/mv <action>` does everything. Anyone may run
<!-- fact:addons.multiverse.playerActions -->`list`, `info`, `tp`, `spawn`, `who` and `coords`<!-- /fact -->,
and operators and the console also
<!-- fact:addons.multiverse.operatorActions -->`create`, `load`, `unload`, `setspawn` and `modify`<!-- /fact -->.

| Command | What it does |
| --- | --- |
| `/mv list` | Lists the worlds and how many players each has. Operators also see the unloaded ones. |
| `/mv info <world>` | Shows a world's rules and its UUID. |
| `/mv tp <world> [player]` | Sends you, or for an operator another player in your world, to a world's spawn. |
| `/mv spawn` | Sends you to the spawn of the world you are in. |
| `/mv who [world]` | Lists the players in each world, or in one. |
| `/mv coords` | Shows the world and dimension you are in and your position. |
| `/mv create <name> [preset] [seed]` | Creates a world, `minecraft:normal` unless you name another preset such as `minecraft:flat`. A name is 1 to 64 letters, digits, `_` or `-`. |
| `/mv load <world>` | Loads an unloaded world again. |
| `/mv unload <world>` | Saves a world, sends its players to the world players join first, and unloads it. Its files stay. |
| `/mv setspawn` | Makes where you stand the spawn of the world you are in. Stand in its Overworld. |
| `/mv modify <world> <property> <value>` | Changes one rule of a world. |

`create`, `load` and `unload` take a moment. The command answers at once, and the player who ran
it, or the console's log, hears when it is done.

A hidden world is left out of `/mv list` for players, and only operators can enter it. The player
limit binds players who are not operators.

## Rules

`/mv modify` sets these properties, and `none` clears one:

<!-- fact:addons.multiverse.properties -->
| Property       | Value                                            |
| -------------- | ------------------------------------------------ |
| `alias`        | a name to show for the world, or none            |
| `gamemode`     | survival, creative, adventure, spectator or none |
| `hidden`       | true or false                                    |
| `playerlimit`  | a whole number of players, or none               |
| `respawnworld` | a world, or none                                 |
| `damage`       | true or false                                    |
| `pvp`          | true or false                                    |
| `hunger`       | true or false                                    |
<!-- /fact -->

- `gamemode` is the mode a player is put in when they join the server in the world or arrive
  there, operators included. When a player's mode is changed in the world, as with `/gamemode`,
  Multiverse remembers the new mode for that player in that world and puts them back in it on
  every return, after a restart and after `/mv modify` too. Changing them back to the world's
  mode, or the world's mode to theirs, makes them follow the world again. A new `gamemode` also
  reaches the players already in the world.
- `playerlimit` caps how many players `/mv tp` lets in.
- `respawnworld` is the world a player who dies in this one respawns in, at its spawn, when they
  have no bed or respawn anchor. Without it they respawn in the world they died in.
- `damage` set to `false` stops every blow in the world before it lands, to players and mobs alike:
  no health lost, no push, no red flash and no sound. `/kill` still works. The void still removes
  mobs, and a player who falls into it goes back to the world's spawn. Boats and minecarts still
  break.
- `pvp` set to `false` stops what players do to each other, by hand, with a projectile or with a
  potion of harming, and leaves every other damage on. A player can still hurt themselves, which the
  `pvp` game rule stops too.
- `hunger` set to `false` keeps the hunger bar and the saturation under it full. A full bar heals
  fast, so turn the `naturalRegeneration` game rule off as well for a world where wounds last.

Bedrock's own game rules are per world too. `/gamerule` in a world turns off one kind of damage,
such as `fallDamage`, `drowningDamage` or `fireDamage`, and `mobGriefing`, `doWeatherCycle` and the
rest for that world alone.

The rules live in `addons/multiverse.config.json` beside the addon, keyed by each level's name,
which `/mv info` shows. The file's layout is marked with schema version
<!-- fact:addons.multiverse.schemaVersion -->1<!-- /fact -->. You can edit the file by hand:
Multiverse reads a change without a restart, and the console says which fields it could not read.
A config an older release wrote, keyed by each level's UUID, is upgraded in place on load and
keeps its original beside the file. Renaming a level does not move its rules: the config key is
the level's name when it was written, so after a rename update the world key and any
`respawnWorld` value that named the old name.

```json
{
    "schemaVersion": 1,
    "worlds": {
        "sky": { "alias": "Creative", "gamemode": "creative" },
        "lobby": {
            "hidden": true,
            "playerLimit": 20,
            "damage": false,
            "hunger": false,
            "respawnWorld": "sky"
        }
    }
}
```

## Placeholders

Where a pack renders placeholders, such as the [tab list](../tab-list/README.md),
`{multiverse:world}` is the name of the player's world and `{multiverse:alias}` its alias.

## Asking about the worlds from an addon

Multiverse provides the service <!-- fact:addons.multiverse.service -->`multiverse:worlds`<!-- /fact -->,
version <!-- fact:addons.multiverse.serviceVersion -->`1.0.0`<!-- /fact -->, through
[`@jsprismarine/services`](../../docs/guide/jsprismarine-module.md#call-another-packs-services), so a
pack that moves players itself can keep to the hidden worlds and player limits set here:

<!-- fact:addons.multiverse.serviceMethods -->
| Method                     | What it does                                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `refusal(playerId, world)` | Why the player with that entity id may not enter a world, by name or UUID, as a line to show them, or `null` when they may.                   |
| `displayName(world)`       | The world's alias, or its name without one, or `null` for a world that is not loaded.                                                         |
<!-- /fact -->

## Installing it

From the server console:

```text
addon install multiverse
```

It needs JSPrismarine <!-- fact:addons.multiverse.minServer -->0.25.0<!-- /fact --> or newer,
which manages levels while it runs. The pack also loads on Bedrock Dedicated Server, which has one
world, and `/mv` says it needs JSPrismarine there.

## What it cannot do

Multiverse-Core also deletes, copies and regenerates worlds. A world unloaded here keeps its
files. [Multiverse-Portals](../multiverse-portals/README.md) adds portals between worlds.
