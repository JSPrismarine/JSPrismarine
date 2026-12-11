/**
 * The world border of one dimension, ported from Java's `WorldBorder`: a square around a center
 * that can grow or shrink over a number of game ticks, warns a client close to it, hurts a player
 * outside it and keeps a player from breaking or placing blocks beyond it.
 *
 * Each dimension has its own, as Java 26.4 keeps one `minecraft:world_border` saved data per
 * level. A Bedrock client has no border to draw, but the server holds it for every edition.
 */
import { isRecord } from '../utils/isRecord';

/**
 * The widest a border can be.
 *
 * @javaSource WorldBorder.MAX_SIZE
 */
export const WORLD_BORDER_MAX_SIZE = 59_999_968;

/**
 * How far out a border's center can be, and the absolute bound of its edges.
 *
 * @javaSource WorldBorder.MAX_CENTER_COORDINATE
 */
export const WORLD_BORDER_MAX_CENTER = 29_999_984;

/**
 * Java's `1.0E-5F`, widened to a double, which the border takes off a box's far edges so a box
 * touching the border from inside counts as inside, and off a far edge a point is clamped to.
 */
const BOX_EPSILON = 9.999999747378752e-6;

/**
 * A border's state as the save keeps it: Java's `WorldBorder.Settings`, whose codec writes these
 * fields as `center_x`, `damage_per_block` and so on. `lerpTime` is the ticks a size change has
 * left and `lerpTarget` the size it ends at; a border that stands still has `lerpTime` 0.
 * `warningTime` is in ticks.
 *
 * @javaSee WorldBorder$Settings.CODEC
 */
export interface WorldBorderSettings {
    readonly centerX: number;
    readonly centerZ: number;
    readonly damagePerBlock: number;
    readonly safeZone: number;
    readonly warningBlocks: number;
    readonly warningTime: number;
    readonly size: number;
    readonly lerpTime: number;
    readonly lerpTarget: number;
}

/**
 * A new dimension's border: centered on 0, 0, as wide as a border can be, 0.2 damage per block
 * past a 5 block buffer, and a warning 5 blocks or 15 seconds out.
 *
 * @javaSource WorldBorder$Settings.DEFAULT
 */
export const DEFAULT_WORLD_BORDER: WorldBorderSettings = {
    centerX: 0,
    centerZ: 0,
    damagePerBlock: 0.2,
    safeZone: 5,
    warningBlocks: 5,
    warningTime: 300,
    size: WORLD_BORDER_MAX_SIZE,
    lerpTime: 0,
    lerpTarget: 0
};

/**
 * Reads a saved border, or undefined when the value is not one. A center out of range is refused,
 * as Java's codec reads `center_x` and `center_z` through `Codec.doubleRange`. The warning
 * blocks and time are whole numbers, which that codec reads as an `INT`, and so is `lerpTime`, a
 * `LONG` there, which also cannot count down from below 0; a client is sent each as an integer.
 *
 * @javaSee WorldBorder$Settings.CODEC
 * @param value - The parsed JSON.
 */
export const worldBorderSettingsOf = (value: unknown): WorldBorderSettings | undefined => {
    if (!isRecord(value)) return undefined;
    const read = (key: keyof WorldBorderSettings): number | undefined => {
        const field = value[key];
        return typeof field === 'number' && Number.isFinite(field) ? field : undefined;
    };
    const centerX = read('centerX');
    const centerZ = read('centerZ');
    const damagePerBlock = read('damagePerBlock');
    const safeZone = read('safeZone');
    const warningBlocks = read('warningBlocks');
    const warningTime = read('warningTime');
    const size = read('size');
    const lerpTime = read('lerpTime');
    const lerpTarget = read('lerpTarget');
    if (
        centerX === undefined ||
        centerZ === undefined ||
        damagePerBlock === undefined ||
        safeZone === undefined ||
        warningBlocks === undefined ||
        warningTime === undefined ||
        size === undefined ||
        lerpTime === undefined ||
        lerpTarget === undefined
    )
        return undefined;
    if (Math.abs(centerX) > WORLD_BORDER_MAX_CENTER || Math.abs(centerZ) > WORLD_BORDER_MAX_CENTER) return undefined;
    if (!Number.isSafeInteger(warningBlocks) || !Number.isSafeInteger(warningTime)) return undefined;
    if (!Number.isSafeInteger(lerpTime) || lerpTime < 0) return undefined;
    return { centerX, centerZ, damagePerBlock, safeZone, warningBlocks, warningTime, size, lerpTime, lerpTarget };
};

