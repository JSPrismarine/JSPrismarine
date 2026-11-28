---
'@jsprismarine/java-packs': patch
---

A converted pack names itself after its top Bedrock pack: `pack.mcmeta`'s description is that pack's manifest name and, on a second line, its manifest description, rather than a list of the stack's names. `convertResourcePacks` takes a fourth `metadata` argument with the `description` and `icon` to use instead. `convertCustomContent` converts the custom items and blocks of a stack into a pack of their own, for a server that sends one Java pack per addon, and `javaTexturesOf` names the Java texture each Bedrock texture becomes from the file names alone. `JAVA_PACK_CONVERTER_VERSION` is 4.
