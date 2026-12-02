<script setup lang="ts">
import { withBase } from 'vitepress';
import { computed, ref } from 'vue';

import type { PublishedPackage } from '../../../project.data.mts';
import { groupPackages } from '../packageAreas';
import HeadingAnchor from './HeadingAnchor.vue';

const props = defineProps<{ packages: PublishedPackage[]; repositoryUrl: string }>();
const query = ref('');

/** The version every package shares, when they all ship at one; cards then leave it out. */
const sharedVersion = computed(() => {
    const versions = new Set(props.packages.map(({ version }) => version));
    return versions.size === 1 ? [...versions][0] : undefined;
});

/** The npm scope every package shares, when they share one; the count line names it once for all cards. */
const scope = computed(() => {
    const scopes = new Set(props.packages.map(({ name }) => name.slice(0, name.indexOf('/'))));
    return scopes.size === 1 ? [...scopes][0] : undefined;
});

const areas = computed(() => groupPackages(props.packages));

const shown = computed(() => {
    const term = query.value.trim().toLowerCase();
    if (!term) return props.packages;
    return props.packages.filter(({ name, description }) => `${name} ${description}`.toLowerCase().includes(term));
});

/** The areas with the packages the filter keeps, leaving out areas it empties. */
const shownAreas = computed(() => {
    const kept = new Set(shown.value);
    return areas.value
        .map((area) => ({ ...area, packages: area.packages.filter((pkg) => kept.has(pkg)) }))
        .filter((area) => area.packages.length);
});
</script>

<template>
    <div class="package-directory">
        <label class="package-directory__search">
            <span>Filter {{ packages.length }} packages</span>
            <input v-model="query" type="search" placeholder="protocol, nbt, worldgen..." />
        </label>
        <p class="package-directory__count" aria-live="polite">
            {{
                shown.length === packages.length
                    ? `${packages.length} packages`
                    : `${shown.length} of ${packages.length}`
            }}{{ scope ? ` under ${scope}` : '' }}{{ sharedVersion ? `, all at ${sharedVersion}` : '' }}
        </p>
        <nav class="package-directory__areas" aria-label="Package areas">
            <a v-for="area in shownAreas" :key="area.id" :href="`#${area.id}`"
                >{{ area.title }} <span>{{ area.packages.length }}</span></a
            >
        </nav>
        <section v-for="area in shownAreas" :key="area.id" class="package-area">
            <h2 :id="area.id">
                {{ area.title }} <span class="package-area__count">{{ area.packages.length }}</span>
                <HeadingAnchor :id="area.id" :title="area.title" />
            </h2>
            <p class="package-area__description">{{ area.description }}</p>
            <ul class="package-directory__grid">
                <li v-for="pkg in area.packages" :key="pkg.name" class="package-card">
                    <div class="package-card__head">
                        <!-- The name opens the API reference, and so does the whole card; README and npm follow as
                             quieter links. -->
                        <h3>
                            <a :href="withBase(pkg.reference)"
                                ><span class="package-card__scope" :class="{ 'is-shared': scope }">{{
                                    pkg.name.slice(0, pkg.name.indexOf('/') + 1)
                                }}</span
                                >{{ pkg.name.slice(pkg.name.indexOf('/') + 1) }}</a
                            >
                        </h3>
                        <span v-if="!sharedVersion" class="package-card__version">{{ pkg.version }}</span>
                    </div>
                    <p>{{ pkg.description }}</p>
                    <nav :aria-label="`${pkg.name} links`">
                        <a :href="`${repositoryUrl}/tree/master/packages/${pkg.directory}#readme`">README</a>
                        <a :href="`https://www.npmjs.com/package/${pkg.name}`">npm</a>
                    </nav>
                </li>
            </ul>
        </section>
        <p v-if="!shown.length">No package matches “{{ query }}”.</p>
    </div>
</template>

<style scoped>
.package-directory__search {
    display: grid;
    gap: 6px;
    max-width: none;
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-text-2);
    text-transform: uppercase;
    letter-spacing: 0.1em;
}

.package-directory__search input {
    padding: 10px 14px;
    font: var(--jsp-input-size) var(--vp-font-family-base);
    color: var(--vp-c-text-1);
    text-transform: none;
    letter-spacing: 0;
    background: var(--vp-c-bg-soft);
    border: 2px solid var(--vp-c-divider);
    border-radius: var(--jsp-radius-control);
}

.package-directory__search input:focus-visible {
    border-color: var(--jsp-accent);
    outline: none;
}

.package-directory__count {
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-text-2);
}

.package-directory__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
    gap: var(--jsp-gap);
    padding: 0;
    margin: 0;
    list-style: none;
}

