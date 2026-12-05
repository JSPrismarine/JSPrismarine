---
'@jsprismarine/script-host': patch
'@jsprismarine/script-types': patch
---

`@jsprismarine/server` gains `events.setPriority(signal, callback, priority)`, which orders a pack's before-event callback among every pack's: `lowest`, `low`, `normal`, `high`, `highest` and `monitor`, lowest first, so a protection pack at `highest` has the final say. A `monitor` callback sees the outcome but cannot change it, since the server puts back `cancel` and every value it set. Callbacks start at `normal` and keep their subscription order within a priority, so a pack that sets none runs as on Bedrock Dedicated Server. The typings declare the member with the `EventPriority` and `BeforeEventSignal` types.
