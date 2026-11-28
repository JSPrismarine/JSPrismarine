/**
 * `/scoreboard`, with Java's feedback and results.
 *
 * Every message is the English text of the translation key Java's
 * `ScoreboardCommand` sends, and every result is the number Java returns,
 * since `execute store` captures it. An objective appears as Java's formatted
 * display name, its display name in square brackets.
 */
import type { CommandSource } from '../host';
import { criterionByName } from '../criteria';
import {
    enumArgument,
    integerArgument,
    operationArgument,
    scoreHolderArgument,
    softEnumArgument,
    stringArgument
} from '../argumentTypes';
import type { Context } from './support';
import { arg, command, lit, refuse, scoreHolderOne, scoreHolders, source, value } from './support';

/**
 * What Java's `formatList` joins a list with.
 *
 * @javaSource ComponentUtils.DEFAULT_SEPARATOR_TEXT
 */
const LIST_SEPARATOR = ', ';

/**
 * A display slot as Java's feedback names it. The slot argument reads Java's `below_name` as
 * Bedrock's `belowname`, which is what the host takes.
 *
 * @javaSee DisplaySlot.getSerializedName
 */
const slotName = (slot: string): string => (slot === 'belowname' ? 'below_name' : slot);

/**
 * Refuses an objective the board does not hold, as Java's `ObjectiveArgument` does.
 *
 * @javaSee ObjectiveArgument.getObjective
 */
const requireObjective = (current: CommandSource, objective: string): string => {
    if (current.host.scoreboard.criterionOf(objective) === undefined)
        refuse(`Unknown scoreboard objective '${objective}'`);
    return objective;
};

/**
 * Refuses an objective whose criterion only the game raises, such as `health`, as Java's
 * `ObjectiveArgument.getWritableObjective` does for the commands that write a score. `execute
 * store` is not one of them: Java lets it write any objective.
 *
 * @javaSee ObjectiveArgument.getWritableObjective
 */
const requireWritable = (current: CommandSource, objective: string): string => {
    const criterion = current.host.scoreboard.criterionOf(requireObjective(current, objective));
    if (criterion !== undefined && criterionByName(criterion)?.readOnly === true)
        refuse(`Scoreboard objective '${objective}' is read-only`);
    return objective;
};

/** An objective's display name, falling back to its name. */
const displayNameOf = (current: CommandSource, objective: string): string =>
    current.host.scoreboard.displayNameOf(objective) ?? objective;

/**
 * An objective as Java names it in feedback: its display name in square brackets.
 *
 * @javaSee Objective.getFormattedDisplayName
 */
const formatted = (current: CommandSource, objective: string): string => `[${displayNameOf(current, objective)}]`;

/**
 * Sends the message for one holder or for several, and returns the total, as Java's
 * `CommandResponseTracker.sendFeedback` does for an `ElementType.ANY` tracker: the single message
 * when exactly one holder was tracked, the count message otherwise.
 *
 * @javaSee CommandResponseTracker.firstElement
 */
const sendTracked = (
    current: CommandSource,
    holders: readonly string[],
    total: number,
    single: (holder: string) => string,
    multiple: (count: number) => string
): number => {
    current.sendFeedback(holders.length === 1 ? single(holders[0]!) : multiple(holders.length));
    return total;
};

/** @javaSee ScoreboardCommand.addObjective */
const addObjective = (context: Context, displayName: string | undefined): number => {
    const current = source(context);
    const objective = value<string>(context, 'objective');
    if (!current.host.scoreboard.addObjective(objective, value(context, 'criterion'), displayName))
        refuse('An objective already exists by that name');
    current.sendFeedback(`Created new objective ${formatted(current, objective)}`);
    return current.host.scoreboard.listObjectives().length;
};

/**
 * Writes a score for every holder, Java's `setScore`, `addScore` and `removeScore`.
 *
 * @javaSee ScoreboardCommand.setScore
 * @javaSee ScoreboardCommand.addScore
 * @javaSee ScoreboardCommand.removeScore
 */
const changeScore = (context: Context, action: 'set' | 'add' | 'remove'): number => {
    const current = source(context);
    const objective = requireWritable(current, value<string>(context, 'objective'));
    const score = value<number>(context, 'score');
    const holders = scoreHolders(current, value(context, 'targets'));
    let total = 0;
    let last = 0;
    for (const holder of holders) {
        last =
            action === 'set'
                ? current.host.scoreboard.setScore(holder, objective, score)
                : current.host.scoreboard.addScore(holder, objective, action === 'add' ? score : -score);
        total += last;
    }
    const shown = formatted(current, objective);
    if (action === 'set')
        return sendTracked(
            current,
            holders,
            total,
            (holder) => `Set ${shown} for ${holder} to ${score}`,
            (count) => `Set ${shown} for ${count} entities to ${score}`
        );
    const [verb, preposition] = action === 'add' ? ['Added', 'to'] : ['Removed', 'from'];
    return sendTracked(
        current,
        holders,
        total,
        (holder) => `${verb} ${score} ${preposition} ${shown} for ${holder} (now ${last})`,
        (count) => `${verb} ${score} ${preposition} ${shown} for ${count} entities`
    );
};

