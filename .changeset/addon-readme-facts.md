---
'@jsprismarine/addon-tools': patch
'@jsprismarine/errors': patch
---

A published addon version whose README now differs only in its docs-fact values keeps building: the build downloads the published pack and README, compares them with the fact values emptied, and keeps the published files instead of refusing the version. It throws `PublishedFileUnavailable` when it cannot download them.
