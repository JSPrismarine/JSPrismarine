---
'@jsprismarine/prismarine': patch
---

A `config.json` setting whose value has the wrong JSON type, such as `"allow-list": "true"`, is logged as a warning at startup that names the setting, the type found and the type expected. The server still uses the default, as before. `Config.getProblems()` and `ConfigBuilder.getProblems()` list these.
