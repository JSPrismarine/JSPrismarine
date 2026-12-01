---
'@jsprismarine/prismarine': patch
---

The packaged executable starts again. It read the packs package's version from the path the package had on the machine that built it, and failed with `ENOENT` on every other host. The pack stack no longer reads that version, and the overlay packs fall back to the data the executable extracts when the built-in path is not on disk.
