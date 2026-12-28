/** The per-world custom gamerule that controls inventory locking. */
export const INVENTORY_LOCK_RULE = 'inventorylock:locked';

/** The default value of {@link INVENTORY_LOCK_RULE}. */
export const INVENTORY_LOCK_DEFAULT = false;

/** The `/jsp:invlock` actions, in the order they are declared. */
export const INVENTORY_LOCK_ACTIONS = ['lock', 'unlock', 'status'] as const;
