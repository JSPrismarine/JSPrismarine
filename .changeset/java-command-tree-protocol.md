---
'@jsprismarine/protocol': patch
---

Java Edition's `Commands`, `Command Suggestions Request`, `Command Suggestions Response` and `Custom Chat Completions` packets have layouts, and `java/packet/commandNodes` writes and reads the command tree's nodes with each argument parser's properties. `java/versions/newest` exports `COMMAND_ARGUMENT_TYPES`, the release's argument parsers by id.
