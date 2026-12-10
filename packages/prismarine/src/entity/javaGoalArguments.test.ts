import { java_entity_attributes, java_entity_goals } from '@jsprismarine/bedrock-data';
import { describe, expect, it } from 'vitest';

import type { ContentTags } from '../content/tags';
import { isRecord } from '../utils/isRecord';
import { familyFilter, javaGoalOverlay } from './javaGoalArguments';

const family = (value: string) => ({ test: 'is_family', subject: 'other', operator: '==', value });

const FAMILIES = new Map<string, readonly string[]>([
    ['minecraft:zombie', ['zombie', 'undead', 'monster', 'mob']],
    ['minecraft:husk', ['husk', 'zombie', 'undead', 'monster', 'mob']],
    ['minecraft:cow', ['cow', 'mob']],
    ['minecraft:player', ['player', 'mob']]
]);

describe('familyFilter', () => {
    const filter = familyFilter(FAMILIES);

    it("matches one type by its own family and excludes another type's family that overlaps it", () => {
        expect(filter(new Set(['minecraft:zombie']))).toEqual({
            all_of: [family('zombie'), { none_of: [family('husk')] }]
        });
    });

    it('takes a family that names exactly the wanted types instead of listing each', () => {
        expect(filter(new Set(['minecraft:zombie', 'minecraft:husk']))).toEqual(family('zombie'));
        expect(filter(new Set(FAMILIES.keys()))).toEqual(family('mob'));
    });

    it('lists the families of types no one family names together', () => {
        expect(filter(new Set(['minecraft:cow', 'minecraft:player']))).toEqual({
            any_of: [family('cow'), family('player')]
        });
    });
});

const entityFile = (identifier: string, components: Record<string, unknown>) => ({
    format_version: '1.21.0',
    'minecraft:entity': { description: { identifier }, components }
});

const NO_TAGS: ContentTags = {
    registries: [],
    diagnostics: [],
    has: () => false,
    members: () => [],
    tags: () => [],
    size: 0,
    includes: () => false
};

