---
'@jsprismarine/commands': patch
'@jsprismarine/prismarine': patch
---

A command block and a script's `runCommand` are held to their game director level, even through `execute ... run`. A command with no typing player used to pass every command whatever its level. Each command now needs the level its edition's own server asks for it: the pinned Bedrock table's level in the Bedrock tree, and the level Java's command report gives it in the Java tree, with Java's `gamemasters` as the game director level and `admins` as the admin level. So a script and a Bedrock command block can run `/kick` and `/reload`, a Java command block can run `/reload`, and neither reaches `/op`, `/deop`, `/stop` or `/transfer`. In the Bedrock tree `/op` and `/deop` now need the admin level and `/transfer` the owner level, as on BDS. A script's command above its level succeeds 0 times without an error, as on BDS. The console and functions still run every command. The new `permissionLevelOf` option of `CommandRegistry` sets these levels, and `publishedPermissionLevel` reads them.
