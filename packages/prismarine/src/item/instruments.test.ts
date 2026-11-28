import { describe, expect, it } from 'vitest';

import { definitionOf } from '../content/ContentOptions';
import { instrumentSoundOf } from './instruments';

const definitions = {
    instruments: new Map([
        [
            'minecraft:ponder_goat_horn',
            definitionOf('instruments', 'minecraft:ponder_goat_horn', {
                sound_event: 'minecraft:item.goat_horn.sound.0',
                use_duration: 7,
                range: 256
            })
        ],
        [
            'example:direct',
            definitionOf('instruments', 'example:direct', {
                sound_event: { sound_id: 'example:horn' },
                use_duration: 7,
                range: 256
            })
        ]
    ])
};

describe('instrumentSoundOf', () => {
    it("reads the sound event an instrument's registry entry names", () => {
        expect(instrumentSoundOf(definitions, 'minecraft:ponder_goat_horn')).toBe('minecraft:item.goat_horn.sound.0');
    });

    it('reads a direct sound event by its id', () => {
        expect(instrumentSoundOf(definitions, 'example:direct')).toBe('example:horn');
    });

    it('answers nothing for an instrument nobody defines', () => {
        expect(instrumentSoundOf(definitions, 'minecraft:missing')).toBeUndefined();
    });
});
