---
'@jsprismarine/prismarine': patch
---

A server whose `content-java-version` names a release paired with an older Bedrock protocol now holds that protocol's blocks, items and mobs, as it already loads that protocol's vanilla behavior pack. A server on Java 26.3 leaves out what 1.26.70 added, such as `minecraft:calcite_pillar`, and tells a 1.26.70 client about none of it. `resolveProtocolPolicy` takes the protocol the content's Java release pairs with as a third argument, and its `content` is the older of that release and the one `protocol-content` picks.
