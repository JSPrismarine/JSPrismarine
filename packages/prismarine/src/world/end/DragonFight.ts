/**
 * The End's dragon fight, Java's `EnderDragonFight` over the data-driven runtime.
 *
 * One of these lives on the End world and is ticked by it. It owns the persistent fight state
 * (whether the dragon is alive, where the exit portal stands, which gateways remain), spawns
 * the dragon when one should exist, runs the boss bar for the players in the arena, and takes
 * the dragon's death: the exit portal opens, the egg lands on a world's first kill, a gateway
 * is spent and the experience is paid. Four crystals can start the pillar-reset sequence that
 * summons the dragon again.
 */
import type { BlockPosition } from '@jsprismarine/blocks';
import type { EntityPosition } from '@jsprismarine/entities';
import { dragonPhaseState } from '@jsprismarine/entity-goals/goals/dragonPhases';
import { blockState, endGateway, endPodium, endSpike, endSpikesForSeed, shuffledCopy } from '@jsprismarine/features';
import type { EndSpike } from '@jsprismarine/features';
import { Vector3 } from '@jsprismarine/math';
import { LegacyRandomSource } from '@jsprismarine/worldgen';

import type { DataEntity } from '../../entity/data/DataEntity';
import { explode } from '../../entity/Explosion';
import { BossBar } from '../../player/BossBar';
import { chunksOfBlockBox } from '../ChunkTickets';
import type { ChunkCoordinate } from '../ChunkTickets';
import type { World } from '../World';
import type { DragonFightState, DragonRespawnStage } from '../WorldPersistence';
import { fightFeatureWorld } from './worldFeatureAdapter';

export type { DragonFightState } from '../WorldPersistence';

/** The dragon spawns and respawn-crystal beams aim here, Java's `DRAGON_SPAWN_Y` over (0, 0). */
const DRAGON_SPAWN = { x: 0, y: 128, z: 0 } as const;

/** How far from (0, 128, 0) a player still counts as in the arena, Java's `validPlayer` range. */
const ARENA_RADIUS = 192;

/**
 * Whether a player standing here sees the dragon's bar, Java's `EnderDragonFight.validPlayer`:
 * within 192 blocks of (0, 128, 0), the distance measured in three dimensions.
 *
 * @javaSee EnderDragonFight.validPlayer
 */
export const isInDragonArena = (position: { readonly x: number; readonly y: number; readonly z: number }): boolean => {
    const dx = position.x - DRAGON_SPAWN.x;
    const dy = position.y - DRAGON_SPAWN.y;
    const dz = position.z - DRAGON_SPAWN.z;
    return dx * dx + dy * dy + dz * dz <= ARENA_RADIUS * ARENA_RADIUS;
};

/** How often the fight re-checks who is in the arena, Java's `TIME_BETWEEN_PLAYER_SCANS`. */
const PLAYER_SCAN_INTERVAL = 20;

/** How long a missing dragon stays missing before one is spawned, Java's `MAX_TICKS_BEFORE_DRAGON_RESPAWN`. */
const DRAGON_RESPAWN_CHECK_TICKS = 1200;

/** How many gateway positions ring the island, Java's `GATEWAY_COUNT`. */
const GATEWAY_COUNT = 20;

/** How far out the gateway ring sits, Java's `GATEWAY_DISTANCE`. */
const GATEWAY_DISTANCE = 96;

/** The y every gateway stands at, Java's `spawnNewGateway`. */
const GATEWAY_Y = 75;

/** A twentieth of the circle, the angle step in Java's `spawnNewGateway`. */
const GATEWAY_ANGLE_STEP = 0.15707963267948966;

/**
 * Experience for a world's first dragon kill, Java's `EnderDragon.tickDeath`.
 *
 * @javaSource EnderDragon.tickDeath
 */
const FIRST_KILL_EXPERIENCE = 12000;

/** Experience for every kill after the first. */
const REPEAT_KILL_EXPERIENCE = 500;

/** The dragon heals one point this often from the crystal it holds, Java's `checkCrystals` cadence. */
const CRYSTAL_HEAL_INTERVAL = 10;

/** How far past the dragon's box a crystal may stand to heal it, Java's `inflate(32.0)` search. */
const CRYSTAL_HEAL_REACH = 32;

/** How far a crystal's breaker may stand from it, Java's `CRYSTAL_DESTROY_TARGETING` range. */
const CRYSTAL_BREAKER_REACH = 64;

/**
 * The four cells a respawn crystal must touch, two blocks out from the exit portal's center and
 * one up, over the portal's end portal ring. A crystal placed on the bedrock rim three blocks out
 * stands half a block into one of them, since it is two blocks wide.
 *
 * @param origin - The exit portal's center, the podium's rim level.
 * @javaSee EnderDragonFight.tryRespawn
 */
export const respawnCrystalCells = (origin: BlockPosition): BlockPosition[] =>
    [
        { x: 2, z: 0 },
        { x: -2, z: 0 },
        { x: 0, z: 2 },
        { x: 0, z: -2 }
    ].map(({ x, z }) => ({ x: origin.x + x, y: origin.y + 1, z: origin.z + z }));

/**
 * Whether an entity's box overlaps a block cell, as Java's `getEntitiesOfClass` over
 * `new AABB(pos)` finds it. A box that only touches the cell's face does not count.
 *
 * @param feet - The entity's feet, the bottom center of its box.
 */
export const boxOverlapsCell = (
    feet: EntityPosition,
    box: { readonly width: number; readonly height: number },
    cell: BlockPosition
): boolean => {
    const half = box.width / 2;
    return (
        feet.x - half < cell.x + 1 &&
        feet.x + half > cell.x &&
        feet.y < cell.y + 1 &&
        feet.y + box.height > cell.y &&
        feet.z - half < cell.z + 1 &&
        feet.z + half > cell.z
    );
};

