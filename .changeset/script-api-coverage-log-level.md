---
"@jsprismarine/script-host": patch
"@jsprismarine/prismarine": patch
---

Report addon Script API coverage at `verbose` when every member a pack names is implemented, and at `warn` when some are not (listing the missing members), instead of logging both at `info`. Packs that name no Script API members are no longer logged.
