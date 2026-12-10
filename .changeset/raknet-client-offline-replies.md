---
'@jsprismarine/raknet': patch
---

`ClientSocket` accepts `OpenConnectionReply1`, `OpenConnectionReply2` and refusals only from the address and port it dialled, and builds the session on that address rather than on the reply's sender. `connect` resolves a hostname to an IPv4 address first. Before, connecting by hostname timed out, because `OpenConnectionRequest2` could not encode the name as the server's address.
