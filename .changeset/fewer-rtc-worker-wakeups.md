---
'@jsprismarine/native-network': patch
---

Wake libdatachannel's worker threads less often. A datagram received no longer schedules a flush with
nothing to send, and a woken worker no longer waits for the lock its waker holds. With three NetherNet
players in play, the workers make about half as many futex calls and context switches.
