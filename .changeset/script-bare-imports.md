---
'@jsprismarine/script-host': patch
---

Resolve a behavior pack script's imports as BDS does. A bare specifier such as `items/item.handler` is read from the pack's `scripts` folder, where it used to be read from the pack's root and fail with `Could not find module`, and every spelling of a file is one module, so a file imported as both `../items/item.handler.js` and `items/item.handler` runs once. `createEngine` takes a `resolveModule` option that names the module each import reaches, and `defaultModuleName` is QuickJS's own rule.
