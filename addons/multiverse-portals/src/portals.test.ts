import { describe, expect, it } from 'vitest';

import type { Portal } from './portals.ts';
import { configFile, exitOf, isIn, parseDestination, readConfig, tripOf } from './portals.ts';

const LOBBY = 'lobby';
const ARENA = 'arena';
const at = (x: number, y: number, z: number) => ({ x, y, z });
const GATE: Portal = { world: LOBBY, dimension: 'minecraft:overworld', min: at(0, 64, 0), max: at(1, 66, 0) };

describe('the portals config', () => {
    it('reads each kind of destination', () => {
        const to = [
            { world: ARENA },
            { world: ARENA, location: at(1, 2, 3), dimension: 'minecraft:nether', rotation: { x: 0, y: 90 } },
            { portal: 'exit' }
        ];
        for (const destination of to) {
            const { portals, problems } = readConfig({ portals: { gate: { ...GATE, to: destination } } });
            expect(problems).toEqual([]);
            expect(portals.get('gate')).toEqual({ ...GATE, to: destination });
        }
    });

    it('leaves out a portal it cannot place, and keeps one closed whose permission it cannot read', () => {
        const { portals, problems } = readConfig({
            portals: {
                'bad name': GATE,
                flat: { ...GATE, min: { x: 0 } },
                staff: { ...GATE, permission: 7 },
                gate: GATE
            }
        });

        expect([...portals.keys()]).toEqual(['gate']);
        expect(problems).toHaveLength(3);
    });

    it('writes and removes one portal, keeping what else the file holds', () => {
        const raw = { note: 'mine', portals: { broken: 7 } };
        expect(configFile(raw, 'gate', GATE)).toEqual({ note: 'mine', portals: { broken: 7, gate: GATE } });
        expect(configFile(configFile(raw, 'gate', GATE), 'gate', undefined)).toEqual(raw);
        expect(JSON.stringify(configFile(undefined, '__proto__', GATE))).toContain('"__proto__"');
    });
});

describe('a destination as a command spells it', () => {
    const scope = {
        worldNamed: (name: string) => (name === 'arena' ? { name } : undefined),
        portals: new Map([['gate', GATE]]),
        here: { world: LOBBY, location: at(5, 6, 7) }
    };

    it('is a world, a position in one, a portal or here', () => {
        expect(parseDestination('arena', scope)).toEqual({ to: { world: ARENA } });
        expect(parseDestination('arena:0.5,64,-20', scope)).toEqual({
            to: { world: ARENA, location: at(0.5, 64, -20) }
        });
        expect(parseDestination('p:gate', scope)).toEqual({ to: { portal: 'gate' } });
        expect(parseDestination('here', scope)).toEqual({ to: scope.here });
    });

    it('says what is wrong with any other', () => {
        for (const text of ['nowhere', 'p:nowhere', 'arena:1,2', 'arena:1,,3', 'arena:1,2,3:4'])
            expect(parseDestination(text, scope), text).toHaveProperty('problem');
        expect(parseDestination('here', { ...scope, here: undefined })).toHaveProperty('problem');
    });
});

describe('a portal written by hand', () => {
    it('is left out and named when its box holds no whole blocks', () => {
        const half = { ...GATE, min: { ...GATE.min, x: 0.5 }, max: { ...GATE.max, x: 0.5 } };
        const inverted = { ...GATE, min: GATE.max, max: GATE.min };
        const { portals, problems } = readConfig({ portals: { half, inverted, gate: GATE } });

        expect([...portals.keys()]).toEqual(['gate']);
        expect(problems).toEqual([
            expect.stringContaining('`portals.half` is not a box of blocks'),
            expect.stringContaining('`portals.inverted` is not a box of blocks')
        ]);
    });
});

describe('going through', () => {
    it('starts with the feet or the head inside, edge blocks included', () => {
        const inside = (x: number, y: number, eyes = 1.62) => isIn(GATE, at(x, y, 0.5), at(x, y + eyes, 0.5));
        expect(inside(1.9, 64)).toBe(true);
        expect(inside(0.5, 63)).toBe(true);
        // The head reaches block 64 here while standing, and not while crawling.
        expect(inside(0.5, 62.9)).toBe(true);
        expect(inside(0.5, 62.9, 0.4)).toBe(false);
        expect(inside(0.5, 62.3)).toBe(false);
        expect(inside(2, 64)).toBe(false);
    });

    it("comes out in the middle of another portal's floor", () => {
        const portals = new Map([['exit', { ...GATE, world: ARENA }]]);

        expect(exitOf(GATE)).toEqual(at(1, 64, 0.5));
        expect(tripOf({ ...GATE, to: { portal: 'exit' } }, portals)).toEqual({
            world: ARENA,
            place: { location: at(1, 64, 0.5), dimension: 'minecraft:overworld' }
        });
        expect(tripOf({ ...GATE, to: { portal: 'gone' } }, portals)).toBeUndefined();
        expect(tripOf(GATE, portals)).toBeUndefined();
        expect(tripOf({ ...GATE, to: { world: ARENA } }, portals)).toEqual({ world: ARENA });
    });
});
