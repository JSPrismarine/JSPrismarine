import { describe, expect, it } from 'vitest';

import { bedrockBoatVariantOf, bedrockYawOf } from './bedrockBoats';

describe('a boat as a Bedrock client is shown it', () => {
    it('turns a boat and a chest boat a quarter from the yaw the server keeps, and nothing else', () => {
        expect(bedrockYawOf('minecraft:boat', 0)).toBe(90);
        expect(bedrockYawOf('minecraft:chest_boat', 135)).toBe(225);
        expect(bedrockYawOf('minecraft:minecart', 30)).toBe(30);
        expect(bedrockYawOf('minecraft:pig', 30)).toBe(30);
    });

    it("numbers the wood as Bedrock's legacy boat items do, oak when the boat names none", () => {
        expect(bedrockBoatVariantOf('minecraft:boat', undefined)).toBe(0);
        expect(bedrockBoatVariantOf('minecraft:boat', 'acacia')).toBe(4);
        // Bamboo is variant 7, the one `boat.json` gives a raft's seats.
        expect(bedrockBoatVariantOf('minecraft:boat', 'bamboo')).toBe(7);
        expect(bedrockBoatVariantOf('minecraft:chest_boat', 'bamboo')).toBe(7);
        expect(bedrockBoatVariantOf('minecraft:chest_boat', 'pale_oak')).toBe(9);
        expect(bedrockBoatVariantOf('minecraft:pig', 'oak')).toBeUndefined();
    });
});
