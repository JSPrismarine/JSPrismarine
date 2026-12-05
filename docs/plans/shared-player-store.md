# A player store that every level shares

Started 2026-12-05. The decision behind it is
[ADR 0033](../adr/0033-packs-keep-player-data-server-wide.md).

## Goal

A pack keeps data about a player that follows them into every level and onto both editions. A
character, a purchase or a quest log written while a player is in one level reads back after
they move to another level, and after they log in on the other edition with a linked account.

Dynamic properties cannot do this. `world.setDynamicProperty` is saved with the level, so each
level has its own copy, and a pack that runs in two levels sees two worlds.

## Shape

`playerStore` in `@jsprismarine/server`:

```ts
playerStore.get(player: Player, key: string): unknown;
playerStore.set(player: Player, key: string, value: unknown): void;
playerStore.delete(player: Player, key: string): boolean;
playerStore.keys(player: Player): readonly string[];
```

- The pack never names itself. The host fills in the UUID from the header of the pack whose
  scripts made the call, so one pack cannot read or write another's data.
- A value is JSON: `null`, a boolean, a finite number, a string, an array or a plain object of
  them. Anything else throws a `TypeError` that names the path to the bad value. `get` answers a
  frozen copy, so changing it changes nothing stored.
- An entry, its key and its value as UTF-8 JSON, is at most 32 KiB. One pack's entries for one
  player are at most 256 KiB together. A write over either limit throws a `RangeError` and changes
  nothing. Both values live in the code and reach the guide as docs facts.
- The player must be online. A store for an offline player's key is future work below.

## Decisions

**Player key.** The key the server files the player's saved record under, after links resolve
(`playerKeyOf` in `playerIdentity.ts`): the XUID, `java:` and the profile UUID, or the name on an
offline-mode server. A linked account plays as its primary, so its logins read and write the
primary's entries. That is what happens to the saved record, the permissions and the operator
status, so a pack never sees an account that is one player for permissions and two for its data.

**Linking and unlinking.** Linking moves nothing. The linked account's own entries stay on disk
under its own key, unread while the link lasts. After `/unlink` the account reads its own entries
again, as they were before the link, and what it wrote while linked stays with the primary. A
merge would need a rule for two values under one key, and only the pack knows that rule.

**On disk.** One file per pack, `player-store/<pack UUID>.json` beside `config.json`:

```json
{ "pack": "My Pack", "players": { "2535428842768200": { "coins": 12 } } }
```

`pack` is the header name when the file was last written, for a person reading the folder. The
server owns the file and rewrites it whole, through a temporary file renamed into place. A file
that does not parse stops the server with an error naming it, as the other data files do.

**Saving.** Writes change memory. The files of packs whose entries changed are written on the
server's save cycle: every autosave interval of the server's tick (`AUTO_SAVE_INTERVAL_TICKS`,
the one each level's autosave runs at), on a management `minecraft:server/save`, and when the
server stops, after the scripts have stopped. A crash loses the changes since the last save that
succeeded: one interval while saves succeed, more after a save that failed.

**Uninstalling a pack.** Its file stays. Installing the pack again, or a newer version with the
same header UUID, finds its entries. Deleting `player-store/<uuid>.json` while the server is
stopped removes them.

**Errors.** `ScriptHostErrors.JspModuleArgument` for a key that is not a non-empty string or a
value that is not JSON, and `PrismarineServerErrors.PlayerStoreEntryTooLarge` and
`PlayerStorePackFull` for the limits.

## Slices

- [x] The store: limits, keys, load and save, with unit tests.
- [x] The server module and the save cycle.
- [x] `playerStore` in the script module, the guide and the typings.
- [x] A loopback scenario: a value written in one level reads back after a transfer.

## Future work

- Reading and writing an offline player's entries by the key `players.find` answers, for a shop
  that delivers a purchase while the buyer is away. `KnownPlayer.key` is the permission subject,
  which does not tell an offline Java player from an offline Bedrock player of one name, so the
  store would need the record key there too.
- An operator command or management method to clear one pack's entries for one player.
- A file per pack grows with the players who used it. A server with many thousands of players per
  pack may want a file per player per pack.
