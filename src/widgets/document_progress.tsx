import { useCallback } from 'react';
import { renderWidget, usePlugin } from '@remnote/plugin-sdk';
import { DocumentProgressBanner, HiddenPlaceholder } from '../components/CircularProgress';
import {
  useDocumentContextRemId,
  useIsDarkMode,
  useTodoProgress,
  useTodoProgressSettings,
  useToggleCountScope,
  useTransparentFrame,
} from '../hooks/useTodoProgress';
import '../style.css';
import '../index.css';

export const DocumentProgressWidget = () => {
  useTransparentFrame();
  const plugin = usePlugin();
  const documentId = useDocumentContextRemId();
  const settings = useTodoProgressSettings();
  const isDark = useIsDarkMode();
  const toggleScope = useToggleCountScope(settings.countScope);

  const enabled =
    settings.documentLocation === 'below-title' || settings.documentLocation === 'both';

  const { stats, items, hasAnyNestedTodos } = useTodoProgress(documentId, {
    enabled,
    countScope: settings.countScope,
    includeItems: true,
    checkNestedFallback: true,
  });

  const shouldHide =
    !enabled ||
    !documentId ||
    (settings.hideWhenEmpty && stats.total === 0 && !hasAnyNestedTodos);

  const handleJumpToRem = useCallback(
    async (remId: string) => {
      try {
        const rem = await plugin.rem.findOne(remId);
        await rem?.openRemInContext();
      } catch {
        // Ignore navigation errors if a Rem was concurrently removed.
      }
    },
    [plugin]
  );

  if (shouldHide) {
    return <HiddenPlaceholder />;
  }

  return (
    <DocumentProgressBanner
      key={documentId}
      stats={stats}
      items={items}
      settings={settings}
      isDark={isDark}
      hasAnyNestedTodos={hasAnyNestedTodos}
      onJumpToRem={handleJumpToRem}
      onToggleScope={toggleScope}
    />
  );
};

renderWidget(DocumentProgressWidget);
