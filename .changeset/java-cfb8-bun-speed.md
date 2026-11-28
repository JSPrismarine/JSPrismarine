---
'@jsprismarine/prismarine': patch
---

A Java player no longer slows a server built with Bun. Bun has no `aes-128-cfb8`, and the fallback encrypted each byte the server sent with its own call into the runtime's AES. It now runs the AES block itself, so encrypting a chunk makes no runtime cipher calls.
