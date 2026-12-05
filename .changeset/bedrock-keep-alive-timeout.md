---
'@jsprismarine/prismarine': patch
---

The keep-alive now has a timeout of its own. `keep-alive-timeout` sets how long a client may leave a ping unanswered, for both editions, and defaults to vanilla Java's 15 seconds. `bedrock-keep-alive-timeout`, which a fresh config leaves out, overrides it for Bedrock clients. Unset, a Bedrock client gets `keep-alive-timeout` or 45 seconds, whichever is longer, so a phone that puts the game in the background while the player reads a notification is no longer disconnected by the keep-alive after 15 to 30 seconds.
