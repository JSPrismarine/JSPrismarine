/**
 * `@jsprismarine/server`, the native module a pack imports for what only JSPrismarine has
 * ([ADR 0020](../../../../docs/adr/0020-scripts-run-in-quickjs-on-the-world-thread.md)).
 *
 * {@link JSPRISMARINE_SERVER} and {@link JSPRISMARINE_TYPES} define its members and the types
 * they take once. The runtime builds each pack's namespace from them, and the typings package
 * `@jsprismarine/script-types` emits its declarations from them with
 * {@link jsprismarineServerTypings}, so the module and its types cannot drift apart.
 *
 * This file imports nothing, so the typings build can load it with Node's type stripping.
 */

/** The name a pack imports the module by. */
export const JSPRISMARINE_MODULE = '@jsprismarine/server';

/**
 * The name a pack imports the placeholders by. `@jsprismarine/server` holds the members that read
 * or change the running server and its players; a feature with a type vocabulary of its own, one
 * that would stand as a library by itself, gets a module of its own, and placeholders are the first.
 */
export const JSPRISMARINE_PLACEHOLDERS_MODULE = '@jsprismarine/placeholders';

/** The name a pack imports the service registry by, a module of its own as the placeholders are. */
export const JSPRISMARINE_SERVICES_MODULE = '@jsprismarine/services';

/** A property of an object of plain values that stay the same while the server runs. */
export interface ValueProperty {
    readonly type: 'string' | 'number';
    /** Its documentation, which the typings carry. */
    readonly summary: string;
    /** Its value when it is the same on every server; the embedder supplies the others. */
    readonly value?: string;
}

/** A property the server answers each time a script reads it. */
export interface LiveProperty {
    /** A number, or a frozen list of them. */
    readonly type: 'number' | 'numbers';
    readonly summary: string;
}

/** A function or a method: its TypeScript parameters and return type. */
export interface FunctionDefinition {
    readonly summary: string;
    /** The parameter list as TypeScript writes it, without the parentheses. */
    readonly parameters: string;
    readonly returns: string;
}

/** A property of an interface the module declares, typed in TypeScript. */
export interface InterfaceProperty {
    readonly type: string;
    readonly summary: string;
    readonly optional?: true;
}

/** One export of a module. */
export type MemberDefinition =
    /** A frozen object of plain values that stay the same for the server's whole run. */
    | {
          readonly kind: 'values';
          readonly summary: string;
          readonly properties: Readonly<Record<string, ValueProperty>>;
      }
    /** A frozen object whose properties read the server each time. */
    | { readonly kind: 'live'; readonly summary: string; readonly properties: Readonly<Record<string, LiveProperty>> }
    | ({ readonly kind: 'function' } & FunctionDefinition)
    /** A frozen object of functions, and of properties the script reads from the server. */
    | {
          readonly kind: 'methods';
          readonly summary: string;
          readonly properties?: Readonly<Record<string, InterfaceProperty>>;
          readonly methods: Readonly<Record<string, FunctionDefinition>>;
      };

/** A type a module's members take or give. */
export type TypeDefinition =
    | { readonly kind: 'union'; readonly summary: string; readonly values: readonly string[] }
    /** A type alias written in TypeScript, for a shape an interface cannot say, such as a union of objects. */
    | { readonly kind: 'alias'; readonly summary: string; readonly type: string }
    | {
          readonly kind: 'interface';
          readonly summary: string;
          readonly properties: Readonly<Record<string, InterfaceProperty>>;
          readonly methods?: Readonly<Record<string, FunctionDefinition>>;
      };

/**
 * The members of `@jsprismarine/server`, by export name. `jsprismarine` holds plain values that
 * stay the same for the server's whole run. The others reach the running server, and a server
 * that cannot give them leaves them out, so a pack checks for one with `in` before it uses it.
 */
