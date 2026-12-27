/**
 * An exchange: what a server sends a client in answer to one thing the client does, recorded so
 * that the same steps can run against the pinned Bedrock Dedicated Server of each protocol and
 * against JSPrismarine, and the two compared
 * ([the verification plan](../../../../docs/plans/bedrock-version-verification.md)).
 *
 * A scenario says what the client does and which of the server's packets it is about. The capture
 * pass drives a client through it against a pinned server and writes what that server sent; the
 * replay drives the same scenario against JSPrismarine and compares.
 */
import { ClientErrors } from '@jsprismarine/errors/client';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import { ActorDataID } from '@jsprismarine/minecraft/ActorDataID';
import { Metadata } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';
import type { PlayerAuthInputData } from '@jsprismarine/protocol/bedrock/wire/structures/PlayerAuthInput';

import type Client from '../Client';
import type ClientWorld from '../ClientWorld';
import type { DecodedPacket } from '../net/ClientPacketRegistry';

/** A second player, joined for a scenario about what a player watching another is sent. */
export interface ExchangeWatcher {
    /** The watcher's client, joined and spawned. */
    readonly client: Client;
    /** What the watcher's client knows from the packets it was sent. */
    readonly world: ClientWorld;
    /** The name the watcher joined with, which a command names it by. */
    readonly name: string;
}

/** What a scenario's steps can do. A capture and a replay each implement it for their server. */
export interface ExchangeDriver {
    /** The client, joined and spawned. */
    readonly client: Client;
    /** What the client knows from the packets it was sent. */
    readonly world: ClientWorld;
    /** The name the client joined with, which a command names the player by. */
    readonly name: string;
    /** Runs a command at the server's console and waits for it to be answered. */
    command(line: string): Promise<void>;
    /** Lets `ticks` server ticks pass, reporting the client's input each one, as a client does. */
    wait(ticks: number): Promise<void>;
    /**
     * Holds `inputs` down in every input from now until the next call, as a player holds a boat's
     * paddles; an empty list lets go of them all.
     */
    hold(inputs: readonly PlayerAuthInputData[]): void;
    /**
     * Waits a tick at a time until `condition` holds.
     * @throws Error naming `what` when it never does.
     */
    until(condition: () => boolean, what: string): Promise<void>;
    /** Starts recording the packets the scenario is about. Each scenario calls it once. */
    record(): void;
    /** The second player, joined for a scenario with a {@link ExchangeScenario.watcher}, and undefined otherwise. */
    readonly watcher?: ExchangeWatcher;
    /**
     * Stops the server and starts it again on the same world, then joins the player, and the
     * watcher when one was joined, back. `client`, `world` and `watcher` name the new connections
     * afterwards, and recording carries on across the restart.
     */
    restart(): Promise<void>;
    /**
     * Disconnects the player and joins it back on the same server, so what follows meets a player
     * entity that has just joined: a server keeps per-entity state a scenario cannot undo with
     * commands, such as the seat values it sends a rider only when they change. `client` and
     * `world` name the new connection afterwards, and recording carries on across it.
     */
    rejoin(): Promise<void>;
}

/**
 * A server's side of an exchange, which {@link runExchange} drives a scenario through. Its `wait`
 * reports the watcher's input each tick too, while one is joined.
 */
export interface ExchangeHost extends Omit<ExchangeDriver, 'record' | 'watcher' | 'restart' | 'rejoin'> {
    /** Joins a second player and waits until it has spawned. */
    joinWatcher(): Promise<ExchangeWatcher>;
    /** Takes the watcher out of the world again. */
    leaveWatcher(): Promise<void>;
    /**
     * Disconnects the player, stops the server, starts it again on the same world and joins the
     * player back, after which `client`, `world` and `name` name the new connection. The watcher
     * has already left; {@link runExchange} joins it back.
     */
    restart(): Promise<void>;
    /**
     * Disconnects the player and joins it back on the same server, after which `client` and
     * `world` name the new connection. The watcher has already left; {@link runExchange} joins it
     * back.
     */
    rejoin(): Promise<void>;
}

