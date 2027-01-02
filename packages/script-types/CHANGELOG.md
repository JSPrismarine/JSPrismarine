# @jsprismarine/script-types

## 0.30.4

### Patch Changes

- [#4475](https://github.com/JSPrismarine/JSPrismarine/pull/4475) [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4493](https://github.com/JSPrismarine/JSPrismarine/pull/4493) [`12dfb50`](https://github.com/JSPrismarine/JSPrismarine/commit/12dfb5060d33e04007e012d710c59c728dbcf44f) Thanks [@filiphsps](https://github.com/filiphsps)! - Send a player to an exact place in another level from a script
  
  `levels.transfer` of `@jsprismarine/server` takes a `location`, a `dimension` and a `rotation`, where it could only go to the player's last position or the spawn. `levels.sharedParts` names the parts of a player's record two levels share through `player-data-groups`.

- [#4493](https://github.com/JSPrismarine/JSPrismarine/pull/4493) [`077b880`](https://github.com/JSPrismarine/JSPrismarine/commit/077b8809dd99ab0f34212e65f75d94f867fea64e) Thanks [@filiphsps](https://github.com/filiphsps)! - Lock a player's inventory from a script
  
  `players.setInventoryLocked` of `@jsprismarine/server` keeps a player from moving, dropping, swapping or crafting with what they hold. The server refuses the move before it touches a stack and shows the client its slots again, on both editions.

- [#4493](https://github.com/JSPrismarine/JSPrismarine/pull/4493) [`d40e84a`](https://github.com/JSPrismarine/JSPrismarine/commit/d40e84a01f90d4ef5d83c092e6e9d365c66dc578) Thanks [@filiphsps](https://github.com/filiphsps)! - Show a server icon in Java Edition's multiplayer screen
  
  The server sends the 64 by 64 `server-icon.png` in its data folder with its status, as a vanilla Java server does. An addon reads the icon as `serverList.icon` of `@jsprismarine/server` and changes it with `serverList.update({ icon })`, which takes a PNG data URL, the picture's RGBA bytes, or `null` for none.
  
  `JavaStatusSource` of `@jsprismarine/prismarine` gains `getIcon`, so code that builds one of its own has to add it. Return `undefined` for no icon.

- [#4492](https://github.com/JSPrismarine/JSPrismarine/pull/4492) [`90a7f6a`](https://github.com/JSPrismarine/JSPrismarine/commit/90a7f6a87264509a4aa23a45a9052abbcd1a4123) Thanks [@filiphsps](https://github.com/filiphsps)! - `serverList.update` in `@jsprismarine/server` takes several MOTDs as `motd: { motds, order }`. Each client gets another one every time it refreshes its server list, `in-order` or at `random`. The server remembers each client's place by IP address in a bank with a fixed number of slots, where a new client takes the slot of the one that asked longest ago, so a flood of pings cannot make it allocate more memory. RakNet exports the bank as `RefreshBank`, and `ServerName.update` takes a `rotation`. NetherNet's `HttpSignalingOptions.status` gets the client's IP address, and `NetherNetServer.setAdvertisement` also takes a function of it.

- [#4492](https://github.com/JSPrismarine/JSPrismarine/pull/4492) [`0deac28`](https://github.com/JSPrismarine/JSPrismarine/commit/0deac2879d2f9902e833a5e0f3a855a01b0e2eba) Thanks [@filiphsps](https://github.com/filiphsps)! - `serverList.update` accepts negative `onlinePlayers` and `maxPlayers`, down to -2147483648.

- [#4492](https://github.com/JSPrismarine/JSPrismarine/pull/4492) [`98fd01a`](https://github.com/JSPrismarine/JSPrismarine/commit/98fd01aeaa2f96cf25e779bab45b116675b1d82d) Thanks [@filiphsps](https://github.com/filiphsps)! - `serverList.pinMotd(motd)` in `@jsprismarine/server` shows one MOTD over the changes of every pack in every level, until `serverList.unpinMotd()` or a server stop. `serverList.pinnedMotd` reads it. A pack that every level loads runs once per level, and the copy that changed the list last used to win, so no pack could keep a maintenance notice up by itself.

## 0.30.3

No changes in this release.

## 0.30.2

No changes in this release.

## 0.30.1

No changes in this release.

## 0.30.0

### Patch Changes

- [#4404](https://github.com/JSPrismarine/JSPrismarine/pull/4404) [`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4393](https://github.com/JSPrismarine/JSPrismarine/pull/4393) [`9b99b2d`](https://github.com/JSPrismarine/JSPrismarine/commit/9b99b2d20eb101ce915d3a7946e24113ca96ba30) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java Edition text components with click and hover events, Bedrock conversion, an addon `text` module, and a clickable `/help` proof of concept.

## 0.29.2

### Patch Changes

- [#4361](https://github.com/JSPrismarine/JSPrismarine/pull/4361) [`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

## 0.29.1

No changes in this release.

## 0.29.0

### Patch Changes

- [#4244](https://github.com/JSPrismarine/JSPrismarine/pull/4244) [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4336](https://github.com/JSPrismarine/JSPrismarine/pull/4336) [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4192](https://github.com/JSPrismarine/JSPrismarine/pull/4192) [`220f70c`](https://github.com/JSPrismarine/JSPrismarine/commit/220f70c03950e416124ead22b15ca457531e5610) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/server` gains `events.setPriority(signal, callback, priority)`, which orders a pack's before-event callback among every pack's: `lowest`, `low`, `normal`, `high`, `highest` and `monitor`, lowest first, so a protection pack at `highest` has the final say. A `monitor` callback sees the outcome but cannot change it, since the server puts back `cancel` and every value it set. Callbacks start at `normal` and keep their subscription order within a priority, so a pack that sets none runs as on Bedrock Dedicated Server. The typings declare the member with the `EventPriority` and `BeforeEventSignal` types.

- [#4211](https://github.com/JSPrismarine/JSPrismarine/pull/4211) [`8ccb8fa`](https://github.com/JSPrismarine/JSPrismarine/commit/8ccb8faae510bd84fbd18b4874bb8ad6f87835a8) Thanks [@filiphsps](https://github.com/filiphsps)! - `levels.arrivalOf(player)` in `@jsprismarine/server` says how a player came to be in their level: `{ cause: 'join' }` when they logged in there, and `{ cause: 'transfer' }` once `levels.transfer`, `/world tp`, a detach or a respawn in another level moved them there. A level's scripts see a login and an arrival as the same `playerSpawn`, so a pack that should act only on a login, such as one that sends every login to a lobby, reads this.

- [#4192](https://github.com/JSPrismarine/JSPrismarine/pull/4192) [`dd11875`](https://github.com/JSPrismarine/JSPrismarine/commit/dd11875435054d2dede9349d31d494a058b18b6f) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/server` gains `players`. `players.identity(player)` reads an online player's key, name, XUID, UUID, edition, protocol version, game version, device operating system, address and port, leaving out what the server does not know. `players.find(query)` looks up a player who has joined, online or not, by key, name, XUID or UUID, from the user cache. The key is the subject the server files permissions and bans under, in the form `/perms` takes, such as `xbox:2535428842768200`, so a pack can keep its own per-player data under the same id. A server without the member leaves it out, so a pack checks with `'players' in jsp`. `ClientConnection.getProtocolVersion` gives the protocol a client speaks, a Java player's included, and a Bedrock login's device keeps the game version its client reports.

- [#4207](https://github.com/JSPrismarine/JSPrismarine/pull/4207) [`e6d1c50`](https://github.com/JSPrismarine/JSPrismarine/commit/e6d1c504bbf9c7469f49cab2b9678a142f23e6cc) Thanks [@filiphsps](https://github.com/filiphsps)! - Packs can call each other in the same tick through `@jsprismarine/services`, a third JSPrismarine module loaded like `@jsprismarine/placeholders`. A pack provides a service under an id such as `economy:bank` with a `MAJOR.MINOR.PATCH` version, its methods and plain data. Another pack gets it with an npm-style range such as `^1.2` and calls a method with plain data and callbacks, and gets plain data back. A missing service, one outside the range, a missing method and a method that throws each throw an error that says which. A later pack in the world's pack order replaces an earlier pack's service of the same id, and `patch` replaces some of a service's methods and merges a JSON merge patch into its data, for the versions its range names. A pack's services and patches end when its scripts stop, as on `/reload`. The typings declare the module with the `ServiceDefinition`, `ServicePatch`, `Service`, `ServiceRegistration`, `ServiceInfo` and `ServiceMethod` types.

- [#4220](https://github.com/JSPrismarine/JSPrismarine/pull/4220) [`5481fc2`](https://github.com/JSPrismarine/JSPrismarine/commit/5481fc25e29b2358ee99509f178e683f49452384) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/server` has `playerStore`, JSON entries a pack keeps about an online player that every level reads, so a character or a purchase follows the player between levels and, through a linked account, between editions. Each pack's entries are filed by its header UUID, which the server supplies, and each player's under the key their saved record uses after account links resolve. A value must be JSON, an entry may take 32 KiB and one pack's entries for one player 256 KiB. The server writes the entries to `player-store/<uuid>.json` at each autosave, on a management save and when it stops. `@jsprismarine/errors` adds `PlayerStoreEntryTooLarge` and `PlayerStorePackFull`.

## 0.28.0

### Patch Changes

- [#4119](https://github.com/JSPrismarine/JSPrismarine/pull/4119) [`abb92d2`](https://github.com/JSPrismarine/JSPrismarine/commit/abb92d29407289c81c29d772099d42402253d363) Thanks [@filiphsps](https://github.com/filiphsps)! - `performance` in `@jsprismarine/server` reads the server's JavaScript heap: `heapUsedBytes`, `heapAllocatedBytes` and `heapLimitBytes`, which a pack can show as a RAM bar. JSPrismarine reads them from `v8.getHeapStatistics()` only when a script reads one.

## 0.27.0

### Patch Changes

- [#3816](https://github.com/JSPrismarine/JSPrismarine/pull/3816) [`9dc3e9c`](https://github.com/JSPrismarine/JSPrismarine/commit/9dc3e9c16eddde76bcbd2e269837d6ed4ba66d44) Thanks [@filiphsps](https://github.com/filiphsps)! - Behavior pack scripts that import `@jsprismarine/server` get `serverList`. Its `motd`, `levelName`, `onlinePlayers` and `maxPlayers` read what a server list shows now, and `serverList.update(options)` changes them on every transport at once: Bedrock's server list and LAN, the query protocol and Java Edition's multiplayer screen. `serverList.reset()` takes the pack's changes back, and they also go when its scripts stop, as on `/reload`. Where two packs change one property, the one that changed it last shows. A MOTD or second name with a `;` throws a `TypeError`, as does a count that is not a whole number from 0 to 2147483647. `maxPlayers` changes only what the list shows; the server still turns players away at `max-players`. `JsprismarineServerMembers.serverList` and `ScriptServerListMembers` are the embedder's side.

## 0.26.0

No changes in this release.

## 0.25.0

### Patch Changes

- [#3644](https://github.com/JSPrismarine/JSPrismarine/pull/3644) [`bebee44`](https://github.com/JSPrismarine/JSPrismarine/commit/bebee44cff690e812c33487e502c7acef5a33aa7) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/server` has `levels`. `current`, `list()` and `levelOf(player)` describe the server's levels. `transfer`, `create`, `attach` and `detach` move a player to another level and manage levels as `/world` does. Each of the four answers a promise that settles on a script tick after the server finishes.

## 0.24.0

No changes in this release.

## 0.23.2

No changes in this release.

## 0.23.1

No changes in this release.

## 0.23.0

### Patch Changes

- [#3385](https://github.com/JSPrismarine/JSPrismarine/pull/3385) [`266dac7`](https://github.com/JSPrismarine/JSPrismarine/commit/266dac78fdb51c354c47b79baa29d88ec4a6eae7) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/server` has a `config` member: `config.value` is the parsed JSON of the pack's `addons/<name>.config.json`, beside its folder, or `undefined` while there is no file; `config.write(value)` rewrites it; and `config.afterEvents.change` fires on the flush after the file changes on disk. The server reads, writes and watches the file, and a file that fails to parse keeps the last value and is logged once. For code that embeds the script host, `WorldScripts` and `LevelScriptsOptions` take an `addonConfig` store, and the module leaves `config` out without one. `@jsprismarine/script-types` declares the member with its `AddonConfigEvents`, `AddonConfigChangeSignal` and `AddonConfigChangeEvent` types.

- [#3382](https://github.com/JSPrismarine/JSPrismarine/pull/3382) [`dbe6d25`](https://github.com/JSPrismarine/JSPrismarine/commit/dbe6d25712f5edc27062dc9dcf9952cb384f388e) Thanks [@filiphsps](https://github.com/filiphsps)! - Behavior pack scripts that import `@jsprismarine/server` get `playerList`. `playerList.setDisplayName(player, name)` changes the name every client, and every later joiner, shows for the player in its player list, and nothing else: chat and the name above the head keep the login name. `playerList.reset(player)` gives the entry its login name back, and every name a pack set reverts when its scripts stop, as on `/reload`. An empty name throws. `PlayerSession.setPlayerListName()` is new, and `playerListEntryOf` takes the name to show.

- [#3218](https://github.com/JSPrismarine/JSPrismarine/pull/3218) [`fe5bae7`](https://github.com/JSPrismarine/JSPrismarine/commit/fe5bae7595e2b6983823bf9bc9e9c7d977e6bedd) Thanks [@filiphsps](https://github.com/filiphsps)! - A behavior pack script can now read which server it runs on from `@jsprismarine/server`: its `jsprismarine` export holds the server's `name`, `version`, `minecraftVersion` and `protocolVersion`. A pack leaves the module out of its manifest and loads it with `import()` inside `try`, so on Bedrock Dedicated Server the import rejects and the pack falls back. The new `@jsprismarine/script-types` package holds the TypeScript declarations for the module.
  
  An `async` callback passed straight to `system.run` or an event's `subscribe` now runs past its first `await`.

- [`25e9fe9`](https://github.com/JSPrismarine/JSPrismarine/commit/25e9fe9ba738a1ef0f7bb7791457f06f0503be4d) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `permissions` to `@jsprismarine/server`: `has`, `groupsOf`, `primaryGroupOf` and `metaOf` read a player's resolved permissions; `grant`, `revoke`, `addToGroup` and `removeFromGroup` write a player's record and `grantToGroup` and `revokeFromGroup` a group's, as `/perms` would; and `afterEvents.permissionsChange` fires after any write to the permission files, from a script, a command or an edit of the file, with a `target` naming the group, or the user by name with their `Player` while online. The server registers the `perms` placeholder namespace with `primary_group`, `groups`, `prefix`, `suffix` and `weight`. `@jsprismarine/script-types` declares the member, its event and its types.

- [`d62581f`](https://github.com/JSPrismarine/JSPrismarine/commit/d62581f59d618e7b6507c5acc2cc64cf40ae64a1) Thanks [@filiphsps](https://github.com/filiphsps)! - Behavior pack scripts have a second JSPrismarine module, `@jsprismarine/placeholders`, loaded like `@jsprismarine/server` with `import()` inside `try`. A pack registers a namespace with `register(namespace, { keys, resolve })`, any pack renders a text with `resolve(text, player?)`, and `namespaces()` lists what is registered. A token is `{namespace:key}`; one nobody provides, or whose resolver gives `undefined` or throws, stays as written, and a resolver that throws reaches the content log once per namespace. A namespace belongs to the pack that registered it and goes when the pack's scripts stop. `jsprismarine.maxPlayers` in `@jsprismarine/server` is the server's `max-players`. `@jsprismarine/script-types` declares both modules, with the `PlaceholderProvider`, `PlaceholderRegistration` and `PlaceholderNamespace` types. For code that embeds the script host, `WorldScripts` exposes the registry as `placeholders`, so the server can register namespaces of its own, and `LevelScriptsOptions` takes `maxPlayers`.

- [`ba69034`](https://github.com/JSPrismarine/JSPrismarine/commit/ba6903429558f03400b8d060bf1f74cbc953788a) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/placeholders` renders templates. `parse(shorthand)` turns `{player:name} &7{player:ping}ms` into a rawtext-style tree, and `render(template, player?)` renders a tree or a shorthand string to text, with the tick an animation in it next changes the text. Besides `text` and `placeholder`, a tree holds `if` nodes with a condition over placeholders and literals, `animate` nodes with frames and an interval in ticks, `gradient` nodes that color each character with the nearest `§` color, and rawtext's `translate`, `score` and `selector`. `@jsprismarine/script-types` declares `Template`, `TemplateNode` and `RenderedTemplate`.

- [#3218](https://github.com/JSPrismarine/JSPrismarine/pull/3218) [`f18ef7c`](https://github.com/JSPrismarine/JSPrismarine/commit/f18ef7c595f58a267b5371baab96390d0282616d) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/script-host` and `@jsprismarine/script-types` are published to npm. The script host's install script downloads the QuickJS library built for the machine, on macOS on Apple silicon, Windows on x64, and Linux on x64 and arm64 with glibc or musl, and checks its SHA-256, so scripts run on an installed server without a compiler. `JSP_SCRIPT_HOST_LIBRARY` names a library file to load instead.
  
  `ScriptHostErrors.LibraryNotBuilt` is replaced by `LibraryNotInstalled`, whose message says how to approve the install script for npm, pnpm or Bun. New entries cover a failed or corrupt download, a malformed manifest, and a library that is not the published build.
  
  `@jsprismarine/native-network` exports `PUBLISHED_PLATFORMS`, the platforms it publishes builds for.

- [#3336](https://github.com/JSPrismarine/JSPrismarine/pull/3336) [`cf86135`](https://github.com/JSPrismarine/JSPrismarine/commit/cf86135949f6903e026cf9ed9694a0799926a827) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/server` has three members that reach the running server: `performance`, which reads the server's ticks per second, their averages and how long its ticks take each time a script reads it; `getPing(player)`, a player's round trip time in milliseconds; and `bossBars.show(player, options)`, a boss bar on one player's screen that the pack updates and hides, and that goes away when the player leaves or the scripts stop. The embedder gives them through the new `members` option of `WorldScripts`, and a runtime without it leaves them out. `@jsprismarine/script-types` declares them, with the `Player`, `BossBar`, `BossBarOptions` and `BossBarColor` types they take.
