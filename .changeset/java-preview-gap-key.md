---
'@jsprismarine/bedrock-data': patch
---

`@jsprismarine/bedrock-data/sources` exports `JAVA_PREVIEW_KEY_SUFFIX`, the `@preview` that marks the Java preview's own rows in a record keyed by family, such as the parity suite's behavior gaps. `java:track` keeps those rows as the new preview's when it re-pins the preview, and moves them into the default release's rows when it promotes the preview.
