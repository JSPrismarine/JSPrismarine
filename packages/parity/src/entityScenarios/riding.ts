import { CommandSyntaxException } from '@jsprismarine/brigadier';
import { createCommandSource, registerVanillaCommands } from '@jsprismarine/commands';
import type { EntityRef } from '@jsprismarine/commands/host';
import { testCommandHost } from '@jsprismarine/commands/testing';
import type { EntityPosition } from '@jsprismarine/entities';
import { loadJavaEnglish } from '@jsprismarine/prismarine/advancement/javaEnglish';
import type { DataEntity } from '@jsprismarine/prismarine/entity/data/DataEntity';
import { dimensionChangingDelayOf } from '@jsprismarine/prismarine/entity/PortalContact';

import type { BehaviorScenario } from '../behaviorScenarios.ts';
import type { RealStack } from '../serverStack.ts';
import { serverContent } from '../serverStack.ts';
import { javaAncestry, javaMethodOf, pushedNumbers } from './javaEntityCode.ts';
import { SANDBOX_ORIGIN, inSandbox } from './sandbox.ts';
import type { EntitySubject } from './subjects.ts';
import { javaEntityIds, mappedEntity } from './subjects.ts';

/**
 * Riding a vehicle: what a boat or a minecart takes on board by touch, a player pushing the
 * minecart it rides, how long a vehicle refuses portals after one, and `/ride`. Each scenario runs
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
                        onFeedback: (message) => said.push(message),
                        onError: (message) => said.push(message)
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
