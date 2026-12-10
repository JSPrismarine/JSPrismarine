import { defineErrors } from './defineErrors';

/** The errors `@jsprismarine/bedrock-data` throws. */
export const BedrockDataErrors = defineErrors('bedrock-data', {
    /**
     * `java:retire` ran without a release id. Name the pinned Java release to retire, and add
     * `--dry-run` to print what the command would remove first.
     */
    RetireNeedsRelease: 'java:retire needs a release id, such as `java:retire 26.3 --dry-run`',
    /**
     * `java:retire` was asked for a Java release that `sources.json` does not pin. Check the id
     * against the `javaServer.versions` keys the message lists.
     */
    JavaReleaseNotPinned: 'sources.json pins no Java release {release}; the pinned releases are {releases}',
    /**
     * `java:retire` was asked for the default Java release, which the server runs when no
     * `content-java-version` names another. Promote a newer release to the default first.
     */
    RetiringDefaultJavaRelease: 'Java {release} is the default release; make another release the default first',
    /**
     * `java:retire` was asked for a Java release that a Bedrock protocol `sources.json` still pins
     * pairs with, so that protocol's mapping and item tables are generated from it. Retire the
     * Bedrock protocol first, or pass `--drop-pair` to retire the Java release and leave the
     * protocol without a Java pair.
     */
    RetiringPairedJavaRelease:
        'Java {release} pairs with Bedrock protocol {protocol}, which sources.json still pins; pass --drop-pair to retire it anyway',
    /**
     * `java:retire` reads the data version and data pack format of the oldest Java release that
     * stays pinned from the `version.json` `datagen:java` writes, to tell which gates are dead.
     * Generate it with the command the message names.
     */
    JavaVersionNotGenerated:
        '{path} is missing; run `pnpm --filter @jsprismarine/bedrock-data run datagen:java --java {release}`'
});
