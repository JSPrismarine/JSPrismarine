/**
 * Moving a player from one level to another
 * ([ADR 0029](../../../../docs/adr/0029-worlds-are-levels-the-server-manages.md)).
 *
 * Each level keeps the player's record for itself, so a player who changes levels leaves one
 * record behind and picks up another: their inventory, health, experience and game mode, and the
 * place they were in that level. A level they have never been in starts them fresh, at its spawn.
 * The client is told the new level's game rules, clock, weather, custom dimensions and
 * scoreboard, which belong to the level rather than to the player.
 */
import { Vector3 } from '@jsprismarine/math';
import { OVERWORLD_STEM_ID } from '@jsprismarine/worldgen';

import { showScoreboard } from '../command/host/scoreboard';
import type { WorldPlayerData } from '../config/JsonConfigTypes';
import { EYE_HEIGHT } from '../entity/playerEyes';
import { customDimensionData } from '../editions/bedrock/customDimensionData';
import type PlayerSession from '../player/PlayerSession';
import { keyOfPlayer } from '../playerIdentity';
import type Server from '../Server';
import { toNetworkGameRule } from './GameRuleManager';
import type { Level } from './Level';
import type { World } from './World';
import { lastPlayerRecord } from './PlayerRecords';
import { sharedParts, withSharedParts } from './playerDataGroups';
import { applyPlayerRecord, playerRecordOf, recordedPosition } from './playerRecord';
import type { MoveTarget } from './portal/DimensionTravel';
import { arrivalTarget, spawnTarget } from './portal/DimensionTravel';
import { requestedSpawnPosition } from './SpawnPlacement';

/**
 * How a player came to be in their level: `join` when they logged in there, `transfer` when a
 * move from another level brought them.
 */
export type LevelArrivalCause = 'join' | 'transfer';

/** A place in a level a move goes to, in place of the player's last one there or the spawn. */
export interface LevelPlace {
    /** Where the player's feet go. */
    readonly feet: { readonly x: number; readonly y: number; readonly z: number };
    /** The level's stem the place is in; the Overworld when left out. */
    readonly stem?: string;
    /** The way the player faces; as they faced before the move when left out. */
    readonly facing?: { readonly yaw: number; readonly pitch: number };
}

/** Where {@link transferToLevel} moves a player, when not to where they last were in the level. */
export interface LevelTransferOptions {
    /** Whether to send the player to the level's spawn even when they were there before. */
    readonly toSpawn?: boolean;
    /** The exact place to send the player to, which wins over `toSpawn`. */
    readonly place?: LevelPlace | undefined;
}

/**
 * The record a player starts a level with when they have never been in it: an empty inventory,
 * full health and hunger, no experience, no spawn point and the server's game mode.
 */
export const freshPlayerRecord = (gamemode: string): Partial<WorldPlayerData> => ({
    gamemode,
    inventory: { items: [], handSlot: 0, armor: [], offhand: [], enderChest: [] },
    health: 20,
    food: 20,
    saturation: 5,
    experience: { level: 0, progress: 0 },
    flying: false
});

/**
 * Tells a player's client the state that belongs to their new level: every game rule, the time
 * of day, the weather, the custom dimensions and the scoreboard's display slots.
 */
const sendLevelState = (session: PlayerSession, level: Level): void => {
    const rules = [...level.getGameRuleManager().getGameRules()].map(([name, [value, editable]]) =>
        toNetworkGameRule(name, value, editable)
    );
    const dimensions = customDimensionData(level);
    session.released(
        Promise.all([
            session.sendGameRules(rules),
            session.sendTime(level),
            // The client may hold any weather from the level it left.
            session.presenter.showWeather(undefined, level.getWeather().current()),
            ...(dimensions === undefined ? [] : [session.send(dimensions)]),
            showScoreboard(session, level.getScoreboard())
        ]).then(() => {})
    );
};

/**
 * Where a player moving to another level arrives, and the record they arrive with: their last
 * one there, or a fresh one, with the parts a group of levels shares carried from the player.
 */
const arrivalOf = async (
    server: Server,
    session: PlayerSession,
    level: Level,
    overworld: World,
    options: LevelTransferOptions
): Promise<{ readonly data: Partial<WorldPlayerData>; readonly target: MoveTarget }> => {
    const player = session.getPlayer();
    const facing = { yaw: player.yaw, pitch: player.pitch };
    const { place } = options;
    // Asked first, so a dimension the level lacks rejects the move before anything is read.
    const placeWorld = place === undefined ? undefined : await level.world(place.stem ?? OVERWORLD_STEM_ID);
    const defaultGamemode = server.getConfig().getGamemode();
    const record = await lastPlayerRecord(player, overworld, level);
    // A record with no position is the one a level answers for a player it has never seen.
    const fresh = record.data.position === undefined;
    // The parts a group of levels shares come along from the player as they are now.
    const from = session.getWorld();
    const carried = playerRecordOf(player, { key: keyOfPlayer(player), server }, from.getDimension());
    const parts = sharedParts(server.getConfig().getPlayerDataGroups(), from.getLevel().name, level.name);
    const data = withSharedParts(carried, fresh ? freshPlayerRecord(defaultGamemode) : record.data, parts);
    if (place !== undefined && placeWorld !== undefined) {
        const { x, y, z } = place.feet;
        const target = arrivalTarget({
            ...(place.facing ?? facing),
            world: placeWorld,
            position: new Vector3(x, y, z)
        });
        return { data, target };
    }
    const recorded = options.toSpawn === true ? undefined : recordedPosition(data);
    // The world the arrival's dimension names, the record's or the shared one, or the Overworld.
    const arrival =
        data.dimension !== undefined && level.getStems().has(data.dimension)
            ? await level.world(data.dimension)
            : overworld;
    const target: MoveTarget =
        recorded === undefined
            ? spawnTarget(overworld, facing)
            : {
                  ready: () => ({
                      world: arrival,
                      position: new Vector3(recorded.x, recorded.y - EYE_HEIGHT, recorded.z),
                      yaw: recorded.yaw,
                      pitch: recorded.pitch
                  }),
                  prepare: async () => {}
              };

    return { data, target };
};