/** What a scenario's watcher records: the packets it is about, as {@link ExchangeScenario.subjects} names them for the player. */
export interface ExchangeWatching {
    /** The packets the watcher is sent that the scenario is about, with the fields compared. */
    readonly subjects: Readonly<Record<string, readonly string[]>>;
    /** Which of the watcher's subject packets to keep; every one without it. */
    keeps?(packet: ExchangedPacket, payload: unknown): boolean;
}

/** One exchange the client drives a server through. */
export interface ExchangeScenario {
    /** The name a capture is filed under and an `@bdsSee` tag names. */
    readonly id: string;
    /** What the scenario does, for the dashboard. */
    readonly description: string;
    /**
     * The packets the scenario is about, by name, and for each the fields compared, as paths into
     * its payload: `containerType`, `position.x` or `items.length`, or into its header:
     * `header.senderSubClientId`. A field a server fills with something only it decides, such as
     * a runtime id or a tick, is left out.
     */
    readonly subjects: Readonly<Record<string, readonly string[]>>;
    /** The client's steps. It calls `driver.record()` before the step whose answer it is about. */
    run(driver: ExchangeDriver): Promise<void>;
    /** How many ticks to keep recording after the steps, for answers that come late. */
    readonly settleTicks: number;
    /**
     * Which of the subject packets to keep, for a scenario about one entity among packets every
     * entity sends, such as one villager's change of outfit among every mob's `SetActorData`. A
     * scenario without it keeps every subject packet.
     */
    keeps?(packet: ExchangedPacket, payload: unknown): boolean;
    /**
     * A second player, for a scenario about what a player watching another is sent. The driver
     * joins it before the steps, which find it as `driver.watcher`, and takes it out after the
     * settle ticks, so the scenarios after it run with the one player again.
     */
    readonly watcher?: ExchangeWatching;
    /**
     * Whether the player joins again before the steps, for a scenario that has to start from a
     * player entity that never did anything, such as a ride: see {@link ExchangeLeftover}.
     */
    readonly rejoins?: boolean;
    /** Log in as a Bedrock Editor client for this scenario. */
    readonly editor?: boolean;
    /** Start recording as soon as listeners are attached, before the scenario's steps run. */
    readonly recordOnStart?: boolean;
}

/**
 * A kind of state a server keeps for a connected player and sends only changes of, which no
 * scenario may start recording from: what one scenario left would change what the next is sent.
 * {@link runExchange} follows each from the packets the player is sent, and a rejoin starts it
 * over, since the player's new entity carries none.
 */
export interface ExchangeLeftover {
    /** What it is, as the error names it, such as `a seat from an earlier ride`. */
    readonly what: string;
    /**
     * Whether the server saves it with the player, so a rejoin or a restart keeps it: a spawn
     * point does, and the new connection is told it before it is followed, so it carries over
     * until a packet clears it. A ride's seat is the entity's, and a new connection has none.
     */
    readonly persists?: boolean;
    /** The packet that leaves or clears it, and the fields read from it, as a scenario names them. */
    readonly packet: string;
    readonly fields: readonly string[];
    /**
     * Whether a packet leaves the state behind, true, or clears it, false; undefined for one
     * about something else.
     * @param ownRuntimeId - The player's own runtime id.
     */
    leaves(fields: Readonly<Record<string, unknown>>, payload: unknown, ownRuntimeId: bigint): boolean | undefined;
}

/** One packet a server sent, as an exchange compares it. */
export interface ExchangedPacket {
    readonly name: string;
    readonly fields: Readonly<Record<string, unknown>>;
}

