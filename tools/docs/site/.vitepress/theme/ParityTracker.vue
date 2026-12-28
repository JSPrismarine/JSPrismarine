<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import type { TrackerCase } from '../../../../../packages/parity/src/dashboard/tracker.ts';
import {
    behaviorProgress,
    isBehaviorFamily,
    trackerPrimaryProgressPercent,
    trackerProgressPercent,
    trackerProgressTotal
} from '../../../../../packages/parity/src/dashboard/trackerProgress.ts';
import type { TrackerSummaryFamily } from '../../../../../packages/parity/src/dashboard/trackerSummary.ts';
import type { ParityPageData } from '../../parity.data.mts';
import { groupProgress, useTrackerCases, withCases } from './parity';
import HeadingAnchor from './components/HeadingAnchor.vue';
import ParityHistoryGraph from './ParityHistoryGraph.vue';
import { copyText } from './clipboard.ts';

/**
 * The page renders from the build-time summary, on the server and on the client's first render, so
 * the two match. Once mounted, the group tiles become filters and the case chunks load; until they
 * do, and if they fail, each family lists its open gaps from the summary instead of every case.
 */
const props = defineProps<{ snapshot: ParityPageData | null }>();

const statuses = [
    { id: 'all', label: 'Any status' },
    { id: 'passed', label: 'Passing' },
    { id: 'failed', label: 'Failing' },
    { id: 'not measured', label: 'Not measured' },
    { id: 'intentional', label: 'Intentional differences' },
    { id: 'deferred', label: 'Deferred' },
    { id: 'defect', label: 'Known defects' }
] as const;
const CASES_PER_FAMILY_PAGE = 20;
/** Query-parameter keys for the filter state a reader can share in the address, as the benchmarks page does. */
const QUERY = { group: 'group', status: 'status', search: 'search', sort: 'sort', expanded: 'expanded' } as const;
/** One locale on the server and in every browser, so the hydrated numbers match the rendered ones. */
const count = new Intl.NumberFormat('en-US');
const activeGroup = ref('all');
const activeStatus = ref<(typeof statuses)[number]['id']>('all');
const query = ref('');
const search = ref('');
const expanded = ref(false);
/** Families sort by pass rate, lowest first, so the open gaps lead; the toggle switches to A to Z. */
const sortByName = ref(false);
const familyCaseLimits = ref<Record<string, number>>({});
/** False on the server and through hydration; controls that need JavaScript render only once it is true. */
const hydrated = ref(false);
const summary = computed(() => props.snapshot?.summary ?? null);
const { cases, loadError } = useTrackerCases(props.snapshot?.caseChunks ?? []);
let searchTimer: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
    hydrated.value = true;
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const group = params.get(QUERY.group);
    if (group !== null && groups.value.some((entry) => entry.id === group)) activeGroup.value = group;
    const status = params.get(QUERY.status);
    if (status !== null && statuses.some((entry) => entry.id === status)) activeStatus.value = status;
    const search = params.get(QUERY.search);
    if (search !== null) query.value = search;
    const sort = params.get(QUERY.sort);
    if (sort !== null) sortByName.value = sort === '1';
    const expandedParam = params.get(QUERY.expanded);
    if (expandedParam !== null) expanded.value = expandedParam === '1';

    // Each later choice rewrites the address in place, so Back still leaves the page and the
    // filtered view can be shared as a link, as the benchmarks page does.
    watch([activeGroup, activeStatus, query, sortByName, expanded], () => {
        const next = new URLSearchParams(window.location.search);
        const set = (key: string, value: string, fallback: string) =>
            value === fallback ? next.delete(key) : next.set(key, value);
        set(QUERY.group, activeGroup.value, 'all');
        set(QUERY.status, activeStatus.value, 'all');
        set(QUERY.search, query.value, '');
        set(QUERY.sort, sortByName.value ? '1' : '0', '0');
        set(QUERY.expanded, expanded.value ? '1' : '0', '0');
        const searchStr = next.toString();
        window.history.replaceState(
            window.history.state,
            '',
            `${window.location.pathname}${searchStr ? `?${searchStr}` : ''}${window.location.hash}`
        );
    });
});

watch(query, (value) => {
    if (searchTimer !== undefined) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        search.value = value;
        familyCaseLimits.value = {};
    }, 120);
});

watch([activeGroup, activeStatus], () => {
    familyCaseLimits.value = {};
});

onBeforeUnmount(() => {
    if (searchTimer !== undefined) clearTimeout(searchTimer);
});

const behavior = computed(() =>
    summary.value === null ? { passed: 0, tracked: 0 } : behaviorProgress(summary.value.families)
);

/** The headline: Java's gameplay systems that match it, or the behavior score for a snapshot without them. */
const headline = computed(() => summary.value?.systems ?? behavior.value);

const groups = computed(() => {
    const snapshot = summary.value;
    if (snapshot === null) return [{ id: 'all', label: 'All', passed: 0, tracked: 0 }];
    // A group with behavior families shows their score, the measure the headline and the landing page
    // use, so one label never carries two numbers; a group of data tables alone shows its comparisons.
    const behaviorGroups = new Map(
        groupProgress(snapshot.families.filter((family) => isBehaviorFamily(family.id))).map((group) => [
            group.id,
            group
        ])
    );
    return [
        {
            id: 'all',
            label: 'All',
            ...behavior.value,
            measure: 'behavior'
        },
        ...groupProgress(snapshot.families).map((group) => {
            const scored = behaviorGroups.get(group.id);
            return scored && scored.tracked > 0
                ? { ...group, passed: scored.passed, tracked: scored.tracked, measure: 'behavior' }
                : { ...group, measure: 'comparisons' };
        })
    ];
});

