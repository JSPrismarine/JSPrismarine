---
'@jsprismarine/prismarine': patch
---

Keep a built-in entity type working when a behavior pack ships its own file for it. A pack's `minecraft:item`, such as the one a furniture addon ships to make items nameable, replaced the overlay's definition along with its `jsprismarine:item` host component, so every dropped stack vanished. The server now adds the overlay's components the pack's file leaves out, and the pack's own components win.
