import { JAVA_RELEASE, MOJANG_API } from '@jsprismarine/management-protocol/mojangApi';
import { schemaMismatch } from '@jsprismarine/management-protocol/schemaCheck';
import type {
    ManagementClient,
    ManagementFixture
} from '@jsprismarine/prismarine/management/managementServer.test-utils';
import { leave, startManagementFixture } from '@jsprismarine/prismarine/management/managementServer.test-utils';
import { expect, it, vi } from 'vitest';

import type { BehaviorScenario } from './behaviorScenarios.ts';
import { measureScenarios, scenarioGroup } from './behaviorScenarios.ts';
import { FAMILIES } from './families.ts';
import { isRecord } from './isRecord.ts';
import { describeFamily } from './measure.ts';

/**
 * The `protocol.management` rows: every method and notification of Java's Server Management
 * Protocol, from the document the pinned release's data generator writes, against the server's
 * management listener.
 *
 * The run starts the real management module on the real config, allow list, ban list, operators
 * and game rules, connects a client over a WebSocket with the secret, and calls every method of
 * the document with a request its schemas allow. A method's row passes when the server answers
 * it, `rpc.discover` lists it, and the result matches the result schema Java declares. A
 * notification's row passes when `rpc.discover` lists it and the run saw it sent with params
 * that match. A release that adds a method adds a row, which fails until the server answers it.
 *
 * What the server does not do yet is a `deferred` gap naming the issue that tracks it.
 */

/** The issue tracking each part of the protocol the server lacks. */
const ISSUES = {
    ipBans: 'https://github.com/JSPrismarine/JSPrismarine/issues/3817',
    operators: 'https://github.com/JSPrismarine/JSPrismarine/issues/3818',
    settings: 'https://github.com/JSPrismarine/JSPrismarine/issues/3819',
    notifications: 'https://github.com/JSPrismarine/JSPrismarine/issues/3820'
} as const;

/** The issue a gap of this method or notification belongs to, or undefined for one that is a defect. */
const issueOf = (name: string): string | undefined => {
    if (name.includes('ip_bans')) return ISSUES.ipBans;
    if (name.startsWith('minecraft:operators/')) return ISSUES.operators;
    if (name.startsWith('minecraft:serversettings/')) return ISSUES.settings;
    if (name.startsWith('minecraft:notification/')) return ISSUES.notifications;
    return undefined;
};

/** The differences that mean the server lacks the method or notification, rather than gets it wrong. */
const UNIMPLEMENTED: ReadonlySet<string> = new Set(['the server does not handle it', 'the server does not send it']);

const NOTIFICATION_PREFIX = 'minecraft:notification/';
const entries = MOJANG_API.methods;
const methods = entries.filter(({ name }) => !name.startsWith(NOTIFICATION_PREFIX));
const notifications = entries.filter(({ name }) => name.startsWith(NOTIFICATION_PREFIX));
const components = MOJANG_API.components.schemas;

/** The player every request names, who is online when each method runs. */
const JEB = { id: '853c80ef-3c37-49fd-aa49-938b674adae6', name: 'jeb_' };

/** A request value for a component, where a generic one would name nothing the server holds. */
const COMPONENT_SAMPLES: Readonly<Record<string, unknown>> = {
    player: JEB,
    difficulty: 'hard',
    game_type: 'creative',
    message: { literal: 'Hello' },
    untyped_game_rule: { key: 'minecraft:advance_time', value: false },
    incoming_ip_ban: { ip: '203.0.113.7', reason: 'Parity' },
    ip_ban: { ip: '203.0.113.7', reason: 'Parity' },
    user_ban: { player: JEB, reason: 'Parity' },
    kick_player: { player: JEB, message: { literal: 'Parity' } },
    operator: { player: JEB },
    system_message: { message: { literal: 'Hello' }, overlay: false }
};

/** A value a schema accepts, for a request. */
const sampleOf = (schema: unknown): unknown => {
    if (!isRecord(schema)) return undefined;
    if (typeof schema.$ref === 'string') {
        const name = schema.$ref.slice('#/components/schemas/'.length);
        return COMPONENT_SAMPLES[name] ?? sampleOf(components[name as keyof typeof components]);
    }
    if (schema.type === 'array') return [sampleOf(schema.items)];
    if (Array.isArray(schema.enum)) return schema.enum[0];
    switch (schema.type) {
        case 'boolean':
            return true;
        case 'integer':
            return 10;
        case 'number':
            return 0.5;
        case 'string':
            return 'Hello';
        default:
            return isRecord(schema.properties)
                ? Object.fromEntries(Object.entries(schema.properties).map(([key, field]) => [key, sampleOf(field)]))
                : undefined;
    }
};

/** What differed for each method and notification, filled in by the run before the rows are read. */
const outcomes = new Map<string, string | undefined>();

