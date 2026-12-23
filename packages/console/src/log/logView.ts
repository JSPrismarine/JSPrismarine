import type { MouseEvent, Selection } from '@opentui/core';
import { BoxRenderable, MouseButton, TextBuffer, TextRenderable } from '@opentui/core';
import type { ConsoleContext } from '../context';
import { columns, sliceColumns } from '../text';
import { LEVEL_TOKEN_WIDTH } from '../theme/styled';
import { formatLogLine } from './logLine';
import { NAMESPACE_WIDTH } from './logLine';
import type { FormattedLogLine, LevelStyle } from './logLine';
import type { LogStore } from './logStore';
import { LogWindow } from './logWindow';
import { sourceLocationAtColumn, sourceLocationFromNamespace } from './sourceLocation';
import type { SourceLocation } from './sourceLocation';
import type { StoredRecord } from './types';
import { clickAt } from '../theme/component';
import type { TextClick } from '../theme/component';

/** Inputs for {@link createLogView}. */
export interface LogViewProps {
    /** Source of records; the view repaints on every change. */
    store: LogStore;
    /** Wrap messages instead of truncating them. Defaults to false. */
    wrap?: boolean;
    /** Show the namespace column. Defaults to true. */
    showNamespace?: boolean;
    /** Level column style. Defaults to `full`. */
    levelStyle?: LevelStyle;
    /** Called when the user clicks the log pane. */
    onFocus?(): void;
    /** Opens the file and line under Ctrl-click or Alt-click when the record contains a source location. */
    onOpenSourceLocation?(location: SourceLocation): void;
    /** Runs the click or insertion of a text component under a plain click or shift-click. */
    onTextClick?(click: TextClick, shift: boolean): void;
}

/**
 * The log pane. Adjacent identical log and raw records collapse into one row with a repeat count.
 * Scrolling toward older rows pauses follow; `toBottom` resumes it.
 */
export interface LogView {
    renderable: BoxRenderable;
    /** Scrolls by `rows`; negative scrolls toward older rows. */
    scrollBy(rows: number): void;
    pageUp(): void;
    pageDown(): void;
    toTop(): void;
    toBottom(): void;
    /** Scrolls the visible record at `index` into view, moving as little as possible. */
    scrollTo(index: number): void;
    /** Hides every record shown so far without touching the store; later records paint from the top. */
    clearView(): void;
    /** Returns selected log text with soft wraps and visual indentation removed. */
    getSelectedText(): string;
    /** Whether `selection` covers log rows and nothing else, so it is text the user meant to take from the log. */
    isLogSelection(selection: Selection): boolean;
    setWrap(wrap: boolean): void;
    setShowNamespace(show: boolean): void;
    setLevelStyle(style: LevelStyle): void;
    /** Marks occurrences of `query` in visible messages; `undefined` clears the marks. */
    setSearchHighlight(query: string | undefined): void;
    /** Unsubscribes from the store and destroys the renderables. */
    dispose(): void;
}

const WHEEL_ROWS = 3;

interface PaintedRow {
    record: StoredRecord;
    line: FormattedLogLine;
    text: string;
}

interface DisplayGroup {
    record: StoredRecord;
    records: StoredRecord[];
    start: number;
    end: number;
}

function canRepeat(record: StoredRecord): boolean {
    return record.kind === 'log' || record.kind === 'raw';
}

function sameRepeatedLine(left: StoredRecord, right: StoredRecord): boolean {
    if (left.kind === 'log' && right.kind === 'log') {
        return (
            left.generation === right.generation &&
            left.level === right.level &&
            left.namespace === right.namespace &&
            left.message === right.message
        );
    }
    if (left.kind === 'raw' && right.kind === 'raw') {
        return left.generation === right.generation && left.stream === right.stream && left.message === right.message;
    }
    return false;
}

function groupRecords(records: readonly StoredRecord[], repeatBoundary: number): DisplayGroup[] {
    const groups: DisplayGroup[] = [];
    records.forEach((record, index) => {
        const previous = groups.at(-1);
        if (
            previous !== undefined &&
            index !== repeatBoundary &&
            canRepeat(record) &&
            sameRepeatedLine(previous.record, record)
        ) {
            previous.record = record;
            previous.records.push(record);
            previous.end = index + 1;
            return;
        }
        groups.push({ record, records: [record], start: index, end: index + 1 });
    });
    return groups;
}

