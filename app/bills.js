import {
  CATEGORIES,
  DEFAULT_MONTH,
  TODAY_DAY,
  addBill,
  deleteBill,
  getCategoryMap,
  toggleBillPaid,
} from './data.js';
import { escapeHtml, formatMonthLabel, formatPercent, formatUSD } from './format.js';

export function renderBills(container, ctx) {
  const { state, monthKey } = ctx;
  const catMap = getCategoryMap();
  const sorted = [...state.bills].sort((a, b) => a.dueDay - b.dueDay);

  const totalDue = sorted.reduce((s, b) => s + b.amount, 0);
  const paidBills = sorted.filter((b) => b.paidMonths.includes(monthKey));
  const unpaidBills = sorted.filter((b) => !b.paidMonths.includes(monthKey));
  const paidTotal = paidBills.reduce((s, b) => s + b.amount, 0);
  const unpaidTotal = unpaidBills.reduce((s, b) => s + b.amount, 0);
  const autopayTotal = sorted.filter((b) => b.autopay).reduce((s, b) => s + b.amount, 0);

  const visible = sorted
    .filter((b) => {
      const isPaid = b.paidMonths.includes(monthKey);
      if (billFilter === 'unpaid') return !isPaid;
      if (billFilter === 'paid') return isPaid;
      if (billFilter === 'autopay') return b.autopay;
      return true;
    })
    .sort((a, b) => {
      const ap = a.paidMonths.includes(monthKey) ? 1 : 0;
      const bp = b.paidMonths.includes(monthKey) ? 1 : 0;
      return ap !== bp ? ap - bp : a.dueDay - b.dueDay;
    });

  const billsByDay = new Map();
  for (const b of sorted) {
    if (!billsByDay.has(b.dueDay)) billsByDay.set(b.dueDay, []);
    billsByDay.get(b.dueDay).push(b);
  }

  let calendarCells = '';
  for (let day = 1; day <= 31; day++) {
    const list = billsByDay.get(day) || [];
    let cls = '';
    if (list.length > 0) {
      const hasUnpaid = list.some((b) => !b.paidMonths.includes(monthKey));
      if (!hasUnpaid) cls = 'has-paid';
      else if (monthKey === DEFAULT_MONTH && day - TODAY_DAY <= 4) cls = 'has-urgent';
      else cls = 'has-due';
    }
    if (monthKey === DEFAULT_MONTH && day === TODAY_DAY) {
      cls += ' is-today';
    }
    const title = list.length ? list.map((b) => `${b.name} (${formatUSD(b.amount)})`).join(', ') : `Day ${day}`;
    calendarCells += `
      <div class="cal-day ${cls.trim()}" title="${escapeHtml(title)}">
        <span>${day}</span>
        ${list.length ? '<span class="cal-dot"></span>' : '<span style="height:5px;"></span>'}
      </div>
    `;
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <p class="page-kicker">Alvarez-Kim Recurring Commitments &middot; ${escapeHtml(state.household.location)}</p>
        <h1 class="page-title">${escapeHtml(formatMonthLabel(monthKey, true))} Family Bills &amp; Autopay</h1>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="add-bill-btn">+ Add Recurring Bill</button>
      </div>
    </div>

    <section class="kpi-band">
      <article class="kpi-tile">
        <div class="kpi-head"><span class="kpi-label">Monthly Fixed Total</span></div>
        <div class="kpi-value">${formatUSD(totalDue)}</div>
        <div class="kpi-foot"><span>${sorted.length} recurring items</span></div>
      </article>

      <article class="kpi-tile">
        <div class="kpi-head"><span class="kpi-label">Paid This Month</span></div>
        <div class="kpi-value">${formatUSD(paidTotal)}</div>
        <div class="kpi-foot"><span>${paidBills.length} of ${sorted.length} settled</span></div>
      </article>

      <article class="kpi-tile tone-rust">
        <div class="kpi-head"><span class="kpi-label">Still Remaining</span></div>
        <div class="kpi-value">${formatUSD(unpaidTotal)}</div>
        <div class="kpi-foot"><span>${unpaidBills.length} bills awaiting payment</span></div>
      </article>

      <article class="kpi-tile tone-amber">
        <div class="kpi-head"><span class="kpi-label">Autopay Coverage</span></div>
        <div class="kpi-value">${formatPercent(totalDue > 0 ? autopayTotal / totalDue : 0, 0)}</div>
        <div class="kpi-foot"><span>${formatUSD(autopayTotal)} automated</span></div>
      </article>
    </section>

    <section class="sheet" style="margin-bottom:14px;">
      <div class="sheet-head">
        <div>
          <h2 class="sheet-title">Due-Date Schedule (Days 1&ndash;31)</h2>
          <p class="sheet-sub">Green = paid &middot; Amber = upcoming &middot; Rust = due within 4 days</p>
        </div>
      </div>
      <div class="calendar-strip" aria-label="Monthly bill due dates">${calendarCells}</div>
    </section>

    <section class="sheet">
      <div class="sheet-head">
        <div>
          <h2 class="sheet-title">Recurring Bill Checklist</h2>
          <p class="sheet-sub">Check off bills as they clear Joint Checking or Visa</p>
        </div>
        <div class="seg-group" role="tablist" aria-label="Filter bills">
          <button type="button" class="seg-btn ${billFilter === 'all' ? 'is-active' : ''}" data-bill-filter="all">All (${sorted.length})</button>
          <button type="button" class="seg-btn ${billFilter === 'unpaid' ? 'is-active' : ''}" data-bill-filter="unpaid">Unpaid (${unpaidBills.length})</button>
          <button type="button" class="seg-btn ${billFilter === 'paid' ? 'is-active' : ''}" data-bill-filter="paid">Paid (${paidBills.length})</button>
          <button type="button" class="seg-btn ${billFilter === 'autopay' ? 'is-active' : ''}" data-bill-filter="autopay">Autopay</button>
        </div>
      </div>

      ${visible.length === 0 ? `
        <div class="empty-state">No bills match this filter for ${escapeHtml(formatMonthLabel(monthKey, true))}.</div>
      ` : `
        <div class="bill-list">
          ${visible.map((bill) => {
            const isPaid = bill.paidMonths.includes(monthKey);
            const cat = catMap[bill.category] || { name: bill.category, color: '#65716b' };
            const isSoon = !isPaid && monthKey === DEFAULT_MONTH && bill.dueDay - TODAY_DAY <= 4;
            return `
              <div class="bill-row ${isPaid ? 'is-paid' : ''}">
                <button type="button" class="bill-check ${isPaid ? 'is-paid' : ''}" data-toggle-bill="${bill.id}" aria-pressed="${isPaid}" aria-label="Toggle paid for ${escapeHtml(bill.name)}">${isPaid ? '&#10003;' : ''}</button>
                <div class="bill-info">
                  <div class="bill-name">
                    <span>${escapeHtml(bill.name)}</span>
                    <span class="tag"><span class="cat-dot" style="background:${cat.color}"></span>${escapeHtml(cat.short || cat.name)}</span>
                    ${bill.autopay ? '<span class="tag tag-sage">Autopay</span>' : '<span class="tag">Manual</span>'}
                    ${isSoon ? '<span class="tag tag-rust">Due soon</span>' : ''}
                  </div>
                  <div class="bill-meta">Due on the ${bill.dueDay}${daySuffix(bill.dueDay)} of every month &middot; Paid from ${escapeHtml(bill.account)}</div>
                </div>
                <div class="bill-amount">${formatUSD(bill.amount)}</div>
                <button type="button" class="btn btn-sm btn-danger" data-del-bill="${bill.id}" aria-label="Delete ${escapeHtml(bill.name)}">Remove</button>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </section>
  `;

  bindBillsEvents(container, ctx);
}

function daySuffix(d) {
  if (d >= 11 && d <= 13) return 'th';
  if (d % 10 === 1) return 'st';
  if (d % 10 === 2) return 'nd';
  if (d % 10 === 3) return 'rd';
  return 'th';
}

let billFilter = 'all';

export function openAddBillModal(ctx) {
  const expenseCats = CATEGORIES.filter((c) => c.id !== 'income');
  ctx.openModal('Add Recurring Bill', `
    <form id="bill-form">
      <div class="form-grid">
        <div class="form-field full">
          <label for="bf-name">Bill Name</label>
          <input id="bf-name" name="name" type="text" required placeholder="e.g., Home Warranty or Swim Club">
        </div>
        <div class="form-field">
          <label for="bf-amount">Amount (USD)</label>
          <input id="bf-amount" name="amount" type="number" step="0.01" min="1" required placeholder="65.00">
        </div>
        <div class="form-field">
          <label for="bf-day">Due Day (1&ndash;31)</label>
          <input id="bf-day" name="dueDay" type="number" min="1" max="31" value="15" required>
        </div>
        <div class="form-field">
          <label for="bf-cat">Category</label>
          <select id="bf-cat" name="category">
            ${expenseCats.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label for="bf-acct">Payment Account</label>
          <input id="bf-acct" name="account" type="text" value="Joint Checking" required>
        </div>
        <div class="form-field full">
          <label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;">
            <input type="checkbox" name="autopay" checked> Enrolled in automatic payment
          </label>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn" data-close-modal="1">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Recurring Bill</button>
      </div>
    </form>
  `, (body) => {
    body.querySelector('#bill-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      addBill(ctx.state, {
        name: String(fd.get('name') || ''),
        amount: Number(fd.get('amount')),
        dueDay: Number(fd.get('dueDay')),
        category: String(fd.get('category') || 'utilities'),
        account: String(fd.get('account') || 'Joint Checking'),
        autopay: fd.get('autopay') === 'on',
      });
      ctx.closeModal();
      ctx.notify('Added recurring bill to monthly schedule');
      ctx.rerender();
    });
  });
}

export function bindBillsEvents(container, ctx) {
  container.querySelectorAll('[data-bill-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      billFilter = btn.dataset.billFilter;
      ctx.rerender();
    });
  });

  container.querySelectorAll('[data-toggle-bill]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = toggleBillPaid(ctx.state, btn.dataset.toggleBill, ctx.monthKey);
      if (res) {
        ctx.notify(`${res.bill.name} marked ${res.paid ? 'paid' : 'unpaid'}`);
        ctx.rerender();
      }
    });
  });

  container.querySelectorAll('[data-del-bill]').forEach((btn) => {
    btn.addEventListener('click', () => {
      deleteBill(ctx.state, btn.dataset.delBill);
      ctx.notify('Removed recurring bill');
      ctx.rerender();
    });
  });

  container.querySelector('#add-bill-btn')?.addEventListener('click', () => {
    openAddBillModal(ctx);
  });
}
