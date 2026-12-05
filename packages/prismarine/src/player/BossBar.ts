import { BossBarColor, BossBarOverlay } from '@jsprismarine/protocol/bedrock/packet/BossEventPacket';

import { shownBossBarColorOf, shownBossBarStyleOf } from '../editions/bedrock/presenter/bedrockBossBar';
import type PlayerSession from './PlayerSession';
import type { BossBarChange, ShownBossBar } from './presenter/SessionPresenter';

/**
 * The bars each player currently has on screen, so a serverbound `Query` can find the bar it
 * asks about. Keyed by the player's entity runtime id, which stays the same for as long as its
 * client is connected, the time the bars stay on its screen. A key goes when its last bar
 * drops the player, or when {@link BossBar.releasePlayer} runs as the session is torn down.
 */
const barsByPlayer = new Map<bigint, Set<BossBar>>();

/** The number the next bar takes, which tells it from every other bar for the server's life. */
let nextBarId = 1;

/** What a new boss bar shows before anything updates it. The bar starts full. */
export interface BossBarOptions {
    /**
     * The actor the bar belongs to. A Bedrock client binds the bar to this actor, so it must be
     * one the client tracks. Swap it later through `setActorUniqueId` when the bar has to follow
     * a re-spawned boss. Leave it out for a bar that belongs to no entity, such as a script's:
     * the Bedrock presenter then binds the bar to a client-only actor of its own.
     */
    readonly actorUniqueId?: bigint;
    /** The title shown above the bar. */
    readonly name: string;
    /** The bar's color. Defaults to pink, the wire default. */
    readonly color?: BossBarColor;
    /** How the bar is divided. Defaults to one undivided bar. */
    readonly overlay?: BossBarOverlay;
}

/**
 * One boss bar at the top of subscribed players' screens, shown through each player's session
 * presenter, so a Bedrock client gets `BossEvent` and a Java client `Boss Event`.
 *
 * The bar holds its own state - actor, title, fill, color, overlay - and replays it to whoever
 * subscribes, so a player joining a fight in progress sees the same bar as everyone else. A
 * player who disconnects is dropped from the bar on the next send or `players()` call.
 */
export class BossBar {
    /**
     * The bar's number, which tells it from every other bar: a Java client's UUID for it is made
     * from it, and a client's query names it.
     */
    public readonly id = nextBarId++;
    private actorUniqueId: bigint | undefined;
    private name: string;
    private percent = 1;
    private color: BossBarColor;
    private readonly overlay: BossBarOverlay;
    /** The subscribed players' sessions by entity runtime id. */
    private readonly subscribers = new Map<bigint, PlayerSession>();

    public constructor(options: BossBarOptions) {
        this.actorUniqueId = options.actorUniqueId;
        this.name = options.name;
        this.color = options.color ?? BossBarColor.Pink;
        this.overlay = options.overlay ?? BossBarOverlay.Progress;
    }

    /**
     * Shows the bar to a player with its current state. A player already subscribed is left
     * alone.
     */
    public addPlayer(session: PlayerSession): Promise<void> {
        const { runtimeId } = session;
        if (this.subscribers.has(runtimeId)) return Promise.resolve();

        this.subscribers.set(runtimeId, session);
        let bars = barsByPlayer.get(runtimeId);
        if (!bars) barsByPlayer.set(runtimeId, (bars = new Set()));
        bars.add(this);

        return this.sendTo(session, 'add');
    }

    /** Hides the bar from a player. A player the bar does not have is left alone. */
    public removePlayer(session: PlayerSession): Promise<void> {
        const { runtimeId } = session;
        if (!this.subscribers.delete(runtimeId)) return Promise.resolve();

        this.unlink(runtimeId);
        return session.isConnected() ? this.sendTo(session, 'remove') : Promise.resolve();
    }

    /** Sets how full the bar is, clamped to 0..1, and updates every subscribed player. */
    public setPercent(value: number): Promise<void> {
        this.percent = Math.min(1, Math.max(0, value));
        return this.broadcast('progress');
    }

