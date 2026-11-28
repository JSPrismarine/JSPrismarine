---
'@jsprismarine/prismarine': minor
---

A Java client is sent the command tree when it joins and whenever its commands change, and is answered when it asks how a command line could go on. `ShownCommands` gains `graph`, which builds the tree as plain data when a presenter that sends it asks, and `SessionPresenter` gains `showCommandSuggestions`. `CommandManager` gains `commandGraphFor` and `suggest`, and the `completeCommand` intent carries a client's request.
