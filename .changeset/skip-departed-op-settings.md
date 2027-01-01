---
"@jsprismarine/prismarine": patch
---

Skip the operator settings update if the player leaves while the server sends the command list

The server could try to read the departed player's game mode and leave a rejected promise unhandled.
