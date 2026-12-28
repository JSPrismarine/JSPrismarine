import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ExperienceHolder } from '@jsprismarine/prismarine/entity/Experience';
import { totalExperiencePoints } from '@jsprismarine/prismarine/entity/Experience';
import HumanInventory from '@jsprismarine/prismarine/inventory/HumanInventory';
import { Item } from '@jsprismarine/prismarine/item/Item';
import { advancementConsumedItem } from '@jsprismarine/prismarine/advancement/triggers';
import { advancementSlotWatcher } from '@jsprismarine/prismarine/advancement/triggers';
import { loadAdvancements, advancementsOf } from '@jsprismarine/prismarine/advancement/progress';
import { loadRecipeBook, recipeBookOf } from '@jsprismarine/prismarine/crafting/recipeBook';
import type { SessionPresenter } from '@jsprismarine/prismarine/player/presenter/SessionPresenter';
import type PlayerSession from '@jsprismarine/prismarine/player/PlayerSession';
import type GameRuleManager from '@jsprismarine/prismarine/world/GameRuleManager';
import { stub } from '@jsprismarine/prismarine/testing/stub.test.helper';
import { sessionOnPrototype } from '@jsprismarine/prismarine/testing/storePlayer.test.helper';
import type { Position } from '@jsprismarine/prismarine/world/Position';
import type { Server } from '@jsprismarine/prismarine';
import type { World } from '@jsprismarine/prismarine/world/World';
import type { ServerContent } from '@jsprismarine/prismarine/content/ServerContent';

import type { BehaviorScenario } from './behaviorScenarios.ts';
import { javaDatapackEntries } from './javaGameplay.ts';
import { serverContent } from './serverStack.ts';
import { unpackVanillaDatapack } from './javaDatapack.ts';

/**
 * The advancement ids whose criteria this scenario can raise: every criterion uses one of the
 * triggers the server wires (`inventory_changed`, `consume_item`) and names items it can put in
 * the player's inventory, so meeting every criterion is a real playback of Java's trigger graph.
 *
 * Anything else - an unwired trigger, a biome or entity condition, a tag - is left out: the
 * scenario reports it as deferred instead of pretending it measured it.
 */
const constructibleCriteria = (trigger: string, conditions: unknown): boolean => {
    if (trigger === 'inventory_changed') {
        const items =
            conditions === null || typeof conditions !== 'object'
                ? undefined
                : (conditions as { readonly items?: unknown }).items;
        if (!Array.isArray(items)) return false;
        return items.every(
            (entry) =>
                entry !== null &&
                typeof entry === 'object' &&
                typeof (entry as { readonly items?: unknown }).items === 'string' &&
                !String((entry as { readonly items?: unknown }).items).startsWith('#')
        );
    }
    if (trigger === 'consume_item') {
        const item =
            conditions === null || typeof conditions !== 'object'
                ? undefined
                : (conditions as { readonly item?: unknown }).item;
        return (
            item === undefined ||
            (typeof item === 'object' &&
                item !== null &&
                typeof (item as { readonly items?: unknown }).items === 'string' &&
                !String((item as { readonly items?: unknown }).items).startsWith('#'))
        );
    }
    return false;
};

/** Raises the trigger one criterion listens for, with an event that condition matches. */
const meetCriterion = (player: PlayerSession, trigger: string, conditions: unknown): boolean => {
    const inventory = player.getInventory().container('inventory');
    switch (trigger) {
        case 'inventory_changed': {
            const entries = (conditions as { readonly items: readonly { readonly items: string }[] } | undefined)
                ?.items;
            if (!Array.isArray(entries)) return false;
            let slot = 0;
            for (const entry of entries) {
                inventory.set(slot++, new Item({ name: entry.items }));
            }
            return true;
        }
        case 'consume_item': {
            const item = (conditions as { readonly item?: { readonly items: string } } | undefined)?.item;
            const id =
                item !== null &&
                typeof item === 'object' &&
                typeof item.items === 'string' &&
                !item.items.startsWith('#')
                    ? item.items
                    : 'minecraft:bread';
            advancementConsumedItem(player, new Item({ name: id }));
            return true;
        }
        default:
            return false;
    }
};

/** The parsed shape this scenario reads out of a raw advancement file. */
interface RawAdvancement {
    readonly criteria?: Readonly<Record<string, { readonly conditions?: unknown }>>;
}

/** The file Java's vanilla datapack stores one advancement under. */
const advancementFile = (id: string): string => {
    const relative = id.slice('minecraft:'.length);
    return join(unpackVanillaDatapack(), 'data', 'minecraft', 'advancement', `${relative}.json`);
};

