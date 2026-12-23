<script setup lang="ts">
import { withBase } from 'vitepress';

import { data as project } from '../../project.data.mts';
import { data as releaseLine } from '../../releaseLine.data.mts';
import AudienceTabs from './components/AudienceTabs.vue';
import BentoGrid from './components/BentoGrid.vue';
import BentoTile from './components/BentoTile.vue';
import BrandButton from './components/BrandButton.vue';
import CopyButton from './components/CopyButton.vue';
import DemoServer from './components/DemoServer.vue';
import ParityBars from './components/ParityBars.vue';
import PrismMark from './components/PrismMark.vue';
import ReleaseLine from './components/ReleaseLine.vue';
import TerminalWindow from './components/TerminalWindow.vue';
import Ticker from './components/Ticker.vue';
import {
    buildAudiences,
    exampleExecutable,
    featuredPackageNames,
    headline,
    minecraftRange,
    platformList,
    requirePackage,
    requirePackages,
    tickerItems
} from './landing';

const audiences = buildAudiences(project);
const latest = project.protocols[0];
const featured = requirePackages(project, featuredPackageNames);
const installExample = requirePackage(project, '@jsprismarine/nbt');
const executable = exampleExecutable(project);
const startCommand = `chmod +x ${executable}\n./${executable}`;
</script>

