import { CommandSyntaxException, FloatArgumentType } from '@jsprismarine/brigadier';
import { toBedrockText } from '@jsprismarine/text/bedrock';
import { describe, expect, it } from 'vitest';

import type { WorldBorderHost } from '../host';
import { createCommandSource } from '../host';
import { testCommandHost } from '../testing';
import { registerVanillaCommands } from './vanilla';

const java = registerVanillaCommands('java');

/** The largest float, which Java's float argument allows at most. */
const FLOAT_MAX = FloatArgumentType.float().getMaximum();

/** A border that keeps what it is set to, and the dimension each call named. */
const fakeBorder = () => {
    const state = {
        centerX: 0,
        centerZ: 0,
        size: 59_999_968,
        lerpTime: 0,
        lerp: undefined as { from: number; to: number; ticks: number } | undefined,
        damagePerBlock: 0.2,
        safeZone: 5,
        warningTime: 300,
        warningBlocks: 5
    };
    const border: WorldBorderHost = {
        getCenterX: () => state.centerX,
        getCenterZ: () => state.centerZ,
        getSize: () => state.size,
        getLerpTime: () => state.lerpTime,
        getDamagePerBlock: () => state.damagePerBlock,
        getSafeZone: () => state.safeZone,
        getWarningTime: () => state.warningTime,
        getWarningBlocks: () => state.warningBlocks,
        setCenter: (x, z) => {
            state.centerX = x;
            state.centerZ = z;
        },
        setSize: (size) => {
            state.size = size;
            state.lerp = undefined;
        },
        lerpSizeBetween: (from, to, ticks) => {
            state.lerp = { from, to, ticks };
        },
        setDamagePerBlock: (damage) => {
            state.damagePerBlock = damage;
        },
        setSafeZone: (blocks) => {
            state.safeZone = blocks;
        },
        setWarningTime: (ticks) => {
            state.warningTime = ticks;
        },
        setWarningBlocks: (blocks) => {
            state.warningBlocks = blocks;
        }
    };
    const dimensions: string[] = [];
    return { state, border, dimensions };
};

/** Runs a Java line against a border, and answers with its result, feedback and failure. */
const run = (line: string, fake = fakeBorder(), position = { x: 10.5, y: 64, z: -3 }) => {
    const feedback: string[] = [];
    const host = testCommandHost({
        world: {
            worldBorder: (dimension) => {
                fake.dimensions.push(dimension);
                return fake.border;
            }
        }
    });
    const source = createCommandSource({
        host,
        permissionLevel: 4,
        dialect: 'java',
        position,
        dimension: 'minecraft:the_nether',
        onFeedback: (message) => feedback.push(typeof message === 'string' ? message : toBedrockText(message))
    });
    try {
        const result = java.getDispatcher().execute(line, source);
        return { result, feedback, failure: undefined, ...fake };
    } catch (error) {
        if (!(error instanceof CommandSyntaxException)) throw error;
        return { result: undefined, feedback, failure: error.getRawMessage().getString(), ...fake };
    }
};

