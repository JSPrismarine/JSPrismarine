import { describe, expect, it } from 'vitest';

import { CombatTracker } from './combatTracker';

describe('CombatTracker', () => {
    it('enters combat on a blow a living entity is answerable for', () => {
        const combat = new CombatTracker();

        expect(combat.recordDamage(10, true, true)).toEqual([{ kind: 'enter' }]);
        expect(combat.recordDamage(20, true, true)).toEqual([]);
    });

    it('enters no combat for a blow nothing living dealt, such as a fall', () => {
        const combat = new CombatTracker();

        expect(combat.recordDamage(10, false, true)).toEqual([]);
        expect(combat.recheckStatus(500, true)).toEqual([]);
    });

    it('ends combat 300 ticks after the last blow, with the ticks it lasted', () => {
        const combat = new CombatTracker();
        combat.recordDamage(10, true, true);
        combat.recordDamage(50, true, true);

        expect(combat.recheckStatus(350, true)).toEqual([]);
        expect(combat.recheckStatus(351, true)).toEqual([{ kind: 'end', durationTicks: 341 }]);
        expect(combat.recheckStatus(400, true)).toEqual([]);
    });

    it('ends combat the moment the player dies', () => {
        const combat = new CombatTracker();
        combat.recordDamage(10, true, true);

        expect(combat.recheckStatus(12, false)).toEqual([{ kind: 'end', durationTicks: 2 }]);
    });

    it('starts again after combat ended, the end ahead of the entry', () => {
        const combat = new CombatTracker();
        combat.recordDamage(10, true, true);

        expect(combat.recordDamage(400, true, true)).toEqual([{ kind: 'end', durationTicks: 390 }, { kind: 'enter' }]);
    });
});
