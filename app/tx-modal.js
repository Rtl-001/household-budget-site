import { CATEGORIES, MEMBERS, MONTHS, TODAY_DAY } from './data.js';
import { addTransaction, deleteTransaction, updateTransaction } from './store-ops.js';
import { escapeHtml } from './format.js';

export function showTransactionModal(ctx, txId, prefill = null) {
  const { state, monthKey } = ctx;
  const existing = txId ? state.transactions.find((t) => t.id === txId) : null;
  const defaultDate = existing ? existing.date : `${monthKey}-${String(Math.min(TODAY_DAY, 28)).padStart(2, '0')}`;
  const expenseCats = CATEGORIES.filter((c) => c.id !== 'income');
  const currentType = existing ? existing.type : (prefill?.type || 'expense');
  const currentCat = existing ? existing.category : (prefill?.category || 'groceries');
  const initialAmount = existing
    ? existing.amount.toFixed(2)
    : (prefill && Number(prefill.amount) > 0 ? Number(prefill.amount).toFixed(2) : '');

  ctx.openModal(existing ? 'Edit Transaction' : 'Record Transaction', `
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
</form>`, (body) => {
    const typeSel = body.querySelector('#txf-type');
    const catWrap = body.querySelector('#txf-cat-wrap');
    typeSel?.addEventListener('change', () => {
      if (catWrap) catWrap.hidden = typeSel.value === 'income';
    });

    body.querySelector('#tx-delete-btn')?.addEventListener('click', () => {
      if (existing) {
        deleteTransaction(state, existing.id);
        ctx.closeModal();
        ctx.notify(`Deleted "${existing.payee}"`);
        ctx.rerender();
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
        ctx.notify(`Updated "${payload.payee}"`);
      } else {
        addTransaction(state, payload);
        const txMonth = payload.date.slice(0, 7);
        if (MONTHS.includes(txMonth)) ctx.setMonthSilent(txMonth);
        ctx.notify(`Recorded "${payload.payee}"`);
      }
      ctx.closeModal();
      ctx.rerender();
    });
  });
}
