---
'@jsprismarine/prismarine': patch
'@jsprismarine/client': patch
---

A Bedrock player's equipped emotes now reach the other players, as Bedrock Dedicated Server sends them, so their clients can download the emotes before the player plays one. The server tells every other Bedrock player of each emote once, the first time any player equips it, and drops a list that names another player or holds more than six emotes. A Java player is told nothing, since Java Edition has no emotes. The client decodes `EmoteList`, an exchange capture writes a uuid as its string, and a new `emote-lists` exchange records what a player and a watcher are sent when they equip emotes.
