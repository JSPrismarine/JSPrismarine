# Multiverse-Portals

Turns any box of blocks into a portal to another world, to a position or to another portal. It
brings [Multiverse-Portals](https://github.com/Multiverse/Multiverse-Portals) from Java
Edition servers to JSPrismarine, beside [Multiverse](../multiverse/README.md).

## Making a portal

With [WorldEdit](../worldedit/README.md) installed:

1. Run `/mvp wand`. Hit one corner of the box with the wand and use it on the opposite corner. Any
   other WorldEdit selection works too.
2. Run `/mvp create gate arena`, where `gate` is the portal's name and `arena` the world it leads to.
3. Step in.

Without WorldEdit there is no `/mvp`. Write the portal into the [config file](#configuration)
instead, and it works as soon as you save.

The box is the portal, whatever blocks are in it: air in a frame, water, or nothing at all. A player
goes through as soon as their feet or head enter it. Whoever arrives inside a portal stays until
they step out and in again, so two portals can lead to each other. Do not fill a portal with the
blocks of a nether or end portal, which take players to those dimensions.

## Commands

`/mvp` is there only with WorldEdit installed. It needs the permission node <!-- fact:addons.multiverse-portals.permission -->`multiverse.portals`<!-- /fact -->, which operators hold.

<!-- fact:addons.multiverse-portals.commands -->
| Command                               | What it does                                                       |
| ------------------------------------- | ------------------------------------------------------------------ |
| `/mvp list`                           | Lists the portals of every world and where each leads.             |
| `/mvp wand`                           | Gives you WorldEdit's wand to select a box with.                   |
| `/mvp create <name> [destination]`    | Makes the box you selected a portal.                               |
| `/mvp to <name> <destination>`        | Changes where a portal leads.                                      |
| `/mvp resize <name>`                  | Moves a portal to the box you selected.                            |
| `/mvp select <name>`                  | Selects the box of a portal in the world you are in.               |
| `/mvp permission <name> <node\|none>` | Lets only holders of a permission node through, or everyone again. |
| `/mvp remove <name>`                  | Removes a portal. Its blocks stay.                                 |
<!-- /fact -->

A destination is one of these:

<!-- fact:addons.multiverse-portals.destinations -->
| Destination           | Where it leads                                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------------------- |
| `<world>`             | The world's spawn, such as `arena`.                                                                             |
| `<world>:<x>,<y>,<z>` | A position in the world's Overworld, such as `arena:0,64,-20`.                                                  |
| `p:<portal>`          | The middle of another portal, such as `p:lobby-gate`.                                                           |
| `here`                | Where you stand now, facing the way you face. Run `/mvp to <name> here` in the world the portal should lead to. |
<!-- /fact -->

## Who may go through

`/mvp permission vip-gate rank.vip` lets only players with that permission node through. Everyone
else is told the portal is not open to them.

Portals keep to Multiverse's rules. A player who is no operator cannot enter a hidden world or a
full one through a portal either.

## Configuration

The portals live in `addons/multiverse-portals.config.json`. You can edit the file by hand, and the
addon reads it without a restart. Worlds go by their names, as in Multiverse's own file, so update
them here after renaming one.

```json
{
    "portals": {
        "gate": {
            "world": "lobby",
            "dimension": "minecraft:overworld",
            "min": { "x": 10, "y": 64, "z": 10 },
            "max": { "x": 12, "y": 67, "z": 10 },
            "to": {
                "world": "arena",
                "location": { "x": 0.5, "y": 70, "z": -20.5 },
                "dimension": "minecraft:overworld",
                "rotation": { "x": 0, "y": 180 }
            },
            "permission": "rank.vip"
        },
        "back": {
            "world": "arena",
            "dimension": "minecraft:overworld",
            "min": { "x": 0, "y": 70, "z": -24 },
            "max": { "x": 2, "y": 73, "z": -24 },
            "to": { "portal": "gate" }
        }
    }
}
```

`to` without a `location` leads to the world's spawn. `rotation` is the pitch as `x` and the yaw as
`y`. The console names a portal the addon could not read.

## Installing it

From the server console:

```text
addon install multiverse-portals
```

This also installs Multiverse, which it needs. WorldEdit is optional, and adds the commands. The addon runs on JSPrismarine
<!-- fact:addons.multiverse-portals.minServer -->0.30.4<!-- /fact --> or newer. On Bedrock Dedicated Server the pack loads and does
nothing.

## What it cannot do

Only players go through. Mobs, items and a player's mount stay behind. Multiverse-Portals' prices
and its lava and water triggers are not here.
