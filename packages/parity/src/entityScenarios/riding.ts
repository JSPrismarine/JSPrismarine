import { CommandSyntaxException } from '@jsprismarine/brigadier';
import { createCommandSource, registerVanillaCommands } from '@jsprismarine/commands';
import type { EntityRef } from '@jsprismarine/commands/host';
import { testCommandHost } from '@jsprismarine/commands/testing';
import type { EntityPosition } from '@jsprismarine/entities';
import { loadJavaEnglish } from '@jsprismarine/prismarine/advancement/javaEnglish';
import { ActorFlags } from '@jsprismarine/minecraft/ActorFlags';
import { actorMetadataProjection } from '@jsprismarine/prismarine/entity/data/actorMetadata';
import type { DataEntity } from '@jsprismarine/prismarine/entity/data/DataEntity';
import { dimensionChangingDelayOf } from '@jsprismarine/prismarine/entity/PortalContact';
import { Item } from '@jsprismarine/prismarine/item/Item';
import { messageTextOf } from '@jsprismarine/text/messageText';

import type { BehaviorScenario } from '../behaviorScenarios.ts';
import type { RealStack } from '../serverStack.ts';
import { serverContent } from '../serverStack.ts';
import {
    javaAncestry,
    javaEntityClassName,
    javaMethodOf,
    numberBeforeWrite,
    numberNear,
    pushedNumbers
} from './javaEntityCode.ts';
import { SANDBOX_ORIGIN, inSandbox } from './sandbox.ts';
import type { EntitySubject } from './subjects.ts';
import { componentValues, javaEntityIds, mappedEntity } from './subjects.ts';

/**
 * Riding a vehicle: what a boat or a minecart takes on board by touch, a player pushing the
 * minecart it rides, how long a vehicle refuses portals after one, `/ride`, a horse rearing and a
 * camel dashing. Each scenario runs
 * the server's entity runtime and reads Java's side from the pinned jar and its datapack.
 */

/** The wood a Java boat or raft is made of, by its entity id: `minecraft:spruce_chest_boat` is spruce. */
const woodOf = (javaId: string): string | undefined => /^minecraft:(.+?)_(?:chest_)?(?:boat|raft)$/.exec(javaId)?.[1];

/** The subjects for the Java entity types the server runs among the given ones. */
const subjectsOf = (javaIds: readonly string[]): readonly EntitySubject[] =>
    javaIds.flatMap((javaId) => mappedEntity(javaId) ?? []);

/** Every Java boat and raft, chest ones included. */
const boatSubjects = (): readonly EntitySubject[] =>
    subjectsOf(javaEntityIds().filter((javaId) => woodOf(javaId) !== undefined));

/** Where a scenario stands something, `dx` blocks east of the sandbox's entity. */
const east = (dx: number): EntityPosition => ({ ...SANDBOX_ORIGIN, x: SANDBOX_ORIGIN.x + dx });

/** The Java classes every boat and raft, and every minecart, extend, and the vehicle class above both. */
const ABSTRACT_BOAT = 'net/minecraft/world/entity/vehicle/boat/AbstractBoat';
const ABSTRACT_MINECART = 'net/minecraft/world/entity/vehicle/minecart/AbstractMinecart';
const VEHICLE_ENTITY = 'net/minecraft/world/entity/vehicle/VehicleEntity';

/** The id the scenarios' player is filed under. */
const RIDER = 930_101;

/** The first Java entity type in an entity type tag that the server runs, other than the player. */
const taggedMob = (tag: string): string | undefined =>
    serverContent()
        .tags.members('entity_type', tag)
        .filter((javaId) => javaId !== 'minecraft:player')
        .map((javaId) => mappedEntity(javaId)?.bedrock)
        .find((bedrock) => bedrock !== undefined);

/** Lays an east-west rail under the sandbox's floor row, from three blocks west to three east. */
const layRails = (stack: RealStack): void => {
    for (let dx = -3; dx <= 3; dx += 1)
        stack.world.setBlock(
            { x: Math.floor(SANDBOX_ORIGIN.x) + dx, y: SANDBOX_ORIGIN.y, z: Math.floor(SANDBOX_ORIGIN.z) },
            'minecraft:rail',
            { rail_direction: 1 }
        );
};

/** The Java types whose class extends a Java class, by its simple name, that the server runs. */
const subjectsExtending = (simpleName: string): readonly EntitySubject[] =>
    subjectsOf(
        javaEntityIds().filter((javaId) => {
            try {
                return javaAncestry(javaEntityClassName(javaId)).includes(simpleName);
            } catch {
                // A type with no class of its own in the jar, such as the player.
                return false;
            }
        })
    );

