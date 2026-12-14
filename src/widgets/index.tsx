import { declareIndexPlugin, type ReactRNPlugin, WidgetLocation } from '@remnote/plugin-sdk';
import {
  COMMAND_IDS,
  CountScope,
  CSS_IDS,
  DEFAULT_SETTINGS,
  SETTING_IDS,
  STORAGE_KEYS,
} from '../constants';
import { type BulletCssSyncController, registerBulletCssSync } from '../lib/bulletCssSync';
import { toggleCountScopeSetting } from '../utils/settings';
import '../style.css';
import '../index.css';

const FRAME_TRANSPARENCY_CSS = `
  iframe[src*="widgetName=document_progress"],
  iframe[src*="widgetName=pane_progress"] {
    color-scheme: light !important;
    background: transparent !important;
  }
`;

let bulletCssController: BulletCssSyncController | null = null;

async function onActivate(plugin: ReactRNPlugin) {
  await plugin.settings.registerDropdownSetting({
    id: SETTING_IDS.COUNT_SCOPE,
    title: 'To-do Counting Scope',
    description:
      'Default scope for progress bars (can also be toggled directly from any progress bar).',
    defaultValue: DEFAULT_SETTINGS.countScope,
    options: [
      {
        key: 'descendants',
        label: 'All nested sub-bullets (Recursive)',
        value: 'descendants',
      },
      {
        key: 'direct',
        label: 'Direct child bullets only',
        value: 'direct',
      },
    ],
  });

  await plugin.settings.registerBooleanSetting({
    id: SETTING_IDS.SHOW_IN_BULLETS,
    title: 'Show Progress on Bullets',
    description: 'Show a circular progress bar next to bullets that have child to-dos.',
    defaultValue: DEFAULT_SETTINGS.showInBullets,
  });

  await plugin.settings.registerDropdownSetting({
    id: SETTING_IDS.DOCUMENT_LOCATION,
    title: 'Opened Document Progress Position',
    description: 'Where to show the circular to-do progress bar for the currently opened document.',
    defaultValue: DEFAULT_SETTINGS.documentLocation,
    options: [
      {
        key: 'below-title',
        label: 'Below Document Title (Recommended)',
        value: 'below-title',
      },
      {
        key: 'pane-header',
        label: 'Pane Header Bar',
        value: 'pane-header',
      },
      {
        key: 'both',
        label: 'Both Below Title & Pane Header',
        value: 'both',
      },
      {
        key: 'hidden',
        label: 'Hidden',
        value: 'hidden',
      },
    ],
  });

  await plugin.settings.registerDropdownSetting({
    id: SETTING_IDS.LABEL_FORMAT,
    title: 'Progress Label Format',
    description: 'How progress text is displayed alongside the circular progress ring.',
    defaultValue: DEFAULT_SETTINGS.labelFormat,
    options: [
      {
        key: 'count',
        label: 'Done / Total (e.g. 2/5)',
        value: 'count',
      },
      {
        key: 'percent',
        label: 'Percentage (e.g. 40%)',
        value: 'percent',
      },
      {
        key: 'both',
        label: 'Count & Percentage (e.g. 2/5 · 40%)',
        value: 'both',
      },
      {
        key: 'ring-only',
        label: 'Circular Ring Only (tooltip on hover)',
        value: 'ring-only',
      },
    ],
  });

  await plugin.settings.registerDropdownSetting({
    id: SETTING_IDS.COLOR_THEME,
    title: 'Progress Ring Accent Color',
    description: 'Accent color for active progress rings (completed 100% rings turn green).',
    defaultValue: DEFAULT_SETTINGS.colorTheme,
    options: [
      { key: 'blue', label: 'Blue (Default)', value: 'blue' },
      { key: 'indigo', label: 'Indigo', value: 'indigo' },
      { key: 'teal', label: 'Teal', value: 'teal' },
      { key: 'amber', label: 'Amber', value: 'amber' },
      { key: 'slate', label: 'Neutral Slate', value: 'slate' },
    ],
  });

  await plugin.settings.registerDropdownSetting({
    id: SETTING_IDS.RING_SIZE,
    title: 'Bullet Ring Size',
    description: 'Size of the circular progress ring shown beside each bullet.',
    defaultValue: DEFAULT_SETTINGS.ringSize,
    options: [
      { key: 'small', label: 'Compact (13px)', value: 'small' },
      { key: 'medium', label: 'Medium (15px)', value: 'medium' },
      { key: 'large', label: 'Large (18px)', value: 'large' },
    ],
  });

  await plugin.settings.registerBooleanSetting({
    id: SETTING_IDS.HIDE_WHEN_EMPTY,
    title: 'Hide Document Progress When Empty',
    description: 'Hide the document progress bar when an opened document contains zero to-dos.',
    defaultValue: DEFAULT_SETTINGS.hideWhenEmpty,
  });

  await plugin.app.registerCSS(CSS_IDS.IFRAME_TRANSPARENCY, FRAME_TRANSPARENCY_CSS);

  bulletCssController?.dispose();
  bulletCssController = registerBulletCssSync(plugin);

  // Sync changes made in RemNote's Plugin Settings dropdown into shared synced storage
  // without overwriting inline progress-bar button toggles on startup.
  plugin.track(async (reactivePlugin) => {
    const settingScope = await reactivePlugin.settings.getSetting<CountScope>(
      SETTING_IDS.COUNT_SCOPE
    );
    if (settingScope !== 'direct' && settingScope !== 'descendants') {
      return;
    }
    const [lastSettingScope, currentSyncedScope] = await Promise.all([
      plugin.storage.getSynced<CountScope>(STORAGE_KEYS.LAST_SETTING_COUNT_SCOPE),
      plugin.storage.getSynced<CountScope>(STORAGE_KEYS.COUNT_SCOPE),
    ]);

    if (!currentSyncedScope || settingScope !== lastSettingScope) {
      await plugin.storage.setSynced(STORAGE_KEYS.LAST_SETTING_COUNT_SCOPE, settingScope);
      if (currentSyncedScope !== settingScope) {
        await plugin.storage.setSynced(STORAGE_KEYS.COUNT_SCOPE, settingScope);
      }
      bulletCssController?.scheduleRefresh(25, { reuseSnapshots: true });
    }
  });

  await plugin.app.registerCommand({
    id: COMMAND_IDS.TOGGLE_COUNT_SCOPE,
    name: 'Toggle To-Do Scope (Direct Children vs. All Nested)',
    description: 'Switch all progress bars between direct child bullets only and all nested to-dos.',
    quickCode: 'tdscope',
    action: async () => {
      const nextScope = await toggleCountScopeSetting(plugin);
      bulletCssController?.scheduleRefresh(10, { reuseSnapshots: true });
      await plugin.app.toast(
        nextScope === 'direct'
          ? 'To-do progress: Direct child bullets only'
          : 'To-do progress: All nested to-dos'
      );
    },
  });

  await plugin.app.registerWidget('document_progress', WidgetLocation.DocumentBelowTitle, {
    dimensions: { height: 'auto', width: '100%' },
  });

  await plugin.app.registerWidget('pane_progress', WidgetLocation.PaneHeader, {
    dimensions: { height: 'auto', width: 'auto' },
  });
}

async function onDeactivate(_: ReactRNPlugin) {
  bulletCssController?.dispose();
  bulletCssController = null;
}

declareIndexPlugin(onActivate, onDeactivate);
