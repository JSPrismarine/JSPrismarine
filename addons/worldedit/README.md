# WorldEdit

Selects a box of blocks and fills, replaces, moves, copies or pastes it, with undo. It is a small
version of [WorldEdit](https://enginehub.org/worldedit) for Java Edition servers: its commands have the
same names, arguments and permission nodes, so what you know from there works here, and a command that is
missing is one this addon does not have yet.

## Selecting

Run `//wand` for the wand, a <!-- fact:addons.worldedit.wand -->`minecraft:wooden_axe`<!-- /fact --> unless the config names another item. Left-click a
block with it to set position 1, and right-click one to set position 2. The selection is the box
between the two, both included. Any item of that kind is a wand for players who hold
<!-- fact:addons.worldedit.wandPermission -->`worldedit.selection.pos`<!-- /fact -->, and it breaks no blocks for them. `//pos1` and `//pos2` set the
positions without it, to the block you stand in or to `x,y,z`, such as `//pos1 0,64,-20`.

A selection belongs to you, in the world you are in, until you leave that world.

## Commands

Each command needs its own permission node. Operators hold all of them, and `worldedit.*` in
`permissions.json` gives them to a group.

<!-- fact:addons.worldedit.commands -->
| Command                                           | Also                    | Permission                     | What it does                                                                                  |
| ------------------------------------------------- | ----------------------- | ------------------------------ | --------------------------------------------------------------------------------------------- |
| `//wand`                                          |                         | `worldedit.wand`               | Gives you the wand.                                                                           |
| `//pos1 [coordinates]`                            |                         | `worldedit.selection.pos`      | Sets position 1 to the block you stand in, or to `x,y,z`.                                     |
| `//pos2 [coordinates]`                            |                         | `worldedit.selection.pos`      | Sets position 2.                                                                              |
| `//hpos1`                                         |                         | `worldedit.selection.hpos`     | Sets position 1 to the block you look at.                                                     |
| `//hpos2`                                         |                         | `worldedit.selection.hpos`     | Sets position 2 to the block you look at.                                                     |
| `//sel [selector]`                                | `//desel`, `//deselect` | `worldedit.selection.pos`      | Clears the selection. `cuboid` is the only selector.                                          |
| `//size [-c]`                                     |                         | `worldedit.selection.size`     | Shows the size of the selection.                                                              |
| `//expand <amount> [reverseAmount] [direction]`   |                         | `worldedit.selection.expand`   | Expands the selection, or with `vert` as the amount, to the full height of the world.         |
| `//contract <amount> [reverseAmount] [direction]` |                         | `worldedit.selection.contract` | Contracts the selection toward a direction: `//contract 10 down` takes 10 blocks off the top. |
| `//shift <amount> [direction]`                    |                         | `worldedit.selection.shift`    | Moves the selection, not the blocks in it.                                                    |
| `//outset [-hv] <amount>`                         |                         | `worldedit.selection.outset`   | Expands the selection in every direction.                                                     |
| `//inset [-hv] <amount>`                          |                         | `worldedit.selection.inset`    | Contracts the selection in every direction.                                                   |
| `//set <pattern>`                                 |                         | `worldedit.region.set`         | Sets every block in the selection.                                                            |
| `//replace <from> [to]`                           | `//re`, `//rep`         | `worldedit.region.replace`     | Replaces the blocks the mask `from` names, or with one argument, every block but air.         |
| `//walls <pattern>`                               |                         | `worldedit.region.walls`       | Builds the four sides of the selection.                                                       |
| `//faces <pattern>`                               | `//outline`             | `worldedit.region.faces`       | Builds the walls, the ceiling and the floor of the selection.                                 |
| `//move [-as] [multiplier] [offset] [replace]`    |                         | `worldedit.region.move`        | Moves the blocks in the selection, and leaves air or the pattern `replace`.                   |
| `//stack [-as] [count] [offset]`                  |                         | `worldedit.region.stack`       | Repeats the blocks in the selection.                                                          |
| `//copy`                                          |                         | `worldedit.clipboard.copy`     | Copies the selection to the clipboard.                                                        |
| `//cut [leavePattern]`                            |                         | `worldedit.clipboard.cut`      | Cuts the selection to the clipboard, and leaves air or a pattern.                             |
| `//paste [-aosn]`                                 |                         | `worldedit.clipboard.paste`    | Pastes the clipboard, as far from you as it was when you copied it.                           |
| `/clearclipboard`                                 |                         | `worldedit.clipboard.clear`    | Clears your clipboard.                                                                        |
| `/undo [times]`                                   | `//undo`                | `worldedit.history.undo`       | Undoes your last edit.                                                                        |
| `/redo [times]`                                   | `//redo`                | `worldedit.history.redo`       | Redoes the edit you undid.                                                                    |
| `/clearhistory`                                   | `//clearhistory`        | `worldedit.history.clear`      | Clears your history.                                                                          |
<!-- /fact -->

Flags go anywhere after the command, together or apart: `//stack -as 3 up`.

<!-- fact:addons.worldedit.flags -->
| Command    | Flag | What it does                          |
| ---------- | ---- | ------------------------------------- |
| `//size`   | `-c` | Shows the clipboard in its place.     |
| `//outset` | `-h` | Only horizontally.                    |
| `//outset` | `-v` | Only vertically.                      |
| `//inset`  | `-h` | Only horizontally.                    |
| `//inset`  | `-v` | Only vertically.                      |
| `//move`   | `-a` | Leaves out air.                       |
| `//move`   | `-s` | Moves the selection along.            |
| `//stack`  | `-a` | Leaves out air.                       |
| `//stack`  | `-s` | Moves the selection to the last copy. |
| `//paste`  | `-a` | Leaves out air.                       |
| `//paste`  | `-o` | Pastes where the copy was made.       |
| `//paste`  | `-s` | Selects the pasted blocks.            |
| `//paste`  | `-n` | Selects them without pasting.         |
<!-- /fact -->

A direction is <!-- fact:addons.worldedit.directions -->`up`, `down`, `north`, `south`, `east` or `west`<!-- /fact -->, its first letter, or one from where you look:
<!-- fact:addons.worldedit.relativeDirections -->`me`, `forward`, `right`, `back` or `left`<!-- /fact -->. Commas join several, such as `//expand 10 n,w`. Without one a
command takes the way you look.

An edit runs over several ticks, and you hear when it is done. One runs at a time for each
player. Blocks in chunks that are not loaded are left alone, and the answer counts them.

### Patterns and masks

A pattern is a block such as `stone`, or several with commas between them. A percentage in front
gives a block its share, and brackets set a block's states. A mask names the blocks to replace,
or with `!` in front every block but those. <!-- fact:addons.worldedit.existing -->`#existing`<!-- /fact --> is every block but air.

```text
//set 70%stone,30%andesite
//set oak_log[pillar_axis=x]
//replace dirt,grass_block sand
//replace !air glass
```

## Configuration

The config file is `addons/worldedit.config.json`. WorldEdit reads an edit without a restart.

<!-- fact:addons.worldedit.config -->
| Key         | Default                  | What it does                                                                                 |
| ----------- | ------------------------ | -------------------------------------------------------------------------------------------- |
| `wand`      | `"minecraft:wooden_axe"` | The item the wand is made of.                                                                |
| `maxBlocks` | `250000`                 | The most blocks one command may cover.                                                       |
| `history`   | `10`                     | How many edits each player can undo. The server keeps them in memory until the scripts stop. |
<!-- /fact -->

## Using selections from an addon

WorldEdit provides the service <!-- fact:addons.worldedit.service -->`worldedit:selection`<!-- /fact -->, version
<!-- fact:addons.worldedit.serviceVersion -->`1.0.0`<!-- /fact -->, through
[`@jsprismarine/services`](../../docs/guide/jsprismarine-module.md#call-another-packs-services). List
`worldedit` under `dependencies` in your `addon.json` to have it installed along with yours.

```js
const services = await import('@jsprismarine/services');
const selection = services.get('worldedit:selection', '^1.0.0');

// A command of your addon, run by a player who selected a box first.
const box = selection.call('get', player.id);
if (box === null) player.sendMessage('Select two corners first.');
else claims.push({ owner: player.name, dimension: box.dimension, min: box.min, max: box.max });
```

<!-- fact:addons.worldedit.serviceMethods -->
| Method                                              | What it does                                                                                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get(playerId)`                                     | The box a player selected, as `{ dimension, min, max }` with both corners included, or `null` until they have set both corners.                               |
| `set(playerId, dimension, corner1, corner2)`        | Selects a box for a player, such as an area they are about to edit.                                                                                           |
| `clear(playerId)`                                   | Drops a player's selection.                                                                                                                                   |
| `wand(playerId)`                                    | Gives a player the wand. Returns whether it fit in their inventory. Call it outside before-events.                                                            |
| `fill(dimension, corner1, corner2, pattern, done?)` | Fills a box with a pattern over the next ticks, then calls `done` with `{ changed, skipped }`. Nobody can undo it. Throws for a pattern `//set` would refuse. |
<!-- /fact -->

Players are named by their entity ids, dimensions by ids such as `minecraft:overworld`, and corners
are objects of `x`, `y` and `z`. Each world runs its own copy of every addon, so the service
knows the players and blocks of the world your scripts run in.

## Installing it

From the server console:

```text
addon install worldedit
```

It needs JSPrismarine <!-- fact:addons.worldedit.minServer -->0.30.4<!-- /fact --> or newer, and has not been tried on Bedrock
Dedicated Server.

## What it cannot do

- A copy and an undo hold blocks, not what is in them: a chest comes back empty and a sign blank.
- It has no `//rotate` or `//flip`, no shapes but boxes, no brushes and no schematics.
