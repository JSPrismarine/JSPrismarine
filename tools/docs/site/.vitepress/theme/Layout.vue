<script setup lang="ts">
import DefaultTheme from 'vitepress/theme';
import { useData } from 'vitepress';
import { onBeforeUnmount, onMounted } from 'vue';
import { copyText } from './clipboard.ts';
import { copyCodeBlock } from './codeCopy.ts';
import SiteToast from './components/SiteToast.vue';
import HomeLanding from './HomeLanding.vue';
import EditSource from './EditSource.vue';
import NotFound from './NotFound.vue';
import PrismMark from './components/PrismMark.vue';
import SiteBreadcrumb from './site-menu/SiteBreadcrumb.vue';
import SiteNav from './site-menu/SiteNav.vue';
import SitePhoneMenu from './site-menu/SitePhoneMenu.vue';

const { Layout } = DefaultTheme;
const { frontmatter } = useData();

/**
 * A heading's `#` copies the link to that heading. The router still handles the click, so the
 * address moves to the heading too and the link is both in the address bar and on the clipboard.
 * One listener on the document covers every page's headings, Markdown and components alike.
 */
function copyHeadingLink(event: MouseEvent) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element ? event.target.closest('a.header-anchor') : null;
    if (!(anchor instanceof HTMLAnchorElement)) return;
    const url = new URL(anchor.href);
    void copyText(url.href, {
        message: 'Link copied',
        detail: `${url.host}${url.pathname}${url.search}${url.hash}`,
        fallback: 'The address bar has the link to this heading.'
    });
}

onMounted(() => {
    document.addEventListener('click', copyHeadingLink);
    // In the capture phase, so it runs before VitePress's own copy listener on `window`.
    window.addEventListener('click', copyCodeBlock, { capture: true });
});
onBeforeUnmount(() => {
    document.removeEventListener('click', copyHeadingLink);
    window.removeEventListener('click', copyCodeBlock, { capture: true });
});
</script>

<template>
    <Layout>
        <template #nav-bar-title-before>
            <PrismMark :size="26" />
        </template>
        <template #nav-bar-content-before>
            <SiteNav />
        </template>
        <template #nav-bar-content-after>
            <SitePhoneMenu />
        </template>
        <template #doc-before>
            <SiteBreadcrumb />
        </template>
        <template #doc-footer-before>
            <EditSource />
        </template>
        <template #layout-bottom>
            <SiteToast />
        </template>
        <template #not-found>
            <NotFound />
        </template>
        <template #home-hero-before>
            <HomeLanding v-if="frontmatter.landing" />
        </template>
    </Layout>
</template>
