import {
  CATEGORIES,
  DEFAULT_MONTH,
  MONTHS,
  TODAY_DAY,
  getCategoryBreakdown,
  getCategoryMap,
  getEveryDollarAllocation,
  getHouseholdBalances,
  getMonthSummary,
  getMonthTransactions,
  getSixMonthSeries,
  toggleBillPaid,
} from './data.js';
import { renderCashflowChart, renderCategoryDonutChart, renderSparkline } from './charts.js';
import { escapeHtml, formatCompactUSD, formatMonthLabel, formatPercent, formatShortDate, formatSignedUSD, formatUSD, formatWholeUSD } from './format.js';

export function evaluateAffordability(state, monthKey, amount, categoryId) {
  const cost = Math.max(0, Number(amount) || 0);
  const allocation = getEveryDollarAllocation(state, monthKey);
  const breakdown = getCategoryBreakdown(state, monthKey);
  const cat = breakdown.find((c) => c.id === categoryId) || breakdown[0];
  const catAfter = (cat ? cat.remaining : 0) - cost;
  const bufferAfter = allocation.freeBuffer - cost;

  if (cost <= 0) {
    return {
      tone: 'neutral',
      status: 'Enter amount',
      detail: `${formatWholeUSD(allocation.freeBuffer)} free buffer after bills & goal transfers`,
      catAfter,
      bufferAfter,
    };
  }
  if (bufferAfter < 0) {
    return {
      tone: 'over',
      status: 'Skip or defer',
      detail: `Exceeds free buffer by ${formatWholeUSD(Math.abs(bufferAfter))} — would trim goal transfers`,
      catAfter,
      bufferAfter,
    };
  }
  if (cat && catAfter < 0) {
    return {
      tone: 'warn',
      status: 'Cash OK · Over cap',
      detail: `${formatWholeUSD(Math.abs(catAfter))} over ${cat.short} cap · ${formatWholeUSD(bufferAfter)} free buffer left`,
      catAfter,
      bufferAfter,
    };
  }
  return {
    tone: 'good',
    status: 'Yes, affordable',
    detail: `${formatWholeUSD(catAfter)} left in ${cat ? cat.short : 'budget'} · ${formatWholeUSD(bufferAfter)} free buffer left`,
    catAfter,
    bufferAfter,
  };
}