const sourceRevision = computed(() =>
    summary.value !== null && /^[0-9a-f]{40}$/i.test(summary.value.sourceCommit) ? summary.value.sourceCommit : 'master'
);
const commitUrl = computed(() => `https://github.com/JSPrismarine/JSPrismarine/commit/${sourceRevision.value}`);
const sourceUrl = (file: string, line?: number): string =>
    `https://github.com/JSPrismarine/JSPrismarine/blob/${sourceRevision.value}/${file}${line === undefined ? '' : `#L${line}`}`;

/** A family as the list shows it: its counts, how many cases match, and the ones on screen. */
interface FamilyRow extends TrackerSummaryFamily {
    readonly matchCount: number;
    readonly visibleCases: readonly TrackerCase[];
}

/** Each family with its cases, grouped once when the chunks arrive rather than on every filter change. */
const loadedFamilies = computed(() =>
    summary.value === null || cases.value === null ? null : withCases(summary.value.families, cases.value)
);

const visibleFamilies = computed(() => {
    const snapshot = summary.value;
    if (snapshot === null) return [];
    const searchTerm = search.value.trim().toLocaleLowerCase();
    const inGroup = (family: TrackerSummaryFamily) => activeGroup.value === 'all' || family.group === activeGroup.value;

    // Before the cases load, a family lists its open gaps, and its count is every case it has.
    const loaded = loadedFamilies.value;
    const rows: FamilyRow[] =
        loaded === null
            ? snapshot.families
                  .filter(inGroup)
                  .map((family) => ({ ...family, matchCount: family.caseCount, visibleCases: family.openGaps }))
            : loaded
                  .filter(inGroup)
                  .map((family) => {
                      const matchingCases = family.cases.filter((entry) => {
                          const matchesStatus = activeStatus.value === 'all' || entry.status === activeStatus.value;
                          const searchable = [
                              family.id,
                              entry.title,
                              entry.context,
                              entry.details,
                              entry.references?.map((part) => part.text).join(' '),
                              entry.runtimeSupport?.status,
                              entry.runtimeSupport?.details,
                              entry.sourceFile
                          ]
                              .filter(Boolean)
                              .join(' ')
                              .toLocaleLowerCase();
                          return matchesStatus && (searchTerm === '' || searchable.includes(searchTerm));
                      });
                      const limit = familyCaseLimits.value[family.id] ?? CASES_PER_FAMILY_PAGE;
                      return {
                          ...family,
                          matchCount: matchingCases.length,
                          visibleCases: matchingCases.slice(0, limit)
                      };
                  })
                  .filter(
                      (family) =>
                          family.matchCount > 0 ||
                          (searchTerm === '' && activeStatus.value === 'all' && family.cases.length === 0)
                  );

    return rows.sort((left, right) => {
        if (sortByName.value) return left.id.localeCompare(right.id);
        const rate = (family: FamilyRow) => family.passed / Math.max(trackerProgressTotal(family), 1);
        return rate(left) - rate(right) || left.id.localeCompare(right.id);
    });
});

const displayedCaseCount = computed(() =>
    visibleFamilies.value.reduce((total, family) => total + family.visibleCases.length, 0)
);
const matchingCaseCount = computed(() => visibleFamilies.value.reduce((total, family) => total + family.matchCount, 0));

/** Failing checks, known defects and deferred work: everything the summary's open gaps are cut from. */
const openGapCount = (family: TrackerSummaryFamily): number => family.failed + family.defects + family.deferred;

/** The family's nonzero counts, by status, for the line a family shows before its cases load. */
const familyCounts = (family: TrackerSummaryFamily) =>
    [
        { status: 'passed', label: 'passing', value: family.passed },
        { status: 'failed', label: 'failing', value: family.failed },
        { status: 'not-measured', label: 'not measured', value: family.notMeasured },
        { status: 'intentional', label: 'intentional differences', value: family.intentional },
        { status: 'deferred', label: 'deferred', value: family.deferred },
        { status: 'defect', label: 'known defects', value: family.defects }
    ].filter((entry) => entry.value > 0);

const loadMoreCases = (familyId: string): void => {
    const currentLimit = familyCaseLimits.value[familyId] ?? CASES_PER_FAMILY_PAGE;
    familyCaseLimits.value = { ...familyCaseLimits.value, [familyId]: currentLimit + CASES_PER_FAMILY_PAGE };
};

const selectedGroup = (id: string): void => {
    activeGroup.value = id;
};

const percentage = trackerProgressPercent;

/** The address with the current filter state, or the page path when nothing is filtered. */
const shareUrl = computed(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams();
    if (activeGroup.value !== 'all') params.set(QUERY.group, activeGroup.value);
    if (activeStatus.value !== 'all') params.set(QUERY.status, activeStatus.value);
    if (query.value !== '') params.set(QUERY.search, query.value);
    if (sortByName.value) params.set(QUERY.sort, '1');
    if (expanded.value) params.set(QUERY.expanded, '1');
    const search = params.toString();
    return search
        ? `${window.location.origin}${window.location.pathname}?${search}`
        : `${window.location.origin}${window.location.pathname}`;
});

/** Copies the current filtered address so the reader can share the same view. */
const copyUrl = async (): Promise<void> => {
    await copyText(shareUrl.value, { message: 'Link copied', detail: shareUrl.value });
};
</script>

