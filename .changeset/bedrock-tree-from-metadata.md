---
'@jsprismarine/brigadier': patch
'@jsprismarine/commands': patch
---

Build Bedrock's command tree from Mojang's Bedrock command metadata. Each overload runs the
hand-written command it matches, a Bedrock client is sent the overloads as Mojang spells them, and
selectors in Bedrock's tree read Bedrock's grammar. `CommandNode.removeChild` removes a child by
name, and `CommandRegistry.publishOverloads` gives a command the overloads its packet carries.
