import { describe, expect, it } from 'vitest';

import type { LevelRef } from './worlds.ts';
import {
    arrivalGameMode,
    configFile,
    CONFIG_SCHEMA_VERSION,
    DEFAULT_WORLD,
    displayName,
    entryRefusal,
    gameModeToRemember,
    judgeHurt,
    migrateConfig,
    modify,
    readConfig,
    worldRules
} from './worlds.ts';

const SKY = 'sky';
const LOBBY = 'lobby';

describe('the Multiverse config', () => {
    it('leaves out each world and field of the wrong shape and names it, keeping the rest', () => {
        const config = readConfig({
            worlds: {
                [SKY]: { gamemode: 'hardcore', alias: 'Sky', playerLimit: -1, respawnWorld: LOBBY },
                overworld: {},
                [LOBBY]: 'yes'
            }
        });

        expect([...config.worlds]).toEqual([
            [SKY, { ...DEFAULT_WORLD, alias: 'Sky', respawnWorld: LOBBY }],
            ['overworld', DEFAULT_WORLD]
        ]);
        expect(config.problems).toEqual([
            `\`worlds.${SKY}.gamemode\` is not one of survival, creative, adventure, spectator`,
            `\`worlds.${SKY}.playerLimit\` is not a whole number, 0 or more`,
            `\`worlds.${LOBBY}\` is not an object`
        ]);
    });

    it('gives a level the file has no rules for the defaults, and shows its alias in place of its name', () => {
        const config = readConfig({ worlds: { [SKY]: { alias: 'Skylands' } } });

        expect(worldRules(config, { id: LOBBY, name: 'lobby' })).toEqual(DEFAULT_WORLD);
        expect(displayName(config, { id: SKY, name: 'sky' })).toBe('Skylands');
        expect(displayName(config, { id: LOBBY, name: 'lobby' })).toBe('lobby');
    });

    it('writes the worlds back in order without their defaults, keeping what else the file holds', () => {
        const config = readConfig({ note: 'keep', worlds: { [SKY]: { hidden: true }, [LOBBY]: {} } });
        const worlds = new Map(config.worlds).set(SKY, {
            ...DEFAULT_WORLD,
            hidden: true,
            pvp: false,
            respawnWorld: LOBBY
        });

        expect(configFile({ note: 'keep' }, worlds)).toEqual({
            note: 'keep',
            schemaVersion: 1,
            worlds: { [SKY]: { hidden: true, pvp: false, respawnWorld: LOBBY }, [LOBBY]: {} }
        });
        expect(readConfig(configFile(undefined, worlds)).worlds).toEqual(worlds);
    });
});

describe('upgrading an older config to level names', () => {
    const levelOf = (id: string, name: string): LevelRef => ({ id, name });
    const levels: readonly LevelRef[] = [
        levelOf('6f1c9d2a-3b4e-4f5a-8b6c-7d8e9f0a1b2c', SKY),
        levelOf('0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', LOBBY)
    ];
    const nameOf = (uuid: string): string | undefined => levels.find((level) => level.id === uuid)?.name;

    it('keys worlds and respawnWorld by level name, marks the version, and writes nothing back when already current', () => {
        const before = {
            worlds: {
                [levels[0].id]: { gamemode: 'creative', alias: 'Sky' },
                [levels[1].id]: { hidden: true, respawnWorld: levels[0].id }
            }
        };
        const { value, changed, problems } = migrateConfig(before, nameOf);

        expect(changed).toBe(true);
        expect(problems).toEqual([]);
        expect(value).toEqual({
            schemaVersion: CONFIG_SCHEMA_VERSION,
            worlds: {
                [SKY]: { gamemode: 'creative', alias: 'Sky' },
                [LOBBY]: { hidden: true, respawnWorld: SKY }
            }
        });
        expect(readConfig(value).worlds.get(SKY)).toEqual({
            ...DEFAULT_WORLD,
            gamemode: 'creative',
            alias: 'Sky'
        });

        // A second run changes nothing.
        const again = migrateConfig(value, nameOf);
        expect(again.changed).toBe(false);
        expect(again.value).toBe(value);
    });

    it('leaves out a world whose UUID names no level, and names it', () => {
        const { value, changed, problems } = migrateConfig(
            { worlds: { '00000000-0000-0000-0000-000000000000': { gamemode: 'creative' } } },
            nameOf
        );

        expect(changed).toBe(true);
        expect([...readConfig(value).worlds]).toEqual([]);
        expect(problems).toEqual([
            '`worlds.00000000-0000-0000-0000-000000000000` names no level; its rules are left out'
        ]);
    });

    it('leaves a file at the current version alone', () => {
        const current = {
            schemaVersion: CONFIG_SCHEMA_VERSION,
            worlds: { [SKY]: { alias: 'Skylands' } }
        };
        const again = migrateConfig(current, nameOf);

        expect(again.changed).toBe(false);
        expect(again.value).toBe(current);
    });

    it('normalizes uppercase UUID keys and respawnWorld to level names', () => {
        const { value, changed, problems } = migrateConfig(
            {
                worlds: {
                    [levels[0].id.toUpperCase()]: {
                        alias: 'Sky',
                        respawnWorld: levels[1].id.toUpperCase()
                    }
                }
            },
            nameOf
        );

        expect(changed).toBe(true);
        expect(problems).toEqual([]);
        expect(readConfig(value).worlds.get(SKY)).toEqual({
            ...DEFAULT_WORLD,
            alias: 'Sky',
            respawnWorld: LOBBY
        });
    });

    it('keeps the first world when two legacy keys resolve to the same level name, and reports the rest', () => {
        const { value, changed, problems } = migrateConfig(
            {
                worlds: {
                    [levels[0].id]: { alias: 'First' },
                    [SKY]: { alias: 'Second' }
                }
            },
            nameOf
        );

        expect(changed).toBe(true);
        expect([...readConfig(value).worlds]).toEqual([[SKY, { ...DEFAULT_WORLD, alias: 'First' }]]);
        expect(problems).toEqual([
            `\`worlds.${SKY}\` and an earlier world both name the level ${SKY}; the first one's rules are kept`
        ]);
    });
});

