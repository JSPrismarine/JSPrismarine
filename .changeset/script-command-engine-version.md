---
'@jsprismarine/commands': patch
'@jsprismarine/script-host': patch
'@jsprismarine/prismarine': patch
---

A script's command is parsed in the grammar of its pack's `min_engine_version`, as Bedrock Dedicated Server parses it. For a pack older than 1.26.60, `time set` takes only a `TimeSpec` name such as `noon`, so `runCommand("time set nonsense")` throws BDS's syntax error instead of counting no success. `CommandSource` gains `engineVersion`, `ScriptPack` and `PackHost` gain `minEngineVersion`, `ScriptCommandSource` carries it, and `CommandManager.runScriptCommand` takes it as a third argument.
