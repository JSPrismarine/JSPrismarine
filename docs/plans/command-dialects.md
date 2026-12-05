# Command dialects and cross-edition player names

Started 2026-11-28. This plan is a working document: tick slices off, and add or reshape them as
the work teaches us things. It builds on [ADR 0026](../adr/0026-java-is-a-second-protocol-family-over-one-world.md),
which put Java and Bedrock players in one world, and on [the permissions plan](permissions.md),
which gave each player a typed subject.

## Goal

Every command line runs with the syntax, the tree and the feedback of the edition it was written
in. A Bedrock player, a Bedrock add-on's script and a behavior pack's `.mcfunction` get Bedrock's
`/scoreboard`, and a Java player and a datapack function get Java's. A Bedrock add-on keeps working
on a server that also has Java players, and a datapack keeps working on a server that also has
Bedrock players.

A Java player and a Bedrock player may share a username. Both keep it, and a command reaches either
one without guessing.

What done looks like:

- Every `CommandSource` carries the dialect of the text it runs, and nothing picks a dialect from
  who receives the output.
- A Java client is sent Java's command tree and a Bedrock client Bedrock's. Each tree matches its
  edition's official command data, and each is checked against it.
- Feedback is a translation key with arguments for each edition. Each client shows it in its own
  language, and the console shows English.
- A player's scores belong to the player, not to the name, so two players named `Steve` have two
  sets of scores.
- `java:Steve` and `bedrock:Steve` name one player each. A bare `Steve` still works whenever only
  one player has the name, and completions offer the qualified forms only while two players share
  it.

## Where the code is now

These are the facts on master when this plan was started.

There is one Brigadier registry. `registerVanillaCommands` in `packages/commands` builds 46 shared
commands, the Java-only ones the datapack runtime needs and the Bedrock-only ones, into one tree.
A Bedrock client is sent that tree flattened into overloads. A Java client is sent the same tree as
the `Commands` graph, so it also gets Bedrock-only commands such as `/tickingarea`. Where the two
editions spell a command differently, the tree holds both spellings side by side, as
`setdisplay belowname` and `below_name` show.

`CommandSource.dialect` exists, but it only says which selector grammar a source would like, and
nothing reads it while parsing. Each selector argument fixes its grammar when it is declared, Java
unless the declaration says Bedrock. The sources set it like this:

| Source | `dialect` today | What its text is |
| --- | --- | --- |
| A player typing a command (`CommandManager.vanillaSource`) | `bedrock`, for Java players too | the client's edition |
| The console | `java` | either |
| Script API `runCommand` and selectors | `bedrock` | Bedrock |
| `#minecraft:tick`, `#minecraft:load` and `/schedule` | `java` (the default) | Java |
| Behavior pack functions and `tick.json` | `java` (the default) | Bedrock |
| Command blocks | `java` (the default) | whoever typed it |

Feedback is a plain English string passed to `sendFeedback`. Since #3931 `/scoreboard` sends Java's
text to everyone. A Bedrock player should see what BDS sends instead: Bedrock's
`commands.scoreboard.objectives.list.count` is `Showing %1$d objective(s) on scoreboard:`, followed
by one `commands.scoreboard.objectives.list.entry` line per objective. Most other commands still
send text of the server's own (#3930).

Player names already work as separate accounts. `sameAccount` in `playerIdentity.ts` lets a Java
player and a Bedrock player with the same name be online at once, and `playerKeyOf` files their
saved records under different keys (`java:<uuid>` and the XUID). Everything that goes by name is
still shared, though:

- `/scoreboard` keys every holder by name, as a fake player. `scoreHolders` turns `@s` into the
  entity's name, so both `Steve`s read and write one score.
- `name=Steve`, a bare `Steve` in an entity argument, `/msg Steve` and bans by name match both
  players.
- A Bedrock gamertag may contain spaces, which a Java command line can only write in quotes.

## Decisions

### The text's origin picks the dialect