.package-card {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 18px;
    margin: 0;
    background: var(--vp-c-bg-soft);
    border-radius: var(--jsp-radius-panel);
    /* A hairline edge, so a soft card on the light page does not wash into it. */
    box-shadow: inset 0 0 0 1px var(--vp-c-divider);
}

.package-card__head {
    display: flex;
    gap: 10px;
    align-items: baseline;
    justify-content: space-between;
}

/* A scope every card shares is named once above the cards; screen readers still hear the full name. */
.package-card__scope.is-shared {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
}

.package-card__scope {
    display: block;
    margin-bottom: 2px;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    letter-spacing: 0;
    color: var(--vp-c-text-2);
}

.package-card__version {
    flex: none;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-text-2);
}

/* A package name is an identifier, so it is mono: display type's tight tracking squeezes its hyphens. */
.package-card h3 {
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
    font: 700 17px/1.2 var(--vp-font-family-mono);
    letter-spacing: 0;
}

.package-card code {
    max-width: 100%;
    overflow-wrap: break-word;
    justify-self: start;
    align-self: flex-start;
    font-size: var(--jsp-label-size);
}

.package-card p {
    flex: 1;
    margin: 4px 0 8px;
    font-size: 14px;
    line-height: 1.5;
    color: var(--vp-c-text-2);
}

.package-card nav {
    display: flex;
    flex-wrap: nowrap;
    gap: 18px;
    padding-top: 10px;
    border-top: 1px solid var(--vp-c-divider);
}

/* The links are quiet mono text: the card is the main way in, and a 2px edge would mark them as
   controls. */
.package-card nav a {
    display: inline-flex;
    align-items: center;
    min-height: 28px;
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-text-2);
    white-space: nowrap;
    text-decoration: none;
}

/* README and npm sit above the card's own link, and underline only when pointed at or focused. */
.package-card nav a {
    position: relative;
    z-index: 1;
}

.package-card nav a:is(:hover, :focus-visible) {
    color: var(--vp-c-text-1);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
}

/* A touch screen has no pointer to hover with, so there, and at phone width, the links are underlined at
   rest. */
@media (hover: none), (max-width: 640px) {
    .package-card nav a {
        text-decoration: underline;
        text-decoration-thickness: 1px;
        text-underline-offset: 3px;
    }
}

/* On a phone each link reaches the full touch target. */
@media (max-width: 640px) {
    /* Tighter cards on a phone, so a screen shows more than a handful of packages. */
    .package-card {
        gap: 2px;
        padding: 12px 14px 0;
    }

    .package-card nav {
        flex-wrap: wrap;
        gap: 0 20px;
        padding-top: 0;
        border-top: 0;
    }

    .package-card nav a {
        min-height: var(--jsp-target);
    }
}

.package-directory__search input::placeholder {
    color: var(--vp-c-text-2);
}
.package-area h2 {
    margin-top: 40px;
}

.package-area__count {
    display: inline-flex;
    align-items: center;
    padding: 2px 10px;
    margin-left: 6px;
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    vertical-align: middle;
    letter-spacing: 0;
    color: var(--vp-c-text-1);
    border: 1.5px solid var(--vp-c-divider);
    border-radius: 99px;
}

/* A jump list of the areas, so the whole directory reads in one screen. */
.package-directory__areas {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 4px 0 8px;
}

.package-directory__areas a {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    min-height: 36px;
    padding: 0 12px;
    font-weight: 700;
    color: var(--vp-c-text-1);
    text-decoration: none;
    /* A filter is a control, so it has the 2px edge. */
    border: 2px solid var(--vp-c-divider);
    border-radius: 99px;
}

.package-directory__areas a:hover {
    border-color: var(--vp-c-text-1);
}

.package-directory__areas span {
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-text-2);
}

.package-area__description {
    margin: 0 0 14px;
    color: var(--vp-c-text-2);
}

.package-card h3 a {
    font-weight: 800;
    color: inherit;
    text-decoration: none;
}

/* The name's link covers the card, so the whole card opens the API reference. */
.package-card {
    position: relative;
}

.package-card h3 a::before {
    position: absolute;
    inset: 0;
    content: '';
    border-radius: inherit;
}

/* The arrow the API index's link cards carry, so the card reads as a link. */
.package-card h3 a::after {
    margin-left: 8px;
    font-weight: 700;
    color: var(--vp-c-text-2);
    content: '→' / '';
}

.package-card:hover {
    box-shadow: inset 0 0 0 1px var(--vp-c-text-1);
}

/* The focus ring goes round the card the link covers, with the site's signal ring and ink band. */
.package-card h3 a:focus-visible {
    outline: none;
    box-shadow: none;
}

.package-card:has(h3 a:focus-visible) {
    outline: 3px solid var(--jsp-signal);
    outline-offset: 2px;
    box-shadow: 0 0 0 2px var(--jsp-ink);
}
</style>