/** How many crystals start a respawn, one per side of the exit portal. */
const RESPAWN_CRYSTAL_COUNT = 4;

/** How much a crystal's breaking hurts the dragon it was healing, Java's `onCrystalDestroyed`. */
const CRYSTAL_DESTROYED_DAMAGE = 10;

/** Java waits 100 ticks before the pillars start moving. */
const RESPAWN_PREPARE_TICKS = 100;
/** Each pillar takes 40 ticks to reset, Java's `SPIKE_TICKS`. */
const RESPAWN_PILLAR_TICKS = 40;
/** Java waits 100 ticks while the dragon is summoned. */
const RESPAWN_SUMMON_TICKS = 100;
/** The summoning ticks from which the dragon growls on every tick until it spawns. */
const RESPAWN_SUMMON_GROWL_FROM = 80;
/** How far above and below the pillar's top a reset clears, Java's box of `getHeight()` ± 10. */
const PILLAR_RESET_REACH = 10;
/**
 * The growl Java's level event 3001 plays: the dragon's growl at volume 64 and a pitch from 0.8
 * to 1.1, which a Java client picks and a named sound carries for both editions.
 */
const DRAGON_GROWL = 'minecraft:entity.ender_dragon.growl';
const DRAGON_GROWL_VOLUME = 64;
/**
 * How far from (0, 128, 0) a player is sent the growl: `ServerLevel.levelEvent` broadcasts to
 * the players within 64 blocks, which reaches the exit portal from the arena's center.
 * @javaSee ServerLevel.levelEvent(Lnet/minecraft/world/entity/Entity;ILnet/minecraft/core/BlockPos;I)V
 */
const LEVEL_EVENT_RADIUS = 64;

const DRAGON_IDENTIFIER = 'minecraft:ender_dragon';
const CRYSTAL_IDENTIFIER = 'minecraft:ender_crystal';

/** The chunks a pillar reset clears and rebuilds, ten blocks around the pillar's center. */
const spikeChunks = (spike: EndSpike): ChunkCoordinate[] =>
    chunksOfBlockBox(spike.centerX - 10, spike.centerZ - 10, spike.centerX + 10, spike.centerZ + 10);

/** The four chunks the podium search and placement span, around (0, 0). */
const ARENA_CHUNKS: readonly ChunkCoordinate[] = chunksOfBlockBox(-8, -8, 8, 8);

/** The ticket the fight takes on {@link ARENA_CHUNKS} while it waits to scan or resume a respawn. */
const ARENA_TICKET = 'dragon-fight:arena';
/** The ticket on the chunks a dead dragon's consequences write: the podium, the egg and the gateway. */
const DEATH_TICKET = 'dragon-fight:death';
/** The ticket on the chunks of the pillar the respawn sequence resets next. */
const PILLAR_TICKET = 'dragon-fight:pillar';

/** A fight no save has seen yet: everything at Java's codec defaults, waiting for the scan. */
const freshState = (): DragonFightState => ({
    dragonKilled: false,
    previouslyKilled: false,
    needsStateScanning: true,
    gateways: [],
    respawnTime: 0,
    respawnCrystalIds: []
});

/** What a dragon's death leaves the fight to act on once its chunks are loaded. */
interface DragonDeath {
    readonly persistentIdentity: string;
    readonly position: EntityPosition;
}

const deathOf = (dragon: DataEntity): DragonDeath => ({
    persistentIdentity: dragon.persistentIdentity,
    position: { ...dragon.position }
});

/**
 * The persistent dragon fight of one End world.
 *
 * The whole fight runs only while a player is within `ARENA_RADIUS` of the dragon's spawn
 * point, which also keeps the arena's chunks loaded through that player. An empty arena freezes
 * the fight where it stands.
 *
 * The fight never waits for a chunk inside a tick. Work that needs chunks it lacks takes a chunk
 * ticket on them and goes into a waiting state, and a later tick, once an input step has admitted
 * them, does the work: the scan and a saved respawn wait for the arena, a dead dragon's
 * consequences wait for the podium's and the gateway's chunks, and a pillar reset waits for the
 * pillar's.
 */
export class DragonFight {
    private readonly world: World;
    /** Replaced whole when a death's consequences are taken back; see {@link DragonFight.takeDeath}. */
    private fight: DragonFightState;
    private readonly bar: BossBar;
    /** The live dragon, resolved from {@link DragonFightState.dragonUniqueId} leniently. */
    private dragon: DataEntity | undefined;
    private ticks = 0;
    /** Ticks the dragon has been missing while its reference is still held, Java's `ticksSinceDragonSeen`. */
    private ticksSinceDragonSeen = 0;
    /** Whether anyone is in the arena, cached between the 20-tick player scans. */
    private playerNear = false;
    /** The percent last sent, so health that did not change costs no packet. */
    private lastBarPercent: number | undefined;
    /**
     * The runtime id of the crystal healing the dragon, Java's `EnderDragon.nearestCrystal`. Its
     * breaking hurts the dragon; see {@link DragonFight.onCrystalDestroyed}.
     *
     * @javaSee EnderDragon.nearestCrystal
     */
    private healingCrystal: number | undefined;
    /** Whether the missing dragon type has been reported, so the log says it once. */
    private reportedMissingDragonType = false;
    /** A saved respawn first waits for its portal chunks before checking the crystal identities. */
    private respawnChunksLoaded: boolean;
    /**
     * A dragon that died, whose world consequences the first fight tick with their chunks loaded
     * runs. The fight does nothing else until then.
     *
     * The removal listener can fire between ticks, from a console `/kill`, so the consequences
     * always run from a tick. The fight state carries where it died until then, so a save
     * taken meanwhile keeps the death; the killer is a runtime id and does not outlive the run.
     */
    private died: DragonDeath | undefined;
    /** The failure of a waiting death's consequences that was last reported, so it is reported once. */
    private deathFailure: string | undefined;