/** The whole border as a client is shown it at join or on a change of dimension. */
export interface ShownWorldBorder {
    readonly centerX: number;
    readonly centerZ: number;
    /** The size now. */
    readonly size: number;
    /** The size a change ends at; the size now when the border stands still. */
    readonly lerpTarget: number;
    /** The ticks the change has left, 0 when the border stands still. */
    readonly lerpTime: number;
    readonly absoluteMaxSize: number;
    readonly warningBlocks: number;
    /** In ticks. */
    readonly warningTime: number;
}

/**
 * One change to a border that its clients are shown, as Java's `BorderChangeListener` hears it.
 * The damage and its buffer are the server's alone.
 *
 * @javaSee PlayerList$1.onSetCenter
 * @javaSee PlayerList$1.onLerpSize
 * @javaSee PlayerList$1.onSetSize
 * @javaSee PlayerList$1.onSetWarningTime
 * @javaSee PlayerList$1.onSetWarningBlocks
 */
export type WorldBorderChange =
    | { readonly kind: 'center'; readonly x: number; readonly z: number }
    | { readonly kind: 'lerpSize'; readonly from: number; readonly to: number; readonly ticks: number }
    | { readonly kind: 'size'; readonly size: number }
    | { readonly kind: 'warningTime'; readonly ticks: number }
    | { readonly kind: 'warningBlocks'; readonly blocks: number };

/** A horizontal box, as the border checks an entity's bounding box. */
export interface HorizontalBox {
    readonly minX: number;
    readonly minZ: number;
    readonly maxX: number;
    readonly maxZ: number;
}

/**
 * A border moving from one size to another. `remaining` counts down one a tick from `duration`.
 * `size` is the size this tick and `previousSize` the one before, which is the size the server's
 * bounds read, since Java reads them at partial tick 0.
 *
 * @javaSee WorldBorder$MovingBorderExtent.update
 */
interface MovingExtent {
    readonly kind: 'moving';
    readonly from: number;
    readonly to: number;
    readonly duration: number;
    remaining: number;
    size: number;
    previousSize: number;
}

/** A border that stands still. */
interface StaticExtent {
    readonly kind: 'static';
    readonly size: number;
}

/**
 * The size a moving border has reached: the way from `from` to `to` that the elapsed ticks cover,
 * or `to` once they cover it all.
 *
 * @javaSource WorldBorder$MovingBorderExtent.calculateSize
 */
const sizeOf = ({ from, to, duration, remaining }: Pick<MovingExtent, 'from' | 'to' | 'duration' | 'remaining'>) => {
    const progress = (duration - remaining) / duration;
    return progress < 1 ? from + progress * (to - from) : to;
};

/** Clamps a value into a range. */
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/**
 * One dimension's world border.
 *
 * @javaSee ServerLevel.getWorldBorder
 */
export class WorldBorder {
    private damagePerBlock: number;
    private safeZone: number;
    private warningTime: number;
    private warningBlocks: number;
    private centerX: number;
    private centerZ: number;
    private readonly absoluteMaxSize = WORLD_BORDER_MAX_CENTER;
    private extent: MovingExtent | StaticExtent;

    /**
     * A border with the saved settings, a change in progress carrying on from the tick it is
     * loaded in.
     *
     * @javaSource WorldBorder.applyInitialSettings
     * @param settings - What the save held, or Java's default.
     * @param listener - Hears each change a client is shown.
     */
    public constructor(
        settings: WorldBorderSettings = DEFAULT_WORLD_BORDER,
        private readonly listener: (change: WorldBorderChange) => void = () => {}
    ) {
        this.centerX = settings.centerX;
        this.centerZ = settings.centerZ;
        this.damagePerBlock = settings.damagePerBlock;
        this.safeZone = settings.safeZone;
        this.warningBlocks = settings.warningBlocks;
        this.warningTime = settings.warningTime;
        this.extent =
            settings.lerpTime > 0
                ? this.movingExtent(settings.size, settings.lerpTarget, settings.lerpTime)
                : { kind: 'static', size: settings.size };
    }

    /**
     * A change from one size to another over some ticks, or none when the two are equal.
     *
     * @javaSource WorldBorder$MovingBorderExtent.<init>
     */
    private movingExtent(from: number, to: number, ticks: number): MovingExtent | StaticExtent {
        if (from === to) return { kind: 'static', size: to };
        const moving = { from, to, duration: ticks, remaining: ticks };
        const size = sizeOf(moving);
        return { kind: 'moving', ...moving, size, previousSize: size };
    }

