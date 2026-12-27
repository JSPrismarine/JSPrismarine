import { describe, expect, it } from 'vitest';

import { buildServerContent } from '../content/ServerContent';
import { definitionOf, definitionsOf } from '../content/ContentOptions';
import type { ServerContent } from '../content/ServerContent';
import { fixtureBlockPalette, fixtureItemDefinitions } from '../content/testing';
import type Server from '../Server';
import type { World } from '../world/World';
import type PlayerSession from '../player/PlayerSession';
import { Item } from '../item/Item';
import { createItemActorPort } from '../item/actorPort';
import type { ContentEntityAccess } from '../content/world/adapter';
import { unwiredWorld } from '../content/world/unwired';
import GameRuleManager from '../world/GameRuleManager';
import { testContent } from '../testing/entityServer';
import { stub } from '../testing/stub.test.helper';
import type { SessionPresenter } from '../player/presenter/SessionPresenter';
import { sessionOnPrototype } from '../testing/storePlayer.test.helper';
import { advancementsOf } from './progress';
import { advancementBrewedPotion } from './triggers';

const advancementDefinitions = () =>
    new Map([
        [
            'minecraft:brewed_potion',
            definitionOf('advancements', 'minecraft:brewed_potion', {
                criteria: {
                    brewed_potion: {
                        conditions: {
                            potion: { items: 'minecraft:potion' },
                            player: { type: 'minecraft:player' }
                        },
                        trigger: 'minecraft:brewed_potion'
                    }
                },
                display: {
                    description: { translate: 'advancements.brewed_potion.description' },
                    icon: { id: 'minecraft:potion' },
                    title: { translate: 'advancements.brewed_potion.title' }
                },
                requirements: [['brewed_potion']]
            })
        ]
    ]);

const content = (): ServerContent =>
    buildServerContent({
        load: () => ({
            definitions: definitionsOf({ advancements: advancementDefinitions() }),
            diagnostics: []
        }),
        blockPalette: fixtureBlockPalette(),
        itemDefinitions: fixtureItemDefinitions()
    });

/** Each scene's player runtime id. Distinct from each other and from real entities' ids, because
 * advancement progress is kept by it. */
let nextRuntimeId = 1n << 40n;

/** A player with an inventory, the attributes a subject reads, and a world to announce into. */
const scene = () => {
    const runtimeId = nextRuntimeId++;
    const source = { identifier: 'minecraft:player', runtimeId: Number(runtimeId) };
    const built = content();
    const announced: Array<{ player: string; frame: string; name: string }> = [];
    const inventory = new Map<string, unknown>();

    const earned: string[] = [];
    const server = stub<Server>({ getContent: () => built });
    const gameRules = new GameRuleManager(server);
    const world = stub<World>({
        getGameRuleManager: () => gameRules,
        getViewers: () => [player],
        getActor: (id: bigint) => (id === runtimeId ? (player.getActor() ?? null) : null),
        viewerOf: (id: bigint) => (id === runtimeId ? player : undefined),
        getServer: () => server
    });

    const position = () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }) as never;
    const player: PlayerSession = sessionOnPrototype(
        {
            getRuntimeId: () => runtimeId,
            getType: () => 'minecraft:player',
            getName: () => `tester-${runtimeId}`,
            getXUID: () => null,
            getPosition: position,
            getServer: () => server,
            getWorld: () => world,
            getInventory: () => inventory as never,
            getEquipment: () => ({}),
            getStatusEffects: () => [],
            gamemode: 0,
            isSneaking: () => false,
            isFlying: () => false,
            getFood: () => 20,
            getSaturation: () => 5,
            addFood: () => {},
            presenter: stub<SessionPresenter>({
                showAdvancementMade: async ({ player, display, name }) => {
                    announced.push({ player, frame: display.frame, name });
                },
                showAdvancementEarned: async (id) => {
                    earned.push(id);
                }
            })
        },
        {
            runtimeId,
            actor: {
                getServer: () => server,
                getPosition: position,
                getWorld: () => world,
                getEquipment: () => ({}),
                getStatusEffects: () => [],
                isOnGround: () => true
            }
        }
    );

    const port = createItemActorPort({
        world: () => world,
        entities: stub<ContentEntityAccess>({ drop: () => {} }),
        level: { ...unwiredWorld().level, gameTime: () => 0 }
    });

    return { player, inventory, announced, earned, gameRules, port, source, content: built };
};

const done = (player: PlayerSession, id: string): boolean => {
    const advancement = player.getServer().getContent().advancements.get(id);
    return advancement !== undefined && advancementsOf(player.keyed()).isDone(advancement);
};

describe('advancementBrewedPotion', () => {
    it('raises brewed_potion with the taken potion stack', () => {
        const { player } = scene();
        const potion = new Item({ name: 'minecraft:potion' }, player.getServer().getContent());

        advancementBrewedPotion(player, potion);

        expect(done(player, 'minecraft:brewed_potion')).toBe(true);
    });

    it('does nothing when no advancement listens for brewed_potion', () => {
        const content = testContent();
        const server = stub<Server>({ getContent: () => content });
        const gameRules = new GameRuleManager(server);
        const world = stub<World>({
            getGameRuleManager: () => gameRules,
            getViewers: () => [],
            getActor: () => null,
            viewerOf: () => undefined,
            getServer: () => server
        });
        const position = () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }) as never;
        const player: PlayerSession = sessionOnPrototype(
            {
                getRuntimeId: () => 1n,
                getType: () => 'minecraft:player',
                getName: () => 'tester',
                getXUID: () => null,
                getPosition: position,
                getServer: () => server,
                getWorld: () => world,
                getInventory: () => new Map() as never,
                getEquipment: () => ({}),
                getStatusEffects: () => [],
                gamemode: 0,
                isSneaking: () => false,
                isFlying: () => false,
                getFood: () => 20,
                getSaturation: () => 5,
                addFood: () => {},
                presenter: stub<SessionPresenter>({
                    showAdvancementMade: async () => {},
                    showAdvancementEarned: async () => {}
                })
            },
            {
                runtimeId: 1n,
                actor: {
                    getServer: () => server,
                    getPosition: position,
                    getWorld: () => world,
                    getEquipment: () => ({}),
                    getStatusEffects: () => [],
                    isOnGround: () => true
                }
            }
        );
        const potion = new Item({ name: 'minecraft:potion' }, content);

        advancementBrewedPotion(player, potion);

        expect(player.getServer().getContent().advancements.get('minecraft:brewed_potion')).toBeUndefined();
    });
});