<template>
    <div class="landing">
        <header class="landing__hero">
            <p class="landing__eyebrow">
                <!-- The label is set in caps, but a version keeps its own case. -->
                <i></i><span class="landing__as-is">v{{ project.version }}</span
                ><span class="landing__sep"> · </span>
                <!-- The range wraps as one piece, so no version is left alone on a line. These are Bedrock versions; Java Edition has its own range. -->
                <span class="landing__nowrap">Bedrock {{ minecraftRange(project) }}</span>
            </p>
            <h1>
                {{ headline.lines[0] }}<br />{{ headline.lines[1] }} <em>{{ headline.highlight }}</em>
            </h1>
            <div class="landing__copy">
                <p class="landing__lede">
                    A dedicated server for Minecraft: Bedrock Edition & Minecraft: Java Edition. One binary to host it,
                    real packages to build on it, and vanilla behavior driven by data, so it stays right when Bedrock
                    and Java move.
                </p>
                <div class="landing__cta">
                    <BrandButton href="/guide/running#run-the-prebuilt-server">Run a server</BrandButton>
                    <BrandButton href="/guide/" variant="outline">Read the docs</BrandButton>
                </div>
                <nav class="landing__jump" aria-label="Start where you are">
                    <span aria-hidden="true">Start as</span>
                    <a v-for="audience in audiences" :key="audience.id" :href="`#start-${audience.id}`">{{
                        audience.tab
                    }}</a>
                </nav>
                <!-- On a phone the tabs follow straight after, so one line points to them instead. -->
                <p class="landing__jump-line">
                    Here to play, build add-ons or contribute? <a href="#paths">Start where you are</a>
                </p>
                <dl class="landing__facts">
                    <div>
                        <dt>builds, no Node.js needed</dt>
                        <dd>{{ project.executables.length }}</dd>
                    </div>
                    <div>
                        <dt>protocol versions</dt>
                        <dd>{{ project.protocols.length }}</dd>
                    </div>
                    <div>
                        <dt>default port players join on</dt>
                        <dd>{{ project.defaultPort }}</dd>
                    </div>
                    <div>
                        <dt>open source license</dt>
                        <!-- Each name stays whole, so a narrow cell breaks between names, never inside one. -->
                        <dd>
                            <template v-for="(license, index) in project.licenses" :key="license"
                                >{{ index ? ' or ' : '' }}<span class="landing__license">{{ license }}</span></template
                            >
                        </dd>
                    </div>
                </dl>
            </div>
            <div class="landing__stage">
                <!-- The console's first line is the command a host runs, so it can be copied from the hero. -->
                <CopyButton class="landing__stage-copy" :text="startCommand" />
                <TerminalWindow>
                    <span class="t-line"><span class="t-prompt">$</span> ./{{ executable }}</span>
                    <span class="t-line"
                        ><span class="t-ok">[info]</span> Starting JSPrismarine server version v{{
                            project.version
                        }}
                        for Minecraft: Bedrock Edition on {{ project.protocols.length }} protocol version{{
                            project.protocols.length === 1 ? '' : 's'
                        }}:</span
                    >
                    <span v-for="(entry, index) in project.protocols" :key="entry.protocol" class="t-line">
                        protocol <span class="t-warn">{{ entry.protocol }}</span>:
                        <span class="t-warn">{{ entry.minecraft.join(', ') }}</span><span
                            v-if="index === 0"
                            class="t-dim"
                        >
                            (advertised in the MOTD)</span
                        ></span
                    >
                    <span class="t-line"
                        ><span class="t-ok">[info]</span> JSPrismarine is now listening on port
                        <span class="t-warn">{{ project.defaultPort }}</span></span
                    >
                    <span class="t-line"><span class="t-prompt">&gt;</span> <span class="t-cursor"></span></span>
                </TerminalWindow>
            </div>
            <PrismMark class="landing__prism" size="100%" />
        </header>

        <DemoServer class="landing__bleed" :demo="project.demo" :versions="minecraftRange(project)" />

        <section class="landing__paths" aria-labelledby="paths">
            <!-- The hero's audience links land here, on the section's top, and the tabs select from the fragment. -->
            <span
                v-for="audience in audiences"
                :id="`start-${audience.id}`"
                :key="audience.id"
                class="landing__anchor"
                aria-hidden="true"
            ></span>
            <!-- no-anchor: the landing page has no doc styles to draw the mark; its hero links here -->
            <h2 id="paths">Start where you are.</h2>
            <AudienceTabs :audiences="audiences" anchor="start" />
        </section>

        <BentoGrid>
            <BentoTile tone="accent" class="landing__stat">
                <div class="bento-figure is-dotted">{{ latest.minecraft.at(-1) }}</div>
                <p class="bento-caption">
                    <b>Newest Minecraft release</b>It joins on protocol {{ latest.protocol }}, and older releases back
                    to {{ minecraftRange(project).split(' to ')[0] }} still connect.
                    <a :href="withBase('/guide/joining')">Which versions join</a>
                </p>
            </BentoTile>
            <BentoTile tone="signal" class="landing__stat">
                <div class="bento-figure">{{ project.packages.length }}</div>
                <p class="bento-caption">
                    <b>Published packages</b>Protocol, transport, world and server, each on npm.
                    <a :href="withBase('/packages')">Browse them</a>
                </p>
            </BentoTile>
            <BentoTile tone="deep" :span="2">
                <p class="bento-caption">
                    <b>Take the pieces you need</b>Every package carries its own README and API reference.
                </p>
                <ul class="landing__packages">
                    <li v-for="pkg in featured" :key="pkg.name">
                        <a :href="withBase(pkg.reference)" :title="pkg.description">{{ pkg.name }}</a>
                    </li>
                    <li>
                        <a :href="withBase('/packages')">All {{ project.packages.length }}</a>
                    </li>
                </ul>
                <div class="landing__install">
                    <code>pnpm add {{ installExample.name }}</code>
                    <CopyButton :text="`pnpm add ${installExample.name}`" />
                </div>
            </BentoTile>
            <BentoTile :span="4">
                <p class="bento-caption">
                    <b>Parity, in public</b>Each family of vanilla behavior has a test and a row on the
                    <a :href="withBase('/parity')">tracker</a>.
                </p>
                <ParityBars />
            </BentoTile>
            <BentoTile v-if="releaseLine.history[0]" tone="deep" :span="6">
                <p class="bento-caption">
                    <b>Ride the releases</b>Each stop is a release, sized by how much it changed. Pick one to read what
                    it brought. <a :href="withBase('/releases')">All release notes</a>
                </p>
                <ReleaseLine
                    :history="releaseLine.history"
                    :changelog-url="releaseLine.changelogUrl"
                    :pending="releaseLine.pending"
                    :pending-url="releaseLine.pendingUrl"
                />
            </BentoTile>
        </BentoGrid>

        <Ticker :items="tickerItems" />

        <section class="landing__close" aria-labelledby="close">
            <div>
                <!-- no-anchor: the landing page's closing call to action, not a section to share -->
                <h2 id="close">Run it in a minute.</h2>
                <p>
                    Download the build for your system, make it executable and start it. Players connect on port
                    {{ project.defaultPort }}.
                </p>
                <div class="landing__cta">
                    <BrandButton :href="project.releasesUrl">Download v{{ project.version }}</BrandButton>
                    <BrandButton href="/guide/running" variant="outline">Read the guide</BrandButton>
                </div>
                <p class="landing__also">
                    Here to play? <a href="#demo">Join the demo server</a>. Here to change it?
                    <a :href="withBase('/contributing')">Contribute</a>.
                </p>
            </div>
            <div class="landing__command">
                <pre>{{ startCommand }}</pre>
                <CopyButton class="landing__copy-button" :text="startCommand" />
            </div>
        </section>
    </div>
