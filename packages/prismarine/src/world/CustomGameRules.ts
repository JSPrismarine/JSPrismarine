/**
 * Custom gamerules registered by addons, stored per world.
 *
 * Vanilla gamerules are fixed and handled by {@link import('./GameRuleManager') GameRuleManager}.
 * Addons register their own rules here through the JSPrismarine scripting module. Each level keeps
 * its own values, and the values are saved with the level.
 */
import { PrismarineWorldErrors } from '@jsprismarine/errors/prismarine/world';
import { isRecord } from '../utils/isRecord';

/** A boolean custom gamerule definition. */
export interface CustomBooleanGameRule {
    readonly type: 'boolean';
    readonly default: boolean;
}

/** An integer custom gamerule definition. */
export interface CustomIntegerGameRule {
    readonly type: 'integer';
    readonly default: number;
    readonly min?: number;
    readonly max?: number;
}

/** A custom gamerule definition. */
export type CustomGameRuleDefinition = CustomBooleanGameRule | CustomIntegerGameRule;

/** A saved custom gamerule: its definition and the value this world has, when one was set. */
export type SavedCustomGameRule =
    | { readonly type: 'boolean'; readonly default: boolean; readonly value?: boolean }
    | {
          readonly type: 'integer';
          readonly default: number;
          readonly min?: number;
          readonly max?: number;
          readonly value?: number;
      };

/** A registered custom gamerule and this world's value. */
export interface CustomGameRuleState {
    readonly definition: CustomGameRuleDefinition;
    readonly value: boolean | number;
}

const isInteger = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);

const normalizeInteger = (definition: CustomIntegerGameRule, value: number): number => {
    let next = Math.trunc(value);
    if (definition.min !== undefined) next = Math.max(definition.min, next);
    if (definition.max !== undefined) next = Math.min(definition.max, next);
    return next;
};

const sameDefinition = (left: CustomGameRuleDefinition, right: CustomGameRuleDefinition): boolean => {
    if (left.type === 'boolean' && right.type === 'boolean') return left.default === right.default;
    if (left.type === 'integer' && right.type === 'integer') {
        return left.default === right.default && left.min === right.min && left.max === right.max;
    }
    return false;
};

const checkName = (name: string): string => {
    if (name.length < 1) throw new PrismarineWorldErrors.CustomGameRuleNameEmpty();
    return name;
};

const checkIntegerDefinition = (name: string, definition: CustomIntegerGameRule): void => {
    const { default: defaultValue, min, max } = definition;
    if (!isInteger(defaultValue)) throw new PrismarineWorldErrors.CustomGameRuleIntegerDefinitionInvalid({ name });
    if (min !== undefined && !isInteger(min))
        throw new PrismarineWorldErrors.CustomGameRuleIntegerDefinitionInvalid({ name });
    if (max !== undefined && !isInteger(max))
        throw new PrismarineWorldErrors.CustomGameRuleIntegerDefinitionInvalid({ name });
    if (min !== undefined && max !== undefined && min > max)
        throw new PrismarineWorldErrors.CustomGameRuleIntegerDefinitionInvalid({ name });
    if (min !== undefined && defaultValue < min)
        throw new PrismarineWorldErrors.CustomGameRuleIntegerDefinitionInvalid({ name });
    if (max !== undefined && defaultValue > max)
        throw new PrismarineWorldErrors.CustomGameRuleIntegerDefinitionInvalid({ name });
};

/** Reads a saved custom gamerule at the JSON boundary. */
export const savedCustomGameRuleOf = (value: unknown): SavedCustomGameRule | undefined => {
    if (!isRecord(value)) return undefined;
    if (value.type === 'boolean') {
        if (typeof value.default !== 'boolean') return undefined;
        if (value.value !== undefined && typeof value.value !== 'boolean') return undefined;
        return {
            type: 'boolean',
            default: value.default,
            ...(value.value === undefined ? {} : { value: value.value })
        };
    }
    if (value.type === 'integer') {
        if (!isInteger(value.default)) return undefined;
        const min = isInteger(value.min) ? value.min : undefined;
        const max = isInteger(value.max) ? value.max : undefined;
        if (min !== undefined && max !== undefined && min > max) return undefined;
        if (min !== undefined && value.default < min) return undefined;
        if (max !== undefined && value.default > max) return undefined;
        const definition: CustomIntegerGameRule = {
            type: 'integer',
            default: value.default,
            ...(min === undefined ? {} : { min }),
            ...(max === undefined ? {} : { max })
        };
        if (value.value !== undefined && !isInteger(value.value)) return undefined;
        const storedValue = value.value === undefined ? undefined : normalizeInteger(definition, value.value);
        return { ...definition, ...(storedValue === undefined ? {} : { value: storedValue }) };
    }
    return undefined;
};

