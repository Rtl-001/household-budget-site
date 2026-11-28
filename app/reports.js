import { MONTHS, getCategoryBreakdown, getMonthSummary, getMonthTransactions, getSixMonthSeries } from './data.js';
import { resetStore } from './store-ops.js';
import { renderCategoryDonutChart, renderSavingsRateChart } from './charts-extra.js';
import { escapeHtml, formatMonthLabel, formatPercent, formatSignedUSD, formatUSD, formatWholeUSD } from './format.js';

export function renderReports(container, ctx) {
  const { state, monthKey } = ctx;
  const summary = getMonthSummary(state, monthKey);
  const series = getSixMonthSeries(state);
  const breakdown = getCategoryBreakdown(state, monthKey);
  const monthTxs = getMonthTransactions(state, monthKey).filter((t) => t.type === 'expense');
  const idx = MONTHS.indexOf(monthKey);
  const prevSummary = idx > 0 ? getMonthSummary(state, MONTHS[idx - 1]) : null;

  const avgSpend = series.reduce((s, m) => s + m.expenses, 0) / series.length;
  const avgNet = series.reduce((s, m) => s + m.net, 0) / series.length;
  const totalSixMonthSaved = series.reduce((s, m) => s + m.net, 0);
  const emergencySaved = state.goals[0]?.saved || 0;
  const runwayMonths = avgSpend > 0 ? emergencySaved / avgSpend : 0;

  const overCats = breakdown.filter((c) => c.limit > 0 && c.spent > c.limit);
  const topOverTx = overCats.length
    ? monthTxs.filter((t) => t.category === overCats[0].id).sort((a, b) => b.amount - a.amount)[0]
    : null;
  const topCat = breakdown[0];
  const recurringMonthly = state.bills.reduce((s, b) => s + b.amount, 0);

  const memberRows = ['Joint', 'Elena', 'Daniel'].map((name) => {
    const amt = summary.byMember[name] || 0;
    const share = summary.expenses > 0 ? amt / summary.expenses : 0;
    return { name, amt, share };
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <p class="page-kicker">Alvarez-Kim 6-Month Household Statement &middot; ${escapeHtml(state.household.location)}</p>
        <h1 class="page-title">${escapeHtml(formatMonthLabel(monthKey, true))} Family Financial Report</h1>
      </div>
      <div class="page-actions">
        <button type="button" class="btn" id="print-report-btn">Print Statement</button>
        <button type="button" class="btn btn-danger" id="reset-demo-btn">Reset Ledger</button>
      </div>
    </div>

    <section class="kpi-band">
      <article class="kpi-tile">
        <div class="kpi-head"><span class="kpi-label">6-Month Net Saved</span></div>
        <div class="kpi-value">${formatWholeUSD(totalSixMonthSaved)}</div>
        <div class="kpi-foot"><span>Avg ${formatWholeUSD(avgNet)}/mo saved</span></div>
      </article>

      <article class="kpi-tile tone-rust">
        <div class="kpi-head"><span class="kpi-label">Avg Monthly Spend</span></div>
        <div class="kpi-value">${formatWholeUSD(avgSpend)}</div>
        <div class="kpi-foot"><span>${escapeHtml(formatMonthLabel(monthKey))}: ${formatWholeUSD(summary.expenses)}</span></div>
      </article>

      <article class="kpi-tile tone-slate">
        <div class="kpi-head"><span class="kpi-label">Emergency Runway</span></div>
        <div class="kpi-value">${runwayMonths.toFixed(1)} mo</div>
        <div class="kpi-foot"><span>${formatWholeUSD(emergencySaved)} liquid reserve</span></div>
      </article>

      <article class="kpi-tile tone-amber">
        <div class="kpi-head"><span class="kpi-label">Fixed Bill Load</span></div>
        <div class="kpi-value">${formatPercent(summary.income > 0 ? recurringMonthly / summary.income : 0, 1)}</div>
        <div class="kpi-foot"><span>${formatWholeUSD(recurringMonthly)}/mo in recurring bills</span></div>
      </article>
    </section>

    <section class="ledger-grid split-6-6">
      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">Category Expense Mix</h2>
            <p class="sheet-sub">${escapeHtml(formatMonthLabel(monthKey, true))} share by household category</p>
          </div>
        </div>
        ${renderCategoryDonutChart(breakdown, summary.expenses)}
      </div>

      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">Monthly Savings Rate Trend</h2>
            <p class="sheet-sub">Net savings % vs household ${Math.round(state.household.targetSavingsRate * 100)}% benchmark</p>
          </div>
        </div>
        ${renderSavingsRateChart(series, state.household.targetSavingsRate, monthKey)}
      </div>
    </section>

    <section class="ledger-grid split-7-5">
      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">Six-Month Ledger Comparison</h2>
            <p class="sheet-sub">Click any month row to inspect that period</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="ledger-table is-compact">
            <thead>
              <tr>
                <th>Month</th>
                <th class="num">Income</th>
                <th class="num">Expenses</th>
                <th class="num">Net Saved</th>
                <th class="num">Rate</th>
              </tr>
            </thead>
            <tbody>
              ${[...series].reverse().map((row) => {
                const isActive = row.monthKey === monthKey;
                return `
                  <tr class="is-clickable" data-select-month="${row.monthKey}" style="${isActive ? 'background:#ece6d8;font-weight:700;' : ''}">
                    <td>${escapeHtml(formatMonthLabel(row.monthKey, true))} ${isActive ? '<span class="tag tag-sage">Active</span>' : ''}</td>
                    <td class="num">${formatUSD(row.income)}</td>
                    <td class="num">${formatUSD(row.expenses)}</td>
                    <td class="num amt-income">${formatSignedUSD(row.net)}</td>
                    <td class="num">${formatPercent(row.savingsRate, 1)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">Actionable Household Insights</h2>
            <p class="sheet-sub">Computed directly from your ${escapeHtml(formatMonthLabel(monthKey))} ledger</p>
          </div>
        </div>
        <ul class="insight-list">
          ${overCats.length > 0 ? `
            <li class="insight-item warn">
              <strong>Over-Budget Alert: ${escapeHtml(overCats.map((c) => c.name).join(', '))}</strong>
              ${overCats.map((c) => `${escapeHtml(c.name)} is ${formatUSD(Math.abs(c.remaining))} over its ${formatWholeUSD(c.limit)} cap`).join('; ')}${topOverTx ? ` — led by ${escapeHtml(topOverTx.payee)} (${formatUSD(topOverTx.amount)}).` : '.'}
            </li>
          ` : `
            <li class="insight-item">
              <strong>Every Envelope Within Limit</strong>
              Elena &amp; Daniel kept all ${breakdown.length} categories under cap with ${formatUSD(summary.budgetRemaining)} left.
            </li>
          `}
          <li class="insight-item">
            <strong>Largest Category: ${escapeHtml(topCat ? topCat.name : 'Housing')}</strong>
            Accounts for ${formatPercent(topCat ? topCat.share : 0, 1)} (${formatWholeUSD(topCat ? topCat.spent : 0)}) of ${escapeHtml(formatMonthLabel(monthKey))} spending.
          </li>
          <li class="insight-item">
            <strong>Annualized Family Savings Pace</strong>
            At ${formatMonthLabel(monthKey)}&rsquo;s ${formatPercent(summary.savingsRate, 1)} rate, Elena &amp; Daniel save ~${formatWholeUSD(summary.net * 12)}/yr.
          </li>
          ${prevSummary ? `
            <li class="insight-item ${summary.expenses > prevSummary.expenses ? 'warn' : ''}">
              <strong>Month-over-Month Spending</strong>
              Expenses changed by ${formatSignedUSD(summary.expenses - prevSummary.expenses)} compared to ${escapeHtml(formatMonthLabel(prevSummary.monthKey))}.
            </li>
          ` : ''}
        </ul>

        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--rule);">
          <div class="kpi-label" style="margin-bottom:6px;">Spending by Member (${escapeHtml(formatMonthLabel(monthKey))})</div>
          <div class="meter-list">
            ${memberRows.map((m) => `
              <div class="meter-row">
                <div class="meter-top">
                  <span class="meter-name">${escapeHtml(m.name)}</span>
                  <span class="meter-figs"><strong>${formatUSD(m.amt)}</strong> (${formatPercent(m.share, 0)})</span>
                </div>
                <div class="meter-track">
                  <div class="meter-fill" style="width:${Math.round(m.share * 100)}%;"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </section>
  `;

  bindReportsEvents(container, ctx);
}

export function bindReportsEvents(container, ctx) {
  container.querySelector('#print-report-btn')?.addEventListener('click', () => {
    window.print();
  });

  container.querySelector('#reset-demo-btn')?.addEventListener('click', () => {
    const fresh = resetStore();
    ctx.replaceState(fresh);
    ctx.notify('Restored Alvarez-Kim baseline household ledger');
    ctx.rerender();
  });

  container.querySelectorAll('[data-select-month]').forEach((row) => {
    row.addEventListener('click', () => {
      ctx.setMonth(row.dataset.selectMonth);
    });
  });
}
