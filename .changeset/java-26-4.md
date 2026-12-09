---
'@jsprismarine/bedrock-data': patch
'@jsprismarine/mapping': patch
'@jsprismarine/items': patch
'@jsprismarine/protocol': patch
'@jsprismarine/packs': patch
'@jsprismarine/worldgen': patch
'@jsprismarine/management-protocol': patch
'@jsprismarine/java-packs': patch
'@jsprismarine/prismarine': patch
---

Java 26.4 is now the default release, in place of 26.3, which stays pinned. A server with no `content-java-version` runs 26.4, and no Java preview is pinned. A server speaks Java 26.4 and 26.3 clients, newest first. `GENERATION_DATA_VERSION` is 5136 and `OLD_GENERATION_BELOW_DATA_VERSION` 5122, 26.4's, so chunks a 26.3 world saved blend into new terrain. The item component catalog registers 26.4's `minecraft:dispense_behavior`. A server loads the vanilla Bedrock behavior pack of the protocol its Java release pairs with, so one whose `content-java-version` is 26.3 runs 1.26.60's pack, protocol 2225, rather than the default's.
