import {
  DEFAULT_MONTH,
  MONTHS,
  TODAY_DAY,
  getCategoryBreakdown,
  getCategoryMap,
  getMonthSummary,
  getMonthTransactions,
  getSixMonthSeries,
  toggleBillPaid,
} from './data.js';
import { renderCashflowChart, renderCategoryDonutChart, renderSparkline } from './charts.js';
import { escapeHtml, formatMonthLabel, formatPercent, formatShortDate, formatSignedUSD, formatUSD, formatWholeUSD } from './format.js';

let activeChartMode = 'cashflow';

export function renderDashboard(container, ctx) {
  const { state, monthKey } = ctx;
  const summary = getMonthSummary(state, monthKey);
  const series = getSixMonthSeries(state);
  const breakdown = getCategoryBreakdown(state, monthKey);
  const catMap = getCategoryMap();
  const monthIdx = MONTHS.indexOf(monthKey);
  const prevSummary = monthIdx > 0 ? getMonthSummary(state, MONTHS[monthIdx - 1]) : null;

  const spendDelta = prevSummary ? summary.expenses - prevSummary.expenses : 0;
  const incomeDelta = prevSummary ? summary.income - prevSummary.income : 0;
  const rateDeltaPts = prevSummary ? (summary.savingsRate - prevSummary.savingsRate) * 100 : 0;

  const upcomingBills = [...state.bills]
    .sort((a, b) => {
      const aPaid = a.paidMonths.includes(monthKey) ? 1 : 0;
      const bPaid = b.paidMonths.includes(monthKey) ? 1 : 0;
      return aPaid !== bPaid ? aPaid - bPaid : a.dueDay - b.dueDay;
    })
    .slice(0, 3);

  const recentTxs = getMonthTransactions(state, monthKey).slice(0, 4);
  const totalGoalSaved = state.goals.reduce((s, g) => s + g.saved, 0);
  const totalGoalTarget = state.goals.reduce((s, g) => s + g.target, 0);
  const overCount = breakdown.filter((c) => c.limit > 0 && c.spent > c.limit).length;
  const paidBillsList = state.bills.filter((b) => b.paidMonths.includes(monthKey));
  const paidBillsTotal = paidBillsList.reduce((s, b) => s + b.amount, 0);
  const unpaidCount = state.bills.length - paidBillsList.length;

  const incomeSpark = renderSparkline(series.map((s) => s.income), '#1e5643');
  const spendSpark = renderSparkline(series.map((s) => s.expenses), '#b54523');
  const netSpark = renderSparkline(series.map((s) => s.net), '#2d556b');
  const rateSpark = renderSparkline(series.map((s) => s.savingsRate), '#a86f14');

  const chartMarkup = activeChartMode === 'donut'
    ? renderCategoryDonutChart(breakdown, summary.expenses)
    : renderCashflowChart(series, monthKey);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <p class="page-kicker">Household Monthly Ledger &middot; ${escapeHtml(state.household.location)}</p>
        <h1 class="page-title">${escapeHtml(formatMonthLabel(monthKey, true))} Overview</h1>
      </div>
      <div class="page-actions">
        <span class="tag tag-sage">${summary.txCount} entries logged</span>
        ${overCount > 0 ? `<span class="tag tag-rust">${overCount} category over limit</span>` : '<span class="tag tag-sage">All budgets on pace</span>'}
        <a class="btn btn-sm hide-sm" href="#/reports">Monthly Statement &rsaquo;</a>
      </div>
    </div>

    <section class="kpi-band" aria-label="Monthly financial totals">
      <article class="kpi-tile">
        <div class="kpi-head">
          <span class="kpi-label">Monthly Income</span>
          ${incomeSpark}
        </div>
        <div class="kpi-value">${formatUSD(summary.income)}</div>
        <div class="kpi-foot">
          <span>Elena &amp; Daniel net</span>
          <span class="kpi-delta ${incomeDelta >= 0 ? 'good' : 'warn'}">${prevSummary ? `${incomeDelta >= 0 ? '+' : ''}${formatWholeUSD(incomeDelta)} vs prev` : 'Baseline'}</span>
        </div>
      </article>

      <article class="kpi-tile tone-rust">
        <div class="kpi-head">
          <span class="kpi-label">Spent This Month</span>
          ${spendSpark}
        </div>
        <div class="kpi-value">${formatUSD(summary.expenses)}</div>
        <div class="kpi-foot">
          <span>${formatPercent(summary.totalBudget > 0 ? summary.expenses / summary.totalBudget : 0, 0)} of ${formatWholeUSD(summary.totalBudget)} plan</span>
          <span class="kpi-delta ${spendDelta <= 0 ? 'good' : 'warn'}">${prevSummary ? `${spendDelta >= 0 ? '+' : ''}${formatWholeUSD(spendDelta)} vs prev` : 'Baseline'}</span>
        </div>
      </article>

      <article class="kpi-tile tone-slate">
        <div class="kpi-head">
          <span class="kpi-label">Safe to Spend</span>
          ${netSpark}
        </div>
        <div class="kpi-value">${formatUSD(summary.safeToSpend)}</div>
        <div class="kpi-foot">
          <span>After ${formatWholeUSD(summary.unpaidBills)} due bills</span>
          <span class="kpi-delta neutral">${formatWholeUSD(summary.net)} net left</span>
        </div>
      </article>

      <article class="kpi-tile tone-amber">
        <div class="kpi-head">
          <span class="kpi-label">Savings Rate</span>
          ${rateSpark}
        </div>
        <div class="kpi-value">${formatPercent(summary.savingsRate, 1)}</div>
        <div class="kpi-foot">
          <span>Target ${Math.round(state.household.targetSavingsRate * 100)}% &middot; ${formatWholeUSD(totalGoalSaved)} in goals</span>
          <span class="kpi-delta ${rateDeltaPts >= 0 ? 'good' : 'warn'}">${prevSummary ? `${rateDeltaPts >= 0 ? '+' : ''}${rateDeltaPts.toFixed(1)} pts` : 'On goal'}</span>
        </div>
      </article>
    </section>

    <section class="ledger-grid split-7-5">
      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">${activeChartMode === 'donut' ? 'Spending by Category' : '6-Month Cashflow & Net Savings'}</h2>
            <p class="sheet-sub">${activeChartMode === 'donut' ? 'Share of total household expenses' : 'Income, spending, and monthly savings trend (USD)'}</p>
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
            <h2 class="sheet-title">Monthly Budgets</h2>
            <p class="sheet-sub">${formatWholeUSD(summary.expenses)} of ${formatWholeUSD(summary.totalBudget)} allocated</p>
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
                    ${cat.remaining < 0 ? `<span class="over">(${formatWholeUSD(Math.abs(cat.remaining))} over)</span>` : ''}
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

    <section class="ledger-grid split-5-7">
      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">Upcoming &amp; Recurring Bills</h2>
            <p class="sheet-sub">${unpaidCount > 0 ? `${unpaidCount} remaining (${formatUSD(summary.unpaidBills)})` : 'All monthly bills settled'}</p>
          </div>
          <a class="btn-link" href="#/bills">All ${state.bills.length} Bills &rsaquo;</a>
        </div>
        <div class="bill-list">
          ${upcomingBills.map((bill) => {
            const isPaid = bill.paidMonths.includes(monthKey);
            const isSoon = !isPaid && monthKey === DEFAULT_MONTH && bill.dueDay - TODAY_DAY <= 4;
            return `
              <div class="bill-row ${isPaid ? 'is-paid' : ''}">
                <button type="button" class="bill-check ${isPaid ? 'is-paid' : ''}" data-toggle-bill="${bill.id}" aria-pressed="${isPaid}" aria-label="Mark ${escapeHtml(bill.name)} ${isPaid ? 'unpaid' : 'paid'}">${isPaid ? '&#10003;' : ''}</button>
                <div class="bill-info">
                  <div class="bill-name">
                    <span>${escapeHtml(bill.name)}</span>
                    ${bill.autopay ? '<span class="tag tag-sage">Autopay</span>' : ''}
                    ${isSoon ? '<span class="tag tag-rust">Due soon</span>' : ''}
                  </div>
                  <div class="bill-meta">Due day ${bill.dueDay} &middot; ${escapeHtml(bill.account)}</div>
                </div>
                <div class="bill-amount">${formatUSD(bill.amount)}</div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="sheet-sub" style="margin-top:auto;padding-top:7px;border-top:1px solid var(--rule);display:flex;justify-content:space-between;">
          <span>${paidBillsList.length} of ${state.bills.length} recurring bills settled</span>
          <strong>${formatUSD(paidBillsTotal)} paid</strong>
        </div>
      </div>

      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">Recent Transactions</h2>
            <p class="sheet-sub">Click any row to edit details</p>
          </div>
          <a class="btn-link" href="#/transactions">Full Ledger &rsaquo;</a>
        </div>
        <div class="table-wrap">
          <table class="ledger-table is-compact">
            <thead>
              <tr>
                <th>Date</th>
                <th>Payee</th>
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
          <strong>Savings Goals Progress</strong>
          <div class="sheet-sub">${formatWholeUSD(totalGoalSaved)} of ${formatWholeUSD(totalGoalTarget)} across ${state.goals.length} funds</div>
        </div>
        <a class="btn btn-sm" href="#/goals">${formatPercent(totalGoalTarget > 0 ? totalGoalSaved / totalGoalTarget : 0, 0)} &rarr;</a>
      </div>
      <div class="household-strip-col">
        <div>
          <strong>Spending by Member</strong>
          <div class="sheet-sub">Joint ${formatWholeUSD(summary.byMember.Joint || 0)} &middot; Elena ${formatWholeUSD(summary.byMember.Elena || 0)} &middot; Daniel ${formatWholeUSD(summary.byMember.Daniel || 0)}</div>
        </div>
      </div>
      <div class="household-strip-col">
        <div>
          <strong>Emergency Runway</strong>
          <div class="sheet-sub">${(state.goals[0] ? (state.goals[0].saved / Math.max(1, summary.expenses)).toFixed(1) : '0.0')} months of current spend</div>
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

  const addBtn = container.querySelector('[data-open-add]');
  if (addBtn) {
    addBtn.addEventListener('click', () => ctx.openTransactionModal(null));
  }
}