describe('/worldborder', () => {
    it("says how wide the border is, in the source's dimension", () => {
        const { result, feedback, dimensions } = run('worldborder get');
        expect(feedback).toEqual(['The world border is currently 59999968 block(s) wide']);
        expect(result).toEqual([59_999_968]);
        expect(dimensions).toEqual(['minecraft:the_nether']);
    });

    it('sets the size at once, and answers with how far it moved', () => {
        const { result, feedback, state } = run('worldborder set 100');
        expect(state.size).toBe(100);
        expect(feedback).toEqual(['Set the world border to 100.0 block(s) wide']);
        expect(result).toEqual([100 - 59_999_968]);
    });

    it('moves the size over a time, growing or shrinking', () => {
        const fake = fakeBorder();
        fake.state.size = 50;
        const grown = run('worldborder set 200 10s', fake);
        expect(fake.state.lerp).toEqual({ from: 50, to: 200, ticks: 200 });
        expect(grown.feedback).toEqual(['Growing the world border to 200.0 block(s) wide over 10.00 second(s)']);

        const shrunk = run('worldborder set 20 30', fake);
        expect(shrunk.feedback).toEqual(['Shrinking the world border to 20.0 block(s) wide over 1.50 second(s)']);
    });

    it('adds to the size, and to the time a change has left', () => {
        const fake = fakeBorder();
        fake.state.size = 100;
        fake.state.lerpTime = 40;
        run('worldborder add -20 60', fake);
        expect(fake.state.lerp).toEqual({ from: 100, to: 80, ticks: 100 });
    });

    it("refuses a size it already has or one out of Java's range", () => {
        const fake = fakeBorder();
        fake.state.size = 100;
        expect(run('worldborder set 100', fake).failure).toBe('Nothing changed. The world border is already that size');
        expect(run('worldborder set 0.5', fake).failure).toBe('World border cannot be smaller than 1 block wide');
        expect(run('worldborder add 59999900', fake).failure).toBe(
            'World border cannot be bigger than 5.9999968E7 blocks wide'
        );
    });

    it('centers the border, relative to the source when asked, and refuses the same center', () => {
        const absolute = run('worldborder center 16.25 -8.0');
        expect(absolute.state).toMatchObject({ centerX: 16.25, centerZ: -8 });
        expect(absolute.feedback).toEqual(['Set the center of the world border to 16.25, -8.00']);
        expect(absolute.result).toEqual([0]);

        const relative = run('worldborder center ~ ~2');
        expect(relative.state).toMatchObject({ centerX: 10.5, centerZ: -1 });

        // Written with a decimal point, which Java does not move to the middle of a block.
        expect(run('worldborder center 0.0 0.0').failure).toBe(
            'Nothing changed. The world border is already centered there'
        );
        expect(run('worldborder center 30000000 0').failure).toBe(
            'World border cannot be further out than 2.9999984E7 blocks'
        );
    });

    it('moves a whole-number center to the middle of its block, as Java does', () => {
        const centered = run('worldborder center 0 -8');
        expect(centered.state).toMatchObject({ centerX: 0.5, centerZ: -7.5 });
        expect(centered.feedback).toEqual(['Set the center of the world border to 0.50, -7.50']);
    });

    it('sets the damage and its buffer', () => {
        const damage = run('worldborder damage amount 1.5');
        expect(damage.state.damagePerBlock).toBe(1.5);
        expect(damage.feedback).toEqual(['Set the world border damage to 1.50 per block each second']);
        expect(damage.result).toEqual([1]);

        const buffer = run('worldborder damage buffer 2');
        expect(buffer.state.safeZone).toBe(2);
        expect(buffer.feedback).toEqual(['Set the world border damage buffer to 2.00 block(s)']);

        // As Java reads it, a float: 0.2 widened is not the double 0.2 a new border holds.
        expect(run('worldborder damage amount 0.2').failure).toBeUndefined();
        const set = fakeBorder();
        run('worldborder damage amount 0.75', set);
        expect(run('worldborder damage amount 0.75', set).failure).toBe(
            'Nothing changed. The world border damage is already that amount'
        );
        expect(run('worldborder damage buffer 5').failure).toBe(
            'Nothing changed. The world border damage buffer is already that distance'
        );
    });

    it('refuses a damage or buffer too large for a float, leaving the border as it was', () => {
        for (const line of ['worldborder damage amount 1e39', 'worldborder damage buffer 1e39']) {
            const { failure, state, feedback } = run(line);
            expect(failure).toBe('Float must not be more than 3.4028235E38, found Infinity');
            expect(state).toMatchObject({ damagePerBlock: 0.2, safeZone: 5 });
            expect(feedback).toEqual([]);
        }
        // Rounded to a float, the largest float itself is still a damage.
        expect(run('worldborder damage amount 3.4028235e38').state.damagePerBlock).toBe(FLOAT_MAX);
    });

    it('sets the warning distance and time', () => {
        const distance = run('worldborder warning distance 12');
        expect(distance.state.warningBlocks).toBe(12);
        expect(distance.feedback).toEqual(['Set the world border warning distance to 12 block(s)']);

        const time = run('worldborder warning time 20s');
        expect(time.state.warningTime).toBe(400);
        expect(time.feedback).toEqual(['Set the world border warning time to 20.00 second(s)']);

        expect(run('worldborder warning distance 5').failure).toBe(
            'Nothing changed. The world border warning is already that distance'
        );
        expect(run('worldborder warning time 300').failure).toBe(
            'Nothing changed. The world border warning is already that amount of time'
        );
    });

    it('is a Java command only', () => {
        expect(registerVanillaCommands('bedrock').getNames()).not.toContain('worldborder');
        expect(java.getNames()).toContain('worldborder');
    });
});