    /**
     * Restores a fight from its saved state, or starts a fresh one that scans the world on its
     * first ticks. An empty gateway list fills with the indices 0 through 19 shuffled by the
     * Java LCG over the world seed, as Java's `init` fills it.
     */
    public constructor(world: World, state: DragonFightState | undefined, seed: bigint) {
        this.world = world;
        this.fight = state ?? freshState();
        this.respawnChunksLoaded = this.fight.respawnStage === undefined;
        const { dragonDeathPosition, dragonUniqueId } = this.fight;
        if (dragonDeathPosition !== undefined && dragonUniqueId !== undefined)
            this.died = { persistentIdentity: dragonUniqueId, position: dragonDeathPosition };
        if (this.fight.gateways.length === 0) {
            this.fight.gateways = shuffledCopy(
                Array.from({ length: GATEWAY_COUNT }, (_, index) => index),
                new LegacyRandomSource(seed)
            );
        }
        this.bar = new BossBar({ actorUniqueId: 0n, name: 'entity.minecraft.ender_dragon' });
        world.dataEntities().onEntityRemoved((entity, reason) => this.entityRemoved(entity, reason));
    }

    /**
     * One fight tick, run from the End world's own tick.
     *
     * Every 20 ticks the boss bar gains the players in the arena and loses the rest; nothing
     * else runs while the arena is empty. The first populated tick scans the world once: find
     * the podium or place it inactive, and find the dragon or decide one is owed. After that,
     * a missing dragon is re-sought - and spawned when the fight holds no reference or has
     * waited 1200 ticks - the crystals heal it, and its health drives the bar.
     *
     * A tick that lacks a chunk it needs asks for it with a ticket and returns, and the fight
     * stays where it is until a later tick finds the chunk loaded.
     */
    public tick(): void {
        const died = this.died;
        // A unit that removed the dragon as dead and then threw adds it back when it is undone,
        // and no listener hears that. A dragon back in the world did not die.
        const back = died === undefined ? undefined : this.liveDragonWith(died.persistentIdentity);
        if (back !== undefined) {
            this.died = undefined;
            delete this.fight.dragonDeathPosition;
            this.adopt(back);
        } else if (died !== undefined) {
            const tickets = this.world.chunkTickets();
            if (!tickets.request(DEATH_TICKET, this.deathChunks())) return;

            tickets.release(DEATH_TICKET);
            if (!this.takeDeath(died)) return;
        }

        this.ticks += 1;
        if ((this.ticks - 1) % PLAYER_SCAN_INTERVAL === 0) this.updatePlayers();
        if (!this.playerNear) return;

        if (this.fight.needsStateScanning) {
            if (!this.arenaLoaded()) return;
            this.scanState();
        }
        if (this.fight.respawnStage !== undefined) {
            this.tickRespawn();
            return;
        }
        if (this.fight.dragonKilled) return;

        this.resolveDragon();
        if (this.dragon === undefined) return;

        if (this.ticks % CRYSTAL_HEAL_INTERVAL === 0) this.checkCrystals(this.dragon);
        this.updateBar(this.dragon);
    }

    /**
     * Takes the dragon's death, in Java's `setDragonKilled` order: the bar empties and hides,
     * the podium is re-placed active with end portal blocks filling its ring, one gateway
     * index is spent on a new gateway, the egg lands on a world's first kill, the experience
     * is paid, and the flags flip so no new dragon spawns until a respawn sequence runs.
     *
     * The fight tick after the 200-tick death hold ends calls this, which is the tick after
     * Java's `tickDeath` calls its counterpart.
     */
    public setDragonKilled(dragon: DataEntity): void {
        this.killDragon(deathOf(dragon));
    }

    /**
     * Runs a waiting death's consequences as one unit of the change log, and lets go of the death
     * only once they are done.
     *
     * A consequence that throws takes its writes back with it, the portal blocks and the orbs
     * among them, and the fight's own record is put back as it was before the attempt. The death
     * then still waits, here and in a save, and the next tick takes it again from the start, so
     * a gateway index is not spent twice. Letting go of the death first left a fight with no
     * dragon and no kill, which spawned a second dragon over a portal that was half placed.
     *
     * @returns Whether the death was taken. The fight does nothing else in a tick it was not.
     */
    private takeDeath(died: DragonDeath): boolean {
        const before = structuredClone(this.fight);
        let failure: { readonly error: unknown } | undefined;
        try {
            const outcome = this.world.getEntityStore().unit(() => {
                delete this.fight.dragonDeathPosition;
                this.killDragon(died);
            });
            if (outcome.failed) failure = { error: outcome.error };
        } catch (error: unknown) {
            // With no log tick open the unit runs its work as it is, and a throw arrives here.
            failure = { error };
        }
        if (failure === undefined) {
            this.died = undefined;
            this.deathFailure = undefined;
            return true;
        }

        this.fight = before;
        // Once per failure, not once per tick: the death is tried again every tick until it is taken.
        const message = String(failure.error);
        if (message !== this.deathFailure) this.report(`the dragon's death was not taken and waits: ${message}`);
        this.deathFailure = message;
        return false;
    }

    private killDragon(dragon: DragonDeath): void {
        if (this.fight.dragonUniqueId !== undefined && dragon.persistentIdentity !== this.fight.dragonUniqueId) return;

        const firstKill = !this.fight.previouslyKilled;
        this.dragon = undefined;
        this.fight.dragonUniqueId = undefined;
        this.lastBarPercent = 0;
        this.sent(this.bar.setPercent(0));
        for (const session of this.bar.players()) this.sent(this.bar.removePlayer(session));

        this.placeExitPortal(true);
        this.spawnNewGateway();
        if (firstKill) this.placeDragonEgg();
        this.awardExperience(dragon, firstKill);

        this.fight.dragonKilled = true;
        this.fight.previouslyKilled = true;
    }

