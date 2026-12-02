---
'@jsprismarine/prismarine': patch
---

Let players choose a beacon's effects on both editions. A Java client opens the beacon under vanilla's beacon menu, puts a payment item in its slot and is shown the pyramid's levels and the chosen effects; its `Set Beacon` and Bedrock's `BEACON_PAYMENT` request pay one item for a choice the pyramid offers, and the beacon's block entity keeps the effects. Every 80 ticks an active beacon gives its effects to the players in its reach. The beacon rules are exported from `@jsprismarine/prismarine/world/beacon`.
