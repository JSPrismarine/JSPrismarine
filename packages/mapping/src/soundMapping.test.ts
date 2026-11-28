import { describe, expect, it } from 'vitest';

import { javaSoundToBedrock } from './soundMapping';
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