    /**
     * The live fight state the save stores as `WorldPersistenceData.dragonFight`.
     *
     * The object is the fight's own, read at save time; callers do not write to it.
     */
    public state(): DragonFightState {
        return this.fight;
    }

    /**
     * Starts Java's four-crystal respawn sequence when the crystals occupy the exit portal's
     * four edge cells. Crystal placement remains valid in worlds without an End fight; this
     * method is the only place that consumes the four-crystal arrangement.
     *
     * @returns Whether the fight accepted the four crystals and started its saved stage machine.
     */
    public tryRespawn(): boolean {
        if (!this.fight.dragonKilled || this.fight.respawnStage !== undefined) return false;
        const origin = this.fight.exitPortalLocation;
        if (origin === undefined) return false;

        const crystals = respawnCrystalCells(origin)
            .map((cell) => this.findCrystalTouching(cell))
            .filter((crystal) => crystal !== undefined);
        if (crystals.length !== RESPAWN_CRYSTAL_COUNT) return false;

        this.fight.respawnCrystalIds = crystals.map((crystal) => crystal.persistentIdentity);
        this.fight.respawnStage = 'start';
        this.fight.respawnTime = 0;
        this.respawnChunksLoaded = true;
        this.placeExitPortal(false);
        return true;
    }

    /**
     * Aborts when a driving crystal is destroyed; chunk unloads remain resumable. Any other
     * crystal destroyed while the dragon lives answers as Java's `EnderDragon.onCrystalDestroyed`
     * does: the crystal that was healing the dragon hurts it, and a circling dragon turns on a
     * player.
     *
     * @javaSee EnderDragon.onCrystalDestroyed
     */
    public onCrystalDestroyed(crystal: DataEntity, reason: string): void {
        const destroyed = reason === 'death' || reason === 'death_behavior' || reason === 'explosion';
        const healing = this.healingCrystal === crystal.id;
        if (healing) this.healingCrystal = undefined;
        if (this.fight.respawnCrystalIds.includes(crystal.persistentIdentity)) {
            if (destroyed) this.abortRespawn();
            return;
        }
        if (!destroyed) return;

        const dragon = this.dragon;
        if (dragon === undefined || dragon.removed !== undefined) return;
        const breaker = this.crystalBreaker(crystal);
        if (healing) this.hurtByCrystal(dragon, breaker);
        if (breaker !== undefined) this.turnDragonOn(dragon, breaker);
    }

    /**
     * The player Java's `EnderDragon.onCrystalDestroyed` holds answerable for a broken crystal:
     * the player who broke it, or the player nearest it within 64 blocks.
     *
     * @javaSource EnderDragon.onCrystalDestroyed
     */
    private crystalBreaker(crystal: DataEntity): number | undefined {
        const players = this.world.dataEntities().runtime.host.players();
        const breaker = crystal.body.damage.last()?.sourceId;
        if (players.some((candidate) => candidate.id === breaker)) return breaker;

        let nearest = CRYSTAL_BREAKER_REACH * CRYSTAL_BREAKER_REACH;
        let player: number | undefined;
        for (const candidate of players) {
            const dx = candidate.position.x - crystal.position.x;
            const dy = candidate.position.y - crystal.position.y;
            const dz = candidate.position.z - crystal.position.z;
            const away = dx * dx + dy * dy + dz * dz;
            if (away <= nearest) {
                nearest = away;
                player = candidate.id;
            }
        }
        return player;
    }

    /**
     * The blow a dragon takes when the crystal healing it breaks: ten points of explosion damage
     * to the head, which lands whole, from the crystal's breaker.
     *
     * @javaSee EnderDragon.onCrystalDestroyed
     */
    private hurtByCrystal(dragon: DataEntity, breaker: number | undefined): void {
        this.world.dataEntities().runtime.damage({
            target: dragon.id,
            ...(breaker === undefined ? {} : { attacker: breaker }),
            cause: 'entity_explosion',
            amount: CRYSTAL_DESTROYED_DAMAGE,
            source: { route: 'mob_attack', part: 'head' }
        });
    }

    /**
     * `DragonHoldingPatternPhase.onCrystalDestroyed`: a circling dragon strafes the crystal's
     * breaker. The dragon's phase is its saved component state, which its phase goals read.
     *
     * @javaSee DragonHoldingPatternPhase.onCrystalDestroyed
     */
    private turnDragonOn(dragon: DataEntity, player: number): void {
        if (dragon.removed !== undefined) return;
        const phase = dragon.instance.componentState.get(dragonPhaseState);
        if ((phase?.phase ?? 'holding_pattern') !== 'holding_pattern') return;

        dragon.body.target = player;
        dragon.instance.componentState.set(dragonPhaseState, {
            phase: 'strafe_player',
            flameCount: phase?.flameCount ?? 0,
            chargeTarget: phase?.chargeTarget ?? null
        });
    }

    /** Reacts to the runtime letting go of the tracked dragon, however that happened. */
    private entityRemoved(entity: DataEntity, reason: string): void {
        if (entity.identifier === CRYSTAL_IDENTIFIER) this.onCrystalDestroyed(entity, reason);
        if (entity.persistentIdentity !== this.fight.dragonUniqueId) return;

        this.dragon = undefined;
        if (reason === 'death' || reason === 'death_behavior') {
            this.died = deathOf(entity);
            this.fight.dragonDeathPosition = { ...this.died.position };
        } else if (reason !== 'chunk unload') {
            // Gone without dying or being saved - forget it, so the 1200-tick check spawns anew.
            this.fight.dragonUniqueId = undefined;
        }
    }

