---
'@jsprismarine/script-host': patch
'@jsprismarine/prismarine': patch
---

The Script API shape comes from `Mojang/bedrock-samples` v1.26.70.3: `@minecraft/server` 2.12.0 is stable and 2.13.0-beta the shipped beta, and `@minecraft/server-ui` 2.4.0 is stable and 2.5.0-beta the beta. A pack declaring 2.12.0-beta or 2.4.0-beta is now refused, as BDS 1.26.70.3 refuses it. 2.13.0-beta has no `world.beforeEvents.playerItemAttackEntity`, so the host and the server no longer fire it. `DEFAULT_ALLOWED_MODULES` adds `@minecraft/common` and `@minecraft/server-graphics`, which the pinned server's `permissions.json` now lists.