<template>
    <div v-if="summary" class="tracker">
        <header class="tracker-hero">
            <p class="tracker-eyebrow">
                <i></i>Parity tracker · generated
                <time :datetime="summary.generatedAt">{{ summary.generatedAt.slice(0, 10) }}</time>
                <!-- A snapshot without a commit (a local build) names the branch, not a fake commit. -->
                <template v-if="sourceRevision !== 'master'">
                    · commit <a :href="commitUrl">{{ sourceRevision.slice(0, 7) }}</a></template
                ><template v-else> · from <a :href="commitUrl.replace('/commit/', '/tree/')">master</a></template>
            </p>
            <h1>How close to vanilla.</h1>
            <!--
                The headline counts Java's gameplay systems, one each, so a whole missing system moves it
                by one in a few dozen. The row-based behavior score under it averages tens of thousands of
                block and item rows, where a missing system moves it by one row.
            -->
            <div class="overview-score">
                <strong class="score-percent"
                    >{{ trackerPrimaryProgressPercent(headline.passed, headline.tracked) }}<span>%</span></strong
                >
                <div class="score-copy">
                    <!-- no-anchor: the label of the score tile, not a section to link to -->
                    <h2>{{ summary.systems ? 'gameplay systems' : 'behavior parity' }}</h2>
                    <span v-if="summary.systems"
                        >{{ summary.systems.passed }} of Java's {{ summary.systems.tracked }} gameplay systems, such as
                        eating, fishing and sleeping, match it.</span
                    >
                    <span
                        >{{ trackerPrimaryProgressPercent(behavior.passed, behavior.tracked) }}% behavior parity:
                        {{ count.format(behavior.passed) }} of {{ count.format(behavior.tracked) }} tracked behavior
                        comparisons passing.</span
                    >
                </div>
            </div>
            <progress
                class="overall-progress"
                :value="headline.passed"
                :max="Math.max(headline.tracked, 1)"
                :aria-label="`${headline.passed} of ${headline.tracked} ${summary.systems ? 'gameplay systems matching Java' : 'tracked behavior comparisons passing'}`"
            />
            <!-- The chips count every comparison; the headline counts behavior checks only. -->
            <p class="overview-counts-label">
                {{ trackerPrimaryProgressPercent(summary.passed, trackerProgressTotal(summary)) }}% of all comparisons,
                data tables included
            </p>
            <ul class="overview-counts" aria-label="All comparisons by status">
                <li class="status-count passed">
                    <b>{{ count.format(summary.passed) }}</b> passing
                </li>
                <li class="status-count failed" :class="{ 'is-zero': summary.failed === 0 }">
                    <b>{{ count.format(summary.failed) }}</b> failing
                </li>
                <li class="status-count not-measured">
                    <b>{{ count.format(summary.notMeasured) }}</b> not measured
                </li>
                <li class="status-count intentional">
                    <b>{{ count.format(summary.intentional) }}</b> intentional differences
                </li>
                <li class="status-count deferred">
                    <b>{{ count.format(summary.deferred) }}</b> deferred
                </li>
                <li class="status-count defect">
                    <b>{{ count.format(summary.defects) }}</b> known defects
                </li>
            </ul>
        </header>

        <!-- The filter state lives in the address, so a link opens the same filtered view. -->
        <div v-if="hydrated" class="tracker-url">
            <span>The filter state is in the address. Copy this link to share the same view:</span>
            <button type="button" class="tracker-url-copy" @click="copyUrl">Copy link</button>
            <code class="tracker-url-value">{{ shareUrl }}</code>
        </div>

        <h2 id="parity-over-time" class="tracker-section-title">
            Parity over time <HeadingAnchor id="parity-over-time" title="Parity over time" />
        </h2>
        <p class="tracker-graph-intro">
            Overall pass rate and gameplay systems across staged snapshots. Each point is one tracker build; a signal
            rule marks where tests were added or removed, and the tooltip lists the passing and tracked counts so a
            changed test count reads as one, not a regression.
        </p>
        <ParityHistoryGraph :entries="props.snapshot?.history ?? []" />

        <details class="tracker-notes">
            <summary>How the tracker counts</summary>
            <p>
                Cases include Java or Bedrock comparisons and explicit not-measured behavior inventories. A passing data
                row does not claim runtime behavior parity. Reviewed differences include clickable references; search by
                game identifier, behavior, family, or source file.
            </p>
            <p>
                The behavior score counts the families that compare the server with Java rules: block, item and entity
                behavior, gameplay, entity runtime, spawning, and world generation against Java's own output. Data
                tables, and checks that compare the server with itself (every entity spawning and ticking, the
                generation corpus), are counted in the second figure, so twelve thousand registry rows cannot hide a
                block that does nothing. Each percentage uses listed comparisons, including not-measured, deferred, and
                known-defect rows; intentional differences are excluded. Every block, item and entity is listed once per
                behavior it has, such as each component an entity declares, and a behavior no scenario compared with
                Java is not measured, not passing.
            </p>
            <p>
                The headline lists each of Java's gameplay systems once, such as eating, fishing, the loom and sleeping,
                and counts the ones that match it, so a system the server lacks moves it by one in a few dozen. The
                behavior score under it counts rows, most of them one block, item or entity each, where a missing system
                moves it by a single row.
            </p>
        </details>

        <h2 id="behavior-groups" class="tracker-section-title">
            Behavior groups <HeadingAnchor id="behavior-groups" title="Behavior groups" />
        </h2>
        <!-- The tiles filter the cases once the page is interactive; before that they are figures, not dead buttons. -->
        <section class="group-picker" :aria-label="hydrated ? 'Filter by family group' : undefined">
            <component
                :is="hydrated ? 'button' : 'div'"
                v-for="group in groups"
                :key="group.id"
                :type="hydrated ? 'button' : undefined"
                class="group-option"
                :class="{ active: activeGroup === group.id }"
                :aria-pressed="hydrated ? activeGroup === group.id : undefined"
                @click="selectedGroup(group.id)"
            >
                <span class="group-option-name">{{ group.label }}</span>
                <!-- The percentage leads and the count follows on its own line, so no tile wraps mid-figure. -->
                <span class="group-option-count">
                    <!-- All carries the headline's figure, so it uses the headline's precision. -->
                    <b :class="{ 'is-gap': group.passed * 2 < group.tracked }"
                        >{{
                            group.id === 'all'
                                ? trackerPrimaryProgressPercent(group.passed, group.tracked)
                                : percentage(group.passed, group.tracked)
                        }}%</b
                    >
                    <span
                        >{{ count.format(group.passed) }}/{{ count.format(group.tracked) }}
                        <i>{{ group.measure === 'behavior' ? 'checks' : 'rows' }}</i></span
                    >
                </span>
                <progress
                    v-if="group.id !== 'all'"
                    :value="group.passed"
                    :max="Math.max(group.tracked, 1)"
                    aria-hidden="true"
                />
            </component>
        </section>

        <h2 id="cases" class="tracker-section-title">Cases <HeadingAnchor id="cases" title="Cases" /></h2>
        <section class="case-list" aria-label="Parity cases" :aria-busy="hydrated && cases === null && !loadError">
            <!-- Filtering needs the cases, so the controls wait for them; they never render without JavaScript. -->
            <div v-if="hydrated && !loadError" class="controls">
                <div class="status-filters" role="group" aria-label="Filter by status">
                    <button
                        v-for="status in statuses"
                        :key="status.id"
                        type="button"
                        :class="{ active: activeStatus === status.id }"
                        :aria-pressed="activeStatus === status.id"
                        :disabled="cases === null"
                        @click="activeStatus = status.id"
                    >
                        {{ status.label }}
                    </button>
                </div>
                <label class="search-field">
                    <span class="visually-hidden">Search parity cases</span>
                    <input
                        v-model="query"
                        type="search"
                        placeholder="Search cases, families, or files…"
                        :disabled="cases === null"
                    />
                </label>
            </div>

            <div class="results-heading">
                <span v-if="cases"
                    >{{ count.format(displayedCaseCount) }} of {{ count.format(matchingCaseCount) }} matching cases
                    shown · {{ count.format(summary.caseCount) }} tracked</span
                >
                <span v-else-if="loadError"
                    >Could not load the case list, so each family shows its open gaps only. Refresh to try again.</span
                >
                <span v-else-if="hydrated">Loading {{ count.format(summary.caseCount) }} cases…</span>
                <span v-else
                    >Open gaps only · {{ count.format(summary.caseCount) }} cases tracked. The full case list, filters
                    and search need JavaScript.</span
                >
                <span v-if="hydrated" class="results-actions">
                    <button
                        type="button"
                        class="expand-toggle"
                        :aria-pressed="sortByName"
                        @click="sortByName = !sortByName"
                    >
                        {{ sortByName ? 'Sort: A to Z' : 'Sort: lowest first' }}
                    </button>
                    <button type="button" class="expand-toggle" @click="expanded = !expanded">
                        {{ expanded ? 'Collapse all' : 'Expand all' }}
                    </button>
                </span>
            </div>

            <p v-if="visibleFamilies.length === 0" class="empty-state">No parity cases match these filters.</p>

            <details v-for="family in visibleFamilies" :key="family.id" class="family" :open="expanded">
                <summary>
                    <span class="family-title">
                        <span class="family-name">{{ family.id }}</span>
                        <span class="family-count"
                            >{{ count.format(family.matchCount) }}
                            {{ family.matchCount === 1 ? 'case' : 'cases' }}</span
                        >
                    </span>
                    <span class="family-progress">
                        <span :class="{ 'is-gap': family.passed * 2 < trackerProgressTotal(family) }"
                            ><b>{{ percentage(family.passed, trackerProgressTotal(family)) }}%</b>
                            {{ count.format(family.passed) }} of {{ count.format(trackerProgressTotal(family)) }} checks
                            pass</span
                        >
                        <progress
                            :value="family.passed"
                            :max="Math.max(trackerProgressTotal(family), 1)"
                            :aria-label="`${family.passed} of ${trackerProgressTotal(family)} tracked checks passing`"
                        />
                    </span>
                </summary>
                <!-- Until the cases load, the family says what its counts are made of, then lists its open gaps. -->
                <ul v-if="cases === null" class="family-counts" aria-label="Cases by status">
                    <li v-for="entry in familyCounts(family)" :key="entry.status">
                        <b>{{ count.format(entry.value) }}</b> {{ entry.label }}
                    </li>
                </ul>
                <ul v-if="family.visibleCases.length > 0 || cases !== null" class="cases">
                    <li v-for="entry in family.visibleCases" :key="entry.id" class="case">
                        <span
                            class="status-mark"
                            :class="`status-${entry.status.replaceAll(' ', '-')}`"
                            aria-hidden="true"
                        />
                        <div class="case-copy">
                            <span class="case-title">{{ entry.title }}</span>
                            <span v-if="entry.context" class="case-context">{{ entry.context }}</span>
                            <span v-if="entry.details" class="case-details">{{ entry.details }}</span>
                            <span
                                v-if="entry.runtimeSupport"
                                class="runtime-support"
                                :class="`runtime-support-${entry.runtimeSupport.status.replaceAll(' ', '-')}`"
                            >
                                <strong>Runtime {{ entry.runtimeSupport.status }}</strong>
                                <span>{{ entry.runtimeSupport.details }}</span>
                            </span>
                            <span v-if="entry.references?.length" class="case-details">
                                Reference:
                                <template v-for="(part, index) in entry.references" :key="`${entry.id}-ref-${index}`">
                                    <a
                                        v-if="part.href"
                                        class="reference-link"
                                        :href="part.href"
                                        target="_blank"
                                        rel="noreferrer"
                                        >{{ part.text }}</a><span v-else>{{ part.text }}</span>
                                </template>
                            </span>
                        </div>
                        <span class="status-badge" :class="`status-${entry.status.replaceAll(' ', '-')}`">
                            {{ entry.status }}
                        </span>
                        <a
                            class="file-link"
                            :href="sourceUrl(entry.sourceFile, entry.line)"
                            target="_blank"
                            rel="noreferrer"
                        >
                            {{ entry.sourceFile.split('/').at(-1) }}
                        </a>
                    </li>
                    <li v-if="cases !== null && family.visibleCases.length < family.matchCount" class="case-more">
                        <button type="button" @click="loadMoreCases(family.id)">
                            Load next
                            {{ Math.min(CASES_PER_FAMILY_PAGE, family.matchCount - family.visibleCases.length) }}
                            cases · {{ family.matchCount - family.visibleCases.length }} remaining
                        </button>
                    </li>
                    <li
                        v-else-if="cases === null && openGapCount(family) > family.visibleCases.length"
                        class="case-more case-more-note"
                    >
                        {{ count.format(openGapCount(family) - family.visibleCases.length) }} more open gaps in the full
                        case list
                    </li>
                </ul>
            </details>
        </section>
    </div>
    <p v-else class="tracker tracker-message">This build has no parity tracker snapshot.</p>