    /** Advances the saved 1 + 100 + 10×40 + 100 tick respawn sequence. */
    private tickRespawn(): void {
        const stage = this.fight.respawnStage;
        if (stage === undefined) return;

        if (!this.respawnChunksLoaded) {
            if (!this.arenaLoaded()) return;
            this.respawnChunksLoaded = true;
        }
        if (!this.respawnCrystalIdsAreLive()) {
            this.abortRespawn();
            return;
        }

        switch (stage) {
            case 'start':
                this.setRespawnCrystalBeam(DRAGON_SPAWN);
                this.setRespawnStage('preparing_to_summon_pillars');
                return;
            case 'preparing_to_summon_pillars': {
                // Java's `DragonRespawnStage.PREPARING_TO_SUMMON_PILLARS` growls on these ticks.
                const time = this.fight.respawnTime;
                if (time === 0 || time === 50 || time === 51 || time === 52 || time >= 95) this.growl();
                this.fight.respawnTime += 1;
                if (this.fight.respawnTime >= RESPAWN_PREPARE_TICKS) this.setRespawnStage('summoning_pillars');
                return;
            }
            case 'summoning_pillars': {
                const spikes = endSpikesForSeed(this.world.getSeed());
                const time = this.fight.respawnTime;
                const spike = spikes[Math.floor(time / RESPAWN_PILLAR_TICKS)];
                if (spike === undefined) {
                    this.setRespawnStage('summoning_dragon');
                    return;
                }

                // The pillar's chunks are asked for as its beam starts, so they are in by the time
                // it resets. A reset whose chunks are still missing waits, and the clock with it.
                const tickets = this.world.chunkTickets();
                const pillarLoaded = tickets.request(PILLAR_TICKET, spikeChunks(spike));
                if (time % RESPAWN_PILLAR_TICKS === 0) {
                    this.setRespawnCrystalBeam({ x: spike.centerX, y: spike.height + 1, z: spike.centerZ });
                }
                if (time % RESPAWN_PILLAR_TICKS === RESPAWN_PILLAR_TICKS - 1) {
                    if (!pillarLoaded) return;
                    tickets.release(PILLAR_TICKET);
                    this.resetSpike(spike);
                }

                this.fight.respawnTime += 1;
                if (this.fight.respawnTime >= spikes.length * RESPAWN_PILLAR_TICKS) {
                    this.setRespawnCrystalBeam(DRAGON_SPAWN);
                    this.setRespawnStage('summoning_dragon');
                }
                return;
            }
            case 'summoning_dragon': {
                // Java's `DragonRespawnStage.SUMMONING_DRAGON` growls for its first five ticks,
                // the first of which aims the beams instead, and for its last twenty.
                const time = this.fight.respawnTime;
                if (time === 0) this.setRespawnCrystalBeam(DRAGON_SPAWN);
                else if (time < 5 || time >= RESPAWN_SUMMON_GROWL_FROM) this.growl();
                this.fight.respawnTime += 1;
                if (this.fight.respawnTime >= RESPAWN_SUMMON_TICKS) this.finishRespawn();
                return;
            }
        }
    }

    /** Plays the dragon's growl over the arena's center, as Java's level event 3001 does. */
    private growl(): void {
        this.world.playNamedSoundAt(
            new Vector3(DRAGON_SPAWN.x + 0.5, DRAGON_SPAWN.y + 0.5, DRAGON_SPAWN.z + 0.5),
            DRAGON_GROWL,
            {
                volume: DRAGON_GROWL_VOLUME,
                pitch: 0.8 + this.world.getServer().getRandom()() * 0.3,
                radius: LEVEL_EVENT_RADIUS
            }
        );
    }

    /** Saves the next phase and resets its phase-local clock. */
    private setRespawnStage(stage: DragonRespawnStage): void {
        this.fight.respawnStage = stage;
        this.fight.respawnTime = 0;
    }

    /** The first crystal whose box overlaps one block cell; see {@link boxOverlapsCell}. */
    private findCrystalTouching(cell: BlockPosition): DataEntity | undefined {
        for (const entity of this.world.dataEntities().runtime.entities())
            if (entity.identifier === CRYSTAL_IDENTIFIER && boxOverlapsCell(entity.position, entity.facts.box, cell))
                return entity;
        return undefined;
    }

    /** Whether every saved crystal is present in the loaded entity runtime. */
    private respawnCrystalIdsAreLive(): boolean {
        const liveIds = new Set<string>();
        for (const entity of this.world.dataEntities().runtime.entities())
            if (entity.identifier === CRYSTAL_IDENTIFIER) liveIds.add(entity.persistentIdentity);
        return (
            this.fight.respawnCrystalIds.length === RESPAWN_CRYSTAL_COUNT &&
            this.fight.respawnCrystalIds.every((id) => liveIds.has(id))
        );
    }

    /** Points the four driving crystals at one position. */
    private setRespawnCrystalBeam(target: { x: number; y: number; z: number }): void {
        const ids = new Set(this.fight.respawnCrystalIds);
        for (const crystal of this.world.dataEntities().runtime.entities()) {
            if (ids.has(crystal.persistentIdentity)) crystal.body.beamTarget = { ...target };
        }
    }

    /** Clears pillar-crystal protection and beams on both completion and abort. */
    private resetPillarCrystalOptions(): void {
        for (const crystal of this.world.dataEntities().runtime.entities()) {
            if (crystal.identifier !== CRYSTAL_IDENTIFIER) continue;
            crystal.body.invulnerable = false;
            crystal.body.beamTarget = undefined;
        }
    }

