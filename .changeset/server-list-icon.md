---
"@jsprismarine/errors": patch
"@jsprismarine/prismarine": patch
"@jsprismarine/protocol": patch
"@jsprismarine/script-host": patch
"@jsprismarine/script-types": patch
---

Show a server icon in Java Edition's multiplayer screen

The server sends the 64 by 64 `server-icon.png` in its data folder with its status, as a vanilla Java server does. An addon reads the icon as `serverList.icon` of `@jsprismarine/server` and changes it with `serverList.update({ icon })`, which takes a PNG data URL, the picture's RGBA bytes, or `null` for none.

`JavaStatusSource` of `@jsprismarine/prismarine` gains `getIcon`, so code that builds one of its own has to add it. Return `undefined` for no icon.
