/** Steps every showcase scenario takes to frame and record its clip. */
import path from 'node:path';

import type { CinnabarClient } from '../client.mts';
import type { ScenarioContext } from '../scenario.mts';
import { sleep } from '../scenario.mts';

/** The file each showcase scenario records its clip to, inside its artifacts directory. */
export const SHOWCASE_CLIP = 'showcase.mp4';

/**
 * Records `action` to the scenario's clip, and keeps recording until at least `seconds` have
 * passed, so a quick action still fills its loop.
 *
 * The recording runs on the wall clock (see {@link CinnabarClient.recordStart}); the gif encoder
 * trims each clip to its length, so the tail can run a little long.
 * @param context - The scenario's client and artifacts directory.
 * @param seconds - The shortest clip to record.
 * @param action - What the clip shows; the recording stops when it settles, even if it throws.
 */
export const recordClip = async (
    context: Pick<ScenarioContext, 'client' | 'server' | 'artifacts'>,
    seconds: number,
    action: () => Promise<void>
): Promise<void> => {
    // The harness's worlds show the client its coordinates in a corner, which a gif does not need.
    context.server.command('gamerule showcoordinates false');
    await context.client.waitFrames(2);
    // The first frame as a still beside the clip, to check the framing without playing it.
    await context.client.screenshot(path.join(context.artifacts, 'showcase-first-frame.png'));
    const started = Date.now();
    await context.client.recordStart(path.join(context.artifacts, SHOWCASE_CLIP), { fps: 30 });
    try {
        await action();
        const left = seconds * 1_000 - (Date.now() - started);
        if (left > 0) await sleep(left);
    } finally {
        await context.client.recordStop();
    }
};

/** Toggles the HUD with F1, as a player hides it for a screenshot. */
export const toggleHud = async (client: CinnabarClient): Promise<void> => {
    await client.input({ press: ['F1'] });
    await client.waitFrames(2);
};
