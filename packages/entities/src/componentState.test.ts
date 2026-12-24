import type { ComponentFactory } from '@jsprismarine/content';
import { accepted } from '@jsprismarine/content';
import { describe, expect, it } from 'vitest';

import type { ComponentStateWrite } from './componentState';
import { ComponentStates, defineComponentState, isComponentStateRecord, stateField } from './componentState';
import { observing, tickThenUndo } from './componentState.test.helper';
import { createEntityComponentRegistry } from './components';
import type { EntityInstance } from './entityInstance';
import { EntityTypes } from './entityTypes';
import type { EntityHooks } from './hooks';

const COUNTER = defineComponentState('test:counter', {
    count: stateField.number,
    seen: stateField.list(stateField.id),
    last: stateField.nullable(stateField.boolean)
});

/** A component that counts its ticks through the slot. */
const counter: ComponentFactory<EntityHooks, undefined> = {
    name: 'test:counter',
    hooks: ['onInitialize', 'onTick'],
    schema: () => accepted(undefined),
    create: () => ({
        onInitialize: (entity) => entity.componentState.set(COUNTER, { count: 0, seen: [], last: null }),
        onTick: (entity) => {
            const state = entity.componentState.get(COUNTER);
            if (state === undefined) return;
            entity.componentState.set(COUNTER, { ...state, count: state.count + 1, last: state.count % 2 === 0 });
        }
    })
};

const definition = {
    format_version: '1.26.50',
    'minecraft:entity': {
        description: { identifier: 'test:counted' },
        components: { 'minecraft:physics': {} },
        component_groups: { 'test:counting': { 'test:counter': {} } },
        events: {
            'test:start': { add: { component_groups: ['test:counting'] } },
            'test:stop': { remove: { component_groups: ['test:counting'] } }
        }
    }
};

const spawn = (writes: ComponentStateWrite[] = []): EntityInstance => {
    const components = createEntityComponentRegistry();
    components.register(counter);
    const types = new EntityTypes({ components });
    types.load([{ data: definition, pack: 'test', path: 'entities/counted.json' }]);
    return types.spawn('test:counted', { environment: observing(writes) });
};

const start = (entity: EntityInstance): void => {
    entity.fire('test:start');
    entity.tick();
};

