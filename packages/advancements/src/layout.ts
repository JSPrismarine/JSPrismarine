/**
 * Where each advancement sits in its tab: a column for its depth and a row worked out by vanilla's
 * tree layout, a Reingold-Tilford walk over the advancements that have a display. An advancement
 * with no display takes no place, and its children are laid out as its parent's.
 *
 * Every number is a Java `float`, so each step rounds through `Math.fround` as vanilla's does, and
 * a client draws the tree where a vanilla server would place it.
 */
import type { AdvancementNode, AdvancementTree } from './tree';

/** One advancement's place in its tab: `x` its depth, `y` its row. */
export interface AdvancementPosition {
    readonly x: number;
    readonly y: number;
}

const f = Math.fround;

/** One advancement being placed. */
class TreeNodePosition {
    public readonly children: TreeNodePosition[] = [];
    public ancestor: TreeNodePosition;
    public thread: TreeNodePosition | null = null;
    public x: number;
    public y = -1;
    public mod = 0;
    public change = 0;
    public shift = 0;

    /** @javaSource TreeNodePosition.<init> */
    public constructor(
        public readonly node: AdvancementNode,
        public readonly parent: TreeNodePosition | null,
        public readonly previousSibling: TreeNodePosition | null,
        public readonly childIndex: number,
        depth: number
    ) {
        this.ancestor = this;
        this.x = depth;
        let previous: TreeNodePosition | null = null;
        for (const child of node.children) previous = this.addChild(child, previous);
    }

    /** @javaSource TreeNodePosition.addChild */
    private addChild(node: AdvancementNode, previous: TreeNodePosition | null): TreeNodePosition | null {
        if (node.advancement.display !== undefined) {
            const added = new TreeNodePosition(node, this, previous, this.children.length + 1, this.x + 1);
            this.children.push(added);
            return added;
        }
        let last = previous;
        for (const grandchild of node.children) last = this.addChild(grandchild, last);
        return last;
    }

    /** @javaSource TreeNodePosition.firstWalk */
    public firstWalk(): void {
        if (this.children.length === 0) {
            this.y = this.previousSibling === null ? 0 : f(this.previousSibling.y + 1);
            return;
        }
        let defaultAncestor: TreeNodePosition | null = null;
        for (const child of this.children) {
            child.firstWalk();
            defaultAncestor = child.apportion(defaultAncestor ?? child);
        }
        this.executeShifts();
        const midpoint = f(f(this.children[0]!.y + this.children[this.children.length - 1]!.y) / 2);
        if (this.previousSibling !== null) {
            this.y = f(this.previousSibling.y + 1);
            this.mod = f(this.y - midpoint);
        } else {
            this.y = midpoint;
        }
    }

    /** @javaSource TreeNodePosition.secondWalk */
    public secondWalk(modSum: number, depth: number, min: number): number {
        this.y = f(this.y + modSum);
        this.x = depth;
        let lowest = this.y < min ? this.y : min;
        for (const child of this.children) lowest = child.secondWalk(f(modSum + this.mod), depth + 1, lowest);
        return lowest;
    }

    /** @javaSource TreeNodePosition.thirdWalk */
    public thirdWalk(offset: number): void {
        this.y = f(this.y + offset);
        for (const child of this.children) child.thirdWalk(offset);
    }

    /** @javaSource TreeNodePosition.executeShifts */
    private executeShifts(): void {
        let shift = 0;
        let change = 0;
        for (let i = this.children.length - 1; i >= 0; i--) {
            const child = this.children[i]!;
            child.y = f(child.y + shift);
            child.mod = f(child.mod + shift);
            change = f(change + child.change);
            shift = f(shift + f(child.shift + change));
        }
    }

    /** @javaSource TreeNodePosition.previousOrThread */
    private previousOrThread(): TreeNodePosition | null {
        return this.thread ?? this.children[0] ?? null;
    }

