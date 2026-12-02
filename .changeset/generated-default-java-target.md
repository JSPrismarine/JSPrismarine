---
'@jsprismarine/packs': minor
'@jsprismarine/bedrock-data': patch
---

`DEFAULT_JAVA_DATA_TARGET` is generated from the default Java release's `version.json`, so it follows `javaServer.defaultVersion` in `@jsprismarine/bedrock-data`'s `sources.json` when the default moves. `dump:java-target` writes it, and `java:regenerate` runs it for the default release.

Breaking: `DATA_PACK_FORMAT` from `@jsprismarine/packs/mcmeta` and `DATA_PACK_RELEASE` from `@jsprismarine/packs/mcdocValidator` are removed. Read `format` and `release` from `DEFAULT_JAVA_DATA_TARGET`, or from the target you pass to `load` and `createMcdocValidator`.
