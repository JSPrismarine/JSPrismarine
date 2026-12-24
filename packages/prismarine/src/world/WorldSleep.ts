/**
 * The sleep of one dimension's players, as Java's `ServerLevel` and `ServerPlayer` run it: a
 * player lying down in a bed it clicked, its sleep counted against the
 * `players_sleeping_percentage` rule, the night skipped once enough of them have slept long
 * enough, and each of them getting up again.
 *
 * The body's half, lying in the bed and standing up beside it, is the entity runtime's
 * (`bedSleep.ts`), which a villager's sleep shares; this is what a player adds to it.
 */
import { Gametype } from '@jsprismarine/minecraft';
import { Vector3 } from '@jsprismarine/math';

import type { Weather } from '@jsprismarine/engine-systems';

import type { ContentPosition } from '../content/world/adapter';
import { isBed, isDarkOutside, sleepingVillagerIn, suffocatesIn } from '../entity/data/bedSleep';
import type { BodyBlocks } from '../entity/data/collision';
import type { DataEntity } from '../entity/data/DataEntity';
import type { EntityRuntime } from '../entity/data/EntityRuntime';
import type PlayerSession from '../player/PlayerSession';
import type { SessionPresenter } from '../player/presenter/SessionPresenter';
import type { BedRule } from './bedRule';
import { bedRuleAllows, bedRuleOf } from './bedRule';
import { resolveRespawn } from './RespawnPoint';
import { GameRules } from './GameRuleManager';
import type { SleepCount } from './sleeping';
import {
    BED_OCCUPIED_MESSAGE,
    BED_PROBLEM_MESSAGES,
    DAY_TICKS,
    DEEP_SLEEP_TICKS,
    PLAYER_REST_PREVENTERS,
    RESTLESS_WHEN_ANGRY,
    WAKE_UP_TICKS,
    canSleepThroughNights,
    enoughDeepSleeping,
    enoughSleeping,
    morningAfter,
    notSafeBoxOf,
    reachesBedBlock,
    sleepCountChanged,
    sleepCountOf,
    sleepersNeeded
} from './sleeping';
import type { BedSleepingProblem } from './sleeping';

/** The time of day within the day, which the sky's darkness is read at. */
const timeOfDay = (time: number): number => ((time % DAY_TICKS) + DAY_TICKS) % DAY_TICKS;

/** How far a player's eyes are above its feet, which its session reports its position at. */
const EYE_HEIGHT = 1.62;

/** The sleep the players of one world have to run on. */
export interface WorldSleepHost {
    /** The world's players' sessions. */
    sessions(): Iterable<PlayerSession>;
    /** The world's entities, the players' among them. */
    runtime(): EntityRuntime | undefined;
    /** The dimension, by name, for a spawn a bed sets. */
    dimension(): string;
    /** The dimension type's environment attributes, which hold its bed rules. */
    attributes(): ReadonlyMap<string, unknown>;
    /** Whether the dimension has a clock of its own a night's skip can move. */
    hasClock(): boolean;
    /** Whether the dimension's sky stands still, so it is never dark outside there. */
    hasFixedTime(): boolean;
    /** A game rule's value. */
    gameRule(name: string): boolean | number | undefined;
    /** The time of day now, which the night's skip moves on to the morning. */
    dayTime(): number;
    /** Moves the time of day and tells the players at once. */
    setDayTime(time: number): void;
    /** The weather, which a thunderstorm darkens enough to sleep in. */
    weather(): Weather;
    /** Whether it rains. */
    raining(): boolean;
    /** The name of a block in a loaded chunk, or undefined. */
    blockAt(at: ContentPosition): string | undefined;
    /** Stops the rain and the storm, as a night slept through does. */
    resetWeatherCycle(): void;
    /** Plays a sleeper getting up to the players who see it, its own client included. */
    showWakeUp(runtimeId: bigint): void;
}

/** A player as its sleep reads and tells it: its session, by the parts sleep uses. */
export interface Sleeper extends Pick<PlayerSession, 'getPlayer' | 'getSpawnPoint' | 'setSpawnPoint' | 'runtimeId'> {
    readonly presenter: Pick<SessionPresenter, 'showBedNotice' | 'showSpawnSet' | 'showSleepStatus' | 'showStoodUp'>;
}

/** A bed a player clicked, by both of its halves. */
export interface ClickedBed {
    readonly identifier: string;
    /** The head, which a sleeper lies in. */
    readonly head: ContentPosition;
    /** The foot. */
    readonly foot: ContentPosition;
    /** Whether a body already lies in it. */
    readonly occupied: boolean;
}