    /** Sets the title above the bar and updates every subscribed player. */
    public setName(name: string): Promise<void> {
        this.name = name;
        return this.broadcast('name');
    }

    /**
     * Sets the bar's color and updates every subscribed player with a Remove and an Add, as
     * {@link BossBar.setActorUniqueId} does. An Add is the event every client takes the color
     * from; nothing here checks that a client applies an `UpdateStyle`.
     */
    public setColor(color: BossBarColor): Promise<void> {
        if (color === this.color) return Promise.resolve();

        const removed = this.broadcast('remove');
        this.color = color;
        return Promise.all([removed, this.broadcast('add')]).then(() => undefined);
    }

    /**
     * Moves the bar onto another actor, for a bar that outlives the actor it was created with,
     * such as a boss that re-spawns under a new unique id. The client keys the bar by actor, so
     * every subscribed player gets a Remove for the old actor and an Add for the new one.
     * `undefined` lets the Bedrock presenter bind the bar to a client-only actor
     * (`editions/bedrock/presenter/clientOnlyActors.ts`).
     */
    public setActorUniqueId(actorUniqueId: bigint | undefined): Promise<void> {
        if (actorUniqueId === this.actorUniqueId) return Promise.resolve();

        const removed = this.broadcast('remove');
        this.actorUniqueId = actorUniqueId;
        return Promise.all([removed, this.broadcast('add')]).then(() => undefined);
    }

    /** The sessions of the players subscribed to the bar, with disconnected ones dropped. */
    public players(): readonly PlayerSession[] {
        this.prune();
        return [...this.subscribers.values()];
    }

    /**
     * Answers a client's question about a bar by resending its Add to the asking player. A query
     * about a bar the player is not subscribed to goes unanswered.
     * @param session - The asking player's session.
     * @param barId - The bar, by the {@link ShownBossBar.id} its presenter was handed.
     */
    public static async answerQuery(session: PlayerSession, barId: number): Promise<void> {
        for (const bar of barsByPlayer.get(session.runtimeId) ?? []) {
            if (bar.id === barId) await bar.sendTo(session, 'add');
        }
    }

    /**
     * Drops a player from every bar it is subscribed to, without sending anything.
     *
     * For the session's tear-down: the client is gone, so there is nobody to send a Remove to,
     * and a bar that never updates again would otherwise hold the player until it is dropped.
     * @param runtimeId - The player's entity id.
     */
    public static releasePlayer(runtimeId: bigint): void {
        for (const bar of barsByPlayer.get(runtimeId) ?? []) bar.subscribers.delete(runtimeId);
        barsByPlayer.delete(runtimeId);
    }

    /** Lets go of every subscriber whose player has disconnected. */
    private prune(): void {
        for (const [runtimeId, session] of this.subscribers) {
            if (session.isConnected()) continue;
            this.subscribers.delete(runtimeId);
            this.unlink(runtimeId);
        }
    }

    /** Takes this bar out of a player's on-screen set, and the set out of the index once empty. */
    private unlink(runtimeId: bigint): void {
        const bars = barsByPlayer.get(runtimeId);
        if (bars === undefined) return;
        bars.delete(this);
        if (bars.size === 0) barsByPlayer.delete(runtimeId);
    }

    /** Queues an update for every subscribed player before it returns; settles once they are framed. */
    private broadcast(change: BossBarChange): Promise<void> {
        this.prune();
        return Promise.all([...this.subscribers.values()].map((session) => this.sendTo(session, change))).then(
            () => undefined
        );
    }

    /** Queues one update for one player before it returns; settles once it is framed. */
    private sendTo(session: PlayerSession, change: BossBarChange): Promise<void> {
        return session.presenter.showBossBar(change, this.shown());
    }

    /** The bar as it is now, in no edition's terms. */
    private shown(): ShownBossBar {
        return {
            id: this.id,
            actorUniqueId: this.actorUniqueId,
            title: this.name,
            progress: this.percent,
            color: shownBossBarColorOf(this.color),
            style: shownBossBarStyleOf(this.overlay)
        };
    }
}
