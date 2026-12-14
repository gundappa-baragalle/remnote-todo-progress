import {
  CountScope,
  RING_SIZE_PX,
  THEME_PALETTES,
  TodoProgressSettings,
  TodoProgressStats,
} from '../constants';
import { formatProgressLabel, type TodoStatusValue } from './todoStats';

export interface RemTodoSnapshot {
  id: string;
  parentId: string | null;
  status: TodoStatusValue;
}

const SELECTOR_CHUNK_SIZE = 150;

function formatCoord(value: number): string {
  return Number(value.toFixed(2)).toString();
}

function escapeCssAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function escapeCssString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');
}

/**
 * Computes direct or recursive descendant to-do progress stats for every parent bullet
 * present in a flat Rem snapshot using bottom-up rollup.
 */
export function computeBulletTodoStatsMap(
  nodes: RemTodoSnapshot[],
  scope: CountScope
): Map<string, TodoProgressStats> {
  const statusById = new Map<string, TodoStatusValue>();
  const childrenByParent = new Map<string, string[]>();
  const seenIds = new Set<string>();

  for (const node of nodes) {
    if (!node.id || seenIds.has(node.id)) {
      continue;
    }
    seenIds.add(node.id);
    statusById.set(node.id, node.status);

    if (node.parentId) {
      let siblings = childrenByParent.get(node.parentId);
      if (!siblings) {
        siblings = [];
        childrenByParent.set(node.parentId, siblings);
      }
      siblings.push(node.id);
    }
  }

  const statsMap = new Map<string, TodoProgressStats>();

  if (scope === 'direct') {
    for (const [parentId, childIds] of childrenByParent.entries()) {
      let done = 0;
      let total = 0;
      for (const childId of childIds) {
        const status = statusById.get(childId);
        if (status === 'Finished') {
          done += 1;
          total += 1;
        } else if (status === 'Unfinished') {
          total += 1;
        }
      }
      if (total > 0) {
        statsMap.set(parentId, { done, total });
      }
    }
    return statsMap;
  }

  const memo = new Map<string, TodoProgressStats>();
  const visiting = new Set<string>();

  const sumDescendants = (
    parentId: string
  ): { done: number; total: number; hitCycle: boolean } => {
    const cached = memo.get(parentId);
    if (cached) {
      return { ...cached, hitCycle: false };
    }
    if (visiting.has(parentId)) {
      return { done: 0, total: 0, hitCycle: true };
    }

    visiting.add(parentId);
    let done = 0;
    let total = 0;
    let hitCycle = false;

    for (const childId of childrenByParent.get(parentId) ?? []) {
      const status = statusById.get(childId);
      if (status === 'Finished') {
        done += 1;
        total += 1;
      } else if (status === 'Unfinished') {
        total += 1;
      }

      const sub = sumDescendants(childId);
      done += sub.done;
      total += sub.total;
      if (sub.hitCycle) {
        hitCycle = true;
      }
    }

    visiting.delete(parentId);
    const result = { done, total };
    if (!hitCycle) {
      memo.set(parentId, result);
    }
    return { ...result, hitCycle };
  };

  for (const parentId of childrenByParent.keys()) {
    const aggregated = sumDescendants(parentId);
    if (aggregated.total > 0) {
      statsMap.set(parentId, { done: aggregated.done, total: aggregated.total });
    }
  }

  return statsMap;
}

