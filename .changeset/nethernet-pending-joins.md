---
'@jsprismarine/nethernet': patch
---

`HttpSignaling` limits the joins whose peer has not yet connected, overall and per client address, and answers a join past either limit with 503 instead of creating another native peer connection. The new `maxPendingJoins` and `maxPendingJoinsPerAddress` options set the limits.
