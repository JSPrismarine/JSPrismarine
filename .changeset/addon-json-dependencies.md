---
'@jsprismarine/addon-tools': patch
'@jsprismarine/errors': patch
---

`addon.json` takes `dependencies`, an object of the install ids of the addons an addon needs and the range of versions it runs with, such as `{ "standard-placeholders": "^1.0.0" }`. `parseAddonMetadata` checks each key is an install id and each value a range, through the new `parseAddonDependencies`, and `ADDON_JSON_INSTALL_KEYS` lists the key. A server that does not read the key refuses an `addon.json` that has it, so an addon that declares dependencies sets a `minServer` that reads them.
