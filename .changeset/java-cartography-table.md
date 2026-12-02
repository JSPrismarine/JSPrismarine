---
'@jsprismarine/prismarine': patch
---

Open the cartography table for Java clients. It clones a filled map onto an empty map, zooms an unlocked map out one step with paper and locks one with a glass pane, as vanilla's cartography table does; a zoomed or locked map is saved under a new id as it is taken. The rules are exported from `@jsprismarine/prismarine/inventory/workstationTakes`. A Bedrock client's cartography table is still refused.