</template>

<style scoped>
.landing {
    display: grid;
    /*
     * Three columns: a gutter, the page's 1200px column, and a gutter. Everything sits in the middle one,
     * and a full-width band spans all three. minmax(0, …) stops the ticker's unbroken line from widening
     * the page on phones.
     */
    grid-template-columns: minmax(16px, 1fr) minmax(0, 1200px) minmax(16px, 1fr);
    row-gap: var(--jsp-gap);
    padding: 10px 0 24px;
    color: var(--jsp-cream);
}

.landing > * {
    grid-column: 2;
}

/* A full-width band runs from one edge of the window to the other. */
.landing > .landing__bleed {
    grid-column: 1 / -1;
}

.landing__hero {
    display: grid;
    /* The mark stands beside the headline, and the console runs beside the copy. */
    grid-template-areas:
        'eyebrow eyebrow prism'
        'title title prism'
        'copy stage stage';
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.8fr) minmax(0, 0.5fr);
    column-gap: clamp(20px, 3vw, 40px);
    padding: clamp(16px, 3vw, 32px);
    overflow: hidden;
    background: var(--jsp-forest);
    border-radius: var(--jsp-radius-panel);
}

.landing__eyebrow {
    grid-area: eyebrow;
    margin: 0;
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-mint);
    text-transform: uppercase;
    letter-spacing: 0.12em;
}

/* Primary buttons on forest cast a mint shadow; ink would vanish into the panel. */
.landing__hero,
.landing__close {
    --jsp-primary-shadow: var(--jsp-mint);
}

.landing__as-is {
    text-transform: none;
}

.landing__nowrap {
    white-space: nowrap;
}

/* Too narrow for one line, the range takes its own line, so no separator dangles at a line end. */
@media (max-width: 480px) {
    .landing__sep {
        display: none;
    }

    .landing__eyebrow .landing__nowrap {
        display: block;
    }
}

.landing__eyebrow i {
    /* Inline, so the marker stays on the first line when the eyebrow wraps on a phone. */
    display: inline-block;
    margin-right: 10px;
    vertical-align: -1px;
    width: 10px;
    height: 10px;
    background: var(--jsp-signal);
}

.landing h1 {
    grid-area: title;
    margin: 18px 0 22px;
    font-size: clamp(44px, 10.5vw, 124px);
    font-weight: 800;
    line-height: 0.88;
    letter-spacing: -0.055em;
    color: var(--jsp-cream);
}

.landing h1 em {
    display: inline-block;
    padding: 0 0.12em;
    margin-left: -0.05em;
    font-style: normal;
    color: var(--jsp-on-accent);
    background: var(--jsp-accent);
    transform: rotate(-1.5deg);
}

.landing__copy {
    grid-area: copy;
}

.landing__lede {
    max-width: 46ch;
    margin: 0;
    font-size: clamp(16px, 2vw, 20px);
    color: var(--jsp-mint);
}

.landing__cta {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    margin: 26px 0 14px;
}