export const JSPRISMARINE_SERVER = {
    jsprismarine: {
        kind: 'values',
        summary: 'The server the pack runs on.',
        properties: {
            name: { type: 'string', value: 'JSPrismarine', summary: 'The server software, always `JSPrismarine`.' },
            version: {
                type: 'string',
                summary: 'The JSPrismarine version, such as `0.22.0`, without a leading `v`.'
            },
            minecraftVersion: {
                type: 'string',
                summary: 'The newest Minecraft Bedrock release the server speaks, the one it advertises.'
            },
            protocolVersion: {
                type: 'number',
                summary: 'The Bedrock network protocol version of `minecraftVersion`.'
            },
            maxPlayers: {
                type: 'number',
                summary: "How many players may be online at once, the server's `max-players` setting."
            }
        }
    },
    performance: {
        kind: 'live',
        summary:
            'How fast the server ticks and how much memory its JavaScript heap holds. Each property reads the server when the script reads it.',
        properties: {
            tps: {
                type: 'number',
                summary:
                    'Ticks per second over the last second. The server aims for 20, and runs above it while it catches up.'
            },
            tpsAverages: {
                type: 'numbers',
                summary: 'Ticks per second averaged over the windows `/tps` reports, shortest first.'
            },
            lastTickMs: {
                type: 'number',
                summary:
                    "How long the last tick's work took, in milliseconds, without the wait before the next tick. Zero before the first tick."
            },
            averageTickMs: {
                type: 'number',
                summary:
                    "How long a tick's work has taken lately, in milliseconds, as a moving average over the recent ticks. Zero before the first tick."
            },
            heapUsedBytes: {
                type: 'number',
                summary:
                    "The bytes the server's JavaScript heap holds now, garbage not yet collected included. Buffers and native memory outside the heap are not counted."
            },
            heapAllocatedBytes: {
                type: 'number',
                summary: 'The bytes the runtime has reserved for the heap, which `heapUsedBytes` fills.'
            },
            heapLimitBytes: {
                type: 'number',
                summary:
                    'The most bytes the heap may grow to before the runtime runs out of memory, which `--max-old-space-size` sets on Node.js.'
            }
        }
    },
    getPing: {
        kind: 'function',
        summary:
            "The player's round trip time in milliseconds, or `undefined` while their connection has no sample, after they leave, or when their transport measures none.",
        parameters: 'player: Player',
        returns: 'number | undefined'
    },
    bossBars: {
        kind: 'methods',
        summary:
            "Boss bars on one player's screen. A bar belongs to the pack that showed it and goes away when the player leaves or the pack's scripts stop, as on `/reload`.",
        methods: {
            show: {
                summary:
                    'Shows a boss bar to one player, alongside every bar already on their screen. A bar for a player who left is never valid.',
                parameters: 'player: Player, options?: BossBarOptions',
                returns: 'BossBar'
            }
        }
    },
    playerList: {
        kind: 'methods',
        summary:
            "The player list every client shows, in the pause menu. A name a pack sets there reverts when the pack's scripts stop, as on `/reload`. Chat and the name above the head keep the login name.",
        methods: {
            setDisplayName: {
                summary:
                    'Changes the name every client, and every later joiner, shows for the player in its player list, and nothing else. Throws for an empty name. Does nothing for a player who left.',
                parameters: 'player: Player, name: string',
                returns: 'void'
            },
            reset: {
                summary: "Gives the player's entry its login name back, at once rather than when the scripts stop.",
                parameters: 'player: Player',
                returns: 'void'
            }
        }
    },
    gameRules: {
        kind: 'methods',
        summary:
            'Custom gamerules the pack registers for this world. A gamerule is per world: each level keeps its own value, and a value persists with the level. Register a rule before reading or writing it. Vanilla `@minecraft/server` gamerules are not registered here.',
        methods: {
            registerBoolean: {
                summary:
                    'Registers a boolean gamerule. Does nothing when the rule is already registered with the same type and default. Throws when the name is already registered with a different definition.',
                parameters: 'name: string, defaultValue: boolean',
                returns: 'void'
            },
            registerInteger: {
                summary:
                    'Registers an integer gamerule. Does nothing when the rule is already registered with the same type and default. `min` and `max` clamp writes when given. Throws when the name is already registered with a different definition, or the bounds are invalid.',
                parameters: 'name: string, defaultValue: number, options?: GameRuleIntegerOptions',
                returns: 'void'
            },
            get: {
                summary:
                    "The rule's value in this world, or its default when it was never set. Throws when the rule is not registered.",
                parameters: 'name: string',
                returns: 'boolean | number'
            },
            set: {
                summary:
                    "Sets the rule's value in this world. An integer is truncated and clamped to the rule's bounds. Throws when the rule is not registered or the value is the wrong type.",
                parameters: 'name: string, value: boolean | number',
                returns: 'void'
            },
            isRegistered: {
                summary: 'Whether a custom gamerule with this name is registered.',
                parameters: 'name: string',
                returns: 'boolean'
            }
        }
    },
    serverList: {
        kind: 'methods',
        summary:
            "What a server list shows of the server, over every way a client asks: Bedrock's server list and LAN, the query protocol and Java Edition's multiplayer screen. Each property reads what the list shows now. A change belongs to the pack that made it and goes when the pack's scripts stop, as on `/reload`; where two packs change one property, the one that changed it last shows.",
        properties: {
            motd: {
                type: 'string',
                summary:
                    "The MOTD, the server's first line, or the first MOTD of a rotation. `config.json`'s `motd` until a pack changes it. `§` format codes color it on Java Edition; a Bedrock client gets it without them, since its server list shows the codes as text."
            },
            levelName: {
                type: 'string',
                summary:
                    'The second name, which a Bedrock client shows below the MOTD for a server on its LAN. `JSPrismarine` until a pack changes it.'
            },
            onlinePlayers: {
                type: 'number',
                summary:
                    'How many players the list says are online. The players connected over every transport until a pack changes it.'
            },
            maxPlayers: {
                type: 'number',
                summary:
                    'The player limit the list shows. `max-players` until a pack changes it. A change shows in the list only: the server still turns a player away at `max-players`.'
            },
            pinnedMotd: {
                type: 'string | undefined',
                summary: 'The MOTD `pinMotd` shows, or `undefined` while none is pinned.'
            },
            icon: {
                type: 'string | undefined',
                summary:
                    "The icon, as a `data:image/png;base64,` URL, or `undefined` while there is none. The data folder's `server-icon.png` until a pack changes it. Only Java Edition's multiplayer screen shows it."
            }
        },
        methods: {
            update: {
                summary:
                    "Changes what the server list shows. A property the options leave out keeps the value the pack gave it before, or the server's own. Throws a `TypeError` for a MOTD or second name with a `;`, which the Bedrock ping cannot carry, for a rotation with no MOTD or an unknown order, for a count that is not a whole number from -2147483648 to 2147483647, and for an icon that is not a 64 by 64 picture.",
                parameters: 'options: ServerListOptions',
                returns: 'void'
            },
            reset: {
                summary:
                    "Takes back every change the pack made, at once rather than when its scripts stop, so the list shows another pack's change or the server's own values again.",
                parameters: '',
                returns: 'void'
            },
            pinMotd: {
                summary:
                    "Shows a MOTD over every pack's, in every level, whichever pack changes the list later, such as for maintenance. It stays when the pack's scripts stop, as on `/reload`, until a pack takes it out or the server stops. Throws a `TypeError` for a MOTD that is not a string or holds a `;`.",
                parameters: 'motd: string',
                returns: 'void'
            },
            unpinMotd: {
                summary: 'Takes the pinned MOTD out, whichever pack or level pinned it.',
                parameters: '',
                returns: 'void'
            }
        }
    },
    config: {
        kind: 'methods',
        summary:
            "The pack's config file: `<folder>.config.json` beside the pack's folder, which for an addon installed as `addons/<name>/` is `addons/<name>.config.json`. The owner edits it and the pack reads it. The server parses it; the pack checks the shape itself.",
        properties: {
            value: {
                type: 'unknown',
                summary:
                    'The parsed JSON of the file, as a new frozen value each read, or `undefined` while there is no file. A file that fails to parse keeps the last value, and the content log says so once.'
            },
            afterEvents: { type: 'AddonConfigEvents', summary: 'What the file does.' }
        },
        methods: {
            write: {
                summary:
                    "Rewrites the file with the value as JSON, so the pack's commands and the owner's editor change the same thing. `change` fires for it as for an edit. Throws a `TypeError` for a value JSON cannot carry.",
                parameters: 'value: unknown',
                returns: 'void'
            }
        }
    },
    permissions: {
        kind: 'methods',
        summary:
            'The groups, nodes and meta of `permissions.json`, resolved as the server resolves them for a command. A write persists to the file as `/perms` would, and `afterEvents.permissionsChange` fires after any write, from a script, `/perms`, `/op` or an edit of the file.',
        properties: {
            afterEvents: {
                type: 'PermissionsAfterEvents',
                summary: 'The events the permission files raise.'
            }
        },
        methods: {
            has: {
                summary:
                    "Whether the player holds the node after resolution: their own nodes, then their groups heaviest first and each group's parents, where a specific node beats a wildcard and a negation wins a tie. An operator holds every node.",
                parameters: 'player: Player, node: string',
                returns: 'boolean'
            },
            groupsOf: {
                summary:
                    "The groups the player holds directly, heaviest first, `default` and an operator's `operator` included.",
                parameters: 'player: Player',
                returns: 'readonly string[]'
            },
            primaryGroupOf: {
                summary: 'The heaviest group the player holds directly, or `default`.',
                parameters: 'player: Player',
                returns: 'string'
            },
            metaOf: {
                summary:
                    "The resolved value of a meta key such as `prefix`, `suffix` or `level`: the player's own, then their groups' in resolution order. `undefined` when nothing sets it.",
                parameters: 'player: Player, key: string',
                returns: 'string | undefined'
            },
            grant: {
                summary:
                    'Adds a node to the player. Throws a `RangeError` for a node not spelled as `scope.name`, `scope.*` or `*` with at most one leading `-`, or for an expiry that is not an ISO 8601 instant with a time zone in the future.',
                parameters: 'player: Player, node: string, expires?: string',
                returns: 'void'
            },
            revoke: {
                summary: 'Removes a node from the player. Does nothing when they do not have it.',
                parameters: 'player: Player, node: string',
                returns: 'void'
            },
            grantToGroup: {
                summary:
                    'Adds a node to the group named. Throws as `grant` does for the node and the expiry, and an `Error` for a group the file does not have.',
                parameters: 'group: string, node: string, expires?: string',
                returns: 'void'
            },
            revokeFromGroup: {
                summary: 'Removes a node from the group named. Does nothing when it does not have it.',
                parameters: 'group: string, node: string',
                returns: 'void'
            },
            addToGroup: {
                summary:
                    'Adds a player to a group, until `expires` when one is given. Throws an `Error` for a group the file does not have.',
                parameters: 'player: Player, group: string, expires?: string',
                returns: 'void'
            },
            removeFromGroup: {
                summary: 'Removes a player from a group. Does nothing when they are not in it.',
                parameters: 'player: Player, group: string',
                returns: 'void'
            }
        }
    },
    levels: {
        kind: 'methods',
        summary:
            "The server's levels, each a world of its own with its dimensions, players' records and scripts. A level is named by its name, unique among the attached ones, or by its UUID. The pack's scripts run in one level; a pack that every level loads runs once in each.",
        properties: {
            current: { type: 'LevelInfo', summary: "The level the pack's scripts run in." }
        },
        methods: {
            list: {
                summary:
                    'Every level the server knows: the attached ones first, then the detached ones `levels.json` keeps.',
                parameters: '',
                returns: 'readonly LevelInfo[]'
            },
            levelOf: {
                summary: 'The level the player is in. Throws a `TypeError` for a player who left.',
                parameters: 'player: Player',
                returns: 'LevelInfo'
            },
            arrivalOf: {
                summary:
                    "How the player came to be in the level they are in: by logging in there, or by a move from another level. A login and an arrival both reach the level's scripts as `playerSpawn` with `initialSpawn` set, so this tells them apart. Throws a `TypeError` for a player who left.",
                parameters: 'player: Player',
                returns: 'LevelArrival'
            },
            transfer: {
                summary:
                    "Moves the player to an attached level: to where they last were there, to the place `location` names, or to its spawn when they have never been in it or `toSpawn` is set. In the level they are already in they go to its spawn, or to `location`, and keep what they carry. Otherwise they leave their record behind and pick up the level's, except the parts a `player-data-groups` group shares. Resolves to whether the move landed. Rejects for a level that is not attached and a dimension it lacks.",
                parameters: 'player: Player, level: string, options?: LevelTransferOptions',
                returns: 'Promise<boolean>'
            },
            sharedParts: {
                summary:
                    "The parts of a player's record the two levels share through a `player-data-groups` group, such as `inventory` and `armor`, which a player moving between them takes along. Empty for levels in no group together. Throws an `Error` for a level the server does not know.",
                parameters: 'level: string, other: string',
                returns: 'readonly string[]'
            },
            create: {
                summary:
                    'Creates a level, records it in `levels.json` and attaches it. Rejects for a name that is taken or not 1 to 64 letters, digits, `_` or `-`.',
                parameters: 'name: string, options?: LevelCreateOptions',
                returns: 'Promise<LevelInfo>'
            },
            attach: {
                summary: 'Attaches a detached level `levels.json` records, so players can go there again.',
                parameters: 'level: string',
                returns: 'Promise<LevelInfo>'
            },
            detach: {
                summary:
                    "Saves a level, moves its players to the entry level and detaches it. Its files stay. Rejects for the entry level and a level `config.json` names. Detaching the pack's own level stops its scripts there, so the promise never settles.",
                parameters: 'level: string',
                returns: 'Promise<void>'
            },
            delete: {
                summary:
                    "Deletes a level `levels.json` records, and its folder under `worlds/`. An attached level first detaches as `detach` detaches it. Rejects for the entry level, a level `config.json` names, a folder outside `worlds/` or one another level keeps its files in, and a folder that fails to delete, which leaves the level detached so a second call finishes. Deleting the pack's own level stops its scripts there, so the promise never settles.",
                parameters: 'level: string',
                returns: 'Promise<void>'
            }
        }
    },
    events: {
        kind: 'methods',
        summary:
            "The order before-event callbacks run in across packs. Bedrock runs them in the order they subscribed; a callback given a priority runs with the others of its priority, lower priorities first, so a protection pack at `highest` decides after the packs at `normal`. Every callback sees the `cancel` and the values the ones before it set. A callback's priority ends when it is unsubscribed or the pack's scripts stop, as on `/reload`. After-events have no priority: they fire only for what happened, so their order changes nothing.",
        methods: {
            setPriority: {
                summary:
                    'Gives a callback the pack subscribed to a before-event signal, such as `world.beforeEvents.playerBreakBlock`, a priority. Every subscription of that callback to that signal gets it. A `monitor` callback runs last and sees the outcome but cannot change it: the server puts back `cancel` and every value it set once it returns. Throws a `TypeError` for an after-event signal, a callback the pack has not subscribed to the signal, or a priority the module does not name.',
                parameters: 'signal: BeforeEventSignal, callback: (event: never) => void, priority: EventPriority',
                returns: 'void'
            }
        }
    },
    players: {
        kind: 'methods',
        summary:
            'Who a player is beyond the entity id of one login, which changes each time they join: the account, the client and the connection. `key` is the id that stays the same.',
        methods: {
            identity: {
                summary:
                    'The account, client and connection of an online player. Throws a `TypeError` for a player who left.',
                parameters: 'player: Player',
                returns: 'PlayerIdentity'
            },
            setInventoryLocked: {
                summary:
                    "Locks an online player's inventory, or unlocks it: while locked, the player cannot move, drop, swap or craft with anything they hold, and the server shows their client its slots again when they try. They can still use what is in their hand, and commands and scripts can still change the inventory. It stays locked while any pack locks it, until the player leaves the level or the pack's scripts stop. Throws a `TypeError` for a `locked` that is not a boolean, and does nothing for a player who left.",
                parameters: 'player: Player, locked: boolean',
                returns: 'void'
            },
            find: {
                summary:
                    "A player who joined the server, online or not, by their key, name, XUID or UUID. A name is matched without regard to case; when several accounts joined under it, the one that joined last answers. `undefined` for a player the server does not know, or one whose last join is older than the server's user cache keeps.",
                parameters: 'player: string',
                returns: 'KnownPlayer | undefined'
            }
        }
    },
    playerStore: {
        kind: 'methods',
        summary:
            'JSON entries the pack keeps about a player, the same in every level and saved with the server. Each pack has its own entries, filed by its header UUID, and a linked account reads and writes those of the account it plays as. The player must be online.',
        methods: {
            get: {
                summary:
                    'The value under the key, as a new frozen copy each read, or `undefined` when the pack keeps none. Throws a `TypeError` for a player who left or a key that is not a non-empty string.',
                parameters: 'player: Player, key: string',
                returns: 'PlayerStoreValue | undefined'
            },
            set: {
                summary:
                    "Keeps the value under the key, replacing what was there. Throws a `TypeError` naming the path to a part of the value JSON cannot carry, and a `RangeError` when the entry, or the pack's entries for the player together, would pass the server's limits; nothing is written then.",
                parameters: 'player: Player, key: string, value: PlayerStoreValue',
                returns: 'void'
            },
            delete: {
                summary: 'Removes the entry under the key. Answers whether there was one.',
                parameters: 'player: Player, key: string',
                returns: 'boolean'
            },
            keys: {
                summary: "The keys of the pack's entries for the player, in no fixed order.",
                parameters: 'player: Player',
                returns: 'readonly string[]'
            }
        }
    },
    text: {
        kind: 'methods',
        summary:
            "Chat in Java Edition's text components, which a player can click and point at. A Java player gets the component whole. A Bedrock player gets its words, translations, nearest colors, bold, italic and obfuscated, and nothing to click, so write a text that reads right without its clicks.",
        methods: {
            send: {
                summary:
                    'Sends a line of chat to one player. Throws a `TypeError` naming the path to a field that is missing, unknown or not one a Java client accepts, such as a link that is not `http` or `https`; nothing is sent then. Does nothing for a player who left.',
                parameters: 'player: Player, component: TextComponent',
                returns: 'void'
            },
            broadcast: {
                summary:
                    "Sends a line of chat to every player in the pack's level, as `world.sendMessage` does. Throws as `send` does.",
                parameters: 'component: TextComponent',
                returns: 'void'
            },
            toBedrock: {
                summary:
                    'The component as a `RawMessage`, for `sendMessage` and the other members of `@minecraft/server` that take one. Translations stay translations. Clicks, hovers, fallbacks, underline and strikethrough are lost, and a hex color becomes the nearest `§` code. Throws as `send` does.',
                parameters: 'component: TextComponent',
                returns: 'RawMessage'
            },
            fromBedrock: {
                summary:
                    'A string with `§` codes or a `RawMessage` as a component. The codes mean what they mean on Bedrock, where a format lasts past a color and `§m` and `§n` are colors. A score or a selector shows nothing.',
                parameters: 'message: string | RawMessage',
                returns: 'TextComponent'
            },
            parse: {
                summary:
                    'Parses a JSON string as a text component and validates it, throwing a `TypeError` naming the path to a field that is missing, unknown or not one a Java client accepts. Nothing is sent.',
                parameters: 'json: string',
                returns: 'TextComponent'
            },
            literal: {
                summary: 'A literal text component from a plain string.',
                parameters: 'content: string',
                returns: 'LiteralText'
            },
            translated: {
                summary: 'A translated text component from a key and its placeholder arguments.',
                parameters: 'key: string, ...args: TextComponent[]',
                returns: 'TranslatedText'
            },
            styled: {
                summary: 'Applies a style to a component and to every part of its `extra`.',
                parameters: 'component: TextComponent, style: Partial<TextStyle>',
                returns: 'TextComponent'
            }
        }
    }
} as const satisfies Readonly<Record<string, MemberDefinition>>;