</template>

<style scoped>
.tracker {
    --tracker-good: var(--jsp-accent);
    --tracker-bad: var(--jsp-signal);
    --tracker-intentional: var(--vp-c-yellow-1);
    --tracker-deferred: color-mix(in srgb, var(--jsp-signal) 55%, var(--vp-c-yellow-1));
    --tracker-muted: var(--vp-c-text-3);
    --tracker-border: var(--vp-c-divider);
    --tracker-surface: var(--vp-c-bg-soft);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--jsp-gap);
    color: var(--vp-c-text-1);
}

/* The dark page is nearly ink, so tiles and rows take the deep surface to stand off it. */
.dark .tracker {
    --tracker-surface: var(--jsp-deep);
}

.tracker-message {
    padding: 4rem 16px;
    color: var(--vp-c-text-2);
    text-align: center;
}

/* Hero: the score on a forest panel, as on the landing page. */
.tracker-hero {
    padding: clamp(16px, 3vw, 32px);
    color: var(--jsp-cream);
    background: var(--jsp-forest);
    border-radius: var(--jsp-radius-panel);
}

.tracker-eyebrow {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin: 0;
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-mint);
    text-transform: uppercase;
    letter-spacing: 0.12em;
}

.tracker-eyebrow i {
    width: 10px;
    height: 10px;
    margin-right: 4px;
    background: var(--jsp-signal);
}

