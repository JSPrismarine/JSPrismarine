import { describe, expect, it } from 'vitest';

import { luckOf } from './luck';

describe("a player's luck", () => {
    it('is 0 with no effect, one a level of Luck, and one less a level of Bad Luck', () => {
        expect(luckOf([])).toBe(0);
        expect(luckOf([{ id: 'minecraft:luck', amplifier: 1 }])).toBe(2);
        expect(
            luckOf([
                { id: 'minecraft:luck', amplifier: 0 },
                { id: 'minecraft:unluck', amplifier: 2 },
                { id: 'minecraft:speed', amplifier: 4 }
            ])
        ).toBe(-2);
    });
});