/** The types the members take and give, by the name the declarations give them. */
export const JSPRISMARINE_TYPES = {
    TextComponent: {
        kind: 'alias',
        summary: 'A text as Java Edition writes one: a bare string, literal text or a translation.',
        type: 'string | LiteralText | TranslatedText'
    },
    TextStyle: {
        kind: 'interface',
        summary: 'How a text looks and what it answers to. The parts in `extra` inherit it.',
        properties: {
            color: {
                type: 'string',
                optional: true,
                summary:
                    'A color name, such as `gold` or `dark_aqua`, or `#rrggbb`. The names are those of the `§0` to `§f` codes.'
            },
            bold: { type: 'boolean', optional: true, summary: 'Whether it is bold.' },
            italic: { type: 'boolean', optional: true, summary: 'Whether it is italic.' },
            underlined: { type: 'boolean', optional: true, summary: 'Whether it is underlined. Java Edition only.' },
            strikethrough: {
                type: 'boolean',
                optional: true,
                summary: 'Whether it is struck through. Java Edition only.'
            },
            obfuscated: { type: 'boolean', optional: true, summary: 'Whether its letters keep changing.' },
            insertion: {
                type: 'string',
                optional: true,
                summary: 'Text a shift-click adds to the chat box. Java Edition only.'
            },
            click_event: { type: 'ClickEvent', optional: true, summary: 'What a click does. Java Edition only.' },
            hover_event: {
                type: 'HoverEvent',
                optional: true,
                summary: 'What pointing at it shows. Java Edition only.'
            }
        }
    },
    LiteralText: {
        kind: 'alias',
        summary: 'Text shown as it is written, then the parts in `extra`.',
        type: 'TextStyle & { readonly text: string; readonly extra?: readonly TextComponent[] }'
    },
    TranslatedText: {
        kind: 'alias',
        summary:
            'Text each client looks up in its own language, filled with the parts in `with`, then the parts in `extra`. A Java client that lacks the key formats `fallback`.',
        type: 'TextStyle & { readonly translate: string; readonly with?: readonly TextComponent[]; readonly fallback?: string; readonly extra?: readonly TextComponent[] }'
    },
    ClickEvent: {
        kind: 'alias',
        summary:
            "What a click does: opens an `http` or `https` page once the player agrees, runs a command as the player with the player's own permissions, puts text in the chat box, or copies text.",
        type: "{ readonly action: 'open_url'; readonly url: string } | { readonly action: 'run_command' | 'suggest_command'; readonly command: string } | { readonly action: 'copy_to_clipboard'; readonly value: string }"
    },
    HoverEvent: {
        kind: 'interface',
        summary: 'What pointing at a text shows.',
        properties: {
            action: { type: "'show_text'", summary: 'Always `show_text`.' },
            value: { type: 'TextComponent', summary: 'The text of the tooltip.' }
        }
    },
    RawMessage: {
        kind: 'interface',
        summary: 'A `RawMessage` as `@minecraft/server` declares it, as far as `text` reads and writes one.',
        properties: {
            rawtext: { type: 'RawMessage[]', optional: true, summary: 'The parts shown one after another.' },
            text: { type: 'string', optional: true, summary: 'Text, whose `§` codes color it.' },
            translate: { type: 'string', optional: true, summary: 'A key each client looks up.' },
            with: {
                type: 'string[] | RawMessage',
                optional: true,
                summary: "What fills the translation's placeholders."
            }
        }
    },
    Player: {
        kind: 'interface',
        summary:
            "A `Player` from `@minecraft/server`. The members take only a real one; this names what they read, so the pack's own `Player` type fits.",
        properties: { id: { type: 'string', summary: "The player's entity id." } }
    },
    BossBarColor: {
        kind: 'union',
        summary: "A boss bar's color.",
        values: ['pink', 'blue', 'red', 'green', 'yellow', 'purple', 'rebeccaPurple', 'white']
    },
    BossBarOptions: {
        kind: 'interface',
        summary: 'What a boss bar shows.',
        properties: {
            text: {
                type: 'string',
                optional: true,
                summary: 'The title above the bar. Empty when a bar is shown without it.'
            },
            progress: {
                type: 'number',
                optional: true,
                summary: 'How full the bar is, from 0 to 1, clamped to that range. Full when a bar is shown without it.'
            },
            color: {
                type: 'BossBarColor',
                optional: true,
                summary: "The bar's color. Pink when a bar is shown without it."
            }
        }
    },
    BossBar: {
        kind: 'interface',
        summary: "A boss bar on one player's screen.",
        properties: {
            player: { type: 'Player', summary: 'The player who sees the bar.' },
            isValid: {
                type: 'boolean',
                summary:
                    "Whether the bar is still there: false once it is hidden, once the player leaves and once the pack's scripts stop."
            }
        },
        methods: {
            update: {
                summary:
                    'Changes what the bar shows. A property the options leave out keeps its value. Does nothing to a bar that is no longer valid.',
                parameters: 'options: BossBarOptions',
                returns: 'void'
            },
            hide: {
                summary: 'Takes the bar off the screen for good. Does nothing to a bar that is no longer valid.',
                parameters: '',
                returns: 'void'
            }
        }
    },
    LevelInfo: {
        kind: 'interface',
        summary: 'One level, as the server knew it when the pack asked.',
        properties: {
            id: { type: 'string', summary: "The level's UUID, which stays the same across restarts and renames." },
            name: { type: 'string', summary: "The level's name." },
            attached: { type: 'boolean', summary: 'Whether the level is attached, so players can be in it.' },
            entry: { type: 'boolean', summary: 'Whether players join the server in this level.' },
            players: {
                type: 'readonly string[]',
                summary: 'The names of the players in the level, empty for a detached one.'
            }
        }
    },
    LevelArrival: {
        kind: 'interface',
        summary: 'How a player came to be in their level, as `levels.arrivalOf` answers it.',
        properties: {
            cause: { type: 'LevelArrivalCause', summary: 'What brought the player into the level.' }
        }
    },
    LevelArrivalCause: {
        kind: 'union',
        summary:
            'What brought a player into their level: `join` when they logged in there, `transfer` when `levels.transfer`, `/world tp`, a detach or a respawn in another level moved them there. It stays `transfer` until they log out, however many moves follow.',
        values: ['join', 'transfer']
    },
    LevelTransferOptions: {
        kind: 'interface',
        summary: 'How `levels.transfer` moves a player.',
        properties: {
            toSpawn: {
                type: 'boolean',
                optional: true,
                summary: "Sends the player to the level's spawn even when they were there before."
            },
            location: {
                type: '{ readonly x: number; readonly y: number; readonly z: number }',
                optional: true,
                summary: "Where the player's feet go, in place of where they last were or the spawn."
            },
            dimension: {
                type: 'string',
                optional: true,
                summary:
                    'The dimension `location` is in, such as `minecraft:nether`. `minecraft:overworld` when left out.'
            },
            rotation: {
                type: '{ readonly x: number; readonly y: number }',
                optional: true,
                summary:
                    'The way the player faces at `location`, pitch as `x` and yaw as `y`. As they faced before when left out.'
            }
        }
    },
    LevelCreateOptions: {
        kind: 'interface',
        summary: 'The world a new level gets.',
        properties: {
            preset: {
                type: 'string',
                optional: true,
                summary: 'The world preset, such as `minecraft:flat`. `minecraft:normal` when left out.'
            },
            seed: {
                type: 'string',
                optional: true,
                summary: 'The world seed, read as `config.json` reads one. A random seed when left out.'
            }
        }
    },
    PlayerStoreValue: {
        kind: 'alias',
        summary:
            'A value `playerStore` keeps: `null`, a boolean, a finite number, a string, or an array or plain object of them.',
        type: 'null | boolean | number | string | readonly PlayerStoreValue[] | { readonly [key: string]: PlayerStoreValue }'
    },
    PlayerEdition: {
        kind: 'union',
        summary: 'The edition of Minecraft a player plays.',
        values: ['bedrock', 'java']
    },
    KnownPlayer: {
        kind: 'interface',
        summary: 'A player who joined the server, as the server last saw them.',
        properties: {
            key: {
                type: 'string',
                summary:
                    "The id that stays the same from one login to the next, the one the server files a player's permissions, operator status and bans under: `xbox:` and the XUID of an Xbox Live account the server verified, `java:` and the profile UUID of a Java Edition account Mojang verified, or `offline:` and the name on an offline-mode server. `/perms`, `/op` and `/deop` take it as a target. Keep a player's own data, such as balances and stats, under it."
            },
            name: { type: 'string', summary: 'The name the player last joined with.' },
            xuid: {
                type: 'string',
                optional: true,
                summary: 'The Xbox Live id, for a Bedrock player the server verified. Absent for any other player.'
            },
            uuid: {
                type: 'string',
                summary:
                    "The player's UUID. A Java Edition account's profile id; on an offline-mode Bedrock server the client draws one per install, so it can change."
            },
            edition: { type: 'PlayerEdition', summary: 'The edition the player joined with.' }
        }
    },
    PlayerIdentity: {
        kind: 'interface',
        summary:
            'An online player: their account, as `KnownPlayer` gives it, and the client and connection they joined with.',
        properties: {
            key: {
                type: 'string',
                summary: 'The id that stays the same from one login to the next, as `KnownPlayer.key`.'
            },
            name: { type: 'string', summary: 'The name the player joined with.' },
            xuid: {
                type: 'string',
                optional: true,
                summary:
                    'The Xbox Live id the login carried. Absent for a Java player and a login without one. On an offline-mode server the client chooses it, so file data under `key` instead.'
            },
            uuid: { type: 'string', summary: "The player's UUID, as `KnownPlayer.uuid`." },
            edition: { type: 'PlayerEdition', summary: "The edition of the player's client." },
            protocolVersion: {
                type: 'number',
                summary: "The network protocol version the client speaks, of the player's edition."
            },
            clientVersion: {
                type: 'string',
                optional: true,
                summary:
                    'The game version the client reported, such as `1.26.50`. Absent when it reported none, as a Java client never does.'
            },
            deviceOs: {
                type: 'string',
                optional: true,
                summary:
                    "The client's operating system as the Bedrock login names it, such as `WIN32`, `GOOGLE` or `IOS`. Absent for a Java player and a simulated one. `ClientSystemInfo.platformType` of `@minecraft/server` gives the coarser platform."
            },
            address: { type: 'string', summary: 'The IP address the client connected from.' },
            port: { type: 'number', summary: 'The port the client connected from.' }
        }
    },
    GameRuleIntegerOptions: {
        kind: 'interface',
        summary: 'Bounds for an integer custom gamerule. A write is clamped to the bounds that are given.',
        properties: {
            min: { type: 'number', optional: true, summary: 'The smallest value the rule may have.' },
            max: { type: 'number', optional: true, summary: 'The largest value the rule may have.' }
        }
    },
    ServerListOptions: {
        kind: 'interface',
        summary: 'What `serverList.update` changes. A property left out keeps its value.',
        properties: {
            motd: {
                type: 'string | ServerListRotation',
                optional: true,
                summary: 'The MOTD, without a `;`, or several that take turns as a client refreshes its list.'
            },
            levelName: { type: 'string', optional: true, summary: 'The second name, without a `;`.' },
            onlinePlayers: {
                type: 'number',
                optional: true,
                summary: 'The online count to show, a whole number from -2147483648 to 2147483647.'
            },
            maxPlayers: {
                type: 'number',
                optional: true,
                summary: 'The player limit to show, a whole number from -2147483648 to 2147483647.'
            },
            icon: {
                type: 'string | Uint8Array | null',
                optional: true,
                summary:
                    'The icon to show: a 64 by 64 PNG of at most 20000 bytes as a `data:image/png;base64,` URL, or the picture itself as 16384 bytes, 64 rows of 64 pixels from the top left with a byte each of red, green, blue and alpha. `null` shows none.'
            }
        }
    },
    ServerListRotation: {
        kind: 'interface',
        summary:
            'MOTDs that take turns: each time a client asks for the server list entry, it gets another one. The server remembers the place of a limited number of clients by IP address, and the client that asked longest ago loses its place first.',
        properties: {
            motds: { type: 'readonly string[]', summary: 'The MOTDs, at least one, each without a `;`.' },
            order: {
                type: 'ServerListOrder',
                optional: true,
                summary: 'Which MOTD a client gets next. `in-order` when left out.'
            }
        }
    },
    ServerListOrder: {
        kind: 'union',
        summary:
            'Which MOTD of a rotation a client gets next: `in-order` the one after its last, `random` any but its last.',
        values: ['in-order', 'random']
    },
    AddonConfigEvents: {
        kind: 'interface',
        summary: "Events about the pack's config file.",
        properties: {
            change: {
                type: 'AddonConfigChangeSignal',
                summary:
                    "Fires on the first flush after the server's watch reports the settled change to the file, by an editor or by `config.write`. The watch waits for a burst of writes to settle, so one save gives one event."
            }
        }
    },
    AddonConfigChangeSignal: {
        kind: 'interface',
        summary: 'Subscribes to changes of the config file, as a `@minecraft/server` signal does.',
        properties: {},
        methods: {
            subscribe: {
                summary:
                    'Calls the callback after each change, with the new value. Gives the callback back, for `unsubscribe`.',
                parameters: 'callback: (event: AddonConfigChangeEvent) => void',
                returns: '(event: AddonConfigChangeEvent) => void'
            },
            unsubscribe: {
                summary: 'Stops calling a callback `subscribe` took.',
                parameters: 'callback: (event: AddonConfigChangeEvent) => void',
                returns: 'void'
            }
        }
    },
    AddonConfigChangeEvent: {
        kind: 'interface',
        summary: 'A change of the config file.',
        properties: {
            value: {
                type: 'unknown',
                summary:
                    'The parsed JSON of the file after the change, frozen, or `undefined` when the file is gone. A file that fails to parse gives the last value.'
            }
        }
    },
    PermissionsAfterEvents: {
        kind: 'interface',
        summary: 'The events the permission files raise, after the fact.',
        properties: {
            permissionsChange: {
                type: 'PermissionsChangeSignal',
                summary:
                    'Fires after any write to the permission files, whoever made it, and after the files are read again on `/reload` or a change on disk.'
            }
        }
    },
    PermissionsChangeSignal: {
        kind: 'interface',
        summary: 'Where a pack subscribes to permission changes.',
        properties: {},
        methods: {
            subscribe: {
                summary:
                    "Calls `callback` after each change, with the player and the group it touched, and returns the callback. A pack's subscriptions end when its scripts stop.",
                parameters: 'callback: (event: PermissionsChangeEvent) => void',
                returns: '(event: PermissionsChangeEvent) => void'
            },
            unsubscribe: {
                summary: 'Stops calling a callback `subscribe` returned.',
                parameters: 'callback: (event: PermissionsChangeEvent) => void',
                returns: 'void'
            }
        }
    },
    PermissionsChangeEvent: {
        kind: 'interface',
        summary: 'What a permission change touched.',
        properties: {
            target: {
                type: 'PermissionsChangeTarget',
                optional: true,
                summary:
                    'The group or the user the write touched. Absent after the files were read again on `/reload` or a change on disk, which may have changed anything.'
            }
        }
    },
    PermissionsChangeTarget: {
        kind: 'alias',
        summary:
            'The group a group write touched, by name, or the user a user write touched, by the name their record shows, with their `Player` while they are online.',
        type: '{ readonly group: string } | { readonly name: string; readonly player?: Player }'
    },
    EventPriority: {
        kind: 'union',
        summary:
            'When a before-event callback runs among the others of its signal, earliest first. `normal` until a pack sets another.',
        values: ['lowest', 'low', 'normal', 'high', 'highest', 'monitor']
    },
    BeforeEventSignal: {
        kind: 'interface',
        summary:
            "A before-event signal of `@minecraft/server`, such as `world.beforeEvents.chatSend`. This names what the module reads, so the pack's own signal types fit.",
        properties: {},
        methods: {
            subscribe: {
                summary:
                    "Adds a callback, as the signal of `@minecraft/server` does. Typed to take any signal's callback.",
                parameters: 'callback: never',
                returns: 'unknown'
            }
        }
    }
} as const satisfies Readonly<Record<string, TypeDefinition>>;