A source's dialect is the edition its command text was written in, not the edition of whoever reads
the output. A Bedrock add-on's script runs Bedrock commands even while only Java players are
online, so going by the receiver would break add-ons.

| Source | Dialect |
| --- | --- |
| A player | the player's client edition |
| The console | the `console-command-dialect` setting, `java` by default, which keeps today's behavior |
| Script API `runCommand`, `Dimension.runCommand`, selectors | `bedrock` |
| A behavior pack's `.mcfunction` and `tick.json` | `bedrock` |
| A datapack function, `#minecraft:tick`, `#minecraft:load`, `/schedule` of one | `java` |
| A command block or command block minecart | the dialect saved on the block entity, below |
| `execute … run` | the dialect it was called in |
| `/function` | the dialect of the function it calls, for the lines inside it |

A command block saves the edition of the client that last set its command, and runs the command in
that edition's syntax. A block no Java client set is `bedrock`, since the world format is
Bedrock's, and only a Java command adds a tag to the block's compound. A command block minecart
still runs as `bedrock`, whoever set it.

### One tree per edition, over one layer of verbs

`packages/commands` builds two registries, `registerJavaCommands` and `registerBedrockCommands`.
Each one holds only its edition's commands, in its edition's shape, and the dialect picks which
registry parses a line. The bodies do not fork: both trees call the same `CommandHost` verbs and the
same resolvers (`scoreHolders`, `select`, `resolvePosition`), and a command whose syntax is the
same in both editions defines its nodes once and registers them in both trees.

One merged tree with dialect-gated nodes was the other option. It was rejected because the two
editions disagree inside a single argument (block states, items, gamerule names, selector
arguments), and Brigadier's argument types parse without seeing the source. Two trees also make
each one checkable against its edition's official data: `tables/javaCommands.json` and
`tables/bedrockCommands.json` are already in the package.

Each selector argument takes its grammar from the tree it is in: Bedrock's tree builder gives each
one Bedrock's grammar through `inDialect`.

### Feedback is a keyed message

A command body returns its feedback as a `CommandMessage`, a translation key and arguments for each
edition, instead of a string:

```ts
current.sendFeedback({
    java: ['commands.scoreboard.objectives.list.success', [count, objectiveList]],
    bedrock: ['commands.scoreboard.objectives.list.count', [count]]
});
```

The source renders it for whoever reads it. A Java player's presenter sends a translatable
component, and a Bedrock player's sends the key as a translated text packet, as BDS does, so each
client shows the line in its own language. The console renders English from Java's `en_us.json`
and Bedrock's `en_US.lang`, which the cache already holds. The reader's edition picks the message,
which is the only place the receiver matters: a Bedrock player who runs a Java datapack function
from chat still gets Bedrock's feedback.

A message whose edition has no key, such as a Java-only command run from the Bedrock console, falls
back to the other edition's text.

### A player's scores belong to the player

A selector or a name that resolves to a player scores that player's participant, a `Player` in
the scoreboard's terms, keyed by `playerKeyOf`. The level save already writes participants in the
form BDS writes. Only a name that matches no player is a fake player.

Java keys a player's score by name, so a datapack that scores a player who is offline expects the
score to be there when they come back. Under this plan the score is there, because a player
participant is matched by name whenever exactly one player participant has the name.

### Usernames stay shared, and a qualifier picks one

Both players keep the username they logged in with. A command names one of them with an edition
prefix, `java:Steve` or `bedrock:Steve`, which an entity argument, a score holder argument and
`name=` all accept. A bare `Steve` matches every player with that name:

- An argument that takes several players acts on all of them.
- An argument that takes one refuses with a message that names `java:Steve` and `bedrock:Steve`.

Completions offer the bare name while only one online player has it. While two do, they offer the
two qualified names instead, and they match on the name after the prefix, so typing `Ste` offers
both. A name with a space completes in quotes.

