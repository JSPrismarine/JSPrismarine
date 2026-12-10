---
title: '@jsprismarine/bedrock-data errors'
description: The code, message and meaning of every error @jsprismarine/bedrock-data throws.
group: Documents
category: Errors
---

# @jsprismarine/bedrock-data errors

These are the errors `@jsprismarine/bedrock-data` throws. [The error reference](README.md) explains how to read an entry.

<!-- fact:errors.page.bedrock-data -->
## `BEDROCK_DATA_JAVA_RELEASE_NOT_PINNED`

`sources.json pins no Java release {release}; the pinned releases are {releases}`

Thrown as `BedrockDataErrors.JavaReleaseNotPinned`, which extends `Error`.

`java:retire` was asked for a Java release that `sources.json` does not pin. Check the id
against the `javaServer.versions` keys the message lists.

## `BEDROCK_DATA_JAVA_VERSION_NOT_GENERATED`

`` {path} is missing; run `pnpm --filter @jsprismarine/bedrock-data run datagen:java --java {release}` ``

Thrown as `BedrockDataErrors.JavaVersionNotGenerated`, which extends `Error`.

`java:retire` reads the data version and data pack format of the oldest Java release that
stays pinned from the `version.json` `datagen:java` writes, to tell which gates are dead.
Generate it with the command the message names.

## `BEDROCK_DATA_RETIRE_NEEDS_RELEASE`

`` java:retire needs a release id, such as `java:retire 26.3 --dry-run` ``

Thrown as `BedrockDataErrors.RetireNeedsRelease`, which extends `Error`.

`java:retire` ran without a release id. Name the pinned Java release to retire, and add
`--dry-run` to print what the command would remove first.

## `BEDROCK_DATA_RETIRING_DEFAULT_JAVA_RELEASE`

`Java {release} is the default release; make another release the default first`

Thrown as `BedrockDataErrors.RetiringDefaultJavaRelease`, which extends `Error`.

`java:retire` was asked for the default Java release, which the server runs when no
`content-java-version` names another. Promote a newer release to the default first.

## `BEDROCK_DATA_RETIRING_PAIRED_JAVA_RELEASE`

`Java {release} pairs with Bedrock protocol {protocol}, which sources.json still pins; pass --drop-pair to retire it anyway`

Thrown as `BedrockDataErrors.RetiringPairedJavaRelease`, which extends `Error`.

`java:retire` was asked for a Java release that a Bedrock protocol `sources.json` still pins
pairs with, so that protocol's mapping and item tables are generated from it. Retire the
Bedrock protocol first, or pass `--drop-pair` to retire the Java release and leave the
protocol without a Java pair.
<!-- /fact -->
