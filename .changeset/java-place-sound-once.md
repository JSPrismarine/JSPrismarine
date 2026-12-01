---
'@jsprismarine/prismarine': minor
---

A Java Edition player hears a block they place once. A Java client plays the place sound itself as it places the block, and the server sent it a second one. The server now leaves that player's own place sound out for a Java client, as vanilla's server does, and still sends it to a Bedrock placer, whose client plays nothing until the server says so.

`World.playBlockSound` takes the players a sound concerns as an object: `except`, who hears nothing, and `madeBy`, whose action made the sound. Pass `{ except: player }` where you passed `player`. The `block-sound` change log occurrence carries `madeBy`, and a block `ShownSound` carries it to each presenter.
