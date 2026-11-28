---
'@jsprismarine/client': patch
---

`ClientWorld` reads `UpdateTrade`, so `getOpenContainer` reports a trade screen the server opened. A trade screen opens with its offers alone, without a `ContainerOpen`.
