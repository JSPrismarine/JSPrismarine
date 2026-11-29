---
'@jsprismarine/blocks': patch
'@jsprismarine/block-behaviors': patch
---

Add an `onBoneMeal` block hook. The crop and sapling families implement it with Java's rules. A crop or stem grows two to five stages and a beetroot a third of that. Cocoa and a sweet berry bush grow one stage, and a cave vine grows berries. A sapling advances on 45% of uses. A grown block declines the bone meal. The sapling family now grows bamboo out of a bamboo sapling, as Java's `BambooSaplingBlock` does, instead of a tree of logs that do not exist. A sapling's random tick also rolls Java's one in seven.
