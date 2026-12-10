---
name: java-bringup
description: Bring up a new Java Edition release or snapshot for the vanilla datapack and reports. Use when pinning a new Java release, tracking a Java snapshot as the preview, or when the user says "bring up Java <release>".
---

# Java bring-up

Bringing up Java release R means: pin its server jar, generate its datapack and reports, derive
the delta from the previous release mechanically, implement the delta as gates, regenerate every
derived table, and prove the result through the loaders and the parity suite. The design and its
reasons are in [docs/plans/java-datapack-version-support.md](../../../docs/plans/java-datapack-version-support.md);
read sections 3 and 4 before starting. The Bedrock counterpart is the protocol-bringup skill.

**A preview** (a snapshot or pre-release, pinned so the server is ready when the release ships)
takes the same steps with these differences:

- Mark its `sources.json` entry `"preview": true`. The manifest allows one preview, and refuses a
  preview older than `defaultVersion`.
- Keep one preview only. A new preview replaces the previous one: delete the old entry and its
  cache directories. Its delta note stays as a dated record. The `datapack.preview` parity family
  reads the preview from `sources.json`, so it needs no edit.
- Re-pin the preview only when the data pack format major changes or Mojang publishes a
  pre-release. A minor-only format bump is backward compatible by Mojang's definition and needs
  no gate: attach its diff to the tracking issue and keep the current pin. `java:track --formats`
  reads both jars' `version.json` and makes this call, and the scheduled workflow comments a
  minor bump on the tracking issue for you.
- Step 9 runs only when R is a release.

Work the steps in order; each later step consumes the one before it. Commit each completed,
validated slice (commit-discipline skill) and add Changesets per [docs/guide/versioning.md](../../../docs/guide/versioning.md).

The scheduled `java-track` workflow runs `java:track`, which decides from piston-meta whether to
re-pin the preview, promote a shipped release or start a preview, and makes the change with
`--apply`. It then runs steps 1, 2, 3, 5 and the mechanical half of 6, and opens a draft pull
request. Bringing that pull request in is steps 4, 6's reviews, 7 and 8. The rules it decides by
are in `packages/bedrock-data/utils/java/tracking.ts`.

## 1. Pin

`pnpm --filter @jsprismarine/bedrock-data run java:track --apply` does this step for whatever
piston-meta has published, and also moves the retired preview's release directories to the new id.
To pin a version it would not pick, do it by hand: find R in Mojang's piston-meta version manifest and open its version JSON. Copy the server
download's `url` and `sha1`, download it, and measure its sha256 (`shasum -a 256`) and size. Add
an entry under `javaServer.versions` in `packages/bedrock-data/sources.json`, shaped like the
existing ones; a snapshot also gets `"preview": true`. A release that is not yet the default gets
`"bedrockProtocol": <n>`, the pinned `bds` protocol of the same game drop, which its mapping and
item tables map onto; the manifest refuses the entry without it. Then:

```sh
pnpm --filter @jsprismarine/bedrock-data run fetch:sources --java <R>
```

Done when: the fetch verifies the hash, and `pnpm run bringup:java --java <R> --quick` passes its
pins stage.

## 2. Generate

```sh
pnpm --filter @jsprismarine/bedrock-data run datagen:java --java <R>
pnpm run bringup:java --java <R>
```

`datagen:java` writes `vanilla-datapack/<R>/` and `java-reports/<R>/generated/reports/` under
`node_modules/.cache/jsprismarine/`. The bring-up tool's generate and reproducibility stages
check the witness files and regenerate into scratch space to compare. The later stages fail
until step 4 is done; read only the first three here.

Done when: the reproducibility stage passes (every file byte-identical across two runs), and
`vanilla-datapack/<R>/version.json` names R with the data pack format and data version Mojang
lists for it.

## 3. Mechanical diff

```sh
pnpm --filter @jsprismarine/bedrock-data run java:diff <old> <R> --out docs/research/java-<R>-delta.md
```

