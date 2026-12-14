import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProgressTooltip,
  calculateProgressPercent,
  collectDescendantTodoStats,
  extractPlainTextFromRichText,
  formatProgressLabel,
  type TodoInspectionTarget,
  type TodoStatusValue,
} from '../src/utils/todoStats.ts';

function makeMockRem(opts: {
  id: string;
  status?: TodoStatusValue;
  text?: any[];
  children?: TodoInspectionTarget[];
  lazyEmptyChildrenField?: boolean;
  throwOnStatus?: boolean;
}): TodoInspectionTarget {
  const directChildren = opts.children ?? [];
  const collectDescendants = (nodes: TodoInspectionTarget[]): TodoInspectionTarget[] => {
    const out: TodoInspectionTarget[] = [];
    for (const node of nodes) {
      out.push(node);
      if ('__descendants' in node && Array.isArray((node as any).__descendants)) {
        out.push(...((node as any).__descendants as TodoInspectionTarget[]));
      }
    }
    return out;
  };

  const rem: TodoInspectionTarget & { __descendants?: TodoInspectionTarget[] } = {
    _id: opts.id,
    children: opts.lazyEmptyChildrenField ? [] : directChildren.map((c) => c._id),
    text: opts.text ?? [opts.id],
    getChildrenRem: async () => directChildren,
    getDescendants: async () => collectDescendants(directChildren),
    getTodoStatus: async () => {
      if (opts.throwOnStatus) {
        throw new Error('Status unavailable');
      }
      return opts.status;
    },
  };

  rem.__descendants = collectDescendants(directChildren);
  return rem;
}

describe('calculateProgressPercent', () => {
  it('handles empty, partial, full, and out-of-range values', () => {
    assert.equal(calculateProgressPercent(0, 0), 0);
    assert.equal(calculateProgressPercent(0, 5), 0);
    assert.equal(calculateProgressPercent(2, 5), 40);
    assert.equal(calculateProgressPercent(2, 3), 67);
    assert.equal(calculateProgressPercent(5, 5), 100);
    assert.equal(calculateProgressPercent(7, 5), 100);
    assert.equal(calculateProgressPercent(-2, 5), 0);
  });
});

describe('formatProgressLabel', () => {
  it('formats count, percent, both, and ring-only labels', () => {
    const stats = { done: 3, total: 4 };
    assert.equal(formatProgressLabel(stats, 'count'), '3/4');
    assert.equal(formatProgressLabel(stats, 'percent'), '75%');
    assert.equal(formatProgressLabel(stats, 'both'), '3/4 · 75%');
    assert.equal(formatProgressLabel(stats, 'ring-only'), '');
  });
});

describe('buildProgressTooltip', () => {
  it('builds clear descriptions for bullet and document contexts', () => {
    assert.equal(buildProgressTooltip({ done: 0, total: 0 }, 'descendants', false), 'No child to-dos');
    assert.equal(
      buildProgressTooltip({ done: 2, total: 5 }, 'direct', false),
      '2 of 5 direct child to-dos completed (40%)'
    );
    assert.equal(
      buildProgressTooltip({ done: 4, total: 4 }, 'descendants', true),
      'All 4 document to-dos completed (100%)'
    );
  });
});

describe('extractPlainTextFromRichText', () => {
  it('extracts text from strings, formatted elements, and rem references', () => {
    assert.equal(extractPlainTextFromRichText(undefined), '');
    assert.equal(
      extractPlainTextFromRichText([
        'Buy ',
        { i: 'm', text: 'groceries' },
        ' for ',
        { i: 'q', _id: 'rem-123' },
      ]),
      'Buy groceries for [ref]'
    );
    assert.equal(extractPlainTextFromRichText([{ i: 'm', url: 'https://remnote.com' }]), 'https://remnote.com');
  });
});