/**
 * The members of `@jsprismarine/placeholders`, by export name: the registry every pack shares.
 * Tokens such as `{player:ping}` that any pack can provide and any pack can render; a namespace
 * belongs to the pack that registered it and goes when the pack's scripts stop, as on `/reload`.
 * A host module's exports are copied when the module links, so `namespaces` is a function rather
 * than a getter.
 */
export const JSPRISMARINE_PLACEHOLDERS = {
    register: {
        kind: 'function',
        summary:
            'Registers a namespace. Throws a `TypeError` for a namespace or key that is not lowercase letters, digits and underscores starting with a letter, or for a provider with no keys, and an `Error` for a namespace that is registered already.',
        parameters: 'namespace: string, provider: PlaceholderProvider',
        returns: 'PlaceholderRegistration'
    },
    resolve: {
        kind: 'function',
        summary:
            "Replaces each `{namespace:key}` in the text with its value, for the player when one is given. A token nobody provides, or whose provider gives `undefined` or throws, stays as written, and so does any other text between braces. The watchdog's errors are the exception: a resolver that runs out of the budget ends the render.",
        parameters: 'text: string, player?: Player',
        returns: 'string'
    },
    namespaces: {
        kind: 'function',
        summary: 'Every registered namespace with its keys, oldest first, as a new frozen list each call.',
        parameters: '',
        returns: 'readonly PlaceholderNamespace[]'
    },
    parse: {
        kind: 'function',
        summary:
            'Parses the shorthand `{player:name} &7{player:ping}ms` into a template: each token a `placeholder` node, the rest `text` nodes, and `&` before a format code `§`.',
        parameters: 'shorthand: string',
        returns: 'Template'
    },
    render: {
        kind: 'function',
        summary:
            'Renders a template, or a shorthand string, for the player when one is given: the text, and the tick an animation in it next changes the text. Throws a `TypeError` for a node the renderer does not know or a condition that does not parse.',
        parameters: 'template: Template | string, player?: Player',
        returns: 'RenderedTemplate'
    }
} as const satisfies Readonly<Record<string, MemberDefinition>>;

/**
 * The types `@jsprismarine/placeholders` takes and gives. `Player` is `@jsprismarine/server`'s
 * compatibility type, what the members read of a player they are given; `MinecraftPlayer` is
 * `@minecraft/server`'s, what a provider gets, since the runtime hands it the pack's own object.
 */
export const JSPRISMARINE_PLACEHOLDER_TYPES = {
    PlaceholderProvider: {
        kind: 'interface',
        summary: 'What a pack registers for a namespace: the keys it answers, and the function that answers them.',
        properties: {
            keys: {
                type: 'readonly string[]',
                summary:
                    'The keys the provider answers, each lowercase letters, digits and underscores starting with a letter. A token with another key stays as written.'
            }
        },
        methods: {
            resolve: {
                summary:
                    "The value of one key, for the player when the text is rendered for one: the pack's own `Player` of `@minecraft/server`, with every member it has. A number renders through `String()`. `undefined` leaves the token as written, and so does a throw, which the content log reports once per namespace. It runs inside the budget of the script that renders, and the watchdog's errors end the render rather than leaving the token.",
                parameters: 'key: string, player?: MinecraftPlayer',
                returns: 'string | number | undefined'
            }
        }
    },
    PlaceholderRegistration: {
        kind: 'interface',
        summary: 'A namespace a pack registered.',
        properties: {},
        methods: {
            unregister: {
                summary:
                    "Takes the namespace out of the registry, so its tokens stay as written. A pack's namespaces go on their own when its scripts stop.",
                parameters: '',
                returns: 'void'
            }
        }
    },
    PlaceholderNamespace: {
        kind: 'interface',
        summary: 'One registered namespace.',
        properties: {
            namespace: { type: 'string', summary: 'Its name, the part of a token before the colon.' },
            keys: { type: 'readonly string[]', summary: 'The keys its provider answers.' }
        }
    },
    Template: {
        kind: 'interface',
        summary:
            "A template: a tree in the shape of Bedrock's rawtext, the format `/tellraw` takes, with a few more node kinds. `placeholders.parse` makes one from shorthand, and a file or a script can hold one.",
        properties: { rawtext: { type: 'readonly TemplateNode[]', summary: 'The nodes, rendered in order.' } }
    },
    TemplateNode: {
        kind: 'alias',
        summary:
            "One node of a template: a `text`; a `placeholder` named `namespace:key`; an `if` with a condition over placeholders and literals (`==`, `!=`, `<`, `<=`, `>`, `>=`, `contains`, `startsWith`, joined by `&&` and `||`, with parentheses; two sides that both parse as numbers compare as numbers) and its `then` and `else` nodes; an `animate` with `frames` and an `interval` in ticks; a `gradient` with `#rrggbb` colors over its `rawtext`, each character in the nearest `§` color; and rawtext's `translate`, which renders as its key, `score`, which reads the scoreboard, and `selector`, which reads as the names of the entities the server's selector grammar matches, so `@a[tag=vip]` works. A bare string is a `text` node.",
        type: [
            '',
            '        | { readonly text: string }',
            '        | { readonly placeholder: string }',
            '        | { readonly if: string; readonly then: readonly TemplateNode[]; readonly else?: readonly TemplateNode[] }',
            '        | { readonly animate: { readonly interval: number; readonly frames: readonly (readonly TemplateNode[])[] } }',
            '        | { readonly gradient: { readonly colors: readonly string[]; readonly rawtext: readonly TemplateNode[] } }',
            '        | { readonly translate: string; readonly with?: readonly string[] | Template }',
            '        | { readonly score: { readonly name: string; readonly objective: string } }',
            '        | { readonly selector: string }',
            '        | string'
        ].join('\n')
    },
    RenderedTemplate: {
        kind: 'interface',
        summary: 'What `placeholders.render` gave.',
        properties: {
            text: { type: 'string', summary: 'The rendered text.' },
            nextChangeTick: {
                type: 'number',
                optional: true,
                summary:
                    'The tick at which an animation in the template next changes the text, so a consumer that refreshes on an interval renders again then. Absent when the template holds no animation with more than one frame.'
            }
        }
    }
} as const satisfies Readonly<Record<string, TypeDefinition>>;

/**
 * The members of `@jsprismarine/services`, by export name: the registry where a pack provides a
 * service and other packs call it in the same tick
 * ([ADR 0032](../../../../docs/adr/0032-packs-call-each-other-through-a-service-registry.md)).
 */
