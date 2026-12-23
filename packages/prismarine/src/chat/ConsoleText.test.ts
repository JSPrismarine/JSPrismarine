import { JAVA_PREVIEW_RELEASE, NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { describe, expect, it } from 'vitest';
import type { CommandExecutor } from '../command/CommandExecutor';
import { DamageCause } from '../entity/DamageCause';
import { DamageSource } from '../entity/DamageSource';
import { deathMessage } from '../entity/DeathMessages';
import type { StoreActor } from '../entity/data/storeActors';
import { stub } from '../testing/stub.test.helper';
import { Chat, ChatType } from './Chat';
import { consoleComponentOf, consoleTextOf, translateForConsole } from './ConsoleText';

const sender = stub<CommandExecutor>({});

const translation = (message: string, parameters: string[]) =>
    new Chat({ sender, message, parameters, needsTranslation: true, type: ChatType.TRANSLATION });

const entity = (name: string, type: string) => stub<StoreActor>({ getName: () => name, getType: () => type });

describe('ConsoleText', () => {
    describe('translateForConsole', () => {
        it('renders the join message as English', () => {
            expect(translateForConsole('%multiplayer.player.joined', ['filfat'])).toBe('filfat joined the game');
        });

        it('renders the leave message as English', () => {
            expect(translateForConsole('%multiplayer.player.left', ['filfat'])).toBe('filfat left the game');
        });

        it('fills positional placeholders in order', () => {
            expect(translateForConsole('%death.attack.player', ['Steve', 'Alex'])).toBe('Steve was slain by Alex');
        });

        it('accepts a key without the leading percent', () => {
            expect(translateForConsole('multiplayer.player.joined', ['filfat'])).toBe('filfat joined the game');
        });

        it('shows the key and its parameters when there is no template', () => {
            expect(translateForConsole('%foo.bar', ['a', 'b'])).toBe('foo.bar [a, b]');
        });

        it('shows a bare unknown key when it has no parameters', () => {
            expect(translateForConsole('%foo.bar', [])).toBe('foo.bar');
        });

        it.runIf(JAVA_PREVIEW_RELEASE !== undefined && JAVA_PREVIEW_RELEASE !== NEWEST_JAVA_RELEASE)(
            "fills a key only the preview has from the preview's English",
            () => {
                const key = '%multiplayer.disconnect.rejected';
                const preview = JAVA_PREVIEW_RELEASE!.tables.ENGLISH;

                expect(translateForConsole(key, [])).toBe('multiplayer.disconnect.rejected');
                const english = Object.entries(preview).find(([entry]) => entry === 'multiplayer.disconnect.rejected');
                expect(english).toBeDefined();
                expect(translateForConsole(key, [], preview)).toBe(english?.[1]);
                expect(translateForConsole('%multiplayer.player.joined', ['filfat'], preview)).toBe(
                    'filfat joined the game'
                );
            }
        );
    });

    describe('consoleTextOf', () => {
        it('translates a translation chat', () => {
            expect(consoleTextOf(translation('%multiplayer.player.joined', ['filfat']))).toBe('filfat joined the game');
        });

        it('passes a plain chat through unchanged, color codes included', () => {
            const chat = new Chat({ sender, message: '§a<filfat>§r hello %s', parameters: ['ignored'] });

            expect(consoleTextOf(chat)).toBe('§a<filfat>§r hello %s');
        });

        it("puts the author in front of a player's chat, as the client does", () => {
            const player = stub<CommandExecutor>({ getName: () => 'filfat' });
            const chat = new Chat({ sender: player, message: 'hello', type: ChatType.CHAT });

            expect(consoleTextOf(chat)).toBe('<filfat> hello');
        });

        it('has English for every death message the server can send', () => {
            const victim = entity('Steve', 'minecraft:player');
            const killers = [null, entity('Alex', 'minecraft:player'), entity('', 'minecraft:zombie')];

            for (const cause of Object.values(DamageCause)) {
                for (const attacker of killers) {
                    const { key, parameters } = deathMessage(victim, new DamageSource({ cause, attacker }));
                    const text = consoleTextOf(translation(key, parameters));

                    expect(text, `${cause} by ${attacker?.getType() ?? 'nobody'}`).not.toMatch(/^death\./);
                    expect(text).toContain('Steve');
                }
            }
        });

        it('names the mob that did the killing', () => {
            const { key, parameters } = deathMessage(
                entity('Steve', 'minecraft:player'),
                DamageSource.entity(entity('', 'minecraft:zombie_villager'))
            );

            expect(consoleTextOf(translation(key, parameters))).toBe('Steve was slain by Zombie Villager');
        });

        it('uses a custom damage death-message key with victim and attacker parameters', () => {
            const { key, parameters } = deathMessage(
                entity('Steve', 'minecraft:player'),
                new DamageSource({
                    cause: DamageCause.Attack,
                    attacker: entity('', 'minecraft:magma_cube'),
                    deathMessageOverride: 'death.attack.area'
                })
            );

            expect({ key, parameters }).toEqual({
                key: '%death.attack.area',
                parameters: ['Steve', 'Magma Cube']
            });
        });

        it('renders a rich component on the console with § codes', () => {
            const chat = new Chat({
                sender,
                type: ChatType.RAW,
                message: 'fallback',
                component: { text: 'hello', color: 'green', extra: [{ text: ' world', bold: true }] }
            });
            expect(consoleTextOf(chat)).toBe('§ahello§a§l world');
        });

        it('renders a translated component with its parameters on the console', () => {
            const chat = new Chat({
                sender,
                type: ChatType.TRANSLATION,
                message: '%multiplayer.player.joined',
                parameters: ['filfat'],
                needsTranslation: true,
                component: { translate: 'multiplayer.player.joined', with: ['filfat'] }
            });
            expect(consoleTextOf(chat)).toBe('filfat joined the game');
        });

        it('renders a translated component in a player chat line', () => {
            const namedSender = stub<CommandExecutor>({ getName: () => 'filfat' });
            const chat = new Chat({
                sender: namedSender,
                type: ChatType.CHAT,
                message: 'fallback',
                component: { translate: 'multiplayer.player.joined', with: ['filfat'] }
            });
            expect(consoleTextOf(chat)).toBe('<filfat> filfat joined the game');
        });

        it('renders nested translated component arguments on the console', () => {
            const chat = new Chat({
                sender,
                type: ChatType.RAW,
                message: 'fallback',
                component: {
                    translate: 'multiplayer.player.joined',
                    with: [{ translate: 'multiplayer.player.left', with: ['Bob'] }]
                }
            });
            expect(consoleTextOf(chat)).toBe('Bob left the game joined the game');
        });

        it('uses a translation fallback when the key is unknown', () => {
            const chat = new Chat({
                sender,
                type: ChatType.RAW,
                message: 'fallback',
                component: {
                    translate: 'addon.notice',
                    fallback: 'Saved %s',
                    with: ['world']
                }
            });
            expect(consoleTextOf(chat)).toBe('Saved world');
        });

        it('keeps clicks on a resolved component and names the player in chat', () => {
            const namedSender = stub<CommandExecutor>({ getName: () => 'filfat' });
            const chat = new Chat({
                sender: namedSender,
                type: ChatType.CHAT,
                message: 'fallback',
                component: {
                    text: 'hello',
                    click_event: { action: 'suggest_command', command: '/tell filfat ' }
                }
            });
            expect(consoleComponentOf(chat)).toEqual({
                text: '<filfat> ',
                extra: [
                    {
                        text: 'hello',
                        click_event: { action: 'suggest_command', command: '/tell filfat ' }
                    }
                ]
            });
        });

        it('translates a nested component inside a show_entity hover on the console', () => {
            const namedSender = stub<CommandExecutor>({ getName: () => 'filfat' });
            const chat = new Chat({
                sender: namedSender,
                type: ChatType.CHAT,
                message: 'fallback',
                component: {
                    text: 'hello',
                    hover_event: {
                        action: 'show_entity',
                        value: {
                            type: 'minecraft:player',
                            id: '01234567-89ab-cdef-0123-456789abcdef',
                            name: { translate: 'multiplayer.player.joined', with: ['Bob'] }
                        }
                    }
                }
            });
            expect(consoleComponentOf(chat)).toEqual({
                text: '<filfat> ',
                extra: [
                    {
                        text: 'hello',
                        hover_event: {
                            action: 'show_entity',
                            value: {
                                type: 'minecraft:player',
                                id: '01234567-89ab-cdef-0123-456789abcdef',
                                name: { text: 'Bob joined the game' }
                            }
                        }
                    }
                ]
            });
        });
    });
});
