import {
  MONTHS,
  getCategoryBreakdown,
  getDailyCumulativeSpend,
  getMonthBudgets,
  getMonthSummary,
  getMonthTransactions,
  setBudgetLimit,
} from './data.js';
import { renderDailyPaceChart } from './charts.js';
import { escapeHtml, formatMonthLabel, formatPercent, formatShortDate, formatUSD, formatWholeUSD } from './format.js';

export function renderBudgets(container, ctx) {
  const { state, monthKey } = ctx;
  const summary = getMonthSummary(state, monthKey);
  const breakdown = getCategoryBreakdown(state, monthKey);
  const paceData = getDailyCumulativeSpend(state, monthKey);
  const monthTxs = getMonthTransactions(state, monthKey).filter((t) => t.type === 'expense');
  const monthIdx = MONTHS.indexOf(monthKey);
  const hasPrev = monthIdx > 0;

  const allocatedPct = summary.income > 0 ? summary.totalBudget / summary.income : 0;
  const unallocated = summary.income - summary.totalBudget;
  const overCats = breakdown.filter((c) => c.limit > 0 && c.spent > c.limit);
  const orderedCards = [...breakdown].sort((a, b) => {
    const aOver = a.limit > 0 && a.spent > a.limit ? 1 : 0;
    const bOver = b.limit > 0 && b.spent > b.limit ? 1 : 0;
    return aOver !== bOver ? bOver - aOver : b.spent - a.spent;
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <p class="page-kicker">Alvarez-Kim Monthly Envelopes &middot; ${escapeHtml(state.household.location)}</p>
        <h1 class="page-title">Elena &amp; Daniel&rsquo;s ${escapeHtml(formatMonthLabel(monthKey, true))} Budgets</h1>
      </div>
      <div class="page-actions">
        ${hasPrev ? `<button type="button" class="btn" id="copy-prev-budgets">Copy ${escapeHtml(formatMonthLabel(MONTHS[monthIdx - 1]))} Limits</button>` : ''}
        <button type="button" class="btn btn-primary" id="budget-add-tx">+ Record Expense</button>
      </div>
    </div>

    <section class="kpi-band">
      <article class="kpi-tile">
        <div class="kpi-head"><span class="kpi-label">Total Planned</span></div>
        <div class="kpi-value">${formatWholeUSD(summary.totalBudget)}</div>
        <div class="kpi-foot"><span>${formatPercent(allocatedPct, 0)} of ${formatWholeUSD(summary.income)} income</span></div>
      </article>

      <article class="kpi-tile tone-rust">
        <div class="kpi-head"><span class="kpi-label">Actual Spent</span></div>
        <div class="kpi-value">${formatUSD(summary.expenses)}</div>
        <div class="kpi-foot"><span>${formatPercent(summary.totalBudget > 0 ? summary.expenses / summary.totalBudget : 0, 1)} used</span></div>
      </article>

      <article class="kpi-tile tone-slate">
        <div class="kpi-head"><span class="kpi-label">Budget Remaining</span></div>
        <div class="kpi-value">${formatUSD(summary.budgetRemaining)}</div>
        <div class="kpi-foot"><span>${overCats.length > 0 ? `${overCats.length} over limit` : 'Every category under cap'}</span></div>
      </article>

      <article class="kpi-tile tone-amber">
        <div class="kpi-head"><span class="kpi-label">Planned Savings</span></div>
        <div class="kpi-value">${formatWholeUSD(Math.max(0, unallocated))}</div>
        <div class="kpi-foot"><span>Income minus envelopes</span></div>
      </article>
    </section>

    <section class="ledger-grid split-7-5">
      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">Daily Spending Pace</h2>
            <p class="sheet-sub">Cumulative spend through day ${paceData.maxDay} of ${paceData.daysInMonth} vs even monthly pace</p>
          </div>
          <span class="tag ${summary.expenses <= (summary.totalBudget * paceData.maxDay / paceData.daysInMonth) ? 'tag-sage' : 'tag-rust'}">
            ${summary.expenses <= (summary.totalBudget * paceData.maxDay / paceData.daysInMonth) ? 'Under pace' : 'Front-loaded (mortgage)'}
          </span>
        </div>
        ${renderDailyPaceChart(paceData, summary.totalBudget)}
      </div>

      <div class="sheet">
        <div class="sheet-head">
          <div>
            <h2 class="sheet-title">Envelope Mix by Group</h2>
            <p class="sheet-sub">Fixed obligations vs everyday &amp; flexible spending</p>
          </div>
        </div>
        <div class="meter-list" style="margin-top:4px;">
          ${['Fixed', 'Everyday', 'Flexible'].map((grp) => {
            const items = breakdown.filter((c) => c.group === grp);
            const gSpent = items.reduce((s, c) => s + c.spent, 0);
            const gLim = items.reduce((s, c) => s + c.limit, 0);
            const gPct = gLim > 0 ? gSpent / gLim : 0;
            const gCls = gPct > 1 ? 'over' : (grp === 'Flexible' && gPct >= 0.9) ? 'warn' : '';
            return `
              <div class="meter-row">
                <div class="meter-top">
                  <span class="meter-name">${grp} Costs <span class="sheet-sub">(${items.length} cats)</span></span>
                  <span class="meter-figs"><strong>${formatWholeUSD(gSpent)}</strong> / ${formatWholeUSD(gLim)} (${formatPercent(gPct, 0)})</span>
                </div>
                <div class="meter-track">
                  <div class="meter-fill ${gCls}" style="width:${Math.min(100, Math.round(gPct * 100))}%"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="sheet-sub" style="margin-top:auto;padding-top:10px;border-top:1px solid var(--rule);">
          Zero-based target: <strong>${formatWholeUSD(summary.totalBudget)}</strong> planned expenses + <strong>${formatWholeUSD(Math.max(0, unallocated))}</strong> savings = <strong>${formatWholeUSD(summary.income)}</strong> income.
        </div>
      </div>
    </section>

    <section class="budget-grid" aria-label="Editable category budgets">
      ${orderedCards.map((cat) => {
        const pctWidth = Math.min(100, Math.round(cat.pct * 100));
        const statusClass = cat.pct > 1 ? 'over' : (cat.group !== 'Fixed' && cat.pct >= 0.9) ? 'warn' : '';
        const badge = cat.pct > 1
          ? `<span class="tag tag-rust">Over by ${formatWholeUSD(Math.abs(cat.remaining))}</span>`
          : cat.pct >= 0.85
            ? `<span class="tag tag-amber">${formatWholeUSD(cat.remaining)} left</span>`
            : `<span class="tag tag-sage">${formatWholeUSD(cat.remaining)} left</span>`;
        const catTxs = monthTxs.filter((t) => t.category === cat.id).slice(0, 2);

        return `
          <article class="budget-card">
            <div class="budget-card-head">
              <div class="meter-name">
                <span class="cat-dot" style="background:${cat.color}"></span>
                <span>${escapeHtml(cat.name)}</span>
                <span class="member-pill">${escapeHtml(cat.group)}</span>
              </div>
              ${badge}
            </div>

            <div class="meter-top">
              <span class="sheet-sub">${formatPercent(cat.pct, 0)} of monthly cap</span>
              <span class="meter-figs"><strong>${formatUSD(cat.spent)}</strong> of ${formatWholeUSD(cat.limit)}</span>
            </div>

            <div class="meter-track">
              <div class="meter-fill ${statusClass}" style="width:${pctWidth}%"></div>
            </div>

            <div class="budget-limit-edit">
              <label for="lim-${cat.id}" class="sheet-sub" style="margin-right:auto;">Monthly limit ($)</label>
              <button type="button" class="btn btn-sm" data-step-cat="${cat.id}" data-step-delta="-25" aria-label="Decrease ${escapeHtml(cat.name)} limit by 25">-25</button>
              <input type="number" id="lim-${cat.id}" min="0" step="10" value="${cat.limit}" data-limit-input="${cat.id}" aria-label="${escapeHtml(cat.name)} monthly limit">
              <button type="button" class="btn btn-sm" data-step-cat="${cat.id}" data-step-delta="25" aria-label="Increase ${escapeHtml(cat.name)} limit by 25">+25</button>
              <button type="button" class="btn btn-sm btn-primary" data-save-limit="${cat.id}">Save</button>
            </div>

            ${catTxs.length > 0 ? `
              <div class="sheet-sub" style="border-top:1px solid var(--rule);padding-top:6px;">
                Recent: ${catTxs.map((t) => `${escapeHtml(t.payee)} (${formatShortDate(t.date)}, ${formatWholeUSD(t.amount)})`).join(' &middot; ')}
              </div>
            ` : ''}
          </article>
        `;
      }).join('')}
    </section>
  `;

  bindBudgetsEvents(container, ctx);
}

export function bindBudgetsEvents(container, ctx) {
  const { state, monthKey } = ctx;

  container.querySelector('#budget-add-tx')?.addEventListener('click', () => {
    ctx.openTransactionModal(null);
  });

  container.querySelector('#copy-prev-budgets')?.addEventListener('click', () => {
    const idx = MONTHS.indexOf(monthKey);
    if (idx > 0) {
      const prevLimits = getMonthBudgets(state, MONTHS[idx - 1]);
      for (const [catId, val] of Object.entries(prevLimits)) {
        setBudgetLimit(state, monthKey, catId, val);
      }
      ctx.notify(`Copied limits from ${formatMonthLabel(MONTHS[idx - 1])}`);
      ctx.rerender();
    }
  });

  container.querySelectorAll('[data-step-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const catId = btn.dataset.stepCat;
      const delta = Number(btn.dataset.stepDelta);
      const input = container.querySelector(`[data-limit-input="${catId}"]`);
      if (!input) return;
      const nextVal = Math.max(0, (Number(input.value) || 0) + delta);
      setBudgetLimit(state, monthKey, catId, nextVal);
      ctx.notify(`Updated budget limit to ${formatWholeUSD(nextVal)}`);
      ctx.rerender();
    });
  });

  container.querySelectorAll('[data-save-limit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const catId = btn.dataset.saveLimit;
      const input = container.querySelector(`[data-limit-input="${catId}"]`);
      if (!input) return;
      const nextVal = Math.max(0, Math.round(Number(input.value) || 0));
      setBudgetLimit(state, monthKey, catId, nextVal);
      ctx.notify(`Saved monthly limit (${formatWholeUSD(nextVal)})`);
      ctx.rerender();
    });
  });
}