.tracker-eyebrow a {
    color: inherit;
}

.tracker-hero h1 {
    margin: 16px 0 20px;
    font-size: clamp(40px, 8vw, 88px);
    font-weight: 800;
    line-height: 0.9;
    letter-spacing: -0.055em;
    color: var(--jsp-cream);
}

.overview-score {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    align-items: center;
}

.score-percent {
    font-size: clamp(56px, 10vw, 104px);
    font-variant-numeric: tabular-nums;
    font-weight: 800;
    line-height: 0.85;
    letter-spacing: -0.06em;
    color: var(--jsp-accent);
}

.score-percent span {
    margin-left: 0.04em;
    font-size: 0.45em;
}

.score-copy {
    display: grid;
    gap: 4px;
    max-width: 46ch;
}

.score-copy h2 {
    padding: 0;
    margin: 0;
    font-size: 20px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--jsp-cream);
    border: 0;
}

.score-copy > span {
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    color: var(--jsp-mint);
}

progress {
    width: 100%;
    height: 10px;
    appearance: none;
    background: var(--tracker-surface);
    border: 0;
}

progress::-webkit-progress-bar {
    background: var(--tracker-surface);
}

progress::-webkit-progress-value {
    background: var(--tracker-good);
}

progress::-moz-progress-bar {
    background: var(--tracker-good);
}

.tracker-hero progress,
.tracker-hero progress::-webkit-progress-bar {
    background: var(--jsp-track);
}

.overall-progress {
    height: 16px;
    margin: 24px 0 16px;
}

.overview-counts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 0;
    margin: 0;
    list-style: none;
}

.status-count {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    padding: 4px 12px 4px 10px;
    margin: 0;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-cream);
    border: 1.5px solid var(--jsp-track);
    border-radius: 99px;
}