/**
 * Resets every holder's scores, or their score in one objective.
 *
 * @javaSee ScoreboardCommand.resetScores
 * @javaSee ScoreboardCommand.resetScore
 */
const resetScore = (context: Context, objective: string | undefined): number => {
    const current = source(context);
    if (objective !== undefined) requireObjective(current, objective);
    const holders = scoreHolders(current, value(context, 'targets'));
    for (const holder of holders) current.host.scoreboard.resetScore(holder, objective);
    if (objective === undefined)
        return sendTracked(
            current,
            holders,
            holders.length,
            (holder) => `Reset all scores for ${holder}`,
            (count) => `Reset all scores for ${count} entities`
        );
    const shown = formatted(current, objective);
    return sendTracked(
        current,
        holders,
        holders.length,
        (holder) => `Reset ${shown} for ${holder}`,
        (count) => `Reset ${shown} for ${count} entities`
    );
};

/** @javaSee ScoreboardCommand.performOperation */
const performOperation = (context: Context): number => {
    const current = source(context);
    const targetObjective = requireWritable(current, value(context, 'targetObjective'));
    const sourceObjective = requireObjective(current, value(context, 'sourceObjective'));
    const operation = value<string>(context, 'operation');
    const targets = scoreHolders(current, value(context, 'targets'));
    const sources = scoreHolders(current, value(context, 'source'));
    let total = 0;
    let last = 0;
    for (const target of targets) {
        last = current.host.scoreboard.getScore(target, targetObjective) ?? 0;
        for (const from of sources)
            last = current.host.scoreboard.operation(target, targetObjective, operation, from, sourceObjective);
        total += last;
    }
    const shown = formatted(current, targetObjective);
    return sendTracked(
        current,
        targets,
        total,
        (holder) => `Set ${shown} for ${holder} to ${last}`,
        (count) => `Updated ${shown} for ${count} entities`
    );
};

/** @javaSee ScoreboardCommand.setDisplaySlot */
const setDisplaySlot = (context: Context): number => {
    const current = source(context);
    const slot = value<string>(context, 'slot');
    const objective = requireObjective(current, value(context, 'objective'));
    if (!current.host.scoreboard.setDisplay(slot, objective))
        refuse('Nothing changed. That display slot is already showing that objective');
    current.sendFeedback(`Set display slot ${slotName(slot)} to show objective ${displayNameOf(current, objective)}`);
    return 0;
};

/** @javaSee ScoreboardCommand.clearDisplaySlot */
const clearDisplaySlot = (context: Context): number => {
    const current = source(context);
    const slot = value<string>(context, 'slot');
    if (!current.host.scoreboard.setDisplay(slot)) refuse('Nothing changed. That display slot is already empty');
    current.sendFeedback(`Cleared any objectives in display slot ${slotName(slot)}`);
    return 0;
};

/** @javaSee ScoreboardCommand.listObjectives */
const listObjectives = (context: Context): number => {
    const current = source(context);
    const names = current.host.scoreboard.listObjectives();
    current.sendFeedback(
        names.length === 0
            ? 'There are no objectives'
            : `There are ${names.length} objective(s): ${names.map((name) => formatted(current, name)).join(LIST_SEPARATOR)}`
    );
    return names.length;
};

/** @javaSee ScoreboardCommand.listTrackedPlayers */
const listTrackedPlayers = (context: Context): number => {
    const current = source(context);
    const holders = current.host.scoreboard.holders();
    current.sendFeedback(
        holders.length === 0
            ? 'There are no tracked entities'
            : `There are ${holders.length} tracked entity/entities: ${holders.join(LIST_SEPARATOR)}`
    );
    return holders.length;
};

/** @javaSee ScoreboardCommand.listTrackedPlayerScores */
const listTrackedPlayerScores = (context: Context): number => {
    const current = source(context);
    const holder = scoreHolderOne(current, value(context, 'target'));
    const scores = Object.entries(current.host.scoreboard.listScores(holder));
    if (scores.length === 0) {
        current.sendFeedback(`${holder} has no scores to show`);
        return 0;
    }
    current.sendFeedback(`${holder} has ${scores.length} score(s):`);
    for (const [objective, score] of scores) current.sendFeedback(`${formatted(current, objective)}: ${score}`);
    return scores.length;
};

/** @javaSee ScoreboardCommand.getScore */
const getScore = (context: Context): number => {
    const current = source(context);
    const holder = scoreHolderOne(current, value(context, 'target'));
    const objective = requireObjective(current, value(context, 'objective'));
    const score = current.host.scoreboard.getScore(holder, objective);
    if (score === undefined) refuse(`Can't get value of ${objective} for ${holder}; none is set`);
    current.sendFeedback(`${holder} has ${score} ${formatted(current, objective)}`);
    return score;
};