/** What `dump:bedrock --pass exchanges` writes for one scenario at one protocol. */
export interface ExchangeCapture {
    readonly scenario: string;
    readonly protocolVersion: number;
    /** The server build that sent it, such as `1.26.60.6`. */
    readonly server: string;
    readonly packets: readonly ExchangedPacket[];
    /** What the watcher was sent, for a scenario with one; a capture without a watcher has none. */
    readonly watched?: readonly ExchangedPacket[];
}

/** What one run of a scenario recorded: the player's packets, and the watcher's for a scenario with one. */
export interface ExchangeRecording {
    readonly packets: ExchangedPacket[];
    readonly watched?: ExchangedPacket[];
}

/** A value as a capture file holds it: JSON, with a bigint as its digits and an `n`. */
const plain = (value: unknown): unknown => {
    if (typeof value === 'bigint') return `${value}n`;
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(plain);
    // A uuid as it is written, such as an emote piece's id.
    if (value instanceof UUID) return value.toString();
    // An NBT compound keeps its children in a map and a list tag its items in a set, as a
    // firework's metadata does, and neither has own properties for the entries below to read.
    if (value instanceof Map) return Object.fromEntries([...value].map(([key, entry]) => [String(key), plain(entry)]));
    if (value instanceof Set) return [...value].map(plain);
    // A vector or a block position read through its getters, as both editions' models expose them.
    if ('getX' in value && 'getY' in value && 'getZ' in value) {
        const { getX, getY, getZ } = value;
        if (typeof getX === 'function' && typeof getY === 'function' && typeof getZ === 'function') {
            return { x: getX.call(value), y: getY.call(value), z: getZ.call(value) };
        }
    }
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, plain(entry)]));
};

/** How many actor flags one flag word holds: the first word the flags below it, the second the rest. */
const FLAGS_PER_WORD = 64;

/** The payload a packet decoded to: its packet data, or its own fields for a packet that keeps them. */
const payloadOf = (packet: NetworkPacket): unknown => packet.getPacketData() ?? packet;

/** The value at `path` in `payload`, where a segment `length` reads an array's length. */
const valueAt = (payload: unknown, path: string): unknown => {
    let value = payload;
    for (const segment of path.split('.')) {
        if (value === null || value === undefined) return undefined;
        if (segment === 'length' && Array.isArray(value)) return value.length;
        if (typeof value !== 'object') return undefined;
        // Actor metadata by property id, `metadata.2` for the variant, as the packet keys it, and
        // one actor flag by its number, `metadata.flag76` for `SLEEPING`, read from the flag word
        // that holds it, which a packet without that word leaves undefined.
        if (value instanceof Metadata && /^\d+$/.test(segment)) {
            value = value.getPropertyValue(Number(segment)) ?? undefined;
            continue;
        }
        const flag = value instanceof Metadata ? /^flag(\d+)$/.exec(segment) : null;
        if (value instanceof Metadata && flag !== null) {
            const id = Number(flag[1]);
            const word = id >= FLAGS_PER_WORD ? ActorDataID.RESERVED_092 : ActorDataID.RESERVED_0;
            value = value.getPropertyValue(word) === null ? undefined : value.getGenericFlag(id);
            continue;
        }
        // An NBT compound's tag by name, `actorDataTags.children.disabled_slots`, kept in a map.
        if (value instanceof Map) {
            value = value.get(segment);
            continue;
        }
        value = Reflect.get(value, segment);
    }
    return value;
};

/** What a field path starts with when it reads the packet's header rather than its payload. */
const HEADER = 'header.';

/** A field of the packet's header, by its name on the packet: one of the two sub-client ids. */
const headerField = (packet: NetworkPacket, field: string): number | undefined => {
    if (field === 'senderSubClientId') return packet.senderSubClientId;
    if (field === 'targetSubClientId') return packet.targetSubClientId;
    return undefined;
};

/**
 * The packet as a scenario compares it, or undefined for one the scenario is not about.
 * @param scenario - The scenario, or its watcher's part of it.
 * @param packet - A packet the server sent.
 */
