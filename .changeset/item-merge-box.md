---
'@jsprismarine/prismarine': patch
---

Dropped stacks of the same item merge when their boxes meet, as in Java: centers less than 0.75 blocks apart along x and along z, and less than a box height apart vertically. A stack used to merge only within half a block of another's center, so two stacks thrown from one spot often stayed two.
