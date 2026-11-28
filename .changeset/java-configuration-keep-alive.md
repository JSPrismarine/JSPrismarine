---
'@jsprismarine/prismarine': patch
---

A Java client no longer drops its join with "`block_changed_ack` was larger than I expected". The server stopped its configuration keep-alive only when the client acknowledged `Finish Configuration`, so a server whose ticks lagged could send a configuration `Keep Alive` after the client had switched to play, where packet 4 is `Acknowledge Block Change`. The keep-alive now stops as `Finish Configuration` goes.
