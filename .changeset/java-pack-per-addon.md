---
'@jsprismarine/prismarine': patch
'@jsprismarine/client': patch
---

A Java Edition player gets one resource pack per addon, each named and drawn in the pack list as its addon is, rather than one pack for every addon, and the custom items and blocks of every addon in one more pack, pushed last. The server pushes the packs bottom first, so the client stacks them in the Bedrock stack's order. When the addons change, only the changed packs, and those above them, are pushed again. The new `java-resource-pack-merge` setting merges the addons its glob patterns name into one pack, with the `name`, `description` and `icon` it gives. `@jsprismarine/client`'s Java client replaces a pack pushed again under the same id, as vanilla's does, and lists its packs bottom first.
