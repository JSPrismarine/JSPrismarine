---
'@jsprismarine/commands': minor
'@jsprismarine/prismarine': patch
---

Build one command tree per edition. `registerVanillaCommands(dialect, registry?)` now takes the edition first: Java's tree holds the shared and Java-only commands with Java's published signatures, and Bedrock's holds the shared and Bedrock-only commands with their own argument types, which the Java signatures no longer retype. A line runs against the tree of its source's dialect, so a Java client is sent and completes Java's commands and a Bedrock client Bedrock's, and help and the console's command list describe the console's dialect. At the console, a command only the other edition has runs in that edition's tree. `CommandRegistry.exclude` leaves another edition's command out of a registry, `buildVanillaCommands` and `CommandManager.getVanillaCommands` take the edition, and Bedrock's `/time set` advertises a time marker as `CLOCK_TIMEMARKER_NAME`.

Breaks: `registerVanillaCommands`, a documented entry point of `@jsprismarine/commands`, takes the edition as its first argument, so a call that passed a registry first no longer type-checks.
