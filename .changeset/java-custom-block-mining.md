---
'@jsprismarine/prismarine': patch
---

Time the mining of a custom block on the server for Java players, and show every Java player the cracks of blocks being mined. While a Java player mines a custom block's borrowed state, the server stops the client's own mining and breaks the block once its addon's break time is up, through the same `mineBlock` intent a client's reported break runs.
