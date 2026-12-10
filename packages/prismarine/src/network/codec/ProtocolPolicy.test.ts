import { describe, expect, it } from 'vitest';

import Codec2193 from './Codec2193';
import Codec2225 from './Codec2225';
import Codec2259 from './Codec2259';
import { DEFAULT_PROTOCOL_SETTINGS, resolveProtocolPolicy } from './ProtocolPolicy';

/** The build's codecs, newest first, as the registry orders them. */
const codecs = [Codec2259, Codec2225, Codec2193];

/** A preview newer than every release, as a build that pins one has. */
const preview = { ...Codec2259, protocolVersion: 2300, preview: true };

describe('network/codec/ProtocolPolicy', () => {
    it('accepts the newest release only by default, with its content', () => {
        const policy = resolveProtocolPolicy(DEFAULT_PROTOCOL_SETTINGS, codecs);

        expect(policy.releases).toEqual([Codec2259]);
        expect(policy.content).toBe(Codec2259);
        expect(policy.accepted).toEqual([Codec2259]);
        expect(policy.codecFor(2225)).toBeUndefined();
        expect(policy.codecFor(2259)).toBe(Codec2259);
        expect(policy.clampedFrom).toBeUndefined();
    });

    it('accepts a preview beside the window without counting it', () => {
        const policy = resolveProtocolPolicy(DEFAULT_PROTOCOL_SETTINGS, [preview, ...codecs]);

        expect(policy.releases).toEqual([Codec2259]);
        expect(policy.content).toBe(Codec2259);
        expect(policy.accepted).toEqual([preview, Codec2259]);
        expect(policy.codecFor(2300)).toBe(preview);
    });

    it('counts the window back from the newest release, so a newer build moves it with no config change', () => {
        const settings = { window: 2, content: 'oldest' } as const;

        const before = resolveProtocolPolicy(settings, [Codec2225, Codec2193]);
        expect(before.releases).toEqual([Codec2225, Codec2193]);
        expect(before.content).toBe(Codec2193);

        // A build whose newest release is 2259 and that no longer ships 2193.
        const upgraded = resolveProtocolPolicy(settings, [Codec2259, Codec2225]);
        expect(upgraded.releases).toEqual([Codec2259, Codec2225]);
        expect(upgraded.content).toBe(Codec2225);
        expect(upgraded.codecFor(2193)).toBeUndefined();
    });

    it('takes the content from the newest release in the window unless told the oldest', () => {
        expect(resolveProtocolPolicy({ window: 2, content: 'newest' }, codecs).content).toBe(Codec2259);
    });

    it('clamps a window wider than the build supports, and says it did', () => {
        const policy = resolveProtocolPolicy({ window: 5, content: 'oldest' }, codecs);

        expect(policy.releases).toEqual([Codec2259, Codec2225, Codec2193]);
        expect(policy.content).toBe(Codec2193);
        expect(policy.clampedFrom).toBe(5);
    });

    it('holds the content to the older release the content Java release pairs with', () => {
        const policy = resolveProtocolPolicy(DEFAULT_PROTOCOL_SETTINGS, codecs, 2225);

        expect(policy.content).toBe(Codec2225);
        // The window is the network's: a 1.26.70 client still joins a world of 1.26.60 content.
        expect(policy.releases).toEqual([Codec2259]);
        expect(policy.codecFor(2225)).toBeUndefined();
    });

    it('keeps the older of the window content and the paired release', () => {
        const settings = { window: 3, content: 'oldest' } as const;

        expect(resolveProtocolPolicy(settings, codecs, 2225).content).toBe(Codec2193);
        expect(resolveProtocolPolicy({ window: 2, content: 'oldest' }, codecs, 2193).content).toBe(Codec2193);
    });

    it('leaves the content to the window for a newer pair or one the build has no codec for', () => {
        expect(resolveProtocolPolicy(DEFAULT_PROTOCOL_SETTINGS, [preview, ...codecs], 2300).content).toBe(Codec2259);
        expect(resolveProtocolPolicy(DEFAULT_PROTOCOL_SETTINGS, codecs, 2000).content).toBe(Codec2259);
    });

    it('treats a window below one as the newest release only', () => {
        expect(resolveProtocolPolicy({ window: 0, content: 'newest' }, codecs).releases).toEqual([Codec2259]);
    });
});
