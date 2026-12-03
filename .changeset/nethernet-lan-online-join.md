---
'@jsprismarine/nethernet': patch
'@jsprismarine/prismarine': patch
---

Players can join an online-mode server from its LAN listing again. The server refused every LAN join with "the connection's identity does not prove the login's key": a client that joins through LAN discovery signs nothing with its login's key, so no LAN login could pass the check that a NetherNet client joining by address passes. `Connection.provesKey` now answers `undefined` for a connection whose offer came through LAN discovery, and the server takes the verified login there. LAN discovery now answers only private, loopback and link-local addresses, so a host on the internet cannot replay a recorded login through the LAN port.
