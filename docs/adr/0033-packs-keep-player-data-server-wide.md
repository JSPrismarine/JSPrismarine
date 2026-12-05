# Packs keep player data server-wide, by pack and record key

Status: accepted, 2026-12-05

A pack's data about a player lives in the server, not in a level. `playerStore` in
`@jsprismarine/server` keeps JSON entries under two keys: the UUID of the pack whose scripts wrote
them, which the host supplies, and the key the player's saved record is filed under after account
links resolve. Every level's runtime reads the same entries, and they are written on the server's
save cycle into `player-store/<pack UUID>.json` beside `config.json`
([the plan](../plans/shared-player-store.md)).

## Considered options

- Dynamic properties copied between levels. Each level saves its own, so a copy is a second
  source of truth that a crash between two level saves can split.
- The `players.identity` key, which permissions use. It names an offline Java player and an
  offline Bedrock player of one name alike, and those two keep separate records. The record key
  tells them apart, and a link resolves it to the primary's in the same place it resolves the
  record.
- A pack-chosen namespace. A pack could write into another's by naming it. The header UUID comes
  from the manifest the host loaded, and a pack cannot change which pack its calls come from.

## Consequences

- Linking moves no data. A linked account uses the primary's entries and gets its own back after
  `/unlink`, as with its saved record.
- Uninstalling a pack leaves its file, so a reinstall or an update with the same header UUID keeps
  its players' data. Removing the data means deleting the file.
- Two packs that share a header UUID share entries. Bedrock refuses two packs with one UUID in a
  world, so this needs a broken install.
