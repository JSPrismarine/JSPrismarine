---
'@jsprismarine/prismarine': patch
---

A mob's collision checks cost less: each check now looks up the chunk it reads from once, instead of once for every block its box reaches. A standing mob runs several of these every tick for gravity and ground support.
