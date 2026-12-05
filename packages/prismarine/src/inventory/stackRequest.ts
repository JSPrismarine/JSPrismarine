/**
 * A stack request: the moves a client names one by one, applied all or nothing.
 *
 * A Bedrock client says each move of an `ItemStackRequest` itself: take so many from this slot
 * and put them in that one, swap two slots, drop or destroy what one holds, spend a slot on a
 * craft, take what a craft, a trade, an enchanting table, an anvil, a grindstone or a loom made,
 * pay a beacon. Its decoder names each slot in the server's own stores, and the `moveStacks` intent's
 * handler applies the moves over those stores with the rules a Java click is held to
 * (`stackMoves`). A Java client names a slot and a button instead, which `containerClicks` turns
 * into moves, so it never sends one of these.
 *
 * Every field is plain data, so a request can be recorded and replayed
 * ([ADR 0011](../../../../docs/adr/0011-a-world-exchanges-only-plain-data.md)).
 */
import type { Item } from '../item/Item';

/**
 * How the client named a slot, which an answer about the slot names it by again: a container
 * and a slot in it, in the client's own numbering.
 */
export interface SlotLabel {
    readonly container: number;
    readonly slot: number;
}

/**
 * The server's stores a request reaches.
 *
 * - `inventory`, `armor`, `offhand`, `cursor`: the player's own containers.
 * - `grid`: the player's crafting input.
 * - `station`: the inputs the player keeps in an open workstation, such as an anvil's two.
 * - `block`: the open block's own slots, such as a chest's.
 */
export type StackStore = 'inventory' | 'armor' | 'offhand' | 'cursor' | 'grid' | 'station' | 'block';

/** One slot of a store, and how the client named it. */
export interface StackSlot {
    readonly store: StackStore;
    /** The slot's index in the store, from 0. */
    readonly index: number;
    /** For the crafting grid, the side of the grid the client reached into: 2 or 3. */
    readonly grid?: number;
    readonly label: SlotLabel;
}

/** An item of a menu the client was shown, such as the creative menu, as the server's items number it. */
export interface PickedItem {
    readonly name: string;
    readonly runtimeId: number;
    readonly meta: number;
    /** The block it places, or left out for the one its name places. */
    readonly blockRuntimeId?: number;
}

/** The result a recipe was shown with, which the made stack is built from. */
export interface ShownResult {
    readonly runtimeId: number;
    readonly meta: number;
    readonly count: number;
    readonly blockRuntimeId: number;
}

/**
 * One move of a request.
 *
 * - `refuse`: a move the decoder could not read, which refuses the request where it stands.
 * - `create`: a creative pick, a full stack of `item` held as what the request made.
 * - `placeCreated`: `count` of what the request made, or all of it, into a slot.
 * - `move`: `count` of a slot's stack, or all of it, into another slot.
 * - `swap`: two slots trade their stacks.
 * - `drop`, `destroy`: `count` of a slot's stack, or all of it, into the world or out of it.
 * - `craft`: makes `crafts` of the first of `recipes` the content has, out of the grid or the
 *   open station, or out of the slots the `consume` moves that follow name when `auto` is set.
 *   `result` is the result the client was shown, or null for a recipe whose inputs decide it.
 * - `consume`: spends `count` of a slot on what the request makes or pays.
 * - `enchant`: takes an open enchanting table's row, from 0.
 * - `trade`: takes the open trade screen's offer, by its place in the offers.
 * - `anvil`: takes an open anvil's result, renamed to `name` when there is one.
 * - `grindstone`: takes an open grindstone's result.
 * - `loom`: makes `crafts` of what an open loom makes with `pattern`, a Java banner pattern id,
 *   out of its banner and its dye.
 * - `beacon`: chooses an open beacon's effects, each by namespaced id or null for none.
 */
export type StackStep =
    | { readonly kind: 'refuse'; readonly reason: string; readonly refusal?: StackRefusal }
    | { readonly kind: 'create'; readonly item: PickedItem }
    | { readonly kind: 'placeCreated'; readonly to: StackSlot; readonly count?: number }
    | { readonly kind: 'move'; readonly from: StackSlot; readonly to: StackSlot; readonly count?: number }
    | { readonly kind: 'swap'; readonly first: StackSlot; readonly second: StackSlot }
    | { readonly kind: 'drop' | 'destroy'; readonly from: StackSlot; readonly count?: number }
    | {
          readonly kind: 'craft';
          readonly recipes: readonly string[];
          readonly result: ShownResult | null;
          readonly crafts: number;
          readonly auto: boolean;
      }
    | { readonly kind: 'consume'; readonly from: StackSlot; readonly count: number }
    | { readonly kind: 'enchant'; readonly row: number }
    | { readonly kind: 'trade'; readonly offer: number }
    | { readonly kind: 'anvil'; readonly name: string | undefined }
    | { readonly kind: 'grindstone' }
    | { readonly kind: 'loom'; readonly pattern: string; readonly crafts: number }
    | { readonly kind: 'beacon'; readonly primary: string | null; readonly secondary: string | null };

/** One request: the number the client gave it, which its answer names, and its moves in order. */
export interface StackRequest {
    readonly id: number;
    readonly steps: readonly StackStep[];
}

/**
 * How the client names the slots the server touches on its own, such as the payment a trade
 * spends or the grid a craft spends when the request names no slot to spend.
 */
export interface StackSlotNames {
    /** The open workstation's inputs, by index. */
    readonly station: readonly SlotLabel[];
    /** The crafting grid's container; its slots are numbered as `CraftingInput.wireSlotOf` gives them. */
    readonly grid: number;
}

/** A slot a request changed, as it holds now, under the name the client knows it by. */
export interface AnsweredSlot {
    readonly label: SlotLabel;
    readonly item: Item | null;
}

/**
 * Why a request was refused, where a client is told more than that it was:
 *
 * - `unpaid`: what the request chose was not paid for by any of its steps, such as a beacon's
 *   effects with the payment left in its slot.
 * - `notAllowed`: a step the screen does not take, such as consuming a beacon's payment.
 * - `cannotPlace`: a slot that does not take the stack, such as a stone in a furnace's fuel slot.
 */
export type StackRefusal = 'unpaid' | 'notAllowed' | 'cannotPlace';

/** How one request went: refused, or done, with every slot it changed in the order it first touched them. */
export interface StackAnswer {
    readonly id: number;
    readonly accepted: boolean;
    readonly slots: readonly AnsweredSlot[];
    /** Why it was refused, when there is more to say than that it was. */
    readonly refusal?: StackRefusal;
}