export const exchangedPacketOf = (
    scenario: Pick<ExchangeScenario, 'subjects'>,
    packet: NetworkPacket
): ExchangedPacket | undefined => {
    const name = packet.getName();
    const fields = scenario.subjects[name];
    if (fields === undefined) return undefined;
    const payload = payloadOf(packet);
    return {
        name,
        fields: Object.fromEntries(
            fields.map((field) => [
                field,
                field.startsWith(HEADER)
                    ? headerField(packet, field.slice(HEADER.length))
                    : plain(valueAt(payload, field))
            ])
        )
    };
};

/** Throws when `client` cannot decode one of the packets `subjects` names. */
const checkDecoded = (scenario: string, client: Client, subjects: Readonly<Record<string, unknown>>): void => {
    // A packet the client cannot decode never reaches a listener, so it would be missing from the
    // capture and the replay alike and the two would agree that it was never sent.
    const undecoded = Object.keys(subjects).filter((name) => !client.getRegistry().decodesNamed(name));
    if (undecoded.length > 0) {
        throw new ClientErrors.ExchangeSubjectNotDecoded({ scenario, packets: undecoded.join(', ') });
    }
};

/**
 * Records into `recorded` the packets `client` is sent that `watching` is about, while `recording`
 * says so, and returns the listener's removal.
 */
const recordInto = (
    client: Client,
    watching: Pick<ExchangeScenario, 'subjects' | 'keeps'>,
    recording: () => boolean,
    recorded: ExchangedPacket[]
): (() => void) => {
    const listener = ({ packet }: DecodedPacket): void => {
        if (!recording()) return;
        const exchanged = exchangedPacketOf(watching, packet);
        if (exchanged !== undefined && (watching.keeps?.(exchanged, payloadOf(packet)) ?? true))
            recorded.push(exchanged);
    };
    client.on('packet', listener);
    // A split screen player's packets, which its own listeners read rather than the client's.
    client.getSession().on('subClientPacket', listener);
    return () => {
        client.off('packet', listener);
        client.getSession().off('subClientPacket', listener);
    };
};

/** What one client was left with, as {@link followLeftovers} keeps it. */
interface LeftoverLedger {
    /** The leftovers followed on the client, each once, whichever call asked for it. */
    readonly followed: Set<ExchangeLeftover>;
    /** What the client holds now, by {@link ExchangeLeftover.what}. */
    readonly left: Set<string>;
    /** What a packet cleared since the scenario now running started, by what. */
    readonly cleared: Set<string>;
}

/** Each client's ledger, since it joined or since it was first watched. */
const ledgers = new WeakMap<Client, LeftoverLedger>();

/**
 * Follows `leftovers` on `client` for as long as it is connected, from now on, and returns its
 * ledger. A client already followed keeps its ledger, and a leftover it does not follow yet joins
 * it. A new client takes over what `carried`, the ledger of the connection it replaces, held of a
 * leftover that persists.
 */
const followLeftovers = (
    client: Client,
    leftovers: readonly ExchangeLeftover[],
    carried?: LeftoverLedger
): LeftoverLedger => {
    let ledger = ledgers.get(client);
    if (ledger === undefined) {
        const persisting = new Set(leftovers.filter(({ persists }) => persists === true).map(({ what }) => what));
        const kept = [...(carried?.left ?? [])].filter((what) => persisting.has(what));
        ledger = { followed: new Set(), left: new Set(kept), cleared: new Set() };
        ledgers.set(client, ledger);
    }
    const { followed, left, cleared } = ledger;
    for (const leftover of leftovers) {
        if (followed.has(leftover)) continue;
        followed.add(leftover);
        const subjects = { [leftover.packet]: leftover.fields };
        client.on('packet', ({ packet }: DecodedPacket) => {
            const own = client.getStartGame()?.runtimeEntityId;
            if (own === undefined) return;
            const exchanged = exchangedPacketOf({ subjects }, packet);
            const leaves = exchanged && leftover.leaves(exchanged.fields, payloadOf(packet), own);
            if (leaves === true) left.add(leftover.what);
            else if (leaves === false) {
                left.delete(leftover.what);
                cleared.add(leftover.what);
            }
        });
    }
    return ledger;
};

