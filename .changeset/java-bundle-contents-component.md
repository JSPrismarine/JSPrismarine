---
'@jsprismarine/protocol': patch
---

Read and write `minecraft:bundle_contents` in a Java `Slot`: the stacks a bundle holds, newest first, as item stack templates. A client's slot whose component holds a stack with a component the codec does not read now skips that component by its length instead of refusing the slot.
