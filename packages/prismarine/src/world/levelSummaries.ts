/**
 * The server's levels as the script API's `levels` and the management protocol list them: what
 * each is called, whether it is attached, whether players join in it, and who is in it.
 */
import type PlayerSession from '../player/PlayerSession';
import type Server from '../Server';
import { SeedGenerator } from '../utils/Seed';
import type { Level } from './Level';
import type { RegisteredLevel } from './LevelRegistry';
import { DEFAULT_CREATED_PRESET } from './LevelRegistry';

/** The part of the server the summaries read. */
export type LevelSummaryServer = Pick<Server, 'getSessionManager' | 'getWorldManager'>;

/** One level, attached or recorded in `levels.json`. */
export interface LevelSummary {
    readonly id: string;
    readonly name: string;
    readonly attached: boolean;
    /** Whether players join the server in it. */
    readonly entry: boolean;
    /** The players in it. */
    readonly sessions: readonly PlayerSession[];
}

/** An attached level's summary. */
export const attachedSummary = (server: LevelSummaryServer, level: Level): LevelSummary => ({
    id: level.id,
    name: level.name,
    attached: true,
    entry: level === server.getWorldManager().getEntryLevel(),
    sessions: server
        .getSessionManager()
        .getSessions()
        .filter((session) => session.getWorld().getLevel() === level)
});

/** The summary of a level `levels.json` records, which is not attached and has nobody in it. */
export const recordedSummary = (record: RegisteredLevel): LevelSummary => ({
    id: record.id,
    name: record.name,
    attached: false,
    entry: false,
    sessions: []
});

/** Every level: the attached ones, then the ones `levels.json` records as detached. */
export const levelSummaries = (server: LevelSummaryServer): LevelSummary[] => {
    const manager = server.getWorldManager();
    const attached = manager.getLevels();
    const ids = new Set(attached.map(({ id }) => id));
    return [
        ...attached.map((level) => attachedSummary(server, level)),
        ...manager
            .getRegisteredLevels()
            .filter((record) => !ids.has(record.id))
            .map(recordedSummary)
    ];
};

/**
 * Creates a level while the server runs, as `WorldManager.createLevel` does, with the defaults a
 * script or a management client gets when it leaves them out.
 *
 * @param preset - The world preset; `minecraft:normal` when absent.
 * @param seed - The seed, written as a config's `seed` is; a random one when absent.
 * @returns The level, attached.
 */
export const createLevelWithDefaults = (
    server: LevelSummaryServer,
    name: string,
    preset?: string,
    seed?: string
): Promise<Level> =>
    server.getWorldManager().createLevel(name, {
        preset: preset ?? DEFAULT_CREATED_PRESET,
        seed: seed ?? SeedGenerator().toString()
    });
