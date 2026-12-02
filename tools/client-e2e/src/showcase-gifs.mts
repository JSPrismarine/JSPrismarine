/**
 * Turns the showcase's clips into the README's gifs.
 *
 * ```
 * node tools/client-e2e/src/showcase-gifs.mts <artifacts> <out>
 * ```
 *
 * `<artifacts>` is the directory `run.mts --showcase --artifacts` wrote; each scenario's clip is
 * `<artifacts>/<scenario>/showcase.mp4`. Each gif lands in `<out>` under the name the README
 * links to. A gif over {@link GIF_BUDGET_BYTES} is encoded again smaller, down the ladder, and the
 * run fails when the smallest is still over, so the README never shows a gif GitHub will not load.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import type { ShowcaseCrop } from './showcase.mts';
import { showcaseGifs } from './showcase.mts';
import { SHOWCASE_CLIP } from './showcase/clip.mts';

/**
 * The largest gif the README links to. GitHub serves README images through its camo proxy,
 * which refuses images over about 5 MB; this leaves room under that.
 */
export const GIF_BUDGET_BYTES = 4 * 1024 * 1024;

/** The sizes to try, largest first: the width in pixels and the frames per second. */
export const ENCODE_LADDER: readonly { readonly width: number; readonly fps: number }[] = [
    { width: 720, fps: 15 },
    { width: 640, fps: 12 },
    { width: 560, fps: 10 },
    { width: 480, fps: 10 }
];

/**
 * ffmpeg's arguments for one gif: one palette built for the whole clip, so colors stay steady
 * frame to frame, and an ordered dither, which changes less between frames than error diffusion
 * and so compresses better.
 */
export const ffmpegArguments = (
    input: string,
    output: string,
    seconds: number,
    size: { readonly width: number; readonly fps: number },
    crop?: ShowcaseCrop
): string[] => [
    '-y',
    '-loglevel',
    'error',
    '-t',
    String(seconds),
    '-i',
    input,
    '-vf',
    `${crop === undefined ? '' : `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y},`}fps=${size.fps},scale=${size.width}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
    '-loop',
    '0',
    output
];

const main = (): void => {
    const [artifacts, out] = process.argv.slice(2).filter((argument) => argument !== '--');
    if (artifacts === undefined || out === undefined) {
        console.error('usage: showcase-gifs.mts <artifacts> <out>');
        process.exit(2);
    }
    fs.mkdirSync(out, { recursive: true });
    let failed = 0;
    for (const gif of showcaseGifs) {
        const clip = path.join(artifacts, gif.scenario.name, SHOWCASE_CLIP);
        if (!fs.existsSync(clip)) {
            console.error(`${gif.file}: no clip at ${clip}; did ${gif.scenario.name} pass?`);
            failed += 1;
            continue;
        }
        const output = path.join(out, gif.file);
        const fitted = ENCODE_LADDER.find((size) => {
            const result = spawnSync('ffmpeg', ffmpegArguments(clip, output, gif.seconds, size, gif.crop), {
                stdio: 'inherit'
            });
            if (result.status !== 0) throw new Error(`ffmpeg failed on ${clip}`);
            const bytes = fs.statSync(output).size;
            console.log(`${gif.file}: ${size.width} px at ${size.fps} fps is ${bytes} bytes`);
            return bytes <= GIF_BUDGET_BYTES;
        });
        if (fitted === undefined) {
            console.error(`${gif.file}: over ${GIF_BUDGET_BYTES} bytes even at the smallest size`);
            fs.rmSync(output);
            failed += 1;
        }
    }
    process.exitCode = failed === 0 ? 0 : 1;
};

if (import.meta.main) main();
