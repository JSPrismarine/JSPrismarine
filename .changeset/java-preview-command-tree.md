---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
'@jsprismarine/bedrock-data': patch
---

A Java Edition client on the preview release is sent the command tree, written in 26.4's argument types and suggestion providers, so it completes commands as it types them. `javaCommandArgumentAt` in `@jsprismarine/protocol/java/packet/commandNodes` turns a 26.3 parser into the release's, a node's `suggestions` is now an object with the provider's `type`, and `writesJavaCommandTree` is removed since every release's tree is written. The protocol package defines 26.4's `Commands (configuration)` and `Add Entity Velocity`, and each release's tables carry its command suggestion types and context key sets. A preview connection's recipe book, advancement icons and statistics use the preview's ids, and a server running the preview checks scoreboard criteria against the preview's registries and prints chat in its English.