`<old>` is the release R is measured against: `defaultVersion` for a preview. The output is the
skeleton of the delta note. Turn it into `docs/research/java-<R>-delta.md`, shaped like
[protocol-2225-delta.md](../../../docs/research/protocol-2225-delta.md), with these sections:

- **Which release this is**: the release id, data pack format, data version and JDK from both
  `version.json` records, and where the pin came from.
- **How the delta was derived**: the `java:diff` command and the changelog it was checked against.
- **Renamed and moved directories**: each rename under `data/minecraft/`, with the registry that
  reads it.
- **Grammar changes**: each added or removed JSON key per registry directory, read against real
  files to say whether it is a rename, a new optional field or a removal, and which package owns
  the grammar.
- **New registry entries**: new types in `feature_type`, `loot_function_type` and the other
  registries the derived-list tests check, and which handler each needs.
- **Blocks, items and entity types**: the new ones, with block state counts, and whether each has
  a Bedrock counterpart.
- **Verified but not implemented**: what step 4 leaves for later, with an issue each.
- **Sources**: Mojang's changelog for R and every other page relied on.

Done when: every changed directory, key and registry entry in the `java:diff` output is listed in
the note with its source, and the note agrees with Mojang's changelog everywhere they overlap.

## 4. Gates

For each grammar change in the note, add one `SINCE_` constant in the package that owns the
grammar, named for the change and compared against the target's data pack format major (plan
section 3, "Gates in the parsers"). Give each change a two-sided test: the old spelling parses
under the old target and the new spelling under the new one. Handle each new type the
`unhandledJavaTypes.test.ts` suites name, or add it to the package's reviewed `unhandled` list.

```sh
pnpm run bringup:java --java <R> --quick
```

Done when: the strict load and corpus stages pass, so R's vanilla datapack loads with no error
diagnostic and the corpus suites in `loot`, `recipes`, `predicates`, `advancements`, `features`
and `structures` pass against R.

## 5. Derived data

```sh
pnpm --filter @jsprismarine/bedrock-data run java:regenerate --java <R>
```

`java:regenerate` runs each generator below in order with `--java <R>` and stops at the first
failure; `packages/bedrock-data/utils/java/regenerate.ts` holds the list. It skips
`dump:java-management` and `dump:java-target` unless R is the default, and `dump:java-textures`
when R pins no client jar. The generators: `dump:java`, `dump:java-goals`, `generate:tables`,
`generate:block-properties`, `generate:block-support`, `generate:block-states`,
`generate:item-types`, `dump:java-protocol`, `dump:java-textures`, `dump:java-management` and `dump:java-target`, which
writes the default's data pack format and data version into `@jsprismarine/packs` as the loader's
default target.

`dump:java-management` copies R's `reports/json-rpc-api-schema.json`, the Server Management
Protocol's method catalog, into `packages/management-protocol/src/mojangApi.json` and regenerates
the types in `mojangApi.ts`. Run it for the release the server speaks, not a preview. A renamed
parameter then fails the server's typecheck, and a new method adds a failing `protocol.management`
parity row.

`dump:java-protocol` writes everything a Java client connecting with R needs under
`packages/protocol/src/java/versions/<R>/`: the protocol number, packet ids, block states, static
registries, English, a `tables.ts` gathering them, and, by running R's server, its configuration
phase. It then regenerates `javaReleases.ts` and `newest.ts` from every release directory,
leaving snapshots out of `JAVA_RELEASES` and exporting the pinned preview as
`JAVA_PREVIEW_RELEASE`, so a release becomes the one the server speaks without hand edits. It
needs a JDK the jar runs on. Code that serves a Java connection reads its release's tables from
`connection.protocol.tables`; code with no connection imports
`@jsprismarine/protocol/java/versions/newest`, never a release's own directory.

`dump:java-textures` matches R's client jar textures to the vanilla Bedrock textures in
`bedrock-samples` and writes the table `@jsprismarine/java-packs` retextures Java's vanilla textures
with, `packages/java-packs/src/generated/vanillaTextures.json`. It needs R's `client` entry in
`sources.json`, with the client jar's URL, sha1, sha256 and size from R's piston-meta package.

