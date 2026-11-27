import {
  CATEGORIES,
  DEFAULT_MONTH,
  MEMBERS,
  MONTHS,
  TODAY_DAY,
  addTransaction,
  deleteTransaction,
  loadStore,
  updateTransaction,
} from './data.js';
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

  const ctx = {
    state,
    monthKey: activeMonth,
    rerender: () => renderActiveRoute(),
    setMonth: (m) => {
      if (MONTHS.includes(m)) {
        activeMonth = m;
        renderActiveRoute();
      }
    },
    replaceState: (next) => {
      state = next;
    },
    openModal,
    closeModal,
    openTransactionModal,
    notify,
  };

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

export function openTransactionModal(txId, prefill = null) {
  const existing = txId ? state.transactions.find((t) => t.id === txId) : null;
  const defaultDate = existing ? existing.date : `${activeMonth}-${String(Math.min(TODAY_DAY, 28)).padStart(2, '0')}`;
  const expenseCats = CATEGORIES.filter((c) => c.id !== 'income');
  const currentType = existing ? existing.type : (prefill?.type || 'expense');
  const currentCat = existing ? existing.category : (prefill?.category || 'groceries');
  const initialAmount = existing
    ? existing.amount.toFixed(2)
    : (prefill && Number(prefill.amount) > 0 ? Number(prefill.amount).toFixed(2) : '');

  openModal(existing ? 'Edit Transaction' : 'Record Transaction', `
    <form id="tx-modal-form">
      <div class="form-grid">
        <div class="form-field">
          <label for="txf-type">Type</label>
          <select id="txf-type" name="type">
            <option value="expense" ${currentType === 'expense' ? 'selected' : ''}>Expense</option>
            <option value="income" ${currentType === 'income' ? 'selected' : ''}>Income</option>
          </select>
        </div>
        <div class="form-field">
          <label for="txf-date">Date</label>
          <input id="txf-date" name="date" type="date" value="${escapeHtml(defaultDate)}" required>
        </div>
        <div class="form-field full">
          <label for="txf-payee">Payee / Description</label>
          <input id="txf-payee" name="payee" type="text" value="${escapeHtml(existing?.payee || '')}" required placeholder="e.g., Trader Joe's or Payroll">
        </div>
        <div class="form-field">
          <label for="txf-amount">Amount (USD)</label>
          <input id="txf-amount" name="amount" type="number" step="0.01" min="0.01" value="${initialAmount}" required placeholder="0.00">
        </div>
        <div class="form-field">
          <label for="txf-member">Household Member</label>
          <select id="txf-member" name="member">
            ${MEMBERS.map((m) => `<option value="${m.id}" ${(existing?.member || 'Joint') === m.id ? 'selected' : ''}>${escapeHtml(m.label)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field full" id="txf-cat-wrap" ${currentType === 'income' ? 'hidden' : ''}>
          <label for="txf-category">Budget Category</label>
          <select id="txf-category" name="category">
            ${expenseCats.map((c) => `<option value="${c.id}" ${currentCat === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field full">
          <label for="txf-note">Memo / Note</label>
          <input id="txf-note" name="note" type="text" value="${escapeHtml(existing?.note || '')}" placeholder="Optional household note">
        </div>
      </div>
      <div class="form-actions">
        ${existing ? '<button type="button" class="btn btn-danger" id="tx-delete-btn">Delete</button>' : '<button type="button" class="btn" data-close-modal="1">Cancel</button>'}
        <button type="submit" class="btn btn-primary">${existing ? 'Save Changes' : 'Add to Ledger'}</button>
      </div>
    </form>
  `, (body) => {
    const typeSel = body.querySelector('#txf-type');
    const catWrap = body.querySelector('#txf-cat-wrap');
    typeSel?.addEventListener('change', () => {
      if (catWrap) catWrap.hidden = typeSel.value === 'income';
    });

    body.querySelector('#tx-delete-btn')?.addEventListener('click', () => {
      if (existing) {
        deleteTransaction(state, existing.id);
        closeModal();
        notify(`Deleted "${existing.payee}"`);
        renderActiveRoute();
      }
    });

    body.querySelector('#tx-modal-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        type: String(fd.get('type') || 'expense'),
        date: String(fd.get('date') || defaultDate),
        payee: String(fd.get('payee') || ''),
        amount: Number(fd.get('amount')),
        member: String(fd.get('member') || 'Joint'),
        category: String(fd.get('category') || 'groceries'),
        note: String(fd.get('note') || ''),
      };
      if (existing) {
        updateTransaction(state, existing.id, payload);
        notify(`Updated "${payload.payee}"`);
      } else {
        addTransaction(state, payload);
        const txMonth = payload.date.slice(0, 7);
        if (MONTHS.includes(txMonth)) activeMonth = txMonth;
        notify(`Recorded "${payload.payee}"`);
      }
      closeModal();
      renderActiveRoute();
    });
  });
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
  document.getElementById('month-select')?.addEventListener('change', (e) => {
    activeMonth = e.target.value;
    renderActiveRoute();
  });

  document.getElementById('month-prev')?.addEventListener('click', () => {
    const idx = MONTHS.indexOf(activeMonth);
    if (idx > 0) {
      activeMonth = MONTHS[idx - 1];
      renderActiveRoute();
    }
  });

  document.getElementById('month-next')?.addEventListener('click', () => {
    const idx = MONTHS.indexOf(activeMonth);
    if (idx < MONTHS.length - 1) {
      activeMonth = MONTHS[idx + 1];
      renderActiveRoute();
    }
  });

  document.getElementById('quick-add-btn')?.addEventListener('click', () => {
    openTransactionModal(null);
  });

  document.getElementById('modal-close')?.addEventListener('click', closeModal);
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop' || e.target.closest('[data-close-modal]')) {
      closeModal();
    }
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
    const x = Math.min(window.innerWidth - 250, e.clientX + 12);
    const y = Math.max(12, e.clientY - 38);
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  });
}

const ROUTES = ['dashboard', 'transactions', 'budgets', 'bills', 'goals', 'reports'];
let state = loadStore();
let activeMonth = DEFAULT_MONTH;
let activeRoute = 'dashboard';
let toastTimer = null;

startApp();
