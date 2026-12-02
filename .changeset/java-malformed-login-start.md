---
'@jsprismarine/prismarine': patch
---

A Java connection whose first login packet does not fit its release, as a server scanner sends in an older layout, is now dropped without a warning. Before, the server logged it as a server error and asked the operator to file an issue.