/** @javaSee ScoreboardCommand.setDisplayName */
const setDisplayName = (context: Context): number => {
    const current = source(context);
    const objective = requireObjective(current, value(context, 'objective'));
    if (current.host.scoreboard.setDisplayName(objective, value(context, 'displayName')))
        current.sendFeedback(`Changed the display name of ${objective} to ${formatted(current, objective)}`);
    return 0;
};

/** Builds `/scoreboard`. */
export const buildScoreboard = () => {
    const node = lit('scoreboard');

    const objectives = lit('objectives');
    objectives.then(
        lit('add').then(
            arg('objective', stringArgument()).then(
                arg('criterion', enumArgument('ScoreboardCriteria', ['dummy'] as const))
                    .executes(command((context) => addObjective(context, undefined)))
                    .then(
                        arg('displayName', stringArgument()).executes(
                            command((context) => addObjective(context, value<string>(context, 'displayName')))
                        )
                    )
            )
        )
    );
    objectives.then(
        lit('remove').then(
            arg('objective', softEnumArgument('ScoreboardObjectives')).executes(
                command((context) => {
                    const current = source(context);
                    const objective = requireObjective(current, value(context, 'objective'));
                    // The formatted name is read before the objective, and its display name, are gone.
                    const shown = formatted(current, objective);
                    current.host.scoreboard.removeObjective(objective);
                    current.sendFeedback(`Removed objective ${shown}`);
                    return current.host.scoreboard.listObjectives().length;
                })
            )
        )
    );
    objectives.then(lit('list').executes(command(listObjectives)));
    objectives.then(
        lit('modify').then(
            arg('objective', softEnumArgument('ScoreboardObjectives')).then(
                lit('displayname').then(arg('displayName', stringArgument()).executes(command(setDisplayName)))
            )
        )
    );
    objectives.then(
        lit('setdisplay').then(
            arg('slot', enumArgument('DisplaySlot', ['list', 'sidebar', 'belowname'] as const))
                .executes(command(clearDisplaySlot))
                .then(arg('objective', softEnumArgument('ScoreboardObjectives')).executes(command(setDisplaySlot)))
        )
    );
    node.then(objectives);

    const players = lit('players');
    for (const action of ['set', 'add', 'remove'] as const) {
        players.then(
            lit(action).then(
                arg('targets', scoreHolderArgument()).then(
                    arg('objective', softEnumArgument('ScoreboardObjectives')).then(
                        arg('score', integerArgument()).executes(command((context) => changeScore(context, action)))
                    )
                )
            )
        );
    }
    players.then(
        lit('get').then(
            arg('target', scoreHolderArgument()).then(
                arg('objective', softEnumArgument('ScoreboardObjectives')).executes(command(getScore))
            )
        )
    );
    players.then(
        lit('reset').then(
            arg('targets', scoreHolderArgument())
                .executes(command((context) => resetScore(context, undefined)))
                .then(
                    arg('objective', softEnumArgument('ScoreboardObjectives')).executes(
                        command((context) => resetScore(context, value<string>(context, 'objective')))
                    )
                )
        )
    );
    players.then(
        lit('list')
            .executes(command(listTrackedPlayers))
            .then(arg('target', scoreHolderArgument()).executes(command(listTrackedPlayerScores)))
    );
    players.then(
        lit('enable').then(
            arg('targets', scoreHolderArgument()).then(
                arg('objective', softEnumArgument('ScoreboardObjectives')).executes(
                    command((context) => {
                        const current = source(context);
                        const objective = requireObjective(current, value<string>(context, 'objective'));
                        const holders = scoreHolders(current, value(context, 'targets'));
                        const enabled = holders.filter((holder) =>
                            current.host.scoreboard.enableTrigger(holder, objective)
                        );
                        if (enabled.length === 0) refuse('Nothing changed. That trigger is already enabled');
                        const shown = formatted(current, objective);
                        return sendTracked(
                            current,
                            enabled,
                            enabled.length,
                            (holder) => `Enabled trigger ${shown} for ${holder}`,
                            (count) => `Enabled trigger ${shown} for ${count} entities`
                        );
                    })
                )
            )
        )
    );
    players.then(
        lit('operation').then(
            arg('targets', scoreHolderArgument()).then(
                arg('targetObjective', softEnumArgument('ScoreboardObjectives')).then(
                    arg('operation', operationArgument()).then(
                        arg('source', scoreHolderArgument()).then(
                            arg('sourceObjective', softEnumArgument('ScoreboardObjectives')).executes(
                                command(performOperation)
                            )
                        )
                    )
                )
            )
        )
    );
    node.then(players);

    return node;
};
