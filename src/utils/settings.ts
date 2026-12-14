import type { RNPlugin } from '@remnote/plugin-sdk';
import {
  ColorTheme,
  CountScope,
  DEFAULT_SETTINGS,
  DocumentLocationMode,
  LabelFormat,
  RingSize,
  SETTING_IDS,
  STORAGE_KEYS,
  TodoProgressSettings,
} from '../constants';

export interface SettingsReadablePlugin {
  storage: Pick<RNPlugin['storage'], 'getSynced'>;
  settings: Pick<RNPlugin['settings'], 'getSetting'>;
}

export function normalizeEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

/** Reads effective plugin settings, preferring the synced toggle override for count scope. */
export async function readTodoProgressSettings(
  plugin: SettingsReadablePlugin
): Promise<TodoProgressSettings> {
  const [
    syncedScope,
    settingScope,
    showInBullets,
    documentLocation,
    labelFormat,
    colorTheme,
    ringSize,
    hideWhenEmpty,
  ] = await Promise.all([
    plugin.storage.getSynced<CountScope>(STORAGE_KEYS.COUNT_SCOPE),
    plugin.settings.getSetting<CountScope>(SETTING_IDS.COUNT_SCOPE),
    plugin.settings.getSetting<boolean>(SETTING_IDS.SHOW_IN_BULLETS),
    plugin.settings.getSetting<DocumentLocationMode>(SETTING_IDS.DOCUMENT_LOCATION),
    plugin.settings.getSetting<LabelFormat>(SETTING_IDS.LABEL_FORMAT),
    plugin.settings.getSetting<ColorTheme>(SETTING_IDS.COLOR_THEME),
    plugin.settings.getSetting<RingSize>(SETTING_IDS.RING_SIZE),
    plugin.settings.getSetting<boolean>(SETTING_IDS.HIDE_WHEN_EMPTY),
  ]);

  const effectiveScope = normalizeEnum(
    syncedScope ?? settingScope,
    ['descendants', 'direct'],
    DEFAULT_SETTINGS.countScope
  );

  return {
    countScope: effectiveScope,
    showInBullets:
      typeof showInBullets === 'boolean' ? showInBullets : DEFAULT_SETTINGS.showInBullets,
    documentLocation: normalizeEnum(
      documentLocation,
      ['below-title', 'pane-header', 'both', 'hidden'],
      DEFAULT_SETTINGS.documentLocation
    ),
    labelFormat: normalizeEnum(
      labelFormat,
      ['count', 'percent', 'both', 'ring-only'],
      DEFAULT_SETTINGS.labelFormat
    ),
    colorTheme: normalizeEnum(
      colorTheme,
      ['blue', 'indigo', 'teal', 'amber', 'slate'],
      DEFAULT_SETTINGS.colorTheme
    ),
    ringSize: normalizeEnum(ringSize, ['small', 'medium', 'large'], DEFAULT_SETTINGS.ringSize),
    hideWhenEmpty:
      typeof hideWhenEmpty === 'boolean' ? hideWhenEmpty : DEFAULT_SETTINGS.hideWhenEmpty,
  };
}

/** Flips the synced counting scope between direct children only and all nested descendants. */
export async function toggleCountScopeSetting(
  plugin: Pick<RNPlugin, 'storage' | 'settings'>,
  explicitCurrentScope?: CountScope
): Promise<CountScope> {
  const currentScope =
    explicitCurrentScope ?? (await readTodoProgressSettings(plugin)).countScope;
  const nextScope: CountScope = currentScope === 'direct' ? 'descendants' : 'direct';
  await plugin.storage.setSynced(STORAGE_KEYS.COUNT_SCOPE, nextScope);
  return nextScope;
}
