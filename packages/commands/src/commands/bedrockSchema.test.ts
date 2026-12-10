import { CommandSyntaxException } from '@jsprismarine/brigadier';
import { describe, expect, it } from 'vitest';

import { bedrockCommand } from '../bedrockTable';
import { flattenCommandTree } from '../flatten';
import type { SelectorDialect, SelectorModel } from '../selector';
import { createCommandSource } from '../host';
import type { TestCommandHostOverrides } from '../testing';
import { testCommandHost, testEntity } from '../testing';
import { registerVanillaCommands } from './vanilla';

const bedrock = registerVanillaCommands('bedrock');
const java = registerVanillaCommands('java');

/**
 * Runs a line through one edition's tree. A line that parsed and then failed, as `/kill` does on
 * a host with nobody to kill, returns nothing; a line that does not parse throws.
 */
const run = (
    line: string,
    overrides: TestCommandHostOverrides = {},
    dialect: SelectorDialect = 'bedrock'
): unknown[] => {
    try {
        return (dialect === 'bedrock' ? bedrock : java)
            .getDispatcher()
            .execute(line, createCommandSource({ host: testCommandHost(overrides), permissionLevel: 4, dialect }));
    } catch (error) {
        if (!(error instanceof CommandSyntaxException) || error.getInput() !== null) throw error;
        return [];
    }
};

const signature = (parameters: readonly { readonly name: string }[]): string =>
    parameters.map((parameter) => parameter.name).join(' ');

