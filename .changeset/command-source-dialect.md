---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/commands': patch
'@jsprismarine/prismarine': patch
---

Give every command source the dialect its text is written in. A player's commands take their client's edition, the console takes the new `console-command-dialect` setting (`java` by default), scripts take `bedrock`, a command block takes the edition of the client that set its command, which it saves, and each function's lines take its own edition's: `bedrock` for a behavior pack function, `java` for a datapack function, whoever called it. `CommandSource` gains `withDialect`, `PlayerCommandSender` gains `getCommandDialect`, `CommandBlockState` gains `dialect`, and `WorldActions.runCommand` takes the dialect to run in. The dialect picks the command tree a line runs against.
