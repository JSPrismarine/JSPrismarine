---
'@jsprismarine/native-network': patch
---

SCTP now retransmits up to 8 times before it gives a quiet peer up, where libdatachannel's default was 5. A data channel to a peer that stops answering used to close after about 12.6 seconds on a LAN; it now lasts about 42.6 seconds, past ICE's 30-second consent timeout, so ICE decides when a quiet peer is gone. iOS stops a game it puts in the background, and a NetherNet player who opened Notification Center for a moment was dropped before they came back.
