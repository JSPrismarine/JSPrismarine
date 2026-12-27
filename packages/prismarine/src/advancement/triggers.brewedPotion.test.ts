import { describe, expect, it } from 'vitest';

import { buildServerContent } from '../content/ServerContent';
import { definitionOf, definitionsOf } from '../content/ContentOptions';
import type { ServerContent } from '../content/ServerContent';
import { fixtureBlockPalette, fixtureItemDefinitions } from '../content/testing';
import type Server from '../Server';
import type { World } from '../world/World';
import type PlayerSession from '../player/PlayerSession';
import { Item } from '../item/Item';
import GameRuleManager from './src/world/GameRuleManager';
import { stub } from './src/testing/stub.test.helper';
import type { SessionPresenter } from './src/player/presenter/SessionPresenter';
import { sessionOnPrototype } from './src/testing/storePlayer.test.helper';
import { testContent } from './src/testing/entityServer';
import { advancementsOf } from './src/advancement/progress';
import { advancementBrewedPotion } from './src/advancement/triggers';

const advancementDefinitions = () =>
    new Map([
        [
            'minecraft:brewed_potion',
            definitionOf('advancements', 'minecraft:brewed_potion', {
                criteria: {
                    brewed_potion: {
                        conditions: {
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

let nextRuntimeId = 1n << 40n;

const scene = () => {
    const runtimeId = nextRuntimeId++;
    const built = content();
    const server = stub<Server>({
        getContent: () => built,
        getJavaEnglish: () => new Map()
    });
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

    return { player };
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
        const server = stub<Server>({
            getContent: () => testContent(),
            getJavaEnglish: () => new Map()
        });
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
        const potion = new Item({ name: 'minecraft:potion' }, server.getContent());

        advancementBrewedPotion(player, potion);

        expect(player.getServer().getContent().advancements.get('minecraft:brewed_potion')).toBeUndefined();
    });
});