/** Grows a sandboxed mount up and saddles it, which a summoned foal or a bare camel needs. */
const saddled = (stack: RealStack, mount: DataEntity): boolean => {
    mount.instance.raise('minecraft:ageable_grow_up', 'self', 'parity');
    stack.runtime.tick(0);
    stack.runtime.writeInventorySlot(mount, 0, new Item({ name: 'minecraft:saddle', count: 1 }));
    stack.runtime.tick(0);
    return mount.instance.hasComponent('minecraft:is_saddled');
};

/** Fills in a Java English string's `%s` placeholders in order. */
const format = (text: string, ...values: readonly string[]): string => {
    let next = 0;
    return text.replaceAll('%s', () => values[next++] ?? '');
};

/** The scenarios of riding. */
export const ridingScenarios: readonly BehaviorScenario<EntitySubject>[] = [
    {
        name: 'boat-seats-what-it-touches',
        java: 'A boat seats a living mob narrower than it that it touches while it has a seat free and no player steers it, but never one in the cannot_be_pushed_onto_boats tag.',
        reference:
            'Java AbstractBoat.tick (getEntities with EntitySelector.pushableBy, then startRiding), AbstractBoat.hasEnoughSpaceFor and the cannot_be_pushed_onto_boats entity type tag, read from the pinned jar and datapack',
        subjects: boatSubjects,
        idOf: (subject) => subject.javaId,
        aspects: () => ['minecraft:rideable'],
        run: (subject) => {
            const refused = taggedMob('minecraft:cannot_be_pushed_onto_boats');
            if (refused === undefined) return 'no mob the server runs is in cannot_be_pushed_onto_boats';
            const outcome = inSandbox(subject.bedrock, 'air', (sandbox) => {
                const { runtime } = sandbox.stack;
                // Every boat runs one definition, whatever its wood, so the sandbox's own is the boat.
                const boat = sandbox.entity;
                const cow = runtime.spawn('minecraft:cow', east(0.9));
                const other = runtime.spawn(refused, east(-0.9));
                if (cow === undefined || other === undefined) return 'the sandbox could not put mobs beside it';
                sandbox.tick(2);
                return {
                    cow: runtime.vehicleIdOf(cow.id) === boat.id,
                    refused: runtime.vehicleIdOf(other.id) === boat.id
                };
            });
            if (typeof outcome === 'string') return outcome;
            const differences: string[] = [];
            if (!outcome.cow) differences.push('a cow it touches stays off it, where Java seats it');
            if (outcome.refused) differences.push(`a ${refused} it touches gets on, where Java's tag keeps it off`);
            return differences.length === 0 ? undefined : differences.join('; ');
        }
    },
    {
        name: 'minecart-seats-what-it-runs-into',
        java: 'A rideable minecart moving at 0.1 a tick or more seats a mob it runs into while it carries nobody; one at rest seats nothing.',
        reference:
            'Java OldMinecartBehavior.pushAndPickupEntities (MINECART_RIDABLE_THRESHOLD 0.01, then startRiding for anything but a player, an iron golem or a minecart), read from the pinned jar',
        subjects: () => subjectsOf(['minecraft:minecart']),
        idOf: (subject) => subject.javaId,
        aspects: () => ['minecraft:rideable'],
        run: (subject) => {
            const outcome = inSandbox(subject.bedrock, 'air', (sandbox) => {
                const { runtime } = sandbox.stack;
                layRails(sandbox.stack);
                const cart = sandbox.entity;
                const resting = runtime.spawn('minecraft:cow', east(-0.75));
                if (resting === undefined) return 'the sandbox could not put a cow beside it';
                sandbox.tick(1);
                const atRest = runtime.vehicleIdOf(resting.id) === cart.id;
                runtime.remove(resting.id, 'body removed');

                const ahead = runtime.spawn('minecraft:cow', east(1.5));
                if (ahead === undefined) return 'the sandbox could not put a cow ahead of it';
                cart.body.velocity = { x: 0.4, y: 0, z: 0 };
                let seated = false;
                for (let tick = 0; tick < 10 && !seated; tick += 1) {
                    sandbox.tick(1);
                    seated = runtime.vehicleIdOf(ahead.id) === cart.id;
                }
                return { atRest, seated };
            });
            if (typeof outcome === 'string') return outcome;
            const differences: string[] = [];
            if (outcome.atRest) differences.push('a cart at rest seats a cow beside it, where Java seats nothing');
            if (!outcome.seated)
                differences.push('a moving cart runs into a cow and leaves it off, where Java seats it');
            return differences.length === 0 ? undefined : differences.join('; ');
        }
    },
    {
        name: 'minecart-rider-pushes',
        java: 'A player sitting in a minecart on a rail and holding the forward key pushes the cart a thousandth of a block a tick faster while it moves slower than 0.1, so it starts rolling the way the player faces.',
        reference:
            'Java OldMinecartBehavior.moveAlongTrack (getLastClientMoveIntent of a Player first passenger, added times 0.001 while horizontalDistanceSqr is under 0.01) and ServerPlayer.getLastClientMoveIntent, read from the pinned jar',
        subjects: () => subjectsOf(['minecraft:minecart']),
        idOf: (subject) => subject.javaId,
        aspects: () => ['minecraft:rideable', 'minecraft:rail_movement'],
        run: (subject) => {
            const moved = inSandbox(subject.bedrock, 'air', (sandbox) => {
                const { runtime, world } = sandbox.stack;
                layRails(sandbox.stack);
                const cart = sandbox.entity;
                const player = runtime.spawnPlayer(RIDER, east(1));
                if (player === undefined) return 'the sandbox could not put a player in it';
                world.players = [{ id: player.id, identifier: player.identifier, position: player.position }];
                if (!runtime.board(player.id, cart.id)) return 'the sandbox could not seat a player in it';
                // Facing east, a yaw of -90.
                player.body.yaw = -90;
                runtime.setMoveKeys(player.id, { forward: true, backward: false, left: false, right: false });
                const from = cart.position.x;
                sandbox.tick(20);
                return cart.position.x - from;
            });
            if (typeof moved === 'string') return moved;
            return moved > 0.01
                ? undefined
                : `a player pressing forward moves the cart ${moved.toFixed(4)} blocks in 20 ticks, where Java's starts rolling`;
        }
    },
    {
        name: 'vehicle-portal-cooldown',
        java: 'A boat, a raft or a minecart refuses portals for 10 ticks after it goes through one, as a player does, where other entities wait 300.',
        reference:
            'Java VehicleEntity.getDimensionChangingDelay (10) and Entity.getDimensionChangingDelay (the first passenger player delay, else 300), read from the pinned jar',
        subjects: () =>
            subjectsOf(javaEntityIds().filter((javaId) => woodOf(javaId) !== undefined || javaId.endsWith('minecart'))),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const vehicleClass = woodOf(subject.javaId) === undefined ? ABSTRACT_MINECART : ABSTRACT_BOAT;
            if (!javaAncestry(vehicleClass).includes('VehicleEntity'))
                return "Java's boats and minecarts are no longer VehicleEntity";
            const found = javaMethodOf(VEHICLE_ENTITY, 'getDimensionChangingDelay');
            const java = found === undefined ? undefined : pushedNumbers(found.method).at(-1);
            if (java === undefined) return "Java's VehicleEntity no longer has a delay of its own";
            const families = inSandbox(subject.bedrock, 'air', ({ entity }) => entity.instance.families());
            if (typeof families === 'string') return families;
            const server = dimensionChangingDelayOf({
                vehicle: families.includes('boat') || families.includes('minecart'),
                playerInFront: false
            });
            return server === java ? undefined : `it refuses portals for ${server} ticks, where Java's waits ${java}`;
        }
    },
    {
        name: 'ride-command',
        java: "/ride mounts a player on a vehicle past its seat checks and dismounts it, and refuses with Java's messages a rider already riding, a player as the vehicle and a rider that rides nothing.",
        reference:
            'Java RideCommand.mount and RideCommand.dismount with the commands.ride strings of en_us.json, read from the pinned jar',
        subjects: () => subjectsOf(['minecraft:oak_boat']),
        idOf: (subject) => subject.javaId,
        aspects: () => ['minecraft:rideable'],
        run: (subject) => {
            const english = loadJavaEnglish();
            const mounted = english.get('commands.ride.mount.success');
            const already = english.get('commands.ride.already_riding');
            const dismounted = english.get('commands.ride.dismount.success');
            const notRiding = english.get('commands.ride.not_riding');
            const players = english.get('commands.ride.mount.failure.cant_ride_players');
            if (
                mounted === undefined ||
                already === undefined ||
                dismounted === undefined ||
                notRiding === undefined ||
                players === undefined
            )
                return "Java's en_us.json is not in the cache";
            const answers = inSandbox(subject.bedrock, 'air', (sandbox) => {
                const { runtime } = sandbox.stack;
                const boat = sandbox.entity;
                const player = runtime.spawnPlayer(RIDER, east(1));
                if (player === undefined) return 'the sandbox could not set up a rider';
                const refs: Record<string, EntityRef> = {
                    Rider: refOf(player, 'Rider', true),
                    Boat: refOf(boat, 'Boat', false)
                };
                const byId = new Map(Object.values(refs).map((ref) => [ref.id, ref]));
                const host = testCommandHost({
                    entities: {
                        select: (selector) => {
                            const ref = selector.literal === undefined ? undefined : refs[selector.literal];
                            return ref === undefined ? [] : [ref];
                        },
                        vehicleOf: (entity) => {
                            const vehicle = runtime.vehicleIdOf(Number(entity.id));
                            return vehicle === undefined ? undefined : byId.get(String(vehicle));
                        },
                        ride: (rider, vehicle) =>
                            vehicle === undefined
                                ? runtime.leaveVehicle(Number(rider.id))
                                : runtime.board(Number(rider.id), Number(vehicle.id), true)
                    }
                });
                const answer = (line: string): string => {
                    const said: string[] = [];
                    const source = createCommandSource({
                        host,
                        permissionLevel: 4,
                        onFeedback: (message) => said.push(messageTextOf(message)),
                        onError: (message) => said.push(messageTextOf(message))
                    });
                    try {
                        registerVanillaCommands('java').getDispatcher().execute(line, source);
                    } catch (error) {
                        if (!(error instanceof CommandSyntaxException)) throw error;
                        return error.getMessage();
                    }
                    return said[0] ?? '';
                };
                return [
                    [answer('ride Rider mount Boat'), format(mounted, 'Rider', 'Boat')],
                    [answer('ride Rider mount Boat'), format(already, 'Rider', 'Boat')],
                    [answer('ride Rider dismount'), format(dismounted, 'Rider', 'Boat')],
                    [answer('ride Rider dismount'), format(notRiding, 'Rider')],
                    [answer('ride Boat mount Rider'), players]
                ] as const;
            });
            if (typeof answers === 'string') return answers;
            const differences = answers
                .filter(([server, java]) => server !== java)
                .map(([server, java]) => `it answers "${server}", where Java answers "${java}"`);
            return differences.length === 0 ? undefined : differences.join('; ');
        }
    },
    {
        name: 'ride-command-without-rideable',
        java: '/ride mounts a player on a mob that has no seats of its own, such as an iron golem or a villager, and the player stays on it.',
        reference:
            "Java RideCommand.mount, which calls Entity.startRiding with force, so canAddPassenger is never asked; Entity.getPassengerAttachmentPoint, whose default is the top of the vehicle's box",
        subjects: () =>
            subjectsOf(['minecraft:iron_golem', 'minecraft:villager', 'minecraft:creeper']).filter(
                (subject) => componentValues(subject.bedrock, 'minecraft:rideable').length === 0
            ),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const outcome = inSandbox(subject.bedrock, 'air', (sandbox) => {
                const { runtime, world } = sandbox.stack;
                const mob = sandbox.entity;
                const player = runtime.spawnPlayer(RIDER, east(1));
                if (player === undefined) return 'the sandbox could not set up a rider';
                world.players = [{ id: player.id, identifier: player.identifier, position: player.position }];
                const mounted = runtime.board(player.id, mob.id, true);
                sandbox.tick(20);
                return { mounted, stayed: runtime.vehicleIdOf(player.id) === mob.id };
            });
            if (typeof outcome === 'string') return outcome;
            if (!outcome.mounted) return '/ride refuses to seat a player on it, where Java seats one';
            return outcome.stayed ? undefined : 'the player is thrown off it, where Java keeps it seated';
        }
    },
    {
        name: 'horse-rears',
        java: 'A horse, donkey, mule, skeleton horse or zombie horse stands on its hind legs for 20 ticks once it gets mad, as a failed taming leaves it; a llama or a camel never does.',
        reference:
            'Java AbstractHorse.makeMad, AbstractHorse.standIfPossible (setStanding(20)), AbstractHorse.tick (standCounter) and the canPerformRearing overrides of Llama and Camel, read from the pinned jar',
        subjects: () => subjectsExtending('AbstractHorse'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const className = javaEntityClassName(subject.javaId);
            const rearing = javaMethodOf(className, 'canPerformRearing');
            const stand = javaMethodOf(className, 'standIfPossible');
            const ticks = stand === undefined ? undefined : numberNear(stand.method, '.setStanding', 'before');
            if (rearing === undefined || ticks === undefined) return "Java's AbstractHorse no longer rears this way";
            const java = pushedNumbers(rearing.method)[0] === 1 ? ticks : 0;
            const stood = inSandbox(subject.bedrock, 'air', (sandbox) => {
                sandbox.stack.runtime.makeMad(sandbox.entity.body);
                let count = 0;
                while (sandbox.entity.body.standTicks > 0 && count < ticks * 2) {
                    sandbox.tick(1);
                    count += 1;
                }
                return count;
            });
            if (typeof stood === 'string') return stood;
            return stood === java ? undefined : `it stands for ${stood} ticks once mad, where Java's stands ${java}`;
        }
    },
    {
        name: 'camel-dashes',
        java: "A saddled camel dashes on its rider's jump and refuses another until its 55-tick cooldown runs out.",
        reference:
            'Java Camel.handleStartJump (setDashing), Camel.onPlayerJump (dashCooldown > 0 refuses), Camel.executeRidersJump (dashCooldown = 55) and Camel.tick, read from the pinned jar',
        subjects: () => subjectsExtending('Camel'),
        idOf: (subject) => subject.javaId,
        aspects: () => ['minecraft:dash_action'],
        run: (subject) => {
            const execute = javaMethodOf(javaEntityClassName(subject.javaId), 'executeRidersJump');
            const java = execute === undefined ? undefined : numberBeforeWrite(execute.method, 'Camel.dashCooldown');
            if (java === undefined) return "Java's Camel no longer sets a dash cooldown";
            const outcome = inSandbox(subject.bedrock, 'air', (sandbox) => {
                const { runtime, world } = sandbox.stack;
                const camel = sandbox.entity;
                if (!saddled(sandbox.stack, camel)) return 'the sandbox could not saddle it';
                const player = runtime.spawnPlayer(RIDER, east(1));
                if (player === undefined) return 'the sandbox could not put a player on it';
                world.players = [{ id: player.id, identifier: player.identifier, position: player.position }];
                if (!runtime.board(player.id, camel.id, true)) return 'the sandbox could not seat a player on it';
                const dashed = runtime.startRidingJump(player.id, 80) && camel.body.dashing;
                const again = runtime.startRidingJump(player.id, 80);
                let cooldown = 0;
                while (!runtime.startRidingJump(player.id, 80) && cooldown < java * 2) {
                    sandbox.tick(1);
                    cooldown += 1;
                }
                return { dashed, again, cooldown };
            });
            if (typeof outcome === 'string') return outcome;
            const differences: string[] = [];
            if (!outcome.dashed) differences.push("it does not dash on its rider's jump, where Java's does");
            if (outcome.again) differences.push('it dashes again at once, where Java waits out its cooldown');
            if (outcome.cooldown !== java)
                differences.push(`it can dash again after ${outcome.cooldown} ticks, where Java's waits ${java}`);
            return differences.length === 0 ? undefined : differences.join('; ');
        }
    },
    {
        name: 'mount-stance-shown-to-bedrock',
        java: "A client watching a rearing horse or a camel that dashed is shown it in the mount's entity data: a Java client AbstractHorse's stand flag and Camel's DASH, a Bedrock client the STANDING flag while the horse stands and HAS_DASH_COOLDOWN until the camel can dash again, as the pinned Bedrock Dedicated Servers send them.",
        reference:
            'Java AbstractHorse.setStanding (setFlag(32)) and Camel.setDashing (entityData DASH); the rear-horse and dash-camel exchanges under packages/bedrock-data/src/jsp/v<protocol>/exchanges',
        subjects: () => subjectsOf(['minecraft:horse', 'minecraft:camel']),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const shown = inSandbox(subject.bedrock, 'air', (sandbox) => {
                const mount = sandbox.entity;
                const flag = (id: number): boolean | undefined =>
                    actorMetadataProjection(mount).flags.find((projection) => projection.flag === id)?.value;
                if (subject.javaId === 'minecraft:camel') {
                    mount.body.dashing = true;
                    // Any cooldown left at all, which a dash starts at its full length.
                    mount.body.dashCooldown = 1;
                    return flag(ActorFlags.HAS_DASH_COOLDOWN) === true;
                }
                mount.body.standTicks = 20;
                return flag(ActorFlags.STANDING) === true;
            });
            if (typeof shown === 'string') return shown;
            return shown
                ? undefined
                : 'a Bedrock client watching it is sent nothing of its stand or its dash, where a Java client sees it';
        }
    }
];

/** A command's reference to an entity of the sandbox, by its runtime id. */
const refOf = (entity: DataEntity, name: string, isPlayer: boolean): EntityRef => ({
    id: String(entity.id),
    type: entity.identifier,
    name,
    isPlayer,
    position: entity.position,
    rotation: { yaw: entity.body.yaw, pitch: entity.body.pitch },
    dimension: 'minecraft:overworld'
});
