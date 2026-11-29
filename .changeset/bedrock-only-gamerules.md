---
'@jsprismarine/commands': patch
'@jsprismarine/prismarine': patch
---

Take the Bedrock-only gamerules, such as `showtags`, `showdaysplayed` and `functioncommandlimit`, in `/gamerule`, and give every world the seven of them that BDS registers, at BDS's defaults. A behavior pack function that ran `gamerule showtags false` failed with `Incorrect argument for command`.