describe('collectDescendantTodoStats', () => {
  it('still fetches children when rem.children is lazily empty in the client cache', async () => {
    const sub1 = makeMockRem({ id: 'sub1', status: 'Unfinished', text: ['Sub Task1'] });
    const sub2 = makeMockRem({ id: 'sub2', status: 'Finished', text: ['Sub Task2'] });
    const task1 = makeMockRem({
      id: 'task1',
      status: 'Unfinished',
      children: [sub1, sub2],
      lazyEmptyChildrenField: true,
    });

    const directRes = await collectDescendantTodoStats(task1, 'direct', false);
    assert.deepEqual(directRes.stats, { done: 1, total: 2 });
    assert.equal(directRes.hasChildren, true);

    const descRes = await collectDescendantTodoStats(task1, 'descendants', false);
    assert.deepEqual(descRes.stats, { done: 1, total: 2 });
    assert.equal(descRes.hasChildren, true);
  });

  it('returns empty stats when a leaf rem genuinely has no children', async () => {
    const leaf = makeMockRem({ id: 'leaf', status: 'Finished', children: [] });
    const res = await collectDescendantTodoStats(leaf, 'direct', true);
    assert.deepEqual(res.stats, { done: 0, total: 0 });
    assert.equal(res.hasChildren, false);
    assert.equal(res.hasAnyNestedTodos, false);
    assert.deepEqual(res.trackedIds, ['leaf']);
  });

  it('counts only direct child todos in direct mode and nested todos in descendants mode', async () => {
    const grandchild1 = makeMockRem({ id: 'gc1', status: 'Finished', text: ['Subtask done'] });
    const grandchild2 = makeMockRem({ id: 'gc2', status: 'Unfinished', text: ['Subtask open'] });
    const childGroup = makeMockRem({
      id: 'c1',
      status: undefined,
      children: [grandchild1, grandchild2],
    });
    const childTodo = makeMockRem({ id: 'c2', status: 'Finished', text: ['Direct done'] });
    const childNote = makeMockRem({ id: 'c3', status: undefined, text: ['Plain note'] });
    const parent = makeMockRem({
      id: 'parent',
      status: 'Unfinished',
      children: [childGroup, childTodo, childNote],
    });

    const direct = await collectDescendantTodoStats(parent, 'direct', true);
    assert.deepEqual(direct.stats, { done: 1, total: 1 });
    assert.equal(direct.items.length, 1);
    assert.equal(direct.items[0].id, 'c2');

    const recursive = await collectDescendantTodoStats(parent, 'descendants', true);
    assert.deepEqual(recursive.stats, { done: 2, total: 3 });
    assert.deepEqual(
      recursive.items.map((x) => ({ id: x.id, done: x.done })),
      [
        { id: 'gc1', done: true },
        { id: 'gc2', done: false },
        { id: 'c2', done: true },
      ]
    );
  });

  it('detects nested fallback todos when direct mode has 0 direct todos without re-reading direct children', async () => {
    let sectionStatusCalls = 0;
    const sub = makeMockRem({ id: 'sub', status: 'Unfinished', text: ['Nested task'] });
    const section: TodoInspectionTarget & { __descendants?: TodoInspectionTarget[] } = {
      _id: 'sec',
      children: ['sub'],
      text: ['Section'],
      getChildrenRem: async () => [sub],
      getDescendants: async () => [sub],
      getTodoStatus: async () => {
        sectionStatusCalls += 1;
        return undefined;
      },
    };
    section.__descendants = [sub];
    const doc = makeMockRem({ id: 'doc', children: [section] });

    const res = await collectDescendantTodoStats(doc, 'direct', true, true);
    assert.deepEqual(res.stats, { done: 0, total: 0 });
    assert.equal(res.hasAnyNestedTodos, true);
    assert.equal(sectionStatusCalls, 1);
  });

  it('deduplicates rems, ignores target rem if returned, handles status errors, and batches >40 items', async () => {
    const children: TodoInspectionTarget[] = [];
    for (let i = 0; i < 65; i++) {
      children.push(
        makeMockRem({
          id: `item-${i}`,
          status: i % 3 === 0 ? 'Finished' : i % 3 === 1 ? 'Unfinished' : undefined,
          throwOnStatus: i === 5,
        })
      );
    }

    const parent: TodoInspectionTarget = {
      _id: 'doc-1',
      children: children.map((c) => c._id),
      getChildrenRem: async () => [parent, ...children, children[0]],
      getDescendants: async () => [parent, ...children, children[0]],
      getTodoStatus: async () => 'Finished',
    };

    const res = await collectDescendantTodoStats(parent, 'descendants', false);
    assert.deepEqual(res.stats, { done: 22, total: 44 });
    assert.deepEqual(res.items, []);
    assert.equal(res.trackedIds.length, 66);
  });
});
