import type { Difficulty } from '@jsprismarine/minecraft';

import type { Config } from '../config/Config';
import type { SessionPresenter } from '../player/presenter/SessionPresenter';

/** A player who is shown the difficulty. */
interface DifficultyViewer {
    readonly presenter: Pick<SessionPresenter, 'showDifficulty'>;
}

/**
 * Sets the server's difficulty and shows it to every player, as `/difficulty`, the management
 * protocol and an operator's options screen do. The caller decides whether a lock stops it: only
 * the options screen is held back by one.
 *
 * @param config - The server's config, which holds the difficulty and its lock.
 * @param viewers - Every player in the game.
 * @param difficulty - The new difficulty.
 * @param commit - Whether to write it to `config.json` too.
 * @returns The sends, which settle once every player was shown it.
 * @javaSee MinecraftServer.setDifficulty
 */
export const changeDifficulty = async (
    config: Pick<Config, 'setDifficulty' | 'isDifficultyLocked'>,
    viewers: readonly DifficultyViewer[],
    difficulty: Difficulty,
    commit = false
): Promise<void> => {
    config.setDifficulty(difficulty, commit);
    const locked = config.isDifficultyLocked();
    await Promise.all(viewers.map(({ presenter }) => presenter.showDifficulty(difficulty, locked)));
};

/**
 * Locks or unlocks the difficulty and shows every player the difficulty with its lock, as an
 * operator's options screen does.
 *
 * @param config - The server's config, which holds the difficulty and its lock.
 * @param viewers - Every player in the game.
 * @param locked - Whether the difficulty is locked.
 * @returns The sends and the config write, which settle once every player was shown it.
 * @javaSee MinecraftServer.setDifficultyLocked
 */
export const changeDifficultyLock = async (
    config: Pick<Config, 'getDifficulty' | 'setDifficultyLocked'>,
    viewers: readonly DifficultyViewer[],
    locked: boolean
): Promise<void> => {
    const written = config.setDifficultyLocked(locked);
    const difficulty = config.getDifficulty();
    await Promise.all([written, ...viewers.map(({ presenter }) => presenter.showDifficulty(difficulty, locked))]);
};
