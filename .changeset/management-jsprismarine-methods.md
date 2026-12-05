---
'@jsprismarine/management-protocol': patch
'@jsprismarine/errors': patch
---

The management protocol has methods of its own in the `jsprismarine:` namespace, beside Java's. The new `@jsprismarine/management-protocol/jsprismarineApi` entry point holds them as a document in the shape of Mojang's, and their TypeScript types come from its schemas. `rpc.discover` lists them after Java's methods and adds their components beside Mojang's, so a Java client still reads the document and calls only the methods it knows. `Handlers`, `ServerMethods` and `ServerNotifications` cover both catalogs. A schema may list `required` properties, which the dispatcher checks before a handler runs. A handler that throws the new `ManagementProtocolErrors.MethodFailed` answers with JSON-RPC error -32000, `Server error`, and the reason as its data.
