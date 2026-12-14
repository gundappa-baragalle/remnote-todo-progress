import {
  AppEvents,
  BuiltInPowerupCodes,
  type AppEvent,
  type EventCallbackFn,
  type ReactRNPlugin,
} from '@remnote/plugin-sdk';
import { CSS_IDS, STORAGE_KEYS } from '../constants';
import {
  buildBulletProgressCSS,
  computeBulletTodoStatsMap,
  type RemTodoSnapshot,
} from '../utils/bulletProgressCss';
import { readTodoProgressSettings, type SettingsReadablePlugin } from '../utils/settings';
import type { TodoStatusValue } from '../utils/todoStats';

const STATUS_BATCH_SIZE = 40;
const FAST_DEBOUNCE_MS = 25;
const NAV_DEBOUNCE_MS = 40;
const MUTATION_DEBOUNCE_MS = 180;
const MAX_STATUS_CACHE_ENTRIES = 5000;

export interface PaneRemCandidate {
  _id: string;
  parent: string | null;
  updatedAt?: number;
  localUpdatedAt?: number;
  getDescendants: () => Promise<PaneRemCandidate[]>;
  getTodoStatus: () => Promise<TodoStatusValue>;
}

export interface CachedTodoStatusEntry {
  version: string;
  status: TodoStatusValue;
}

export interface BulletCssSyncPlugin extends SettingsReadablePlugin {
  window: {
    getOpenPaneRemIds: () => Promise<string[]>;
  };
  rem: {
    findOne: (remId: string) => Promise<PaneRemCandidate | undefined>;
  };
  app: {
    registerCSS: (id: string, css: string) => Promise<void>;
  };
  event: {
    addListener: (eventId: AppEvent, key: undefined, callback: EventCallbackFn) => void;
    removeListener: (eventId: AppEvent, key: undefined, callback?: EventCallbackFn) => void;
  };
}

function getVersionKey(rem: PaneRemCandidate): string | null {
  const updated = typeof rem.updatedAt === 'number' ? rem.updatedAt : null;
  const localUpdated = typeof rem.localUpdatedAt === 'number' ? rem.localUpdatedAt : null;
  if (updated === null && localUpdated === null) {
    return null;
  }
  return `${localUpdated ?? ''}:${updated ?? ''}`;
}

