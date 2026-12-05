# @jsprismarine/client

[![Join the Discord Server](https://img.shields.io/discord/704967868885762108?color=%237289DA&label=Discord)](https://discord.gg/kZZCDyCBbW)
[![npm](https://img.shields.io/npm/dt/@jsprismarine/client)](https://www.npmjs.com/package/@jsprismarine/client)

## Java Edition

`JavaClient` joins a Minecraft: Java Edition server the way a vanilla client does: the handshake,
the login, with encryption and compression when the server asks for them, the configuration, then
play. In play it answers keep-alives, confirms each teleport, acknowledges each chunk batch and
tells the server once the world around the player is loaded. It reports every packet it reads
through its `packet` event.

```typescript
import { JavaClient } from '@jsprismarine/client';

const { status } = await JavaClient.status('127.0.0.1', 25565);

const client = new JavaClient({ host: '127.0.0.1', username: 'Steve' });
client.on('chat', (message) => console.log(message));
await client.connect();
client.chat('Hello');
client.move({ x: 10, z: 4 });
```

A server in online mode needs `joinSession`, which is given the server hash to post to Mojang's
session server with the player's access token. Without it, the client joins offline servers only.

`client.getDialog()` is the dialog the server showed, as the NBT it sent. `pressDialogButton(index,
values)` presses one of its buttons as a vanilla client does: it sends the button's
`Custom Click Action`, adding each input's value by its key for a `minecraft:dynamic/custom`
action, and closes the dialog. `escapeDialog()` presses Escape, which runs the exit button.

## Script screens

`client.getScreens()` follows the data-driven `@minecraft/server-ui` screens a behavior pack
shows, a `CustomForm` or a `MessageBox`. Each open screen has the values of its data store
property by path, such as `title` or `layout[0].toggled`, kept up to date as the server changes
them. The client reports a screen closed when the server asks it to, as a player's client does.

```typescript
const screens = client.getScreens();
screens.on('show', async (screen) => {
    console.log(screen.values.get('title'));
    await screens.write(screen.formId, 'layout[0].toggled', true);
    await screens.click(screen.formId, 'layout[1].onClick');
    await screens.close(screen.formId);
});
```

## Split screen

`client.subClient()` adds a second, third or fourth local player to a client's connection, as a
console's split screen does. Once the client has joined, `connect()` logs the player in with
`SubClientLoginPacket` and resolves when the server has spawned it. The server's packets for the
player reach its own `packet` event, and the client's `packet` event leaves them out. Every
packet the player sends with `send()` carries its sub-client id, 1 to 3, in the header.

```typescript
await client.connect();

const alex = client.subClient({ subClientId: 1, displayName: 'Alex' });
alex.on('packet', ({ name }) => console.log(`Alex got ${name}`));
await alex.connect();
await alex.disconnect();
```