    /** Restores the active portal and makes partially reset pillar crystals vulnerable. */
    private abortRespawn(): void {
        delete this.fight.respawnStage;
        this.fight.respawnTime = 0;
        this.fight.respawnCrystalIds = [];
        this.respawnChunksLoaded = false;
        this.world.chunkTickets().release(PILLAR_TICKET);
        this.resetPillarCrystalOptions();
        this.placeExitPortal(true);
    }

    /**
     * Clears one pillar, emits its power-five blast, and rebuilds it with a protected crystal.
     * The caller has checked that the pillar's chunks are loaded.
     *
     * Only the box ten blocks around the pillar's top is cleared: the rebuild lays obsidian down
     * to the world's floor inside the pillar's radius and leaves the island around it standing.
     * @javaSource DragonRespawnStage$3.tick
     */
    private resetSpike(spike: EndSpike): void {
        const minX = spike.centerX - 10;
        const maxX = spike.centerX + 10;
        const minZ = spike.centerZ - 10;
        const maxZ = spike.centerZ + 10;

        const runtime = this.world.dataEntities().runtime;
        // Removed as the walk goes, which the walk allows: a removed entity is not visited again.
        for (const crystal of runtime.entities()) {
            if (
                crystal.identifier === CRYSTAL_IDENTIFIER &&
                Math.abs(crystal.position.x - spike.centerX) <= 10 &&
                Math.abs(crystal.position.z - spike.centerZ) <= 10
            ) {
                runtime.remove(crystal.id, 'pillar reset');
            }
        }

        const features = fightFeatureWorld(this.world);
        for (let x = minX; x <= maxX; x += 1) {
            for (let z = minZ; z <= maxZ; z += 1) {
                for (let y = spike.height - PILLAR_RESET_REACH; y <= spike.height + PILLAR_RESET_REACH; y += 1) {
                    if (this.world.loadedBlockAt(x, y, z)?.name === 'minecraft:air') continue;
                    features.setBlock({ x, y, z }, blockState('minecraft:air'));
                }
            }
        }

        explode(this.world, new Vector3(spike.centerX + 0.5, spike.height, spike.centerZ + 0.5), {
            power: 5
        });
        endSpike([spike], true, DRAGON_SPAWN).place(features, new LegacyRandomSource(this.world.getSeed()), {
            x: spike.centerX,
            y: 0,
            z: spike.centerZ
        });
    }

    /** Explodes the four driving crystals without block damage and spawns the next dragon. */
    private finishRespawn(): void {
        const ids = new Set(this.fight.respawnCrystalIds);
        const crystals: DataEntity[] = [];
        for (const entity of this.world.dataEntities().runtime.entities())
            if (ids.has(entity.persistentIdentity)) crystals.push(entity);
        const positions = crystals.map((crystal) => ({ ...crystal.position }));
        for (const crystal of crystals) this.world.dataEntities().runtime.remove(crystal.id, 'respawn complete');

        this.fight.respawnCrystalIds = [];
        delete this.fight.respawnStage;
        this.fight.respawnTime = 0;
        this.respawnChunksLoaded = false;
        this.resetPillarCrystalOptions();

        for (const { x, y, z } of positions)
            explode(this.world, new Vector3(x, y, z), { power: 6, breaksBlocks: false });

        const dragon = this.world.dataEntities().runtime.spawn(DRAGON_IDENTIFIER, { ...DRAGON_SPAWN });
        this.fight.dragonKilled = false;
        if (dragon === undefined) {
            if (!this.reportedMissingDragonType) {
                this.reportedMissingDragonType = true;
                this.report(
                    `no loaded pack declares ${DRAGON_IDENTIFIER}, so the fight has no dragon; the Bedrock vanilla behavior pack is usually missing, which \`pnpm --filter @jsprismarine/bedrock-data run ensure:bedrock-pack\` downloads`
                );
            }
            return;
        }
        this.adopt(dragon);
    }

    /** Puts the bar on the players in the arena and takes it off everyone else. */
    private updatePlayers(): void {
        const near = this.world.getViewers().filter((session) => this.inArena(session.getViewPosition()));
        this.playerNear = near.length > 0;

        if (!this.fight.dragonKilled) for (const session of near) this.sent(this.bar.addPlayer(session));
        for (const session of this.bar.players()) {
            if (this.fight.dragonKilled || !near.includes(session)) this.sent(this.bar.removePlayer(session));
        }
    }

    private inArena(position: Vector3): boolean {
        return isInDragonArena({ x: position.getX(), y: position.getY(), z: position.getZ() });
    }

    /**
     * Java's `scanState`, run once per save: find the exit portal or place the inactive podium,
     * then decide whether a dragon exists or is owed.
     *
     * An active portal means a dragon died here before. No portal at all means a fresh world:
     * the inactive podium is placed where Java puts it, at the top of the (0, 0) column stepped
     * down through bedrock while above y 63. With no portal history and no live dragon, the
     * first dragon is owed, so `dragonKilled` stays false and the tick spawns one.
     */
    private scanState(): void {
        const found = this.findExitPortal();
        if (found !== undefined) {
            this.fight.exitPortalLocation = found.origin;
            this.fight.previouslyKilled = found.active;
        } else {
            this.fight.previouslyKilled = false;
            this.placeExitPortal(false);
        }

        const dragon = this.findLiveDragon();
        if (dragon !== undefined) {
            this.adopt(dragon);
            this.fight.dragonKilled = false;
        } else {
            this.fight.dragonKilled = true;
        }
        if (!this.fight.previouslyKilled && dragon === undefined) this.fight.dragonKilled = false;

        this.fight.needsStateScanning = false;
    }

