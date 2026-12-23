# Migrating server text to the Java text system

Started 2026-12-22, with [ADR 0035](../adr/0035-server-text-is-a-java-text-component.md). This is
the migration plan for making server text as rich as a Paper or Spigot server's on Java Edition,
while showing the same words on Bedrock Edition. The first slice, `/help` with clickable commands
and page arrows, is the proof of concept.

## Goal

Every message the server writes becomes a component in `@jsprismarine/text`, so a Java player can
click a command, copy a seed, open a link, point at a player or an item for details, and navigate
paged output. A Bedrock player sees the same words with the colors and formats Bedrock has, and
nothing to click. Addons can send components through `text` in `@jsprismarine/server`, and can
convert their own Bedrock text both ways with `text.toBedrock` and `text.fromBedrock`.

"Like Paper" means vanilla Java's rich text plus Paper's own commands such as `/plugins` and
`/version`. Vanilla behavior can be checked against the pinned Java server jar. Where Paper differs
from vanilla, the server matches what Paper shows by observing it, without copying Paper's GPL code.
Translating text into each player's own language is tracked separately in
[#4109](https://github.com/JSPrismarine/JSPrismarine/issues/4109).

## What is in place

- `@jsprismarine/text` holds `TextComponent`, `TextStyle`, `ClickEvent`, `HoverEvent`,
  `parseTextComponent`, `joinText`, `plainTextOf`, the `§` and `rawtext` converters in
  `bedrock.ts`, and `isAllowedChatCharacter` moved from `@jsprismarine/prismarine`.
- `@jsprismarine/protocol/java/wire/javaTypes.ts` writes and reads any component as network NBT,
  including styles and events. Reading validates the component before the server passes it on.
- `SessionPresenter.sendText` and `PlayerSession.sendText` carry components to each edition.
  `CommandExecutor.sendText`, `CommandSource.sendRichFeedback` and `CommandHost.usage` carry them
  from commands; a source without a component sink gets `§` text through `onFeedback`.
- `BedrockPresenter.sendText` sends a `§` line, or a `rawtext` object when the component holds a
  translation. `JavaPresenter.sendText` sends `System Chat Message`. A pack's `sendMessage` line
  reaches a Java client with Bedrock's `§` meaning.
- `text` in `@jsprismarine/server` exposes `send`, `broadcast`, `toBedrock` and `fromBedrock`,
  with declarations generated into `@jsprismarine/script-types`.
- `/help` is the minimal PoC: clicking a command name, its usage or a subcommand puts the command
  in the chat box, clicking `‹` or `›` runs `/help <page>`, and hovering explains the click.
- The terminal UI reads the same components from the console log. A click runs, suggests, opens or
  copies as the component asks, and the line console still prints `§` text.

## Safety rules

1. Click events run only as the player who clicked, through the normal command dispatcher. A command
   from an addon cannot grant itself permissions by putting `/op` in a click; Java's client asks a
   player to confirm a command that needs higher permissions, and the dispatcher checks the node.
2. `open_url` accepts only `http` and `https` URIs that Java's `java.net.URI` parses, with special
   characters percent-encoded. The parser rejects anything else before anything is sent, because a
   Java client disconnects when it reads a URI it cannot parse.
3. Player chat is never parsed as a component. A line a player typed goes out as the text of
   `chat.type.text`, so a JSON-looking line cannot become a click or a hover.
4. Components from addons go through `parseTextComponent`. A bad field throws a `TypeError` naming
   its path, and nothing is sent. Components from peers go through the same check when read from
   NBT.
5. Bedrock text must read correctly without clicks. Interactive messages spell out the command or
   page beside the arrow or link, so no meaning is lost in the conversion.

## Migration slices

Each slice leaves plain-string callers working, adds tests, and keeps the console readable through
`toBedrockText`.

### Slice 1: the chat and command surface

- Give `Chat`, `ChatDelivery` and `ShownMessage` a component field, and render the console from it
  with `toBedrockText` and `translateForConsole`. Keep `CHAT`, `TRANSLATION` and signed player chat
  going through their existing packets until the component path covers chat types.
- Switch `CommandExecutor.sendMessage`, `CommandSource.sendFeedback`, `sendError` and
  `onFeedback` to components, then migrate the roughly 60 feedback call sites in `commands` and
  `prismarine`. The console sink prints `§` text as before.
- Broadcasts from `ChatManager` and `LevelScriptWorld` carry components for plain and translated
  lines, keeping channel routing, guards, before-events and cancellation in place.

### Slice 2: vanilla command interactions

Match what vanilla Java's commands put in chat, checking each against the pinned jar:

| Surface | Rich behavior |
| --- | --- |
| `/help` | Already done in the PoC. |
| `/list` | Player names show a hover card with the player's display name, game mode and ping, and click to `/tell <name> `. |
| Player chat | Names show the player's hover card and click to `/tell <name> `. |
| `/seed` | Click or shift-click copies the seed with `copy_to_clipboard`. |
| `/locate` | A clickable teleport hint, within the player's own permissions. |
| `/msg`, `/tell` | Clickable reply target that puts `/tell <sender> ` in the chat box. |
| `/title`, `/tellraw`, `/titleraw` | Read Java text components in the command argument, and translate Bedrock `rawtext` into components for the other edition. |
| `/gamerule`, `/scoreboard`, `/bossbar`, `/advancement`, `/data`, `/execute`, `/summon` | Clickable names and syntax hints where vanilla Java shows them. |
| Command errors | Clickable syntax hints, as vanilla's argument parsers do. |
| `/plugins`, `/version` | Paper's own clickable output and link to the plugin or version page. |

### Slice 3: other text surfaces

Move every remaining text field onto components where the protocol has a text component:

- Titles, subtitles and action bar (`SetTitleText`, `SetSubtitleText`, `SetActionBarText`).
- Boss bar titles (`Boss Event`), scoreboard objective display names, team prefixes and suffixes.
- Tab list entries and the player list header and footer.
- Disconnect reasons in configuration and play.
- Advancement titles and descriptions.
- Item custom names and lore, signs and books, and form and dialog text.
- Server list MOTD, where Bedrock permits `§` and Java permits components.

Each surface gets a Bedrock fallback: plain `§` codes, a `.lang` key or a plain string, whichever
that field takes.

### Slice 4: addon API and Bedrock conversion

- Extend `text` with builders and `text.parse` for JSON components, keeping `fromBedrock` and
  `toBedrock` as the two-way bridge. Add `text.send` overloads for titles and action bar text once
  those surfaces accept components.
- Keep `@minecraft/server`'s `sendMessage` and `RawMessage` following Bedrock Dedicated Server's
  rules. Add `text.toBedrock` for packs that want to send a component through a Bedrock-only API.
- Handle the conversion gaps that need more than a code table: Bedrock's `score` and `selector`
  parts in `/tellraw`, translation arguments that themselves hold components, and hex colors on
  Bedrock (nearest palette color today).
- Add per-player locale fallbacks from #4109 so translations on Java and Bedrock both reach the
  player's own language.

### Slice 5: richer events and parity

- Add `show_item` and `show_entity` hover events, `minecraft:custom` and `minecraft:show_dialog`
  click events, and keybind, score, selector and NBT content types. Each needs both wire directions
  and a Bedrock fallback that shows the visible words.
- Add loopback scenarios for the interactions above and parity coverage for vanilla command
  replies and conversion against pinned data, so edition differences stay visible in tests.

## Verification

- `@jsprismarine/text` unit tests cover validation, both converters, color and format semantics,
  and the round trips between `§` text, `rawtext` and components.
- `javaTypes.test.ts` and `javaPackets.test.ts` round-trip components through network NBT for both
  pinned Java releases.
- `packages/client/src/scenarios/java-text.test.ts` joins a Java client and a Bedrock client to one
  server, clicks `/help` commands and page arrows, and checks that a pack's component reaches both
  editions.
- The command and script host suites check the component path and the console's readable output.
