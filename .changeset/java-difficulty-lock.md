---
'@jsprismarine/prismarine': patch
'@jsprismarine/protocol': patch
---

An operator on a Java Edition client can lock the difficulty from the options screen. The lock goes in the new `difficulty-locked` setting in `config.json`, every Java client is shown it, and the options screen can no longer change a locked difficulty, though `/difficulty` still can. `SessionPresenter.showDifficulty` now takes whether the difficulty is locked, and the protocol package defines Java's `Lock Difficulty` packet.
