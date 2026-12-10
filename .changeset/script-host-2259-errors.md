---
'@jsprismarine/script-host': patch
---

The Script API's conversion errors name the argument and the function as protocol 2259's pinned server does, such as `Native type conversion failed.` and `Function argument [0] ('callback') in function 'System::run' expected type: Closure: () => void.` on its own line. A setter's value is a `Variable assignment` of its property, an interface's errors name the interface, and a bad `setDynamicProperties` value names its key. The names and types come from the module metadata the host loads. `Function.prototype.columnNumber` is now visible to scripts, `Player.playMusic` louder than 1 returns a `SoundInstance` on `@minecraft/server` 2.13.0-beta, and a member returns nothing on a module version whose metadata says it returns nothing.
