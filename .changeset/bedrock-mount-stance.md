---
'@jsprismarine/prismarine': patch
'@jsprismarine/client': patch
---

Bedrock clients now see a horse rear and a camel's dash cool down. A standing horse is sent the `STANDING` actor flag, and a camel that dashed is sent `HAS_DASH_COOLDOWN` until it can dash again, which is what the pinned Bedrock Dedicated Servers send. New `rear-horse` and `dash-camel` exchanges capture both, with a second player watching.
