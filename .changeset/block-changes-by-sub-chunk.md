---
'@jsprismarine/prismarine': patch
'@jsprismarine/errors': patch
---

Sending a tick's block changes now takes one view test per player and changed sub chunk. It used to look up every chunk in each player's view, about 2,000 at a view distance of 24, however few blocks had changed. `PrismarineNetworkErrors` loses `EmptyBlockChangeSubChunk` and `MissingBlockChange`, which nothing throws any more.
