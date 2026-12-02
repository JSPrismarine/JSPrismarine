---
'@jsprismarine/structures': minor
---

Grow jigsaw structures as Java's `JigsawPlacement` does. Feature and list pool elements now place: a feature element is a one-block piece whose downward jigsaw attaches to any target, so a village street grows its trees, flowers and hay piles, and a list element is one piece covering its members. The queue orders pieces by the placement priority of the jigsaw that placed them, a piece is queued only while the structure may still grow, and a pool's height for the expansion hack counts every non-empty element. `JigsawBlockInfo.name` is optional: a feature element's jigsaw has none.