describe('javaGoalOverlay', () => {
    const files = [...FAMILIES].map(([identifier, families]) =>
        entityFile(identifier, { 'minecraft:type_family': { family: families } })
    );
    const zombie = entityFile('minecraft:zombie', {
        'minecraft:type_family': { family: FAMILIES.get('minecraft:zombie') },
        'minecraft:behavior.look_at_player': { priority: 8, look_distance: 6, probability: 0.02 }
    });
    const overlay = javaGoalOverlay([...files, zombie], {
        goals: java_entity_goals,
        attributes: java_entity_attributes,
        tags: NO_TAGS
    });

    it("writes the look distance Java's zombie passes its player look goal, 8", () => {
        const data = overlay(zombie);
        expect(data).not.toBe(zombie);
        expect(JSON.stringify(data)).toContain('"look_distance":8');
    });

    it("takes off a goal Java's class does not register, and keeps one its own goal stands in for", () => {
        const ghast = entityFile('minecraft:ghast', {
            'minecraft:behavior.float': { priority: 0 },
            'minecraft:behavior.ranged_attack': { priority: 2 }
        });
        const json = JSON.stringify(overlay(ghast));
        expect(json).not.toContain('minecraft:behavior.float');
        expect(json).toContain('minecraft:behavior.ranged_attack');
    });

    it('keeps every goal of a mob whose brain runs in place of them', () => {
        const ghast = entityFile('minecraft:ghast', { 'minecraft:behavior.float': { priority: 0 } });
        const brainOverlay = javaGoalOverlay([ghast], {
            goals: java_entity_goals,
            attributes: java_entity_attributes,
            tags: NO_TAGS,
            brainOnly: new Set(['minecraft:ghast'])
        });
        expect(JSON.stringify(brainOverlay(ghast))).toContain('minecraft:behavior.float');
    });

    it("has a mob Java never walks to items take only what its box, grown by Java's reach, touches", () => {
        const pickup = (identifier: string) =>
            JSON.stringify(
                overlay(entityFile(identifier, { 'minecraft:behavior.pickup_items': { max_dist: 3, goal_radius: 2 } }))
            );
        // A zombie is 0.6 across: 0.3 to its side, 1 of reach and half of the item's 0.25.
        expect(pickup('minecraft:zombie')).toContain('"max_dist":1.425,"goal_radius":1.425');
        // A fox searches for items, so it walks to them as far as its file says.
        expect(pickup('minecraft:fox')).toContain('"max_dist":3,"goal_radius":2');
    });

    /** The goal components a rewritten file declares, in its base components or in one group. */
    const goalsOf = (data: unknown, group?: string): readonly string[] => {
        const entity = isRecord(data) ? data['minecraft:entity'] : undefined;
        if (!isRecord(entity)) return [];
        const groups = isRecord(entity['component_groups']) ? entity['component_groups'] : {};
        const map = group === undefined ? entity['components'] : groups[group];
        return isRecord(map) ? Object.keys(map).filter((name) => name.includes(':behavior.')) : [];
    };

    it("adds the goals Java's class registers and the file runs nothing for, in the base components", () => {
        const endermite = overlay(entityFile('minecraft:endermite', { 'minecraft:behavior.float': { priority: 0 } }));
        expect(goalsOf(endermite)).toEqual(
            expect.arrayContaining([
                'minecraft:behavior.look_at_player',
                'minecraft:behavior.random_look_around',
                'minecraft:behavior.hurt_by_target'
            ])
        );
        // `Endermite.registerGoals` turns on its attacker with `setAlertOthers`.
        expect(endermite).toMatchObject({
            'minecraft:entity': { components: { 'minecraft:behavior.hurt_by_target': { alert_same_type: true } } }
        });
        expect(goalsOf(overlay(entityFile('minecraft:cod', {})))).toContain('minecraft:behavior.panic');
    });

    it("walks a zombie through a village at night, as Java's MoveThroughVillageGoal does", () => {
        expect(overlay(zombie)).toMatchObject({
            'minecraft:entity': {
                components: {
                    'minecraft:behavior.move_through_village': { priority: 6, speed_multiplier: 1, only_at_night: true }
                }
            }
        });
    });

    it("sends a drowned to the beach at night with Java's search ranges", () => {
        expect(overlay(entityFile('minecraft:drowned', {}))).toMatchObject({
            'minecraft:entity': {
                components: {
                    'jsprismarine:behavior.drowned_go_to_beach': {
                        priority: 5,
                        speed_multiplier: 1,
                        search_range: 8,
                        search_height: 2
                    }
                }
            }
        });
    });

    it('holds a vindicator its ground only in the groups of a patrol, where Java holds it while patrolling', () => {
        const vindicator = overlay({
            format_version: '1.21.0',
            'minecraft:entity': {
                description: { identifier: 'minecraft:vindicator' },
                components: {},
                component_groups: {
                    'minecraft:patrol_follower': { 'minecraft:behavior.follow_target_leader': { priority: 5 } },
                    'minecraft:celebrate': { 'minecraft:behavior.celebrate': { priority: 5 } }
                }
            }
        });
        expect(goalsOf(vindicator)).not.toContain('minecraft:behavior.hold_ground');
        expect(goalsOf(vindicator, 'minecraft:patrol_follower')).toContain('minecraft:behavior.hold_ground');
        expect(goalsOf(vindicator, 'minecraft:celebrate')).not.toContain('minecraft:behavior.hold_ground');
        expect(vindicator).toMatchObject({
            'minecraft:entity': {
                component_groups: {
                    'minecraft:patrol_follower': { 'minecraft:behavior.hold_ground': { min_radius: 10 } }
                }
            }
        });
    });

    it('adds no goal a file already runs under another name, nor one Java lists but never runs', () => {
        // A fox picks its prey by priority, which stands for Java's nearest attackable target goals.
        const fox = overlay(
            entityFile('minecraft:fox', { 'minecraft:behavior.nearest_prioritized_attackable_target': {} })
        );
        expect(goalsOf(fox)).not.toContain('minecraft:behavior.nearest_attackable_target');
        // Only The Killer Bunny runs a rabbit's attack goals, and a mule never mates.
        const rabbit = goalsOf(overlay(entityFile('minecraft:rabbit', {})));
        expect(rabbit).not.toContain('minecraft:behavior.melee_box_attack');
        expect(rabbit).not.toContain('minecraft:behavior.hurt_by_target');
        expect(goalsOf(overlay(entityFile('minecraft:mule', {})))).not.toContain('minecraft:behavior.breed');
    });

    it('takes every translated goal off a mob whose Java class registers none', () => {
        const camel = overlay(
            entityFile('minecraft:camel', {
                'minecraft:behavior.float': { priority: 0 },
                'minecraft:behavior.tempt': { priority: 5 },
                'minecraft:behavior.player_ride_tamed': {}
            })
        );
        expect(goalsOf(camel)).toEqual(['minecraft:behavior.player_ride_tamed']);
        expect(goalsOf(overlay(entityFile('minecraft:bat', { 'minecraft:behavior.float': {} })))).toEqual([]);
    });

    it('leaves a file whose entity has no Java goals as it is', () => {
        const file = entityFile('minecraft:armor_stand', { 'minecraft:behavior.look_at_player': { look_distance: 6 } });
        expect(overlay(file)).toBe(file);
    });
});

describe('familyFilter with components', () => {
    const families = new Map<string, readonly string[]>([
        ['minecraft:wither_skeleton', ['wither', 'skeleton', 'monster', 'mob']],
        ['minecraft:skeleton', ['skeleton', 'monster', 'mob']],
        ['minecraft:wither', ['wither', 'skeleton', 'monster', 'mob']],
        ['minecraft:ender_dragon', ['dragon', 'mob']]
    ]);
    const components = new Map<string, readonly string[]>([
        ['minecraft:wither_skeleton', ['minecraft:health']],
        ['minecraft:skeleton', ['minecraft:health']],
        ['minecraft:wither', ['minecraft:health', 'minecraft:boss', 'minecraft:can_fly']],
        ['minecraft:ender_dragon', ['minecraft:boss', 'minecraft:can_fly', 'minecraft:health']]
    ]);

    it('excludes a type that carries every family a wanted type does by a component of its own', () => {
        const filter = familyFilter(families, components);
        expect(filter(new Set(['minecraft:wither_skeleton', 'minecraft:skeleton']))).toEqual({
            all_of: [
                family('skeleton'),
                { none_of: [{ test: 'has_component', subject: 'other', operator: '==', value: 'minecraft:boss' }] }
            ]
        });
    });

    it('accepts such a type when it reads no components', () => {
        expect(familyFilter(families)(new Set(['minecraft:wither_skeleton', 'minecraft:skeleton']))).toEqual(
            family('skeleton')
        );
    });
});