/** One world's players, asleep or not. */
export class WorldSleep {
    /** How the count stood when it was last announced, which a change is told against. */
    private count: SleepCount = { active: 0, sleeping: 0 };

    public constructor(private readonly host: WorldSleepHost) {}

    /** The `players_sleeping_percentage` rule. */
    private percentage(): number {
        const value = this.host.gameRule(GameRules.PlayersSleepingPercentage);
        return typeof value === 'number' ? value : 100;
    }

    /** Whether it is dark outside in this dimension now; see {@link isDarkOutside}. */
    private darkOutside(): boolean {
        return isDarkOutside({
            hasFixedTime: this.host.hasFixedTime(),
            dayTime: () => timeOfDay(this.host.dayTime()),
            weather: () => this.host.weather()
        });
    }

    /** The bed rule of a block in this dimension. */
    private ruleOf(identifier: string): BedRule {
        return bedRuleOf(identifier, this.host.attributes());
    }

    /** The player's entity in this world, while it has one. */
    private entityOf(session: Sleeper): DataEntity | undefined {
        return this.host.runtime()?.entityOfPlayer(session.getPlayer());
    }

    /**
     * A player clicked a bed it may use in this dimension: someone else in it keeps it out, a
     * villager asleep there is woken instead, and otherwise the player lies down unless a
     * problem below keeps it up, each told with its line.
     * @javaSource AbstractBedBlock.useWithoutItem
     */
    public useBed(session: Sleeper, bed: ClickedBed): void {
        if (bed.occupied) {
            if (!this.kickVillagerOutOf(bed.head)) void session.presenter.showBedNotice(BED_OCCUPIED_MESSAGE);
            return;
        }
        const problem = this.startSleepInBed(session, bed);
        if (problem === undefined || problem === 'other') return;
        const key =
            problem === 'not_possible_now' ? this.ruleOf(bed.identifier).errorMessage : BED_PROBLEM_MESSAGES[problem];
        if (key !== undefined) void session.presenter.showBedNotice(key);
    }

    /**
     * Wakes a villager asleep in a bed, which is what a player clicking a bed a villager
     * sleeps in gets.
     * @returns Whether one was there.
     * @javaSource AbstractBedBlock.kickVillagerOutOfBed
     */
    private kickVillagerOutOf(head: ContentPosition): boolean {
        const runtime = this.host.runtime();
        if (runtime === undefined) return false;
        const villager = sleepingVillagerIn((min, max) => runtime.inBox(min, max), head);
        if (villager === undefined) return false;
        runtime.stopSleeping(villager);
        return true;
    }

    /**
     * Puts a player in a bed, or says why not: it has to be up and alive, within reach of the
     * bed with room above it, at a time the dimension's bed rule lets it sleep, and with no
     * monster near unless it is in creative. A bed in reach with room sets the player's spawn
     * where the rule allows it, before the time and the monsters are asked about.
     * @javaSource ServerPlayer.startSleepInBed
     */
    private startSleepInBed(session: Sleeper, bed: ClickedBed): BedSleepingProblem | undefined {
        const runtime = this.host.runtime();
        const entity = this.entityOf(session);
        const player = session.getPlayer();
        if (runtime === undefined || entity === undefined) return 'other';
        if (entity.body.sleepingPos !== undefined || player.getHealth() <= 0) return 'other';

        const rule = this.ruleOf(bed.identifier);
        const dark = this.darkOutside();
        if (!reachesBedBlock(entity.position, bed.head) && !reachesBedBlock(entity.position, bed.foot))
            return 'too_far_away';
        const above = (at: ContentPosition) => ({ x: at.x, y: at.y + 1, z: at.z });
        const blocks = runtime.navigation();
        if (suffocatesIn(blocks, above(bed.head)) || suffocatesIn(blocks, above(bed.foot))) return 'obstructed';

        if (bedRuleAllows(rule.canSetSpawn, dark)) this.setSpawn(session, bed.head, blocks);
        if (!bedRuleAllows(rule.canSleep, dark)) return 'not_possible_now';
        if (player.gamemode !== Gametype.CREATIVE && this.monsterNear(runtime, entity, bed.head)) return 'not_safe';

        if (!runtime.startSleeping(entity, bed.head)) return 'other';
        this.markSleptIn(session, bed.head);
        player.getComponents().set('movement.sleepTimer', 0);
        if (!canSleepThroughNights(this.percentage())) void session.presenter.showBedNotice('sleep.not_possible');
        this.update();
        return undefined;
    }