/** What {@link runExchange} checks beyond the scenario's own steps. */
export interface ExchangeChecks {
    /** The state no scenario may start recording from; none is checked without it. */
    readonly leftovers?: readonly ExchangeLeftover[];
}

/**
 * Runs a scenario and returns the packets it is about, from the step it records on to the end of
 * its settle ticks: the player's, and the watcher's for a scenario with one.
 * @param scenario - The scenario.
 * @param host - The server's side of the steps.
 * @param checks - The leftovers the scenario may not start recording with.
 * @throws ExchangeLeftover when the player still holds one as the scenario starts recording.
 */
export const runExchange = async (
    scenario: ExchangeScenario,
    host: ExchangeHost,
    checks: ExchangeChecks = {}
): Promise<ExchangeRecording> => {
    checkDecoded(scenario.id, host.client, scenario.subjects);
    const leftovers = checks.leftovers ?? [];
    for (const leftover of leftovers) checkDecoded(scenario.id, host.client, { [leftover.packet]: leftover.fields });
    // The player's connection now, which a restart or a rejoin replaces with a fresh record.
    const checked = new Set(leftovers.map(({ what }) => what));
    let ledger = followLeftovers(host.client, leftovers);
    let inherited: string[] = [];
    const packets: ExchangedPacket[] = [];
    let recording = scenario.recordOnStart === true;
    let stops: (() => void)[] = [];
    let watcher: ExchangeWatcher | undefined;
    let watched: ExchangedPacket[] | undefined;
    // Listens on the connections the host has now, which a restart replaces.
    const listen = (): void => {
        ledger = followLeftovers(host.client, leftovers, ledger);
        stops.push(recordInto(host.client, scenario, () => recording, packets));
        if (watcher !== undefined && scenario.watcher !== undefined && watched !== undefined) {
            stops.push(recordInto(watcher.client, scenario.watcher, () => recording, watched));
        }
    };
    const stopListening = (): void => {
        for (const stop of stops) stop();
        stops = [];
    };
    const joinWatcher = async (watching: ExchangeWatching): Promise<void> => {
        watcher = await host.joinWatcher();
        checkDecoded(scenario.id, watcher.client, watching.subjects);
    };
    // Replaces the connections: the watcher leaves, `replace` makes the player's new one, and the
    // watcher joins back.
    const reconnect = async (replace: () => Promise<void>): Promise<void> => {
        stopListening();
        if (watcher !== undefined) {
            await host.leaveWatcher();
            watcher = undefined;
        }
        await replace();
        if (scenario.watcher !== undefined) await joinWatcher(scenario.watcher);
        listen();
    };
    try {
        if (scenario.rejoins === true) {
            await host.rejoin();
            ledger = followLeftovers(host.client, leftovers, ledger);
        }
        // What the scenarios before this one left, of this call's checks, which the steps may
        // clear before they record but not record on top of. Once a packet clears it, what the
        // scenario then sets up itself is its own business.
        inherited = [...ledger.left].filter((what) => checked.has(what));
        ledger.cleared.clear();
        if (scenario.watcher !== undefined) {
            await joinWatcher(scenario.watcher);
            watched = [];
        }
        listen();
        // Each operation forwarded, and the connections read through getters, so a host whose
        // methods live on a prototype keeps them and a restart's new connections are the ones read.
        await scenario.run({
            get client() {
                return host.client;
            },
            get world() {
                return host.world;
            },
            get name() {
                return host.name;
            },
            get watcher() {
                return watcher;
            },
            command: (line) => host.command(line),
            wait: (ticks) => host.wait(ticks),
            hold: (inputs) => host.hold(inputs),
            until: (condition, what) => host.until(condition, what),
            record: () => {
                const what = inherited.find((each) => ledger.left.has(each) && !ledger.cleared.has(each));
                if (what !== undefined) throw new ClientErrors.ExchangeLeftover({ scenario: scenario.id, what });
                recording = true;
            },
            restart: () => reconnect(() => host.restart()),
            rejoin: () => reconnect(() => host.rejoin())
        });
        await host.wait(scenario.settleTicks);
    } finally {
        stopListening();
        if (watcher !== undefined) await host.leaveWatcher();
    }
    return watched === undefined ? { packets } : { packets, watched };
};

