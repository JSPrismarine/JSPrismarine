---
'@jsprismarine/leveldb': patch
---

`Database.open()` releases the directory lock, closes its files and stops the table worker when recovery fails, such as on a damaged manifest, so the repaired database opens again in the same process. `close()` does the same when its final flush fails, and still reports the flush error: it first lets a commit that is still appending finish, then closes the log, the manifest and the tables and releases the lock even when one of those steps throws. A `put`, `del` or `write` whose log append fails now makes the database refuse later writes, as a failed `commit` does, since part of the record may already be in the log.