describe("a player's game mode in a world", () => {
    const creative = { ...DEFAULT_WORLD, gamemode: 'creative' } as const;

    it("is the remembered one, or the world's when nothing it knows is remembered", () => {
        expect(arrivalGameMode(creative, 'spectator')).toBe('spectator');
        expect(arrivalGameMode(creative, undefined)).toBe('creative');
        expect(arrivalGameMode(creative, 'hardcore')).toBe('creative');
    });

    it('is left alone in a world that sets none', () => {
        expect(arrivalGameMode(DEFAULT_WORLD, 'spectator')).toBeUndefined();
        expect(gameModeToRemember(DEFAULT_WORLD, 'Spectator')).toBeUndefined();
    });

    it("is remembered when it differs from the world's, and forgotten when it is the world's again", () => {
        expect(gameModeToRemember(creative, 'Survival')).toBe('survival');
        expect(gameModeToRemember(creative, 'Creative')).toBeUndefined();
    });
});

describe('/mv modify', () => {
    const levels: readonly LevelRef[] = [
        { id: '6f1c9d2a-3b4e-4f5a-8b6c-7d8e9f0a1b2c', name: 'sky' },
        { id: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', name: 'lobby' }
    ];
    const levelNamed = (name: string) => levels.find((level) => level.name === name || level.id === name);
    const set = (property: string, value: string) => {
        const result = modify(DEFAULT_WORLD, property, value, levelNamed);
        return result.ok ? result.world : result.reason;
    };

    it('sets and clears each property', () => {
        expect(set('Alias', 'Skylands')).toEqual({ ...DEFAULT_WORLD, alias: 'Skylands' });
        expect(set('gamemode', 'Creative')).toEqual({ ...DEFAULT_WORLD, gamemode: 'creative' });
        expect(set('hidden', 'true')).toEqual({ ...DEFAULT_WORLD, hidden: true });
        expect(set('playerlimit', '12')).toEqual({ ...DEFAULT_WORLD, playerLimit: 12 });
        expect(set('alias', 'none')).toEqual(DEFAULT_WORLD);
    });

    it('keeps the respawn world by its name, so renaming the level keeps the rule', () => {
        expect(set('respawnworld', 'lobby')).toEqual({ ...DEFAULT_WORLD, respawnWorld: 'lobby' });
        expect(set('respawnworld', 'nowhere')).toBe('There is no world nowhere. /mv list shows the worlds.');
    });

    it('refuses a value a property does not take, and a property there is not', () => {
        expect(set('playerlimit', '1.5')).toBe('playerlimit takes a whole number of players, or none.');
        expect(set('pvp', 'off')).toBe('pvp takes true or false.');
        expect(set('keepinventory', 'false')).toMatch(/^There is no property keepinventory\./);
    });
});

describe("a world's damage rules", () => {
    const blow = { cause: 'entityAttack', onPlayer: true, byOtherPlayer: true };
    const safe = { ...DEFAULT_WORLD, damage: false };
    const peaceful = { ...DEFAULT_WORLD, pvp: false };

    it('lets every blow land by default', () => {
        expect(judgeHurt(DEFAULT_WORLD, blow)).toBe('allow');
    });

    it('cancels only the blows between players with PvP off', () => {
        expect(judgeHurt(peaceful, blow)).toBe('cancel');
        expect(judgeHurt(peaceful, { ...blow, cause: 'projectile' })).toBe('cancel');
        expect(judgeHurt(peaceful, { ...blow, byOtherPlayer: false })).toBe('allow');
        expect(judgeHurt(peaceful, { ...blow, onPlayer: false })).toBe('allow');
    });

    it('cancels every blow with damage off, but for /kill and the void under a mob', () => {
        expect(judgeHurt(safe, { ...blow, cause: 'fall' })).toBe('cancel');
        expect(judgeHurt(safe, { cause: 'fire', onPlayer: false, byOtherPlayer: false })).toBe('cancel');
        expect(judgeHurt(safe, { ...blow, cause: 'selfDestruct' })).toBe('allow');
        expect(judgeHurt(safe, { cause: 'void', onPlayer: true, byOtherPlayer: false })).toBe('rescue');
        expect(judgeHurt(safe, { cause: 'void', onPlayer: false, byOtherPlayer: false })).toBe('allow');
    });
});

describe('who may enter a world', () => {
    const level = { id: SKY, name: 'sky' };

    it('keeps players out of a hidden and a full world, and lets operators in', () => {
        const hidden = readConfig({ worlds: { [SKY]: { hidden: true } } });
        const full = readConfig({ worlds: { [SKY]: { alias: 'Sky', playerLimit: 2 } } });

        expect(entryRefusal(hidden, level, { operator: false, players: 0 })).toMatch('no world sky');
        expect(entryRefusal(full, level, { operator: false, players: 2 })).toBe('Sky is full: 2 players.');
        expect(entryRefusal(full, level, { operator: false, players: 1 })).toBeUndefined();
        expect(entryRefusal(hidden, level, { operator: true, players: 0 })).toBeUndefined();
    });
});