describe("Bedrock's tree from Bedrock's metadata", () => {
    it("sends a Bedrock client only overloads Mojang's metadata spells, as far as an executor runs them", () => {
        for (const name of bedrock.getNames()) {
            const published = bedrock.getPublishedOverloads(name);
            if (published === undefined) continue;
            const spelled = bedrockCommand(name)?.overloads.map((overload) => signature(overload.parameters)) ?? [];
            for (const overload of published) {
                const sent = signature(overload.parameters);
                expect(
                    spelled.some((full) => full === sent || full.startsWith(`${sent} `) || sent === ''),
                    `${name} ${sent}`
                ).toBe(true);
            }
        }
    });

    it('runs a form it sends with the executor it matches', () => {
        const alex = testEntity({ id: 'alex', name: 'Alex' });
        const shaken: string[] = [];
        const modes: string[] = [];
        const host = testCommandHost({
            entities: {
                select: () => [alex],
                setGameMode: (entity, mode) => {
                    modes.push(`${entity.name} ${mode}`);
                    return true;
                }
            },
            server: {
                shakeCamera: (players, shake) => {
                    shaken.push(...players.map((player) => `${player.name} ${shake.action}`));
                    return players.length;
                }
            }
        });
        const dispatcher = bedrock.getDispatcher();
        // Each of these once reached a hand-written node that runs nothing, and threw.
        expect(
            dispatcher.execute(
                'camerashake stop @s',
                createCommandSource({ host, permissionLevel: 4, dialect: 'bedrock' })
            )
        ).toEqual([1]);
        expect(
            dispatcher.execute(
                'gamemode creative',
                createCommandSource({ host, entity: alex, permissionLevel: 4, dialect: 'bedrock' })
            )
        ).toEqual([1]);
        expect(shaken).toEqual(['Alex stop']);
        expect(modes).toEqual(['Alex creative']);
    });

    it('fails a form it sends that no executor runs, so a command block does not count it', () => {
        const shaken: string[] = [];
        const host = testCommandHost({
            server: {
                shakeCamera: (players) => {
                    shaken.push(...players.map((player) => player.name));
                    return players.length;
                }
            }
        });
        const source = createCommandSource({ host, permissionLevel: 4, dialect: 'bedrock' });
        for (const line of ['camerashake stop', 'spawnpoint @s', 'playsound random.click']) {
            expect(() => bedrock.getDispatcher().execute(line, source), line).toThrow(CommandSyntaxException);
        }
        expect(shaken).toEqual([]);
    });

    it("keeps a hand-written argument's own suggestions on the argument it rebuilds", async () => {
        const host = testCommandHost({
            world: { locateNames: (kind) => (kind === 'structure' ? ['mypack:keep'] : []) }
        });
        const dispatcher = bedrock.getDispatcher();
        const source = createCommandSource({ host, permissionLevel: 4, dialect: 'bedrock' });

        const custom = await dispatcher.getCompletionSuggestions(dispatcher.parse('locate structure mypack', source));
        expect(custom.getList().map((suggestion) => suggestion.getText())).toEqual(['mypack:keep']);
    });

    it('teleports an entity to another entity, and the source to a position', () => {
        const moves: string[] = [];
        const alex = testEntity({ id: 'alex', name: 'Alex', position: { x: 5, y: 64, z: 5 } });
        const steve = testEntity({ id: 'steve', name: 'Steve', position: { x: 9, y: 64, z: 9 } });
        const overrides: TestCommandHostOverrides = {
            entities: {
                // `@s` is the victim and `@p` the destination, so a swap would move Alex to Steve.
                select: (selector) => [selector.base === '@s' ? steve : alex],
                teleport: (entity, position) => {
                    moves.push(`${entity.name} ${position.x}`);
                    return true;
                }
            }
        };
        run('teleport @s @p', overrides);
        expect(moves).toEqual(['Steve 5']);
    });

    it('teleports the source to the one entity a bare /teleport names', () => {
        const moves: string[] = [];
        const alex = testEntity({ id: 'alex', name: 'Alex', position: { x: 5, y: 64, z: 5 } });
        const steve = testEntity({ id: 'steve', name: 'Steve' });
        const host = testCommandHost({
            entities: {
                select: () => [alex],
                teleport: (entity, position) => {
                    moves.push(`${entity.name} ${position.x}`);
                    return true;
                }
            }
        });
        bedrock
            .getDispatcher()
            .execute(
                'teleport @p',
                createCommandSource({ host, entity: steve, permissionLevel: 4, dialect: 'bedrock' })
            );
        expect(moves).toEqual(['Steve 5']);
    });

    it("reads a number slot with Bedrock's parser before the hand-written one", () => {
        // Java's `timeArgument` reads `5s`; Bedrock's `INT` does not.
        expect(() => run('time add 5s')).toThrow(CommandSyntaxException);
        expect(() => run('time add 5')).not.toThrow();
    });

    it('needs every required parameter after an optional one', () => {
        expect(() => run('summon pig ~ ~ ~ facing')).toThrow(CommandSyntaxException);
    });

    it('caps the overloads a command publishes as it caps a flattened tree', () => {
        const { commands, notes } = flattenCommandTree(bedrock, { overloadLimit: 1 });
        expect(commands.find((command) => command.name === 'time')?.overloads).toHaveLength(1);
        expect(notes).toContainEqual(expect.objectContaining({ command: 'time', reason: 'overload-limit' }));
    });

    it('reads an argument only through the hand-written argument of its own name', () => {
        // `data` is not the hand-written `maxCount`.
        expect(() => run('clear @s stone 0')).toThrow(CommandSyntaxException);
    });

    it('keeps /execute, whose tree forks, as it is written', () => {
        expect(bedrock.getPublishedOverloads('execute')).toBeUndefined();
    });

    it('runs each value of a subcommand enum with the executor of its own keyword', () => {
        const calls: string[] = [];
        const record =
            (verb: string) =>
            (..._args: unknown[]): number => {
                calls.push(verb);
                return 1;
            };
        const overrides: TestCommandHostOverrides = {
            scoreboard: {
                listObjectives: () => ['points'],
                criterionOf: () => 'dummy',
                setScore: record('set'),
                addScore: record('add')
            }
        };
        run('scoreboard players set Steve points 5', overrides);
        run('scoreboard players add Steve points 5', overrides);
        expect(calls).toEqual(['set', 'add']);
    });

    it("reads a selector in Bedrock's grammar, and in Java's in Java's tree", () => {
        const seen: SelectorModel[] = [];
        const pig = testEntity({ id: 'pig', type: 'minecraft:pig', isPlayer: false });
        const select = (selector: SelectorModel) => {
            seen.push(selector);
            return [pig];
        };
        run('testfor @e[type=pig,c=1]', { entities: { select } });
        run('kill @e[type=pig,limit=1]', { entities: { select } }, 'java');
        expect(seen.map((selector) => [selector.dialect, selector.limit])).toEqual([
            ['bedrock', 1],
            ['java', 1]
        ]);
    });

    it('takes an enum value in any case a hand-written keyword spells it', () => {
        const rules: string[] = [];
        run('gamerule doDaylightCycle false', {
            world: {
                setGameRule: (rule) => {
                    rules.push(rule);
                    return true;
                }
            }
        });
        expect(rules).toHaveLength(1);
    });

    it("refuses a Java spelling Mojang's Bedrock metadata does not list", () => {
        expect(() => run('effect give @s speed')).toThrow(CommandSyntaxException);
        expect(() => run('effect give @s speed', {}, 'java')).not.toThrow();
    });

    it("keeps two overloads' same-named arguments of different types apart", () => {
        expect(() => run('fill 0 0 0 0 0 0 stone keep dirt')).toThrow(CommandSyntaxException);
        expect(() => run('fill 0 0 0 0 0 0 stone replace dirt')).not.toThrow();
    });
});
