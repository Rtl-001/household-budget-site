import { DEFAULT_MONTH, MONTHS, loadStore } from './data.js';
import { renderDashboard } from './dashboard.js';
import { escapeHtml, formatMonthLabel } from './format.js';

export function startApp() {
  populateMonthPicker();
  bindChromeEvents();
  bindChartTooltips();
  window.addEventListener('hashchange', syncFromHash);
  syncFromHash();
}

export async function renderActiveRoute() {
  const view = document.getElementById('app-view');
  if (!view) return;
  highlightNav(activeRoute);
  syncMonthPickerUI();
  const ctx = makeContext();

  if (activeRoute === 'dashboard') {
    renderDashboard(view, ctx);
    return;
  }
  if (activeRoute === 'transactions') {
    const mod = await import('./transactions.js');
    mod.renderTransactions(view, ctx);
    return;
  }
  if (activeRoute === 'budgets') {
    const mod = await import('./budgets.js');
    mod.renderBudgets(view, ctx);
    return;
  }
  if (activeRoute === 'bills') {
    const mod = await import('./bills.js');
    mod.renderBills(view, ctx);
    return;
  }
  if (activeRoute === 'goals') {
    const mod = await import('./goals.js');
    mod.renderGoals(view, ctx);
    return;
  }
  if (activeRoute === 'reports') {
    const mod = await import('./reports.js');
    mod.renderReports(view, ctx);
  }
}

export async function openTransactionModal(txId, prefill = null) {
  const mod = await import('./tx-modal.js');
  mod.showTransactionModal(makeContext(), txId, prefill);
}

function makeContext() {
  return {
    state,
    monthKey: activeMonth,
    rerender: () => renderActiveRoute(),
    setMonth: (m) => {
      if (MONTHS.includes(m)) {
        activeMonth = m;
        renderActiveRoute();
      }
    },
    setMonthSilent: (m) => {
      if (MONTHS.includes(m)) activeMonth = m;
    },
    replaceState: (next) => {
      state = next;
    },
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

function populateMonthPicker() {
  const sel = document.getElementById('month-select');
  if (!sel) return;
  sel.innerHTML = MONTHS.map((m) => `<option value="${m}">${escapeHtml(formatMonthLabel(m))}</option>`).join('');
  sel.value = activeMonth;
}

function syncMonthPickerUI() {
  const sel = document.getElementById('month-select');
  const prev = document.getElementById('month-prev');
  const next = document.getElementById('month-next');
  const idx = MONTHS.indexOf(activeMonth);
  if (sel) sel.value = activeMonth;
  if (prev) prev.disabled = idx <= 0;
  if (next) next.disabled = idx >= MONTHS.length - 1;
}

function highlightNav(route) {
  document.querySelectorAll('[data-route]').forEach((a) => {
    const match = a.dataset.route === route;
    a.classList.toggle('is-active', match);
    if (match) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function bindChromeEvents() {
  const stepMonth = (delta) => {
    const idx = MONTHS.indexOf(activeMonth) + delta;
    if (idx >= 0 && idx < MONTHS.length) {
      activeMonth = MONTHS[idx];
      renderActiveRoute();
    }
  };
  document.getElementById('month-select')?.addEventListener('change', (e) => {
    activeMonth = e.target.value;
    renderActiveRoute();
  });
  document.getElementById('month-prev')?.addEventListener('click', () => stepMonth(-1));
  document.getElementById('month-next')?.addEventListener('click', () => stepMonth(1));
  document.getElementById('quick-add-btn')?.addEventListener('click', () => openTransactionModal(null));
  document.getElementById('modal-close')?.addEventListener('click', closeModal);
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop' || e.target.closest('[data-close-modal]')) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

export function openModal(title, html, onMount) {
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  if (!backdrop || !titleEl || !bodyEl) return;
  titleEl.textContent = title;
  bodyEl.innerHTML = html;
  backdrop.hidden = false;
  if (onMount) onMount(bodyEl);
  bodyEl.querySelector('input, select, button')?.focus();
}

export function closeModal() {
  const backdrop = document.getElementById('modal-backdrop');
  if (backdrop) backdrop.hidden = true;
}

export function notify(message) {
  const bar = document.getElementById('toast-bar');
  if (!bar) return;
  bar.textContent = message;
  bar.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    bar.hidden = true;
  }, 2800);
}

function bindChartTooltips() {
  const tip = document.getElementById('chart-tooltip');
  if (!tip) return;
  document.addEventListener('pointermove', (e) => {
    const target = e.target.closest?.('[data-tooltip]');
    if (!target) {
      tip.hidden = true;
      return;
    }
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
