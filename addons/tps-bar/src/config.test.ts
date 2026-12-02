import { describe, expect, it } from 'vitest';

import { completedConfig, DEFAULT_SHOW_TPS_BAR, readConfig } from './config.ts';

describe('readConfig', () => {
    it('keeps the bar off by default without a file', () => {
        expect(DEFAULT_SHOW_TPS_BAR).toBe(false);
        expect(readConfig(undefined).showTpsBarByDefault).toBe(false);
    });

    it('reads the setting, and ignores a value that is not a boolean', () => {
        expect(readConfig({ showTpsBarByDefault: true }).showTpsBarByDefault).toBe(true);
        expect(readConfig({ showTpsBarByDefault: 'yes' }).showTpsBarByDefault).toBe(DEFAULT_SHOW_TPS_BAR);
    });
});

describe('completedConfig', () => {
    it('writes the default into a missing file', () => {
        expect(completedConfig(undefined)).toEqual({ showTpsBarByDefault: DEFAULT_SHOW_TPS_BAR });
    });

    it("keeps the owner's other keys", () => {
        expect(completedConfig({ note: 'mine' })).toEqual({ note: 'mine', showTpsBarByDefault: DEFAULT_SHOW_TPS_BAR });
    });

    it('writes nothing when the file already sets it', () => {
        expect(completedConfig({ showTpsBarByDefault: true })).toBeUndefined();
    });
});
