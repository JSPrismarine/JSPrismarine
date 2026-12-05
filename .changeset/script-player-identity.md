---
'@jsprismarine/script-host': patch
'@jsprismarine/script-types': patch
'@jsprismarine/prismarine': patch
---

`@jsprismarine/server` gains `players`. `players.identity(player)` reads an online player's key, name, XUID, UUID, edition, protocol version, game version, device operating system, address and port, leaving out what the server does not know. `players.find(query)` looks up a player who has joined, online or not, by key, name, XUID or UUID, from the user cache. The key is the subject the server files permissions and bans under, in the form `/perms` takes, such as `xbox:2535428842768200`, so a pack can keep its own per-player data under the same id. A server without the member leaves it out, so a pack checks with `'players' in jsp`. `ClientConnection.getProtocolVersion` gives the protocol a client speaks, a Java player's included, and a Bedrock login's device keeps the game version its client reports.
