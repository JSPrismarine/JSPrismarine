/**
 * The firework rocket in flight, as an entity of the store, transcribed from Java 26.3's
 * `FireworkRocketEntity`.
 *
 * Bedrock runs the rocket in its engine, and its file declares only a box and physics, so the
 * entity overlay's definition adds `jsprismarine:fireworks_rocket` with Java's numbers. A rocket
 * climbs, speeding up sideways as it goes, until its lifetime is up or it hits something, and
 * explodes. A rocket fired from a crossbow is shot at an angle and flies straight. A rocket a
 * gliding player sets off is attached to the player: it rides along, and the player's client
 * flies the boost.
 *
 * The explosions it carries are the `minecraft:fireworks` of the stack it was, kept in its spawn
 * data so every viewer is shown them from the moment it appears. How long it has flown, its
 * lifetime and whether it was shot at an angle are component state, which a save keeps, as
 * Java's `addAdditionalSaveData` keeps `Life`, `LifeTime` and `ShotAtAngle`. The entity it is
 * attached to is a runtime id, which means nothing in another session, so it is state that is
 * logged and never saved, as Java saves no attachment either.
 */
import type { EntityPosition } from '@jsprismarine/entities';
import { isRecord } from '@jsprismarine/entities';
import { defineComponentState, stateField } from '@jsprismarine/entities/componentState';

import type { DataEntity } from './DataEntity';
import type { SpawnOptions } from './scene';
import { PrismarineEntityErrors } from '@jsprismarine/errors/prismarine/entity';

/** The Bedrock type of every firework rocket in flight. */
export const FIREWORKS_ROCKET = 'minecraft:fireworks_rocket';

/** The host component that makes a data entity a firework rocket, and holds its tuning. */
export const FIREWORKS_ROCKET_COMPONENT = 'jsprismarine:fireworks_rocket';

/** The spawn data key the rocket's `minecraft:fireworks` is kept under. */
export const ROCKET_FIREWORKS = 'minecraft:fireworks';

/** Java does its blast arithmetic in floats. */
const float = Math.fround;

/** One rocket's flight: ticks flown, the tick it explodes after, and whether it flies straight. */
export const rocketState = defineComponentState(FIREWORKS_ROCKET_COMPONENT, {
    life: stateField.number,
    lifetime: stateField.number,
    shotAtAngle: stateField.boolean
});

/** The entity a rocket is attached to, by runtime id, which no save keeps. */
export const rocketAttachment = defineComponentState(
    `${FIREWORKS_ROCKET_COMPONENT}.attached`,
    { entity: stateField.number },
    { saved: false }
);

/** The numbers of `jsprismarine:fireworks_rocket`. */
export interface RocketTuning {
    /** Ticks of flight each stage of `flight_duration`, and one more stage, give: Java's 10. */
    readonly ticksPerFlight: number;
    /** The two bounds Java draws extra ticks of flight below, `nextInt(6) + nextInt(7)`. */
    readonly lifetimeSpread: readonly [number, number];
    /** The spread of a launch's sideways drift, Java's `triangle(0, 0.002297)`. */
    readonly launchSpread: number;
    /** A launch's climb, in blocks per tick. */
    readonly launchClimb: number;
    /** What a free rocket's sideways speed is multiplied by each tick it does not scrape a wall. */
    readonly acceleration: number;
    /** What a free rocket's climb gains each tick. */
    readonly climb: number;
    /** The damage a blast deals before its explosions add theirs. */
    readonly explosionDamage: number;
    /** The damage each explosion adds. */
    readonly damagePerExplosion: number;
    /** How far a blast reaches, in blocks. */
    readonly blastRadius: number;
}

const tunings = new WeakMap<object, RocketTuning>();

/**
 * The tuning a rocket's definition declares.
 * @throws {PrismarineEntityErrors.MissingItemComponent} When the definition has no host component.
 * @throws {PrismarineEntityErrors.ItemComponentFieldNotNumber} When it leaves a number out.
 */