const readAdvancement = (id: string): RawAdvancement | undefined => {
    try {
        const json = JSON.parse(readFileSync(advancementFile(id), 'utf8'));
        return json === null || typeof json !== 'object' ? undefined : (json as RawAdvancement);
    } catch {
        return undefined;
    }
};

/** A player whose advancement progress, inventory and presenter a test can observe. */
const grantingPlayer = (
    content: ServerContent
): {
    readonly player: PlayerSession;
    readonly inventory: HumanInventory;
    readonly earned: ReadonlySet<string>;
    readonly experience: ExperienceHolder;
} => {
    const earned = new Set<string>();
    const state: { level: number; progress: number } = { level: 0, progress: 0 };
    const experience: ExperienceHolder = {
        getLevel: () => state.level,
        getProgress: () => state.progress,
        setLevel: (level) => {
            state.level = level;
        },
        setProgress: (progress) => {
            state.progress = progress;
        }
    };
    const inventory = new HumanInventory();
    const server = stub<Server>({ getContent: () => content, getJavaEnglish: () => new Map() });
    const world = stub<World>({
        getViewers: () => [],
        getGameRuleManager: () => stub<GameRuleManager>({ findGameRule: () => undefined })
    });
    const position = () => stub<Position>({ getX: () => 0, getY: () => 64, getZ: () => 0 });
    const player: PlayerSession = sessionOnPrototype({
        getType: () => 'minecraft:player',
        getName: () => 'parity-player',
        getXUID: () => null,
        getPosition: position,
        getServer: () => server,
        getWorld: () => world,
        getInventory: () => inventory,
        getEquipment: () => ({}),
        getStatusEffects: () => [],
        gamemode: 0,
        isSneaking: () => false,
        isFlying: () => false,
        getFood: () => 20,
        getSaturation: () => 5,
        getExperience: () => experience,
        presenter: stub<SessionPresenter>({
            showAdvancementEarned: async (id: string) => {
                earned.add(id);
            }
        })
    });
    return { player, inventory, earned, experience };
};

/** Every non-recipe advancement Java ships, granted when its criteria are met. */
export const advancementGrantingScenario: BehaviorScenario<string> = {
    name: 'advancement-grants',
    java: 'An advancement is granted, with its toast and its reward, when its criteria are met.',
    reference: 'Java PlayerAdvancements and data/minecraft/advancement, against the pinned Java server jar',
    subjects: () => javaDatapackEntries('advancement').filter((id) => !id.startsWith('minecraft:recipes/')),
    idOf: (id) => id,
    aspects: () => ['granted'],
    classify: (_id: string, difference: string) => {
        // Criteria this scenario cannot raise yet are understood, deferred work. Anything else
        // (a criteria that was met but did not grant, a missing toast or reward) is a defect.
        if (difference.startsWith('the criteria of')) {
            return {
                kind: 'deferred' as const,
                reason: difference,
                reference: 'Java data/minecraft/advancement; criteria this scenario cannot raise yet'
            };
        }
        return undefined;
    },
    run: (id): string | undefined => {
        const content = serverContent();
        const advancement = content.advancements.get(id);
        if (advancement === undefined) return `the server loaded no ${id}`;
        const raw = readAdvancement(id);
        const { player, inventory, earned, experience } = grantingPlayer(content);
        loadAdvancements(player.keyed(), undefined);
        loadRecipeBook(player.keyed(), [], undefined, () => []);
        inventory.observe({ slot: advancementSlotWatcher(player, (work) => work()), handSlot: () => {} });

        const started = totalExperiencePoints({ level: experience.getLevel(), progress: experience.getProgress() });
        let metAll = true;
        for (const [name, criterion] of advancement.criteria) {
            const conditions = raw === undefined ? undefined : raw.criteria?.[name]?.conditions;
            if (!constructibleCriteria(criterion.trigger, conditions)) {
                metAll = false;
                break;
            }
            if (!meetCriterion(player, criterion.trigger, conditions)) {
                metAll = false;
                break;
            }
        }
        if (!metAll) return `the criteria of ${id} use triggers this scenario cannot raise yet`;

        const progress = advancementsOf(player.keyed());
        if (!progress.isDone(advancement)) return `${id}'s criteria were met but it was not granted`;
        if (!earned.has(id)) return `${id} was granted but no toast was shown`;
        const finished = totalExperiencePoints({ level: experience.getLevel(), progress: experience.getProgress() });
        if (advancement.rewards.experience !== 0 && finished <= started)
            return `${id} rewarded ${advancement.rewards.experience} experience but the player's points did not rise`;
        for (const recipe of advancement.rewards.recipes) {
            if (!recipeBookOf(player.keyed()).includes(recipe))
                return `${id} did not unlock its reward recipe ${recipe}`;
        }
        return undefined;
    }
};
