import { describe, expect, it } from 'vitest';

import { behaviorFor, BLOCK_FAMILIES, PORTAL_BLOCK_NAMES } from './families';

describe('PORTAL_BLOCK_NAMES', () => {
    it('is the list the portal family rule matches on', () => {
        const rule = BLOCK_FAMILIES.find((candidate) => candidate.behavior === 'jsprismarine:portal');

        expect(rule?.exact).toEqual(Object.values(PORTAL_BLOCK_NAMES).flat());
    });

    it('sends the portal blocks, the gateway, the frames and both fires to the portal family', () => {
        for (const name of Object.values(PORTAL_BLOCK_NAMES).flat()) {
            expect(behaviorFor(`minecraft:${name}`)).toBe('jsprismarine:portal');
        }
    });

    it('names only Bedrock palette blocks, so no earlier rule can shadow one', () => {
        const earlierRules = BLOCK_FAMILIES.slice(
            0,
            BLOCK_FAMILIES.findIndex((candidate) => candidate.behavior === 'jsprismarine:portal')
        );
        const claimedEarlier = new Set(earlierRules.flatMap((rule) => rule.exact ?? []));

        expect(PORTAL_BLOCK_NAMES.netherPortal).toEqual(['portal']);
        for (const name of Object.values(PORTAL_BLOCK_NAMES).flat()) {
            expect(claimedEarlier.has(name), name).toBe(false);
        }
    });
});

describe('behaviorFor', () => {
    it('melts only the ice blocks Java melts', () => {
        expect(behaviorFor('minecraft:ice')).toBe('jsprismarine:ice');
        expect(behaviorFor('minecraft:packed_ice_bricks')).toBe('jsprismarine:plain_block');
        expect(behaviorFor('minecraft:chiseled_packed_ice')).toBe('jsprismarine:plain_block');
        expect(behaviorFor('minecraft:frosted_ice')).toBe('jsprismarine:ice');
    });

    it('breaks packed and blue ice as glass breaks, with no water left behind', () => {
        for (const name of ['packed_ice', 'blue_ice']) {
            expect(behaviorFor(`minecraft:${name}`)).toBe(behaviorFor('minecraft:glass'));
        }
    });

    it('gives brittle ice a family of its own, apart from ice that melts to water', () => {
        expect(behaviorFor('minecraft:brittle_ice')).toBe('jsprismarine:brittle_ice');
    });

    it('gives the ice crystal the amethyst cluster family', () => {
        expect(behaviorFor('minecraft:ice_crystal')).toBe(behaviorFor('minecraft:amethyst_cluster'));
    });

    it('gives the icicle the pointed dripstone family rather than ice melting', () => {
        expect(behaviorFor('minecraft:icicle')).toBe(behaviorFor('minecraft:pointed_dripstone'));
    });
});