export const JSPRISMARINE_SERVICES = {
    provide: {
        kind: 'function',
        summary:
            "Provides a service under an id such as `economy:bank`. A later pack in the world's pack order that provides the same id replaces it whole, and the pack's patches below that pack stop applying. Throws a `TypeError` for an id that is not `namespace:name`, a version that is not `MAJOR.MINOR.PATCH`, a service without methods, or data that is not plain data, and an `Error` for an id the pack provides already.",
        parameters: 'id: string, service: ServiceDefinition',
        returns: 'ServiceRegistration'
    },
    patch: {
        kind: 'function',
        summary:
            "Patches the service an id resolves to, when its version is in the patch's range and the pack comes after its provider in the world's pack order: the patch's methods replace the service's own of the same name, and its data merges into the service's data as a JSON merge patch. A patch outside its range does nothing, and the content log reports it once. A pack's patch applies to its own provider too, whichever it registers first. Throws a `TypeError` for an id that is not `namespace:name`, a range that does not parse, a patch with neither methods nor data, or data that is not plain data, and an `Error` for an id the pack patches already.",
        parameters: 'id: string, patch: ServicePatch',
        returns: 'ServiceRegistration'
    },
    get: {
        kind: 'function',
        summary:
            'The service an id resolves to, when its version is in the range, any version when no range is given. Throws an `Error` when no pack provides the service, or when its version is outside the range, naming the version found, and a `TypeError` for an id or range that does not parse. The service is checked again each time it is used, since its provider can change.',
        parameters: 'id: string, range?: string',
        returns: 'Service'
    },
    list: {
        kind: 'function',
        summary:
            'Every service provided, by id, as each resolves now: its version, the pack that provides it, its methods and the packs whose patches apply. A new frozen list each call.',
        parameters: '',
        returns: 'readonly ServiceInfo[]'
    }
} as const satisfies Readonly<Record<string, MemberDefinition>>;

/** The types `@jsprismarine/services` takes and gives. */
export const JSPRISMARINE_SERVICE_TYPES = {
    ServiceMethod: {
        kind: 'alias',
        summary:
            "A method a pack provides. It runs in the providing pack, with `this` undefined, inside the caller's watchdog budget. Its arguments are copies of plain data, and a function the caller passed arrives as a callback into the caller's pack. It returns plain data or nothing.",
        // A method's parameters are the provider's to declare; `any` lets a typed function fit.
        type: '(...args: any[]) => unknown'
    },
    ServiceDefinition: {
        kind: 'interface',
        summary: 'What a pack provides.',
        properties: {
            version: {
                type: 'string',
                summary:
                    "The service's version, `MAJOR.MINOR.PATCH`, which consumers ask for with a range. Raise the major version when a change breaks its callers."
            },
            methods: {
                type: 'Readonly<Record<string, ServiceMethod>>',
                summary: 'The methods other packs call by name. At least one.'
            },
            data: {
                type: 'unknown',
                optional: true,
                summary:
                    'Plain data the service offers, such as defaults a patch can tune: strings, finite numbers, booleans, `null`, arrays and plain objects. Copied when the service is provided.'
            }
        }
    },
    ServicePatch: {
        kind: 'interface',
        summary: 'What a pack changes of a service another pack provides.',
        properties: {
            version: {
                type: 'string',
                summary:
                    'The range of service versions the patch was written for, such as `^1.2`. Against another version it does nothing.'
            },
            methods: {
                type: 'Readonly<Record<string, ServiceMethod>>',
                optional: true,
                summary: "Methods that replace the service's own of the same name, or add to them."
            },
            data: {
                type: 'unknown',
                optional: true,
                summary:
                    "A JSON merge patch over the service's data: an object merges key by key, `null` removes a key, and any other value replaces what was there."
            }
        }
    },
    ServiceRegistration: {
        kind: 'interface',
        summary: 'A service or patch a pack registered.',
        properties: {},
        methods: {
            unregister: {
                summary:
                    "Ends the registration. When it was the provider the id resolved to, the next provider down the world's pack order takes over, if any pack still provides the id; a patch stops applying. A pack's registrations end on their own when its scripts stop.",
                parameters: '',
                returns: 'void'
            }
        }
    },
    Service: {
        kind: 'interface',
        summary:
            'A service as a consumer holds it: the id and the range it was asked for. `version`, `pack`, `data` and `call` resolve the id again each use and throw as `get` does when the service is gone or out of range; `id` stays readable.',
        properties: {
            id: { type: 'string', summary: 'The id it was asked for.' },
            version: { type: 'string', summary: 'The version its provider gives now.' },
            pack: { type: 'string', summary: 'The name of the pack that provides it now.' },
            data: {
                type: 'unknown',
                summary: "The provider's data with every patch's merged in, as a new frozen copy each read."
            }
        },
        methods: {
            call: {
                summary:
                    "Calls a method in the pack that gave it, the provider or a patch, and returns what it returned, copied. Each argument is plain data, and a function crosses as a callback the provider can call until this pack's scripts stop. Throws an `Error` for a method the service lacks and when the method throws, naming the error, and a `TypeError` for an argument or result that is not plain data.",
                parameters: 'method: string, ...args: unknown[]',
                returns: 'unknown'
            }
        }
    },
    ServiceInfo: {
        kind: 'interface',
        summary: 'One service as `list` shows it.',
        properties: {
            id: { type: 'string', summary: 'Its id.' },
            version: { type: 'string', summary: 'Its version.' },
            pack: { type: 'string', summary: 'The name of the pack that provides it.' },
            methods: { type: 'readonly string[]', summary: 'Its methods, patched ones included.' },
            patches: {
                type: 'readonly string[]',
                summary: 'The names of the packs whose patches apply, in the order they apply.'
            }
        }
    }
} as const satisfies Readonly<Record<string, TypeDefinition>>;

/** A boss bar color as a script names it. */
export type JsprismarineBossBarColor = (typeof JSPRISMARINE_TYPES)['BossBarColor']['values'][number];

/** Which MOTD of a rotation a client gets next, as `serverList.update` names it. */
export type JsprismarineServerListOrder = (typeof JSPRISMARINE_TYPES)['ServerListOrder']['values'][number];

/** What brought a player into their level, as a script names it. */
export type JsprismarineLevelArrivalCause = (typeof JSPRISMARINE_TYPES)['LevelArrivalCause']['values'][number];

/** The edition of Minecraft a player plays, as a script names it. */
export type JsprismarinePlayerEdition = (typeof JSPRISMARINE_TYPES)['PlayerEdition']['values'][number];

/** The properties the `jsprismarine` member of `@jsprismarine/server` declares. */
export type ServerProperties = (typeof JSPRISMARINE_SERVER)['jsprismarine']['properties'];

/**
 * What the embedder tells `@jsprismarine/server` about the server: every property of
 * `jsprismarine` without a fixed value, typed as the module declares it.
 */
export type JsprismarineServerInfo = {
    readonly [
        Key in keyof ServerProperties as ServerProperties[Key] extends { readonly value: string } ? never : Key
    ]: ServerProperties[Key]['type'] extends 'number' ? number : string;
};

/** The members that reach the running server. */
type LiveMember = {
    [Name in keyof typeof JSPRISMARINE_SERVER]: (typeof JSPRISMARINE_SERVER)[Name]['kind'] extends 'values'
        ? never
        : Name;
}[keyof typeof JSPRISMARINE_SERVER];

/** The functions the namespace's live members call, which the embedder makes in the pack's context. */
export const JSPRISMARINE_HOST_FUNCTIONS = [
    'read',
    'ping',
    'showBar',
    'updateBar',
    'hideBar',
    'barValid',
    'setListName',
    'resetListName',
    'serverListStatus',
    'serverListIcon',
    'updateServerList',
    'resetServerList',
    'pinServerListMotd',
    'unpinServerListMotd',
    'readConfig',
    'writeConfig',
    'onConfigChange',
    'offConfigChange',
    'setConfigEventMaker',
    'hasPermission',
    'groupsOf',
    'primaryGroupOf',
    'metaOf',
    'grant',
    'revoke',
    'grantToGroup',
    'revokeFromGroup',
    'addToGroup',
    'removeFromGroup',
    'onPermissionsChange',
    'levels',
    'currentLevel',
    'levelOf',
    'arrivalOf',
    'sharedLevelParts',
    'transferPlayer',
    'createLevel',
    'attachLevel',
    'detachLevel',
    'deleteLevel',
    'setEventPriority',
    'playerIdentity',
    'setInventoryLocked',
    'findPlayer',
    'storeGet',
    'storeSet',
    'storeDelete',
    'storeKeys',
    'sendText',
    'broadcastText',
    'textToBedrock',
    'textFromBedrock',
    'textParse',
    'registerBooleanGameRule',
    'registerIntegerGameRule',
    'getCustomGameRule',
    'setCustomGameRule',
    'isCustomGameRuleRegistered'
] as const;

/**
 * Whether each host function only reads, or changes the server, and for a change the member a
 * script calls. A change throws in restricted execution, as a Script API write does in a
 * before-event or a custom command ([ADR 0013](../../../../docs/adr/0013-vetoable-actions-are-staged.md)).
 * Subscribing and unsubscribing count as reads, as `subscribe` does in the Script API.
 */
export const JSPRISMARINE_HOST_ACCESS: Readonly<
    Record<(typeof JSPRISMARINE_HOST_FUNCTIONS)[number], 'read' | { readonly writes: string }>
> = {
    read: 'read',
    ping: 'read',
    showBar: { writes: 'bossBars.show' },
    updateBar: { writes: 'BossBar.update' },
    hideBar: { writes: 'BossBar.hide' },
    barValid: 'read',
    setListName: { writes: 'playerList.setDisplayName' },
    resetListName: { writes: 'playerList.reset' },
    serverListStatus: 'read',
    serverListIcon: 'read',
    updateServerList: { writes: 'serverList.update' },
    resetServerList: { writes: 'serverList.reset' },
    pinServerListMotd: { writes: 'serverList.pinMotd' },
    unpinServerListMotd: { writes: 'serverList.unpinMotd' },
    readConfig: 'read',
    writeConfig: { writes: 'config.write' },
    onConfigChange: 'read',
    offConfigChange: 'read',
    setConfigEventMaker: 'read',
    hasPermission: 'read',
    groupsOf: 'read',
    primaryGroupOf: 'read',
    metaOf: 'read',
    grant: { writes: 'permissions.grant' },
    revoke: { writes: 'permissions.revoke' },
    grantToGroup: { writes: 'permissions.grantToGroup' },
    revokeFromGroup: { writes: 'permissions.revokeFromGroup' },
    addToGroup: { writes: 'permissions.addToGroup' },
    removeFromGroup: { writes: 'permissions.removeFromGroup' },
    onPermissionsChange: 'read',
    levels: 'read',
    currentLevel: 'read',
    levelOf: 'read',
    arrivalOf: 'read',
    sharedLevelParts: 'read',
    transferPlayer: { writes: 'levels.transfer' },
    createLevel: { writes: 'levels.create' },
    attachLevel: { writes: 'levels.attach' },
    detachLevel: { writes: 'levels.detach' },
    deleteLevel: { writes: 'levels.delete' },
    setEventPriority: 'read',
    playerIdentity: 'read',
    setInventoryLocked: { writes: 'players.setInventoryLocked' },
    findPlayer: 'read',
    storeGet: 'read',
    storeSet: { writes: 'playerStore.set' },
    storeDelete: { writes: 'playerStore.delete' },
    storeKeys: 'read',
    sendText: { writes: 'text.send' },
    broadcastText: { writes: 'text.broadcast' },
    textToBedrock: 'read',
    textFromBedrock: 'read',
    textParse: 'read',
    registerBooleanGameRule: { writes: 'gameRules.registerBoolean' },
    registerIntegerGameRule: { writes: 'gameRules.registerInteger' },
    getCustomGameRule: 'read',
    setCustomGameRule: { writes: 'gameRules.set' },
    isCustomGameRuleRegistered: 'read'
};

