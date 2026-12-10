import type { ServerMessage } from '@jsprismarine/console-protocol';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerChild, ServerChildOptions } from './ServerChild';
import { spawnServerChild } from './ServerChild';

const fixture = resolve(dirname(fileURLToPath(import.meta.url)), '__fixtures__/server.ts');
const children: ServerChild[] = [];

const spawnFixture = async (
    userArgs: readonly string[] = [],
    stop: Pick<ServerChildOptions, 'shutdownGraceMs' | 'killGraceMs' | 'savingGraceMs' | 'platform'> = {}
) => {
    const child = await spawnServerChild({
        userArgs,
        launch: { execArgv: ['--no-warnings'], scriptArgs: [fixture] },
        ...stop
    });
    children.push(child);
    return child;
};

const exited = (child: ServerChild) =>
    new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((done) => {
        child.onExit((code, signal) => done({ code, signal }));
    });

const nextMessage = (child: ServerChild) =>
    new Promise<ServerMessage>((done) => {
        const off = child.link.onMessage((message) => {
            off();
            done(message);
        });
    });

const collectOutput = (child: ServerChild, count: number) =>
    new Promise<string[]>((done) => {
        const lines: string[] = [];
        child.onOutput((stream, text) => {
            lines.push(`${stream}: ${text}`);
            if (lines.length === count) done(lines);
        });
    });

afterEach(() => {
    vi.useRealTimers();
    for (const child of children.splice(0)) child.kill();
});

describe('spawnServerChild', () => {
    it('passes the user arguments through and appends the server role', async () => {
        const child = await spawnFixture(['--port', '19133']);
        const output = collectOutput(child, 3);

        await expect(nextMessage(child)).resolves.toMatchObject({ type: 'hello', pid: child.pid });
        expect(await output).toEqual([
            'stdout: argv ["--port","19133","--role","server"]',
            'stdout: second line',
            'stderr: warning line'
        ]);
    });

    it('drops messages that are not server messages', async () => {
        const child = await spawnFixture();
        const received: ServerMessage[] = [];
        child.link.onMessage((message) => received.push(message));
        await nextMessage(child);

        expect(child.link.send({ type: 'command', v: 1, id: 'c1', line: 'version' })).toBe(true);
        await expect(nextMessage(child)).resolves.toMatchObject({ type: 'command.result', id: 'c1' });
        expect(received.map((message) => message.type)).toEqual(['hello', 'command.result']);
    });

    it('stops a cooperative child with the shutdown message alone', async () => {
        const child = await spawnFixture();
        await nextMessage(child);

        child.stop();

        await expect(exited(child)).resolves.toEqual({ code: 0, signal: null });
    });

    it('escalates to SIGTERM and then SIGKILL when the child ignores the request', async () => {
        const child = await spawnFixture(['--stubborn'], { shutdownGraceMs: 50, killGraceMs: 200 });
        await nextMessage(child);

        child.stop();

        await expect(exited(child)).resolves.toEqual({ code: null, signal: 'SIGKILL' });
    });

    it('sends SIGTERM to a child that ignores the shutdown message', async () => {
        const child = await spawnFixture(['--ignore-shutdown'], {
            shutdownGraceMs: 50,
            killGraceMs: 200,
            platform: 'darwin'
        });
        await nextMessage(child);

        child.stop();

        await expect(exited(child)).resolves.toEqual({ code: null, signal: 'SIGTERM' });
    });

    it('lets a child that reported stopping finish past the shutdown grace period', async () => {
        const child = await spawnFixture(['--slow-shutdown'], {
            shutdownGraceMs: 50,
            killGraceMs: 2000,
            platform: 'darwin'
        });
        await nextMessage(child);

        child.stop();

        await expect(exited(child)).resolves.toEqual({ code: 0, signal: null });
    });

    it.each(['darwin', 'win32'] as const)(
        'gives a child on %s that has reported stopping the saving grace period before SIGKILL',
        async (platform) => {
            const savingGraceMs = 120_000;
            const child = await spawnFixture(['--saving'], {
                shutdownGraceMs: 50,
                killGraceMs: 200,
                savingGraceMs,
                platform
            });
            await nextMessage(child);
            // Only the escalation timers: the IPC channel runs on libuv, not on these.
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
            const stopping = nextMessage(child);

            child.stop();
            await expect(stopping).resolves.toMatchObject({ type: 'lifecycle', state: 'stopping' });
            // Well past the shutdown grace period and the kill grace period both.
            vi.advanceTimersByTime(60_000);

            // Still saving, so still answering.
            const answer = nextMessage(child);
            expect(child.link.send({ type: 'command', v: 1, id: 'alive', line: 'version' })).toBe(true);
            await expect(answer).resolves.toMatchObject({ type: 'command.result', id: 'alive' });

            // A save that never ends is killed once the saving grace period runs out.
            const exit = exited(child);
            vi.advanceTimersByTime(savingGraceMs);
            await expect(exit).resolves.toEqual({ code: null, signal: 'SIGKILL' });
        }
    );

    it('skips SIGTERM on Windows and gives the shutdown message the kill grace period', async () => {
        const child = await spawnFixture(['--ignore-shutdown'], {
            shutdownGraceMs: 50,
            killGraceMs: 200,
            platform: 'win32'
        });
        await nextMessage(child);

        child.stop();

        await expect(exited(child)).resolves.toEqual({ code: null, signal: 'SIGKILL' });
    });

    it('reports a spawn that fails as an exit with code 1 and a closed link', async () => {
        const child = await spawnServerChild({
            userArgs: [],
            launch: { execPath: '/nonexistent/node', execArgv: [], scriptArgs: [fixture] }
        });
        children.push(child);
        const closed = new Promise<void>((done) => child.link.onClose(done));

        await expect(exited(child)).resolves.toEqual({ code: 1, signal: null });
        await closed;
        expect(child.pid).toBeUndefined();
        expect(child.link.send({ type: 'shutdown', v: 1 })).toBe(false);
    });

    it('closes the link when the child exits', async () => {
        const child = await spawnFixture();
        await nextMessage(child);
        const closed = new Promise<void>((done) => child.link.onClose(done));

        child.kill();

        await exited(child);
        await closed;
        expect(child.link.send({ type: 'shutdown', v: 1 })).toBe(false);
    });
});
