import { WindowTypes } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import { blockContainerOf } from './blockContainers';

describe('blockContainerOf', () => {
    it('opens every copper chest as a container, weathered and waxed alike', () => {
        for (const name of ['copper_chest', 'oxidized_copper_chest', 'waxed_weathered_copper_chest']) {
            expect(blockContainerOf(`minecraft:${name}`)).toEqual({ screen: WindowTypes.CONTAINER, slots: 27 });
        }
    });
});
