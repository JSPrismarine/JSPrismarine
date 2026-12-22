# The server's text is a Java text component

Status: accepted, 2026-12-22.

The server shows text to Bedrock and Java Edition clients from one world and one command layer
([ADR 0026](0026-java-is-a-second-protocol-family-over-one-world.md)). A Java Edition client can
click and point at parts of a text component, as Paper and Spigot servers use to make commands,
links, lists and error messages interactive. Bedrock's `rawtext` cannot hold a click or a hover, and
Java's text component can hold everything Bedrock's `rawtext` holds.

The server's own text is a Java-shaped text component, defined and checked in
`@jsprismarine/text`. Each presenter converts it on the way out: `JavaPresenter` writes the component
as network NBT, and `BedrockPresenter` writes only the visible text, colors and formats Bedrock
understands. Callers that already hold a `§` string still work, so the migration happens one text at
a time.

## The shape

A component is a bare string, a literal `{ text, extra, ...style }` or a translation
`{ translate, with, fallback, extra, ...style }`. Style carries `color` (one of the named colors in
`TEXT_COLORS` or `#rrggbb`), `bold`, `italic`, `underlined`, `strikethrough`, `obfuscated`, `insertion`,
`click_event` and `hover_event`. The first slice reads `open_url`, `run_command`,
`suggest_command` and `copy_to_clipboard`, plus `show_text` on hover. `TextStyle` and
`ClickEvent` use the field names the pinned Java release's codec reads, which 1.21.5 renamed from
camel case.

Components from outside the server go through `parseTextComponent` before anything is sent. It
refuses a missing, unknown or wrongly typed field, a command holding `§` or a control character,
a link that is not an `http` or `https` URI `java.net.URI` accepts, a string longer than NBT's
length field and nesting deeper than the limit `parseTextComponent` sets. `TextErrors.InvalidComponent` is a `TypeError` and
names the path to the field.

## What each edition gets

A Java client gets the whole component. A click on `run_command` runs the command as the clicking
player with the player's own permissions, the same check the dispatcher makes for a command they
typed. A Bedrock client gets no clicks or hovers, so server text must read correctly without them.
A click that opens a page can also be typed as a command, and a page arrow can be replaced by a
line of text that names the page.

For a `§` string written for Bedrock, such as a behavior pack's `sendMessage`, the Java presenter
reads the codes with Bedrock's rules: formats last past a color, `§m` and `§n` are colors, and
Bedrock's own colors become hex colors. A translation stays a translation, so each client looks it
up in its own language ([issue #4109](https://github.com/JSPrismarine/JSPrismarine/issues/4109)
tracks per-player locales and fallback surfaces).

## Why not the other way round

Extending Bedrock's `rawtext` with `click_event` and `hover_event` would keep the server's existing
shape, but a Bedrock pack would then behave differently from a Bedrock Dedicated Server, and
Bedrock's palette cannot express underline, strikethrough or hex colors. Keeping Bedrock's shape as
the canonical one also blocks Java's rich text even where Bedrock has no client to show it.

Putting the model in `@jsprismarine/protocol` was rejected because command replies and addons need
the types and converters without depending on wire code. The protocol package keeps only the NBT
encoding of `JavaText`, which is now a `TextComponent` from `@jsprismarine/text`.

## Consequences

Every command reply and text surface moves from `sendMessage(string)` to a component one slice at
a time, as [the text system plan](../plans/java-text-system.md) lists. Plain strings remain valid
components, so old callers keep working and the console keeps printing `§` text through
`toBedrockText`.

A click is never a callback into Node.js. Java clients send only a command line or a chat line, so
an addon's clickable text works for Java and Bedrock clients alike without a new packet or a trust
boundary around functions crossing pack contexts.
