---
"@jsprismarine/brigadier": patch
"@jsprismarine/errors": patch
---
<!-- coderabbit-ai-generated:v1 -->


Reject a command node merge when it would discard an explicit permission requirement. Reuse the same predicate when registering multiple parts of a restricted command. An extension without its own requirement still inherits the existing node's permission check.
