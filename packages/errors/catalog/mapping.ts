import { defineErrors } from './defineErrors';

/** The errors `@jsprismarine/mapping` throws. */
export const MappingErrors = defineErrors('mapping', {
    /**
     * A Bedrock biome has neither a Java biome it maps from nor a reviewed entry saying why not.
     * The generated mapping tables are stale; regenerate them.
     */
    UnmappedBiome: '{identifier} has no Java source and no reviewed loss',
    /**
     * Block properties were asked of a Java release that has no generated block property table:
     * `sources.json` in `@jsprismarine/bedrock-data` does not pin it, or the table was never
     * generated for it. Run the server on a release the message lists, or generate the release's
     * table with `pnpm --filter @jsprismarine/mapping run generate:block-properties --java
     * <release>`.
     */
    NoBlockPropertyTable: 'Java {release} has no block property table; the releases with one are {releases}'
});
