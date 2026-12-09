/**
 * The events a Java block sound type names a sound for, as `sounds.json` keys them. A 26.4
 * `block_sound_set` file names each as `<event>_sound`, such as `break_sound`.
 */
export const JAVA_BLOCK_SOUND_EVENTS = ['break', 'step', 'place', 'hit', 'fall'] as const;

/** One of {@link JAVA_BLOCK_SOUND_EVENTS}. */
export type JavaBlockSoundEvent = (typeof JAVA_BLOCK_SOUND_EVENTS)[number];