    /** @javaSource TreeNodePosition.nextOrThread */
    private nextOrThread(): TreeNodePosition | null {
        return this.thread ?? this.children[this.children.length - 1] ?? null;
    }

    /** @javaSource TreeNodePosition.apportion */
    private apportion(defaultAncestor: TreeNodePosition): TreeNodePosition {
        if (this.previousSibling === null || this.parent === null) return defaultAncestor;
        let vir: TreeNodePosition = this;
        let vor: TreeNodePosition = this;
        let vil: TreeNodePosition = this.previousSibling;
        let vol: TreeNodePosition = this.parent.children[0]!;
        let sir = this.mod;
        let sor = this.mod;
        let sil = vil.mod;
        let sol = vol.mod;
        let ancestor = defaultAncestor;

        for (
            let nextLeft = vil.nextOrThread(), nextRight = vir.previousOrThread();
            nextLeft !== null && nextRight !== null;
            nextLeft = vil.nextOrThread(), nextRight = vir.previousOrThread()
        ) {
            vil = nextLeft;
            vir = nextRight;
            vol = vol.previousOrThread()!;
            vor = vor.nextOrThread()!;
            vor.ancestor = this;
            const shift = f(f(f(vil.y + sil) - f(vir.y + sir)) + 1);
            if (shift > 0) {
                vil.getAncestor(this, ancestor).moveSubtree(this, shift);
                sir = f(sir + shift);
                sor = f(sor + shift);
            }
            sil = f(sil + vil.mod);
            sir = f(sir + vir.mod);
            sol = f(sol + vol.mod);
            sor = f(sor + vor.mod);
        }

        const leftNext = vil.nextOrThread();
        if (leftNext !== null && vor.nextOrThread() === null) {
            vor.thread = leftNext;
            vor.mod = f(vor.mod + f(sil - sor));
        } else {
            const rightPrevious = vir.previousOrThread();
            if (rightPrevious !== null && vol.previousOrThread() === null) {
                vol.thread = rightPrevious;
                vol.mod = f(vol.mod + f(sir - sol));
            }
            ancestor = this;
        }
        return ancestor;
    }

    /** @javaSource TreeNodePosition.moveSubtree */
    private moveSubtree(right: TreeNodePosition, shift: number): void {
        const subtrees = f(right.childIndex - this.childIndex);
        if (subtrees !== 0) {
            right.change = f(right.change - f(shift / subtrees));
            this.change = f(this.change + f(shift / subtrees));
        }
        right.shift = f(right.shift + shift);
        right.y = f(right.y + shift);
        right.mod = f(right.mod + shift);
    }

    /** @javaSource TreeNodePosition.getAncestor */
    private getAncestor(other: TreeNodePosition, defaultAncestor: TreeNodePosition): TreeNodePosition {
        return other.parent?.children.includes(this.ancestor) === true ? this.ancestor : defaultAncestor;
    }

    /** @javaSource TreeNodePosition.finalizePosition */
    public finalizePosition(positions: Map<string, AdvancementPosition>): void {
        positions.set(this.node.id, { x: this.x, y: this.y });
        for (const child of this.children) child.finalizePosition(positions);
    }
}

/**
 * Where every advancement with a display sits in its tab, for each root that has one.
 * @param tree - The advancements, linked.
 * @returns Each placed advancement's position, by id.
 * @javaSource AdvancementTree.repositionNodes
 */
export const advancementPositions = (tree: AdvancementTree): ReadonlyMap<string, AdvancementPosition> => {
    const positions = new Map<string, AdvancementPosition>();
    for (const node of tree.roots) {
        if (node.advancement.display === undefined) continue;
        // @javaSee TreeNodePosition.run
        const root = new TreeNodePosition(node, null, null, 1, 0);
        root.firstWalk();
        const min = root.secondWalk(0, 0, root.y);
        if (min < 0) root.thirdWalk(f(-min));
        root.finalizePosition(positions);
    }
    return positions;
};
