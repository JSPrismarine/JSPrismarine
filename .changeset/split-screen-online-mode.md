---
'@jsprismarine/prismarine': patch
---

Split screen players can now join in online mode. Nothing proves a split screen player's identity key, since its login gets no encryption handshake. From protocol 2225, the login's signed client data names the first player on the connection as its primary (`PrimaryPlayFabId`), and the server accepts the login when that id matches the first player's own. A login that names another primary, or none, is still refused, so split screen in online mode needs protocol 2225 or newer.
