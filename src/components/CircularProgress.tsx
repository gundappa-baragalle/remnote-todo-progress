import React, { useState } from 'react';
import {
  CountScope,
  RING_SIZE_PX,
  RingPalette,
  THEME_PALETTES,
  TodoItemSummary,
  TodoProgressSettings,
  TodoProgressStats,
} from '../constants';
import {
  buildProgressTooltip,
  calculateProgressPercent,
  formatProgressLabel,
} from '../utils/todoStats';

export const HiddenPlaceholder: React.FC = () => (
  <div
    aria-hidden="true"
    style={{
      width: 0,
      height: 0,
      overflow: 'hidden',
      pointerEvents: 'none',
    }}
  />
);

export interface CircularProgressRingProps {
  size: number;
  strokeWidth: number;
  done: number;
  total: number;
  palette: RingPalette;
  isDark: boolean;
  showCenterCheck?: boolean;
}

export const CircularProgressRing: React.FC<CircularProgressRingProps> = ({
  size,
  strokeWidth,
  done,
  total,
  palette,
  isDark,
  showCenterCheck = true,
}) => {
  const center = size / 2;
  const radius = Math.max(1, center - strokeWidth / 2);
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
  const dashOffset = circumference * (1 - ratio);
  const isComplete = total > 0 && done === total;

  const trackColor = isDark ? palette.emptyTrackDark : palette.emptyTrackLight;
  const activeColor = isComplete ? palette.completeStroke : palette.activeStroke;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ display: 'block', flexShrink: 0 }}
      aria-hidden="true"
    >
      <circle
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        stroke={trackColor}
        strokeWidth={strokeWidth}
      />
      {ratio > 0 && (
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={activeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
          style={{
            transition: 'stroke-dashoffset 220ms ease, stroke 200ms ease',
          }}
        />
      )}
      {isComplete && showCenterCheck && (
        <path
          d={`M ${size * 0.31} ${size * 0.52} L ${size * 0.45} ${size * 0.66} L ${size * 0.7} ${
            size * 0.36
          }`}
          fill="none"
          stroke={activeColor}
          strokeWidth={Math.max(1.4, strokeWidth * 0.8)}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};

interface ScopeGlyphProps {
  scope: CountScope;
  size?: number;
}

const ScopeGlyph: React.FC<ScopeGlyphProps> = ({ scope, size = 11 }) => {
  if (scope === 'direct') {
    return (
      <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" style={{ flexShrink: 0 }}>
        <circle cx="3" cy="3.5" r="1.3" fill="currentColor" />
        <line x1="5.5" y1="3.5" x2="10.5" y2="3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="3" cy="8.5" r="1.3" fill="currentColor" />
        <line x1="5.5" y1="8.5" x2="10.5" y2="8.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="2.5" cy="2.8" r="1.2" fill="currentColor" />
      <line x1="4.8" y1="2.8" x2="10.5" y2="2.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="4.8" cy="6.2" r="1.1" fill="currentColor" />
      <line x1="7" y1="6.2" x2="10.5" y2="6.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="4.8" cy="9.4" r="1.1" fill="currentColor" />
      <line x1="7" y1="9.4" x2="10.5" y2="9.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
};

function getScopeButtonTooltip(scope: CountScope): string {
  return scope === 'direct'
    ? 'Direct child bullets only — click to switch all progress bars to all nested to-dos'
    : 'All nested to-dos — click to switch all progress bars to direct child bullets only';
}

export interface BulletProgressBadgeProps {
  stats: TodoProgressStats;
  settings: TodoProgressSettings;
  isDark: boolean;
  isDocument?: boolean;
  onToggleScope?: () => void;
}

export const BulletProgressBadge: React.FC<BulletProgressBadgeProps> = ({
  stats,
  settings,
  isDark,
  isDocument = false,
  onToggleScope,
}) => {
  const palette = THEME_PALETTES[settings.colorTheme];
  const dims = RING_SIZE_PX[settings.ringSize];
  const isComplete = stats.total > 0 && stats.done === stats.total;
  const label = formatProgressLabel(stats, settings.labelFormat);
  const tooltip = buildProgressTooltip(stats, settings.countScope, isDocument);
  const isDirect = settings.countScope === 'direct';

  const bgColor = isComplete
    ? isDark
      ? palette.completeBgDark
      : palette.completeBgLight
    : isDark
      ? palette.badgeBgDark
      : palette.badgeBgLight;
  const borderColor = isComplete
    ? isDark
      ? palette.completeBorderDark
      : palette.completeBorderLight
    : isDark
      ? palette.badgeBorderDark
      : palette.badgeBorderLight;
  const textColor = isComplete
    ? isDark
      ? palette.completeTextDark
      : palette.completeTextLight
    : isDark
      ? '#CBD5E1'
      : '#334155';

  const toggleBg = isDirect
    ? isDark
      ? palette.toggleBgDark
      : palette.toggleBgLight
    : isDark
      ? 'rgba(148, 163, 184, 0.14)'
      : 'rgba(148, 163, 184, 0.16)';
  const toggleColor = isDirect
    ? isDark
      ? palette.toggleTextDark
      : palette.toggleTextLight
    : isDark
      ? '#94A3B8'
      : '#475569';

  return (
    <div
      role="status"
      title={tooltip}
      aria-label={tooltip}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: label ? '2px 5px 2px 5px' : '2px 4px',
        borderRadius: '9999px',
        backgroundColor: bgColor,
        border: `1px solid ${borderColor}`,
        color: textColor,
        fontSize: `${dims.fontSize}px`,
        fontWeight: 500,
        lineHeight: 1.2,
        whiteSpace: 'nowrap',
        width: 'max-content',
        flexShrink: 0,
        fontVariantNumeric: 'tabular-nums',
        transition: 'background-color 160ms ease, border-color 160ms ease, color 160ms ease',
        userSelect: 'none',
        boxSizing: 'border-box',
        verticalAlign: 'middle',
      }}
    >
      <CircularProgressRing
        size={dims.ring}
        strokeWidth={dims.stroke}
        done={stats.done}
        total={stats.total}
        palette={palette}
        isDark={isDark}
      />
      {label && <span>{label}</span>}
      {onToggleScope && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleScope();
          }}
          title={getScopeButtonTooltip(settings.countScope)}
          aria-pressed={isDirect}
          aria-label={getScopeButtonTooltip(settings.countScope)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            padding: '1px 5px',
            borderRadius: '9999px',
            border: 'none',
            backgroundColor: toggleBg,
            color: toggleColor,
            fontSize: `${Math.max(9.5, dims.fontSize - 1)}px`,
            fontWeight: 600,
            lineHeight: 1.2,
            cursor: 'pointer',
            transition: 'background-color 150ms ease, color 150ms ease, opacity 150ms ease',
            flexShrink: 0,
          }}
        >
          <ScopeGlyph scope={settings.countScope} size={Math.max(9, dims.fontSize - 1)} />
          <span>{isDirect ? 'Direct' : 'All'}</span>
        </button>
      )}
    </div>
  );
};

