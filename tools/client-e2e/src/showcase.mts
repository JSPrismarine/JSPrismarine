/**
 * The showcase: scenarios that record the clips the root README shows as gifs.
 *
 * They play like the e2e scenarios, on the same disposable server and cinnabar client, but they
 * are written to look right rather than to check behavior, so the merge group never plays them.
 * `run.mts --showcase` runs them, and `showcase-gifs.mts` turns each clip into the gif named here.
 * `.github/workflows/readme-media.yml` does both on every release and pushes the gifs to the
 * `readme-media` branch, which the README links to.
 */
import type { Scenario } from './scenario.mts';
import { crossPlay } from './showcase/cross-play.mts';
import { combat } from './showcase/combat.mts';
import { prepareWorld } from './showcase/prepare-world.mts';
import { redstoneLamp } from './showcase/redstone-lamp.mts';
import { trading } from './showcase/trading.mts';
import { villageWalk } from './showcase/village-walk.mts';
import type { ScenarioSuite } from './suites.mts';

/** One gif in the README, and the scenario that records it. */
export interface ShowcaseGif {
    readonly scenario: Scenario;
    /** The gif's file name on the `readme-media` branch, which the README links to. */
    readonly file: string;
    /** How long the gif loops for; the encoder cuts the clip to this. */
    readonly seconds: number;
    /** The part of the 1280 by 720 window the gif shows, when it is not all of it. */
    readonly crop?: ShowcaseCrop;
}

/** A rectangle of the recorded window, in its pixels from the top left. */
export interface ShowcaseCrop {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

/** Every gif the README shows, in the order the README shows them. */
export const showcaseGifs: readonly ShowcaseGif[] = [
    { scenario: villageWalk, file: 'village-walk.gif', seconds: 8 },
    { scenario: combat, file: 'combat.gif', seconds: 9 },
    // The trade screen fills the middle of the window and is too small to read at gif size uncropped.
    { scenario: trading, file: 'trading.gif', seconds: 7, crop: { x: 280, y: 125, width: 720, height: 405 } },
    { scenario: redstoneLamp, file: 'lever-lamp.gif', seconds: 6 },
    { scenario: crossPlay, file: 'cross-play.gif', seconds: 8 }
];

/**
 * The showcase suite: one noise-generated Overworld at the harness's fixed seed, so each gif
 * shows the same generated terrain around the same village (see `showcase/world.mts`).
 */
export const showcaseSuites: ScenarioSuite[] = [
    { name: 'showcase', scenarios: [villageWalk, trading, redstoneLamp, combat, crossPlay] }
];

/**
 * Generates the showcase's world before the clips, when `run.mts --world-cache` has none saved;
 * see `showcase/prepare-world.mts`.
 */
export const showcasePrepareSuite: ScenarioSuite = { name: 'showcase-world', scenarios: [prepareWorld] };