/**
 * The functions `@jsprismarine/placeholders` calls, which the embedder makes in the pack's
 * context: `host.namespaces()` answers the registered namespaces as JSON, `host.parseTemplate` and
 * `host.renderTemplate` take and give templates as JSON, and the others are named for what they
 * do.
 */
export const JSPRISMARINE_PLACEHOLDERS_HOST_FUNCTIONS = [
    'register',
    'unregister',
    'resolve',
    'namespaces',
    'parseTemplate',
    'renderTemplate'
] as const;

/**
 * The functions `@jsprismarine/services` calls, which the embedder makes in the pack's context.
 * Plain data crosses as JSON text. `host.bind(run, callback, encode)` keeps the module's three entry
 * points: `run(method, json, token)` runs a provided method with arguments a consumer encoded,
 * `callback(index, json)` runs a function the pack passed in a call, and `encode(value)` turns
 * what either returned into JSON. Encoding is a call of its own, so a result that is not plain
 * data is told apart from a method that throws. `host.callback(token, index,
 * json)` reaches another pack's callback, `host.refuse(where, problem)` throws for a value that is
 * not plain data, `host.describe` and `host.list` answer as JSON, and the others are named for
 * what they do.
 */
export const JSPRISMARINE_SERVICES_HOST_FUNCTIONS = [
    'bind',
    'provide',
    'patch',
    'unregister',
    'check',
    'describe',
    'call',
    'callback',
    'list',
    'refuse'
] as const;

/**
 * The host functions a server gives only when it keeps config files for the packs, and the
 * member that needs them: without the first, the module leaves the member out.
 */
export const JSPRISMARINE_CONFIG_FUNCTIONS = [
    'readConfig',
    'writeConfig',
    'onConfigChange',
    'offConfigChange',
    'setConfigEventMaker'
] as const;

/** The bytes of a server icon's 64 by 64 RGBA pixels, which a pack passes `serverList.update`. */
export const SERVER_ICON_PIXEL_BYTES = 64 * 64 * 4;

/**
 * The script of each member that calls the host, as an expression over `host` and `freeze`:
 * `host.read(name, index)` answers a property of `performance`, one entry of a list at a time,
 * `host.groupsOf(player)` answers a player's groups as JSON, `host.onPermissionsChange(dispatch)` keeps
 * the function the host calls with each change's group, or user name and player, and the others are
 * named for what they do.
 */
const CALLABLE_SOURCES: Readonly<Record<Exclude<LiveMember, 'performance'>, string>> = {
    getPing: 'freeze((player) => host.ping(player))',
    bossBars: [
        '(() => {',
        '    const bar = (id, player) => freeze({',
        '        get player() { return player; },',
        '        get isValid() { return host.barValid(id); },',
        '        update(options) { host.updateBar(id, options); },',
        '        hide() { host.hideBar(id); }',
        '    });',
        '    return freeze({ show: (player, options) => bar(host.showBar(player, options), player) });',
        '})()'
    ].join('\n'),
    playerList: [
        'freeze({',
        '    setDisplayName: (player, name) => host.setListName(player, name),',
        '    reset: (player) => host.resetListName(player)',
        '})'
    ].join('\n'),
    serverList: [
        '(() => {',
        '    const status = () => parse(host.serverListStatus());',
        '    const isView = ArrayBuffer.isView;',
        '    const DIGITS = "0123456789abcdef";',
        '    // Bytes cross to the host as hexadecimal text. A picture of another size crosses as none.',
        '    const hex = (bytes) => {',
        `        if (bytes.length !== ${SERVER_ICON_PIXEL_BYTES}) return "";`,
        '        let text = "";',
        '        for (let index = 0; index < bytes.length; index++) text += DIGITS[(bytes[index] >> 4) & 15] + DIGITS[bytes[index] & 15];',
        '        return text;',
        '    };',
        '    const pixelsOf = (icon) => (isView(icon) && icon.BYTES_PER_ELEMENT === 1 ? hex(icon) : undefined);',
        '    return freeze({',
        '        get motd() { return status().motd; },',
        '        get levelName() { return status().levelName; },',
        '        get onlinePlayers() { return status().onlinePlayers; },',
        '        get maxPlayers() { return status().maxPlayers; },',
        '        get icon() { return host.serverListIcon(); },',
        '        update(options) {',
        '            // Read once: a getter may give another value the next time.',
        '            const icon = typeof options === "object" && options !== null ? options.icon : undefined;',
        '            host.updateServerList(options, icon, pixelsOf(icon));',
        '        },',
        '        get pinnedMotd() { return status().pinnedMotd; },',
        '        reset() { host.resetServerList(); },',
        '        pinMotd(motd) { host.pinServerListMotd(motd); },',
        '        unpinMotd() { host.unpinServerListMotd(); }',
        '    });',
        '})()'
    ].join('\n'),
    config: [
        '(() => {',
        '    const change = freeze({',
        '        subscribe(callback) { host.onConfigChange(callback); return callback; },',
        '        unsubscribe(callback) { host.offConfigChange(callback); }',
        '    });',
        '    // The event is made here, with the intrinsics this module captured, not with whatever the',
        '    // pack has put on its globals since.',
        '    host.setConfigEventMaker((json) => freeze({ value: json === undefined ? undefined : deepFreeze(parse(json)) }));',
        '    return freeze({',
        '        get value() { const json = host.readConfig(); return json === undefined ? undefined : deepFreeze(parse(json)); },',
        '        write(value) { host.writeConfig(stringify(value)); },',
        '        afterEvents: freeze({ change })',
        '    });',
        '})()'
    ].join('\n'),
    permissions: [
        '(() => {',
        '    const subscribers = new Set();',
        '    host.onPermissionsChange((group, name, player) => {',
        '        const target =',
        '            group !== undefined ? freeze({ group }) : name !== undefined ? freeze({ name, player }) : undefined;',
        '        const event = freeze(target === undefined ? {} : { target });',
        '        let failed = false;',
        '        let thrown;',
        '        for (const callback of [...subscribers]) {',
        '            try { callback(event); } catch (error) { if (!failed) { failed = true; thrown = error; } }',
        '        }',
        '        if (failed) throw thrown;',
        '    });',
        '    const permissionsChange = freeze({',
        '        subscribe(callback) { subscribers.add(callback); return callback; },',
        '        unsubscribe(callback) { subscribers.delete(callback); }',
        '    });',
        '    return freeze({',
        '        has: (player, node) => host.hasPermission(player, node),',
        '        groupsOf: (player) => freeze(parse(host.groupsOf(player))),',
        '        primaryGroupOf: (player) => host.primaryGroupOf(player),',
        '        metaOf: (player, key) => host.metaOf(player, key),',
        '        grant: (player, node, expires) => host.grant(player, node, expires),',
        '        revoke: (player, node) => host.revoke(player, node),',
        '        grantToGroup: (group, node, expires) => host.grantToGroup(group, node, expires),',
        '        revokeFromGroup: (group, node) => host.revokeFromGroup(group, node),',
        '        addToGroup: (player, group, expires) => host.addToGroup(player, group, expires),',
        '        removeFromGroup: (player, group) => host.removeFromGroup(player, group),',
        '        afterEvents: freeze({ permissionsChange })',
        '    });',
        '})()'
    ].join('\n'),
    levels: [
        '(() => {',
        '    const info = (json) => (json === undefined ? undefined : deepFreeze(parse(json)));',
        '    // The host settles the promise on a later flush, with an error message or a value as JSON.',
        '    const pending = (start) =>',
        '        new NewPromise((resolve, reject) =>',
        '            start((error, json) => (error === undefined ? resolve(info(json)) : reject(new NewError(error))))',
        '        );',
        '    // Where the options send the player, as JSON, or undefined when they name no place.',
        '    const placeOf = (options) => {',
        '        if (options === undefined) return undefined;',
        '        const { location, dimension, rotation } = options;',
        '        if (location === undefined) return undefined;',
        '        const { x, y, z } = location;',
        '        return stringify({ location: { x, y, z }, dimension: dimension === undefined || typeof dimension === "string" ? dimension : null, rotation: rotation === undefined ? undefined : { x: rotation.x, y: rotation.y } });',
        '    };',
        '    return freeze({',
        '        get current() { return info(host.currentLevel()); },',
        '        list: () => info(host.levels()),',
        '        levelOf: (player) => info(host.levelOf(player)),',
        '        arrivalOf: (player) => freeze({ cause: host.arrivalOf(player) }),',
        '        sharedParts: (level, other) => info(host.sharedLevelParts(level, other)),',
        '        transfer: (player, level, options) =>',
        '            pending((settle) => host.transferPlayer(player, level, options === undefined ? undefined : options.toSpawn, placeOf(options), settle)),',
        '        create: (name, options) =>',
        '            pending((settle) =>',
        '                host.createLevel(name, options === undefined ? undefined : options.preset, options === undefined ? undefined : options.seed, settle)',
        '            ),',
        '        attach: (level) => pending((settle) => host.attachLevel(level, settle)),',
        '        detach: (level) => pending((settle) => host.detachLevel(level, settle)),',
        '        delete: (level) => pending((settle) => host.deleteLevel(level, settle))',
        '    });',
        '})()'
    ].join('\n'),
    events: 'freeze({ setPriority: (signal, callback, priority) => host.setEventPriority(signal, callback, priority) })',
    players: [
        '(() => {',
        '    const info = (json) => (json === undefined ? undefined : freeze(parse(json)));',
        '    return freeze({',
        '        identity: (player) => info(host.playerIdentity(player)),',
        '        setInventoryLocked: (player, locked) => host.setInventoryLocked(player, locked),',
        '        find: (player) => info(host.findPlayer(player))',
        '    });',
        '})()'
    ].join('\n'),
    playerStore: [
        '(() => {',
        '    const isArray = Array.isArray;',
        '    const keysOf = Object.keys;',
        '    const prototypeOf = Object.getPrototypeOf;',
        '    const ObjectPrototype = Object.prototype;',
        '    const ArrayPrototype = Array.prototype;',
        '    const finite = Number.isFinite;',
        '    const define = Object.defineProperty;',
        '    // A copy of the value made of plain data, read once, so what is stored is what was checked:',
        '    // { copy }, or { bad } with the path to the first part JSON cannot carry. `open` holds the',
        '    // objects being copied, so a cycle is found rather than walked forever.',
        '    const copy = (value, path, open) => {',
        '        if (value === null || typeof value === "string" || typeof value === "boolean") return { copy: value };',
        '        if (typeof value === "number") return finite(value) ? { copy: value } : { bad: path };',
        '        if (typeof value !== "object" || open.includes(value)) return { bad: path };',
        '        const list = isArray(value);',
        '        if (prototypeOf(value) !== (list ? ArrayPrototype : ObjectPrototype)) return { bad: path };',
        '        open.push(value);',
        '        const result = list ? [] : {};',
        '        // An array is read by index, so a hole is an undefined the copy refuses.',
        '        const keys = list ? [] : keysOf(value);',
        '        if (list) for (let index = 0; index < value.length; index++) keys[index] = String(index);',
        '        for (let index = 0; index < keys.length; index++) {',
        '            const key = keys[index];',
        '            const item = copy(value[key], list ? path + "[" + key + "]" : path + "." + key, open);',
        '            if (item.bad !== undefined) return item;',
        '            // Defined rather than assigned, so a key such as `__proto__` is kept as data.',
        '            define(result, key, { value: item.copy, enumerable: true, writable: true, configurable: true });',
        '        }',
        '        open.pop();',
        '        return { copy: result };',
        '    };',
        '    return freeze({',
        '        get(player, key) { const json = host.storeGet(player, key); return json === undefined ? undefined : deepFreeze(parse(json)); },',
        '        set(player, key, value) {',
        '            const checked = copy(value, "value", []);',
        '            host.storeSet(player, key, checked.bad === undefined ? stringify(checked.copy) : undefined, checked.bad);',
        '        },',
        '        delete: (player, key) => host.storeDelete(player, key),',
        '        keys: (player) => freeze(parse(host.storeKeys(player)))',
        '    });',
        '})()'
    ].join('\n'),
    text: [
        '(() => {',
        // A function or symbol would vanish in JSON, hiding the bad field from the host's validation.
        '    const encode = (value) => stringify(value, (_key, item) => typeof item === "function" || typeof item === "symbol" || typeof item === "bigint" ? null : item);',
        '    const literal = (content) => ({ text: content });',
        '    const translated = (key, ...args) => args.length === 0 ? { translate: key } : { translate: key, with: args };',
        '    const styled = (component, style) => {',
        '        const value = typeof component === "string" ? { text: component } : component;',
        '        const next = { ...value, ...style };',
        '        if (value.extra !== undefined) next.extra = value.extra.map((part) => styled(part, style));',
        '        return next;',
        '    };',
        '    return freeze({',
        '        send: (player, component) => host.sendText(player, encode(component)),',
        '        broadcast: (component) => host.broadcastText(encode(component)),',
        '        toBedrock: (component) => deepFreeze(parse(host.textToBedrock(encode(component)))),',
        '        fromBedrock: (message) => deepFreeze(parse(host.textFromBedrock(encode(message)))),',
        '        parse: (json) => deepFreeze(parse(host.textParse(json))),',
        '        literal,',
        '        translated,',
        '        styled',
        '    });',
        '})()'
    ].join('\n'),
    gameRules: [
        'freeze({',
        '    registerBoolean: (name, defaultValue) => host.registerBooleanGameRule(name, defaultValue),',
        '    registerInteger: (name, defaultValue, options) => {',
        '        const min = options === undefined ? undefined : options.min;',
        '        const max = options === undefined ? undefined : options.max;',
        '        host.registerIntegerGameRule(name, defaultValue, min, max);',
        '    },',
        '    get: (name) => host.getCustomGameRule(name),',
        '    set: (name, value) => host.setCustomGameRule(name, value),',
        '    isRegistered: (name) => host.isCustomGameRuleRegistered(name)',
        '})'
    ].join('\n')
};