/** Builds an inline SVG circular progress ring data URL matching CircularProgressRing. */
export function buildProgressRingSvgDataUrl(opts: {
  size: number;
  strokeWidth: number;
  done: number;
  total: number;
  trackColor: string;
  activeColor: string;
  showCenterCheck?: boolean;
}): string {
  const { size, strokeWidth, done, total, trackColor, activeColor, showCenterCheck = true } = opts;
  const center = size / 2;
  const radius = Math.max(1, center - strokeWidth / 2);
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
  const dashOffset = circumference * (1 - ratio);
  const isComplete = total > 0 && done === total;

  const cStr = formatCoord(center);
  const rStr = formatCoord(radius);
  const swStr = formatCoord(strokeWidth);
  const circStr = formatCoord(circumference);
  const offsetStr = formatCoord(dashOffset);

  const progressArc =
    ratio > 0
      ? `<circle cx="${cStr}" cy="${cStr}" r="${rStr}" fill="none" stroke="${activeColor}" stroke-width="${swStr}" stroke-linecap="round" stroke-dasharray="${circStr}" stroke-dashoffset="${offsetStr}" transform="rotate(-90 ${cStr} ${cStr})"/>`
      : '';

  const checkMark =
    isComplete && showCenterCheck
      ? `<path d="M ${formatCoord(size * 0.31)} ${formatCoord(size * 0.52)} L ${formatCoord(
          size * 0.45
        )} ${formatCoord(size * 0.66)} L ${formatCoord(size * 0.7)} ${formatCoord(
          size * 0.36
        )}" fill="none" stroke="${activeColor}" stroke-width="${formatCoord(
          Math.max(1.4, strokeWidth * 0.8)
        )}" stroke-linecap="round" stroke-linejoin="round"/>`
      : '';

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<circle cx="${cStr}" cy="${cStr}" r="${rStr}" fill="none" stroke="${trackColor}" stroke-width="${swStr}"/>` +
    progressArc +
    checkMark +
    `</svg>`;

  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function buildRowSelectorList(ids: string[], prefix = '', suffix = ''): string {
  const chunks: string[] = [];
  for (let i = 0; i < ids.length; i += SELECTOR_CHUNK_SIZE) {
    const inner = ids
      .slice(i, i + SELECTOR_CHUNK_SIZE)
      .map((id) => `[data-rem-id="${escapeCssAttrValue(id)}"]`)
      .join(',');
    chunks.push(`${prefix}.rn-editor__rem__body.rem-container:is(${inner})${suffix}`);
  }
  return chunks.join(',\n');
}

function estimateReservedRightPadding(
  label: string,
  ringSize: number,
  fontSize: number,
  ringOnly: boolean
): number {
  const pillHeight = Math.max(20, ringSize + 6);
  if (ringOnly) {
    return pillHeight + 16;
  }
  const padLeft = 5 + ringSize + 5;
  const textWidth = Math.ceil(label.length * fontSize * 0.66);
  return Math.max(56, padLeft + textWidth + 7 + 16);
}

/**
 * Generates host-injected CSS that renders circular progress badges directly on
 * visible editor rows (.rn-editor__rem__body.rem-container[data-rem-id]), grouping
 * identical progress states into compact shared selectors.
 */
export function buildBulletProgressCSS(
  statsByRemId: Map<string, TodoProgressStats>,
  settings: TodoProgressSettings
): string {
  if (!settings.showInBullets || statsByRemId.size === 0) {
    return '';
  }

  const palette = THEME_PALETTES[settings.colorTheme];
  const dims = RING_SIZE_PX[settings.ringSize];
  const pillHeight = Math.max(20, dims.ring + 6);
  const ringOnly = settings.labelFormat === 'ring-only';
  const padLeft = 5 + dims.ring + 5;
  const isDirect = settings.countScope === 'direct';

  const inactiveBorderLight = isDirect ? palette.toggleBorderLight : palette.badgeBorderLight;
  const inactiveBorderDark = isDirect ? palette.toggleBorderDark : palette.badgeBorderDark;
  const inactiveBgLight = isDirect ? palette.toggleBgLight : palette.badgeBgLight;
  const inactiveBgDark = isDirect ? palette.toggleBgDark : palette.badgeBgDark;

  const allIds: string[] = [];
  const completeIds: string[] = [];
  const buckets = new Map<
    string,
    { stats: TodoProgressStats; label: string; isComplete: boolean; ids: string[] }
  >();

  for (const [remId, stats] of statsByRemId.entries()) {
    if (stats.total <= 0) continue;
    allIds.push(remId);
    const isComplete = stats.done === stats.total;
    if (isComplete) {
      completeIds.push(remId);
    }

    const label = formatProgressLabel(stats, settings.labelFormat);
    const key = `${stats.done}/${stats.total}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { stats, label, isComplete, ids: [] };
      buckets.set(key, bucket);
    }
    bucket.ids.push(remId);
  }

  if (allIds.length === 0) {
    return '';
  }

  const lines: string[] = [];

  // Prevent duplicated badges inside nested flashcard Extra Card Detail editors.
  lines.push(`.rn-queue .rn-editor__rem__body.rem-container::after {
  content: none !important;
  display: none !important;
}`);

  // Anchor pseudo-element cleanly to each row that carries child to-do progress.
  lines.push(`${buildRowSelectorList(allIds)} {
  position: relative;
  box-sizing: border-box;
}`);

  // Shared badge layout (light mode default).
  const geometryDecl = ringOnly
    ? `width: ${pillHeight}px;\n  padding: 0;\n  background-position: center center;`
    : `padding: 0 7px 0 ${padLeft}px;\n  background-position: 5px center;`;

  lines.push(`${buildRowSelectorList(allIds, '', '::after')} {
  position: absolute;
  right: 6px;
  top: 0.18em;
  display: inline-flex;
  align-items: center;
  box-sizing: border-box;
  height: ${pillHeight}px;
  margin: 0;
  ${geometryDecl}
  border-radius: 9999px;
  border: 1px solid ${inactiveBorderLight};
  background-color: ${inactiveBgLight};
  background-repeat: no-repeat;
  background-size: ${dims.ring}px ${dims.ring}px;
  color: #334155;
  font-family: inherit;
  font-size: ${dims.fontSize}px;
  font-style: normal;
  font-weight: 500;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  letter-spacing: normal;
  text-decoration: none !important;
  text-shadow: none;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
  pointer-events: none;
  user-select: none;
  z-index: 2;
}`);

  if (completeIds.length > 0) {
    lines.push(`${buildRowSelectorList(completeIds, '', '::after')} {
  border-color: ${palette.completeBorderLight};
  background-color: ${palette.completeBgLight};
  color: ${palette.completeTextLight};
}`);
  }

  lines.push(`${buildRowSelectorList(allIds, '.dark ', '::after')} {
  border-color: ${inactiveBorderDark};
  background-color: ${inactiveBgDark};
  color: #CBD5E1;
}`);

  if (completeIds.length > 0) {
    lines.push(`${buildRowSelectorList(completeIds, '.dark ', '::after')} {
  border-color: ${palette.completeBorderDark};
  background-color: ${palette.completeBgDark};
  color: ${palette.completeTextDark};
}`);
  }

  // Emit one rule pair per distinct (done/total) bucket so identical progress rings share SVGs.
  for (const bucket of buckets.values()) {
    const activeColor = bucket.isComplete ? palette.completeStroke : palette.activeStroke;
    const lightRingUrl = buildProgressRingSvgDataUrl({
      size: dims.ring,
      strokeWidth: dims.stroke,
      done: bucket.stats.done,
      total: bucket.stats.total,
      trackColor: palette.emptyTrackLight,
      activeColor,
    });
    const darkRingUrl = buildProgressRingSvgDataUrl({
      size: dims.ring,
      strokeWidth: dims.stroke,
      done: bucket.stats.done,
      total: bucket.stats.total,
      trackColor: palette.emptyTrackDark,
      activeColor,
    });

    const reservedPadding = estimateReservedRightPadding(
      bucket.label,
      dims.ring,
      dims.fontSize,
      ringOnly
    );

    lines.push(`${buildRowSelectorList(bucket.ids)} {
  padding-right: ${reservedPadding}px !important;
}`);

    lines.push(`${buildRowSelectorList(bucket.ids, '', '::after')} {
  content: "${escapeCssString(bucket.label)}";
  background-image: ${lightRingUrl};
}`);

    lines.push(`${buildRowSelectorList(bucket.ids, '.dark ', '::after')} {
  background-image: ${darkRingUrl};
}`);
  }

  return lines.join('\n\n');
}
