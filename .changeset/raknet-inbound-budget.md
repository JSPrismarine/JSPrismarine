---
'@jsprismarine/raknet': patch
---

A session holds at most `MAX_INBOUND_BUFFER_BYTES` for its peer across frames waiting behind an ordering hole and split messages under reassembly, and disconnects a peer that makes it hold more, or whose split message grows past `MAX_SPLIT_MESSAGE_BYTES`. Held frames are copied out of their datagram rather than kept as views of it, and a datagram larger than the session's MTU is dropped.
