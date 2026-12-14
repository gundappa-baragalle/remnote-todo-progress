import { renderWidget, usePlugin } from '@remnote/plugin-sdk';
import { BulletProgressBadge } from '../components/CircularProgress';
import {
  useIsDarkMode,
  usePaneContextRemId,
  useTodoProgress,
  useTodoProgressSettings,
  useToggleCountScope,
  useTransparentFrame,
} from '../hooks/useTodoProgress';
import '../style.css';
import '../index.css';

export const PaneProgressWidget = () => {
  useTransparentFrame();
  const plugin = usePlugin();
  const openRemId = usePaneContextRemId();
  const settings = useTodoProgressSettings();
  const isDark = useIsDarkMode();
  const toggleScope = useToggleCountScope(settings.countScope);

  const enabled =
    settings.documentLocation === 'pane-header' || settings.documentLocation === 'both';

  const { stats, hasAnyNestedTodos } = useTodoProgress(openRemId, {
    enabled,
    countScope: settings.countScope,
    includeItems: false,
    checkNestedFallback: true,
  });

  if (
    !enabled ||
    !openRemId ||
    (settings.hideWhenEmpty && stats.total === 0 && !hasAnyNestedTodos)
  ) {
    return plugin.isNative ? <span style={{ display: 'inline-block' }} /> : null;
  }

  return (
    <BulletProgressBadge
      stats={stats}
      settings={settings}
      isDark={isDark}
      isDocument
      onToggleScope={toggleScope}
    />
  );
};

renderWidget(PaneProgressWidget);
