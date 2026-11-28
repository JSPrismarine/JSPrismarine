import { describe, expect, it } from 'vitest';

import {
    awardStatistic,
    forgetStatistics,
    loadStatistics,
    resetStatistic,
    shownStatistics,
    storedStatistics
} from './statistics';

const PLAY_TIME = 'minecraft.custom:minecraft.play_time';
const ZOMBIE_KILLS = 'minecraft.killed:minecraft.zombie';

describe('player statistics', () => {
    it('adds up what a player is awarded, and a reset starts a total again', () => {
        const player = 'stats-award';
        loadStatistics(player, undefined);

        awardStatistic(player, PLAY_TIME);
        awardStatistic(player, PLAY_TIME, 19);
        awardStatistic(player, ZOMBIE_KILLS);
        expect(storedStatistics(player)).toEqual({ [PLAY_TIME]: 20, [ZOMBIE_KILLS]: 1 });

        resetStatistic(player, ZOMBIE_KILLS);
        expect(storedStatistics(player)).toEqual({ [PLAY_TIME]: 20 });
        forgetStatistics(player);
    });

    it('shows each total by its statistic type and entry', () => {
        const player = 'stats-shown';
        loadStatistics(player, { [PLAY_TIME]: 5, [ZOMBIE_KILLS]: 2 });

        expect(shownStatistics(player)).toEqual([
            { type: 'minecraft:custom', stat: 'minecraft:play_time', value: 5 },
            { type: 'minecraft:killed', stat: 'minecraft:zombie', value: 2 }
        ]);
        forgetStatistics(player);
    });

    it('loads only whole totals from a record, and keeps the rest of it', () => {
        const player = 'stats-load';
        loadStatistics(player, { [PLAY_TIME]: 5, [ZOMBIE_KILLS]: 'many', other: -1, half: 0.5 });

        expect(storedStatistics(player)).toEqual({ [PLAY_TIME]: 5 });
        forgetStatistics(player);
    });

    it('starts a player who left from what was saved, not from what they had', () => {
        const player = 'stats-forget';
        loadStatistics(player, { [PLAY_TIME]: 5 });
        awardStatistic(player, PLAY_TIME);
        forgetStatistics(player);

        expect(storedStatistics(player)).toEqual({});
        forgetStatistics(player);
    });
});
