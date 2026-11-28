/**
 * Which advancements a player is shown, by vanilla's rule: an advancement with no display never
 * is; a done one is, with every advancement above it; and an unfinished one is when one of the two
 * advancements above it is done and nothing hidden stands between, so a tab shows the next two
 * steps past what a player has done and keeps a hidden advancement secret until it is done.
 */
import type { AdvancementNode } from './tree';

/** What one advancement says about the ones below it. */
type VisibilityRule = 'show' | 'hide' | 'noChange';

/** How many advancements above an unfinished one can make it visible. */
const VISIBILITY_DEPTH = 2;

/** @javaSource AdvancementVisibilityEvaluator.evaluateVisibilityRule */
const evaluateVisibilityRule = (node: AdvancementNode, isDone: boolean): VisibilityRule => {
    const { display } = node.advancement;
    if (display === undefined) return 'hide';
    if (isDone) return 'show';
    return display.hidden ? 'hide' : 'noChange';
};

/** @javaSource AdvancementVisibilityEvaluator.evaluateVisiblityForUnfinishedNode */
const evaluateVisibilityForUnfinishedNode = (ascendants: readonly VisibilityRule[]): boolean => {
    for (let i = 0; i <= VISIBILITY_DEPTH; i++) {
        const visibility = ascendants[ascendants.length - 1 - i];
        if (visibility === 'show') return true;
        if (visibility === 'hide') return false;
    }
    return false;
};

/**
 * @javaSource AdvancementVisibilityEvaluator.evaluateVisibility(Lnet/minecraft/advancements/AdvancementNode;Lit/unimi/dsi/fastutil/Stack;Ljava/util/function/Predicate;Lnet/minecraft/server/advancements/AdvancementVisibilityEvaluator$Output;)Z
 */
const evaluate = (
    node: AdvancementNode,
    ascendants: VisibilityRule[],
    isDone: (node: AdvancementNode) => boolean,
    output: (node: AdvancementNode, visible: boolean) => void
): boolean => {
    const isSelfDone = isDone(node);
    let isSelfOrDescendantDone = isSelfDone;
    ascendants.push(evaluateVisibilityRule(node, isSelfDone));
    for (const child of node.children) {
        if (evaluate(child, ascendants, isDone, output)) isSelfOrDescendantDone = true;
    }
    const visible = isSelfOrDescendantDone || evaluateVisibilityForUnfinishedNode(ascendants);
    ascendants.pop();
    output(node, visible);
    return isSelfOrDescendantDone;
};

/**
 * Decides, for every advancement of the tree a node is in, whether a player is shown it.
 * @param node - Any advancement of the tree; the walk starts at its root.
 * @param isDone - Whether the player has done an advancement.
 * @param output - Told each advancement and whether it is visible, children before parents.
 * @javaSource AdvancementVisibilityEvaluator.evaluateVisibility(Lnet/minecraft/advancements/AdvancementNode;Ljava/util/function/Predicate;Lnet/minecraft/server/advancements/AdvancementVisibilityEvaluator$Output;)V
 */
export const evaluateVisibility = (
    node: AdvancementNode,
    isDone: (node: AdvancementNode) => boolean,
    output: (node: AdvancementNode, visible: boolean) => void
): void => {
    let root = node;
    while (root.parent !== undefined) root = root.parent;
    const ascendants: VisibilityRule[] = Array.from({ length: VISIBILITY_DEPTH + 1 }, () => 'noChange');
    evaluate(root, ascendants, isDone, output);
};
