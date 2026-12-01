---
'@jsprismarine/block-behaviors': minor
---

Run repeaters, comparators, powered and activator rails, tripwire hooks and string as Java's classes do. Repeaters and comparators read their input from the side Java's `facing` names, where they read the opposite side before, and follow `DiodeBlock`'s delays, priorities and locking; a comparator in compare mode refreshes as Java's does. Powered and activator rails pass power eight rails along their line. Two hooks facing each other across string attach, anything standing in the string powers them, and cutting the string lets them go. A redstone torch reads only the signal its own block gives it, and a button tells the block it is on. Power now sets a hopper's `enabled` state to false, where it set it to true; hoppers still move no items, which issue #4040 tracks.

`comparatorInput` moved from the package root to `@jsprismarine/block-behaviors/rules/diode`, beside the rest of the diode rules, and returns 0 for a repeater.
