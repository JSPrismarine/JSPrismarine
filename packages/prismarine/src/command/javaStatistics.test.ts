import { describe, expect, it } from 'vitest';

import { NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';

import { javaStatisticsIn } from './javaStatistics';

describe('javaStatisticsIn', () => {
    it('has an entry list for every statistic type Java registers, and for nothing else', () => {
        const { tables } = NEWEST_JAVA_RELEASE;
        const statistics = javaStatisticsIn(tables);

        expect(Object.keys(statistics).sort()).toEqual([...tables.STAT_TYPES.entries].sort());
        for (const entries of Object.values(statistics)) expect(entries.length).toBeGreaterThan(0);
        expect(statistics['minecraft:custom']).toContain('minecraft:play_time');
        expect(statistics['minecraft:mined']).toContain('minecraft:stone');
    });
});
