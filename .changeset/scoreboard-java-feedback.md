---
'@jsprismarine/commands': minor
'@jsprismarine/prismarine': patch
---

Answer every `/scoreboard` subcommand with Java's text and result. `/scoreboard objectives list` now names each objective by its display name, as in `There are 2 objective(s): [Kills], [deaths]`, and says `There are no objectives` when there are none, where it used to send only a count, or an error for an empty board. The set, add, remove, reset and operation subcommands name the holder and the objective, `players list` runs without a target, `players operation` takes several targets, and an unknown objective, a duplicate objective, an unchanged display slot, a missing score and a division by zero fail with Java's messages. `ScoreboardCommandHost` gains `displayNameOf`, and its `operation` now returns a number and throws on a zero divisor.