/**
 * Creates a windowed log view: a box holding one row per visible record group plus a badge,
 * regardless of how many records the store holds. Rows are repainted from the store's visible
 * list on change and on resize, coalesced into one repaint per animation frame.
 */
export function createLogView(ctx: Pick<ConsoleContext, 'renderer' | 'theme'>, props: LogViewProps): LogView {
    const { renderer, theme } = ctx;
    const { store } = props;
    let wrap = props.wrap ?? false;
    let showNamespace = props.showNamespace ?? true;
    let levelStyle = props.levelStyle ?? 'full';
    let highlight: string | undefined;
    let repeatBoundary = 0;
    let dataChanged = false;
    let listReset = false;
    let visibleEvictions = 0;
    let displayGroups = groupRecords(store.visible(), repeatBoundary);
    let paintedRows: PaintedRow[] = [];
    /** Formatted rows per group under the layout named by `layoutKey`; replaced when the layout changes. */
    let formatted = new WeakMap<DisplayGroup, PaintedRow[]>();
    let layoutKey = '';

    const rows: { box: BoxRenderable; text: TextRenderable }[] = [];
    let scheduledFrame: number | undefined;
    /** Where the last left-button press landed, so a release on the same cell can count as a click. */
    let textPress: { x: number; y: number } | undefined;

    const renderable = new BoxRenderable(renderer, {
        id: 'log-view',
        width: '100%',
        flexGrow: 1,
        flexShrink: 1,
        flexDirection: 'column',
        overflow: 'hidden',
        onMouseDown(event: MouseEvent) {
            if (event.button === MouseButton.LEFT) props.onFocus?.();
        },
        onMouseScroll(event: MouseEvent) {
            const direction = event.scroll?.direction;
            if (direction === 'up') scrollBy(-WHEEL_ROWS);
            else if (direction === 'down') scrollBy(WHEEL_ROWS);
        },
        onSizeChange() {
            syncPool();
            schedule();
        }
    });

    const badge = new TextRenderable(renderer, {
        id: 'log-badge',
        position: 'absolute',
        bottom: 0,
        right: 1,
        zIndex: 1,
        height: 1,
        visible: false,
        fg: theme.accent,
        bg: theme.surface
    });
    renderable.add(badge);

    const paneWidth = () => (renderable.width > 0 ? renderable.width : renderer.width);

    /** Formats a group under the current layout. The window measures with it and paint draws with it. */
    function formatGroup(group: DisplayGroup): PaintedRow[] {
        const width = Math.max(1, paneWidth() - 1);
        const key = `${width}|${wrap}|${showNamespace}|${levelStyle}|${highlight ?? ''}`;
        if (key !== layoutKey) {
            layoutKey = key;
            formatted = new WeakMap();
        }
        let lines = formatted.get(group);
        if (lines === undefined) {
            const options = {
                width,
                wrap,
                showNamespace,
                levelStyle,
                theme,
                highlight,
                repeatCount: group.records.length
            };
            lines = formatLogLine(group.record, options).map((line) => ({
                record: group.record,
                line,
                text: line.chunks.map((chunk) => chunk.text).join('')
            }));
            formatted.set(group, lines);
        }
        return lines;
    }

    // Scrolling moves by painted rows, so a wrapped or multi-line record scrolls through row by row.
    const window = new LogWindow(1, (index) => formatGroup(displayGroups[index]!).length);
    window.onReset(displayGroups.length);

    function syncPool(): void {
        const height = Math.max(0, renderable.height);
        while (rows.length > height) {
            const row = rows.pop()!;
            renderable.remove(row.box);
            row.box.destroyRecursively();
        }
        while (rows.length < height) {
            const index = rows.length;
            const box = new BoxRenderable(renderer, {
                id: `log-row-${index}`,
                width: '100%',
                height: 1,
                flexDirection: 'row',
                border: ['left'],
                borderColor: theme.background,
                backgroundColor: theme.background,
                overflow: 'hidden'
            });
            const text = new TextRenderable(renderer, {
                id: `log-row-text-${index}`,
                width: '100%',
                height: 1,
                wrapMode: 'none',
                onMouseDown(event) {
                    if (event.button === MouseButton.LEFT) textPress = { x: event.x, y: event.y };
                    openSourceAtRow(index, event);
                },
                onMouseUp(event) {
                    clickTextAtRow(index, event);
                }
            });
            box.add(text);
            renderable.add(box, rows.length);
            rows.push({ box, text });
        }
        if (height > 0 && height !== window.height) window.onResize(height);
    }

    function schedule(): void {
        if (scheduledFrame !== undefined) return;
        scheduledFrame = renderer.requestAnimationFrame(() => {
            scheduledFrame = undefined;
            paint();
        });
    }

    function updateDisplayGroups(): void {
        if (!dataChanged) return;
        const visible = store.visible();
        if (listReset) {
            repeatBoundary = 0;
            displayGroups = groupRecords(visible, repeatBoundary);
            window.onReset(displayGroups.length);
        } else {
            repeatBoundary = Math.max(0, repeatBoundary - visibleEvictions);
            const nextGroups = groupRecords(visible, repeatBoundary);
            const surviving = new Set(visible);
            const evictedGroups = displayGroups.filter(
                (group) => !group.records.some((record) => surviving.has(record))
            ).length;
            const appendedGroups = Math.max(0, nextGroups.length - (displayGroups.length - evictedGroups));
            // The window measures the new list while it re-anchors, so swap it in first.
            displayGroups = nextGroups;
            window.onAppended(appendedGroups, evictedGroups);
        }
        dataChanged = false;
        listReset = false;
        visibleEvictions = 0;
    }

    function paint(): void {
        if (rows.length === 0) return;
        updateDisplayGroups();
        // Wrap, width or column changes alter how many rows each group paints.
        window.onRemeasure();
        const lines = window.slice(displayGroups).flatMap(formatGroup);
        const painted = lines.slice(window.rowOffset, window.rowOffset + rows.length);
        paintedRows = painted;
        rows.forEach((row, index) => {
            const record = painted[index]?.record;
            const level =
                record?.kind === 'log'
                    ? record.level
                    : record?.kind === 'raw' && record.stream === 'stderr'
                      ? 'error'
                      : record?.kind === 'dropped'
                        ? 'warn'
                        : undefined;
            row.box.borderColor = level === 'error' ? theme.error : level === 'warn' ? theme.warn : theme.background;
            row.box.backgroundColor = level === 'error' ? theme.errorBackground : theme.background;
            row.text.content = painted[index]?.line ?? '';
        });
        badge.visible = window.unread > 0;
        if (window.unread > 0) badge.content = ` ▼ ${window.unread} new lines · End to follow `;
    }

    const unsubscribe = store.onChange((change) => {
        dataChanged = true;
        if (change.type === 'append') visibleEvictions += change.evicted;
        else listReset = true;
        schedule();
    });

    function openSourceAtRow(index: number, event: MouseEvent): void {
        if (
            event.button !== MouseButton.LEFT ||
            (!event.modifiers.ctrl && !event.modifiers.alt) ||
            props.onOpenSourceLocation === undefined
        ) {
            return;
        }

        const painted = paintedRows[index];
        if (painted === undefined) return;
        const column = event.x - renderable.x - 1;
        let location: SourceLocation | undefined;

        if (painted.line.sourceStart === 0 && painted.record.kind === 'log' && showNamespace) {
            const levelWidth = levelStyle === 'full' ? LEVEL_TOKEN_WIDTH : 1;
            const namespaceStart = 9 + levelWidth + 1;
            if (column >= namespaceStart && column < namespaceStart + NAMESPACE_WIDTH) {
                location = sourceLocationFromNamespace(painted.record.namespace);
            }
        }
        if (column >= painted.line.contentStart && column < columns(painted.text)) {
            location ??= sourceLocationAtColumn(
                painted.line.sourceText,
                painted.line.sourceStart + column - painted.line.contentStart
            );
        }
        if (location === undefined) return;

        event.preventDefault();
        props.onOpenSourceLocation(location);
    }

    function clickTextAtRow(index: number, event: MouseEvent): void {
        const press = textPress;
        textPress = undefined;
        if (event.button !== MouseButton.LEFT || event.modifiers.ctrl || event.modifiers.alt) return;
        if (props.onTextClick === undefined) return;
        // A click that moved is a selection, not a component click. OpenTUI marks mouse-up as
        // dragging even when the pointer stayed put, so compare the press and release cells.
        if (press === undefined || press.x !== event.x || press.y !== event.y) return;

        const painted = paintedRows[index];
        if (painted === undefined) return;
        const column = event.x - renderable.x - 1;
        if (column < painted.line.contentStart || column >= columns(painted.text)) return;
        const source = painted.line.sourceStart + column - painted.line.contentStart;
        const hit = clickAt(painted.line.clicks, source);
        if (hit === undefined) return;

        event.preventDefault();
        props.onTextClick(hit, event.modifiers.shift === true);
    }

    function scrollBy(count: number): void {
        window.scrollBy(count);
        schedule();
    }

    return {
        renderable,
        scrollBy,
        pageUp() {
            window.pageUp();
            schedule();
        },
        pageDown() {
            window.pageDown();
            schedule();
        },
        toTop() {
            window.toTop();
            schedule();
        },
        toBottom() {
            window.toBottom();
            schedule();
        },
        scrollTo(index) {
            const groupIndex = displayGroups.findIndex((group) => index >= group.start && index < group.end);
            window.scrollTo(groupIndex < 0 ? index : groupIndex);
            schedule();
        },
        clearView() {
            updateDisplayGroups();
            repeatBoundary = store.visible().length;
            window.clear();
            schedule();
        },
        isLogSelection(selection) {
            const { selectedRenderables } = selection;
            return (
                selectedRenderables.length > 0 &&
                selectedRenderables.every((selected) => rows.some((row) => row.text === selected))
            );
        },
        getSelectedText() {
            const selection = renderer.getSelection();
            if (!selection) return '';
            if (selection.selectedRenderables.some((selected) => !rows.some((row) => row.text === selected))) {
                return selection.getSelectedText();
            }
            const parts: string[] = [];
            let previous: { record: StoredRecord; end: number } | undefined;
            const buffer = TextBuffer.create(renderer.widthMethod, renderer.nativeScene);
            try {
                rows.forEach((row, index) => {
                    const bounds = row.text.getSelection();
                    const painted = paintedRows[index];
                    if (!bounds || !painted) return;
                    const { line, record } = painted;
                    // OpenTUI selections count display cells; source mappings count code points.
                    buffer.setText(painted.text);
                    const startColumn = columns(buffer.getTextRange(0, bounds.start));
                    const endColumn = columns(buffer.getTextRange(0, bounds.end));
                    const start = line.sourceStart + Math.max(0, startColumn - line.contentStart);
                    let end = Math.min(line.sourceEnd, line.sourceStart + Math.max(0, endColumn - line.contentStart));
                    if (end <= start) return;
                    // A wrap that breaks on a trailing space leaves it after the last row; a
                    // selection to the end of the record keeps it. Whitespace that a later row
                    // or line of the record shows is that row's to copy, not this one's.
                    const rest = sliceColumns(line.sourceText, end);
                    const lastRow = !paintedRows.some(
                        (other, otherIndex) => otherIndex > index && other?.record === record
                    );
                    if (end === line.sourceEnd && lastRow && rest.trim() === '' && !rest.includes('\n')) {
                        end = columns(line.sourceText);
                    }
                    if (previous) {
                        parts.push(
                            previous.record === record ? sliceColumns(line.sourceText, previous.end, start) : '\n'
                        );
                    }
                    parts.push(sliceColumns(line.sourceText, start, end));
                    previous = { record, end };
                });
                return parts.join('');
            } finally {
                buffer.destroy();
            }
        },
        setWrap(value) {
            wrap = value;
            schedule();
        },
        setShowNamespace(value) {
            showNamespace = value;
            schedule();
        },
        setLevelStyle(style) {
            levelStyle = style;
            schedule();
        },
        setSearchHighlight(query) {
            highlight = query === '' ? undefined : query;
            schedule();
        },
        dispose() {
            unsubscribe();
            if (scheduledFrame !== undefined) renderer.cancelAnimationFrame(scheduledFrame);
            renderable.destroyRecursively();
        }
    };
}