describe('ComponentStates', () => {
    it('reads back what a component wrote, through its declared key', () => {
        const entity = spawn();
        start(entity);
        entity.tick();
        entity.tick();

        expect(entity.componentState.get(COUNTER)).toEqual({ count: 3, seen: [], last: true });
    });

    it('reports every write with its before and after values', () => {
        const writes: ComponentStateWrite[] = [];
        const entity = spawn(writes);
        start(entity);

        expect(writes).toEqual([
            { component: 'test:counter', before: null, after: { count: 0, seen: [], last: null } },
            {
                component: 'test:counter',
                before: { count: 0, seen: [], last: null },
                after: { count: 1, seen: [], last: true }
            }
        ]);
    });

    it('reports nothing for a write that leaves the state as it was', () => {
        const writes: ComponentStateWrite[] = [];
        const entity = spawn(writes);
        start(entity);
        writes.length = 0;
        const state = entity.componentState.get(COUNTER);
        if (state !== undefined) entity.componentState.set(COUNTER, { ...state, seen: [...state.seen] });
        entity.componentState.write('minecraft:physics', null);

        expect(writes).toEqual([]);
        expect(entity.componentState.get(COUNTER)).toBe(state);
    });

    it('freezes written values, so a reported before-value cannot change afterwards', () => {
        const writes: ComponentStateWrite[] = [];
        const entity = spawn(writes);
        start(entity);

        expect(Object.isFrozen(writes[0]?.after)).toBe(true);
        expect(Object.isFrozen(entity.componentState.get(COUNTER)?.seen)).toBe(true);
    });

    it('freezes what a frozen value holds', () => {
        const entity = spawn();
        start(entity);
        entity.componentState.set(COUNTER, Object.freeze({ count: 2, seen: ['a'], last: null }));

        expect(Object.isFrozen(entity.componentState.get(COUNTER)?.seen)).toBe(true);
    });

    it('returns to the exact earlier slot when the writes are undone in reverse', () => {
        const writes: ComponentStateWrite[] = [];
        const entity = spawn(writes);
        start(entity);
        const run = tickThenUndo(entity, writes, 5);

        expect(run.writes).toHaveLength(5);
        expect(run.ticked).not.toEqual(run.before);
        expect(run.undone).toEqual(run.before);
    });

    it('clears the state of a component that leaves the active set, and reports it', () => {
        const writes: ComponentStateWrite[] = [];
        const entity = spawn(writes);
        start(entity);
        writes.length = 0;
        entity.fire('test:stop');
        entity.tick();

        expect([...entity.componentState.entries()]).toEqual([]);
        expect(writes).toEqual([
            { component: 'test:counter', before: { count: 1, seen: [], last: true }, after: null }
        ]);
    });

    it('refuses a host write that does not match the declared shape', () => {
        const writes: ComponentStateWrite[] = [];
        const entity = spawn(writes);
        start(entity);
        writes.length = 0;

        expect(entity.componentState.write('test:counter', { count: 'three' })).toBe(false);
        expect(entity.componentState.get(COUNTER)?.count).toBe(1);
        expect(writes).toEqual([]);
    });

    it('refuses a number a JSON record cannot keep', () => {
        const entity = spawn();
        start(entity);

        for (const count of [Number.POSITIVE_INFINITY, Number.NaN]) {
            entity.componentState.set(COUNTER, { count, seen: [], last: null });
            expect(entity.componentState.get(COUNTER)?.count).toBe(1);
        }
        expect(stateField.number(Number.NEGATIVE_INFINITY)).toBe(false);
    });

    it('refuses an id a JSON record cannot keep', () => {
        const entity = spawn();
        start(entity);

        entity.componentState.set(COUNTER, { count: 1, seen: [Number.POSITIVE_INFINITY], last: null });
        expect(entity.componentState.get(COUNTER)?.seen).toEqual([]);
        expect(stateField.id(Number.NaN)).toBe(false);
        expect(stateField.id(7)).toBe(true);
        expect(stateField.id('7')).toBe(true);
    });

    it('saves active declared components, with null for one that holds no state', () => {
        const entity = spawn();
        start(entity);

        expect(entity.componentState.snapshot()).toEqual({ 'test:counter': { count: 1, seen: [], last: true } });

        entity.componentState.clear(COUNTER);

        expect(entity.componentState.snapshot()).toEqual({ 'test:counter': null });
    });

    it('restores a saved form over the initialized state, skipping inactive or malformed entries', () => {
        const saved = spawn();
        start(saved);
        for (let tick = 0; tick < 4; tick += 1) saved.tick();
        const form = JSON.parse(JSON.stringify(saved.componentState.snapshot()));

        const restored = spawn();
        expect(restored.componentState.restore(form)).toEqual([]);
        expect([...restored.componentState.entries()]).toEqual([]);

        start(restored);
        const skipped = restored.componentState.restore({
            ...form,
            'test:counter': { count: 'five' },
            'minecraft:physics': { anything: 1 }
        });
        expect(skipped).toEqual(['test:counter']);
        expect(restored.componentState.get(COUNTER)?.count).toBe(1);

        restored.componentState.restore(form);
        expect(restored.componentState.get(COUNTER)).toEqual(saved.componentState.get(COUNTER));
    });

    it('rejects two declarations for one component name', () => {
        const entity = spawn();
        const other = defineComponentState('test:counter', { count: stateField.number });

        entity.componentState.get(COUNTER);

        expect(() => entity.componentState.get(other)).toThrow('declares its component state twice');
    });

    it('checks a held state against its declaration once, however often it is read', () => {
        let checks = 0;
        const checked = defineComponentState('test:checked', {
            count: (value: unknown): value is number => {
                checks += 1;
                return typeof value === 'number';
            }
        });
        const states = new ComponentStates({ hasComponent: () => true, written: () => undefined });

        states.set(checked, { count: 1 });
        for (let read = 0; read < 5; read += 1) expect(states.get(checked)).toEqual({ count: 1 });
        expect(checks).toBe(1);

        states.write('test:checked', { count: 2 });
        for (let read = 0; read < 5; read += 1) expect(states.get(checked)).toEqual({ count: 2 });
        expect(checks).toBe(2);
    });

    it('checks only the fields a new state does not share with the one before it', () => {
        const asked: unknown[] = [];
        const held = defineComponentState('test:held', {
            stack: (value: unknown): value is { readonly name: string } => {
                asked.push(value);
                return isComponentStateRecord(value) && typeof value['name'] === 'string';
            },
            age: stateField.number
        });
        const states = new ComponentStates({ hasComponent: () => true, written: () => undefined });
        states.set(held, { stack: { name: 'stone' }, age: 1 });
        const { stack } = states.get(held)!;

        states.set(held, { stack, age: 2 });
        expect(states.write('test:held', { stack, age: 'old' })).toBe(false);
        expect(asked).toHaveLength(1);

        // Another object is looked at, whatever it holds.
        expect(states.write('test:held', { stack: { name: 3 }, age: 2 })).toBe(false);
        expect(states.write('test:held', { stack: { name: 'stone' }, age: 3 })).toBe(true);
        expect(asked).toHaveLength(3);

        // A state that was taken away vouches for nothing.
        states.clear(held);
        states.set(held, { stack, age: 4 });
        expect(asked).toHaveLength(4);
        expect(states.get(held)).toEqual({ stack: { name: 'stone' }, age: 4 });
    });

    it('checks a state a host wrote before the component declared it', () => {
        const states = new ComponentStates({ hasComponent: () => true, written: () => undefined });
        const mistaken = defineComponentState('test:mistaken', { count: stateField.number });
        const declared = defineComponentState('test:declared', { count: stateField.number });

        states.write('test:mistaken', { count: 'three' });
        states.write('test:declared', { count: 3 });

        expect(states.get(mistaken)).toBeUndefined();
        expect(states.get(mistaken)).toBeUndefined();
        expect(states.get(declared)).toEqual({ count: 3 });
        states.set(mistaken, { count: 4 });
        expect(states.get(mistaken)).toEqual({ count: 4 });
    });

    it('freezes a new state that takes parts over from the one before it', () => {
        const states = new ComponentStates({ hasComponent: () => true, written: () => undefined });
        states.write('test:parts', { kept: { list: ['a'] }, moved: { list: ['b'] } });
        const before = Object.fromEntries(states.entries())['test:parts'];

        states.write('test:parts', { kept: before!.kept!, renamed: before!.moved!, fresh: { list: ['c'] } });
        const after = Object.fromEntries(states.entries())['test:parts'];

        expect(after).toEqual({ kept: { list: ['a'] }, renamed: { list: ['b'] }, fresh: { list: ['c'] } });
        expect(after!.kept).toBe(before!.kept);
        const frozenDown = (value: unknown): boolean =>
            typeof value !== 'object' ||
            value === null ||
            (Object.isFrozen(value) && Object.values(value).every(frozenDown));
        expect(frozenDown(after)).toBe(true);
    });

    it('lists the held states in the order each was first written, a cleared one last once it is back', () => {
        const states = new ComponentStates({ hasComponent: () => true, written: () => undefined });
        for (const component of ['test:c', 'test:a', 'test:b']) states.write(component, { count: 1 });
        states.write('test:c', { count: 2 });
        const names = () => [...states.entries()].map(([component]) => component);

        expect(names()).toEqual(['test:c', 'test:a', 'test:b']);
        states.write('test:c', null);
        expect(names()).toEqual(['test:a', 'test:b']);
        states.write('test:c', { count: 3 });
        expect(names()).toEqual(['test:a', 'test:b', 'test:c']);
    });
});

describe('isComponentStateRecord', () => {
    it('accepts plain data and refuses class instances and functions', () => {
        expect(isComponentStateRecord({ a: 1, b: [true, null, 'x'], c: { d: 2 } })).toBe(true);
        expect(isComponentStateRecord({ a: new Set() })).toBe(false);
        expect(isComponentStateRecord({ a: () => 1 })).toBe(false);
        expect(isComponentStateRecord({ a: undefined })).toBe(false);
        expect(isComponentStateRecord({ a: { b: [Number.NaN] } })).toBe(false);
        expect(isComponentStateRecord(null)).toBe(false);
        expect(isComponentStateRecord([1])).toBe(false);
    });
});