export const rocketTuningOf = (entity: DataEntity): RocketTuning => {
    const params = entity.instance.componentParams(FIREWORKS_ROCKET_COMPONENT);
    if (!isRecord(params))
        throw new PrismarineEntityErrors.MissingItemComponent({
            identifier: entity.identifier,
            itemComponent: FIREWORKS_ROCKET_COMPONENT
        });
    const cached = tunings.get(params);
    if (cached !== undefined) return cached;

    const number = (key: string, value: unknown = params[key]): number => {
        if (typeof value !== 'number')
            throw new PrismarineEntityErrors.ItemComponentFieldNotNumber({
                itemComponent: FIREWORKS_ROCKET_COMPONENT,
                key
            });
        return value;
    };
    const spread: unknown[] = Array.isArray(params['lifetime_spread']) ? params['lifetime_spread'] : [];
    const read: RocketTuning = {
        ticksPerFlight: number('ticks_per_flight'),
        lifetimeSpread: [number('lifetime_spread', spread[0]), number('lifetime_spread', spread[1])],
        launchSpread: number('launch_spread'),
        launchClimb: number('launch_climb'),
        acceleration: number('acceleration'),
        climb: number('climb'),
        explosionDamage: number('explosion_damage'),
        damagePerExplosion: number('damage_per_explosion'),
        blastRadius: number('blast_radius')
    };
    tunings.set(params, read);
    return read;
};

/** Whether a data entity is a firework rocket this system runs. */
export const isFireworkRocket = (entity: DataEntity): boolean =>
    entity.instance.hasComponent(FIREWORKS_ROCKET_COMPONENT);

/**
 * The `minecraft:fireworks` a rocket's spawn data carries, or undefined for a rocket made from no
 * stack, as `/summon` makes one.
 */
export const rocketFireworksOf = (
    spawnData: Readonly<Record<string, unknown>> | undefined
): Readonly<Record<string, unknown>> | undefined => {
    const fireworks = spawnData?.[ROCKET_FIREWORKS];
    return isRecord(fireworks) ? fireworks : undefined;
};

/** How many explosions a rocket's `minecraft:fireworks` holds. */
export const explosionCountOf = (fireworks: Readonly<Record<string, unknown>> | undefined): number => {
    const explosions = fireworks?.['explosions'];
    return Array.isArray(explosions) ? explosions.length : 0;
};

/** How many stages of flight a rocket's `minecraft:fireworks` gives, 1 for a stack that says none. */
const flightOf = (fireworks: Readonly<Record<string, unknown>> | undefined): number => {
    const flight = fireworks?.['flight_duration'];
    return typeof flight === 'number' ? Math.trunc(flight) : 1;
};

/** The entity a rocket rides along with, or undefined for a rocket that flies free. */
export const rocketAttachedTo = (entity: DataEntity): number | undefined =>
    entity.instance.componentState.get(rocketAttachment)?.entity;

/** What a rocket hit along the way it moved this tick. */
export type RocketHit =
    { readonly kind: 'entity'; readonly id: number } | { readonly kind: 'block' } | { readonly kind: 'none' };

/** What {@link FireworkRockets} needs from the runtime and the server behind it. */
export interface FireworkRocketsHost {
    /** Creates one entity of the store, as `EntityRuntime.spawn` does. */
    spawn(identifier: string, at: EntityPosition, options: SpawnOptions): DataEntity | undefined;
    /** Takes an entity out of the store. */
    remove(id: number, reason: string): void;
    /** A number in [0, 1) from the world's random. */
    random(): number;
    /** A whole number in [0, bound) from the world's random. */
    randomInt(bound: number): number;
    /** An entity of the store, by runtime id. */
    byId(id: number): DataEntity | undefined;
    /** Whether an entity glides on an elytra. */
    isGliding(id: number): boolean;
    /**
     * Tells a glider's client how long the boost a rocket gives it lasts; the client flies it,
     * as it moves its own player.
     */
    boostGlider(id: number, ticks: number): void;
    /**
     * Finds what a rocket meets along `motion` from where it is, Java's
     * `ProjectileUtil.getHitResultOnMoveVector`, and moves it there with block collision when
     * `moves`, as Java's `move` does. `ignored` is never hit, which is the glider a rocket rides with.
     * @returns The first entity or block it meets, and whether its move scraped a wall.
     */
    move(
        rocket: DataEntity,
        motion: EntityPosition,
        moves: boolean,
        ignored: number | undefined
    ): { readonly hit: RocketHit; readonly horizontalCollision: boolean };
    /** Plays the launch at a rocket, as its first tick does. */
    launched(rocket: DataEntity): void;
    /** Shows a rocket's explosion to everyone who sees it: the burst of its stars, or a pop. */
    exploded(rocket: DataEntity): void;
    /** The living entities whose feet are within `radius` of a point, players included. */
    livingNear(center: EntityPosition, radius: number): readonly DataEntity[];
    /** Whether a straight line between two points passes through no block that blocks movement. */
    clear(from: EntityPosition, to: EntityPosition): boolean;
    /** Deals a blast's damage to one entity, answerable to the rocket's owner. */
    hurt(target: DataEntity, amount: number, rocket: DataEntity): void;
}

