import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

if (typeof globalThis.self === 'undefined') {
  globalThis.self = globalThis;
}

const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const { AppEvents, BuiltInPowerupCodes } = require('@remnote/plugin-sdk');

function loadTsModule(relativePath) {
  const entry = path.resolve(process.cwd(), relativePath);
  const result = esbuild.buildSync({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    external: ['react', 'react-dom', '@remnote/plugin-sdk'],
  });
  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', code);
  fn(mod.exports, require, mod);
  return mod.exports;
}

const { CSS_IDS, DEFAULT_SETTINGS, SETTING_IDS, STORAGE_KEYS } = loadTsModule('src/constants.ts');
const { collectOpenPaneTodoSnapshots, createBulletCssSyncController } = loadTsModule(
  'src/lib/bulletCssSync.ts'
);
const { buildBulletProgressCSS, buildProgressRingSvgDataUrl, computeBulletTodoStatsMap } =
  loadTsModule('src/utils/bulletProgressCss.ts');
const { readTodoProgressSettings, toggleCountScopeSetting } = loadTsModule('src/utils/settings.ts');

function makePaneRem({ id, parentId, status, descendants = [] }) {
  return {
    _id: id,
    parent: parentId,
    getDescendants: async () => descendants,
    getTodoStatus: async () => status,
  };
}

describe('computeBulletTodoStatsMap', () => {
  it('computes direct vs recursive counts matching the To-do document tree', () => {
    const sub = (id, parentId, status = 'Unfinished') => ({ id, parentId, status });

    const nodes = [
      { id: 'doc', parentId: null, status: undefined },
      { id: 'task1', parentId: 'doc', status: 'Unfinished' },
      sub('t1s1', 'task1'),
      sub('t1s2', 'task1'),
      sub('t1s3', 'task1'),
      sub('t1s4', 'task1'),
      sub('t1s5', 'task1'),
      { id: 'task2', parentId: 'doc', status: 'Finished' },
      sub('t2s1', 'task2'),
      sub('t2s2', 'task2'),
      sub('t2s3', 'task2'),
      sub('t2s4', 'task2'),
      sub('t2s5', 'task2'),
      { id: 'task3', parentId: 'doc', status: 'Finished' },
      sub('t3s1', 'task3'),
      sub('t3s2', 'task3'),
      sub('t3s3', 'task3'),
      sub('t3s4', 'task3'),
      sub('t3s5', 'task3'),
      { id: 'task4', parentId: 'doc', status: 'Finished' },
      sub('t4s1', 'task4'),
      { id: 'task5', parentId: 'doc', status: 'Finished' },
    ];

    const direct = computeBulletTodoStatsMap(nodes, 'direct');
    assert.deepEqual(direct.get('doc'), { done: 4, total: 5 });
    assert.deepEqual(direct.get('task1'), { done: 0, total: 5 });
    assert.deepEqual(direct.get('task2'), { done: 0, total: 5 });
    assert.deepEqual(direct.get('task3'), { done: 0, total: 5 });
    assert.deepEqual(direct.get('task4'), { done: 0, total: 1 });
    assert.equal(direct.has('task5'), false);

    const descendants = computeBulletTodoStatsMap(nodes, 'descendants');
    assert.deepEqual(descendants.get('doc'), { done: 4, total: 21 });
    assert.deepEqual(descendants.get('task1'), { done: 0, total: 5 });
    assert.deepEqual(descendants.get('task4'), { done: 0, total: 1 });
    assert.equal(descendants.has('task5'), false);
  });

  it('rolls nested to-dos up through non-todo milestone bullets and resists duplicates/cycles', () => {
    const nodes = [
      { id: 'project', parentId: null, status: undefined },
      { id: 'milestone', parentId: 'project', status: undefined },
      { id: 'todo-a', parentId: 'milestone', status: 'Finished' },
      { id: 'todo-b', parentId: 'milestone', status: 'Unfinished' },
      { id: 'todo-a', parentId: 'milestone', status: 'Finished' },
    ];

    const direct = computeBulletTodoStatsMap(nodes, 'direct');
    assert.equal(direct.has('project'), false);
    assert.deepEqual(direct.get('milestone'), { done: 1, total: 2 });

    const recursive = computeBulletTodoStatsMap(nodes, 'descendants');
    assert.deepEqual(recursive.get('project'), { done: 1, total: 2 });
    assert.deepEqual(recursive.get('milestone'), { done: 1, total: 2 });

    const cyclic = computeBulletTodoStatsMap(
      [
        { id: 'a', parentId: 'b', status: 'Finished' },
        { id: 'b', parentId: 'a', status: 'Unfinished' },
      ],
      'descendants'
    );
    assert.equal(cyclic.get('a')?.total, 2);
  });
});

