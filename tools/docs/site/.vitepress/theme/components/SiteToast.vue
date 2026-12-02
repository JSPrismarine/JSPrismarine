<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';

import { TOAST_MS, dismissToast, onToast } from '../toast.ts';
import type { ShownToast } from '../toast.ts';

/**
 * Draws the toast `showToast` asks for: a slip that rises from the foot of the window, says what
 * happened and, under it, what was copied or what to do instead. The layout holds one, so every
 * page has it. It leaves after a few seconds, and waits while the reader points at it or focuses it.
 */
const currentToast = shallowRef<ShownToast | null>(null);
const held = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

const schedule = () => {
    clearTimeout(timer);
    const toast = currentToast.value;
    if (toast === null || held.value) return;
    timer = setTimeout(() => dismissToast(toast.id), TOAST_MS);
};

watch(currentToast, schedule);
watch(held, schedule);
let stop: (() => void) | undefined;
onMounted(() => {
    stop = onToast((toast) => {
        currentToast.value = toast;
        // A toast that goes away while pointed at would otherwise leave the next one held.
        if (toast === null) held.value = false;
    });
});
onBeforeUnmount(() => {
    stop?.();
    clearTimeout(timer);
});
</script>

<template>
    <!-- The live region stays in the page, so a screen reader announces each toast as it lands. -->
    <div class="site-toast-region" role="status" aria-live="polite" aria-atomic="true">
        <!-- A toast that replaces another waits for it to leave, so two never stack. -->
        <Transition name="site-toast" mode="out-in">
            <div
                v-if="currentToast"
                :key="currentToast.id"
                class="site-toast"
                :class="`is-${currentToast.tone}`"
                @pointerenter="held = true"
                @pointerleave="held = false"
                @focusin="held = true"
                @focusout="held = false"
            >
                <i aria-hidden="true"></i>
                <p>
                    <strong>{{ currentToast.message }}</strong>
                    <span v-if="currentToast.detail">{{ currentToast.detail }}</span>
                </p>
            </div>
        </Transition>
    </div>
</template>

<style scoped>
.site-toast-region {
    position: fixed;
    right: 0;
    bottom: max(16px, env(safe-area-inset-bottom));
    left: 0;
    z-index: 200;
    display: flex;
    justify-content: center;
    padding: 0 var(--jsp-page-gutter);
    pointer-events: none;
}

/* Ink on the light page. On the dark page, which is close to ink and deep, it is forest, the raised
   surface there, with a hairline so it reads over forest cards too. */
.site-toast {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    width: max-content;
    max-width: min(460px, 100%);
    padding: 12px 16px 12px 14px;
    color: var(--jsp-cream);
    pointer-events: auto;
    background: var(--jsp-ink);
    border: 1px solid transparent;
    border-radius: var(--jsp-radius-control);
}

html.dark .site-toast {
    background: var(--jsp-forest);
    border-color: var(--jsp-dark-edge);
}

/* The status square: accent when the action worked, signal when it did not. */
.site-toast i {
    flex: none;
    width: 10px;
    height: 10px;
    margin-top: 5px;
    background: var(--jsp-accent);
}

.site-toast.is-failed i {
    background: var(--jsp-signal);
}

.site-toast p {
    display: grid;
    gap: 2px;
    min-width: 0;
    margin: 0;
}

.site-toast strong {
    font: 800 15px / 1.3 var(--vp-font-family-base);
    letter-spacing: -0.01em;
}

/* What was copied, on one line; a long address ends in an ellipsis rather than wrapping the slip. */
.site-toast span {
    overflow: hidden;
    font: var(--jsp-label-size) / 1.4 var(--vp-font-family-mono);
    color: var(--jsp-mint);
    text-overflow: ellipsis;
    white-space: nowrap;
}

/* It rises on the spring, since it answers what the reader just did, and fades as it goes. */
.site-toast-enter-active {
    transition:
        transform 0.42s var(--jsp-spring),
        opacity 0.12s linear;
}

.site-toast-leave-active {
    transition: opacity 0.18s linear;
}

.site-toast-enter-from {
    opacity: 0;
    transform: translateY(18px);
}

.site-toast-leave-to {
    opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
    .site-toast-enter-active {
        transition: opacity 0.12s linear;
    }

    .site-toast-enter-from {
        transform: none;
    }
}
</style>