/**
 * Every way a replay of a scenario differs from its capture: the player's packets, then the
 * watcher's, each line of the watcher's starting `the watcher:`.
 * @param scenario - The scenario both ran.
 * @param capture - What the pinned server sent.
 * @param replay - What JSPrismarine sent.
 */
export const recordingDifferences = (
    scenario: ExchangeScenario,
    capture: ExchangeCapture,
    replay: ExchangeRecording
): string[] => {
    const differences = exchangeDifferences(capture.packets, replay.packets);
    if (scenario.watcher === undefined) return differences;
    if (capture.watched === undefined) {
        return [...differences, 'the capture has no watcher; run dump:bedrock --pass exchanges'];
    }
    return [
        ...differences,
        ...exchangeDifferences(capture.watched, replay.watched ?? []).map((line) => `the watcher: ${line}`)
    ];
};

/**
 * Every way a replay differs from a capture, empty when it sent the same packets with the same
 * fields in the same order.
 *
 * The two lists are aligned by packet name first, on their longest common run, so one extra or
 * missing packet reads as that one difference rather than as every packet after it being
 * another. Each aligned pair then compares field by field.
 * @param capture - What the pinned server sent.
 * @param replay - What JSPrismarine sent.
 * @returns One line for each difference, in the order the packets were sent, fit for a parity row.
 */
export const exchangeDifferences = (
    capture: readonly ExchangedPacket[],
    replay: readonly ExchangedPacket[]
): string[] => {
    // shared(i, j): how many packets capture[i..] and replay[j..] have in common, in order, by
    // name.
    const common = Array.from({ length: capture.length + 1 }, () => new Array<number>(replay.length + 1).fill(0));
    const shared = (i: number, j: number): number => common[i]?.[j] ?? 0;
    for (let i = capture.length - 1; i >= 0; i--) {
        const row = common[i] ?? [];
        for (let j = replay.length - 1; j >= 0; j--) {
            row[j] =
                capture[i]?.name === replay[j]?.name
                    ? shared(i + 1, j + 1) + 1
                    : Math.max(shared(i + 1, j), shared(i, j + 1));
        }
    }
    const differences: string[] = [];
    let i = 0;
    let j = 0;
    while (i < capture.length || j < replay.length) {
        const expected = capture[i];
        const actual = replay[j];
        if (expected !== undefined && actual !== undefined && expected.name === actual.name) {
            for (const [field, value] of Object.entries(expected.fields)) {
                const got = actual.fields[field];
                if (JSON.stringify(got) !== JSON.stringify(value)) {
                    differences.push(
                        `${expected.name}'s ${field} is ${JSON.stringify(got)} where BDS sends ${JSON.stringify(value)}`
                    );
                }
            }
            i++;
            j++;
        } else if (actual !== undefined && (expected === undefined || shared(i, j + 1) >= shared(i + 1, j))) {
            differences.push(`packet ${j + 1} is an extra ${actual.name}`);
            j++;
        } else if (expected !== undefined) {
            differences.push(`BDS's packet ${i + 1}, ${expected.name}, is never sent`);
            i++;
        }
    }
    return differences;
};
