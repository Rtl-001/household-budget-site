import {
  CATEGORIES,
  MEMBERS,
  getCategoryMap,
  getMonthTransactions,
} from './data.js';
import {
  escapeHtml,
  formatMonthLabel,
  formatShortDate,
  formatSignedUSD,
  formatUSD,
} from './format.js';

export function renderTransactions(container, ctx) {
  const { state, monthKey } = ctx;
  const catMap = getCategoryMap();
  const allMonthTxs = getMonthTransactions(state, monthKey);
  const filtered = filterTransactions(allMonthTxs);

  let inflow = 0;
  let outflow = 0;
  for (const tx of filtered) {
    if (tx.type === 'income') inflow += tx.amount;
    else outflow += tx.amount;
  }
  const net = inflow - outflow;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <p class="page-kicker">Alvarez-Kim Cashflow Register &middot; ${escapeHtml(state.household.location)}</p>
        <h1 class="page-title">Elena &amp; Daniel&rsquo;s ${escapeHtml(formatMonthLabel(monthKey, true))} Transactions</h1>
      </div>
      <div class="page-actions">
        <button type="button" class="btn" id="export-csv-btn">Export CSV</button>
        <button type="button" class="btn btn-primary" id="tx-add-btn">+ Add Transaction</button>
      </div>
    </div>

    <div class="filter-bar" role="search" aria-label="Filter transactions">
      <input type="search" id="tx-search" placeholder="Search merchant, family member, or memo..." value="${escapeHtml(filters.query)}" aria-label="Search transactions">
      <select id="tx-category" aria-label="Filter by category">
        <option value="all">All Categories</option>
        ${CATEGORIES.map((c) => `<option value="${c.id}" ${filters.category === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
      </select>
      <select id="tx-type" aria-label="Filter by type">
        <option value="all" ${filters.type === 'all' ? 'selected' : ''}>Income &amp; Expenses</option>
        <option value="expense" ${filters.type === 'expense' ? 'selected' : ''}>Expenses Only</option>
        <option value="income" ${filters.type === 'income' ? 'selected' : ''}>Income Only</option>
      </select>
      <select id="tx-member" aria-label="Filter by household member">
        <option value="all">All Members</option>
        ${MEMBERS.map((m) => `<option value="${m.id}" ${filters.member === m.id ? 'selected' : ''}>${escapeHtml(m.label)}</option>`).join('')}
      </select>
      <select id="tx-sort" aria-label="Sort order">
        <option value="date-desc" ${filters.sort === 'date-desc' ? 'selected' : ''}>Newest First</option>
        <option value="date-asc" ${filters.sort === 'date-asc' ? 'selected' : ''}>Oldest First</option>
        <option value="amt-desc" ${filters.sort === 'amt-desc' ? 'selected' : ''}>Highest Amount</option>
        <option value="amt-asc" ${filters.sort === 'amt-asc' ? 'selected' : ''}>Lowest Amount</option>
      </select>
      ${hasActiveFilter() ? '<button type="button" class="btn btn-sm" id="tx-clear-filters">Reset</button>' : ''}
    </div>

    <div class="summary-strip" aria-label="Filtered totals">
      <span>Showing <strong>${filtered.length}</strong> of ${allMonthTxs.length} entries</span>
      <span class="summary-sep">Inflow <strong class="amt-income">${formatUSD(inflow)}</strong></span>
      <span class="summary-sep">Outflow <strong>${formatUSD(outflow)}</strong></span>
      <span class="summary-sep">Net Surplus <strong class="${net >= 0 ? 'amt-income' : 'amt-expense'}">${formatSignedUSD(net)}</strong></span>
    </div>

    <section class="sheet">
      <div class="table-wrap">
        ${filtered.length === 0 ? `
          <div class="empty-state">
            No transactions match your current filters in ${escapeHtml(formatMonthLabel(monthKey, true))}.
          </div>
        ` : `
          <table class="ledger-table tx-register">
            <thead>
              <tr>
                <th>Date</th>
                <th>Payee &amp; Memo</th>
                <th>Category</th>
                <th class="hide-sm">Member</th>
                <th class="num">Amount</th>
                <th class="num">Action</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map((tx) => {
                const cat = catMap[tx.category] || { name: tx.category, color: '#65716b' };
                const isInc = tx.type === 'income';
                return `
                  <tr>
                    <td>${formatShortDate(tx.date)}</td>
                    <td>
                      <span class="payee-main">${escapeHtml(tx.payee)}</span>
                      ${tx.note ? `<span class="payee-note">${escapeHtml(tx.note)}</span>` : ''}
                    </td>
                    <td>
                      <span class="tag"><span class="cat-dot" style="background:${cat.color}"></span>${escapeHtml(cat.name)}</span>
                    </td>
                    <td class="hide-sm"><span class="member-pill">${escapeHtml(tx.member)}</span></td>
                    <td class="num ${isInc ? 'amt-income' : 'amt-expense'}">${isInc ? formatSignedUSD(tx.amount) : `-${formatUSD(tx.amount)}`}</td>
                    <td class="num">
                      <button type="button" class="btn btn-sm" data-edit-tx="${tx.id}">Edit</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        `}
      </div>
    </section>
  `;

  bindTransactionsEvents(container, ctx, filtered, catMap);
}

export function filterTransactions(rows) {
  const q = filters.query.trim().toLowerCase();
  const out = rows.filter((tx) => {
    if (filters.category !== 'all' && tx.category !== filters.category) return false;
    if (filters.type !== 'all' && tx.type !== filters.type) return false;
    if (filters.member !== 'all' && tx.member !== filters.member) return false;
    if (q && !`${tx.payee} ${tx.note}`.toLowerCase().includes(q)) return false;
    return true;
  });

  out.sort((a, b) => {
    if (filters.sort === 'date-asc') return a.date.localeCompare(b.date);
    if (filters.sort === 'amt-desc') return b.amount - a.amount;
    if (filters.sort === 'amt-asc') return a.amount - b.amount;
    return b.date !== a.date ? b.date.localeCompare(a.date) : b.id.localeCompare(a.id);
  });
  return out;
}

function hasActiveFilter() {
  return filters.query !== '' || filters.category !== 'all' || filters.type !== 'all' || filters.member !== 'all' || filters.sort !== 'date-desc';
}

const filters = {
  query: '',
  category: 'all',
  type: 'all',
  member: 'all',
  sort: 'date-desc',
};

export function bindTransactionsEvents(container, ctx, filtered, catMap) {
  const search = container.querySelector('#tx-search');
  search?.addEventListener('input', (e) => {
    filters.query = e.target.value;
    ctx.rerender();
    const next = container.querySelector('#tx-search');
    if (next) {
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    }
  });

  container.querySelector('#tx-category')?.addEventListener('change', (e) => {
    filters.category = e.target.value;
    ctx.rerender();
  });

  container.querySelector('#tx-type')?.addEventListener('change', (e) => {
    filters.type = e.target.value;
    ctx.rerender();
  });

  container.querySelector('#tx-member')?.addEventListener('change', (e) => {
    filters.member = e.target.value;
    ctx.rerender();
  });

  container.querySelector('#tx-sort')?.addEventListener('change', (e) => {
    filters.sort = e.target.value;
    ctx.rerender();
  });

  container.querySelector('#tx-clear-filters')?.addEventListener('click', () => {
    filters.query = '';
    filters.category = 'all';
    filters.type = 'all';
    filters.member = 'all';
    filters.sort = 'date-desc';
    ctx.rerender();
  });

  container.querySelector('#tx-add-btn')?.addEventListener('click', () => {
    ctx.openTransactionModal(null);
  });

  container.querySelectorAll('[data-edit-tx]').forEach((btn) => {
    btn.addEventListener('click', () => ctx.openTransactionModal(btn.dataset.editTx));
  });

  container.querySelector('#export-csv-btn')?.addEventListener('click', () => {
    const csv = transactionsToCsv(filtered, catMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hearthbook-${ctx.monthKey}-transactions.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    ctx.notify(`Exported ${filtered.length} transactions to CSV`);
  });
}

function transactionsToCsv(rows, categoryMap) {
  const esc = (cell) => {
    const str = String(cell ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = ['Date,Payee,Category,Type,Member,Amount (USD),Notes'];
  for (const tx of rows) {
    const cat = categoryMap[tx.category]?.name || tx.category;
    const amt = tx.type === 'income' ? tx.amount.toFixed(2) : (-tx.amount).toFixed(2);
    lines.push([tx.date, tx.payee, cat, tx.type, tx.member, amt, tx.note || ''].map(esc).join(','));
  }
  return lines.join('\n');
}
