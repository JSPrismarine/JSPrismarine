/**
 * The entries each Java Edition statistic type counts, which a statistic scoreboard criterion
 * such as `minecraft.mined:minecraft.stone` is checked against: the registries of the Java
 * release the server's content runs, since a criterion names Java's ids.
 */
import type { StatisticEntries } from '@jsprismarine/commands/criteria';
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';

/**
 * Each statistic type's registry in a release, as `Stats` makes them.
 * @param tables - The release's tables.
 * @returns The entries of each statistic type.
 * @javaSee Stats.BLOCK_MINED
 * @javaSee Stats.CUSTOM
 */
export const javaStatisticsIn = ({
    BLOCK_STATES,
    CUSTOM_STATS,
    ENTITY_TYPES,
    ITEMS
}: JavaProtocol['tables']): StatisticEntries => ({
    'minecraft:mined': BLOCK_STATES.blocks,
    'minecraft:crafted': ITEMS.entries,
    'minecraft:used': ITEMS.entries,
    'minecraft:broken': ITEMS.entries,
    'minecraft:picked_up': ITEMS.entries,
    'minecraft:dropped': ITEMS.entries,
    'minecraft:killed': ENTITY_TYPES.entries,
    'minecraft:killed_by': ENTITY_TYPES.entries,
    'minecraft:custom': CUSTOM_STATS.entries
});