    /**
     * Moves the player's spawn to the bed, told once when it moved. A bed that already held the
     * spawn, and that the player has slept in since, records where the player stands beside it,
     * as a Bedrock Dedicated Server does, which a death after the bed is gone shows first.
     * @javaSource ServerPlayer.setRespawnPosition
     * @bdsSee respawn-at-lost-bed
     */
    private setSpawn(session: Sleeper, head: ContentPosition, blocks: Pick<BodyBlocks, 'collisionAt'>): void {
        const dimension = this.host.dimension();
        const already = session.getSpawnPoint();
        const point = { x: head.x, y: head.y, z: head.z, dimension };
        const moved =
            already === undefined ||
            already.x !== head.x ||
            already.y !== head.y ||
            already.z !== head.z ||
            already.dimension !== dimension;
        // Still slept in, and still standing where it was, while the bed stays the same.
        const kept =
            moved || already === undefined
                ? {}
                : {
                      ...(already.slept === undefined ? {} : { slept: already.slept }),
                      ...(already.standing === undefined ? {} : { standing: already.standing })
                  };
        const resolved =
            !moved && already?.slept === true
                ? resolveRespawn(point, {
                      minY: Number.NEGATIVE_INFINITY,
                      maxY: Number.POSITIVE_INFINITY,
                      isObstructed: (x, y, z) => suffocatesIn(blocks, { x, y, z }),
                      getBlockName: (x, y, z) => this.host.blockAt({ x, y, z }) ?? 'minecraft:air'
                  })
                : undefined;
        const standing = resolved?.kind === 'honored' ? resolved.position : undefined;
        session.setSpawnPoint({
            ...point,
            ...kept,
            ...(standing === undefined
                ? {}
                : { standing: { x: standing.getX(), y: standing.getY(), z: standing.getZ() } })
        });
        if (moved) void session.presenter.showSpawnSet();
    }

    /**
     * Records that the player slept in the bed that holds its spawn, which a Bedrock Dedicated
     * Server needs before a later click on the bed records where the player stands beside it.
     * @bdsSee respawn-at-lost-bed
     */
    private markSleptIn(session: Sleeper, head: ContentPosition): void {
        const spawn = session.getSpawnPoint();
        if (spawn === undefined || spawn.slept === true) return;
        if (spawn.x !== head.x || spawn.y !== head.y || spawn.z !== head.z) return;
        if (spawn.dimension !== this.host.dimension()) return;
        session.setSpawnPoint({ ...spawn, slept: true });
    }

    /**
     * Whether a monster near the bed keeps the player up: any of the types whose class is a
     * `Monster`, and a zombified piglin only while it is angry at the player.
     * @javaSee ServerPlayer.startSleepInBed
     * @javaSee ZombifiedPiglin.isPreventingPlayerRest
     */
    private monsterNear(runtime: EntityRuntime, player: DataEntity, bed: ContentPosition): boolean {
        const { min, max } = notSafeBoxOf(bed);
        return runtime.inBox(min, max).some((entity) => {
            if (entity.removed !== undefined || !PLAYER_REST_PREVENTERS.has(entity.identifier)) return false;
            if (entity.identifier !== RESTLESS_WHEN_ANGRY) return true;
            return entity.instance.hasComponent('minecraft:angry') && entity.body.target === player.id;
        });
    }

    /**
     * Gets a player out of bed: the players that see it watch it get up, its body stands beside
     * the bed, and its own client is put there. A player woken by morning wakes slowly, its
     * screen dark a little longer; one woken by anything else, at once.
     *
     * @param wakeImmediately - Whether the sleep counter starts again from 0 rather than from 100.
     * @param updateCount - Whether the count of sleepers is told again, which the night's skip,
     *   waking everybody at once, leaves out.
     * @javaSource ServerPlayer.stopSleepInBed
     * @javaSee Player.stopSleepInBed
     */
    public wake(session: Sleeper, wakeImmediately: boolean, updateCount: boolean): void {
        const runtime = this.host.runtime();
        const entity = this.entityOf(session);
        if (runtime === undefined || entity === undefined || entity.body.sleepingPos === undefined) return;
        this.host.showWakeUp(session.runtimeId);
        const stood = runtime.stopSleeping(entity);
        if (updateCount) this.update();
        session
            .getPlayer()
            .getComponents()
            .set('movement.sleepTimer', wakeImmediately ? 0 : DEEP_SLEEP_TICKS);
        const at = stood ?? entity.position;
        void session.presenter.showStoodUp({
            runtimeId: session.runtimeId,
            position: new Vector3(at.x, at.y + EYE_HEIGHT, at.z),
            pitch: entity.body.pitch,
            yaw: entity.body.yaw,
            headYaw: entity.body.yaw,
            onGround: true,
            mode: 'teleport',
            inputTick: 0n
        });
    }

