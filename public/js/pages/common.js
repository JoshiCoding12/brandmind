// Runs on every page: icons, mobile menu, credits chip, footer year.

import { $, h } from '../lib/dom.js';
import { icon, hydrateIcons } from '../lib/icons.js';
import { FLAGS } from '../config.js';
import { getCredits, handlePaymentReturn } from '../features/credits.js';

document.documentElement.classList.add('js');
hydrateIcons();

// ---- Mobile menu ----------------------------------------------------------
const toggle = $('.menu-toggle');
const menu = $('#mobile-menu');
if (toggle && menu) {
  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    toggle.replaceChildren(icon(open ? 'x' : 'menu'));
    menu.hidden = !open;
  };
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setOpen(false); toggle.focus(); }
  });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  window.matchMedia('(min-width: 861px)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });
}

// ---- Copy that depends on the payments flag ---------------------------------
document.querySelectorAll('[data-payments]').forEach((el) => {
  el.hidden = (el.dataset.payments === 'on') !== FLAGS.payments;
});

// ---- Credits (payments flag only) ----------------------------------------
if (FLAGS.payments) {
  handlePaymentReturn();
  const actions = $('.site-header__actions');
  const chip = h('a', { class: 'credit-chip', href: '/#compare', title: 'Credits unlock reports without paying again' },
    h('span', { class: 'mono' }, String(getCredits())), ' credits');
  actions?.prepend(chip);
  document.addEventListener('credits:change', (e) => { chip.firstChild.textContent = String(e.detail); });
}

// ---- Footer year ------------------------------------------------------------
const year = $('[data-year]');
if (year) year.textContent = String(new Date().getFullYear());