.status-count::before {
    width: 8px;
    height: 8px;
    content: '';
    background: currentColor;
    border-radius: 50%;
}

.status-count b {
    font-variant-numeric: tabular-nums;
    color: var(--jsp-cream);
}

.status-count.passed::before {
    background: var(--tracker-good);
}

.status-count.failed::before,
.status-count.defect::before {
    background: var(--tracker-bad);
}

.status-count.not-measured::before {
    background: var(--jsp-term-muted);
}

/* Statuses differ by shape as well as color, and only defects and failures are filled signal. */
.status-count.intentional::before {
    background: transparent;
    box-shadow: inset 0 0 0 1.5px var(--tracker-intentional);
}

.status-count.deferred::before {
    background: transparent;
    border-radius: 2px;
    box-shadow: inset 0 0 0 1.5px var(--jsp-mint);
}

.tracker-notes {
    padding: 0 4px;
    font-size: 16px;
    line-height: 1.6;
    color: var(--vp-c-text-2);
}

.tracker-notes {
    margin-top: 12px;
    border-block: 1px solid var(--vp-c-divider);
}

.tracker-notes summary {
    display: flex;
    gap: 10px;
    align-items: center;
    min-height: var(--jsp-target);
    font-weight: 800;
    color: var(--vp-c-text-1);
    list-style: none;
    cursor: pointer;
}

.tracker-notes summary::-webkit-details-marker {
    display: none;
}

/* The same chevron the menu uses: a turned corner that points down when open. */
.tracker-notes summary::before {
    width: 7px;
    height: 7px;
    content: '';
    border-right: 2px solid currentColor;
    border-bottom: 2px solid currentColor;
    transform: rotate(-45deg);
    transition: transform 0.12s;
}

.tracker-notes[open] summary::before {
    transform: rotate(45deg);
}

.tracker-notes[open] {
    padding-bottom: 16px;
}

@media (prefers-reduced-motion: reduce) {
    .tracker-notes summary::before {
        transition: none;
    }
}

.tracker-notes p {
    max-width: 70ch;
    margin: 8px 0 0;
}

/* Section headings match every doc page's h2: display type under the short solid bar. */
.tracker-section-title {
    padding: 0;
    margin: 32px 0 6px;
    font-size: 28px;
    font-weight: 800;
    line-height: 1.15;
    letter-spacing: -0.03em;
    color: var(--vp-c-text-1);
    border: 0;
}

/* Groups: solid tiles that filter the case list. */
.group-picker {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(150px, 100%), 1fr));
    gap: var(--jsp-gap);
}

.group-option {
    display: grid;
    grid-template-rows: auto auto 1fr;
    gap: 6px;
    min-width: 0;
    padding: 14px;
    color: var(--vp-c-text-1);
    text-align: left;
    background: var(--tracker-surface);
    border: 2px solid transparent;
    border-radius: var(--jsp-radius-control);
}

/* A tile is a button once the page is interactive; until then it is a figure and shows no pointer. */
button.group-option {
    cursor: pointer;
}

button.group-option:hover {
    border-color: var(--jsp-accent);
}

.group-option.active {
    color: var(--jsp-on-accent);
    background: var(--jsp-accent);
}

/* Group names are family ids, so they are mono like the case rows below. */
.group-option-name {
    font: 700 15px var(--vp-font-family-mono);
}

.group-option-count {
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    font-variant-numeric: tabular-nums;
    color: var(--vp-c-text-2);
}

.group-option-count b {
    display: block;
    font: 800 18px var(--vp-font-family-base);
    letter-spacing: -0.02em;
    color: var(--vp-c-text-1);
}

/* Every case row keeps a slot for the square, so the scores line up whether a row has one or not. */
.family-progress > span::before {
    display: inline-block;
    width: 9px;
    margin-right: 6px;
    content: '';
}

/* A group under half passing carries a signal square: the open gaps stand out from the finished groups. */
.family-progress .is-gap::before,
.group-option-count b.is-gap::before {
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 6px;
    vertical-align: 2px;
    content: '';
    background: var(--jsp-signal);
}

/* The unit has a line of its own, so every tile's text keeps one rhythm whatever the count's width. */
.group-option-count i {
    display: block;
    font-style: normal;
}

.group-option.active .group-option-count b {
    color: inherit;
}

.group-option.active .group-option-count {
    color: inherit;
}

.group-option progress {
    /* The bar sits on the tile's bottom edge, so bars line up across a row even when a count wraps. */
    align-self: end;
    height: 6px;
}

/* The tile is the tracker surface, so its track takes the case rows' forest tint to stay visible. Each
   selector has its own rule: one list with the pseudo-element loses that half in the minified build. */
.group-option progress {
    background: color-mix(in srgb, var(--jsp-forest) 18%, transparent);
}

.group-option progress::-webkit-progress-bar {
    background: color-mix(in srgb, var(--jsp-forest) 18%, transparent);
}

.dark .group-option progress {
    background: color-mix(in srgb, var(--jsp-mint) 18%, transparent);
}

.dark .group-option progress::-webkit-progress-bar {
    background: color-mix(in srgb, var(--jsp-mint) 18%, transparent);
}

.group-option.active progress,
.group-option.active progress::-webkit-progress-bar {
    background: color-mix(in srgb, var(--jsp-forest) 25%, transparent);
}

.group-option.active progress::-webkit-progress-value {
    background: var(--jsp-forest);
}

.group-option.active progress::-moz-progress-bar {
    background: var(--jsp-forest);
}