Regenerate the worldgen vectors for R as well. A new Java identifier with no Bedrock counterpart
goes into the reviewed loss list before the generator will emit.

Done when: running each generator a second time leaves an empty diff.

## 6. Transcriptions

```sh
pnpm --filter @jsprismarine/bedrock-data run java:transcriptions --java <R>
pnpm --filter @jsprismarine/bedrock-data run java:sources --update --java <R>
PARITY_UPDATE_BEHAVIOR_GAPS=1 pnpm exec vitest run packages/parity/src/java.transcriptions.test.ts
```

The first command fingerprints every member a `@javaSource` tag names in the default release's
jar and in R's, and writes a "Transcriptions to re-read" section into
`docs/research/java-<R>-delta.md`: each changed member with the diff of its listing and the code
that tags it, each removed or renamed member with the closest member R has, and the methods of
other classes that tagged members call whose bytecode changed. `bringup:java` runs the same thing
as its transcriptions stage. The second stamps R's fingerprint for every member R did not change
and lists the ones it did. The third records each changed member as a `deferred` row with R's id
in `packages/parity/goldens/behavior-gaps.json`.

For each changed member, read the diff against the code that tags it. When the copy still
matches, or once it has a `SINCE_` gate for R, restamp with
`java:sources --update --java <R> --reviewed <spelling>` and run the third command again to drop
its row. Read the advisory callees and tag the ones a copy depends on.

