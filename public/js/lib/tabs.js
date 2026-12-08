// Accessible tabs (WAI-ARIA tabs pattern, automatic activation).
// Tabs are real links (#id), so each tab has a URL: the page can deep-link to
// a tab, and the browser's back button steps back through the tabs a reader
// opened. The page decides how the URL changes; this module only switches.

import { h } from './dom.js';
import { icon } from './icons.js';

/**
 * @param {{ id: string, label: string, short?: string, icon?: string, panel: Node[] }[]} items
 * @param {{ label: string, onSelect?: (id: string) => void }} options
 *   onSelect runs when the reader picks a tab (click or arrow keys).
 */
export function createTabs(items, { label, onSelect }) {
  const tabs = items.map((item) => h('a', {
    class: 'tab',
    id: `tab-${item.id}`,
    href: `#${item.id}`,
    role: 'tab',
    'aria-controls': `panel-${item.id}`,
    'aria-selected': 'false',
    tabindex: '-1',
    dataset: { tab: item.id },
  },
  item.icon && icon(item.icon),
  h('span', { class: 'tab__label' }, item.label),
  item.short && h('span', { class: 'tab__short', 'aria-hidden': 'true' }, item.short)));

  // Panel ids differ from the #hash so the browser never jumps to a panel by
  // itself (it would land under the sticky tab bar); the page scrolls instead.
  const panels = items.map((item) => h('section', {
    class: 'tab-panel',
    id: `panel-${item.id}`,
    dataset: { tab: item.id },
    role: 'tabpanel',
    'aria-labelledby': `tab-${item.id}`,
    tabindex: '-1',
    hidden: true,
  },
  // Shown only in print, where every panel is laid out one after another.
  h('p', { class: 'tab-panel__title', 'aria-hidden': 'true' }, item.label),
  item.panel));

  const list = h('div', { class: 'tabs', role: 'tablist', 'aria-label': label }, tabs);
  let current = null;

  function select(id, { focusTab = false } = {}) {
    const index = items.findIndex((item) => item.id === id);
    if (index < 0) return false;
    current = id;
    tabs.forEach((tab, i) => {
      const on = i === index;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    });
    panels.forEach((panel, i) => { panel.hidden = i !== index; });
    if (focusTab) tabs[index].focus();
    return true;
  }

  list.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (!tab || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onSelect?.(tab.dataset.tab);
  });

  list.addEventListener('keydown', (e) => {
    const index = items.findIndex((item) => item.id === current);
    const next = {
      ArrowRight: (index + 1) % items.length,
      ArrowLeft: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    tabs[next].focus();
    onSelect?.(items[next].id);
  });

  /** The tab id whose panel contains `el` (or is `el`). */
  const tabOf = (el) => panels.find((panel) => panel.contains(el))?.dataset.tab ?? null;
  const panelOf = (id) => panels[items.findIndex((item) => item.id === id)] ?? null;

  return {
    list,
    panels,
    select,
    tabOf,
    panelOf,
    get current() { return current; },
    ids: items.map((item) => item.id),
  };
}