    /**
     * What the save keeps of the border.
     *
     * @javaSource WorldBorder$Settings.<init>(Lnet/minecraft/world/level/border/WorldBorder;)V
     */
    public settings(): WorldBorderSettings {
        return {
            centerX: this.centerX,
            centerZ: this.centerZ,
            damagePerBlock: this.damagePerBlock,
            safeZone: this.safeZone,
            warningBlocks: this.warningBlocks,
            warningTime: this.warningTime,
            size: this.getSize(),
            lerpTime: this.getLerpTime(),
            lerpTarget: this.getLerpTarget()
        };
    }

    /**
     * The whole border, as `Initialize World Border` carries it.
     *
     * @javaSee ClientboundInitializeBorderPacket.<init>(Lnet/minecraft/world/level/border/WorldBorder;)V
     */
    public shown(): ShownWorldBorder {
        return {
            centerX: this.centerX,
            centerZ: this.centerZ,
            size: this.getSize(),
            lerpTarget: this.getLerpTarget(),
            lerpTime: this.getLerpTime(),
            absoluteMaxSize: this.absoluteMaxSize,
            warningBlocks: this.warningBlocks,
            warningTime: this.warningTime
        };
    }

    /**
     * Moves a changing border on by one tick, and stops it once it reaches its size.
     *
     * @javaSource WorldBorder.tick
     * @javaSource WorldBorder$MovingBorderExtent.update
     */
    public tick(): void {
        const extent = this.extent;
        if (extent.kind === 'static') return;
        extent.remaining -= 1;
        extent.previousSize = extent.size;
        extent.size = sizeOf(extent);
        if (extent.remaining <= 0) this.extent = { kind: 'static', size: extent.to };
    }

    /**
     * The size now.
     *
     * @javaSee WorldBorder.getSize
     */
    public getSize(): number {
        return this.extent.size;
    }

    /**
     * The size a change ends at, or the size now.
     *
     * @javaSee WorldBorder.getLerpTarget
     */
    public getLerpTarget(): number {
        return this.extent.kind === 'moving' ? this.extent.to : this.extent.size;
    }

    /**
     * The ticks a change has left, 0 for a border that stands still.
     *
     * @javaSee WorldBorder.getLerpTime
     */
    public getLerpTime(): number {
        return this.extent.kind === 'moving' ? this.extent.remaining : 0;
    }

    /** The center's x. */
    public getCenterX(): number {
        return this.centerX;
    }

    /** The center's z. */
    public getCenterZ(): number {
        return this.centerZ;
    }

    /** The damage a player takes each tick for each block past the buffer. */
    public getDamagePerBlock(): number {
        return this.damagePerBlock;
    }

    /** How many blocks past the border a player goes unhurt. */
    public getSafeZone(): number {
        return this.safeZone;
    }

    /** How many ticks before a shrinking border arrives a client is warned. */
    public getWarningTime(): number {
        return this.warningTime;
    }

    /** How many blocks from the border a client is warned. */
    public getWarningBlocks(): number {
        return this.warningBlocks;
    }

    /** How far from 0 an edge can be, whatever the center and size. */
    public getAbsoluteMaxSize(): number {
        return this.absoluteMaxSize;
    }

    /**
     * The size the server's bounds read: the size before this tick's step for a moving border,
     * as Java's server reads its bounds at partial tick 0.
     *
     * @javaSee WorldBorder.getMinX()D
     */
    private boundsSize(): number {
        return this.extent.kind === 'moving' ? this.extent.previousSize : this.extent.size;
    }

    /** One edge: the center less or plus half the size, kept within the absolute bounds. */
    private edge(center: number, sign: -1 | 1): number {
        return clamp(center + (sign * this.boundsSize()) / 2, -this.absoluteMaxSize, this.absoluteMaxSize);
    }

    /**
     * @javaSource WorldBorder$MovingBorderExtent.getMinX(F)D
     */
    public getMinX(): number {
        return this.edge(this.centerX, -1);
    }

    /**
     * @javaSource WorldBorder$MovingBorderExtent.getMaxX(F)D
     */
    public getMaxX(): number {
        return this.edge(this.centerX, 1);
    }

    /**
     * @javaSource WorldBorder$MovingBorderExtent.getMinZ(F)D
     */
    public getMinZ(): number {
        return this.edge(this.centerZ, -1);
    }

    /**
     * @javaSource WorldBorder$MovingBorderExtent.getMaxZ(F)D
     */
    public getMaxZ(): number {
        return this.edge(this.centerZ, 1);
    }

