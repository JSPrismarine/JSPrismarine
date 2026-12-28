import { describe, expect, it } from 'vitest';

import { CustomGameRules, savedCustomGameRuleOf } from './CustomGameRules';

describe('CustomGameRules', () => {
    it('registers and reads boolean rules per store', () => {
        const rules = new CustomGameRules();
        rules.register('inventorylock:locked', { type: 'boolean', default: false });

        expect(rules.isRegistered('inventorylock:locked')).toBe(true);
        expect(rules.get('inventorylock:locked')).toBe(false);

        rules.set('inventorylock:locked', true);
        expect(rules.get('inventorylock:locked')).toBe(true);
    });

    it('keeps registration idempotent for the same definition', () => {
        const rules = new CustomGameRules();
        rules.register('inventorylock:locked', { type: 'boolean', default: false });
        rules.register('inventorylock:locked', { type: 'boolean', default: false });

        expect(rules.get('inventorylock:locked')).toBe(false);
    });

    it('rejects conflicting definitions', () => {
        const rules = new CustomGameRules();
        rules.register('inventorylock:locked', { type: 'boolean', default: false });

        expect(() => rules.register('inventorylock:locked', { type: 'boolean', default: true })).toThrow();
    });

    it('clamps integer values to bounds and truncates fractional writes', () => {
        const rules = new CustomGameRules();
        rules.register('homes:max', { type: 'integer', default: 3, min: 1, max: 10 });

        rules.set('homes:max', 99);
        expect(rules.get('homes:max')).toBe(10);

        rules.set('homes:max', -5);
        expect(rules.get('homes:max')).toBe(1);

        rules.set('homes:max', 5.9);
        expect(rules.get('homes:max')).toBe(5);
    });

    it('rejects invalid integer definitions', () => {
        const rules = new CustomGameRules();

        expect(() => rules.register('bad:range', { type: 'integer', default: 0, min: 5, max: 1 })).toThrow();
        expect(() => rules.register('bad:default', { type: 'integer', default: 0, min: 1, max: 2 })).toThrow();
    });

    it('drops saved integer rules whose default is outside bounds', () => {
        expect(savedCustomGameRuleOf({ type: 'integer', default: 0, min: 1, max: 10 })).toBeUndefined();
    });

    it('throws for unknown or wrongly typed values', () => {
        const rules = new CustomGameRules();
        rules.register('inventorylock:locked', { type: 'boolean', default: false });

        expect(() => rules.get('missing')).toThrow();
        expect(() => rules.set('missing', true)).toThrow();
        expect(() => rules.set('inventorylock:locked', 1)).toThrow();
    });

    it('persists and restores registered rules and values', () => {
        const rules = new CustomGameRules();
        rules.register('inventorylock:locked', { type: 'boolean', default: false });
        rules.set('inventorylock:locked', true);
        rules.register('homes:max', { type: 'integer', default: 3, min: 1, max: 10 });
        rules.set('homes:max', 5);

        const saved = rules.saved();
        const restored = new CustomGameRules();
        restored.restore(saved);

        expect(restored.get('inventorylock:locked')).toBe(true);
        expect(restored.get('homes:max')).toBe(5);
    });

    it('preserves special rule names across save and restore', () => {
        const rules = new CustomGameRules();
        rules.register('__proto__', { type: 'boolean', default: false });
        rules.set('__proto__', true);

        const restored = new CustomGameRules();
        restored.restore(JSON.parse(JSON.stringify(rules.saved())) as never);

        expect(restored.get('__proto__')).toBe(true);
    });
});