describe('buildProgressRingSvgDataUrl and buildBulletProgressCSS', () => {
  it('generates SVG data URLs with proportional dashoffset and completion checkmark', () => {
    const partial = buildProgressRingSvgDataUrl({
      size: 18,
      strokeWidth: 2.5,
      done: 1,
      total: 4,
      trackColor: '#E2E8F0',
      activeColor: '#3B82F6',
    });
    assert.match(partial, /^url\("data:image\/svg\+xml,/);
    const decodedPartial = decodeURIComponent(partial);
    assert.match(decodedPartial, /stroke="#3B82F6"/);
    assert.doesNotMatch(decodedPartial, /<path /);

    const complete = buildProgressRingSvgDataUrl({
      size: 18,
      strokeWidth: 2.5,
      done: 4,
      total: 4,
      trackColor: '#E2E8F0',
      activeColor: '#10B981',
    });
    const decodedComplete = decodeURIComponent(complete);
    assert.match(decodedComplete, /stroke-dashoffset="0"/);
    assert.match(decodedComplete, /<path /);
  });

  it('builds compact deduplicated editor row CSS with light/dark and queue exclusion rules', () => {
    assert.equal(buildBulletProgressCSS(new Map(), DEFAULT_SETTINGS), '');

    const disabledCss = buildBulletProgressCSS(
      new Map([['task1', { done: 1, total: 2 }]]),
      { ...DEFAULT_SETTINGS, showInBullets: false }
    );
    assert.equal(disabledCss, '');

    const statsMap = new Map([
      ['task1', { done: 0, total: 5 }],
      ['task2', { done: 0, total: 5 }],
      ['task4', { done: 1, total: 1 }],
    ]);

    const css = buildBulletProgressCSS(statsMap, {
      ...DEFAULT_SETTINGS,
      labelFormat: 'both',
      ringSize: 'large',
    });

    assert.match(css, /\.rn-queue \.rn-editor__rem__body\.rem-container::after/);
    assert.match(
      css,
      /\.rn-editor__rem__body\.rem-container:is\(\[data-rem-id="task1"\],\[data-rem-id="task2"\]\)::after/
    );
    assert.match(css, /content: "0\/5 · 0%";/);
    assert.match(css, /content: "1\/1 · 100%";/);
    assert.match(css, /height: 24px;/);
    assert.match(css, /\.dark \.rn-editor__rem__body\.rem-container:is\(/);

    const ringOnlyCss = buildBulletProgressCSS(new Map([['task"1', { done: 1, total: 2 }]]), {
      ...DEFAULT_SETTINGS,
      labelFormat: 'ring-only',
      ringSize: 'small',
    });
    assert.match(ringOnlyCss, /\[data-rem-id="task\\"1"\]/);
    assert.match(ringOnlyCss, /content: "";/);
    assert.match(ringOnlyCss, /width: 20px;/);
  });
});

describe('readTodoProgressSettings, toggleCountScopeSetting, and bulletCssSync', () => {
  it('reads effective settings and toggles synced counting scope', async () => {
    const synced = new Map();
    const settingsStore = new Map([
      [SETTING_IDS.COUNT_SCOPE, 'direct'],
      [SETTING_IDS.SHOW_IN_BULLETS, true],
      [SETTING_IDS.LABEL_FORMAT, 'both'],
      [SETTING_IDS.RING_SIZE, 'large'],
    ]);

    const mockPlugin = {
      storage: {
        getSynced: async (k) => synced.get(k),
        setSynced: async (k, v) => {
          synced.set(k, v);
        },
      },
      settings: {
        getSetting: async (k) => settingsStore.get(k),
      },
    };

    const initial = await readTodoProgressSettings(mockPlugin);
    assert.equal(initial.countScope, 'direct');
    assert.equal(initial.labelFormat, 'both');
    assert.equal(initial.ringSize, 'large');

    const flipped = await toggleCountScopeSetting(mockPlugin, initial.countScope);
    assert.equal(flipped, 'descendants');
    assert.equal((await readTodoProgressSettings(mockPlugin)).countScope, 'descendants');
  });

  it('collects open panes cleanly and syncs CSS updates on todo and scope events', async () => {
    let showInBullets = true;
    const countScope = 'direct';
    let sub1Status = 'Unfinished';
    const cssCalls = [];
    const listeners = new Map();

    const sub1 = {
      _id: 'sub1',
      parent: 'task1',
      getDescendants: async () => [],
      getTodoStatus: async () => sub1Status,
    };
    const sub2 = {
      _id: 'sub2',
      parent: 'task1',
      getDescendants: async () => [],
      getTodoStatus: async () => 'Finished',
    };
    const task1 = {
      _id: 'task1',
      parent: 'doc1',
      getDescendants: async () => [sub1, sub2],
      getTodoStatus: async () => 'Unfinished',
    };
    const doc1 = makePaneRem({
      id: 'doc1',
      parentId: 'folder-offscreen',
      descendants: [task1, sub1, sub2],
    });

    const remMap = new Map([
      ['doc1', doc1],
      ['task1', task1],
    ]);

    const plugin = {
      window: {
        getOpenPaneRemIds: async () => ['doc1', 'task1'],
      },
      rem: {
        findOne: async (id) => remMap.get(id),
      },
      storage: {
        getSynced: async (key) => (key === STORAGE_KEYS.COUNT_SCOPE ? countScope : undefined),
      },
      settings: {
        getSetting: async (key) => {
          if (key === SETTING_IDS.SHOW_IN_BULLETS) return showInBullets;
          if (key === SETTING_IDS.COUNT_SCOPE) return countScope;
          if (key === SETTING_IDS.LABEL_FORMAT) return 'both';
          return undefined;
        },
      },
      app: {
        registerCSS: async (id, css) => {
          cssCalls.push({ id, css });
        },
      },
      event: {
        addListener: (eventId, _key, cb) => {
          const set = listeners.get(eventId) ?? new Set();
          set.add(cb);
          listeners.set(eventId, set);
        },
        removeListener: (eventId, _key, cb) => {
          if (!cb) return;
          listeners.get(eventId)?.delete(cb);
        },
      },
    };

    const snapshots = await collectOpenPaneTodoSnapshots(plugin);
    assert.equal(snapshots.length, 4);
    assert.equal(snapshots.find((s) => s.id === 'doc1')?.parentId, null);
    assert.equal(snapshots.find((s) => s.id === 'task1')?.parentId, 'doc1');

    const controller = createBulletCssSyncController(plugin);
    await controller.refreshNow();

    assert.equal(cssCalls.length, 1);
    assert.equal(cssCalls[0].id, CSS_IDS.BULLET_PROGRESS);
    assert.match(cssCalls[0].css, /\[data-rem-id="task1"\]/);
    assert.match(cssCalls[0].css, /content: "1\/2 · 50%";/);

    // Identical state skips duplicate registerCSS writes.
    await controller.refreshNow();
    assert.equal(cssCalls.length, 1);

    // Status change updates CSS when refreshed.
    sub1Status = 'Finished';
    for (const cb of listeners.get(AppEvents.PowerupSlotChanged) ?? []) {
      cb({ powerupCode: BuiltInPowerupCodes.Todo });
    }
    await controller.refreshNow();
    assert.equal(cssCalls.length, 2);
    assert.match(cssCalls[1].css, /content: "2\/2 · 100%";/);

    // Turning off showInBullets clears the registered stylesheet.
    showInBullets = false;
    await controller.refreshNow();
    assert.equal(cssCalls.length, 3);
    assert.equal(cssCalls[2].css, '');

    controller.dispose();
  });

  it('reuses timestamped todo statuses and cached snapshots across scope toggles', async () => {
    let countScope = 'descendants';
    let docDescendantsCalls = 0;
    const statusCalls = new Map();
    const cssCalls = [];
    const listeners = new Map();

    const makeVersionedRem = (id, parent, initialStatus, updatedAt = 100) => {
      let status = initialStatus;
      return {
        rem: {
          _id: id,
          parent,
          updatedAt,
          localUpdatedAt: updatedAt,
          getDescendants: async () => [],
          getTodoStatus: async () => {
            statusCalls.set(id, (statusCalls.get(id) ?? 0) + 1);
            return status;
          },
        },
        setStatus: (next) => {
          status = next;
        },
      };
    };

    const sub = makeVersionedRem('sub-1', 'mid-1', 'Unfinished', 100);
    const mid = makeVersionedRem('mid-1', 'parent-1', undefined, 100);
    const parent = makeVersionedRem('parent-1', 'doc-root', 'Finished', 100);
    const doc = {
      _id: 'doc-root',
      parent: null,
      updatedAt: 100,
      localUpdatedAt: 100,
      getDescendants: async () => {
        docDescendantsCalls += 1;
        return [parent.rem, mid.rem, sub.rem];
      },
      getTodoStatus: async () => {
        statusCalls.set('doc-root', (statusCalls.get('doc-root') ?? 0) + 1);
        return undefined;
      },
    };

    const plugin = {
      window: { getOpenPaneRemIds: async () => ['doc-root'] },
      rem: { findOne: async (id) => (id === 'doc-root' ? doc : undefined) },
      storage: {
        getSynced: async (k) => (k === STORAGE_KEYS.COUNT_SCOPE ? countScope : undefined),
      },
      settings: {
        getSetting: async (k) =>
          k === SETTING_IDS.COLOR_THEME
            ? 'teal'
            : k === SETTING_IDS.LABEL_FORMAT
              ? 'count'
              : undefined,
      },
      app: {
        registerCSS: async (id, css) => {
          cssCalls.push({ id, css });
        },
      },
      event: {
        addListener: (eventId, _key, cb) => {
          const set = listeners.get(eventId) ?? new Set();
          set.add(cb);
          listeners.set(eventId, set);
        },
        removeListener: (eventId, _key, cb) => {
          if (cb) listeners.get(eventId)?.delete(cb);
        },
      },
    };

    const controller = createBulletCssSyncController(plugin);
    await controller.refreshNow();

    assert.equal(docDescendantsCalls, 1);
    assert.equal(statusCalls.get('sub-1'), 1);
    assert.match(cssCalls[0].css, /\[data-rem-id="parent-1"\]/);
    assert.match(cssCalls[0].css, /content: "0\/1";/);

    // Pure scope toggle reuses cached snapshots without touching getDescendants or getTodoStatus.
    countScope = 'direct';
    await controller.refreshNow({ reuseSnapshots: true });
    assert.equal(docDescendantsCalls, 1);
    assert.equal(statusCalls.get('sub-1'), 1);
    assert.equal(cssCalls.length, 2);
    // In direct mode, parent-1 has only plain non-todo mid-1 directly, so only mid-1 keeps 0/1.
    assert.doesNotMatch(cssCalls[1].css, /\[data-rem-id="parent-1"\]/);
    assert.match(cssCalls[1].css, /\[data-rem-id="mid-1"\]/);
    // Direct mode highlights active pill borders with theme toggle color (teal).
    assert.match(cssCalls[1].css, /rgba\(13, 148, 136, 0\.45\)/);

    // Targeted SetTodoStatus invalidates ONLY sub-1; untouched Rems stay cached!
    sub.setStatus('Finished');
    for (const cb of listeners.get(AppEvents.SetTodoStatus) ?? []) {
      cb({ remId: 'sub-1' });
    }
    await controller.refreshNow();
    assert.equal(statusCalls.get('sub-1'), 2);
    assert.equal(statusCalls.get('parent-1'), 1);
    assert.equal(statusCalls.get('mid-1'), 1);
    assert.match(cssCalls[2].css, /content: "1\/1";/);

    controller.dispose();
  });
});
