---
'@jsprismarine/nbt': patch
'@jsprismarine/protocol': patch
'@jsprismarine/errors': patch
---

Big-endian NBT, Java Edition's, writes and reads strings as Java's modified UTF-8, and so do the Java text components the protocol writes. An emoji in a chat message used to go out as standard UTF-8, which every Java client failed to decode. Bedrock's little-endian NBT keeps standard UTF-8. The new `@jsprismarine/nbt/mutf8` export holds the encoder and decoder, and a malformed string throws `MalformedModifiedUtf8`.