/** The host functions behind `permissions`, installed only on a server that has the permission files. */
export const PERMISSION_HOST_FUNCTIONS = [
    'hasPermission',
    'groupsOf',
    'primaryGroupOf',
    'metaOf',
    'grant',
    'revoke',
    'grantToGroup',
    'revokeFromGroup',
    'addToGroup',
    'removeFromGroup',
    'onPermissionsChange'
] as const satisfies readonly (typeof JSPRISMARINE_HOST_FUNCTIONS)[number][];

/** The host functions behind `levels`, installed only on a server that manages levels. */
export const LEVEL_HOST_FUNCTIONS = [
    'levels',
    'currentLevel',
    'levelOf',
    'arrivalOf',
    'sharedLevelParts',
    'transferPlayer',
    'createLevel',
    'attachLevel',
    'detachLevel',
    'deleteLevel'
] as const satisfies readonly (typeof JSPRISMARINE_HOST_FUNCTIONS)[number][];

/** The host functions behind `players`, installed only on a server that knows its players' accounts. */
export const PLAYER_HOST_FUNCTIONS = [
    'playerIdentity',
    'setInventoryLocked',
    'findPlayer'
] as const satisfies readonly (typeof JSPRISMARINE_HOST_FUNCTIONS)[number][];

/** The host functions behind `playerStore`, installed only on a server that keeps a player store. */
export const PLAYER_STORE_HOST_FUNCTIONS = [
    'storeGet',
    'storeSet',
    'storeDelete',
    'storeKeys'
] as const satisfies readonly (typeof JSPRISMARINE_HOST_FUNCTIONS)[number][];

/** The host functions behind `text`. */
export const TEXT_HOST_FUNCTIONS = [
    'sendText',
    'broadcastText',
    'textToBedrock',
    'textFromBedrock',
    'textParse'
] as const satisfies readonly (typeof JSPRISMARINE_HOST_FUNCTIONS)[number][];

/** The host functions behind `serverList`, installed only on a server that advertises a status. */
export const SERVER_LIST_HOST_FUNCTIONS = [
    'serverListStatus',
    'serverListIcon',
    'updateServerList',
    'resetServerList',
    'pinServerListMotd',
    'unpinServerListMotd'
] as const satisfies readonly (typeof JSPRISMARINE_HOST_FUNCTIONS)[number][];

/** The host functions behind `gameRules`, installed only on a server that keeps custom gamerules. */
export const CUSTOM_GAME_RULE_HOST_FUNCTIONS = [
    'registerBooleanGameRule',
    'registerIntegerGameRule',
    'getCustomGameRule',
    'setCustomGameRule',
    'isCustomGameRuleRegistered'
] as const satisfies readonly (typeof JSPRISMARINE_HOST_FUNCTIONS)[number][];

/** A member the host object must have more than its existence for, by the check its source makes. */
const MEMBER_GUARDS: Readonly<Record<string, string>> = {
    gameRules: `host.${CUSTOM_GAME_RULE_HOST_FUNCTIONS[0]} !== undefined`,
    serverList: `host.${SERVER_LIST_HOST_FUNCTIONS[0]} !== undefined`,
    config: `host.${JSPRISMARINE_CONFIG_FUNCTIONS[0]} !== undefined`,
    // Without the permission files a server installs none of these, and the module leaves `permissions` out.
    permissions: `host.${PERMISSION_HOST_FUNCTIONS[0]} !== undefined`,
    levels: `host.${LEVEL_HOST_FUNCTIONS[0]} !== undefined`,
    players: `host.${PLAYER_HOST_FUNCTIONS[0]} !== undefined`,
    playerStore: `host.${PLAYER_STORE_HOST_FUNCTIONS[0]} !== undefined`
};

/** The getters of a member whose properties read the server, each through `host.read`. */
const liveSource = (properties: Readonly<Record<string, LiveProperty>>): string => {
    const getters = Object.entries(properties).map(([key, property]) => {
        const name = JSON.stringify(key);
        const body =
            property.type === 'number'
                ? `return host.read(${name});`
                : `const list = []; for (let index = 0; ; index++) { const value = host.read(${name}, index); if (value === undefined) return freeze(list); list.push(value); }`;
        return `get ${name}() { ${body} }`;
    });
    return `freeze({ ${getters.join(', ')} })`;
};

/**
 * The script that evaluates to a function making the module's namespace, run in the pack's
 * context. Called with nothing, the function makes `jsprismarine` alone; called with an object of
 * the {@link JSPRISMARINE_HOST_FUNCTIONS}, it adds the members that reach the running server.
 * @param info - The server the pack runs on.
 * @returns A script whose value is that function. The namespace and every object in it are frozen.
 */
export const jsprismarineServerSource = (info: JsprismarineServerInfo): string => {
    const supplied: Readonly<Record<string, string | number>> = info;
    const callable: Readonly<Record<string, string | undefined>> = CALLABLE_SOURCES;
    const members = Object.entries(JSPRISMARINE_SERVER).map(([name, member]) => {
        const key = JSON.stringify(name);
        if (member.kind === 'values') {
            const values = Object.fromEntries(
                Object.entries(member.properties).map(([property, definition]) => [
                    property,
                    'value' in definition ? definition.value : supplied[property]
                ])
            );
            return `    namespace[${key}] = freeze(${JSON.stringify(values)});`;
        }
        const source = member.kind === 'live' ? liveSource(member.properties) : callable[name];
        const guard = MEMBER_GUARDS[name];
        return `    if (host !== undefined${guard === undefined ? '' : ` && ${guard}`}) namespace[${key}] = ${source};`;
    });
    return [
        '((host) => {',
        '    const freeze = Object.freeze;',
        '    const parse = JSON.parse;',
        '    const stringify = JSON.stringify;',
        '    const NewPromise = Promise;',
        '    const NewError = Error;',
        '    const deepFreeze = (value) => {',
        '        if (typeof value === "object" && value !== null) {',
        '            for (const key of Object.keys(value)) deepFreeze(value[key]);',
        '            freeze(value);',
        '        }',
        '        return value;',
        '    };',
        '    const namespace = {};',
        ...members,
        '    return freeze(namespace);',
        '})'
    ].join('\n');
};

/**
 * The script that evaluates to a function making the `@jsprismarine/placeholders` namespace, run
 * in the pack's context with an object of the {@link JSPRISMARINE_PLACEHOLDERS_HOST_FUNCTIONS}.
 * @returns A script whose value is that function. The namespace and every object in it are frozen.
 */
export const placeholdersModuleSource = (): string =>
    [
        '((host) => {',
        '    const freeze = Object.freeze;',
        '    const parse = JSON.parse;',
        '    const stringify = JSON.stringify;',
        '    const deepFreeze = (value) => {',
        '        if (typeof value === "object" && value !== null) {',
        '            for (const key of Object.keys(value)) deepFreeze(value[key]);',
        '            freeze(value);',
        '        }',
        '        return value;',
        '    };',
        '    return freeze({',
        '        register: (namespace, provider) => {',
        '            const id = host.register(namespace, provider);',
        '            return freeze({ unregister() { host.unregister(id); } });',
        '        },',
        '        resolve: (text, player) => host.resolve(text, player),',
        '        namespaces: () =>',
        '            freeze(parse(host.namespaces()).map(({ namespace, keys }) => freeze({ namespace, keys: freeze(keys) }))),',
        '        parse: (shorthand) => deepFreeze(parse(host.parseTemplate(shorthand))),',
        '        render: (template, player) => {',
        '            const shorthand = typeof template === "string";',
        '            return deepFreeze(parse(host.renderTemplate(shorthand ? template : stringify(template), shorthand, player)));',
        '        }',
        '    });',
        '})'
    ].join('\n');

/**
 * The key of the object a function in a service call's arguments crosses as, holding the
 * function's index among the callbacks of the pack that passed it. Plain data may not use it.
 */
export const SERVICE_CALLBACK_KEY = '$jsprismarine:callback';

/** How deep plain data may nest before it is refused, which also stops a cycle. */
export const SERVICE_DATA_DEPTH = 64;

/**
 * The script that evaluates to a function making the `@jsprismarine/services` namespace, run in
 * the pack's context with an object of the {@link JSPRISMARINE_SERVICES_HOST_FUNCTIONS}. It holds
 * the pack's half of a cross-pack call: it turns values into JSON text with its own intrinsics,
 * refusing what is not plain data, keeps the functions the pack passes as callbacks, and wraps the
 * callbacks it receives.
 * @returns A script whose value is that function. The namespace and every object in it are frozen.
 */
