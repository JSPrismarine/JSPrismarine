---
title: Command reference
description: Every command the server answers, what it does, and the permission it needs.
group: Documents
category: Guides
---

# Command reference

JSPrismarine answers <!-- fact:commands.server -->82<!-- /fact --> commands: the vanilla set it implements, plus a few of its own
such as `/tps` and `/version`. The table below lists each one with its description, the permission
node that gates it in `permissions.json` and the permission level it needs. It is generated from the
commands the server registers, so it lists exactly what a server of this version accepts.

## Who can run a command

A player needs two things to run a command, and the table shows both.

The **permission** column is the node in `permissions.json`. A fresh `permissions.json` lets every
player <!-- fact:commands.defaults -->run `/help`, `/link`, `/list`, `/me`, `/plugins`, `/tps`, `/unlink` and `/version`<!-- /fact -->, through the `default` group every player
holds, and grants every operator `*` through the `operator` group, which covers every node. To let
a player run something else, add the node to their user record or to a group they hold; the
[permissions section of the running guide](running.md#permissions) explains the file. A node
ending in `.*` grants a whole scope, so `minecraft.command.*` grants every vanilla command, and a
leading `-` takes a node away. The node of a command is checked for the player who typed the
line, and so is the node of every command the line reaches through `/execute ... run` or a
function, so holding `minecraft.command.execute` does not stand in for the node of the command it
runs. A command block and a command a behavior pack script runs have no typing player and run
with the level a game director has, so neither reaches a command above level 1, such as `/op` or
`/stop`, even through `/execute ... run`. Both reach `/kick` and `/reload`, which Bedrock Dedicated
Server and Java Edition give that level. A script's command above that level succeeds 0 times, as
on Bedrock Dedicated Server. A function tag runs at the console's level.

A command an addon's script registers, such as `/jsp:tpsbar`, is not in the table. Its node is its
full name, `jsp:tpsbar`. When no entry names that node, the level the script asked for decides, as
on Bedrock Dedicated Server, so a command registered for game directors needs an operator or a
`level` meta. An entry that grants the node lets a player run the command at any level, and a
negation takes the command away, even from an operator. Granting `jsp:tpsbar` to the `default`
group lets every player run `/tpsbar`. Each addon's page in the [marketplace](../addons/README.md) lists the
commands it registers, with each one's node, level and who runs it on a fresh server. A page has no
list when the addon's listing records no commands: a version published before listings recorded
them, or one whose scripts the build could not run, keeps that listing until its author publishes a
new version.

The **level** column is the command's permission level, which follows the edition the line is
written in: the level Bedrock Dedicated Server gives the command for a Bedrock line, and the level
Java Edition's command report gives it for a Java line, with Java's game masters at level 1 and its
admins at level 2. A player runs
at level 0 unless a `level` meta in `permissions.json` raises it, an operator at 4 and the console
at 5, so a command at level 1 or above needs an operator or a `level` even when a permission node
allows it. A command at level 5 runs on the console only: no
player sees it, and an operator who types it is told it needs a higher level. `/update` and
`/restart` belong to the console too. They sit at level 0 so that you can let a player run one,
but only a permission entry that names the node does that. An operator's `*` doesn't count,
because restarting the server is a decision for whoever runs the machine.
[Updates](updates.md#console-commands) explains both.
`/help` follows both columns: it lists only the commands, subcommands and forms the player may
run, and answers `/help <command>` for one they may not run as it answers for a command that
doesn't exist. The console's `/help` lists every command. On a Java Edition client, clicking a
command name or its usage puts that command in the chat box, clicking the previous and next page
arrows opens the adjacent page, and hovering over either explains what the click does. The terminal
UI does the same with a mouse click: a command name fills the command line, a page arrow runs
`/help` for that page, a link opens in the browser, and a copy click puts the text on the clipboard.
A Bedrock client gets the same page as plain chat without clicks.
The **granted to**
column puts the two together for a fresh server: who can run the command before you change
anything.

For how the server parses commands, what differs from Bedrock Edition and how to run functions from
a datapack, see [Commands and functions](../data-driven/commands.md).

## Commands and Xbox achievements

A Bedrock client earns Xbox achievements only in a world it was told has cheats off, and in such a
world it refuses to send a command the server listed as a cheat. With `xbox-achievements` on, the
default in [`config.json`](running.md#configuration), JSPrismarine tells every client that cheats
are off and lists every command as one that is not a cheat. Operators keep `/gamemode`, `/give`
and the rest, and earn achievements as well, which a Bedrock Dedicated Server does not allow.
The columns above still decide who may run what. Each client checks only its own game mode, so a
player in creative mode earns nothing while the players around them keep earning.

A client works out most achievements from what it sees, but a few depend on what only the server
knows. As a Bedrock Dedicated Server does, JSPrismarine tells a player's client when a blow from
that player killed a mob, when an entity killed that player, and when a command the player sent
succeeded. The client passes these events on to Mojang.

Set `xbox-achievements` to `false` to tell every client that cheats are on. Nobody earns
achievements then, and the server tells clients none of these events.

A command still records whether it is a cheat: Mojang's metadata marks the vanilla ones, an
addon's script passes `cheatsRequired` to `customCommandRegistry.registerCommand`, and server code
passes `requiresCheats` to `CommandRegistry.register`. The flag changes nothing a client sees
while every command goes out as not a cheat.

## Permissions

`/perms` manages the groups and users of `permissions.json`, which
[the running guide](running.md#permissions) describes. A target is a selector that names one online
player, such as `@p`, or a name: an online player's, one the file knows, or one a player joined
under recently, which [the user cache](running.md#the-user-cache) matches in any case. A name that
names more than one player is refused with the forms the command takes instead: `xbox:Steve`, `java:Steve` or
`offline:Steve` picks a platform, and `xbox:2535428842768200`, the key itself, picks one of two
stored accounts of one kind that share a name. A qualified value is read as a key first, an online
player's, a stored user's or a cached one's, and as a name only when it is nobody's key. The refusal lists each
candidate by its key. That spelling is command syntax only and never appears in a file. `[expires]` is an
ISO 8601 instant such as `2027-01-01T00:00:00Z`, or a duration from now: `90s`, `45m`, `12h`, `30d`
or `2w`.

```text
/perms user <target> info
/perms user <target> permission set <node> [expires]
/perms user <target> permission unset <node>
/perms user <target> group add <group> [expires]
/perms user <target> group remove <group>
/perms user <target> meta set <key> <value>
/perms user <target> meta unset <key>
/perms group list
/perms group create <group>
/perms group delete <group>
/perms group <group> info
/perms group <group> permission set <node> [expires]
/perms group <group> permission unset <node>
/perms group <group> parent add <group>
/perms group <group> parent remove <group>
/perms group <group> weight <n>
/perms group <group> meta set <key> <value>
/perms group <group> meta unset <key>
/perms reload
```

The command is gated by <!-- fact:permissions.perms.node -->`jsprismarine.command.perms`<!-- /fact -->, and each subcommand by a node under
it named by its words: <!-- fact:permissions.perms.subcommandNodes -->`jsprismarine.command.perms.user.info`, `jsprismarine.command.perms.user.permission.set`, `jsprismarine.command.perms.user.permission.unset`, `jsprismarine.command.perms.user.group.add`, `jsprismarine.command.perms.user.group.remove`, `jsprismarine.command.perms.user.meta.set`, `jsprismarine.command.perms.user.meta.unset`, `jsprismarine.command.perms.group.list`, `jsprismarine.command.perms.group.create`, `jsprismarine.command.perms.group.delete`, `jsprismarine.command.perms.group.info`, `jsprismarine.command.perms.group.permission.set`, `jsprismarine.command.perms.group.permission.unset`, `jsprismarine.command.perms.group.parent.add`, `jsprismarine.command.perms.group.parent.remove`, `jsprismarine.command.perms.group.weight`, `jsprismarine.command.perms.group.meta.set`, `jsprismarine.command.perms.group.meta.unset` and `jsprismarine.command.perms.reload`<!-- /fact -->. The bare
`jsprismarine.command.perms` covers every subcommand, and an operator and the console run every
one. The check reads the player who typed the command, so `/execute as` lends nobody another
player's authority.

Give the bare node only to people you would make operators. A player who holds `user.permission
set`, `user.group add`, `user.meta set` or either `group ... set` can raise their own permissions
with it, so a negation of one subcommand does not keep the others in check. For a moderator who
should only look, grant the bare node and negate the writing subcommands, or wait for a role that
needs no `/perms` at all and give them the commands directly.

## Addons

`addon` installs, updates, lists and removes addons: the optional behavior packs JSPrismarine and
other repositories publish, and the resource packs, `.mcaddon` archives and worlds people share. It runs on the console only, typed on the terminal or sent through the
remote console, so nobody adds code to a server from inside the game.

| Subcommand                          | What it does                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------ |
| `addon list`                        | Lists each addon, its version, where it came from, its packs and the addons that need it.  |
| `addon install <addon> [as <name>]` | Installs the newest version the addon allows, and the addons it needs, and loads them.     |
| `addon update [name]`               | Moves each addon, or the one named, to the newest version in range.                        |
| `addon remove <name>`               | Removes the addon, and the dependencies nothing else needs, unless another addon needs it. |
| `addon sync`                        | Installs and removes addons until the folder matches the two files.                        |

`<addon>` takes one of these forms:

- `tps-bar`: an addon from <!-- fact:addons.defaultSource -->`JSPrismarine/JSPrismarine`<!-- /fact -->, JSPrismarine's own source.
- `owner/repo/name`: an addon from another GitHub repository that publishes an index on its
  <!-- fact:addons.releaseTag -->`addons`<!-- /fact --> release.
- Either of those followed by `@` and a range: `tps-bar@^1.0.0` takes any `1.x.x` from `1.0.0` on,
  `@~1.2.0` takes patches of `1.2`, `@1.2.3` takes that version only and `@*` takes any. Without a
  range, the install records `^` and the version it installed.
- An `https:` URL of an archive. No index lists it, so the console says that no hash checked the
  download, and the lock records the hash of what was downloaded.
- A path that starts with `./`, `../` or `/`, or ends in
  <!-- fact:addons.archiveExtensions -->`.mcpack`, `.mcaddon`, `.mcworld`, `.mctemplate` or `.mcproject`<!-- /fact -->. A folder is
  linked rather than copied, so an edit to it shows after `/reload`. An archive installs every
  behavior and resource pack it holds and imports its worlds as detached levels; an `.mcproject`
  is refused. [What an archive installs](installing-addons.md#what-an-archive-installs) has the
  details.

Players see what is installed with `/plugins`, or `/pl`, as on Spigot and Paper. It prints the
count and then the installed addons under an `Addons` heading, each name in green. Like Spigot and
Paper, every player may run it.

An archive you place in the `addons/` folder installs at the next start, `/reload` or
`addon sync`, as if you had installed its path.

The server's folder holds what was asked for and what it resolved to, beside `config.json`:
<!-- fact:addons.requestFile -->`addons.json`<!-- /fact --> keys each addon by its local name with the source and range
it came from, and you may edit it by hand. <!-- fact:addons.lockFile -->`addons.lock.json`<!-- /fact --> records the version,
URL and SHA-256 each one installed, and only the command writes it. The local name is also the
addon's folder under <!-- fact:addons.directory -->`addons/`<!-- /fact -->, so two repositories' addons of the same name
install side by side when the second takes `as <name>`.

`addon update` changes a locked version. So does a sync after you edit `addons.json`: an entry
whose source, name or range no longer allows its lock resolves again and locks the newest version
it allows, so changing `^1.0.0` to `^2.0.0` moves the addon to `2.x` on the next sync or start.
At startup, on `/reload` and on `addon sync`, the server installs a locked addon whose folder is missing from
its locked URL and refuses a download whose hash is no longer the one locked. It resolves and
locks an entry of `addons.json` with no lock, and removes a locked addon `addons.json` no longer
names. A server copied to another machine without its
`addons/` folder gets the same addons back, except one installed from a path outside the server's
folder: copy that folder too, at the same path, or change its `path` in `addons.json` to where the
folder is now and run `addon sync`.

An install or a removal reloads the behavior pack scripts with the new list of packs, so no restart
is needed for scripts. A pack that also has blocks, items, entities or other data loads that part
at the next restart, and the console says so.

## Every command

Aliases are listed after the command they run; `/tp` parses the same arguments as `/teleport` and
does the same thing.

<!-- fact:commands.reference.table -->
| Command                    | Description                                                                                               | Permission                          | Level | Granted to  |
| -------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------- | ----- | ----------- |
| `/addon`                   | Installs, updates, lists and removes addons. Only the console runs it.                                    | `jsprismarine.command.addon`        | 5     | The console |
| `/aimassist`               | Enable Aim Assist                                                                                         | `minecraft.command.aimassist`       | 1     | Operators   |
| `/allowlist`, `/whitelist` | Manages the server allowlist.                                                                             | `minecraft.command.allowlist`       | 4     | Operators   |
| `/ban`                     | Ban a player.                                                                                             | `minecraft.command.ban`             | 2     | Operators   |
| `/camerashake`             | Applies shaking to the players' camera.                                                                   | `minecraft.command.camerashake`     | 1     | Operators   |
| `/clear`                   | Removes items from inventories.                                                                           | `minecraft.command.clear`           | 1     | Operators   |
| `/clearspawnpoint`         | Removes the spawn point for a player.                                                                     | `minecraft.command.clearspawnpoint` | 1     | Operators   |
| `/clone`                   | Copies a region of blocks.                                                                                | `minecraft.command.clone`           | 1     | Operators   |
| `/damage`                  | Applies damage to entities.                                                                               | `minecraft.command.damage`          | 1     | Operators   |
| `/data`                    | Reads and writes NBT.                                                                                     | `minecraft.command.data`            | 1     | Operators   |
| `/daylock`                 | Locks and unlocks the day-night cycle.                                                                    | `minecraft.command.daylock`         | 1     | Operators   |
| `/debug`                   | Debug output.                                                                                             | `jsprismarine.command.debug`        | 4     | Operators   |
| `/deop`                    | Revokes operator status.                                                                                  | `minecraft.command.deop`            | 2     | Operators   |
| `/difficulty`              | Changes the difficulty.                                                                                   | `minecraft.command.difficulty`      | 1     | Operators   |
| `/effect`                  | Adds or removes status effects.                                                                           | `minecraft.command.effect`          | 1     | Operators   |
| `/enchant`                 | Enchants a held item.                                                                                     | `minecraft.command.enchant`         | 1     | Operators   |
| `/event`                   | Triggers an event for the specified object(s)                                                             | `minecraft.command.event`           | 1     | Operators   |
| `/execute`                 | Runs a command with a changed source, position, rotation or dimension.                                    | `minecraft.command.execute`         | 1     | Operators   |
| `/fill`                    | Fills a region with a block.                                                                              | `minecraft.command.fill`            | 1     | Operators   |
| `/fillbiome`               | Sets the biome of a region.                                                                               | `minecraft.command.fillbiome`       | 1     | Operators   |
| `/fog`                     | Adds or removes fog settings.                                                                             | `minecraft.command.fog`             | 1     | Operators   |
| `/function`                | Runs an mcfunction or a function tag.                                                                     | `minecraft.command.function`        | 1     | Operators   |
| `/gamemode`                | Changes a player's game mode.                                                                             | `minecraft.command.gamemode`        | 1     | Operators   |
| `/gamerule`                | Reads and writes gamerules.                                                                               | `minecraft.command.gamerule`        | 1     | Operators   |
| `/gametest`                | Interacts with gametest.                                                                                  | `minecraft.command.gametest`        | 2     | Operators   |
| `/give`                    | Gives an item to players.                                                                                 | `minecraft.command.give`            | 1     | Operators   |
| `/help`, `/?`              | Shows paged command listings and command syntax.                                                          | `minecraft.command.help`            | 0     | Everyone    |
| `/item`                    | Changes items in a slot.                                                                                  | `minecraft.command.item`            | 1     | Operators   |
| `/kick`                    | Removes a player from the server.                                                                         | `minecraft.command.kick`            | 2     | Operators   |
| `/kill`                    | Kills entities.                                                                                           | `minecraft.command.kill`            | 1     | Operators   |
| `/link`                    | Links your Java Edition and Bedrock Edition accounts into one player.                                     | `jsprismarine.command.link`         | 0     | Everyone    |
| `/list`                    | Lists the players online.                                                                                 | `minecraft.command.list`            | 0     | Everyone    |
| `/locate`                  | Finds the nearest structure, biome or point of interest.                                                  | `minecraft.command.locate`          | 1     | Operators   |
| `/loot`                    | Runs a loot table.                                                                                        | `minecraft.command.loot`            | 1     | Operators   |
| `/me`                      | Sends an action message.                                                                                  | `minecraft.command.me`              | 0     | Everyone    |
| `/op`                      | Grants operator status.                                                                                   | `minecraft.command.op`              | 2     | Operators   |
| `/pardon`                  | Pardon a player.                                                                                          | `minecraft.command.pardon`          | 2     | Operators   |
| `/particle`                | Spawns particles.                                                                                         | `minecraft.command.particle`        | 1     | Operators   |
| `/perms`                   | Manages the groups and users of permissions.json.                                                         | `jsprismarine.command.perms`        | 0     | Operators   |
| `/playanimation`           | Makes one or more entities play a one-off animation.                                                      | `minecraft.command.playanimation`   | 1     | Operators   |
| `/playsound`               | Plays a sound.                                                                                            | `minecraft.command.playsound`       | 1     | Operators   |
| `/plugins`, `/pl`          | Lists the plugins and addons running on the server.                                                       | `jsprismarine.command.plugins`      | 0     | Everyone    |
| `/random`                  | Draws from a reproducible random sequence.                                                                | `minecraft.command.random`          | 0     | Operators   |
| `/recipe`                  | Unlocks or locks recipes.                                                                                 | `minecraft.command.recipe`          | 1     | Operators   |
| `/reload`                  | Reloads the server data.                                                                                  | `minecraft.command.reload`          | 1     | Operators   |
| `/replaceitem`             | Replaces items in inventories.                                                                            | `minecraft.command.replaceitem`     | 1     | Operators   |
| `/restart`                 | Stops the server and starts it again in a new process. Only the console runs it by default.               | `jsprismarine.command.restart`      | 0     | The console |
| `/return`                  | Ends the running function and sets what it returns.                                                       | `minecraft.command.return`          | 1     | Operators   |
| `/ride`                    | Mounts and dismounts entities.                                                                            | `minecraft.command.ride`            | 1     | Operators   |
| `/say`                     | Sends a message to everyone.                                                                              | `minecraft.command.say`             | 1     | Operators   |
| `/schedule`                | Queues a function for later.                                                                              | `minecraft.command.schedule`        | 1     | Operators   |
| `/scoreboard`              | Tracks and displays scores.                                                                               | `minecraft.command.scoreboard`      | 1     | Operators   |
| `/script`                  | Script debugger commands.                                                                                 | `minecraft.command.script`          | 2     | Operators   |
| `/scriptevent`             | Sends an event with an id and a message to the scripts of behavior packs.                                 | `minecraft.command.scriptevent`     | 1     | Operators   |
| `/setblock`                | Places one block.                                                                                         | `minecraft.command.setblock`        | 1     | Operators   |
| `/setworldspawn`           | Moves the world spawn.                                                                                    | `minecraft.command.setworldspawn`   | 1     | Operators   |
| `/spawnpoint`              | Moves a player spawn point.                                                                               | `minecraft.command.spawnpoint`      | 1     | Operators   |
| `/spreadplayers`           | Spreads players around a point.                                                                           | `minecraft.command.spreadplayers`   | 1     | Operators   |
| `/stop`                    | Stops the server.                                                                                         | `minecraft.command.stop`            | 4     | Operators   |
| `/stopsound`               | Stops a sound.                                                                                            | `minecraft.command.stopsound`       | 1     | Operators   |
| `/summon`                  | Summons an entity.                                                                                        | `minecraft.command.summon`          | 1     | Operators   |
| `/tag`                     | Adds, removes and lists entity tags.                                                                      | `minecraft.command.tag`             | 1     | Operators   |
| `/teleport`, `/tp`         | Teleports entities.                                                                                       | `minecraft.command.teleport`        | 1     | Operators   |
| `/tell`, `/msg`, `/w`      | Sends a private message.                                                                                  | `minecraft.command.tell`            | 0     | Operators   |
| `/tellraw`                 | Sends a rawtext message.                                                                                  | `minecraft.command.tellraw`         | 1     | Operators   |
| `/testfor`                 | Counts entities matching specified conditions.                                                            | `minecraft.command.testfor`         | 1     | Operators   |
| `/testforblock`            | Tests whether a certain block is in a specific location.                                                  | `minecraft.command.testforblock`    | 1     | Operators   |
| `/testforblocks`           | Tests whether the blocks in two regions match.                                                            | `minecraft.command.testforblocks`   | 1     | Operators   |
| `/tick`                    | Queries or changes the tick rate, freezes the world, steps it or sprints.                                 | `minecraft.command.tick`            | 2     | Operators   |
| `/tickingarea`             | Add, remove, or list ticking areas.                                                                       | `minecraft.command.tickingarea`     | 1     | Operators   |
| `/time`                    | Changes or queries the world time.                                                                        | `minecraft.command.time`            | 1     | Operators   |
| `/title`                   | Shows a title, subtitle or action bar.                                                                    | `minecraft.command.title`           | 1     | Operators   |
| `/titleraw`                | Controls screen titles with JSON messages.                                                                | `minecraft.command.titleraw`        | 1     | Operators   |
| `/tps`                     | This command will show TPS (ticks per second) averages of your server from the last 1, 5, and 15 minutes. | `jsprismarine.command.tps`          | 0     | Everyone    |
| `/transfer`                | Sends players to another server.                                                                          | `minecraft.command.transfer`        | 2     | Operators   |
| `/unlink`                  | Undoes the link between your Java Edition and Bedrock Edition accounts.                                   | `jsprismarine.command.unlink`       | 0     | Everyone    |
| `/update`                  | Checks for a newer JSPrismarine now. Only the console runs it by default.                                 | `jsprismarine.command.update`       | 0     | The console |
| `/version`, `/about`       | Displays general server information.                                                                      | `jsprismarine.command.version`      | 0     | Everyone    |
| `/weather`                 | Changes the weather.                                                                                      | `minecraft.command.weather`         | 1     | Operators   |
| `/world`                   | Lists, creates, attaches and detaches the server's levels, and moves players between them.                | `jsprismarine.command.world`        | 0     | Operators   |
| `/worldborder`             | Manages the world border.                                                                                 | `minecraft.command.worldborder`     | 1     | Operators   |
| `/xp`, `/experience`       | Adds, sets or queries experience.                                                                         | `minecraft.command.xp`              | 1     | Operators   |
<!-- /fact -->
