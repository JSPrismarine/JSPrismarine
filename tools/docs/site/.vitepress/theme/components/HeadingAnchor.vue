<script setup lang="ts">
/**
 * The `#` after a heading a component draws, so it behaves as a Markdown heading's does: VitePress
 * styles it, and the layout's listener copies its link and confirms with the toast. Put it last
 * inside the heading, which carries the same `id`.
 */
defineProps<{
    /** The heading's id, which the link points at. */
    id: string;
    /** The heading's text, for the link's accessible name. */
    title: string;
}>();
</script>

<template>
    <a class="header-anchor" :href="`#${id}`" :aria-label="`Permalink to “${title}”`">&ZeroWidthSpace;</a>
</template>
