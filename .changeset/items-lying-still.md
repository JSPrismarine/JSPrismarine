---
'@jsprismarine/prismarine': patch
---

A dropped stack lying still no longer moves and looks around itself every tick. It keeps what it touches until a block changes in its chunk, or it is pushed or moved, and its state shares one stack record from tick to tick while only its age changes.
