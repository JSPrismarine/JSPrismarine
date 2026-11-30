/**
 * What a dimension type lets a bed do, Java's `BedRule`: whether a body may sleep in it, whether
 * it sets a spawn, and whether it blows up when used or when its sleeper gets up. A dimension
 * type carries one rule for beds and one for straw beds, as `dimension_type` environment
 * attributes.
 */

/**
 * When a bed rule allows something.
 * @javaSee BedRule$Rule.test
 */
export type BedRuleSetting = 'always' | 'when_dark' | 'never';

/** A dimension type's rule for one kind of bed. */
export interface BedRule {
    /** When a body may lie down in the bed. */
    readonly canSleep: BedRuleSetting;
    /** When using the bed sets the user's spawn. */
    readonly canSetSpawn: BedRuleSetting;
    /** Whether using the bed blows it up, as a bed does in the Nether. */
    readonly destroyOnUse: boolean;
    /** Whether the bed breaks when its sleeper gets up, as a straw bed does. */
    readonly destroyOnLeave: boolean;
    /** The translation key a player who may not sleep now is told, from the rule's `error_message`. */
    readonly errorMessage: string | undefined;
}

/** The `dimension_type` environment attribute that holds the rule for beds. */
const BED_RULE_ATTRIBUTE = 'minecraft:gameplay/bed_rule';
/** The rule a straw bed follows instead. */
const STRAW_BED_RULE_ATTRIBUTE = 'minecraft:gameplay/straw_bed_rule';

/**
 * The rule of a type that leaves its bed rule out: Java's default, the Overworld's, where a bed
 * sets a spawn whenever it is used and is slept in while it is dark.
 * @javaSee BedRule.CAN_SLEEP_WHEN_DARK
 */
const DEFAULT_BED_RULE: BedRule = {
    canSleep: 'when_dark',
    canSetSpawn: 'always',
    destroyOnUse: false,
    destroyOnLeave: false,
    errorMessage: 'block.minecraft.bed.no_sleep'
};

/** A setting as a rule spells it, or the default for anything else. */
const settingOf = (value: unknown, fallback: BedRuleSetting): BedRuleSetting =>
    value === 'always' || value === 'when_dark' || value === 'never' ? value : fallback;

/** The translation key of a rule's `error_message`, a text component the data writes as `{ translate }`. */
const translationOf = (value: unknown): string | undefined => {
    if (typeof value === 'string') return value;
    if (typeof value !== 'object' || value === null || !('translate' in value)) return undefined;
    return typeof value.translate === 'string' ? value.translate : undefined;
};

/** Whether a block's name, namespace dropped, is a straw bed's. */
const isStrawBed = (identifier: string): boolean => identifier.replace(/^[^:]*:/, '') === 'straw_bed';

/**
 * A dimension type's rule for a bed: the straw bed's own rule for a straw bed, the bed rule for
 * any other.
 * @param identifier - The bed clicked, such as `minecraft:red_bed`.
 * @param attributes - The dimension type's `attributes`, as `DimensionTypeDefinition` carries them.
 * @javaSee AbstractBedBlock.getBedRule
 */
export const bedRuleOf = (identifier: string, attributes: ReadonlyMap<string, unknown>): BedRule => {
    const raw = attributes.get(isStrawBed(identifier) ? STRAW_BED_RULE_ATTRIBUTE : BED_RULE_ATTRIBUTE);
    if (typeof raw !== 'object' || raw === null) return DEFAULT_BED_RULE;
    const field = (name: string): unknown => (name in raw ? Reflect.get(raw, name) : undefined);
    return {
        canSleep: settingOf(field('can_sleep'), DEFAULT_BED_RULE.canSleep),
        canSetSpawn: settingOf(field('can_set_spawn'), DEFAULT_BED_RULE.canSetSpawn),
        destroyOnUse: field('destroy_on_use') === true,
        destroyOnLeave: field('destroy_on_leave') === true,
        errorMessage: translationOf(field('error_message'))
    };
};

/**
 * Whether a setting allows something now.
 * @param setting - The rule's setting.
 * @param darkOutside - Whether it is dark outside in the dimension, Java's `Level.isDarkOutside`.
 * @javaSource BedRule$Rule.test
 */
export const bedRuleAllows = (setting: BedRuleSetting, darkOutside: boolean): boolean =>
    setting === 'always' || (setting === 'when_dark' && darkOutside);