/* Filters and search. */
.controls {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    padding: 0 0 8px;
}

.status-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.status-filters button,
.expand-toggle,
.case-more button {
    padding: 6px 14px;
    font-size: 13px;
    font-weight: 700;
    color: var(--vp-c-text-1);
    cursor: pointer;
    background: transparent;
    border: 2px solid var(--tracker-border);
    border-radius: 99px;
}

.status-filters button:enabled:hover,
.expand-toggle:hover,
.case-more button:hover {
    border-color: var(--jsp-accent);
}

/* The filters wait for the case list; muted text, not an opacity, keeps them readable meanwhile. */
.status-filters button:disabled,
.search-field input:disabled {
    color: var(--tracker-muted);
    cursor: progress;
}

.status-filters button.active {
    color: var(--jsp-cream);
    background: var(--jsp-ink);
    border-color: var(--jsp-ink);
}

/* A selected control is ink in light mode and accent in dark mode, as the audience tabs are. */
.dark .status-filters button.active {
    color: var(--jsp-on-accent);
    background: var(--jsp-accent);
    border-color: var(--jsp-accent);
}

.search-field {
    flex: 1 1 260px;
    max-width: 360px;
}

.search-field input {
    width: 100%;
    padding: 10px 14px;
    font: var(--jsp-input-size) var(--vp-font-family-base);
    color: var(--vp-c-text-1);
    background: var(--tracker-surface);
    border: 2px solid var(--tracker-border);
    border-radius: var(--jsp-radius-control);
}

.search-field input:focus-visible {
    border-color: var(--jsp-accent);
    outline: none;
}

.results-heading {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    align-items: center;
    justify-content: space-between;
    padding: 4px 4px 10px;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--tracker-muted);
}

.empty-state {
    padding: 2rem 0;
    color: var(--tracker-muted);
    text-align: center;
}

/* Families: flat cards, one per family. */
.case-list {
    display: grid;
    gap: 6px;
}

.family {
    background: var(--tracker-surface);
    border-radius: var(--jsp-radius-control);
}

.family > summary {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 6px 16px;
    align-items: center;
    padding: 12px 16px;
    /* The doc column gives every summary a paragraph's margin; a row needs none. */
    margin: 0;
    cursor: pointer;
    list-style: none;
}

.family > summary::-webkit-details-marker {
    display: none;
}

.family-title {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
    align-items: baseline;
    min-width: 0;
}

.family-title::before {
    width: 0;
    height: 0;
    margin-right: 2px;
    content: '';
    border-top: 5px solid transparent;
    border-bottom: 5px solid transparent;
    border-left: 7px solid var(--jsp-accent);
    transition: transform 0.15s;
}

.family[open] > summary .family-title::before {
    transform: rotate(90deg);
}

/* Family names are identifiers, so they are mono: the display face's tight tracking hides the dots. */
.family-name {
    font: 700 15px var(--vp-font-family-mono);
    overflow-wrap: anywhere;
}

.family-count {
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--tracker-muted);
}

.family-progress {
    display: grid;
    /* The bar sits beside the counts, so the row's two halves share one line. */
    grid-template-columns: minmax(0, 1fr) 96px;
    gap: 6px 12px;
    align-items: center;
    /* One width for every row, so the scores and bars line up down the list. */
    width: 50ch;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    font-variant-numeric: tabular-nums;
    color: var(--tracker-muted);
}

/* The score leads the row, in the body color; the counts after it stay muted. */
.family-progress b {
    /* A fixed, right-aligned column, so the scores line up down the list. */
    display: inline-block;
    min-width: 6ch;
    margin-right: 6px;
    font-weight: 700;
    color: var(--vp-c-text-1);
    text-align: right;
}

/* On a wide page the All tile takes two cells, so fourteen groups fill the grid without a hole. */
@media (min-width: 641px) {
    .group-option:first-child {
        grid-column: span 2;
    }
}

/* The track is a flat forest tint, the brand's own track color, so a partial bar reads against the row. */
.family-progress progress {
    width: 100%;
    height: 6px;
    background: color-mix(in srgb, var(--jsp-forest) 18%, transparent);
}

.family-progress progress::-webkit-progress-bar {
    background: color-mix(in srgb, var(--jsp-forest) 18%, transparent);
}

.dark .family-progress progress,
.dark .family-progress progress::-webkit-progress-bar {
    background: color-mix(in srgb, var(--jsp-mint) 18%, transparent);
}

.cases {
    padding: 0 16px 8px;
    margin: 0;
    list-style: none;
}

.case {
    display: grid;
    grid-template-columns: 0.5rem minmax(0, 1fr) auto auto;
    gap: 12px;
    align-items: center;
    padding: 10px 0;
    margin: 0;
    border-top: 1px solid var(--tracker-border);
}

.case-more {
    padding: 10px 0 6px;
    margin: 0;
    list-style: none;
}

.case-more-note {
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--tracker-muted);
}

/* A family's counts by status, shown until its cases load: mono figures like the progress beside it. */
.family-counts {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    padding: 0 16px 10px;
    margin: 0;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    font-variant-numeric: tabular-nums;
    color: var(--tracker-muted);
    list-style: none;
}

.family-counts li {
    margin: 0;
}

.family-counts b {
    color: var(--vp-c-text-1);
}

.status-mark {
    width: 0.5rem;
    height: 0.5rem;
    background: var(--tracker-muted);
    border-radius: 50%;
}

.status-mark.status-passed {
    background: var(--tracker-good);
}