/**
 * Custom gamerules for one world.
 *
 * Definitions are registered by addons at runtime. Values are per world and may be restored from a
 * save before or after registration.
 */
export class CustomGameRules {
    private readonly definitions = new Map<string, CustomGameRuleDefinition>();
    /** Values set for this world, by rule name. */
    private readonly values = new Map<string, boolean | number>();

    /**
     * Registers a rule. If the rule is already registered with the same definition, this is a
     * no-op. If it is registered with a different definition, this throws.
     */
    public register(name: string, definition: CustomGameRuleDefinition): void {
        checkName(name);
        if (definition.type === 'boolean') {
            if (typeof definition.default !== 'boolean') {
                throw new PrismarineWorldErrors.CustomGameRuleValueType({ name, expected: 'boolean' });
            }
        } else {
            checkIntegerDefinition(name, definition);
        }
        const existing = this.definitions.get(name);
        if (existing !== undefined) {
            if (!sameDefinition(existing, definition)) {
                throw new PrismarineWorldErrors.CustomGameRuleDefinitionConflict({ name });
            }
            return;
        }
        this.definitions.set(name, definition);
        // Keep an already-restored value only if it is valid for this definition.
        const value = this.values.get(name);
        if (value !== undefined && !this.accepts(definition, value)) this.values.delete(name);
    }

    /** Whether a rule with this name is registered. */
    public isRegistered(name: string): boolean {
        return this.definitions.has(name);
    }

    /** The rule's current value, or its default. Throws when the rule is not registered. */
    public get(name: string): boolean | number {
        const definition = this.definitions.get(name);
        if (definition === undefined) throw new PrismarineWorldErrors.CustomGameRuleNotRegistered({ name });
        return this.values.get(name) ?? definition.default;
    }

    /** Sets a rule's value for this world. Throws when not registered or the value is invalid. */
    public set(name: string, value: boolean | number): void {
        const definition = this.definitions.get(name);
        if (definition === undefined) throw new PrismarineWorldErrors.CustomGameRuleNotRegistered({ name });
        if (definition.type === 'boolean') {
            if (typeof value !== 'boolean')
                throw new PrismarineWorldErrors.CustomGameRuleValueType({ name, expected: 'boolean' });
            this.values.set(name, value);
            return;
        }
        if (typeof value !== 'number' || !Number.isFinite(value)) {
            throw new PrismarineWorldErrors.CustomGameRuleValueType({ name, expected: 'integer' });
        }
        this.values.set(name, normalizeInteger(definition, value));
    }

    /** All registered rules and their current values. */
    public entries(): Array<CustomGameRuleState & { readonly name: string }> {
        return [...this.definitions.entries()].map(([name, definition]) => ({
            name,
            definition,
            value: this.values.get(name) ?? definition.default
        }));
    }

    /** The data to persist. */
    public saved(): Record<string, SavedCustomGameRule> {
        const out: Record<string, SavedCustomGameRule> = Object.create(null);
        for (const [name, definition] of this.definitions) {
            const value = this.values.get(name);
            out[name] =
                definition.type === 'boolean'
                    ? { type: 'boolean', default: definition.default, ...(typeof value === 'boolean' ? { value } : {}) }
                    : {
                          type: 'integer',
                          default: definition.default,
                          ...(definition.min === undefined ? {} : { min: definition.min }),
                          ...(definition.max === undefined ? {} : { max: definition.max }),
                          ...(typeof value === 'number' ? { value } : {})
                      };
        }
        return out;
    }

    /** Restores saved values/definitions. */
    public restore(saved: Record<string, SavedCustomGameRule> | undefined): void {
        this.definitions.clear();
        this.values.clear();
        if (saved === undefined) return;
        for (const [name, rule] of Object.entries(saved)) {
            if (name.length < 1) continue;
            const definition: CustomGameRuleDefinition =
                rule.type === 'boolean'
                    ? { type: 'boolean', default: rule.default }
                    : {
                          type: 'integer',
                          default: rule.default,
                          ...(rule.min === undefined ? {} : { min: rule.min }),
                          ...(rule.max === undefined ? {} : { max: rule.max })
                      };
            this.definitions.set(name, definition);
            if (rule.value !== undefined && this.accepts(definition, rule.value)) {
                if (definition.type === 'integer' && typeof rule.value === 'number') {
                    this.values.set(name, normalizeInteger(definition, rule.value));
                } else {
                    this.values.set(name, rule.value);
                }
            }
        }
    }

    private accepts(definition: CustomGameRuleDefinition, value: boolean | number): boolean {
        if (definition.type === 'boolean') return typeof value === 'boolean';
        if (typeof value !== 'number' || !Number.isInteger(value)) return false;
        if (definition.min !== undefined && value < definition.min) return false;
        if (definition.max !== undefined && value > definition.max) return false;
        return true;
    }
}
