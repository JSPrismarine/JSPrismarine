import type { Difficulty } from '@jsprismarine/minecraft';

import type { Config } from '../config/Config';
import type { SessionPresenter } from '../player/presenter/SessionPresenter';

/** A player who is shown the difficulty. */
interface DifficultyViewer {
    readonly presenter: Pick<SessionPresenter, 'showDifficulty'>;
}

/**
 * Sets the server's difficulty and shows it to every player, as `/difficulty`, the management
 * protocol and an operator's options screen do.
 *
 * @param config - The server's config, which holds the difficulty.
 * @param viewers - Every player in the game.
 * @param difficulty - The new difficulty.
 * @param commit - Whether to write it to `config.json` too.
 * @returns The sends, which settle once every player was shown it.
 */
export const changeDifficulty = async (
    config: Pick<Config, 'setDifficulty'>,
    viewers: readonly DifficultyViewer[],
    difficulty: Difficulty,
    commit = false
): Promise<void> => {
    config.setDifficulty(difficulty, commit);
    await Promise.all(viewers.map(({ presenter }) => presenter.showDifficulty(difficulty)));
};