/* Facts the repository records, so the first screen shows evidence and not only claims. */
.landing__facts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 20px;
    margin: 4px 0 24px;
}

.landing__facts div {
    /* The figure leads and the label follows, whatever the markup order, so figures share a top line. */
    display: grid;
    grid-template-areas: 'figure' 'label';
    align-content: start;
    gap: 4px;
    padding-top: 10px;
    border-top: 2px solid color-mix(in srgb, var(--jsp-mint) 35%, transparent);
}

.landing__facts dd {
    grid-area: figure;
    margin: 0;
    font-size: 26px;
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.03em;
    color: var(--jsp-cream);
}

.landing__facts dt {
    grid-area: label;
    font: var(--jsp-label-size) / 1.4 var(--vp-font-family-mono);
    color: var(--jsp-mint);
}

.landing__license {
    white-space: nowrap;
}

.landing__jump {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin: 20px 0 24px;
}

.landing__jump span {
    /* The label takes its own line, so the four links share one row. */
    flex-basis: 100%;
    margin-right: 4px;
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-mint);
    text-transform: uppercase;
    letter-spacing: 0.12em;
}

.landing__jump a {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
    padding: 0 13px;
    font-size: 14px;
    font-weight: 700;
    color: var(--jsp-cream);
    text-decoration: none;
    /* Mixed with the hero's forest, not transparency, so the edge is a flat color like every other. */
    border: 2px solid color-mix(in srgb, var(--jsp-mint) 55%, var(--jsp-forest));
    border-radius: 99px;
}

/* Each link jumps down the page, and says so. */
.landing__jump a::after {
    margin-left: 6px;
    content: '↓' / '';
}

.landing__jump a:hover {
    color: var(--jsp-on-accent);
    background: var(--jsp-accent);
    border-color: var(--jsp-accent);
}

/* Phones get the one line in place of the four links. */
.landing__jump-line {
    display: none;
}

@media (max-width: 640px) {
    .landing__jump {
        display: none;
    }

    .landing__jump-line {
        display: block;
    }
}

.landing__jump-line {
    margin: 14px 0 24px;
    font-size: 15px;
    color: var(--jsp-mint);
}

.landing__jump-line a {
    font-weight: 800;
    color: var(--jsp-cream);
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
}

.landing__jump-line a::after {
    margin-left: 4px;
    content: '↓' / '';
}

/* Every command on the page can be copied, this one included. */
.landing__install {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    padding: 6px 6px 6px 12px;
    font: 13px var(--vp-font-family-mono);
    color: var(--jsp-term-text);
    background: var(--jsp-ink);
    border-radius: var(--jsp-radius-control);
}

.landing__stage {
    grid-area: stage;
    min-width: 0;
}

.landing__stage {
    align-self: end;
    margin-bottom: 24px;
}

.landing__stage {
    position: relative;
}

.landing__stage-copy {
    position: absolute;
    top: 46px;
    right: 14px;
    z-index: 1;
}

.landing__stage :deep(.terminal) {
    box-shadow: var(--jsp-shadow-offset) var(--jsp-shadow-offset) 0 var(--jsp-deep);
}

.landing__prism {
    grid-area: prism;
    align-self: end;
    justify-self: end;
    width: min(100%, 300px);
    height: auto;
}

.landing__paths {
    position: relative;
    padding: clamp(16px, 3vw, 32px);
    color: var(--jsp-ink);
    background: var(--jsp-cream);
    border-radius: var(--jsp-radius-panel);
}

/* A cream slab would be the brightest thing on a dark page, so the panel turns deep and its text cream. */
.dark .landing__paths {
    color: var(--jsp-cream);
    /* A filled deep block like its neighbors, so it reads as a panel; forest cards and ink code sit on it. */
    background: var(--jsp-deep);
}

.landing__anchor {
    position: absolute;
    top: 0;
    scroll-margin-top: calc(var(--vp-nav-height) + var(--jsp-gap));
}

.landing__paths h2 {
    padding: 0;
    margin: 0;
    font-size: clamp(28px, 5vw, 52px);
    font-weight: 800;
    line-height: 0.95;
    letter-spacing: -0.04em;
    color: inherit;
    border: 0;
}