A behavior gate compares the target's **data version**, not its format, since code changes in
versions that share a format. Name the constant for the change, set it to the data version of the
first pinned version that showed it (R's, from `vanilla-datapack/<R>/version.json`), and test with
`readsSince` from `@jsprismarine/packs/javaDataTarget`. The copy gets the data version from the
world it runs in: `level.javaDataVersion` in prismarine's content adapter,
`GoalWorld.javaDataVersion()` and `WorldActions.javaDataVersion()` in the content packages, or a
parameter on a pure function. Give it a two-sided test that runs the copy as both releases.
`mthTrig` in `@jsprismarine/math/javaMth` is the worked example.

A member R moved to a superclass, to another descriptor or under another name keeps its 26.3
spelling, since the default still resolves it there. Restamp it as a move: a reviewed spelling
that resolves to another member in R is recorded in the golden's `moves` for R, and one R no longer
resolves at all takes `--moved <spelling>=<its spelling in R>`. The family checks R against the
moved member. Most of a release's changed members are refactors; normalize the two listings
before reading them, as `docs/research/java-26.4-pre-1-transcription-review.md` describes.

Done when: every changed member is either restamped or has a deferred row, and each removed or
renamed tag is fixed or has an issue.

## 7. Prove it

```sh
pnpm run bringup:java --java <R>
```

The nine stages are pins, generate, reproducibility, strict load, corpus, noise chunks, server
boot, command tree and transcriptions. The noise chunks stage generates chunk 0, 0 of the Overworld, the Nether
and the End from R's data. The server boot starts a flat-world server through the client-e2e
harness with `content-java-version` set to R, and the command tree stage checks that it built its
vanilla command tree. A failed stage prints its first 20
diagnostics or differing files; fix those and re-run.

Done when: every stage reports PASS and the command exits 0.

## 8. Parity family

The `datapack.default` and `datapack.preview` families load the default's and the preview's
vanilla datapack through the public loader and assert registry counts and corpus results against
each release's own reports. Both read their release from `sources.json`, so a new R needs no new
family: run `packages/parity/src/datapack.preview.test.ts`, or the default's when R is a release,
and record the rows R leaves open in its reviewed list.

For a preview R, also play the behavior and world generation families on it, which the merge
group does after the bring-up lands: `JSP_JAVA_RELEASE=R PARITY_UPDATE_BEHAVIOR_GAPS=1 pnpm exec
vitest run $(node packages/parity/scripts/preview-files.ts)` records each row R alone shows under
`<family>@preview` in `packages/parity/goldens/behavior-gaps.json`. Fix what you can and point
each row you leave at its issue.

Each Java packet definition names its vanilla codec with `@javaSource`, so with R's jar cached
the `java.transcriptions` family lists each packet whose layout R changed. Read each against its
definition. For a preview, gate the changed field on a gate in
`packages/protocol/src/java/wire/javaGates.ts` so both releases keep working, add a round-trip
sample for each release in `javaPackets.test.ts`, and restamp. A server whose
`content-java-version` names the preview then serves preview clients.

`dump:java-protocol` makes R the newest release when R is not a snapshot: it rewrites
`NEWEST_JAVA_RELEASE` in `javaReleases.ts` and the imports of `newest.ts` to R's directory. Only
after that, run `pnpm --filter @jsprismarine/parity exec vitest run src/protocol.java-client.test.ts`,
which measures whatever release `NEWEST_JAVA_RELEASE` names. Its first test lists each packet R
added that no behavior claims, and each claimed packet R dropped:

- For a new packet, add it to the `needs` of the behavior it serves in that file's `BEHAVIORS`,
  or to a new behavior.
- For a dropped packet, remove it from the `needs` or `equivalents` that name it, and add the
  packet R replaced it with, if any, to the same behavior. A recorded gap cannot stand in for a
  stale claim.

Then record the rows the server now lacks with `PARITY_UPDATE_BEHAVIOR_GAPS=1` and point each new
gap at its area's issue.

Done when: the family's test passes against R's real data and the dashboard shows its row, and
`protocol.java-client` passes.

## 9. Flip the default

Only when R is a release. Set `javaServer.defaultVersion` to R. Keep R's `bedrockProtocol` while
it names a newer Bedrock protocol than `bds.defaultProtocolVersion`, as `java:track --apply` sets it
when the preview paired with a Bedrock protocol newer than the default, and remove it once the Bedrock default reaches it,
since the default then derives the same pair. Delete the preview entry and its cache directories, and the previous
default's entry unless it stays pinned with a `bedrockProtocol` of its own. Then regenerate the
checked-in re-exports under `packages/bedrock-data/src/jsp/java/`, which name the default release:

```sh
pnpm --filter @jsprismarine/bedrock-data run generate
```

Update `blending.json` and the guide pages that name the release the server runs. Master's
Regenerate workflow writes the docs facts once the change lands. Every `java.transcriptions` row of R in `behavior-gaps.json` has to be read and
restamped before the flip, since the family then checks R's fingerprints and fails on a change.
Then run
`JSP_REGENERATE_LOCAL=1 pnpm --filter @jsprismarine/bedrock-data run java:sources --update`. The
variable lets the command past the commit gate, which leaves plain stamps to master; the parity
family needs this one in the change. With R the default, the command turns R's moves into its
names and rewrites each `@javaSource` and `@javaSee` tag whose spelling R no longer resolves to the
moved member, merging two tags of one comment that become the same. The old release's move then
lists every member the merged tags named. Review the retagged lines it
prints, and fix by hand each tag it reports as a move R does not resolve.

To retire the previous default once nothing needs it, run
`pnpm --filter @jsprismarine/bedrock-data run java:retire <old> --dry-run`, read what it lists, then
run it without `--dry-run`. It removes the release's `sources.json` entry, pack hash, release
directories, fingerprints and gap rows. It keeps the Java protocol directory while a package
export or another module names it, and otherwise deletes it and writes `javaReleases.ts` and
`newest.ts` again. It refuses a release a pinned Bedrock protocol still pairs
with unless `--drop-pair` is passed. Then regenerate with `generate`, and delete the old branch
and two-sided test of each `SINCE_` gate it lists.

Done when: `pnpm run test` passes with the old release's directories gone, except the Java protocol
directory `java:retire` reports as kept, and a search for the old release id outside dated notes
finds only gates named for a change, that kept directory and the files the report lists as naming
it.
