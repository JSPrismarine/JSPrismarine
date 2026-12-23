# @jsprismarine/text

[![License: MIT OR MPL-2.0](https://img.shields.io/badge/license-MIT%20OR%20MPL--2.0-blue)](https://github.com/JSPrismarine/JSPrismarine#readme)
[![Join the Discord Server](https://img.shields.io/discord/704967868885762108?color=%237289DA&label=Discord)](https://discord.gg/kZZCDyCBbW)
[![npm](https://img.shields.io/npm/dt/@jsprismarine/text)](https://www.npmjs.com/package/@jsprismarine/text)

Text components with click and hover events, and conversion between Java Edition and Bedrock text.

The server keeps its text in Java Edition's component shape
([ADR 0035](../../docs/adr/0035-server-text-is-a-java-text-component.md)). A component is a string,
`{ text, ...style }` or `{ translate, with, fallback, ...style }`, with `extra` for the parts that
follow. `click_event` and `hover_event` carry the clicks and tooltips a Java client shows.

```typescript
import type { TextComponent } from '@jsprismarine/text/component';
import { parseTextComponent } from '@jsprismarine/text/parse';
import { fromBedrockText, toBedrockText, toRawMessage } from '@jsprismarine/text/bedrock';
import { textRuns } from '@jsprismarine/text/component';

const helpLink: TextComponent = {
    text: '/help',
    color: 'gold',
    click_event: { action: 'suggest_command', command: '/help ' },
    hover_event: { action: 'show_text', value: 'Click to type /help' }
};

toBedrockText(helpLink); // '§6/help'
toRawMessage({ translate: 'gui.done', extra: [helpLink] });
fromBedrockText('§lA§cB'); // format lasts past a color on Bedrock
parseTextComponent(helpLink); // checks fields and refuses unsafe links or commands
textRuns(helpLink); // [{ text: '/help', style: { color, click_event, hover_event } }]
```

`@jsprismarine/text/bedrock` reads `§` codes by Bedrock's rules, where formats last past a color and
`§m` and `§n` are colors, and converts to and from the `rawtext` objects Bedrock's `/tellraw` and
Script API take. Clicks, hovers, underline, strikethrough and translations' fallbacks have no
Bedrock equivalent and are left out on that edition.
