---
'@jsprismarine/addon-tools': patch
---

`jsp-addon build` now records the commands each addon's scripts register in its listing, so an addon's marketplace page lists each command with its description, permission node and level. The build reads them by running the scripts in a worker thread against a stand-in for the `@minecraft/` modules and firing `system.beforeEvents.startup` once. A script that throws there builds without its commands, and the build prints why. `readAddonCommands`, from the new `@jsprismarine/addon-tools/scriptCommands` entry point, reads one addon's commands the same way, and `parseAddonIndex` reads a listing's `commands`.
