import type { PluginRem, RichTextInterface } from '@remnote/plugin-sdk';
import type {
  CountScope,
  LabelFormat,
  TodoItemSummary,
  TodoProgressStats,
} from '../constants';

const STATUS_BATCH_SIZE = 40;

export type TodoStatusValue = 'Finished' | 'Unfinished' | undefined;

export interface TodoInspectionTarget {
  _id: string;
  children?: string[];
  text?: RichTextInterface;
  getChildrenRem: () => Promise<TodoInspectionTarget[]>;
  getDescendants: () => Promise<TodoInspectionTarget[]>;
  getTodoStatus: () => Promise<TodoStatusValue>;
}

export interface CollectedTodoStats {
  stats: TodoProgressStats;
  items: TodoItemSummary[];
  trackedIds: string[];
  hasChildren: boolean;
  hasAnyNestedTodos: boolean;
}

export function calculateProgressPercent(done: number, total: number): number {
  if (total <= 0) return 0;
  const clampedDone = Math.max(0, Math.min(done, total));
  return Math.round((clampedDone / total) * 100);
}

export function formatProgressLabel(stats: TodoProgressStats, format: LabelFormat): string {
  const percent = calculateProgressPercent(stats.done, stats.total);
  switch (format) {
    case 'percent':
      return `${percent}%`;
    case 'both':
      return `${stats.done}/${stats.total} · ${percent}%`;
    case 'ring-only':
      return '';
    case 'count':
    default:
      return `${stats.done}/${stats.total}`;
  }
}

export function buildProgressTooltip(
  stats: TodoProgressStats,
  scope: CountScope,
  isDocument = false
): string {
  const scopeNoun = isDocument
    ? scope === 'direct'
      ? 'direct document to-dos'
      : 'document to-dos'
    : scope === 'direct'
      ? 'direct child to-dos'
      : 'child to-dos';

  if (stats.total === 0) {
    return `No ${scopeNoun}`;
  }

  const percent = calculateProgressPercent(stats.done, stats.total);
  if (stats.done === stats.total) {
    return `All ${stats.total} ${scopeNoun} completed (100%)`;
  }
  return `${stats.done} of ${stats.total} ${scopeNoun} completed (${percent}%)`;
}

export function extractPlainTextFromRichText(richText?: RichTextInterface): string {
  if (!Array.isArray(richText) || richText.length === 0) {
    return '';
  }

  const parts: string[] = [];
  for (const element of richText) {
    if (typeof element === 'string') {
      parts.push(element);
      continue;
    }
    if (!element || typeof element !== 'object') {
      continue;
    }
    if ('text' in element && typeof element.text === 'string') {
      parts.push(element.text);
    } else if (element.i === 'q') {
      parts.push('[ref]');
    } else if ('url' in element && typeof element.url === 'string' && element.url.trim()) {
      parts.push(element.url.trim());
    }
  }

  return parts.join('').replace(/\s+/g, ' ').trim();
}

function deduplicateTargets(
  rawCandidates: Array<TodoInspectionTarget | PluginRem>,
  excludeIds: string | Iterable<string>
): TodoInspectionTarget[] {
  const seenIds =
    typeof excludeIds === 'string' ? new Set<string>([excludeIds]) : new Set<string>(excludeIds);
  const candidates: TodoInspectionTarget[] = [];
  for (const candidate of rawCandidates) {
    if (!candidate || !candidate._id || seenIds.has(candidate._id)) {
      continue;
    }
    seenIds.add(candidate._id);
    candidates.push(candidate as TodoInspectionTarget);
  }
  return candidates;
}

async function countTodoStatuses(
  candidates: TodoInspectionTarget[],
  includeItems: boolean
): Promise<{ done: number; total: number; items: TodoItemSummary[]; trackedIds: string[] }> {
  let done = 0;
  let total = 0;
  const items: TodoItemSummary[] = [];
  const trackedIds: string[] = [];

  for (let i = 0; i < candidates.length; i += STATUS_BATCH_SIZE) {
    const batch = candidates.slice(i, i + STATUS_BATCH_SIZE);
    const statuses = await Promise.all(
      batch.map((rem) => rem.getTodoStatus().catch(() => undefined))
    );

    for (let j = 0; j < batch.length; j++) {
      const rem = batch[j];
      const status = statuses[j];
      trackedIds.push(rem._id);

      if (status === 'Finished' || status === 'Unfinished') {
        total += 1;
        const isDone = status === 'Finished';
        if (isDone) {
          done += 1;
        }
        if (includeItems) {
          items.push({
            id: rem._id,
            text: extractPlainTextFromRichText(rem.text) || 'Untitled to-do',
            done: isDone,
          });
        }
      }
    }
  }

  return { done, total, items, trackedIds };
}

export async function collectDescendantTodoStats(
  targetRem: TodoInspectionTarget | PluginRem,
  scope: CountScope,
  includeItems = false,
  checkNestedFallback = false
): Promise<CollectedTodoStats> {
  // Note: Do NOT short-circuit on targetRem.children.length === 0 because RemObject.children
  // can be lazily empty in RemNote's plugin bridge until children are fetched via getChildrenRem/getDescendants.
  const rawCandidates =
    scope === 'direct' ? await targetRem.getChildrenRem() : await targetRem.getDescendants();

  const candidates = deduplicateTargets(rawCandidates, targetRem._id);

  if (candidates.length === 0) {
    return {
      stats: { done: 0, total: 0 },
      items: [],
      trackedIds: [targetRem._id],
      hasChildren: false,
      hasAnyNestedTodos: false,
    };
  }

  const counted = await countTodoStatuses(candidates, includeItems);
  let hasAnyNestedTodos = counted.total > 0;
  const trackedSet = new Set<string>([targetRem._id, ...counted.trackedIds]);

  // When direct mode yields 0 direct todos on a document, check deeper descendants only
  // (skipping direct children already checked above) so the Direct/All toggle stays visible.
  if (scope === 'direct' && counted.total === 0 && checkNestedFallback) {
    const nestedOnly = deduplicateTargets(await targetRem.getDescendants(), trackedSet);
    if (nestedOnly.length > 0) {
      const nestedCounted = await countTodoStatuses(nestedOnly, false);
      hasAnyNestedTodos = nestedCounted.total > 0;
      for (const id of nestedCounted.trackedIds) {
        trackedSet.add(id);
      }
    }
  }

  return {
    stats: { done: counted.done, total: counted.total },
    items: counted.items,
    trackedIds: Array.from(trackedSet),
    hasChildren: true,
    hasAnyNestedTodos,
  };
}
