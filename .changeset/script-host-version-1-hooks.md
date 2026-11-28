---
'@jsprismarine/script-host': patch
---

Run a `@minecraft/server` version 1 pack's custom component hooks with only their event, since that version has no `CustomComponentParameters` class. They threw `ReferenceError` and failed the world's tick. A version 1 pack can also call `isValid()` and the other members that were methods before version 2.0.0 and are properties since, which threw `NotImplementedError`.