export const servicesModuleSource = (): string =>
    [
        '((host) => {',
        '    const freeze = Object.freeze;',
        '    const create = Object.create;',
        '    const keys = Object.keys;',
        '    const getPrototypeOf = Object.getPrototypeOf;',
        '    const setPrototypeOf = Object.setPrototypeOf;',
        '    const hasOwn = Object.hasOwn;',
        '    const objectPrototype = Object.prototype;',
        '    const isArray = Array.isArray;',
        '    const isFinite = Number.isFinite;',
        '    const apply = Reflect.apply;',
        '    const parse = JSON.parse;',
        '    const stringify = JSON.stringify;',
        '    const NewMap = Map;',
        '    const mapGet = Map.prototype.get;',
        '    const mapSet = Map.prototype.set;',
        '    const mapForEach = Map.prototype.forEach;',
        `    const CALLBACK = ${JSON.stringify(SERVICE_CALLBACK_KEY)};`,
        `    const DEPTH = ${SERVICE_DATA_DEPTH};`,
        '    const deepFreeze = (value) => {',
        '        if (typeof value === "object" && value !== null) {',
        '            for (const key of keys(value)) deepFreeze(value[key]);',
        '            freeze(value);',
        '        }',
        '        return value;',
        '    };',
        '    // The functions this pack passed in calls, by index; the same function keeps its index. An',
        "    // object without a prototype, since a refused call's index leaves a gap nothing inherited fills.",
        '    const callbacks = create(null);',
        '    const indexes = new NewMap();',
        '    // The next index, never given twice, so a call encoded while another is encoding takes its own.',
        '    let nextIndex = 0;',
        "    // Without Array.prototype, so a pack's toJSON on it cannot change what JSON.stringify writes.",
        '    const bareArray = () => setPrototypeOf([], null);',
        '    // `functions` holds the functions new to this encoding, which reach `callbacks` only once it succeeds.',
        '    const plain = (value, where, functions, depth) => {',
        '        if (value === null || typeof value === "string" || typeof value === "boolean") return value;',
        '        if (typeof value === "number") {',
        '            if (!isFinite(value)) host.refuse(where, "it is not a finite number");',
        '            return value;',
        '        }',
        // biome-ignore lint/suspicious/noTemplateCurlyInString: lines of the encoding helper's own source, evaluated as written
        '        if (depth > DEPTH) host.refuse(where, `it nests deeper than ${DEPTH}`);',
        '        if (typeof value === "function") {',
        '            if (!functions) host.refuse(where, "a function crosses only in the arguments of a call");',
        '            let index = apply(mapGet, indexes, [value]);',
        '            if (index === undefined) index = apply(mapGet, functions, [value]);',
        '            if (index === undefined) {',
        '                index = nextIndex++;',
        '                apply(mapSet, functions, [value, index]);',
        '            }',
        '            const marker = create(null);',
        '            marker[CALLBACK] = index;',
        '            return marker;',
        '        }',
        // biome-ignore lint/suspicious/noTemplateCurlyInString: lines of the encoding helper's own source, evaluated as written
        '        if (typeof value !== "object") host.refuse(where, `it is ${value === undefined ? "undefined" : `a ${typeof value}`}`);',
        '        if (isArray(value)) {',
        '            const list = bareArray();',
        '            for (let index = 0; index < value.length; index++) {',
        '                const item = value[index];',
        // biome-ignore lint/suspicious/noTemplateCurlyInString: lines of the encoding helper's own source, evaluated as written
        '                list[index] = item === undefined ? null : plain(item, `${where}[${index}]`, functions, depth + 1);',
        '            }',
        '            return list;',
        '        }',
        '        const prototype = getPrototypeOf(value);',
        '        if (prototype !== objectPrototype && prototype !== null) host.refuse(where, "it is not a plain object or array");',
        '        // A null prototype, so a key such as __proto__ is a key like any other.',
        '        const object = create(null);',
        '        for (const key of keys(value)) {',
        // biome-ignore lint/suspicious/noTemplateCurlyInString: lines of the encoding helper's own source, evaluated as written
        '            if (key === CALLBACK) host.refuse(`${where}.${key}`, "the key is reserved");',
        '            const item = value[key];',
        // biome-ignore lint/suspicious/noTemplateCurlyInString: lines of the encoding helper's own source, evaluated as written
        '            if (item !== undefined) object[key] = plain(item, `${where}.${key}`, functions, depth + 1);',
        '        }',
        '        return object;',
        '    };',
        '    const encode = (value, where, functions) => (value === undefined ? undefined : stringify(plain(value, where, functions, 0)));',
        "    // A call's arguments, keeping the functions in them only once all of them are plain data.",
        '    const encodeArguments = (args) => {',
        '        const functions = new NewMap();',
        '        const json = encode(args, "arguments", functions);',
        '        apply(mapForEach, functions, [',
        '            (index, fn) => {',
        '                callbacks[index] = fn;',
        '                apply(mapSet, indexes, [fn, index]);',
        '            }',
        '        ]);',
        '        return json;',
        '    };',
        '    const decode = (json) => (json === undefined ? undefined : parse(json));',
        "    // A consumer's arguments, with each callback marker made a function that calls back into it.",
        '    const decodeArguments = (json, token) =>',
        '        parse(json, (key, value) =>',
        '            typeof value === "object" && value !== null && !isArray(value) && hasOwn(value, CALLBACK)',
        '                ? freeze((...args) => decode(host.callback(token, value[CALLBACK], encode(args, "arguments", undefined))))',
        '                : value',
        '        );',
        '    host.bind(',
        '        (method, json, token) => apply(method, undefined, decodeArguments(json, token)),',
        '        (index, json) => apply(callbacks[index], undefined, decode(json)),',
        '        (value) => encode(value, "result", undefined)',
        '    );',
        '    const given = (value) => (typeof value === "object" && value !== null ? value : undefined);',
        '    const namesOf = (methods) => (typeof methods === "object" && methods !== null ? stringify(setPrototypeOf(keys(methods), null)) : undefined);',
        '    const register = (provide, id, value) => {',
        '        const definition = given(value);',
        '        const methods = definition === undefined ? undefined : definition.methods;',
        '        const data = definition === undefined ? undefined : encode(definition.data, "data", undefined);',
        '        const version = definition === undefined ? undefined : definition.version;',
        '        const registration = provide(id, value, version, methods, namesOf(methods), data);',
        '        return freeze({ unregister() { host.unregister(registration); } });',
        '    };',
        '    const describe = (id, range) => parse(host.describe(id, range));',
        '    const service = (id, range) =>',
        '        freeze({',
        '            id,',
        '            get version() { return describe(id, range).version; },',
        '            get pack() { return describe(id, range).pack; },',
        '            get data() { return deepFreeze(describe(id, range).data); },',
        '            call: (method, ...args) => decode(host.call(id, range, method, encodeArguments(args)))',
        '        });',
        '    return freeze({',
        '        provide: (id, definition) => register(host.provide, id, definition),',
        '        patch: (id, patch) => register(host.patch, id, patch),',
        '        get: (id, range) => {',
        '            host.check(id, range);',
        '            return service(id, range);',
        '        },',
        '        list: () => deepFreeze(parse(host.list()))',
        '    });',
        '})'
    ].join('\n');

const docComment = (summary: string, indent: string): string => `${indent}/** ${summary} */`;

/** The declaration lines of an object's properties and methods, at an indent. */
const propertyLines = (
    properties: Readonly<Record<string, { readonly summary: string; readonly type: string; readonly optional?: true }>>,
    methods: Readonly<Record<string, FunctionDefinition>>,
    indent: string
): string[] => [
    ...Object.entries(properties).flatMap(([key, property]) => [
        docComment(property.summary, indent),
        `${indent}readonly ${key}${property.optional === true ? '?' : ''}: ${property.type};`
    ]),
    ...Object.entries(methods).flatMap(([key, method]) => [
        docComment(method.summary, indent),
        `${indent}${key}(${method.parameters}): ${method.returns};`
    ])
];

/** The TypeScript type of a property a member declares. */
const propertyType = (property: ValueProperty | LiveProperty): string => {
    if ('value' in property) return JSON.stringify(property.value);
    return property.type === 'numbers' ? 'readonly number[]' : property.type;
};

/** The declaration lines of one member. */
const memberLines = (name: string, member: MemberDefinition): string[] => {
    const comment = docComment(member.summary, '    ');
    if (member.kind === 'function') {
        return [comment, `    export function ${name}(${member.parameters}): ${member.returns};`];
    }
    const properties: Readonly<Record<string, { readonly summary: string; readonly type: string }>> =
        member.kind === 'methods'
            ? (member.properties ?? {})
            : Object.fromEntries(
                  Object.entries<ValueProperty | LiveProperty>(member.properties).map(([key, property]) => [
                      key,
                      { summary: property.summary, type: propertyType(property) }
                  ])
              );
    const methods = member.kind === 'methods' ? member.methods : {};
    return [comment, `    export const ${name}: {`, ...propertyLines(properties, methods, '        '), '    };'];
};

/** The declaration lines of one type. */
const typeLines = (name: string, type: TypeDefinition): string[] => {
    const comment = docComment(type.summary, '    ');
    if (type.kind === 'union') {
        return [comment, `    export type ${name} = ${type.values.map((value) => JSON.stringify(value)).join(' | ')};`];
    }
    if (type.kind === 'alias')
        return [comment, `    export type ${name} =${type.type.startsWith('\n') ? '' : ' '}${type.type};`];
    return [
        comment,
        `    export interface ${name} {`,
        ...propertyLines(type.properties, type.methods ?? {}, '        '),
        '    }'
    ];
};

/**
 * The declarations a pack's TypeScript sees for `@jsprismarine/server`: one ambient module, so a
 * project that names the typings package in its `types` gets them for the module name.
 * @returns The contents of the typings package's `index.d.ts`.
 */
/** The lines of one module's ambient declaration. */
const moduleLines = (
    name: string,
    summary: readonly string[],
    members: Readonly<Record<string, MemberDefinition>>,
    types: Readonly<Record<string, TypeDefinition>>,
    imports: readonly string[] = []
): string[] => [
    '/**',
    ...summary.map((line) => ` * ${line}`.trimEnd()),
    ' */',
    `declare module '${name}' {`,
    ...imports.map((line) => `    ${line}`),
    ...Object.entries(members).flatMap(([member, definition]) => memberLines(member, definition)),
    ...Object.entries(types).flatMap(([type, definition]) => typeLines(type, definition)),
    '}'
];

/**
 * The declarations a pack's TypeScript sees for `@jsprismarine/server`,
 * `@jsprismarine/placeholders` and `@jsprismarine/services`: one ambient module each, so a project that names the typings
 * package in its `types` gets them for the module names.
 * @returns The contents of the typings package's `index.d.ts`.
 */
export const jsprismarineServerTypings = (): string =>
    [
        '// Generated from packages/script-host/src/host/jsprismarineServer.ts by the build of',
        '// @jsprismarine/script-types. Edit the definition there, not this file.',
        '',
        ...moduleLines(
            JSPRISMARINE_MODULE,
            [
                'The JSPrismarine-only module. Leave it out of the manifest and load it with',
                "`await import('@jsprismarine/server')` inside `try`: on Bedrock Dedicated Server the import",
                'rejects, and the pack takes its fallback.'
            ],
            JSPRISMARINE_SERVER,
            JSPRISMARINE_TYPES
        ),
        '',
        ...moduleLines(
            JSPRISMARINE_PLACEHOLDERS_MODULE,
            [
                'The placeholder registry every pack shares. Load it as `@jsprismarine/server`:',
                "`await import('@jsprismarine/placeholders')` inside `try`, since Bedrock Dedicated Server",
                'rejects the import.'
            ],
            JSPRISMARINE_PLACEHOLDERS,
            JSPRISMARINE_PLACEHOLDER_TYPES,
            [
                "import type { Player } from '@jsprismarine/server';",
                "import type { Player as MinecraftPlayer } from '@minecraft/server';"
            ]
        ),
        '',
        ...moduleLines(
            JSPRISMARINE_SERVICES_MODULE,
            [
                'The service registry every pack shares. Load it as `@jsprismarine/server`:',
                "`await import('@jsprismarine/services')` inside `try`, since Bedrock Dedicated Server",
                'rejects the import.'
            ],
            JSPRISMARINE_SERVICES,
            JSPRISMARINE_SERVICE_TYPES
        ),
        ''
    ].join('\n');
