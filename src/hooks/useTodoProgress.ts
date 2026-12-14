import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppEvents,
  BuiltInPowerupCodes,
  useAPIEventListener,
  usePlugin,
  useTrackerPlugin,
  WidgetLocation,
} from '@remnote/plugin-sdk';
import {
  CountScope,
  DEFAULT_SETTINGS,
  TodoItemSummary,
  TodoProgressSettings,
  TodoProgressStats,
} from '../constants';
import { readTodoProgressSettings, toggleCountScopeSetting } from '../utils/settings';
import { collectDescendantTodoStats } from '../utils/todoStats';

export function useTodoProgressSettings(): TodoProgressSettings {
  const settings = useTrackerPlugin(readTodoProgressSettings, []);
  return settings ?? DEFAULT_SETTINGS;
}

export function useToggleCountScope(currentScope: CountScope): () => void {
  const plugin = usePlugin();

  return useCallback(() => {
    void toggleCountScopeSetting(plugin, currentScope);
  }, [plugin, currentScope]);
}

export function useTransparentFrame(): void {
  useEffect(() => {
    if (typeof document === 'undefined' || !document.head) return;
    const style = document.createElement('style');
    style.textContent =
      'html { color-scheme: light !important; } html, body { background: transparent !important; margin: 0; padding: 0; }';
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  }, []);
}

export function useIsDarkMode(): boolean {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document !== 'undefined' && document.body) {
      if (document.body.classList.contains('dark')) return true;
      if (document.body.classList.contains('light')) return false;
    }
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;

    const syncTheme = () => {
      if (document.body.classList.contains('dark')) {
        setIsDark(true);
      } else if (document.body.classList.contains('light')) {
        setIsDark(false);
      } else if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        setIsDark(window.matchMedia('(prefers-color-scheme: dark)').matches);
      }
    };

    syncTheme();

    const observer = new MutationObserver(syncTheme);
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    const mediaQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    mediaQuery?.addEventListener?.('change', syncTheme);

    return () => {
      observer.disconnect();
      mediaQuery?.removeEventListener?.('change', syncTheme);
    };
  }, []);

  return isDark;
}

export function useDocumentContextRemId(): string | undefined {
  const [navTick, setNavTick] = useState(0);

  const bumpNav = useCallback(() => {
    setNavTick((prev) => prev + 1);
  }, []);

  useAPIEventListener(AppEvents.URLChange, undefined, bumpNav);
  useAPIEventListener(AppEvents.CurrentWindowTreeChange, undefined, bumpNav);
  useAPIEventListener(AppEvents.GlobalOpenRem, undefined, bumpNav);

  return useTrackerPlugin(
    async (reactivePlugin) => {
      await reactivePlugin.window.getCurrentWindowTree();
      const ctx =
        await reactivePlugin.widget.getWidgetContext<WidgetLocation.DocumentBelowTitle>();
      return ctx?.documentId;
    },
    [navTick]
  );
}

export function usePaneContextRemId(): string | undefined {
  const [navTick, setNavTick] = useState(0);

  const bumpNav = useCallback(() => {
    setNavTick((prev) => prev + 1);
  }, []);

  useAPIEventListener(AppEvents.URLChange, undefined, bumpNav);
  useAPIEventListener(AppEvents.CurrentWindowTreeChange, undefined, bumpNav);
  useAPIEventListener(AppEvents.GlobalOpenRem, undefined, bumpNav);

  return useTrackerPlugin(
    async (reactivePlugin) => {
      await reactivePlugin.window.getCurrentWindowTree();
      const ctx = await reactivePlugin.widget.getWidgetContext<WidgetLocation.PaneHeader>();
      if (!ctx?.paneId) return undefined;
      return await reactivePlugin.window.getOpenPaneRemId(ctx.paneId);
    },
    [navTick]
  );
}

export interface UseTodoProgressResult {
  stats: TodoProgressStats;
  items: TodoItemSummary[];
  hasAnyNestedTodos: boolean;
  loading: boolean;
}

export function useTodoProgress(
  targetRemId: string | undefined,
  options: {
    enabled: boolean;
    countScope: CountScope;
    includeItems?: boolean;
    checkNestedFallback?: boolean;
  }
): UseTodoProgressResult {
  const { enabled, countScope, includeItems = false, checkNestedFallback = false } = options;
  const [refreshTick, setRefreshTick] = useState(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleRefresh = useCallback(
    (delayMs = 40) => {
      if (!enabled || !targetRemId) {
        return;
      }
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        setRefreshTick((prev) => prev + 1);
      }, delayMs);
    },
    [enabled, targetRemId]
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Re-evaluate when any Todo status changes, Todo powerup slot updates, or
  // descendant hierarchy mutates (new/deleted/indented bullets).
  useAPIEventListener(AppEvents.SetTodoStatus, undefined, () => {
    scheduleRefresh(25);
  });

  useAPIEventListener(AppEvents.GlobalRemChanged, undefined, () => {
    scheduleRefresh(180);
  });

  useAPIEventListener(
    AppEvents.PowerupSlotChanged,
    undefined,
    (args: Record<string, any> | undefined) => {
      if (args?.powerupCode && args.powerupCode !== BuiltInPowerupCodes.Todo) {
        return;
      }
      scheduleRefresh(25);
    }
  );

  const result = useTrackerPlugin(
    async (reactivePlugin) => {
      if (!enabled || !targetRemId) {
        return {
          targetId: targetRemId,
          stats: { done: 0, total: 0 },
          items: [] as TodoItemSummary[],
          hasAnyNestedTodos: false,
        };
      }

      const targetRem = await reactivePlugin.rem.findOne(targetRemId);
      if (!targetRem) {
        return {
          targetId: targetRemId,
          stats: { done: 0, total: 0 },
          items: [] as TodoItemSummary[],
          hasAnyNestedTodos: false,
        };
      }

      const collected = await collectDescendantTodoStats(
        targetRem,
        countScope,
        includeItems,
        checkNestedFallback
      );
      return {
        targetId: targetRemId,
        stats: collected.stats,
        items: collected.items,
        hasAnyNestedTodos: collected.hasAnyNestedTodos,
      };
    },
    [enabled, targetRemId, countScope, includeItems, checkNestedFallback, refreshTick]
  );

  if (!result || result.targetId !== targetRemId) {
    return {
      stats: { done: 0, total: 0 },
      items: [],
      hasAnyNestedTodos: false,
      loading: enabled && Boolean(targetRemId),
    };
  }

  return {
    stats: result.stats,
    items: result.items,
    hasAnyNestedTodos: result.hasAnyNestedTodos,
    loading: false,
  };
}
