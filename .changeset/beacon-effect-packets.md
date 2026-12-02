---
'@jsprismarine/protocol': patch
---

Add Java's `Set Beacon` packet, which carries the effects a player chose on a beacon's screen, and keep the two effect ids of Bedrock's `BEACON_PAYMENT` request action as `primaryEffect` and `secondaryEffect` instead of dropping them.
