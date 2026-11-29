import { describe, expect, it } from 'vitest';

import { bedrockSoundToJava, javaSoundToBedrock } from './soundMapping';
import { soundsTable } from './tables';

describe('javaSoundToBedrock', () => {
    it('names the Bedrock sound definition a Java item sound plays as', () => {
        expect(javaSoundToBedrock('minecraft:item.bottle.fill')).toBe('bottle.fill');
        expect(javaSoundToBedrock('minecraft:item.honeycomb.wax_on')).toBe('copper.wax.on');
        expect(javaSoundToBedrock('minecraft:entity.arrow.shoot')).toBe('random.bow');
    });

    it('reads a sound event without its namespace the same', () => {
        expect(javaSoundToBedrock('item.bottle.fill')).toBe(javaSoundToBedrock('minecraft:item.bottle.fill'));
    });

    it('answers nothing for a name that is no Java sound event', () => {
        expect(javaSoundToBedrock('random.fizz')).toBeUndefined();
        expect(javaSoundToBedrock('example:custom.sound')).toBeUndefined();
    });

    it('maps onto bare Bedrock definition names', () => {
        for (const [java, bedrock] of Object.entries(soundsTable.sounds)) {
            expect(java.startsWith('minecraft:')).toBe(true);
            expect(bedrock).not.toContain(':');
        }
    });
});

describe('bedrockSoundToJava', () => {
    it('names the one Java sound event a Bedrock definition plays for', () => {
        expect(bedrockSoundToJava('random.chestopen')).toBe('minecraft:block.chest.open');
        expect(bedrockSoundToJava('random.levelup')).toBe('minecraft:entity.player.levelup');
    });

    it('picks the event that shares the most words with a shared definition', () => {
        expect(bedrockSoundToJava('dig.stone')).toBe('minecraft:block.stone.break');
        expect(bedrockSoundToJava('mob.zombie.step')).toBe('minecraft:entity.zombie.step');
        expect(bedrockSoundToJava('random.orb')).toBe('minecraft:entity.experience_orb.pickup');
    });

    it('breaks a tie by the shorter event', () => {
        expect(bedrockSoundToJava('random.explode')).toBe('minecraft:entity.generic.explode');
    });

    it('answers nothing for a definition no Java event plays as', () => {
        expect(bedrockSoundToJava('minecraft:item.bottle.fill')).toBeUndefined();
        expect(bedrockSoundToJava('example.custom')).toBeUndefined();
    });

    it('reads back to a Java event that plays the same definition', () => {
        for (const bedrock of new Set(Object.values(soundsTable.sounds))) {
            const java = bedrockSoundToJava(bedrock);
            expect(java === undefined ? undefined : javaSoundToBedrock(java), bedrock).toBe(bedrock);
        }
    });
});
