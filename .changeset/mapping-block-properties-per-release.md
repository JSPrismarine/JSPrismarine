---
'@jsprismarine/mapping': patch
'@jsprismarine/bedrock-data': patch
'@jsprismarine/errors': patch
---

`@jsprismarine/mapping` exports `blockPropertiesOfRelease`, which reads the per-state block property table of a pinned Java release, map color included, and throws `MappingErrors.NoBlockPropertyTable` for a release with no table. The unqualified exports still read the release paired with the Bedrock default, which `@jsprismarine/bedrock-data/sources` now names as `javaReleaseOfDefaultProtocol()`.
