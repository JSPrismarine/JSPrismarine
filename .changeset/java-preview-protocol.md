---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
'@jsprismarine/client': patch
'@jsprismarine/bedrock-data': patch
'@jsprismarine/errors': patch
---

A Java Edition client on the pinned preview release can join a server whose `content-java-version` names the preview. The protocol package exports the preview as `JAVA_PREVIEW_RELEASE`, gives every `JavaProtocol` its release's block states, configuration and registries as `tables`, and encodes each packet with the tables of the connection's release. It defines the 26.4 login, whose X25519 key exchange `deriveJavaSessionKeys` in `@jsprismarine/protocol/java/javaIdentity` derives, and gates the layouts 26.4 changed. A server running the preview speaks the preview alone and shows each connection the world in its own release's ids, and `JavaClient` joins it when given the preview as its `protocol`. A preview connection gets no command tree yet.
