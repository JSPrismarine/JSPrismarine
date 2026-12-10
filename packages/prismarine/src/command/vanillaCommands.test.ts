import {
    BEDROCK_ONLY_COMMAND_NAMES,
    JAVA_ONLY_COMMAND_NAMES,
    SHARED_COMMAND_NAMES,
    createCommandSource,
    registerVanillaCommands,
    testCommandHost,
    testEntity
} from '@jsprismarine/commands';
import { describe, expect, it } from 'vitest';
import { reportProgress } from '../../../../.test/reportProgress';

import type { EnchantmentRegistry } from '@jsprismarine/enchantments';
import type { Definition } from '@jsprismarine/packs';
import { DEFAULT_JAVA_DATA_TARGET } from '@jsprismarine/packs/javaDataTarget';
import { JAVA_PREVIEW_RELEASE, NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import type { Registry } from '@jsprismarine/content';
import type { EntityType } from '@jsprismarine/entities';
import type { BlockType } from '@jsprismarine/blocks';
import type { ItemType } from '@jsprismarine/items';

import type {
    ServerContent,
    ServerContentBlocks,
    ServerContentEntities,
    ServerContentItems
} from '../content/ServerContent';
import { stub } from '../testing/stub.test.helper';
import { UNWIRED_COMMANDS, buildVanillaCommands, contentRegistryIds, summonableEntityTypes } from './vanillaCommands';
import { javaStatisticsIn } from './javaStatistics';

/** Registry entries for entity types that carry only their `summonable` flag. */
const entityEntries = (flags: Record<string, boolean>) =>
    Object.entries(flags)
        .map(
            ([identifier, summonable]) =>
                [identifier, stub<EntityType>({ flags: { summonable, spawnable: true, experimental: false } })] as const
        )
        .values();

/** Every command `@jsprismarine/commands` implements, wired here or not. */
const implemented = [...SHARED_COMMAND_NAMES, ...JAVA_ONLY_COMMAND_NAMES, ...BEDROCK_ONLY_COMMAND_NAMES];

describe('the vanilla command set this server runs', () => {
    const registry = buildVanillaCommands('java', {});

    it('accounts for every command the package implements', () => {
        // The whole point of the split: a name is either dispatchable or
        // explained, and a command that is neither is one the audit missed.
        const wired = [...new Set([...registry.getNames(), ...buildVanillaCommands('bedrock', {}).getNames()])];
        const unwired = Object.keys(UNWIRED_COMMANDS);

        expect([...wired, ...unwired].sort()).toEqual([...implemented].sort());
        reportProgress(`${wired.length} commands wired; ${unwired.length} commands documented as unwired.`);
    });

    it('offers the content-backed commands whatever the registry lists hold', () => {
        // `/loot` and `/recipe` used to be held back until the pack stack was
        // turned on. The stack is no longer optional, so the two are offered
        // even when a caller passes no registry ids at all.
        const withoutIds = buildVanillaCommands('java');

        expect(withoutIds.getMetadata('loot')).toBeDefined();
        expect(withoutIds.getMetadata('recipe')).toBeDefined();
        expect(withoutIds.getExcludedNames().sort()).toEqual(Object.keys(UNWIRED_COMMANDS).sort());
    });

    it('names a real command in every unwired row', () => {
        // A stale row would quietly hide nothing, and would still read as an
        // explanation for a command that is in fact available.
        expect(Object.keys(UNWIRED_COMMANDS).filter((name) => !implemented.includes(name))).toEqual([]);
    });

    it('gives a reason for every unwired command', () => {
        expect(Object.values(UNWIRED_COMMANDS).filter((reason) => reason.trim().length === 0)).toEqual([]);
    });

    it('registers nothing an unwired row names', () => {
        for (const name of Object.keys(UNWIRED_COMMANDS)) {
            expect(registry.getMetadata(name)).toBeUndefined();
        }
        expect(registry.getExcludedNames().sort()).toEqual(Object.keys(UNWIRED_COMMANDS).sort());
    });

    it('keeps the commands a player reaches for', () => {
        // Not an exhaustive list - the one above is - but the handful whose
        // absence would be the regression this wiring exists to avoid.
        for (const name of ['teleport', 'gamemode', 'give', 'kill', 'summon', 'time', 'say', 'kick', 'help', 'list']) {
            expect(registry.getMetadata(name)).toBeDefined();
        }
    });

    it('answers an alias as its owner', () => {
        expect(registry.getAliasOwner('tp')).toBe('teleport');
        expect(registry.getAliasOwner('msg')).toBe('tell');
    });

    it('registers an alias exactly when its owner is wired', () => {
        // `/experience` is `/xp`'s alias, so the two spellings stand or fall
        // together: an alias reaching the client for a command nothing can
        // dispatch is the gap this filter exists to close.
        expect(registry.getAliasOwner('experience')).toBe('xp');

        const unwired = Object.keys(UNWIRED_COMMANDS);
        for (const name of registry.getNames()) {
            expect(unwired).not.toContain(name);
        }
    });

    it('leaves the package itself holding everything', () => {
        // A host that can answer every verb gets every command declared by the package.
        const names = new Set([
            ...registerVanillaCommands('java').getNames(),
            ...registerVanillaCommands('bedrock').getNames()
        ]);
        expect([...names].sort()).toEqual([...implemented].sort());
    });

    it('reads the validated registries off the content build', () => {
        const content = stub<ServerContent>({
            javaTarget: DEFAULT_JAVA_DATA_TARGET,
            entities: stub<ServerContentEntities>({
                registry: stub<Registry<EntityType>>({ entries: () => entityEntries({ 'mypack:dragon': true }) })
            }),
            blocks: stub<ServerContentBlocks>({ types: new Map([['mypack:brass_block', stub<BlockType>()]]) }),
            items: stub<ServerContentItems>({ types: new Map([['mypack:wrench', stub<ItemType>()]]) }),
            enchantments: stub<EnchantmentRegistry>({ ids: ['mypack:keen'] }),
            definitions: stub<ServerContent['definitions']>({
                damageTypes: new Map([['mypack:acid', stub<Definition>()]])
            })
        });

        expect(contentRegistryIds(content)).toEqual({
            entityTypes: ['mypack:dragon'],
            blocks: ['mypack:brass_block'],
            items: ['mypack:wrench'],
            enchantments: ['mypack:keen'],
            damageTypes: ['mypack:acid'],
            statistics: javaStatisticsIn(NEWEST_JAVA_RELEASE.tables)
        });
    });

    it.runIf(JAVA_PREVIEW_RELEASE !== undefined && JAVA_PREVIEW_RELEASE !== NEWEST_JAVA_RELEASE)(
        "checks a criterion's statistics against the preview's registries when the content runs it",
        () => {
            const preview = JAVA_PREVIEW_RELEASE!;
            const content = stub<ServerContent>({
                javaTarget: { ...DEFAULT_JAVA_DATA_TARGET, release: preview.minecraftVersion },
                entities: stub<ServerContentEntities>({
                    registry: stub<Registry<EntityType>>({ entries: () => entityEntries({}) })
                }),
                blocks: stub<ServerContentBlocks>({ types: new Map() }),
                items: stub<ServerContentItems>({ types: new Map() }),
                enchantments: stub<EnchantmentRegistry>({ ids: [] }),
                definitions: stub<ServerContent['definitions']>({ damageTypes: new Map() })
            });

            expect(contentRegistryIds(content).statistics).toEqual(javaStatisticsIn(preview.tables));
        }
    );

    it('offers /summon only the entity types their definitions mark summonable', () => {
        const registry = stub<Registry<EntityType>>({
            entries: () =>
                entityEntries({
                    'minecraft:villager': true,
                    'minecraft:villager_v2': false,
                    'minecraft:fishing_hook': false,
                    'jsprismarine:inert_actor': false,
                    'mypack:dragon': true
                })
        });

        expect(summonableEntityTypes(registry)).toEqual(['minecraft:villager', 'mypack:dragon']);
    });

    it('refuses at parse a type the pack marks not summonable', () => {
        // Mojang's `EntityType` enum has no `fishing_hook` and no `inert_actor`, and the pack's
        // list no longer adds them, so the line fails before it reaches the host.
        // A host that summons, so a line that passes the parse also succeeds.
        const source = createCommandSource({
            host: testCommandHost({ entities: { summon: () => testEntity() } }),
            permissionLevel: 4
        });
        const registry = stub<Registry<EntityType>>({
            entries: () => entityEntries({ 'minecraft:fishing_hook': false, 'jsprismarine:inert_actor': false })
        });
        const commands = buildVanillaCommands('java', { entityTypes: summonableEntityTypes(registry) });

        for (const type of ['minecraft:fishing_hook', 'jsprismarine:inert_actor', 'minecraft:villager_v2']) {
            expect(() => commands.getDispatcher().execute(`summon ${type} 0 0 0`, source), type).toThrow();
        }
        expect(() => commands.getDispatcher().execute('summon villager 0 0 0', source)).not.toThrow();
    });

    it('lets a pack entity through the parse gate it used to fail at', () => {
        // The registry argument validated against Mojang's frozen enum, so
        // `/summon mypack:dragon` was refused before it reached the host.
        // A host that summons, so a line that passes the parse also succeeds.
        const source = createCommandSource({
            host: testCommandHost({ entities: { summon: () => testEntity() } }),
            permissionLevel: 4
        });
        const withPack = buildVanillaCommands('java', { entityTypes: ['mypack:dragon'] });

        expect(() => withPack.getDispatcher().execute('summon mypack:dragon 0 0 0', source)).not.toThrow();
        expect(() => registry.getDispatcher().execute('summon mypack:dragon 0 0 0', source)).toThrow(
            'minecraft:entity_type registry'
        );
    });
});
