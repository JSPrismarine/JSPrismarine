---
'@jsprismarine/nethernet': patch
'@jsprismarine/prismarine': patch
---

NetherNet's HTTP signaling now parses requests leniently, so a console client whose join request breaks Node's strict HTTP grammar is answered instead of refused with a bare 400. Every refused signaling request is logged with the reason: a request that cannot be parsed, a client that opens TLS, an unknown route, or a bad offer. Each join is logged at `info`, and LAN joins, LAN signals that cannot be read and failed negotiations are logged too.
