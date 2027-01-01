import { JSPrismarineError } from '@jsprismarine/errors/JSPrismarineError';
import { defineErrors } from '../defineErrors';

/**
 * Raised when a config file cannot be read as JSON.
 *
 * Thrown rather than swallowed on purpose. Treating a file with a typo in it as empty and then
 * writing the defaults back is how a server used to erase its own config; refusing to start
 * keeps the file for the person to fix.
 */
export abstract class ConfigSyntaxError extends JSPrismarineError {
    public override name = 'ConfigSyntaxError';
}

/** The errors the server code of `@jsprismarine/prismarine` throws. */
export const PrismarineServerErrors = defineErrors('prismarine/server', {
    /**
     * The protocol the server advertises names no Minecraft version. This is a bug in the server;
     * report it with the stack trace.
     */
    AdvertisedCodecWithoutVersion: 'The advertised codec names no Minecraft version!',
    /**
     * A change to a block entity names a field block entities do not have. This is a bug in the
     * server; report it with the stack trace.
     */
    UnknownBlockEntityField: { message: 'A block entity has no field {field}', base: TypeError },
    /**
     * Code read or set a block property the block does not have. The message lists the ones it has.
     */
    UnknownBlockProperty: 'Block {name} has no property {key} (has: {properties})',
    /** Code read or set a property on a block that has none. */
    BlockHasNoProperties: 'Block {name} has no property {key} (has: none)',
    /** A test advanced the ticker by hand while its loop was running. Stop the loop first. */
    ManualTickWhileLooping: 'Cannot advance the ticker by hand while its loop runs',
    /** A tick advanced the ticker from inside itself. */
    NestedManualTick: 'Cannot advance the ticker while a manual tick is in flight',
    /**
     * The server could not read a config file, and refuses to start rather than overwrite it with
     * defaults. Fix the file named in the message, or its permissions.
     */
    ConfigNotReadable: 'Cannot read {path}: {detail}',
    /**
     * A replay fed a packet before the server's networking started. This is a bug in the server;
     * report it with the stack trace.
     */
    ReplayBeforeNetworking: 'Cannot replay a packet before networking starts',
    /**
     * The random callback the server was configured with cannot save its state, so the session
     * cannot be recorded for replay. Use the default random source to record replays.
     */
    ConfiguredRandomNotSavable: 'The configured server random callback has no serializable state',
    /** A test read the server's content before building it. */
    TestContentReadTooEarly: 'the content was read before it was built',
    /**
     * Code read the server's content before its packs were loaded, such as a plugin that runs too
     * early in startup.
     */
    ContentReadTooEarly: 'the content was read before the pack stack was built',
    /** Code read the content world before the content was built. */
    ContentWorldReadBeforeContent: 'the content world was read before the content was built',
    /**
     * Code read the content world before the server's packs were loaded, such as a plugin that runs
     * too early in startup.
     */
    ContentWorldReadTooEarly: 'the content world was read before the pack stack was built',
    /**
     * The server could not save a setting to its config file. The cause says why, such as
     * permissions or a full disk.
     */
    ConfigNotWritable: 'Could not write {key} to {path}',
    /**
     * A permission was checked without saying who for. This is a bug in the server; report it with
     * the stack trace.
     */
    MissingExecutor: "Executer can't be undefined or null",
    /** A command was given a coordinate that is not a number, `~` or `^`. */
    ExpectedCoordinate: 'Expected a coordinate, got "{original}"',
    /**
     * The server could not build its content because the packs did not load. The cause is the
     * load's error.
     */
    ContentBuildFailed: 'Failed to build the content registries; the pack stack was not loaded',
    /** A test asked its fake level for a dimension it was not given. */
    FakeLevelHasNoWorld: 'the fake level has no {dimensionId} world',
    /** A test's fake level needs a world provider for what the test asked of it. */
    FakeLevelWithoutProvider: 'the fake level was built without a provider',
    /**
     * `config.json` sets both `port` and `server-port`. Remove `port` and keep the value you want
     * in `server-port`.
     */
    PortAndServerPortBothSet:
        '{configFilePath} has both port and server-port. port is the old name of server-port: remove it, and keep the port you want in server-port.',
    /** A target selector was parsed from text that does not start with `@`. */
    SelectorWithoutAt: 'input does not start with "@"',
    /**
     * `permissions.json` or `ops.json` lists a player entry with the wrong shape. Fix or remove
     * that entry.
     */
    InvalidPermissionsEntry: 'Invalid {permissionFileName} file.',
    /**
     * A world in `config.json` uses the old `generator` key with a value the server no longer
     * reads. Write `preset`, or a `dimensions` entry, as the message shows.
     */
    UnsupportedGeneratorKey:
        "Invalid generator with id {generator}. The `generator` key is deprecated: write `preset` as '{defaultWorldPreset}' or '{flatWorldPreset}', or a `dimensions` entry whose generator type is one of: {knownKinds}.",
    /**
     * A world in `config.json` lists an experiment the server does not implement, often a typo.
     * Remove it, or spell it as one of the ids the message lists.
     */
    UnknownWorldExperiment:
        'Unknown world experiment {experiment}. The experiments this server implements are: {known}.',
    /** A coordinate mixes `^` with `~` or a number, which commands do not allow. */
    MixedCaretNotation: 'invalid input',
    /**
     * A replay's saved server random state does not have the shape the server writes, so the save
     * or the replay that holds it is damaged.
     */
    InvalidServerReplayRandomState: { message: 'Invalid server replay random state', base: TypeError },
    /**
     * A block entity change holds a value that is not plain data. This is a bug in the server;
     * report it with the stack trace.
     */
    InvalidLoggedBlockEntityValue: { message: 'A logged block entity field holds {value}', base: TypeError },
    /**
     * An inventory change holds a value that is not an item stack. This is a bug in the server;
     * report it with the stack trace.
     */
    InvalidLoggedSlot: { message: 'A logged slot cannot hold {value}', base: TypeError },
    /**
     * Code asked an entity's inventory for a container its layout does not have. This is a bug in
     * the server; report it with the stack trace.
     */
    UnknownInventoryContainer: { message: 'This inventory has no {container} container', base: TypeError },
    /** The ban list file is not a JSON list. Fix it, or delete it to start with no bans. */
    BanListNotList: '{fileName} must hold a list of banned players',
    /** `allowlist.json` is not a JSON list. Fix it, or delete it to start with an empty allow list. */
    AllowListNotList: '{fileName} must hold a list of allowed players',
    /** `ops.json` is not a JSON list. Fix it, or delete it to start with no operators. */
    OpsNotList: '{opsFileName} must hold a list of operators',
    /**
     * A file the server upgrades on load, such as `permissions.json` or `config.json`, is not a
     * JSON object, so it has no version to read. Fix it, or delete it to have the server write a
     * fresh one.
     */
    VersionedFileNotObject: '{fileName} must hold an object',
    /**
     * A file the server upgrades on load names a version that is not a whole number, or one older
     * than any this server knows. Set the version key to a version the server lists, or restore a
     * backup the server kept beside the file.
     */
    FileVersionInvalid: '{fileName} has {versionKey} {version}, which is not a version from {oldest} to {current}',
    /**
     * A file the server upgrades on load was written by a newer server, which may have changed its
     * shape. The server refuses it rather than read it wrong or write it back in an older shape.
     * Update the server, or restore the backup an upgrade kept beside the file.
     */
    FileVersionTooNew: '{fileName} has {versionKey} {version}, and this server reads up to {current}',
    /**
     * A file's migration steps do not take it one version at a time from the version a file
     * without one is to the current one. This is a bug in the server; report it with the stack
     * trace.
     */
    FileMigrationsMisdeclared:
        'The migrations of {fileName} must step one version at a time from {oldest} to {current}; step {index} ends at {to}',
    /**
     * A permission node is not spelled as `scope.name`, `scope.*` or `*`, with at most one leading
     * `-`. Dots separate non-empty segments, and `*` can only be the last one.
     */
    InvalidPermissionNode: {
        message: 'Permission node "{node}" is not spelled as scope.name, scope.* or *',
        base: RangeError
    },
    /** An expiry is not an ISO 8601 instant in the future, such as `2030-01-01T00:00:00Z`. */
    InvalidPermissionExpiry: {
        message: 'Expiry "{expires}" is not an ISO 8601 instant in the future',
        base: RangeError
    },
    /** A command or a script named a permission group `permissions.json` does not have. */
    PermissionGroupNotFound: 'No permission group named "{group}"',
    /** A command or a script asked to create a permission group that already exists. */
    PermissionGroupExists: 'A permission group named "{group}" already exists',
    /** `default` and `operator` cannot be deleted: every subject holds the first and every operator the second. */
    PermissionGroupBuiltIn: 'The permission group "{group}" is built in and cannot be deleted',
    /** A group's parent must be another group; a group cannot inherit itself. */
    PermissionGroupOwnParent: 'A permission group cannot be its own parent: {group}',
    /** A group's name is empty or has whitespace. */
    InvalidPermissionGroupName: {
        message: 'Permission group name "{group}" is empty or has whitespace',
        base: RangeError
    },
    /** A group's weight must be a finite number, since the file holds it as a JSON number. */
    InvalidPermissionGroupWeight: {
        message: 'Permission group weight {weight} is not a finite number',
        base: RangeError
    },
    /**
     * A group cannot inherit from a group that inherits from it. `/perms group <group> parent add` and
     * the file loader refuse the parent that would close the cycle.
     */
    PermissionGroupCycle: 'Making {parent} a parent of {group} would make {group} its own ancestor',
    /**
     * `permissions.json` is no longer at the version this server writes while the server runs, so
     * an edit cannot be saved into it. Restore the file, or run `/perms reload` after fixing it.
     */
    PermissionsFileNotLoaded: '{permissionFileName} is not a version {supported} file, so the edit was not saved',
    /**
     * NetherNet signaling could not bind its TCP port, usually because another process holds it.
     * Free the port, or set `enable-nethernet` to `false`.
     */
    SignalingPortNotBound: 'NetherNet cannot listen for signaling on TCP port {port}: {errorMessage}',
    /**
     * NetherNet failed to start, usually because the native networking library is missing for this
     * platform. The message says why; the server runs on RakNet alone with `enable-nethernet` set
     * to `false`.
     */
    NethernetFailedToStart:
        'NetherNet cannot start: {replace} Set "enable-nethernet": false in config.json to run on RakNet alone.',
    /**
     * An inventory change addresses a container that no longer exists. This is a bug in the server;
     * report it with the stack trace.
     */
    NoContainerForSlot: { message: 'No block entity at {x}, {y}, {z} holds slot {slot}', base: TypeError },
    /** Code asked for the entities of a dimension the world did not load. */
    NoEntityRuntime: 'no entity runtime was built for {dimension}',
    /** A target selector sorted with `@r` matched no one. */
    SelectorMatchedNoOne: 'no results',
    /**
     * `config.json` turns off both RakNet and NetherNet, so no player could join. Turn on at least
     * one.
     */
    NoTransportEnabled: 'No transport is enabled: turn on enable-raknet or enable-nethernet in config.json',
    /**
     * A config file is not valid JSON. The server refuses to start rather than overwrite it with
     * defaults; fix the file at the offset given.
     */
    ConfigNotValidJson: {
        message: 'Not valid json: {printParseErrorCode} at offset {offset}',
        base: ConfigSyntaxError
    },
    /** A config file holds a single value instead of an object or a list. Fix the file. */
    ConfigIsSingleValue: {
        message: 'Not valid json: the document is a single value, not an object or an array',
        base: ConfigSyntaxError
    },
    /**
     * Code set a block property to a value outside its allowed set. The message lists the allowed
     * values.
     */
    InvalidBlockPropertyValue: 'Property {name}.{key} does not accept {value} (accepts: {values})',
    /**
     * A block's property has no type in the block data. The block data is incomplete; regenerate
     * it.
     */
    UntypedBlockProperty: 'Property {name}.{key} has no declared type',
    /** A command or the API named a player who is not online. */
    PlayerNotFound: 'Player "{username}" not found.',
    /**
     * A pack wrote an entry to `playerStore` of `@jsprismarine/server` whose key and value, as
     * UTF-8 JSON, are larger than one entry may be. Nothing was written. Split the value across
     * several keys, or keep less in it. The script sees a `RangeError`.
     */
    PlayerStoreEntryTooLarge: {
        message: 'playerStore entry "{key}" is {bytes} bytes; an entry may be at most {limit}',
        base: RangeError
    },
    /**
     * A write to `playerStore` of `@jsprismarine/server` would make one pack's entries for one
     * player larger together than they may be. Nothing was written. Delete entries the pack no
     * longer needs first. The script sees a `RangeError`.
     */
    PlayerStorePackFull: {
        message:
            'playerStore entry "{key}" would bring the pack\'s entries for this player to {bytes} bytes; they may be at most {limit}',
        base: RangeError
    },
    /** Code asked for the running server's details before it started. */
    ServerIsNotStarted: 'Server is not started',
    /**
     * An item stack could not be recorded as plain data. This is a bug in the server; report it
     * with the stack trace.
     */
    StackHasNoPlainForm: { message: 'A stored stack has no plain form: {name}', base: TypeError },
    /** A test level was asked for Java registries, which test levels do not load. */
    TestLevelReadsJavaRegistries: 'A test level never reads the Java registries',
    /** A target selector starts with a letter that is not `a`, `e`, `p`, `r` or `s`. */
    UnknownSelectorType: 'type "{type}" is invalid. Expected "a", "e", "p", "r" or "s"',
    /**
     * RakNet and NetherNet could not open the UDP port they share, usually because another process
     * holds it. Free the port, or change `server-port` in `config.json`.
     */
    SharedUdpPortNotBound: 'RakNet and NetherNet cannot share UDP port {port}: {reason}',
    /**
     * NetherNet could not bind one of its UDP ports, usually because another process holds it. Free
     * the port, or change `server-udp-ports` in `config.json`.
     */
    NethernetPortNotBound: 'NetherNet cannot bind UDP port {port}: {reason}',
    /** A config file was opened with an extension other than `.json`. */
    UnsupportedConfigType: 'Unsupported config type. (Supported types: json)',
    /**
     * A crafting grid was built with the wrong number of slots for its size. This is a bug in the
     * server; report it with the stack trace.
     */
    CraftingGridSizeMismatch: 'A {width}x{height} grid needs {value} slots, was given {slotsCount}',
    /** Code read a timer's result while it was still running. */
    TimerStillRunning: 'You need to stop the timer before getting the result.',
    /**
     * RakNet could not bind its UDP port, usually because another server holds it. Stop the other
     * server, or change `server-port` in `config.json`.
     */
    RaknetPortNotBound: 'RakNet cannot listen on UDP port {port}: {reason}',
    /**
     * The Java Edition listener could not bind its TCP port, usually because another server, such
     * as a Java Edition server, holds it. Stop the other server, change `java-port` in
     * `config.json`, or set `java-enabled` to `false`.
     */
    JavaPortNotBound: 'Java Edition cannot listen on TCP port {port}: {reason}',
    /**
     * The `JSP_JAVA_PORT` environment variable is not a TCP port. Set it to a whole number from 0
     * to 65535, where 0 lets the operating system choose a free port, or unset it to use
     * `java-port` from `config.json`.
     */
    JavaPortEnvInvalid: 'JSP_JAVA_PORT must be a TCP port from 0 to 65535, not "{value}"',
    /**
     * RakNet could not bind the IPv6 UDP port, usually because another server holds it or the
     * machine has IPv6 turned off. Free the port, or change `server-portv6` in `config.json`.
     */
    RaknetIpv6PortNotBound: 'RakNet cannot listen for IPv6 clients on UDP port {port}: {reason}',
    /**
     * A pack gave `serverList.update` of `@jsprismarine/server` an icon no client would show. The
     * script sees a `TypeError`. Pass a 64 by 64 PNG, or the picture's RGBA bytes.
     */
    ServerIconInvalid: { message: 'The server icon cannot be used: {problem}', base: TypeError },
    /** One or more network listeners could not start. The message joins each listener's own reason with `; `, and the first failure is the cause. */
    ListenersFailedToStart: '{reasons}',
    /**
     * The configured `default` gamemode in `config.json` is not one the server accepts. Spell it
     * as `survival`, `creative`, `adventure` or `spectator`.
     */
    InvalidDefaultGamemode: 'Invalid default gamemode: {gamemode}',
    /**
     * Code read the content settings, such as the world pack directories, before the server built
     * its content, which reads them. This is a bug in the server; report it with the stack trace.
     */
    ContentSettingsReadBeforeBuild: 'The content settings are read with the content build'
});