/* A figure tile sets its number beside its caption, so the pair fills the tile instead of leaving a gap. */
.landing .landing__stat {
    flex-flow: row wrap;
    gap: 12px clamp(16px, 3vw, 32px);
    align-items: center;
    min-height: 0;
}

/* The caption keeps a readable width; next to a wide figure it moves below it instead of narrowing. */
.landing .landing__stat :deep(.bento-caption) {
    flex: 1 1 240px;
}

.landing .landing__stat :deep(.bento-figure) {
    flex: none;
    font-size: clamp(72px, 10vw, 128px);
}

.landing__packages {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0;
    margin: 0;
    list-style: none;
}

.landing__packages li {
    margin: 0;
}

.landing__packages a {
    display: block;
    overflow-wrap: anywhere;
    padding: 4px 8px;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-mint);
    text-decoration: none;
    border: 1.5px solid var(--jsp-accent);
    border-radius: 6px;
}

.landing__packages a:hover {
    color: var(--jsp-on-accent);
    background: var(--jsp-accent);
}

.landing :deep(.bento-caption code) {
    padding: 0;
    font-size: 0.9em;
    color: inherit;
    background: none;
}

.landing :deep(.bento-caption a) {
    font-weight: 800;
    color: inherit;
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
}

.landing__close {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    gap: clamp(20px, 4vw, 48px);
    align-items: center;
    padding: clamp(20px, 4vw, 48px) clamp(16px, 3vw, 32px);
    background: var(--jsp-forest);
    border-radius: var(--jsp-radius-panel);
}

.landing__close h2 {
    padding: 0;
    margin: 0 0 12px;
    font-size: clamp(32px, 5.5vw, 64px);
    font-weight: 800;
    line-height: 0.95;
    letter-spacing: -0.045em;
    color: var(--jsp-cream);
    border: 0;
}

.landing__close p {
    max-width: 44ch;
    margin: 0;
    font-size: clamp(16px, 1.8vw, 18px);
    color: var(--jsp-mint);
}

.landing__close .landing__cta {
    margin-bottom: 0;
}

.landing__close .landing__also {
    margin-top: 20px;
    font-size: 15px;
}

.landing__also a {
    font-weight: 800;
    color: var(--jsp-cream);
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
}

.landing__command {
    position: relative;
    min-width: 0;
    padding: 20px;
    background: var(--jsp-ink);
    border-radius: var(--jsp-radius-control);
}

.landing__command pre {
    padding-bottom: 36px;
    margin: 0;
    overflow-x: auto;
    font: 14px/1.8 var(--vp-font-family-mono);
    color: var(--jsp-term-text);
}

.landing__copy-button {
    position: absolute;
    right: 14px;
    bottom: 14px;
}

@media (max-width: 640px) {
    /* A figure tile stacks its number over its caption, so the caption gets the full width. */
    .landing .landing__stat {
        flex-direction: column;
        align-items: flex-start;
    }

    /* Stacked, the caption's flex basis would turn into a height; it takes only what its text needs. */
    .landing .landing__stat :deep(.bento-caption) {
        flex: none;
    }

    /* Both calls to action take the full width, so neither reads as the smaller one by accident. */
    .landing__cta :deep(.brand-button) {
        flex: 1 1 100%;
        text-align: center;
    }

    /* The primary's offset shadow falls outside its box, so it gives up that much width to keep the
       stack's right edge straight. */
    .landing__cta :deep(.brand-button.is-primary) {
        max-width: calc(100% - var(--jsp-shadow-offset));
    }
}

@media (max-width: 760px) {
    .landing__hero {
        grid-template-areas:
            'eyebrow'
            'title'
            'copy'
            'stage';
        grid-template-columns: minmax(0, 1fr);
    }

    .landing__stage {
        margin-bottom: 0;
    }

    .landing__prism {
        display: none;
    }

    .landing__close {
        grid-template-columns: minmax(0, 1fr);
    }
}
</style>
