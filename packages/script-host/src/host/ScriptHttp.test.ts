import { describe, expect, it } from 'vitest';

import type { HttpSettlement } from './ScriptHttp';
import { HTTP_FAILURE_CODE, ScriptHttp } from './ScriptHttp';
import type { ScriptHttpChannel, ScriptHttpRequest, ScriptHttpResult } from './world';

const request: ScriptHttpRequest = { uri: 'http://a/', method: 'Get', headers: [], body: '', timeout: 0 };

/** A channel that keeps the ids it was asked to send. */
class RecordingChannel implements ScriptHttpChannel {
    public readonly sent: number[] = [];
    public send(id: number): void {
        this.sent.push(id);
    }
    public cancel(): void {}
    public takeResponses(): readonly ScriptHttpResult[] {
        return [];
    }
}

/** A settlement that keeps what each request ended with, under a label. */
const settlement = (results: string[], label: string): HttpSettlement => ({
    respond: (result) => results.push(`${label} ${'errorCode' in result ? result.errorCode : result.status}`),
    cancel: (reason) => results.push(`${label} canceled ${reason}`),
    release: () => {}
});

describe('ScriptHttp', () => {
    it("fails a pack's request past its in-flight limit without sending it, and leaves other packs alone", () => {
        const http = new ScriptHttp<string>(2);
        const channel = new RecordingChannel();
        const results: string[] = [];
        http.send(channel, 'a', request, settlement(results, 'a1'));
        http.send(channel, 'a', request, settlement(results, 'a2'));
        http.send(channel, 'a', request, settlement(results, 'a3'));
        http.send(channel, 'b', request, settlement(results, 'b1'));

        expect(channel.sent).toEqual([1, 2, 4]);
        http.update([{ id: 1, status: 200, headers: [], body: '' }], (_owner, settle) => settle());
        expect(results).toEqual([`a3 ${HTTP_FAILURE_CODE}`, 'a1 200']);

        // A settled request frees its place.
        http.send(channel, 'a', request, settlement(results, 'a4'));
        expect(channel.sent).toEqual([1, 2, 4, 5]);
        expect(http.pendingCount).toBe(3);
    });

    it('frees a pack its places when it cancels everything it has in flight', () => {
        const http = new ScriptHttp<string>(1);
        const channel = new RecordingChannel();
        const results: string[] = [];
        http.send(channel, 'a', request, settlement(results, 'a1'));
        http.cancelAll(channel, 'a', 'stop');
        http.send(channel, 'a', request, settlement(results, 'a2'));

        expect(channel.sent).toEqual([1, 2]);
        expect(results).toEqual(['a1 canceled stop']);
    });
});
