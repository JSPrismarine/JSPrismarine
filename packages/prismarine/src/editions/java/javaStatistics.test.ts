import { CUSTOM_STATS, ENTITY_TYPES, STAT_TYPES } from '@jsprismarine/protocol/java/versions/newest';
import { describe, expect, it } from 'vitest';

import { javaEntityTranslation } from './editionTranslation';
import { javaStatisticsOf } from './javaStatistics';

describe('javaStatisticsOf', () => {
    const entities = javaEntityTranslation();

    it('names each statistic by its type and entry ids', () => {
        expect(
            javaStatisticsOf(
                [
                    { type: 'minecraft:custom', stat: 'minecraft:play_time', value: 1200 },
                    { type: 'minecraft:killed', stat: 'minecraft:zombie', value: 3 }
                ],
                entities
            )
        ).toEqual([
            { type: STAT_TYPES.idOf('minecraft:custom'), stat: CUSTOM_STATS.idOf('minecraft:play_time'), value: 1200 },
            { type: STAT_TYPES.idOf('minecraft:killed'), stat: ENTITY_TYPES.idOf('minecraft:zombie'), value: 3 }
        ]);
    });

    it('leaves out a statistic the release cannot name', () => {
        expect(
            javaStatisticsOf(
                [
                    { type: 'minecraft:custom', stat: 'minecraft:no_such_stat', value: 1 },
                    { type: 'minecraft:no_such_type', stat: 'minecraft:play_time', value: 1 }
                ],
                entities
            )
        ).toEqual([]);
    });
});
