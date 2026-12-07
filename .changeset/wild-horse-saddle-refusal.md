---
'@jsprismarine/prismarine': patch
---

`EntityRuntime.interactWithItem` answers a wild horse, donkey, mule or zombie horse refusing a saddle as `{ accepted: false, refused: true }` instead of as accepted, so a caller asking whether the mob took the item hears no. `refused` says the click was spent on the refusal, and the item-use path still boards nobody on it.