const scenario = (
    kind: 'method' | 'notification',
    subjects: typeof entries
): BehaviorScenario<(typeof entries)[number]> => ({
    name: kind,
    java: `Java ${JAVA_RELEASE}'s management server ${kind === 'method' ? 'answers this method' : 'sends this notification'} as its rpc.discover document declares.`,
    reference: `reports/json-rpc-api-schema.json of the Java ${JAVA_RELEASE} data generator`,
    subjects: () => subjects,
    idOf: ({ name }) => name,
    run: ({ name }) => {
        if (!outcomes.has(name)) throw new TypeError(`the run did not reach ${name}`);
        return outcomes.get(name);
    },
    // Only a method the server does not answer, or a notification it does not send, waits on an
    // issue; a wrong answer is a defect wherever it is.
    classify: ({ name }, difference) => {
        const reference = issueOf(name);
        return reference === undefined || !UNIMPLEMENTED.has(difference)
            ? undefined
            : { kind: 'deferred', reason: `The server does not do this yet: ${difference}.`, reference };
    }
});

/** What a response says differs from what Java declares for the method. */
const methodOutcome = (
    method: (typeof methods)[number],
    response: Record<string, unknown>,
    discovered: ReadonlySet<string>
): string | undefined => {
    if (isRecord(response.error)) {
        return response.error.code === -32601
            ? 'the server does not handle it'
            : `it answered ${response.error.code} ${String(response.error.data ?? response.error.message)}`;
    }
    if (!discovered.has(method.name)) return 'rpc.discover does not list it';
    const mismatch =
        method.result === undefined
            ? undefined
            : schemaMismatch(method.result.schema, response.result, components, method.result.name);
    return mismatch === undefined ? undefined : `the result does not match Java's schema: ${mismatch}`;
};

/** What the notifications the run saw say differs from what Java declares. */
const notificationOutcome = (
    notification: (typeof notifications)[number],
    seen: ManagementClient['notifications'],
    discovered: ReadonlySet<string>
): string | undefined => {
    if (!discovered.has(notification.name)) return 'the server does not send it';
    const frames = seen.filter(({ method }) => method === notification.name);
    if (frames.length === 0) return 'the run did not see it sent';
    const [param] = notification.params;
    for (const frame of frames) {
        if (param === undefined) {
            if (frame.params !== undefined) return 'it carries params Java sends none of';
            continue;
        }
        if (frame.params?.length !== 1) return 'its params are not an array of one value';
        const mismatch = schemaMismatch(param.schema, frame.params[0], components, param.name);
        if (mismatch !== undefined) return `its params do not match Java's schema: ${mismatch}`;
    }
    return undefined;
};

/** Calls every method, in the document's order, with the player online for each. */
const run = async (fixture: ManagementFixture, client: ManagementClient): Promise<void> => {
    const discover = await client.call('rpc.discover');
    const listed = isRecord(discover.result) && Array.isArray(discover.result.methods) ? discover.result.methods : [];
    const discovered = new Set(listed.flatMap((entry: unknown) => (isRecord(entry) ? [String(entry.name)] : [])));

    let jeb = fixture.join(JEB.name, JEB.id);
    for (const method of methods) {
        if (!fixture.server.getSessionManager().getSessions().includes(jeb.session)) {
            jeb = fixture.join(JEB.name, JEB.id);
        }
        const [param] = method.params;
        const response = await client.call(method.name, param === undefined ? undefined : [sampleOf(param.schema)]);
        outcomes.set(method.name, methodOutcome(method, response, discovered));
    }
    // The heartbeat interval the run set, in seconds; one beat, then the player leaves.
    vi.advanceTimersByTime(10_000);
    await leave(jeb);
    await client.call('minecraft:players');
    await fixture.stop();
    await vi.waitFor(() => {
        if (!client.notifications.some(({ method }) => method === 'minecraft:notification/server/stopping')) {
            throw new TypeError('no stopping notification yet');
        }
    });
    for (const notification of notifications) {
        outcomes.set(notification.name, notificationOutcome(notification, client.notifications, discovered));
    }
};

describeFamily(FAMILIES.protocolManagement, [], () => {
    it(`measures every method and notification of Java ${JAVA_RELEASE}'s management API against the server`, async () => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        const fixture = await startManagementFixture({}, { started: false });
        try {
            const client = await fixture.connect();
            fixture.tick();
            await run(fixture, client);
        } finally {
            vi.useRealTimers();
            await fixture.close();
        }

        const rows = measureScenarios(
            FAMILIES.protocolManagement,
            import.meta.filename,
            scenarioGroup([scenario('method', methods), scenario('notification', notifications)])
        );
        // Everything the server implements matches Java; only the parts an issue tracks differ.
        expect(
            rows
                .filter(({ gap }) => gap !== undefined && gap.kind !== 'deferred')
                .map(({ id, difference }) => `${id}: ${difference}`)
        ).toEqual([]);
    });
});