    /** Each player, as the count reads it. */
    private counted(): { session: Sleeper; spectator: boolean; sleeping: boolean; sleptLongEnough: boolean }[] {
        return Array.from(this.host.sessions(), (session) => {
            const player = session.getPlayer();
            const sleeping = this.entityOf(session)?.body.sleepingPos !== undefined;
            return {
                session,
                spectator: player.gamemode === Gametype.SPECTATOR,
                sleeping,
                sleptLongEnough: sleeping && player.getComponents().get('movement.sleepTimer') >= DEEP_SLEEP_TICKS
            };
        });
    }

    /**
     * Counts the sleepers again, and tells every player of the world how it stands when it moved.
     * @javaSource ServerLevel.updateSleepingPlayerList
     * @javaSee ServerLevel.announceSleepStatus
     */
    public update(): void {
        const players = this.counted();
        if (players.length === 0) return;
        const before = this.count;
        this.count = sleepCountOf(players);
        if (!sleepCountChanged(before, this.count)) return;
        const percentage = this.percentage();
        if (!canSleepThroughNights(percentage)) return;
        const status = {
            sleeping: this.count.sleeping,
            needed: sleepersNeeded(percentage, this.count.active),
            skipping: enoughSleeping(this.count, percentage)
        };
        for (const { session } of players) void session.presenter.showSleepStatus(status);
    }

    /**
     * One tick of the world's sleep: the night passes once enough players have slept long enough,
     * and then each player's own sleep moves on. A sleeper whose bed is gone gets up at once, and
     * one whose bed rule no longer lets it sleep, as morning comes, gets up slowly.
     * @javaSee ServerLevel.tick
     * @javaSee Player.tick
     */
    public tick(): void {
        // A world with no entities has no player to sleep, and its sessions no components to read.
        if (this.host.runtime() === undefined) return;
        this.skipNight();
        for (const { session, sleeping } of this.counted()) this.tickPlayer(session, sleeping);
    }

    /**
     * Skips the night once enough players have slept long enough: the clock moves on to the
     * morning where the time advances, everybody wakes, and the rain stops where the weather does.
     * @javaSee ServerLevel.tick
     * @javaSource ServerLevel.wakeUpAllPlayers
     * @bdsSee sleep-through-night
     */
    private skipNight(): void {
        // A night needs at least one sleeper, whatever the rule says.
        if (this.count.sleeping === 0) return;
        const percentage = this.percentage();
        const players = this.counted();
        if (!enoughSleeping(this.count, percentage) || !enoughDeepSleeping(this.count, players, percentage)) return;
        // Everybody up before the clock moves, where Java moves the clock first: nothing between
        // the two reads either, and each goes out the moment it happens, so this is the order
        // Bedrock Dedicated Server sends them in, the wake-up ahead of the new time.
        this.count = { ...this.count, sleeping: 0 };
        for (const { session, sleeping } of players) if (sleeping) this.wake(session, false, false);
        if (this.host.gameRule(GameRules.DoDayLightCycle) !== false && this.host.hasClock()) {
            this.host.setDayTime(morningAfter(this.host.dayTime()));
        }
        if (this.host.gameRule(GameRules.DoWeatherCycle) !== false && this.host.raining()) {
            this.host.resetWeatherCycle();
        }
    }

    /**
     * One player's sleep for a tick: the counter climbs to 100 while it sleeps, and after it gets
     * up to 110, where it starts again.
     * @javaSee Player.tick
     * @javaSee LivingEntity.checkBedExists
     */
    private tickPlayer(session: Sleeper, sleeping: boolean): void {
        const components = session.getPlayer().getComponents();
        const timer = components.get('movement.sleepTimer');
        if (!sleeping) {
            if (timer > 0) components.set('movement.sleepTimer', timer + 1 >= WAKE_UP_TICKS ? 0 : timer + 1);
            return;
        }
        components.set('movement.sleepTimer', Math.min(DEEP_SLEEP_TICKS, timer + 1));
        const bed = this.entityOf(session)?.body.sleepingPos;
        const block = bed === undefined ? undefined : this.host.blockAt(bed);
        if (block === undefined || !isBed(block)) {
            this.wake(session, true, true);
            return;
        }
        if (!bedRuleAllows(this.ruleOf(block).canSleep, this.darkOutside())) this.wake(session, false, true);
    }
}
