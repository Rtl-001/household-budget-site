import { DEFAULT_MONTH, MONTHS, loadStore } from './data.js';
import { renderDashboard } from './dashboard.js';
import { escapeHtml, formatMonthLabel } from './format.js';

const $ = (id) => document.getElementById(id);

export function startApp() {
  const sel = $('month-select');
  if (sel) {
    sel.innerHTML = MONTHS.map((m) => `<option value="${m}">${escapeHtml(formatMonthLabel(m))}</option>`).join('');
    sel.value = activeMonth;
  }
  bindChromeEvents();
  bindChartTooltips();
  window.addEventListener('hashchange', syncFromHash);
  syncFromHash();
}

export async function renderActiveRoute() {
  const view = $('app-view');
  if (!view) return;
  document.querySelectorAll('[data-route]').forEach((a) => {
    const match = a.dataset.route === activeRoute;
    a.classList.toggle('is-active', match);
    if (match) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const sel = $('month-select'), prev = $('month-prev'), next = $('month-next');
  const idx = MONTHS.indexOf(activeMonth);
  if (sel) sel.value = activeMonth;
  if (prev) prev.disabled = idx <= 0;
  if (next) next.disabled = idx >= MONTHS.length - 1;

  const ctx = makeContext();
  if (activeRoute === 'dashboard') return renderDashboard(view, ctx);
  if (activeRoute === 'transactions') return (await import('./transactions.js')).renderTransactions(view, ctx);
  if (activeRoute === 'budgets') return (await import('./budgets.js')).renderBudgets(view, ctx);
  if (activeRoute === 'bills') return (await import('./bills.js')).renderBills(view, ctx);
  if (activeRoute === 'goals') return (await import('./goals.js')).renderGoals(view, ctx);
  if (activeRoute === 'reports') return (await import('./reports.js')).renderReports(view, ctx);
}

export async function openTransactionModal(txId, prefill = null) {
  (await import('./tx-modal.js')).showTransactionModal(makeContext(), txId, prefill);
}

function makeContext() {
  return {
    state,
    monthKey: activeMonth,
    rerender: () => renderActiveRoute(),
    setMonth: (m) => { if (MONTHS.includes(m)) { activeMonth = m; renderActiveRoute(); } },
    setMonthSilent: (m) => { if (MONTHS.includes(m)) activeMonth = m; },
    replaceState: (next) => { state = next; },
    openModal,
    closeModal,
    openTransactionModal,
    notify,
  };
}

function syncFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, '').split('/')[0].toLowerCase();
  activeRoute = ROUTES.includes(raw) ? raw : 'dashboard';
  renderActiveRoute();
}

function bindChromeEvents() {
  const step = (d) => {
    const i = MONTHS.indexOf(activeMonth) + d;
    if (i >= 0 && i < MONTHS.length) { activeMonth = MONTHS[i]; renderActiveRoute(); }
  };
  $('month-select')?.addEventListener('change', (e) => { activeMonth = e.target.value; renderActiveRoute(); });
  $('month-prev')?.addEventListener('click', () => step(-1));
  $('month-next')?.addEventListener('click', () => step(1));
  $('quick-add-btn')?.addEventListener('click', () => openTransactionModal(null));
  $('modal-close')?.addEventListener('click', closeModal);
  $('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop' || e.target.closest('[data-close-modal]')) closeModal();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
}

export function openModal(title, html, onMount) {
  const backdrop = $('modal-backdrop'), titleEl = $('modal-title'), bodyEl = $('modal-body');
  if (!backdrop || !titleEl || !bodyEl) return;
  titleEl.textContent = title;
  bodyEl.innerHTML = html;
  backdrop.hidden = false;
  if (onMount) onMount(bodyEl);
  bodyEl.querySelector('input, select, button')?.focus();
}

export function closeModal() {
  const backdrop = $('modal-backdrop');
  if (backdrop) backdrop.hidden = true;
}

export function notify(message) {
  const bar = $('toast-bar');
  if (!bar) return;
  bar.textContent = message;
  bar.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { bar.hidden = true; }, 2800);
}

function bindChartTooltips() {
  const tip = $('chart-tooltip');
  if (!tip) return;
  document.addEventListener('pointermove', (e) => {
    const target = e.target.closest?.('[data-tooltip]');
    if (!target) { tip.hidden = true; return; }
    tip.textContent = target.dataset.tooltip;
    tip.hidden = false;
    tip.style.left = `${Math.min(window.innerWidth - 250, e.clientX + 12)}px`;
    tip.style.top = `${Math.max(12, e.clientY - 38)}px`;
  });
}

const ROUTES = ['dashboard', 'transactions', 'budgets', 'bills', 'goals', 'reports'];
let state = loadStore();
let activeMonth = DEFAULT_MONTH;
let activeRoute = 'dashboard';
let toastTimer = null;

startApp();