export function renderDashboard(container, ctx) {
  const { state, monthKey } = ctx;
  const summary = getMonthSummary(state, monthKey);
  const balances = getHouseholdBalances(state, monthKey);
  const allocation = getEveryDollarAllocation(state, monthKey);
  const series = getSixMonthSeries(state);
  const breakdown = getCategoryBreakdown(state, monthKey);
  const catMap = getCategoryMap();
  const monthIdx = MONTHS.indexOf(monthKey);
  const prevSummary = monthIdx > 0 ? getMonthSummary(state, MONTHS[monthIdx - 1]) : null;
  const shortMonth = formatMonthLabel(monthKey).split(' ')[0];

  const spendDelta = prevSummary ? summary.expenses - prevSummary.expenses : 0;
  const netDelta = prevSummary ? summary.net - prevSummary.net : 0;

  const upcomingBills = [...state.bills]
    .sort((a, b) => {
      const aPaid = a.paidMonths.includes(monthKey) ? 1 : 0;
      const bPaid = b.paidMonths.includes(monthKey) ? 1 : 0;
      return aPaid !== bPaid ? aPaid - bPaid : a.dueDay - b.dueDay;
    })
    .slice(0, 3);

  const recentTxs = getMonthTransactions(state, monthKey).slice(0, 3);
  const totalGoalSaved = balances.reservesTotal;
  const totalGoalTarget = state.goals.reduce((s, g) => s + g.target, 0);
  const overCount = breakdown.filter((c) => c.limit > 0 && c.spent > c.limit).length;
  const paidBillsList = state.bills.filter((b) => b.paidMonths.includes(monthKey));
  const paidBillsTotal = paidBillsList.reduce((s, b) => s + b.amount, 0);
  const unpaidCount = state.bills.length - paidBillsList.length;

  const expenseCats = CATEGORIES.filter((c) => c.id !== 'income');
  const verdict = evaluateAffordability(state, monthKey, affordDraft.amount, affordDraft.category);

  const balanceSpark = renderSparkline(series.map((s) => (state.household.checkingOpening ?? 3856) + s.net + totalGoalSaved), '#1e5643');
  const netSpark = renderSparkline(series.map((s) => s.net), '#1e5643');
  const safeSpark = renderSparkline(series.map((s) => s.safeToSpend), '#2d556b');
  const spendSpark = renderSparkline(series.map((s) => s.expenses), '#b54523');

  const chartMarkup = activeChartMode === 'donut'
    ? renderCategoryDonutChart(breakdown, summary.expenses)
    : renderCashflowChart(series, monthKey);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <p class="page-kicker">Alvarez-Kim Family Book &middot; ${escapeHtml(state.household.membersLine || 'Elena & Daniel')} &middot; ${escapeHtml(state.household.location)}${monthKey === DEFAULT_MONTH ? ' &middot; Nov 26' : ''}</p>
        <h1 class="page-title">Elena &amp; Daniel&rsquo;s ${escapeHtml(formatMonthLabel(monthKey, true))} Ledger</h1>
      </div>
      <div class="page-actions">
        <span class="tag tag-sage">${summary.txCount} entries &middot; ${formatWholeUSD(summary.income)} in</span>
        ${overCount > 0 ? `<span class="tag tag-rust">${overCount} over cap (Dining)</span>` : '<span class="tag tag-sage">All envelopes on pace</span>'}
        <a class="btn btn-sm hide-sm" href="#/reports">Monthly Statement &rsaquo;</a>
      </div>
    </div>

    <section class="kpi-band" aria-label="Monthly household totals">
      <article class="kpi-tile">
        <div class="kpi-head">
          <span class="kpi-label">Household Cash</span>
          ${balanceSpark}
        </div>
        <div class="kpi-value">${formatHeroUSD(balances.totalBalance)}</div>
        <div class="kpi-foot">
          <span>Checking ${formatWholeUSD(balances.checkingBalance)} &middot; ${formatCompactUSD(totalGoalSaved)} goals</span>
          <span class="kpi-delta good">${state.goals.length} funds</span>
        </div>
      </article>

      <article class="kpi-tile tone-amber">
        <div class="kpi-head">
          <span class="kpi-label">${escapeHtml(shortMonth)} Net Surplus</span>
          ${netSpark}
        </div>
        <div class="kpi-value ${summary.net >= 0 ? 'is-positive' : 'is-negative'}">${formatHeroUSD(summary.net, true)}</div>
        <div class="kpi-foot">
          <span>${formatWholeUSD(summary.income)} in &minus; ${formatWholeUSD(summary.expenses)} out</span>
          <span class="kpi-delta ${summary.savingsRate >= state.household.targetSavingsRate ? 'good' : 'warn'}">${formatPercent(summary.savingsRate, 1)} saved</span>
        </div>
      </article>

      <article class="kpi-tile tone-slate">
        <div class="kpi-head">
          <span class="kpi-label">Safe to Spend</span>
          ${safeSpark}
        </div>
        <div class="kpi-value">${formatHeroUSD(summary.safeToSpend)}</div>
        <div class="kpi-foot">
          <span>After ${unpaidCount} due ${unpaidCount === 1 ? 'bill' : 'bills'} (${formatWholeUSD(summary.unpaidBills)})</span>
          <span class="kpi-delta neutral">${balances.daysLeft > 0 ? `${balances.daysLeft}d left` : 'Closed'}</span>
        </div>
      </article>

      <article class="kpi-tile tone-rust">
        <div class="kpi-head">
          <span class="kpi-label">Spent in ${escapeHtml(shortMonth)}</span>
          ${spendSpark}
        </div>
        <div class="kpi-value">${formatHeroUSD(summary.expenses)}</div>
        <div class="kpi-foot">
          <span>${formatPercent(summary.totalBudget > 0 ? summary.expenses / summary.totalBudget : 0, 0)} of ${formatWholeUSD(summary.totalBudget)} plan</span>
          <span class="kpi-delta ${spendDelta <= 0 ? 'good' : 'warn'}">${prevSummary ? `${spendDelta >= 0 ? '+' : ''}${formatWholeUSD(spendDelta)} vs prev` : `${netDelta >= 0 ? '+' : ''}${formatWholeUSD(netDelta)}`}</span>
        </div>
      </article>
    </section>

    <section class="allocation-strip" aria-label="Every dollar accounted allocation">
      <div class="alloc-head">
        <span class="alloc-title">Every Dollar Accounted &middot; ${formatUSD(allocation.income)}</span>
        <div class="alloc-legend">
          <span><i class="alloc-dot" style="background:#b54523"></i>Spent <strong>${formatWholeUSD(allocation.spent)}</strong></span>
          ${allocation.billsDue > 0 ? `<span><i class="alloc-dot" style="background:#b57a1d"></i>Bills Due <strong>${formatWholeUSD(allocation.billsDue)}</strong></span>` : ''}
          <span><i class="alloc-dot" style="background:#2d556b"></i>Goals Plan <strong>${formatWholeUSD(allocation.goalTransfers)}</strong></span>
          <span><i class="alloc-dot" style="background:#1e5643"></i>Free Buffer <strong>${formatWholeUSD(allocation.freeBuffer)}</strong></span>
        </div>
      </div>
      <div class="alloc-bar" role="img" aria-label="Income allocated across spent, upcoming bills, goal transfers, and free buffer">
        <span style="width:${allocation.pcts.spent.toFixed(1)}%;background:#b54523"></span>
        ${allocation.billsDue > 0 ? `<span style="width:${allocation.pcts.billsDue.toFixed(1)}%;background:#b57a1d"></span>` : ''}
        <span style="width:${allocation.pcts.goalTransfers.toFixed(1)}%;background:#2d556b"></span>
        <span style="width:${allocation.pcts.freeBuffer.toFixed(1)}%;background:#1e5643"></span>
      </div>
    </section>

    <section class="ledger-grid split-7-5">
      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">${activeChartMode === 'donut' ? `${escapeHtml(formatMonthLabel(monthKey))} Expense Mix` : '6-Month Family Cashflow & Surplus'}</h2>
            <p class="sheet-sub">${activeChartMode === 'donut' ? 'Share of Alvarez-Kim monthly expenses' : 'Jun&ndash;Nov 2026 (USD)'}</p>
          </div>
          <div class="seg-group" role="tablist" aria-label="Chart view">
            <button type="button" class="seg-btn ${activeChartMode === 'cashflow' ? 'is-active' : ''}" data-chart-mode="cashflow">Cashflow</button>
            <button type="button" class="seg-btn ${activeChartMode === 'donut' ? 'is-active' : ''}" data-chart-mode="donut">Categories</button>
          </div>
        </div>
        ${chartMarkup}
      </div>

      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">${escapeHtml(shortMonth)} Budget Envelopes</h2>
            <p class="sheet-sub">${formatWholeUSD(summary.expenses)} of ${formatWholeUSD(summary.totalBudget)} planned &middot; ${formatWholeUSD(Math.max(0, summary.budgetRemaining))} left</p>
          </div>
          <a class="btn-link" href="#/budgets">Edit Limits &rsaquo;</a>
        </div>
        <div class="meter-list">
          ${breakdown.slice(0, 6).map((cat) => {
            const pctCap = Math.min(100, Math.round(cat.pct * 100));
            const cls = cat.pct > 1 ? 'over' : (cat.group !== 'Fixed' && cat.pct >= 0.9) ? 'warn' : '';
            return `
              <div class="meter-row">
                <div class="meter-top">
                  <span class="meter-name">
                    <span class="cat-dot" style="background:${cat.color}"></span>
                    ${escapeHtml(cat.name)}
                  </span>
                  <span class="meter-figs">
                    <strong>${formatWholeUSD(cat.spent)}</strong> / ${formatWholeUSD(cat.limit)}
                    ${cat.remaining < 0 ? `<span class="over-badge">${formatWholeUSD(Math.abs(cat.remaining))} over</span>` : ''}
                  </span>
                </div>
                <div class="meter-track">
                  <div class="meter-fill ${cls}" style="width:${pctCap}%"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </section>

    <section class="afford-bar" aria-label="Can we afford this purchase planner">
      <div class="afford-inputs">
        <span class="afford-label">Can we afford</span>
        <label class="afford-money" aria-label="Planned purchase amount">
          <span>$</span>
          <input type="number" id="afford-amount" min="0" max="25000" step="5" value="${affordDraft.amount}">
        </label>
        <span class="afford-prep">in</span>
        <select id="afford-category" aria-label="Planned purchase category">
          ${expenseCats.map((c) => `<option value="${c.id}" ${affordDraft.category === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
        </select>
      </div>
      <div class="afford-verdict tone-${verdict.tone}" id="afford-verdict">
        <strong>${escapeHtml(verdict.status)}</strong>
        <span>${escapeHtml(verdict.detail)}</span>
      </div>
      <button type="button" class="btn btn-sm btn-primary afford-log" id="afford-log-btn">Log &rsaquo;</button>
    </section>

    <section class="ledger-grid split-5-7">
      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">Upcoming Bills</h2>
            <p class="sheet-sub">${unpaidCount > 0 ? `${unpaidCount} due (${formatUSD(summary.unpaidBills)}) &middot; ${paidBillsList.length} paid (${formatWholeUSD(paidBillsTotal)})` : `All ${state.bills.length} bills settled (${formatWholeUSD(paidBillsTotal)})`}</p>
          </div>
          <a class="btn-link" href="#/bills">All ${state.bills.length} Bills &rsaquo;</a>
        </div>
        <div class="bill-list">
          ${upcomingBills.map((bill) => {
            const isPaid = bill.paidMonths.includes(monthKey);
            const daysAway = bill.dueDay - TODAY_DAY;
            const isSoon = !isPaid && monthKey === DEFAULT_MONTH && daysAway >= 0 && daysAway <= 4;
            const dueBadge = daysAway === 0 ? 'Due today' : daysAway === 1 ? 'Tomorrow' : `In ${daysAway} days`;
            return `
              <div class="bill-row ${isPaid ? 'is-paid' : ''}">
                <button type="button" class="bill-check ${isPaid ? 'is-paid' : ''}" data-toggle-bill="${bill.id}" aria-pressed="${isPaid}" aria-label="Mark ${escapeHtml(bill.name)} ${isPaid ? 'unpaid' : 'paid'}">${isPaid ? '&#10003;' : ''}</button>
                <div class="bill-info">
                  <div class="bill-name">
                    <span>${escapeHtml(bill.name)}</span>
                    ${bill.autopay ? '<span class="tag tag-sage">Autopay</span>' : ''}
                    ${isSoon ? `<span class="tag tag-rust">${dueBadge}</span>` : ''}
                  </div>
                  <div class="bill-meta">Due ${escapeHtml(shortMonth)} ${bill.dueDay} &middot; ${escapeHtml(bill.account)}</div>
                </div>
                <div class="bill-amount">${formatUSD(bill.amount)}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">Recent Family Activity</h2>
            <p class="sheet-sub">Latest entries through ${monthKey === DEFAULT_MONTH ? 'Nov 26' : escapeHtml(formatMonthLabel(monthKey))} &middot; click any row to edit</p>
          </div>
          <a class="btn-link" href="#/transactions">Full Ledger (${summary.txCount}) &rsaquo;</a>
        </div>
        <div class="table-wrap">
          <table class="ledger-table is-compact">
            <thead>
              <tr>
                <th>Date</th>
                <th>Merchant &amp; Family Note</th>
                <th class="hide-sm">Category</th>
                <th class="hide-sm">By</th>
                <th class="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${recentTxs.map((tx) => {
                const cat = catMap[tx.category] || { name: tx.category, short: tx.category, color: '#65716b' };
                const isInc = tx.type === 'income';
                return `
                  <tr class="is-clickable" data-edit-tx="${tx.id}">
                    <td>${formatShortDate(tx.date)}</td>
                    <td>
                      <span class="payee-main">${escapeHtml(tx.payee)}</span>
                      <span class="payee-note">${escapeHtml(tx.note)}</span>
                    </td>
                    <td class="hide-sm">
                      <span class="tag"><span class="cat-dot" style="background:${cat.color}"></span>${escapeHtml(cat.short || cat.name)}</span>
                    </td>
                    <td class="hide-sm"><span class="member-pill">${escapeHtml(tx.member)}</span></td>
                    <td class="num ${isInc ? 'amt-income' : 'amt-expense'}">${isInc ? formatSignedUSD(tx.amount) : `-${formatUSD(tx.amount)}`}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="household-strip" aria-label="Savings and member summary">
      <div class="household-strip-col">
        <div>
          <strong>Alvarez-Kim Reserve Funds</strong>
          <div class="sheet-sub">${formatWholeUSD(totalGoalSaved)} of ${formatWholeUSD(totalGoalTarget)} across ${state.goals.length} family goals</div>
        </div>
        <a class="btn btn-sm" href="#/goals">${formatPercent(totalGoalTarget > 0 ? totalGoalSaved / totalGoalTarget : 0, 0)} &rsaquo;</a>
      </div>
      <div class="household-strip-col">
        <div>
          <strong>Spending by Household Member</strong>
          <div class="sheet-sub">Joint ${formatWholeUSD(summary.byMember.Joint || 0)} &middot; Elena ${formatWholeUSD(summary.byMember.Elena || 0)} &middot; Daniel ${formatWholeUSD(summary.byMember.Daniel || 0)}</div>
        </div>
      </div>
      <div class="household-strip-col">
        <div>
          <strong>Emergency Cushion Runway</strong>
          <div class="sheet-sub">${(state.goals[0] ? (state.goals[0].saved / Math.max(1, summary.expenses)).toFixed(1) : '0.0')} months of core family spend</div>
        </div>
        <button type="button" class="btn btn-sm btn-primary" data-open-add="1">+ Log Spend</button>
      </div>
    </section>
  `;

  bindDashboardEvents(container, ctx);
}

export function bindDashboardEvents(container, ctx) {
  container.querySelectorAll('[data-chart-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeChartMode = btn.dataset.chartMode;
      ctx.rerender();
    });
  });

  container.querySelectorAll('[data-toggle-bill]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = toggleBillPaid(ctx.state, btn.dataset.toggleBill, ctx.monthKey);
      if (res) {
        ctx.notify(`${res.bill.name} marked ${res.paid ? 'paid' : 'unpaid'} for ${formatMonthLabel(ctx.monthKey)}`);
        ctx.rerender();
      }
    });
  });

  container.querySelectorAll('[data-edit-tx]').forEach((row) => {
    row.addEventListener('click', () => {
      ctx.openTransactionModal(row.dataset.editTx);
    });
  });

  const refreshAffordability = () => {
    const verdict = evaluateAffordability(ctx.state, ctx.monthKey, affordDraft.amount, affordDraft.category);
    const box = container.querySelector('#afford-verdict');
    if (box) {
      box.className = `afford-verdict tone-${verdict.tone}`;
      box.innerHTML = `<strong>${escapeHtml(verdict.status)}</strong><span>${escapeHtml(verdict.detail)}</span>`;
    }
  };

  container.querySelector('#afford-amount')?.addEventListener('input', (e) => {
    affordDraft.amount = Number(e.target.value) || 0;
    refreshAffordability();
  });

  container.querySelector('#afford-category')?.addEventListener('change', (e) => {
    affordDraft.category = e.target.value;
    refreshAffordability();
  });

  container.querySelector('#afford-log-btn')?.addEventListener('click', () => {
    ctx.openTransactionModal(null, {
      type: 'expense',
      amount: affordDraft.amount > 0 ? affordDraft.amount : '',
      category: affordDraft.category,
    });
  });

  const addBtn = container.querySelector('[data-open-add]');
  if (addBtn) {
    addBtn.addEventListener('click', () => ctx.openTransactionModal(null));
  }
}

let activeChartMode = 'cashflow';
const affordDraft = { amount: 45, category: 'home' };

function formatHeroUSD(amount, signed = false) {
  const formatted = signed ? formatSignedUSD(amount, 2) : formatUSD(amount, 2);
  const dot = formatted.lastIndexOf('.');
  if (dot < 0) return formatted;
  return `${formatted.slice(0, dot)}<span class="cents">${formatted.slice(dot)}</span>`;
}