function setBoundedCache(
  cache: Map<string, CachedTodoStatusEntry>,
  remId: string,
  entry: CachedTodoStatusEntry
): void {
  if (cache.has(remId)) {
    cache.delete(remId);
  } else if (cache.size >= MAX_STATUS_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(remId, entry);
}

function extractEventRemIds(args: unknown): string[] {
  if (!args || typeof args !== 'object') {
    return [];
  }
  const obj = args as Record<string, unknown>;
  const ids: string[] = [];
  if (typeof obj.remId === 'string' && obj.remId) {
    ids.push(obj.remId);
  }
  if (typeof obj._id === 'string' && obj._id) {
    ids.push(obj._id);
  }
  if (Array.isArray(obj.remIds)) {
    for (const id of obj.remIds) {
      if (typeof id === 'string' && id) {
        ids.push(id);
      }
    }
  }
  return ids;
}

export async function collectOpenPaneTodoSnapshots(
  plugin: Pick<BulletCssSyncPlugin, 'window' | 'rem'>,
  statusCache?: Map<string, CachedTodoStatusEntry>
): Promise<RemTodoSnapshot[]> {
  const paneRemIds = await plugin.window.getOpenPaneRemIds().catch(() => [] as string[]);
  const uniquePaneIds = Array.from(new Set(paneRemIds.filter(Boolean)));
  if (uniquePaneIds.length === 0) {
    return [];
  }

  const descendantById = new Map<string, PaneRemCandidate>();
  const rootById = new Map<string, PaneRemCandidate>();

  const paneRems = await Promise.all(
    uniquePaneIds.map((paneId) => plugin.rem.findOne(paneId).catch(() => undefined))
  );

  await Promise.all(
    paneRems.map(async (paneRem) => {
      if (!paneRem) return;
      rootById.set(paneRem._id, paneRem);
      const descendants = (await paneRem.getDescendants().catch(() => [])) || [];
      for (const desc of descendants) {
        if (desc && desc._id && !descendantById.has(desc._id)) {
          descendantById.set(desc._id, desc);
        }
      }
    })
  );

  // Include descendants with their true parent links; keep pane roots that do not
  // appear under another open pane without introducing off-pane folder parents.
  const entries: Array<{
    rem: PaneRemCandidate;
    parentId: string | null;
    version: string | null;
  }> = [];

  for (const desc of descendantById.values()) {
    entries.push({ rem: desc, parentId: desc.parent ?? null, version: getVersionKey(desc) });
  }
  for (const root of rootById.values()) {
    if (!descendantById.has(root._id)) {
      entries.push({ rem: root, parentId: null, version: getVersionKey(root) });
    }
  }

  const resolvedStatuses = new Array<TodoStatusValue>(entries.length);
  const uncachedIndices: number[] = [];

  for (let i = 0; i < entries.length; i++) {
    const { rem, version } = entries[i];
    if (statusCache && version !== null) {
      const cached = statusCache.get(rem._id);
      if (cached && cached.version === version) {
        resolvedStatuses[i] = cached.status;
        continue;
      }
    }
    uncachedIndices.push(i);
  }

  for (let i = 0; i < uncachedIndices.length; i += STATUS_BATCH_SIZE) {
    const batchIndices = uncachedIndices.slice(i, i + STATUS_BATCH_SIZE);
    const statuses = await Promise.all(
      batchIndices.map((idx) => entries[idx].rem.getTodoStatus().catch(() => undefined))
    );
    for (let j = 0; j < batchIndices.length; j++) {
      const idx = batchIndices[j];
      const status = statuses[j];
      resolvedStatuses[idx] = status;
      const version = entries[idx].version;
      if (statusCache && version !== null) {
        setBoundedCache(statusCache, entries[idx].rem._id, { version, status });
      }
    }
  }

  const snapshots: RemTodoSnapshot[] = new Array(entries.length);
  for (let i = 0; i < entries.length; i++) {
    snapshots[i] = {
      id: entries[i].rem._id,
      parentId: entries[i].parentId,
      status: resolvedStatuses[i],
    };
  }

  return snapshots;
}

export interface RefreshOptions {
  reuseSnapshots?: boolean;
}

export interface BulletCssSyncController {
  refreshNow: (options?: RefreshOptions) => Promise<void>;
  scheduleRefresh: (delayMs?: number, options?: RefreshOptions) => void;
  dispose: () => void;
}

/**
 * Registers host CSS synchronization inside the index widget so every editor bullet
 * with child or descendant to-dos renders a live circular progress pill.
 */
export function createBulletCssSyncController(
  plugin: BulletCssSyncPlugin
): BulletCssSyncController {
  let latestGeneration = 0;
  let lastRegisteredCss: string | null = null;
  let cachedSnapshots: RemTodoSnapshot[] | null = null;
  const statusCache = new Map<string, CachedTodoStatusEntry>();
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingReuseSnapshots = false;
  let startupTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const applyCssIfChanged = async (css: string, generation: number) => {
    if (disposed || generation !== latestGeneration || css === lastRegisteredCss) {
      return;
    }
    lastRegisteredCss = css;
    await plugin.app.registerCSS(CSS_IDS.BULLET_PROGRESS, css);
  };

  const refreshNow = async (options?: RefreshOptions) => {
    if (disposed) return;
    const generation = ++latestGeneration;
    try {
      const settings = await readTodoProgressSettings(plugin);
      if (disposed || generation !== latestGeneration) return;

      if (!settings.showInBullets) {
        await applyCssIfChanged('', generation);
        return;
      }

      const canReuse = options?.reuseSnapshots === true && cachedSnapshots !== null;
      const snapshots = canReuse
        ? cachedSnapshots!
        : await collectOpenPaneTodoSnapshots(plugin, statusCache);

      if (disposed || generation !== latestGeneration) return;

      cachedSnapshots = snapshots;
      const statsByRemId = computeBulletTodoStatsMap(snapshots, settings.countScope);
      const css = buildBulletProgressCSS(statsByRemId, settings);
      await applyCssIfChanged(css, generation);
    } catch (err) {
      console.error('[TodoProgress] Failed to update bullet progress CSS:', err);
    }
  };

  const scheduleRefresh = (delayMs = FAST_DEBOUNCE_MS, options?: RefreshOptions) => {
    if (disposed) return;
    // Any scheduled structural/content refresh overrides reuse-only pending refreshes.
    pendingReuseSnapshots =
      debounceTimer !== null
        ? pendingReuseSnapshots && options?.reuseSnapshots === true
        : options?.reuseSnapshots === true;

    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
      const reuse = pendingReuseSnapshots;
      debounceTimer = null;
      pendingReuseSnapshots = false;
      void refreshNow({ reuseSnapshots: reuse });
    }, delayMs);
  };

  const onNavigationEvent: EventCallbackFn = () => {
    cachedSnapshots = null;
    scheduleRefresh(NAV_DEBOUNCE_MS);
  };

  const onMutationEvent: EventCallbackFn = () => {
    cachedSnapshots = null;
    scheduleRefresh(MUTATION_DEBOUNCE_MS);
  };

  const onTodoStatusEvent: EventCallbackFn = (args) => {
    cachedSnapshots = null;
    const remIds = extractEventRemIds(args);
    if (remIds.length > 0) {
      for (const id of remIds) {
        statusCache.delete(id);
      }
    } else {
      statusCache.clear();
    }
    scheduleRefresh(FAST_DEBOUNCE_MS);
  };

  const onPowerupSlotChanged: EventCallbackFn = (args) => {
    const data = args as Record<string, unknown> | undefined;
    if (data?.powerupCode && data.powerupCode !== BuiltInPowerupCodes.Todo) {
      return;
    }
    onTodoStatusEvent(args);
  };

  const onSettingsEvent: EventCallbackFn = () => {
    // Visual settings & scope toggles do not change underlying Rem todo statuses.
    scheduleRefresh(FAST_DEBOUNCE_MS, { reuseSnapshots: true });
  };

  const onStorageSyncedChange: EventCallbackFn = (args) => {
    const data = args as Record<string, unknown> | undefined;
    if (data?.key && data.key !== STORAGE_KEYS.COUNT_SCOPE) {
      return;
    }
    scheduleRefresh(FAST_DEBOUNCE_MS, { reuseSnapshots: true });
  };

  const navEvents: AppEvent[] = [
    AppEvents.URLChange,
    AppEvents.CurrentWindowTreeChange,
    AppEvents.GlobalOpenRem,
    AppEvents.FocusedPaneChange,
  ];

  for (const eventId of navEvents) {
    plugin.event.addListener(eventId, undefined, onNavigationEvent);
  }
  plugin.event.addListener(AppEvents.SetTodoStatus, undefined, onTodoStatusEvent);
  plugin.event.addListener(AppEvents.PowerupSlotChanged, undefined, onPowerupSlotChanged);
  plugin.event.addListener(AppEvents.SettingChanged, undefined, onSettingsEvent);
  plugin.event.addListener(AppEvents.StorageSyncedChange, undefined, onStorageSyncedChange);
  plugin.event.addListener(AppEvents.GlobalRemChanged, undefined, onMutationEvent);

  void refreshNow();
  startupTimer = setTimeout(() => {
    startupTimer = null;
    void refreshNow();
  }, 250);

  return {
    refreshNow,
    scheduleRefresh,
    dispose: () => {
      disposed = true;
      cachedSnapshots = null;
      statusCache.clear();
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (startupTimer) {
        clearTimeout(startupTimer);
        startupTimer = null;
      }
      for (const eventId of navEvents) {
        plugin.event.removeListener(eventId, undefined, onNavigationEvent);
      }
      plugin.event.removeListener(AppEvents.SetTodoStatus, undefined, onTodoStatusEvent);
      plugin.event.removeListener(AppEvents.PowerupSlotChanged, undefined, onPowerupSlotChanged);
      plugin.event.removeListener(AppEvents.SettingChanged, undefined, onSettingsEvent);
      plugin.event.removeListener(AppEvents.StorageSyncedChange, undefined, onStorageSyncedChange);
      plugin.event.removeListener(AppEvents.GlobalRemChanged, undefined, onMutationEvent);
    },
  };
}

export function registerBulletCssSync(plugin: ReactRNPlugin): BulletCssSyncController {
  return createBulletCssSyncController(plugin as unknown as BulletCssSyncPlugin);
}
