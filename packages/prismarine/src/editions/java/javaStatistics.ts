/**
 * A player's statistics as `Award Statistics` carries them: each by its statistic type's id and
 * its entry's id in that type's registry.
 */
import type { JavaRegistry } from '@jsprismarine/protocol/java/versions/javaRegistry';
import { BLOCKS, CUSTOM_STATS, ITEMS, STAT_TYPES } from '@jsprismarine/protocol/java/versions/newest';

import type { ShownStatistic } from '../../player/statistics';
import type { EditionTranslation } from './editionTranslation';

/**
 * The registry each statistic type's entries are ids of; the two entity types are the server's
 * own, which go through the entity translation.
 * @javaSee Stats.CUSTOM
 */
const ENTRIES: Readonly<Record<string, JavaRegistry | 'entity'>> = {
    'minecraft:mined': BLOCKS,
    'minecraft:crafted': ITEMS,
    'minecraft:used': ITEMS,
    'minecraft:broken': ITEMS,
    'minecraft:picked_up': ITEMS,
    'minecraft:dropped': ITEMS,
    'minecraft:killed': 'entity',
    'minecraft:killed_by': 'entity',
    'minecraft:custom': CUSTOM_STATS
};

/**
 * The statistics a Java client can be told of, by their ids. A statistic whose type or entry the
 * release lacks, such as a kill of an entity only Bedrock has, is left out.
 * @param statistics - The player's statistics.
 * @param entities - The entity translation, from the server's entity ids to Java's.
 * @returns The entries, by ids.
 * @javaSee Stat.STREAM_CODEC
 */
export const javaStatisticsOf = (
    statistics: readonly ShownStatistic[],
    entities: EditionTranslation<string, number | undefined>
): { type: number; stat: number; value: number }[] =>
    statistics.flatMap(({ type, stat, value }) => {
        const typeId = STAT_TYPES.idOf(type);
        const registry = ENTRIES[type];
        if (typeId === undefined || registry === undefined) return [];
        const statId = registry === 'entity' ? entities.toJava(stat) : registry.idOf(stat);
        return statId === undefined ? [] : [{ type: typeId, stat: statId, value }];
    });
