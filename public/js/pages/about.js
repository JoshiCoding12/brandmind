// About page: shows the builder's profile links from config.js (only the ones
// that are filled in).

import './common.js';
import { $, h, mount } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { AUTHOR } from '../config.js';

const LABELS = { github: 'GitHub', linkedin: 'LinkedIn', portfolio: 'Portfolio' };

const links = Object.entries(AUTHOR.links)
  .filter(([, url]) => /^https:\/\//i.test(url))
  .map(([key, url]) => h('a', { class: 'btn btn-secondary btn-sm', href: url, rel: 'noopener', target: '_blank' },
    LABELS[key] ?? key, icon('arrowUpRight')));

const slot = $('[data-author-links]');
if (slot && links.length) {
  mount(slot, links);
  slot.hidden = false;
}
