import type { NavigationView } from '@jsprismarine/entity-goals';
import { describe, expect, it } from 'vitest';

import { PointsOfInterest } from './poi';

/** A flat world with a bell at the origin, which counts every block the index reads. */
const bellWorld = () => {
    const blocks = new Map<string, string>([['0,64,0', 'minecraft:bell']]);
    let reads = 0;
    const navigation: NavigationView = {
        blockAt: ({ x, y, z }) => {
            reads++;
            return blocks.get(`${x},${y},${z}`) ?? (y < 64 ? 'minecraft:stone' : 'minecraft:air');
        },
        isPassable: ({ y }) => y >= 64,
        isSolid: ({ y }) => y < 64,
        isWater: () => false,
        isLava: () => false
    };
    const interest = new PointsOfInterest({ navigation: () => navigation });
    return { interest, blocks, reads: () => reads };
};

const AT = { x: 3.5, y: 64, z: 3.5 };

/** The blocks one chunk band reads: 16 by 16 columns, a 16-block section plus four above and below. */
const BAND_READS = 16 * 16 * (16 + 2 * 4);

describe('PointsOfInterest', () => {
    it('reads again only the chunk that changed', () => {
        const { interest, reads } = bellWorld();
        // 48 blocks reach seven chunks across, so the first search reads 49 chunk bands.
        expect(interest.nearest('meeting', AT, 48)).toEqual({ x: 0.5, y: 65, z: 0.5 });
        const firstSearch = reads();

        interest.invalidateBlockCache(2, 2);
        expect(interest.nearest('meeting', { ...AT, x: 4.5 }, 48)).toEqual({ x: 0.5, y: 65, z: 0.5 });

        expect(reads() - firstSearch).toBe(BAND_READS);
        expect(firstSearch).toBe(49 * BAND_READS);
    });

    it('shares its bands between searches from heights in one chunk section', () => {
        const { interest, reads } = bellWorld();
        interest.nearest('meeting', AT, 48);
        const firstSearch = reads();

        // 64 and 71 lie in one section, so the second search reads nothing new.
        expect(interest.nearest('meeting', { ...AT, y: 71 }, 48)).toBeUndefined();
        expect(reads()).toBe(firstSearch);
        // 80 lies in the next section up, which has bands of its own.
        interest.nearest('meeting', { ...AT, y: 80 }, 48);
        expect(reads() - firstSearch).toBe(49 * BAND_READS);
    });

    it('finds a marker placed in the chunk that changed', () => {
        const { interest, blocks } = bellWorld();
        expect(interest.nearest('home', AT, 48)).toBeUndefined();

        blocks.set('20,64,20', 'minecraft:bed');
        interest.invalidateBlockCache(1, 1);

        expect(interest.nearest('home', AT, 48)).toEqual({ x: 20.5, y: 65, z: 20.5 });
    });

    it('reads every chunk again when no chunk is named', () => {
        const { interest, reads } = bellWorld();
        interest.nearest('meeting', AT, 48);
        const firstSearch = reads();

        interest.invalidateBlockCache();
        interest.nearest('meeting', { ...AT, x: 4.5 }, 48);

        expect(reads() - firstSearch).toBe(firstSearch);
    });
});
