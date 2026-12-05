---
'@jsprismarine/nethernet': patch
---

A connection whose peer reports `disconnected` now ends at once, as it does on `failed`. The thirty seconds it used to wait for the peer to come back never helped: libdatachannel reports `disconnected` only after ICE, DTLS or SCTP has given up, and closes the data channels in the same step.
