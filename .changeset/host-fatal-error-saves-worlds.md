---
'@jsprismarine/server': patch
---

A fatal error in the host process, such as a bug in the TUI, asks the server child to stop and waits for it to save its worlds, then exits with code 1. It used to kill the child with SIGKILL at once. A child still running after 60 seconds is killed.
