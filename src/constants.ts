export const SETTING_IDS = {
  COUNT_SCOPE: 'count-scope',
  SHOW_IN_BULLETS: 'show-in-bullets',
  DOCUMENT_LOCATION: 'document-location',
  LABEL_FORMAT: 'label-format',
  COLOR_THEME: 'color-theme',
  RING_SIZE: 'ring-size',
  HIDE_WHEN_EMPTY: 'hide-when-empty',
} as const;

export const STORAGE_KEYS = {
  COUNT_SCOPE: 'todo-progress-count-scope',
  LAST_SETTING_COUNT_SCOPE: 'todo-progress-last-setting-count-scope',
} as const;

export const CSS_IDS = {
  IFRAME_TRANSPARENCY: 'todo-progress-iframe-transparency',
  BULLET_PROGRESS: 'todo-circular-progress-bullets',
} as const;

export const COMMAND_IDS = {
  TOGGLE_COUNT_SCOPE: 'toggle-todo-counting-scope',
} as const;

export type CountScope = 'descendants' | 'direct';
export type DocumentLocationMode = 'below-title' | 'pane-header' | 'both' | 'hidden';
export type LabelFormat = 'count' | 'percent' | 'both' | 'ring-only';
export type ColorTheme = 'blue' | 'indigo' | 'teal' | 'amber' | 'slate';
export type RingSize = 'small' | 'medium' | 'large';

export interface TodoProgressSettings {
  countScope: CountScope;
  showInBullets: boolean;
  documentLocation: DocumentLocationMode;
  labelFormat: LabelFormat;
  colorTheme: ColorTheme;
  ringSize: RingSize;
  hideWhenEmpty: boolean;
}

export const DEFAULT_SETTINGS: TodoProgressSettings = {
  countScope: 'descendants',
  showInBullets: true,
  documentLocation: 'below-title',
  labelFormat: 'count',
  colorTheme: 'blue',
  ringSize: 'medium',
  hideWhenEmpty: true,
};

export interface TodoProgressStats {
  done: number;
  total: number;
}

export interface TodoItemSummary {
  id: string;
  text: string;
  done: boolean;
}

export interface RingPalette {
  activeStroke: string;
  completeStroke: string;
  emptyTrackLight: string;
  emptyTrackDark: string;
  badgeBgLight: string;
  badgeBgDark: string;
  badgeBorderLight: string;
  badgeBorderDark: string;
  completeBgLight: string;
  completeBgDark: string;
  completeBorderLight: string;
  completeBorderDark: string;
  completeTextLight: string;
  completeTextDark: string;
  toggleBgLight: string;
  toggleBgDark: string;
  toggleBorderLight: string;
  toggleBorderDark: string;
  toggleTextLight: string;
  toggleTextDark: string;
}