.status-mark.status-failed,
.status-mark.status-defect {
    background: var(--tracker-bad);
}

.status-mark.status-intentional {
    background: var(--tracker-intentional);
}

.status-mark.status-deferred {
    background: var(--tracker-deferred);
}

.case-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
}

.case-title {
    font-size: 14px;
    font-weight: 700;
    overflow-wrap: anywhere;
}

.case-context,
.case-details {
    max-width: 70ch;
    font-size: 13px;
    line-height: 1.5;
    color: var(--vp-c-text-2);
    overflow-wrap: anywhere;
}

.runtime-support {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    font-size: 13px;
    line-height: 1.5;
    color: var(--vp-c-text-2);
}

.runtime-support strong {
    font-weight: 700;
    color: var(--vp-c-text-1);
}

.runtime-support-spawnable strong {
    color: var(--tracker-good);
}

.runtime-support-partial strong {
    color: var(--tracker-deferred);
}

.runtime-support-missing strong,
.runtime-support-unrepresentable strong {
    color: var(--tracker-bad);
}

.runtime-support-substitute strong,
.runtime-support-block-backed strong {
    color: var(--tracker-intentional);
}

.status-badge {
    padding: 3px 10px;
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-text-2);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    white-space: nowrap;
    border: 1.5px solid var(--tracker-border);
    border-radius: 99px;
}

.status-badge.status-passed {
    color: var(--jsp-forest);
    background: var(--tracker-good);
    border-color: var(--tracker-good);
}

.status-badge.status-failed,
.status-badge.status-defect {
    color: var(--jsp-ink);
    background: var(--tracker-bad);
    border-color: var(--tracker-bad);
}

.status-badge.status-intentional {
    color: var(--tracker-intentional);
    border-color: var(--tracker-intentional);
}

.status-badge.status-deferred {
    color: var(--tracker-deferred);
    border-color: var(--tracker-deferred);
}

.reference-link {
    color: var(--vp-c-brand-1);
    text-decoration: underline;
    text-underline-offset: 2px;
}

.file-link {
    max-width: 170px;
    overflow: hidden;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-brand-1);
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.file-link:hover {
    text-decoration: underline;
}

.visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
}

@media (max-width: 640px) {
    .family > summary {
        grid-template-columns: minmax(0, 1fr);
    }

    .family-progress {
        grid-template-columns: minmax(0, 1fr);
        width: 100%;
        justify-items: start;
    }

    .family-progress progress {
        width: 100%;
    }

    .case {
        grid-template-columns: 0.5rem minmax(0, 1fr) auto;
    }

    .file-link {
        grid-column: 2 / -1;
        max-width: 100%;
    }
}

@media (prefers-reduced-motion: reduce) {
    .family-title::before {
        transition: none;
    }
}

@media (max-width: 640px) {
    .status-filters button,
    .expand-toggle,
    .case-more button {
        min-height: var(--jsp-target);
    }

    /* On a phone, groups are rows, not tiles: the name and score on one line and the bar under them,
       so fourteen groups stay one screen tall and the cases follow close behind. */
    .group-picker {
        grid-template-columns: minmax(0, 1fr);
        gap: 6px;
    }

    .group-option {
        grid-template-rows: none;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 6px 12px;
        align-items: baseline;
        min-height: var(--jsp-target);
        padding: 10px 14px;
    }

    .group-option-count {
        display: flex;
        gap: 8px;
        align-items: baseline;
    }

    .group-option-count b {
        display: inline;
        font-size: 16px;
    }

    .group-option-count i {
        display: inline;
    }

    .group-option progress {
        grid-column: 1 / -1;
    }
}
.results-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.overview-counts-label {
    margin: 14px 0 6px;
    font-size: 14px;
    font-weight: 700;
    color: var(--jsp-mint);
}

/* A zero count is good news, so its dot is a neutral mint ring rather than signal; ink would vanish on forest. */
.status-count.is-zero::before {
    background: transparent;
    box-shadow: inset 0 0 0 1.5px var(--jsp-mint);
}

/* Section labels open on the short solid bar doc pages give their sections. */
.tracker-section-title::before {
    display: block;
    width: 40px;
    height: 5px;
    margin-bottom: 14px;
    content: '';
    background: var(--vp-c-brand-1);
}

/* The shared address: the reader can copy it to send the same filtered view. */
.tracker-url {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    padding: 12px 16px;
    margin: 0 0 8px;
    background: var(--tracker-surface);
    border: 1px solid var(--tracker-border);
    border-radius: var(--jsp-radius-control);
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-text-2);
}

.tracker-url span {
    color: var(--vp-c-text-2);
    white-space: pre-wrap;
}

.tracker-url-copy {
    padding: 4px 12px;
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-text-1);
    cursor: pointer;
    background: transparent;
    border: 2px solid var(--tracker-border);
    border-radius: var(--jsp-radius-control);
}

.tracker-url-copy:hover {
    border-color: var(--jsp-accent);
}

.tracker-url-copy:focus-visible {
    border-color: var(--jsp-accent);
    outline: none;
}

.tracker-url-value {
    flex: 1 1 200px;
    min-width: 0;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-brand-1);
    text-decoration: underline;
    text-underline-offset: 2px;
    overflow-wrap: break-word;
    white-space: pre-wrap;
}

.tracker-graph-intro {
    margin: 0 0 10px;
    font-size: 13px;
    color: var(--tracker-muted);
    max-width: 70ch;
}
</style>
