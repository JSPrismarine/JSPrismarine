---
'@jsprismarine/prismarine': patch
---

Rain now falls only where the biome's precipitation is rain. Fire in a snowy or a dry biome keeps burning under `/weather rain`, and a mob there is no longer put out by rain, as in Java's `Level.isRainingAt`. Lightning in a storm asks the same question, where it used to count every position under the sky as rained on.
