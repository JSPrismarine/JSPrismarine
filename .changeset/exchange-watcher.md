---
'@jsprismarine/client': patch
---

An exchange scenario can join a second player, a watcher, and compare what the watcher is sent as well as the player. `runExchange` now takes an `ExchangeHost` and returns the player's packets with the watcher's beside them, and `recordingDifferences` compares both against a capture. A new `row-boat-watched` exchange records what a player watching a rowed boat is sent.