/** How one rocket starts. */
export interface RocketLaunch {
    /** The `minecraft:fireworks` of the stack the rocket was, or undefined for none. */
    readonly fireworks?: Readonly<Record<string, unknown>> | undefined;
    /** The entity that set it off, which its blast is answerable to. */
    readonly owner?: number | undefined;
    /** The glider it rides along with, for a rocket set off while gliding. */
    readonly attachedTo?: number | undefined;
    /** Whether it flies straight, as one a crossbow fires does. */
    readonly shotAtAngle?: boolean;
    /** Its velocity, for a rocket shot from a crossbow or a dispenser; a launch's own otherwise. */
    readonly velocity?: EntityPosition;
}

/** The firework rockets of one runtime, and the system that flies each of them once a tick. */
export class FireworkRockets {
    /**
     * The rockets that scraped a wall on their last move, Java's `horizontalCollision`. Kept for
     * one tick only, as Java's field is set by every move, so it needs no saving.
     */
    private readonly horizontalCollision = new Set<number>();

    public constructor(private readonly host: FireworkRocketsHost) {}

    /**
     * Sets a rocket off: Java's `FireworkRocketEntity` constructors, which draw its lifetime from
     * its flight and its launch drift, and attach it to a glider when one set it off.
     * @param at - Where it starts.
     * @returns The rocket, or undefined when the content declares no firework rocket.
     *
     * @javaSource FireworkRocketEntity.<init>(Lnet/minecraft/world/level/Level;DDDLnet/minecraft/world/item/ItemStack;)V
     */
    public launch(at: EntityPosition, launch: RocketLaunch): DataEntity | undefined {
        const { fireworks, owner, attachedTo } = launch;
        const entity = this.host.spawn(FIREWORKS_ROCKET, at, {
            ...(fireworks === undefined ? {} : { data: { [ROCKET_FIREWORKS]: fireworks } }),
            ...(owner === undefined ? {} : { ownerId: owner }),
            prepare: (prepared) => {
                if (!isFireworkRocket(prepared)) return;
                const tuning = rocketTuningOf(prepared);
                prepared.body.velocity = launch.velocity ?? this.launchVelocity(tuning);
                prepared.instance.componentState.set(rocketState, {
                    life: 0,
                    lifetime: this.lifetimeOf(tuning, fireworks),
                    shotAtAngle: launch.shotAtAngle === true
                });
            }
        });
        // A pack's own rocket without the host component has nothing to fly it by.
        if (entity !== undefined && !isFireworkRocket(entity)) {
            this.host.remove(entity.id, 'invalid_spawn_data');
            return undefined;
        }
        if (entity === undefined || attachedTo === undefined) return entity;
        // Written once the rocket is in the store, so the write is logged and a viewer the replica
        // shows the rocket to sees what it rides with. The state the rocket enters with is its
        // saved form, which leaves the attachment out.
        entity.instance.componentState.set(rocketAttachment, { entity: attachedTo });
        if (this.host.isGliding(attachedTo)) {
            const state = entity.instance.componentState.get(rocketState);
            if (state !== undefined) this.host.boostGlider(attachedTo, state.lifetime);
        }
        return entity;
    }

    /**
     * One tick of a rocket, Java's `FireworkRocketEntity.tick` in its order: an attached rocket
     * rides with its glider, a free one speeds up and moves, a hit ends it, the first tick plays
     * the launch, and once its life passes its lifetime it explodes.
     *
     * @javaSource FireworkRocketEntity.tick
     */
    public update(entity: DataEntity): void {
        const tuning = rocketTuningOf(entity);
        // A rocket made without a launch, as `/summon` makes one, has Java's `EntityType`
        // constructor's lifetime of 0, so it pops on its first tick.
        const state = entity.instance.componentState.get(rocketState) ?? { life: 0, lifetime: 0, shotAtAngle: false };
        const attachedTo = rocketAttachedTo(entity);
        const glider = attachedTo === undefined ? undefined : this.host.byId(attachedTo);

        let hit: RocketHit;
        if (attachedTo !== undefined) {
            // The glider's own client flies the boost (`boostGlider`), so the rocket only keeps up.
            // Java draws it at the hand holding a rocket; the body is where it hurts from.
            if (glider !== undefined) {
                entity.position = { ...glider.position };
                entity.body.velocity = { ...glider.body.velocity };
            }
            hit = this.host.move(entity, entity.body.velocity, false, attachedTo).hit;
        } else {
            const motion = entity.body.velocity;
            const accelerated = state.shotAtAngle
                ? motion
                : this.accelerated(motion, tuning, this.horizontalCollision.has(entity.id));
            const moved = this.host.move(entity, accelerated, true, undefined);
            if (moved.horizontalCollision) this.horizontalCollision.add(entity.id);
            else this.horizontalCollision.delete(entity.id);
            hit = moved.hit;
            // Java's `move` may stop the body against a wall, and the tick puts the velocity back.
            entity.body.velocity = accelerated;
        }

        if (hit.kind === 'entity' || (hit.kind === 'block' && this.hasExplosions(entity))) {
            this.explode(entity, tuning, glider);
            return;
        }

        const velocity = entity.body.velocity;
        const here = entity.position;
        entity.body.lookAt({ x: here.x + velocity.x, y: here.y + velocity.y, z: here.z + velocity.z });
        if (state.life === 0) this.host.launched(entity);
        const life = state.life + 1;
        entity.instance.componentState.set(rocketState, { ...state, life });
        if (life > state.lifetime) this.explode(entity, tuning, glider);
    }

