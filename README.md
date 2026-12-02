<p align="center">
  <img src="docs/brand/assets/prism.svg" width="96" height="96" alt="">
</p>

<h1 align="center">JSPrismarine</h1>

<p align="center">

[![Join the Discord server](https://img.shields.io/discord/704967868885762108?color=%237289DA&label=Discord)](https://discord.gg/kZZCDyCBbW)
[![npm](https://img.shields.io/npm/dt/@jsprismarine/prismarine)](https://www.npmjs.com/package/@jsprismarine/prismarine)
[![Latest release](https://img.shields.io/github/v/release/JSPrismarine/JSPrismarine?filter=jsprismarine%40*&label=latest&color=5ca48a)](https://github.com/JSPrismarine/JSPrismarine/releases/latest)
[![License: MIT OR MPL-2.0](https://img.shields.io/badge/license-MIT%20OR%20MPL--2.0-blue)](LICENSE)
[![Contributors](https://img.shields.io/github/contributors/JSPrismarine/JSPrismarine?color=%23E30B5D)](https://github.com/JSPrismarine/JSPrismarine/graphs/contributors)
[![Code Coverage](https://img.shields.io/codecov/c/github/JSPrismarine/JSPrismarine?token=WLXLSJOGN3&color=63A375)](https://codecov.io/gh/JSPrismarine/JSPrismarine)
[![GitHub Commit Activity](https://img.shields.io/github/commit-activity/m/JSPrismarine/JSPrismarine?color=%2387F4BC)](https://github.com/JSPrismarine/JSPrismarine/commits/master)

</p>

**A Minecraft server for Bedrock and Java players, built from Mojang's own game data to play like vanilla.**

Bedrock players on Minecraft <!-- fact:minecraft.newestRelease -->1.26.60 through 1.26.62<!-- /fact --> and Java Edition <!-- fact:java.version -->26.3<!-- /fact --> players join the same world with the normal game.

![A village from vanilla world generation, at dusk](https://raw.githubusercontent.com/JSPrismarine/JSPrismarine/readme-media/village-walk.gif)

JSPrismarine builds its blocks, items, mobs, loot, recipes and world generation at startup from the Bedrock behavior pack and Java Edition's datapack, instead of copying them into tables by hand. Supporting a new Minecraft release starts from Mojang's new files.

## What works today

Some vanilla behavior is still missing. A test suite compares the server with vanilla, and the [parity tracker](https://jsprismarine.dev/parity) shows what matches and what doesn't yet.

<table>
  <tr>
    <td width="50%" align="center"><img src="https://raw.githubusercontent.com/JSPrismarine/JSPrismarine/readme-media/combat.gif" width="100%" alt="A player fighting a zombie with a diamond sword"><br>Combat</td>
    <td width="50%" align="center"><img src="https://raw.githubusercontent.com/JSPrismarine/JSPrismarine/readme-media/trading.gif" width="100%" alt="Buying from a villager"><br>Villagers trade</td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="https://raw.githubusercontent.com/JSPrismarine/JSPrismarine/readme-media/lever-lamp.gif" width="100%" alt="A lever lighting a redstone lamp"><br>Redstone</td>
    <td width="50%" align="center"><img src="https://raw.githubusercontent.com/JSPrismarine/JSPrismarine/readme-media/cross-play.gif" width="100%" alt="A Java Edition player beside a Bedrock player"><br>A Java player in a Bedrock player's world</td>
  </tr>
</table>

- **Worlds.** The Overworld, Nether and End generate from Java's world generation data, with working portals.
- **Mobs.** Mobs spawn by Bedrock's spawn rules and act on Bedrock's AI goals and Java's brains. Villages get raided.
- **Survival.** Combat, effects, enchanting, crafting, furnaces, flowing water and fire.
- **Commands and packs.** Vanilla commands and Java datapack functions run, and your own Bedrock packs and datapacks load on top.
- **Bedrock and Java together.** Java Edition players sign in as usual, see Bedrock players in the tab list, and build, fight and change dimensions beside them. They can't yet move items in a survival inventory, which the [Java plan](docs/plans/java-multiprotocol.md) tracks.

When something behaves differently from vanilla, [open an issue](https://github.com/JSPrismarine/JSPrismarine/issues/new) with what you did and what you saw.

## Play on the demo server

In Minecraft, open **Servers → Add Server** and enter <!-- fact:demo.address -->`demo.jsprismarine.dev`<!-- /fact --> with port <!-- fact:demo.port -->19132<!-- /fact -->. On Java Edition, add the same address under **Multiplayer → Add Server**. The server listens for Java on port <!-- fact:demo.javaPort -->25565<!-- /fact -->. Xbox, PlayStation and Switch have no **Add Server** button. The [joining guide](docs/guide/joining.md#when-you-cannot-connect) explains how to join from a console.

<!-- fact:demo.sponsor -->RespawnHost<!-- /fact --> provides part of the demo server's hosting. Rent a server of your own at <!-- fact:demo.sponsorLink -->[rspwn.click/jsprismarine](https://rspwn.click/jsprismarine)<!-- /fact --> for <!-- fact:demo.discount -->15%<!-- /fact --> off, and you help pay for our test servers.

## Run your own server

Each release ships the server as one executable for Linux (x64 and ARM64), macOS on Apple silicon and Windows x64, with no Node.js or Java to install. Download it from the [latest release](https://github.com/JSPrismarine/JSPrismarine/releases/latest), put it in the folder the server should live in, and start it from there:

```bash
# Linux and macOS: mark the download as executable once
chmod +x prismarine-linux-x64
./prismarine-linux-x64
```

```powershell
# Windows
.\prismarine-windows-x64.exe
```

macOS and Windows warn about the download the first time. [Running JSPrismarine](https://jsprismarine.dev/guide/running#run-the-prebuilt-server) shows how to allow it, and covers the console and every setting.

The first start downloads Mojang's Bedrock Dedicated Server (about <!-- fact:bds.size -->98 MB<!-- /fact -->) once for its vanilla behavior pack, since Mojang's license doesn't let us ship the pack inside the file. The server then writes `config.json` and `worlds/` in the folder you started it from, and listens on UDP port <!-- fact:server.port -->19132<!-- /fact --> for Bedrock and TCP port <!-- fact:server.javaPort -->25565<!-- /fact --> for Java. Friends add it under **Servers → Add Server** with your address. For players outside your network, forward both ports on your router. Playing on the same Windows PC as the server takes [one command](docs/guide/joining.md#when-you-cannot-connect).

## Write addons

Addons use Minecraft's own Script API, `@minecraft/server`, so a pack written for Bedrock Dedicated Server loads without edits. The prebuilt server is enough to write one: `addon install ./my-addon` links your folder, and `/reload` reruns its scripts.

- [Writing an addon](docs/guide/writing-addons.md) walks through one in JavaScript or TypeScript, and [Publishing addons](docs/guide/publishing-addons.md) lists it in the catalog.
- The [addon catalog](https://jsprismarine.dev/addons) lists the addons you can install today.
- [Add content with packs](docs/guide/extending.md#add-content-with-packs) covers blocks, items, mobs and world generation from packs and datapacks with no code.
- [Embed the server](docs/guide/extending.md#embed-the-server) starts JSPrismarine from your own Node.js program, and [the packages](https://jsprismarine.dev/packages) let you use the protocol, RakNet, NBT, LevelDB or Molang code without it.

## Work on the server

You need [Node.js](https://nodejs.org), [pnpm](https://pnpm.io/installation) and, for the default world, a JDK. [Running from source](https://jsprismarine.dev/guide/running#run-from-source) lists the versions.

```bash
git clone https://github.com/JSPrismarine/JSPrismarine.git
cd JSPrismarine
pnpm install
pnpm run dev
```

The first `pnpm run dev` downloads Java Edition's server jar (<!-- fact:java.size -->62 MB<!-- /fact -->) and the Bedrock Dedicated Server (about <!-- fact:bds.size -->98 MB<!-- /fact -->), then runs Mojang's data generator. That takes a few minutes. Later runs start from the cache and restart the server whenever you change a file. Read [CONTRIBUTING.md](CONTRIBUTING.md) before you send a change.

## Get involved

The [documentation](https://jsprismarine.dev/) covers running, configuring and hosting a server. Join us on [Discord](https://discord.gg/kZZCDyCBbW) or [open an issue](https://github.com/JSPrismarine/JSPrismarine/issues/new).

You can use JSPrismarine under either [MIT](LICENSE) or [MPL-2.0](LICENSE-MPL2), at your option. It is not affiliated with Mojang.
