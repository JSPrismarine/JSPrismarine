---
'@jsprismarine/protocol': patch
---

Decode `PlayerAuthInputPacket` into one payload. The item stack request is one versioned field of the definition, where two gated fields had to be split and folded again for every packet, and the field walker an AOT executable uses assigns a payload's fields. `PlayerAuthInputLayoutPayload` is gone with the split.
