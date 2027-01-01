---
'@jsprismarine/prismarine': patch
'@jsprismarine/script-host': patch
'@jsprismarine/script-types': patch
'@jsprismarine/raknet': patch
'@jsprismarine/nethernet': patch
---

`serverList.update` in `@jsprismarine/server` takes several MOTDs as `motd: { motds, order }`. Each client gets another one every time it refreshes its server list, `in-order` or at `random`. The server remembers each client's place by IP address in a bank with a fixed number of slots, where a new client takes the slot of the one that asked longest ago, so a flood of pings cannot make it allocate more memory. RakNet exports the bank as `RefreshBank`, and `ServerName.update` takes a `rotation`. NetherNet's `HttpSignalingOptions.status` gets the client's IP address, and `NetherNetServer.setAdvertisement` also takes a function of it.