    /**
     * Whether the four chunks the podium search and placement span are loaded. While they are
     * not, the fight holds a ticket on them; once they are, it lets the ticket go, because the
     * players in the arena keep them.
     */
    private arenaLoaded(): boolean {
        const tickets = this.world.chunkTickets();
        if (!tickets.request(ARENA_TICKET, ARENA_CHUNKS)) return false;
        tickets.release(ARENA_TICKET);
        return true;
    }

    /** The chunks a dragon's death writes into: the podium and the egg, and the next gateway. */
    private deathChunks(): ChunkCoordinate[] {
        const gateway = this.nextGatewayOrigin();
        if (gateway === undefined) return [...ARENA_CHUNKS];
        return [...ARENA_CHUNKS, ...chunksOfBlockBox(gateway.x - 1, gateway.z - 1, gateway.x + 1, gateway.z + 1)];
    }

    /**
     * Finds the podium in the (0, z 0) column by its bedrock signature: the four-high pillar
     * above the origin and the rim's four cardinal cells. Java matches a block pattern at every
     * end portal block entity within eight chunks first, but both editions only ever place the
     * podium in this column, so the column scan is the whole search here.
     */
    private findExitPortal(): { origin: { x: number; y: number; z: number }; active: boolean } | undefined {
        const minY = this.world.getDimension().minY;
        for (let y = this.world.topOfColumn(0, 0); y > minY; y -= 1) {
            if (!this.isPodiumOrigin(y)) continue;

            const active = this.world.loadedBlockAt(1, y, 0)?.name === 'minecraft:end_portal';
            return { origin: { x: 0, y, z: 0 }, active };
        }
        return undefined;
    }

    private isPodiumOrigin(y: number): boolean {
        const bedrockAt = (x: number, dy: number, z: number): boolean =>
            this.world.loadedBlockAt(x, y + dy, z)?.name === 'minecraft:bedrock';
        for (let dy = 0; dy < 4; dy += 1) if (!bedrockAt(0, dy, 0)) return false;
        return bedrockAt(3, 0, 0) && bedrockAt(-3, 0, 0) && bedrockAt(0, 0, 3) && bedrockAt(0, 0, -3);
    }

    /** Places the podium through the `end_podium` feature and records where it stands. */
    private placeExitPortal(active: boolean): void {
        const origin = this.fight.exitPortalLocation ?? { x: 0, y: this.podiumY(), z: 0 };
        this.fight.exitPortalLocation = origin;
        endPodium(active).place(fightFeatureWorld(this.world), new LegacyRandomSource(this.world.getSeed()), origin);
    }

    /**
     * Java's `spawnNewGateway`: pops the last index of the shuffled list and places the
     * `end_gateway` feature at that spot of the 20-position ring 96 blocks out, at y 75.
     *
     * The gateway carries no exit, as Java's `END_GATEWAY_DELAYED` does: the first trip through
     * it finds one (`EndGatewayTravel`), and the blocks are what this kill owes the world. The death waits for the
     * chunks the feature spans ({@link deathChunks}), because nothing else ever loads the ring.
     */
    private spawnNewGateway(): void {
        const origin = this.nextGatewayOrigin();
        if (origin === undefined) return;

        this.fight.gateways.pop();
        endGateway(undefined, false).place(
            fightFeatureWorld(this.world),
            new LegacyRandomSource(this.world.getSeed()),
            origin
        );
    }

    /** Where the next gateway stands: the last index of the shuffled list, on the ring. */
    private nextGatewayOrigin(): { x: number; y: number; z: number } | undefined {
        const index = this.fight.gateways.at(-1);
        if (index === undefined) return undefined;

        const angle = 2 * (-Math.PI + GATEWAY_ANGLE_STEP * index);
        return {
            x: Math.floor(GATEWAY_DISTANCE * Math.cos(angle)),
            y: GATEWAY_Y,
            z: Math.floor(GATEWAY_DISTANCE * Math.sin(angle))
        };
    }

    /** Java's first-kill egg: the dragon egg at the MOTION_BLOCKING heightmap position above (0, 0). */
    private placeDragonEgg(): void {
        const features = fightFeatureWorld(this.world);
        features.setBlock(
            { x: 0, y: features.getHeight('MOTION_BLOCKING', 0, 0), z: 0 },
            blockState('minecraft:dragon_egg')
        );
    }

    /**
     * Java's death payout: 12000 points on a world's first kill and 500 after, split as ten
     * `floor(xp * 0.08)` awards plus one `floor(xp * 0.2)`, each dropped as orbs the way
     * `ExperienceOrb.award` drops a payout. Java spreads the ten over the death animation's ticks
     * 155 through 200; this server pays the whole schedule when the animation's end removes the
     * dragon. The players nearby collect the orbs; nobody is paid directly.
     */
    private awardExperience(dragon: DragonDeath, firstKill: boolean): void {
        const xp = firstKill ? FIRST_KILL_EXPERIENCE : REPEAT_KILL_EXPERIENCE;
        const awards = [...Array.from({ length: 10 }, () => Math.floor(xp * 0.08)), Math.floor(xp * 0.2)];
        const orbs = this.world.dataEntities().runtime.experienceOrbs;
        for (const points of awards) orbs.award(dragon.position, points);
    }

    /** Java's `spawnExitPortal` position: the (0, 0) surface, stepped down through bedrock above y 63. */
    private podiumY(): number {
        const minY = this.world.getDimension().minY;
        let y = this.topBlockY();
        while (y > 63 && this.world.loadedBlockAt(0, y, 0)?.name === 'minecraft:bedrock') y -= 1;
        return Math.max(y, minY + 1);
    }

    /** The y of the topmost non-air block at (0, 0), or below the floor when the column is void. */
    private topBlockY(): number {
        const minY = this.world.getDimension().minY;
        for (let y = this.world.topOfColumn(0, 0) - 1; y >= minY; y -= 1) {
            if (this.world.loadedBlockAt(0, y, 0)?.name !== 'minecraft:air') return y;
        }
        return minY - 1;
    }

