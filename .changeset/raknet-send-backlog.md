---
'@jsprismarine/raknet': patch
---

A session disconnects its peer when the datagrams queued behind a closed congestion window pass a byte limit, `DEFAULT_MAX_SEND_BACKLOG_BYTES` unless `ServerSocket.setSessionOptions` or the new `SessionOptions` argument of `Session` sets `maxSendBacklogBytes`, and when it has reliable messages waiting for an acknowledgment and none has arrived for `SESSION_TIMEOUT_MS`. Before, a peer that kept sending but never acknowledged stayed connected while the queue grew without bound.