export const THEME_PALETTES: Record<ColorTheme, RingPalette> = {
  blue: {
    activeStroke: '#3B82F6',
    completeStroke: '#10B981',
    emptyTrackLight: '#E2E8F0',
    emptyTrackDark: '#334155',
    badgeBgLight: 'rgba(241, 245, 249, 0.9)',
    badgeBgDark: 'rgba(30, 41, 59, 0.85)',
    badgeBorderLight: 'rgba(203, 213, 225, 0.85)',
    badgeBorderDark: 'rgba(71, 85, 105, 0.75)',
    completeBgLight: 'rgba(236, 253, 245, 0.95)',
    completeBgDark: 'rgba(6, 78, 59, 0.45)',
    completeBorderLight: 'rgba(167, 243, 208, 0.9)',
    completeBorderDark: 'rgba(16, 185, 129, 0.45)',
    completeTextLight: '#047857',
    completeTextDark: '#6EE7B7',
    toggleBgLight: 'rgba(59, 130, 246, 0.13)',
    toggleBgDark: 'rgba(59, 130, 246, 0.24)',
    toggleBorderLight: 'rgba(59, 130, 246, 0.45)',
    toggleBorderDark: 'rgba(96, 165, 250, 0.55)',
    toggleTextLight: '#1D4ED8',
    toggleTextDark: '#93C5FD',
  },
  indigo: {
    activeStroke: '#6366F1',
    completeStroke: '#10B981',
    emptyTrackLight: '#E2E8F0',
    emptyTrackDark: '#334155',
    badgeBgLight: 'rgba(238, 242, 255, 0.9)',
    badgeBgDark: 'rgba(30, 27, 75, 0.6)',
    badgeBorderLight: 'rgba(199, 210, 254, 0.85)',
    badgeBorderDark: 'rgba(99, 102, 241, 0.4)',
    completeBgLight: 'rgba(236, 253, 245, 0.95)',
    completeBgDark: 'rgba(6, 78, 59, 0.45)',
    completeBorderLight: 'rgba(167, 243, 208, 0.9)',
    completeBorderDark: 'rgba(16, 185, 129, 0.45)',
    completeTextLight: '#047857',
    completeTextDark: '#6EE7B7',
    toggleBgLight: 'rgba(99, 102, 241, 0.13)',
    toggleBgDark: 'rgba(99, 102, 241, 0.26)',
    toggleBorderLight: 'rgba(99, 102, 241, 0.45)',
    toggleBorderDark: 'rgba(129, 140, 248, 0.55)',
    toggleTextLight: '#4338CA',
    toggleTextDark: '#A5B4FC',
  },
  teal: {
    activeStroke: '#0D9488',
    completeStroke: '#10B981',
    emptyTrackLight: '#E2E8F0',
    emptyTrackDark: '#334155',
    badgeBgLight: 'rgba(240, 253, 250, 0.9)',
    badgeBgDark: 'rgba(19, 78, 74, 0.5)',
    badgeBorderLight: 'rgba(153, 246, 228, 0.85)',
    badgeBorderDark: 'rgba(20, 184, 166, 0.4)',
    completeBgLight: 'rgba(236, 253, 245, 0.95)',
    completeBgDark: 'rgba(6, 78, 59, 0.45)',
    completeBorderLight: 'rgba(167, 243, 208, 0.9)',
    completeBorderDark: 'rgba(16, 185, 129, 0.45)',
    completeTextLight: '#047857',
    completeTextDark: '#6EE7B7',
    toggleBgLight: 'rgba(13, 148, 136, 0.13)',
    toggleBgDark: 'rgba(20, 184, 166, 0.24)',
    toggleBorderLight: 'rgba(13, 148, 136, 0.45)',
    toggleBorderDark: 'rgba(45, 212, 191, 0.55)',
    toggleTextLight: '#0F766E',
    toggleTextDark: '#5EEAD4',
  },
  amber: {
    activeStroke: '#D97706',
    completeStroke: '#10B981',
    emptyTrackLight: '#E2E8F0',
    emptyTrackDark: '#334155',
    badgeBgLight: 'rgba(255, 251, 235, 0.95)',
    badgeBgDark: 'rgba(120, 53, 15, 0.45)',
    badgeBorderLight: 'rgba(253, 230, 138, 0.9)',
    badgeBorderDark: 'rgba(245, 158, 11, 0.4)',
    completeBgLight: 'rgba(236, 253, 245, 0.95)',
    completeBgDark: 'rgba(6, 78, 59, 0.45)',
    completeBorderLight: 'rgba(167, 243, 208, 0.9)',
    completeBorderDark: 'rgba(16, 185, 129, 0.45)',
    completeTextLight: '#047857',
    completeTextDark: '#6EE7B7',
    toggleBgLight: 'rgba(217, 119, 6, 0.13)',
    toggleBgDark: 'rgba(245, 158, 11, 0.24)',
    toggleBorderLight: 'rgba(217, 119, 6, 0.45)',
    toggleBorderDark: 'rgba(251, 191, 36, 0.5)',
    toggleTextLight: '#B45309',
    toggleTextDark: '#FCD34D',
  },
  slate: {
    activeStroke: '#475569',
    completeStroke: '#10B981',
    emptyTrackLight: '#E2E8F0',
    emptyTrackDark: '#334155',
    badgeBgLight: 'rgba(248, 250, 252, 0.95)',
    badgeBgDark: 'rgba(30, 41, 59, 0.85)',
    badgeBorderLight: 'rgba(203, 213, 225, 0.85)',
    badgeBorderDark: 'rgba(71, 85, 105, 0.75)',
    completeBgLight: 'rgba(236, 253, 245, 0.95)',
    completeBgDark: 'rgba(6, 78, 59, 0.45)',
    completeBorderLight: 'rgba(167, 243, 208, 0.9)',
    completeBorderDark: 'rgba(16, 185, 129, 0.45)',
    completeTextLight: '#047857',
    completeTextDark: '#6EE7B7',
    toggleBgLight: 'rgba(71, 85, 105, 0.12)',
    toggleBgDark: 'rgba(148, 163, 184, 0.22)',
    toggleBorderLight: 'rgba(100, 116, 139, 0.45)',
    toggleBorderDark: 'rgba(148, 163, 184, 0.5)',
    toggleTextLight: '#334155',
    toggleTextDark: '#E2E8F0',
  },
};

export const RING_SIZE_PX: Record<RingSize, { ring: number; stroke: number; fontSize: number }> = {
  small: { ring: 13, stroke: 2, fontSize: 10.5 },
  medium: { ring: 15, stroke: 2.2, fontSize: 11 },
  large: { ring: 18, stroke: 2.5, fontSize: 12 },
};