    /**
     * Keeps {@link dragon} pointing at the live dragon, leniently: a loaded dragon is adopted
     * whoever spawned it, and one that stays missing - the reference never resolved, or 1200
     * ticks passed - is replaced by a fresh spawn at (0, 128, 0), Java's `findOrCreateDragon`.
     */
    private resolveDragon(): void {
        if (this.dragon !== undefined) return;

        const live = this.findLiveDragon();
        if (live !== undefined) {
            this.adopt(live);
            this.ticksSinceDragonSeen = 0;
            return;
        }

        this.ticksSinceDragonSeen += 1;
        if (this.fight.dragonUniqueId !== undefined && this.ticksSinceDragonSeen < DRAGON_RESPAWN_CHECK_TICKS) return;

        const spawned = this.world.dataEntities().runtime.spawn(DRAGON_IDENTIFIER, { ...DRAGON_SPAWN });
        this.ticksSinceDragonSeen = 0;
        if (spawned === undefined) {
            if (!this.reportedMissingDragonType) {
                this.reportedMissingDragonType = true;
                this.report(
                    `no loaded pack declares ${DRAGON_IDENTIFIER}, so the fight has no dragon; the Bedrock vanilla behavior pack is usually missing, which \`pnpm --filter @jsprismarine/bedrock-data run ensure:bedrock-pack\` downloads`
                );
            }
            return;
        }
        this.adopt(spawned);
    }

    /** The loaded dragon this fight's reference names, or any loaded dragon, Java's `getDragons`. */
    private findLiveDragon(): DataEntity | undefined {
        let first: DataEntity | undefined;
        for (const entity of this.world.dataEntities().runtime.entities()) {
            if (entity.identifier !== DRAGON_IDENTIFIER) continue;
            if (entity.persistentIdentity === this.fight.dragonUniqueId) return entity;
            first ??= entity;
        }
        return first;
    }

    /** The loaded dragon with this persistent identity, if one is loaded. */
    private liveDragonWith(identity: string): DataEntity | undefined {
        for (const entity of this.world.dataEntities().runtime.entities()) {
            if (entity.identifier === DRAGON_IDENTIFIER && entity.persistentIdentity === identity) return entity;
        }
        return undefined;
    }

    /** Tracks a dragon, which holds no healing crystal of its own until its next crystal check. */
    private adopt(dragon: DataEntity): void {
        if (this.dragon?.persistentIdentity !== dragon.persistentIdentity) this.healingCrystal = undefined;
        this.dragon = dragon;
        this.fight.dragonUniqueId = dragon.persistentIdentity;
        this.sent(this.bar.setActorUniqueId(this.actorIdOf(dragon)));
    }

    /** The actor id the client tracks the dragon by, which is its runtime id and what the bar binds to. */
    private actorIdOf(dragon: DataEntity): bigint {
        return BigInt(dragon.id);
    }

    /**
     * Java's `checkCrystals`: the dragon holds the nearest crystal within 32 blocks of its box and
     * heals one point from it every ten ticks. Java draws a new nearest crystal on a one-in-ten
     * roll each tick; this fight looks again on each ten-tick check instead, which is the same
     * cadence on average and makes no draw.
     *
     * @javaSee EnderDragon.checkCrystals
     */
    private checkCrystals(dragon: DataEntity): void {
        this.healingCrystal = this.nearestCrystal(dragon)?.id;
        if (this.healingCrystal === undefined) return;

        const health = dragon.instance.attributes.get('health');
        if (health === undefined || health.current <= 0 || health.current >= health.max) return;
        dragon.instance.attributes.set('health', health.current + 1);
    }

    /** The crystal nearest the dragon's position whose box meets the dragon's grown by 32 blocks. */
    private nearestCrystal(dragon: DataEntity): DataEntity | undefined {
        const reachX = dragon.facts.box.width / 2 + CRYSTAL_HEAL_REACH;
        const below = CRYSTAL_HEAL_REACH;
        const above = dragon.facts.box.height + CRYSTAL_HEAL_REACH;
        let nearest: DataEntity | undefined;
        let nearestDistance = Number.POSITIVE_INFINITY;
        for (const entity of this.world.dataEntities().runtime.entities()) {
            if (entity.identifier !== CRYSTAL_IDENTIFIER || entity.removed !== undefined) continue;
            const half = entity.facts.box.width / 2;
            const dx = entity.position.x - dragon.position.x;
            const dy = entity.position.y - dragon.position.y;
            const dz = entity.position.z - dragon.position.z;
            const overlaps =
                Math.abs(dx) < reachX + half &&
                Math.abs(dz) < reachX + half &&
                dy < above &&
                dy + entity.facts.box.height > -below;
            if (!overlaps) continue;
            const distance = dx * dx + dy * dy + dz * dz;
            if (distance < nearestDistance) {
                nearestDistance = distance;
                nearest = entity;
            }
        }
        return nearest;
    }

    /** Follows the dragon's health onto the bar, sending only when the percent moved. */
    private updateBar(dragon: DataEntity): void {
        const health = dragon.instance.attributes.get('health');
        const percent = health === undefined || health.max <= 0 ? 0 : health.current / health.max;
        if (percent === this.lastBarPercent) return;

        this.lastBarPercent = percent;
        this.sent(this.bar.setPercent(percent));
    }

    /** Lets the bar's sends go, which are queued already, and reports one that fails. */
    private sent(sends: Promise<void>): void {
        void sends.catch((error: unknown) => this.report(String(error)));
    }

    private report(message: string): void {
        this.world.getServer().getLogger().warn(`dragon fight: ${message}`);
    }
}
