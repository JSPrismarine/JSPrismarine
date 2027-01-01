import { describe, expect, it } from 'vitest';

import type { MotdRotation } from './RefreshBank';
import { RefreshBank } from './RefreshBank';

const inOrder: MotdRotation = { motds: ['a', 'b', 'c'], order: 'in-order' };
const random: MotdRotation = { motds: ['a', 'b', 'c'], order: 'random' };

describe('RefreshBank', () => {
    it('moves each client through the MOTDs on its own, starting over after the last', () => {
        const bank = new RefreshBank();

        expect([1, 2, 3, 4].map(() => bank.next('192.0.2.1', inOrder))).toEqual([0, 1, 2, 0]);
        expect(bank.next('192.0.2.2', inOrder)).toBe(0);
    });

    it('never gives a client the same random MOTD twice in a row, whatever the roll', () => {
        for (const roll of [0, 0.3, 0.5, 0.7, 0.999]) {
            const bank = new RefreshBank(8, () => roll);
            const shown = Array.from({ length: 20 }, () => bank.next('192.0.2.1', random));

            expect(shown.every((index) => index >= 0 && index < random.motds.length)).toBe(true);
            expect(shown.some((index, at) => index === shown[at - 1])).toBe(false);
        }
    });

    it('holds no more clients than its capacity through a flood of addresses', () => {
        const bank = new RefreshBank(4);
        for (let client = 0; client < 1000; client++) bank.next(`client ${client}`, inOrder);

        expect(bank.size).toBe(4);
    });

    it('drops the client that asked longest ago first, so one that keeps asking keeps its place', () => {
        const bank = new RefreshBank(2);
        bank.next('regular', inOrder);
        bank.next('first', inOrder);
        bank.next('regular', inOrder);
        bank.next('second', inOrder);

        expect(bank.next('regular', inOrder)).toBe(2);
        expect(bank.next('first', inOrder)).toBe(0);
    });

    it('starts a client over when the list got shorter than its place', () => {
        const bank = new RefreshBank();
        for (let refresh = 0; refresh < 3; refresh++) bank.next('192.0.2.1', inOrder);

        expect(bank.next('192.0.2.1', { motds: ['a', 'b'], order: 'in-order' })).toBe(0);
    });
});
