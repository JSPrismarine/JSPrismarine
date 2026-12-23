import { describe, expect, it } from 'vitest';
import { isConsoleMessage, isServerMessage, LIFECYCLE_STATES, PROTOCOL_VERSION } from './messages';

describe('isServerMessage', () => {
    it('accepts every server message type', () => {
        const messages = [
            { type: 'hello', v: 1, serverVersion: '0.15.2', pid: 42 },
            { type: 'log', v: 1, seq: 1, level: 'info', namespace: 'Server', at: 1, message: 'm', formatted: 'm' },
            {
                type: 'log',
                v: 1,
                seq: 2,
                level: 'info',
                namespace: 'Server',
                at: 1,
                message: '/help',
                formatted: '/help',
                component: { text: '/help', click_event: { action: 'suggest_command', command: '/help ' } }
            },
            { type: 'log.dropped', v: 1, count: 3 },
            { type: 'status', v: 1, tps: 20, tickMs: 2, players: 0, maxPlayers: 20, rssBytes: 1, uptimeMs: 1 },
            { type: 'lifecycle', v: 1, state: 'running' },
            { type: 'boot', v: 1, step: 'prismarine:content', state: 'starting' },
            { type: 'command.result', v: 1, id: 'a', ok: true },
            { type: 'command.result', v: 1, id: 'a', ok: false, error: 'nope' },
            { type: 'complete.result', v: 1, id: 'a', completions: ['help'], replace: 'he' },
            { type: 'restart', v: 1 },
            {
                type: 'commands.result',
                v: 1,
                id: 'a',
                commands: [
                    {
                        name: 'teleport',
                        description: 'Teleports entities.',
                        aliases: ['tp'],
                        usage: ['teleport <destination>', 'teleport <targets> <location>'],
                        usageWords: [[1], [1, 3]]
                    }
                ]
            }
        ];
        for (const message of messages) expect(isServerMessage(message), message.type).toBe(true);
    });

    it('accepts a status with a tick rate and rejects one whose tick rate is not a number', () => {
        const status = {
            type: 'status',
            v: 1,
            tps: 40,
            tickMs: 2,
            players: 0,
            maxPlayers: 20,
            rssBytes: 1,
            uptimeMs: 1
        };

        expect(isServerMessage({ ...status, tickRate: 40 })).toBe(true);
        expect(isServerMessage({ ...status, tickRate: '40' })).toBe(false);
    });

    it('rejects non-objects, unknown types, and other protocol versions', () => {
        expect(isServerMessage(null)).toBe(false);
        expect(isServerMessage('hello')).toBe(false);
        expect(isServerMessage({ type: 'chat', v: 1, text: 'x' })).toBe(false);
        expect(isServerMessage({ type: 'hello', v: 2, serverVersion: '1', pid: 1 })).toBe(false);
        expect(isServerMessage({ type: 'hello', serverVersion: '1', pid: 1 })).toBe(false);
        expect(isServerMessage({ type: 'constructor', v: PROTOCOL_VERSION })).toBe(false);
    });

    it('rejects a known type with a missing or mistyped required field', () => {
        expect(isServerMessage({ type: 'hello', v: 1, serverVersion: '1' })).toBe(false);
        expect(isServerMessage({ type: 'hello', v: 1, serverVersion: '1', pid: '42' })).toBe(false);
        expect(
            isServerMessage({
                type: 'log',
                v: 1,
                seq: 1,
                level: 'info',
                namespace: 'Server',
                at: 1,
                message: 'm',
                formatted: 'm',
                component: 1
            })
        ).toBe(false);
        expect(isServerMessage({ type: 'complete.result', v: 1, id: 'a', completions: 'help', replace: '' })).toBe(
            false
        );
    });

    it('rejects a command list whose entries are not commands', () => {
        const result = { type: 'commands.result', v: 1, id: 'a' };
        expect(isServerMessage({ ...result, commands: [{ name: 'op', aliases: [], usage: 'op' }] })).toBe(false);
        expect(isServerMessage({ ...result, commands: [{ name: 'op', aliases: [], usage: [], description: 1 }] })).toBe(
            false
        );
        expect(isServerMessage({ ...result, commands: [{ name: 'op', aliases: [], usage: [] }] })).toBe(true);
        const op = { name: 'op', aliases: [], usage: ['op <targets>'] };
        expect(isServerMessage({ ...result, commands: [{ ...op, usageWords: [['rest']] }] })).toBe(true);
        expect(isServerMessage({ ...result, commands: [{ ...op, usageWords: [[0]] }] })).toBe(false);
        expect(isServerMessage({ ...result, commands: [{ ...op, usageWords: ['1'] }] })).toBe(false);
    });

    it('rejects a boot step in a state the protocol does not define', () => {
        expect(isServerMessage({ type: 'boot', v: 1, step: 'prismarine:content', state: 'done' })).toBe(false);
        expect(isServerMessage({ type: 'boot', v: 1, state: 'started' })).toBe(false);
    });

    it('rejects console messages', () => {
        expect(isServerMessage({ type: 'command', v: 1, id: 'a', line: 'help' })).toBe(false);
    });

    it('rejects a log with a level the logger does not define', () => {
        const log = { type: 'log', v: 1, seq: 1, level: 'bogus', namespace: '', at: 1, message: 'm', formatted: 'm' };
        expect(isServerMessage(log)).toBe(false);
        expect(isServerMessage({ ...log, level: 'INFO' })).toBe(false);
        expect(isServerMessage({ ...log, level: 'info' })).toBe(true);
    });

    it('accepts every lifecycle state and rejects an unknown one', () => {
        for (const state of LIFECYCLE_STATES)
            expect(isServerMessage({ type: 'lifecycle', v: 1, state }), state).toBe(true);
        expect(isServerMessage({ type: 'lifecycle', v: 1, state: 'crashed' })).toBe(false);
        expect(isServerMessage({ type: 'lifecycle', v: 1, state: 'bogus' })).toBe(false);
    });
});

describe('isConsoleMessage', () => {
    it('accepts every console message type', () => {
        const messages = [
            { type: 'command', v: 1, id: 'a', line: 'help' },
            { type: 'complete', v: 1, id: 'a', line: 'he', cursor: 2 },
            { type: 'commands', v: 1, id: 'a' },
            { type: 'shutdown', v: 1 },
            { type: 'subscribe', v: 1, level: 'debug' }
        ];
        for (const message of messages) expect(isConsoleMessage(message), message.type).toBe(true);
    });

    it('rejects a subscribe with a level the logger does not define', () => {
        expect(isConsoleMessage({ type: 'subscribe', v: 1, level: 'bogus' })).toBe(false);
        expect(isConsoleMessage({ type: 'subscribe', v: 1, level: 'silly' })).toBe(true);
    });

    it('rejects server messages, other versions, and bad shapes', () => {
        expect(isConsoleMessage({ type: 'hello', v: 1, serverVersion: '1', pid: 1 })).toBe(false);
        expect(isConsoleMessage({ type: 'shutdown', v: 0 })).toBe(false);
        expect(isConsoleMessage({ type: 'complete', v: 1, id: 'a', line: 'he' })).toBe(false);
        expect(isConsoleMessage(undefined)).toBe(false);
    });
});