    /** Forgets what the system kept beside a rocket that left the store. */
    public forget(id: number): void {
        this.horizontalCollision.delete(id);
    }

    /** A launch's drift and climb, Java's `setDeltaMovement(triangle(...), 0.05, triangle(...))`. */
    private launchVelocity(tuning: RocketTuning): EntityPosition {
        const triangle = (spread: number) => spread * (this.host.random() - this.host.random());
        return { x: triangle(tuning.launchSpread), y: tuning.launchClimb, z: triangle(tuning.launchSpread) };
    }

    /** Java's `lifetime = 10 * (1 + flight) + nextInt(6) + nextInt(7)`. */
    private lifetimeOf(tuning: RocketTuning, fireworks: Readonly<Record<string, unknown>> | undefined): number {
        const stages = 1 + (fireworks === undefined ? 0 : flightOf(fireworks));
        const [first, second] = tuning.lifetimeSpread;
        return tuning.ticksPerFlight * stages + this.host.randomInt(first) + this.host.randomInt(second);
    }

    /** A free rocket's next velocity: faster sideways unless it scrapes a wall, and climbing. */
    private accelerated(motion: EntityPosition, tuning: RocketTuning, scraping: boolean): EntityPosition {
        const sideways = scraping ? 1 : tuning.acceleration;
        return { x: motion.x * sideways, y: motion.y + tuning.climb, z: motion.z * sideways };
    }

    private hasExplosions(entity: DataEntity): boolean {
        return explosionCountOf(rocketFireworksOf(entity.spawnData)) > 0;
    }

    /**
     * Java's `explode`: the blast's damage, the burst every viewer sees, and the rocket gone.
     *
     * Java shows the burst before it deals the damage. Here the damage comes first: a blow can
     * throw, which undoes the whole update, and the burst is sent to clients at once, where an
     * undo cannot reach it. Both land in the same tick, so a client sees no difference.
     *
     * @javaSource FireworkRocketEntity.explode
     */
    private explode(entity: DataEntity, tuning: RocketTuning, glider: DataEntity | undefined): void {
        this.dealExplosionDamage(entity, tuning, glider);
        this.host.exploded(entity);
        this.forget(entity.id);
        this.host.remove(entity.id, 'discarded');
    }

    /**
     * A rocket with explosions hurts what is near it when it goes: its glider for the whole of it,
     * and every other living entity within five blocks it can see the feet or the middle of, less
     * the farther it is. A rocket with no explosions hurts nobody.
     *
     * @javaSource FireworkRocketEntity.dealExplosionDamage
     */
    private dealExplosionDamage(entity: DataEntity, tuning: RocketTuning, glider: DataEntity | undefined): void {
        const explosions = explosionCountOf(rocketFireworksOf(entity.spawnData));
        if (explosions === 0) return;
        const damage = float(tuning.explosionDamage + explosions * tuning.damagePerExplosion);
        if (glider !== undefined) this.host.hurt(glider, damage, entity);

        const center = entity.position;
        const radius = tuning.blastRadius;
        for (const target of this.host.livingNear(center, radius)) {
            if (target.id === glider?.id || target.id === entity.id) continue;
            const distance = Math.hypot(
                target.position.x - center.x,
                target.position.y - center.y,
                target.position.z - center.z
            );
            if (distance > radius) continue;
            // The feet, then halfway up the body: one clear line of the two is enough.
            const seen = [0, 1].some((step) =>
                this.host.clear(center, {
                    x: target.position.x,
                    y: target.position.y + target.facts.box.height * 0.5 * step,
                    z: target.position.z
                })
            );
            if (!seen) continue;
            this.host.hurt(target, float(damage * float(Math.sqrt((radius - float(distance)) / radius))), entity);
        }
    }
}