export interface DocumentProgressBannerProps {
  stats: TodoProgressStats;
  items: TodoItemSummary[];
  settings: TodoProgressSettings;
  isDark: boolean;
  hasAnyNestedTodos?: boolean;
  onJumpToRem?: (remId: string) => void;
  onToggleScope?: () => void;
}

export const DocumentProgressBanner: React.FC<DocumentProgressBannerProps> = ({
  stats,
  items,
  settings,
  isDark,
  hasAnyNestedTodos = false,
  onJumpToRem,
  onToggleScope,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [filterMode, setFilterMode] = useState<'remaining' | 'all'>('remaining');
  const palette = THEME_PALETTES[settings.colorTheme];
  const percent = calculateProgressPercent(stats.done, stats.total);
  const isComplete = stats.total > 0 && stats.done === stats.total;
  const remaining = Math.max(0, stats.total - stats.done);
  const tooltip = buildProgressTooltip(stats, settings.countScope, true);
  const isDirect = settings.countScope === 'direct';

  const remainingItems = items.filter((item) => !item.done);
  const hasBothGroups = remainingItems.length > 0 && remainingItems.length < items.length;
  const effectiveFilter = hasBothGroups ? filterMode : 'all';
  const visibleItems = effectiveFilter === 'remaining' ? remainingItems : items;

  const containerBg = isComplete
    ? isDark
      ? palette.completeBgDark
      : palette.completeBgLight
    : isDark
      ? 'rgba(30, 41, 59, 0.55)'
      : 'rgba(248, 250, 252, 0.95)';
  const containerBorder = isComplete
    ? isDark
      ? palette.completeBorderDark
      : palette.completeBorderLight
    : isDark
      ? 'rgba(71, 85, 105, 0.65)'
      : 'rgba(226, 232, 240, 1)';
  const primaryText = isDark ? '#F1F5F9' : '#0F172A';
  const mutedText = isDark ? '#94A3B8' : '#64748B';
  const accentText = isComplete
    ? isDark
      ? palette.completeTextDark
      : palette.completeTextLight
    : palette.activeStroke;

  const toggleBtnBg = isDirect
    ? isDark
      ? palette.toggleBgDark
      : palette.toggleBgLight
    : isDark
      ? 'rgba(15, 23, 42, 0.5)'
      : '#FFFFFF';
  const toggleBtnBorder = isDirect
    ? isDark
      ? palette.toggleBorderDark
      : palette.toggleBorderLight
    : containerBorder;
  const toggleBtnText = isDirect
    ? isDark
      ? palette.toggleTextDark
      : palette.toggleTextLight
    : mutedText;

  const hoverSurface = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.05)';

  return (
    <div
      style={{
        width: '100%',
        padding: '4px 0',
        boxSizing: 'border-box',
      }}
    >
      <style>{`
        .td-banner-btn {
          transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, filter 140ms ease;
        }
        .td-banner-btn:hover {
          filter: brightness(${isDark ? '1.14' : '0.96'});
        }
        .td-banner-btn:focus-visible,
        .td-checklist-item:focus-visible {
          outline: 2px solid ${palette.activeStroke};
          outline-offset: 1px;
        }
        .td-checklist-item {
          transition: background-color 120ms ease;
        }
        .td-checklist-item:hover {
          background-color: ${hoverSurface} !important;
        }
        .td-checklist-item .td-jump-arrow {
          opacity: 0;
          transition: opacity 120ms ease;
        }
        .td-checklist-item:hover .td-jump-arrow,
        .td-checklist-item:focus-visible .td-jump-arrow {
          opacity: 0.75;
        }
      `}</style>
      <div
        role="region"
        aria-label={tooltip}
        title={tooltip}
        style={{
          borderRadius: '10px',
          backgroundColor: containerBg,
          border: `1px solid ${containerBorder}`,
          padding: '7px 12px',
          boxSizing: 'border-box',
          color: primaryText,
          fontVariantNumeric: 'tabular-nums',
          transition: 'background-color 180ms ease, border-color 180ms ease',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <CircularProgressRing
              size={24}
              strokeWidth={2.8}
              done={stats.done}
              total={stats.total}
              palette={palette}
              isDark={isDark}
            />
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '13px', fontWeight: 600 }}>
                {stats.done} / {stats.total} {isDirect ? 'direct to-dos done' : 'to-dos done'}
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: accentText,
                }}
              >
                {percent}%
              </span>
              <span style={{ fontSize: '11.5px', color: mutedText }}>
                {stats.total === 0
                  ? isDirect
                    ? hasAnyNestedTodos
                      ? 'No direct child to-dos · nested exist'
                      : 'No direct child to-dos'
                    : 'No to-dos in this document'
                  : isComplete
                    ? 'All completed'
                    : `${remaining} remaining`}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {onToggleScope && (
              <button
                type="button"
                className="td-banner-btn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onToggleScope}
                title={getScopeButtonTooltip(settings.countScope)}
                aria-pressed={isDirect}
                aria-label={getScopeButtonTooltip(settings.countScope)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  border: `1px solid ${toggleBtnBorder}`,
                  backgroundColor: toggleBtnBg,
                  color: toggleBtnText,
                  borderRadius: '6px',
                  padding: '3px 8px',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <ScopeGlyph scope={settings.countScope} size={11} />
                <span>{isDirect ? 'Direct only' : 'All to-dos'}</span>
              </button>
            )}

            {items.length > 0 && (
              <button
                type="button"
                className="td-banner-btn"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                style={{
                  border: `1px solid ${containerBorder}`,
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.5)' : '#FFFFFF',
                  color: mutedText,
                  borderRadius: '6px',
                  padding: '3px 8px',
                  fontSize: '11px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {expanded ? 'Hide list' : `View ${items.length}`}
              </button>
            )}
          </div>
        </div>

        {expanded && items.length > 0 && (
          <div
            style={{
              marginTop: '8px',
              paddingTop: '8px',
              borderTop: `1px solid ${containerBorder}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            {hasBothGroups && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {(
                  [
                    { key: 'remaining', label: `Remaining (${remainingItems.length})` },
                    { key: 'all', label: `All (${items.length})` },
                  ] as const
                ).map((tab) => {
                  const active = effectiveFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      className="td-banner-btn"
                      onClick={() => setFilterMode(tab.key)}
                      aria-pressed={active}
                      style={{
                        border: `1px solid ${
                          active
                            ? isDark
                              ? palette.toggleBorderDark
                              : palette.toggleBorderLight
                            : containerBorder
                        }`,
                        backgroundColor: active
                          ? isDark
                            ? palette.toggleBgDark
                            : palette.toggleBgLight
                          : 'transparent',
                        color: active
                          ? isDark
                            ? palette.toggleTextDark
                            : palette.toggleTextLight
                          : mutedText,
                        borderRadius: '9999px',
                        padding: '1px 8px',
                        fontSize: '10.5px',
                        fontWeight: active ? 600 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div
              style={{
                maxHeight: '200px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
              }}
            >
              {visibleItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="td-checklist-item"
                  onClick={() => onJumpToRem?.(item.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '7px',
                    width: '100%',
                    textAlign: 'left',
                    padding: '4px 6px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: item.done ? mutedText : primaryText,
                    fontSize: '12px',
                    cursor: onJumpToRem ? 'pointer' : 'default',
                    textDecoration: item.done ? 'line-through' : 'none',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                    <span
                      aria-hidden="true"
                      style={{
                        width: '13px',
                        height: '13px',
                        borderRadius: '3px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '9px',
                        flexShrink: 0,
                        backgroundColor: item.done ? palette.completeStroke : 'transparent',
                        border: `1.5px solid ${
                          item.done ? palette.completeStroke : isDark ? '#64748B' : '#94A3B8'
                        }`,
                        color: '#FFFFFF',
                      }}
                    >
                      {item.done ? '✓' : ''}
                    </span>
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.text}
                    </span>
                  </span>
                  {onJumpToRem && (
                    <span
                      aria-hidden="true"
                      className="td-jump-arrow"
                      style={{ fontSize: '10.5px', color: mutedText, flexShrink: 0 }}
                    >
                      ↗
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
