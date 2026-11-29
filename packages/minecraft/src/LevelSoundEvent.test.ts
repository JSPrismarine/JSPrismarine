import { describe, expect, it } from 'vitest';

import { LevelSoundEvent, LevelSoundEventName, levelSoundEventOf } from './LevelSoundEvent';

describe('levelSoundEventOf', () => {
    it('reads back the event each name stands for', () => {
        expect(levelSoundEventOf('hurt')).toBe(LevelSoundEvent.HURT);
        expect(levelSoundEventOf('ambient')).toBe(LevelSoundEvent.AMBIENT);
        for (const [event, name] of Object.entries(LevelSoundEventName))
            expect(LevelSoundEventName[levelSoundEventOf(name) ?? -1], name).toBe(LevelSoundEventName[Number(event)]);
    });

    it('answers nothing for a name that is no event', () => {
        expect(levelSoundEventOf('random.fizz')).toBeUndefined();
    });
});
