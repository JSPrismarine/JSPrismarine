---
'@jsprismarine/prismarine': minor
---

Decode Bedrock's `CommandRequest` into the `runCommand` intent, which now carries the request a client waits on an answer to, and answer it through the new `SessionPresenter.showCommandOutcome`. `CommandRequestHandler` is gone, and a presenter of your own has to implement `showCommandOutcome`. A Bedrock client gets the same `CommandOutput` reply and telemetry as before.
