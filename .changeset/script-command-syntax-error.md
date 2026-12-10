---
'@jsprismarine/prismarine': patch
---

A script's `runCommand` of a line that does not parse throws BDS's syntax error, such as `Syntax error: Unexpected "seven": at "jsp:count >>seven<<"`, instead of Brigadier's "Expected integer at position 10". A command that parsed and then failed counts no success without an error, as on BDS.