/**
 * Moves a player to another level: to the place they last were there, or to its spawn when they
 * have never been in it or `toSpawn` asks for it. Between two levels of a `player-data-groups`
 * group, the parts the group shares come along from the player as they are, the position too
 * when it is shared. Their record in the level they leave is saved
 * as they leave, and their record in the level they arrive in, or a fresh one, is put on them as
 * they arrive. A move within the player's own level goes to its spawn, or to `place`, and leaves
 * everything they carry alone.
 *
 * @param server - The server.
 * @param session - The player.
 * @param level - The level to move them to.
 * @param options - `toSpawn` sends them to the level's spawn even when they were there before,
 *   and `place` to an exact place in it.
 * @returns Whether the move landed.
 * @throws UnknownLevelDimension for a `place` in a dimension the level lacks.
 */
export const transferToLevel = async (
    server: Server,
    session: PlayerSession,
    level: Level,
    options: LevelTransferOptions = {}
): Promise<boolean> => {
    const overworld = level.loadedWorld(OVERWORLD_STEM_ID);
    if (overworld === undefined) return false;
    const player = session.getPlayer();
    const travel = server.getDimensionTravel();
    const { place } = options;
    if (place !== undefined && session.getWorld() === level.readyWorld(place.stem ?? OVERWORLD_STEM_ID)) {
        // Already in the dimension, where a `ChangeDimension` would never close its loading screen.
        const { x, y, z } = place.feet;
        await session.setPlayerPosition(
            {
                position: new Vector3(x, y + EYE_HEIGHT, z),
                ...(place.facing === undefined ? {} : { ...place.facing, headYaw: place.facing.yaw }),
                type: 'teleport'
            },
            true
        );
        return true;
    }
    // Already in this level's Overworld: go to its spawn without a dimension change. Sending a
    // `ChangeDimension` into the dimension the client is already in never closes its loading
    // screen, so teleport to the spawn instead. A player in another dimension of this level, or
    // in another level, still goes through `changeWorld` below.
    if (place === undefined && session.getWorld() === overworld) {
        const spawn = overworld.getKnownSpawnPosition();
        if (spawn === null) return false;
        const feet = requestedSpawnPosition(spawn);
        await session.setPlayerPosition(
            { position: new Vector3(feet.getX(), feet.getY() + EYE_HEIGHT, feet.getZ()), type: 'teleport' },
            true
        );
        const entry = server.getWorldManager().getEntryLevel();
        await server
            .getWorldManager()
            .getPlayerLevels()
            .set(keyOfPlayer(player), level === entry ? undefined : level.id);
        return true;
    }

    if (session.getWorld().getLevel() === level) {
        // Another dimension of the level the player is in: they keep what they carry, as through a
        // portal. Their record here is older than they are, so nothing of it is read.
        const facing = { yaw: player.yaw, pitch: player.pitch };
        const target =
            place === undefined
                ? spawnTarget(overworld, facing)
                : arrivalTarget({
                      ...(place.facing ?? facing),
                      world: await level.world(place.stem ?? OVERWORLD_STEM_ID),
                      position: new Vector3(place.feet.x, place.feet.y, place.feet.z)
                  });
        // Another move may take them to another level first. This one then has no record to put on
        // them, so it is dropped rather than carried out with what they hold there.
        return travel.moveTo(session, {
            prepare: () => target.prepare(),
            ready: () => (session.getWorld().getLevel() === level ? target.ready() : undefined)
        });
    }

    const defaultGamemode = server.getConfig().getGamemode();
    // Read before the move is filed, outside every tick; counted as the move's preparation.
    const { data, target } = await travel.track(arrivalOf(server, session, level, overworld, options));
    const landed = await travel.moveTo(session, target, () => {
        // After the change, so the record of the level left was written from the player as they
        // were there, and the viewers of that level never see the new one's inventory.
        applyPlayerRecord(player, data, defaultGamemode, server.getContent());
        session.released(
            Promise.all([
                session.sendInventory(),
                session.sendAttributes(),
                session.sendGamemode(),
                session.sendAbilities()
            ]).then(() => {})
        );
        sendLevelState(session, level);
    });
    if (landed) {
        const entry = server.getWorldManager().getEntryLevel();
        await server
            .getWorldManager()
            .getPlayerLevels()
            .set(keyOfPlayer(player), level === entry ? undefined : level.id);
    }
    return landed;
};