Java's client reads a player name with Brigadier's `readString`
(`EntitySelectorParser.parseNameOrUUID`). Unquoted, that stops at the `:`, so a typed `java:Steve`
is underlined as an error while the player types it. Quoted, `"java:Steve"` reads as one name, so
Java's tree completes the qualified name in quotes. The server parses every line itself, so the
unquoted form runs too; the underline is the whole cost.

The same reader refuses a name longer than 16 characters, so `"bedrock:"` before a 12-character
gamertag underlines even when quoted. That case is rare enough to leave as an underline.

An offline-mode login may pick any name, so the server refuses a login whose name starts with
`java:` or `bedrock:`, and a qualified name always means the qualifier. No online account can
carry a `:`: Java profile names are `A-Z`, `a-z`, `0-9` and `_`, and Xbox gamertags are letters,
digits and spaces.

The tab list and chat show plain usernames.

## Open questions

- Should a bare name that matches two players prefer the sender's own edition instead of refusing?
  That is friendlier in chat, but it means one line names different players depending on who types
  it.
- Should `/tellraw` and `/titleraw` components that name a score (`{"score": {"name": "Steve"}}`)
  take qualifiers too?

## Slices

- [x] **Dialect on the source.** Set `dialect` for every source in the table above, add
      `console-command-dialect`, add `CommandSource.withDialect`, and run each function's lines in
      its own edition's dialect. A command block saves the edition of the client that set it.
      Nothing parses by the source's dialect yet, so a player sees no change until the next
      slice. A command block minecart's dialect is still to do.
- [x] **Two trees, from the hand-written commands.** `registerVanillaCommands(dialect)` builds
      one tree per edition, and the dialect picks which one parses a line. Java's is the
      hand-written commands without Bedrock's own, with Java's signatures merged in. Bedrock's is
      the hand-written commands without the Java-only ones, and the Java merge no longer retypes
      its arguments. A Java client is sent Java's tree as its command graph and a Bedrock client
      Bedrock's as its packet, and each is pinned by its own digest.
- [x] **Bedrock's tree from Bedrock's data.** Bedrock's tree is rebuilt from
      `tables/bedrockCommands.json`, each overload running the hand-written form it matches, and
      the packet sends those overloads as the table spells them. Every selector in Bedrock's tree
      reads Bedrock's grammar. `/execute` keeps its hand-written tree, because matching carries no
      redirect or fork across. An overload is sent only as far as an executor reads it: when this
      slice landed, 87 of the table's overloads for registered commands were sent whole, 35 only
      up to a parameter no executor reads, and 36 not at all (#4072). `commands.tree`'s
      `bedrock-overload` scenario records each one that is not sent whole. The
      `command-dialects` loopback scenario checks that a Java player's `@e[type=pig,limit=1]` and
      a Bedrock player's `@e[type=pig,c=1]` both resolve.
- [ ] **Keyed feedback.** Add `CommandMessage`, render it in both presenters and the console, and
      move `/scoreboard` to it as the first command. Capture Bedrock's `/scoreboard` answers with a
      `@bdsSee` exchange scenario for each pinned protocol, and check the Java keys against
      `en_us.json`. #3930 then moves the other commands over one by one.
- [ ] **Scores belong to players.** Resolve a player holder to its participant, keep fake players
      for names that match no player, and add a loopback scenario where a Java `Steve` and a
      Bedrock `Steve` keep separate scores.
- [ ] **Qualified names.** Parse the `java:` and `bedrock:` prefixes in entity, score holder and
      `name=` arguments, quoted or not, refuse logins whose name starts with either, refuse an
      ambiguous single target with the qualified names, and offer the qualified forms in
      completions while a name is shared, quoted in Java's tree. Check with the Java client and a
      Bedrock client that a qualified line is sent and runs.

Each slice that changes what a client sees gets a loopback scenario under
`packages/client/src/scenarios/`, and each Java or Bedrock behavior it copies is checked against the
pinned jar or the pinned BDS.
