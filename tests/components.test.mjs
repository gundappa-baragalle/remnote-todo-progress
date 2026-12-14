import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const React = require('react');
const ReactDOMServer = require('react-dom/server');

function loadTsxModule(relativePath) {
  const entry = path.resolve(process.cwd(), relativePath);
  const result = esbuild.buildSync({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    external: ['react', 'react-dom'],
    jsx: 'transform',
  });
  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', code);
  fn(mod.exports, require, mod);
  return mod.exports;
}

const {
  BulletProgressBadge,
  CircularProgressRing,
  DocumentProgressBanner,
  HiddenPlaceholder,
} = loadTsxModule('src/components/CircularProgress.tsx');
const { DEFAULT_SETTINGS, THEME_PALETTES } = loadTsxModule('src/constants.ts');

describe('CircularProgress components', () => {
  it('renders HiddenPlaceholder as a zero-footprint container', () => {
    const html = ReactDOMServer.renderToStaticMarkup(React.createElement(HiddenPlaceholder));
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, /width:0/);
    assert.match(html, /height:0/);
  });

  it('renders CircularProgressRing with proportional stroke-dashoffset and completion checkmark', () => {
    const partialHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CircularProgressRing, {
        size: 20,
        strokeWidth: 2,
        done: 1,
        total: 2,
        palette: THEME_PALETTES.blue,
        isDark: false,
      })
    );
    assert.equal((partialHtml.match(/<circle /g) || []).length, 2);
    assert.equal((partialHtml.match(/<path /g) || []).length, 0);
    assert.match(partialHtml, /stroke="#3B82F6"/);

    const completeHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CircularProgressRing, {
        size: 20,
        strokeWidth: 2,
        done: 2,
        total: 2,
        palette: THEME_PALETTES.blue,
        isDark: false,
      })
    );
    assert.equal((completeHtml.match(/<circle /g) || []).length, 2);
    assert.equal((completeHtml.match(/<path /g) || []).length, 1);
    assert.match(completeHtml, /stroke="#10B981"/);
  });

  it('renders BulletProgressBadge across label formats and scope toggle states', () => {
    const noop = () => {};
    const countHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BulletProgressBadge, {
        stats: { done: 2, total: 5 },
        settings: DEFAULT_SETTINGS,
        isDark: false,
        onToggleScope: noop,
      })
    );
    assert.match(countHtml, />2\/5</);
    assert.match(countHtml, />All</);
    assert.match(countHtml, /aria-pressed="false"/);
    assert.match(countHtml, /2 of 5 child to-dos completed \(40%\)/);

    const directBothHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BulletProgressBadge, {
        stats: { done: 2, total: 5 },
        settings: { ...DEFAULT_SETTINGS, countScope: 'direct', labelFormat: 'both' },
        isDark: true,
        onToggleScope: noop,
      })
    );
    assert.match(directBothHtml, />2\/5 · 40%</);
    assert.match(directBothHtml, />Direct</);
    assert.match(directBothHtml, /aria-pressed="true"/);

    const ringOnlyHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BulletProgressBadge, {
        stats: { done: 3, total: 3 },
        settings: { ...DEFAULT_SETTINGS, labelFormat: 'ring-only' },
        isDark: false,
      })
    );
    assert.doesNotMatch(ringOnlyHtml, />3\/3</);
    assert.match(ringOnlyHtml, /All 3 child to-dos completed \(100%\)/);
  });

  it('renders DocumentProgressBanner with summary counts, scope toggle, and item list button', () => {
    const noop = () => {};
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DocumentProgressBanner, {
        stats: { done: 2, total: 4 },
        items: [
          { id: '1', text: 'Task A', done: true },
          { id: '2', text: 'Task B', done: true },
          { id: '3', text: 'Task C', done: false },
          { id: '4', text: 'Task D', done: false },
        ],
        settings: DEFAULT_SETTINGS,
        isDark: false,
        onToggleScope: noop,
      })
    );
    assert.match(html, /2 \/ 4 to-dos done/);
    assert.match(html, />50%</);
    assert.match(html, /2 remaining/);
    assert.match(html, />All to-dos</);
    assert.match(html, /View 4/);

    const directHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DocumentProgressBanner, {
        stats: { done: 4, total: 5 },
        items: [],
        settings: { ...DEFAULT_SETTINGS, countScope: 'direct', colorTheme: 'indigo' },
        isDark: true,
        onToggleScope: noop,
      })
    );
    assert.match(directHtml, /4 \/ 5 direct to-dos done/);
    assert.match(directHtml, />Direct only</);
    assert.match(directHtml, /aria-pressed="true"/);
    assert.match(directHtml, /#A5B4FC/i);

    const nestedOnlyHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DocumentProgressBanner, {
        stats: { done: 0, total: 0 },
        items: [],
        settings: { ...DEFAULT_SETTINGS, countScope: 'direct' },
        isDark: false,
        hasAnyNestedTodos: true,
        onToggleScope: noop,
      })
    );
    assert.match(nestedOnlyHtml, /No direct child to-dos · nested exist/);
  });
});
