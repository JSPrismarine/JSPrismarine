---
"@jsprismarine/prismarine": patch
---

chore(deps): update ts-json-schema-generator to v3

Version 3 runs the native TypeScript 7 compiler in a child process,
which keeps a program alive until its generator is disposed. Declare
the schema generator with `using` so it is released at scope exit.

Supersedes #4379.