    /**
     * Whether a point is inside the border, or within `margin` blocks outside it. The far edges
     * are not inside, so a block position is inside when its whole column is.
     *
     * @javaSource WorldBorder.isWithinBounds(DDD)Z
     */
    public isWithinBounds(x: number, z: number, margin = 0): boolean {
        return (
            x >= this.getMinX() - margin &&
            x < this.getMaxX() + margin &&
            z >= this.getMinZ() - margin &&
            z < this.getMaxZ() + margin
        );
    }

    /**
     * Whether a box is inside the border, its far edges pulled in a hair so a box flush against
     * the border from inside is.
     *
     * @javaSource WorldBorder.isWithinBounds(Lnet/minecraft/world/phys/AABB;)Z
     */
    public isBoxWithinBounds(box: HorizontalBox): boolean {
        return (
            this.isWithinBounds(box.minX, box.minZ) &&
            this.isWithinBounds(box.maxX - BOX_EPSILON, box.maxZ - BOX_EPSILON)
        );
    }

    /**
     * The block a point is held to inside the border: each horizontal coordinate kept from the
     * near edge to a hair short of the far one, then floored.
     *
     * @javaSource WorldBorder.clampToBounds(DDD)Lnet/minecraft/core/BlockPos;
     * @javaSource WorldBorder.clampVec3ToBound(DDD)Lnet/minecraft/world/phys/Vec3;
     */
    public clampToBounds(x: number, y: number, z: number): { x: number; y: number; z: number } {
        return {
            x: Math.floor(clamp(x, this.getMinX(), this.getMaxX() - BOX_EPSILON)),
            y: Math.floor(y),
            z: Math.floor(clamp(z, this.getMinZ(), this.getMaxZ() - BOX_EPSILON))
        };
    }

    /**
     * How far a point is inside the border, from the nearest edge; negative outside it.
     *
     * @javaSource WorldBorder.getDistanceToBorder(DD)D
     */
    public getDistanceToBorder(x: number, z: number): number {
        const fromMinZ = z - this.getMinZ();
        const fromMaxZ = this.getMaxZ() - z;
        const fromMinX = x - this.getMinX();
        const fromMaxX = this.getMaxX() - x;
        return Math.min(fromMinX, fromMaxX, fromMinZ, fromMaxZ);
    }

    /**
     * Moves the center.
     *
     * @javaSource WorldBorder.setCenter
     */
    public setCenter(x: number, z: number): void {
        this.centerX = x;
        this.centerZ = z;
        this.listener({ kind: 'center', x, z });
    }

    /**
     * Sets the size at once, stopping any change.
     *
     * @javaSource WorldBorder.setSize
     */
    public setSize(size: number): void {
        this.extent = { kind: 'static', size };
        this.listener({ kind: 'size', size });
    }

    /**
     * Starts a change from one size to another over some ticks.
     *
     * @javaSource WorldBorder.lerpSizeBetween
     */
    public lerpSizeBetween(from: number, to: number, ticks: number): void {
        this.extent = this.movingExtent(from, to, ticks);
        this.listener({ kind: 'lerpSize', from, to, ticks });
    }

    /**
     * @javaSource WorldBorder.setDamagePerBlock
     */
    public setDamagePerBlock(damage: number): void {
        this.damagePerBlock = damage;
    }

    /**
     * @javaSource WorldBorder.setSafeZone
     */
    public setSafeZone(blocks: number): void {
        this.safeZone = blocks;
    }

    /**
     * @javaSource WorldBorder.setWarningTime
     */
    public setWarningTime(ticks: number): void {
        this.warningTime = ticks;
        this.listener({ kind: 'warningTime', ticks });
    }

    /**
     * @javaSource WorldBorder.setWarningBlocks
     */
    public setWarningBlocks(blocks: number): void {
        this.warningBlocks = blocks;
        this.listener({ kind: 'warningBlocks', blocks });
    }

    /**
     * The damage a player standing in `box` at `x`, `z` takes this tick, or 0 inside the border
     * or its buffer: a point of damage for each block past the buffer, times the damage per
     * block, and at least 1.
     *
     * @javaSee LivingEntity.baseTick
     */
    public damageAt(box: HorizontalBox, x: number, z: number): number {
        if (this.isBoxWithinBounds(box)) return 0;
        const past = this.getDistanceToBorder(x, z) + this.safeZone;
        if (past >= 0 || this.damagePerBlock <= 0) return 0;
        return Math.max(1, Math.floor(-past * this.damagePerBlock));
    }
}
