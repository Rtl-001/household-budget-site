import { MONTHS, getCategoryBreakdown, getMonthBudgets, getMonthSummary, getMonthTransactions, roundCents } from './data.js';
import { getDailyCumulativeSpend, setBudgetLimit } from './store-ops.js';
import { renderDailyPaceChart } from './charts-extra.js';
import { escapeHtml, formatMonthLabel, formatPercent, formatShortDate, formatUSD, formatWholeUSD } from './format.js';

export function renderBudgets(container, ctx) {
  const { state, monthKey } = ctx;
  const sum = getMonthSummary(state, monthKey);
  const breakdown = getCategoryBreakdown(state, monthKey);
  const paceData = getDailyCumulativeSpend(state, monthKey);
  const monthTxs = getMonthTransactions(state, monthKey).filter((t) => t.type === 'expense');
  const monthIdx = MONTHS.indexOf(monthKey);
  const unallocated = sum.income - sum.totalBudget;
  const overCats = breakdown.filter((c) => c.isPostedOver);
  const projOverCats = breakdown.filter((c) => c.isProjectedOver);

  const rankOf = (c) => (c.isPostedOver ? 2 : c.isProjectedOver ? 1 : 0);
  const orderedCards = [...breakdown].sort((a, b) => rankOf(b) - rankOf(a) || b.spent - a.spent);

  const groupRows = ['Fixed', 'Everyday', 'Flexible'].map((grp) => {
    const items = breakdown.filter((c) => c.group === grp);
    const gSpent = roundCents(items.reduce((s, c) => s + c.spent, 0));
    const gPending = roundCents(items.reduce((s, c) => s + c.pendingBills, 0));
    const gProjected = roundCents(gSpent + gPending);
    const gLim = roundCents(items.reduce((s, c) => s + c.limit, 0));
    const gPct = gLim > 0 ? gSpent / gLim : 0;
    const gSpentPct = Math.min(100, gPct * 100);
    const gDuePct = gPending > 0 && gLim > 0 ? Math.min(Math.max(0, 100 - gSpentPct), (gPending / gLim) * 100) : 0;
    const gIsPostedOver = gLim > 0 && gSpent > gLim;
    const gIsProjOver = !gIsPostedOver && gLim > 0 && gProjected > gLim;
    const gCls = gIsPostedOver ? 'over' : (grp === 'Flexible' && gPct >= 0.9) ? 'warn' : '';
    return `<div class="meter-row"><div class="meter-top"><span class="meter-name">${grp} Costs <span class="sheet-sub">(${items.length} cats)</span></span><span class="meter-figs"><strong>${formatWholeUSD(gSpent)}</strong>${gPending > 0 ? ` <span class="due-amt">+${formatWholeUSD(gPending)}</span>` : ''} / ${formatWholeUSD(gLim)}${gIsProjOver ? `<span class="proj-badge">${formatWholeUSD(gProjected - gLim)} proj</span>` : ` (${formatPercent(gPct, 0)})`}</span></div><div class="meter-track"><div class="meter-fill ${gCls}" style="width:${gSpentPct.toFixed(1)}%"></div>${gDuePct > 0 ? `<div class="meter-due ${gIsProjOver ? 'is-proj-over' : ''}" style="width:${gDuePct.toFixed(1)}%"></div>` : ''}</div></div>`;
  }).join('');

  const cardsHtml = orderedCards.map((cat) => {
    const spentPct = Math.min(100, cat.pct * 100);
    const duePct = cat.pendingBills > 0 && cat.limit > 0 ? Math.min(Math.max(0, 100 - spentPct), (cat.pendingBills / cat.limit) * 100) : 0;
    const statusClass = cat.isPostedOver ? 'over' : cat.status === 'warn' ? 'warn' : '';
    const badge = cat.isPostedOver
      ? `<span class="tag tag-rust">Over by ${formatWholeUSD(Math.abs(cat.remaining))}</span>`
      : cat.isProjectedOver
        ? `<span class="tag tag-proj">${formatWholeUSD(Math.abs(cat.projectedRemaining))} proj over</span>`
        : cat.pendingBills > 0
          ? `<span class="tag tag-sage">${formatWholeUSD(cat.projectedRemaining)} left after due</span>`
          : `<span class="tag ${cat.pct >= 0.85 ? 'tag-amber' : 'tag-sage'}">${formatWholeUSD(cat.remaining)} left</span>`;
    const catTxs = monthTxs.filter((t) => t.category === cat.id).slice(0, 2);
    return `<article class="budget-card" data-budget-cat="${cat.id}"><div class="budget-card-head"><div class="meter-name"><span class="cat-dot" style="background:${cat.color}"></span><span>${escapeHtml(cat.name)}</span><span class="member-pill">${escapeHtml(cat.group)}</span></div>${badge}</div><div class="meter-top"><span class="sheet-sub">${cat.pendingBills > 0 ? `${formatPercent(cat.pct, 0)} posted &middot; ${formatPercent(cat.projectedPct, 0)} incl. due` : `${formatPercent(cat.pct, 0)} of monthly cap`}</span><span class="meter-figs"><strong>${formatUSD(cat.spent)}</strong>${cat.pendingBills > 0 ? ` <span class="due-amt">+${formatWholeUSD(cat.pendingBills)}</span>` : ''} of ${formatWholeUSD(cat.limit)}</span></div><div class="meter-track"><div class="meter-fill ${statusClass}" style="width:${spentPct.toFixed(1)}%"></div>${duePct > 0 ? `<div class="meter-due ${cat.isProjectedOver ? 'is-proj-over' : ''}" style="width:${duePct.toFixed(1)}%" title="${escapeHtml(`${formatUSD(cat.pendingBills)} pending in unpaid bills`)}"></div>` : ''}</div><div class="budget-limit-edit"><label for="lim-${cat.id}" class="sheet-sub" style="margin-right:auto;">Monthly limit ($)</label><button type="button" class="btn btn-sm" data-step-cat="${cat.id}" data-step-delta="-25" aria-label="Decrease ${escapeHtml(cat.name)} limit by 25">-25</button><input type="number" id="lim-${cat.id}" min="0" step="10" value="${cat.limit}" data-limit-input="${cat.id}" aria-label="${escapeHtml(cat.name)} monthly limit"><button type="button" class="btn btn-sm" data-step-cat="${cat.id}" data-step-delta="25" aria-label="Increase ${escapeHtml(cat.name)} limit by 25">+25</button><button type="button" class="btn btn-sm btn-primary" data-save-limit="${cat.id}">Save</button></div>${catTxs.length ? `<div class="sheet-sub" style="border-top:1px solid var(--rule);padding-top:6px;">Recent: ${catTxs.map((t) => `${escapeHtml(t.payee)} (${formatShortDate(t.date)}, ${formatWholeUSD(t.amount)})`).join(' &middot; ')}</div>` : ''}</article>`;
  }).join('');

  container.innerHTML = `<div class="page-header"><div><p class="page-kicker">Alvarez-Kim Monthly Envelopes &middot; ${escapeHtml(state.household.location)}</p><h1 class="page-title">Elena &amp; Daniel&rsquo;s ${escapeHtml(formatMonthLabel(monthKey, true))} Budgets</h1></div><div class="page-actions">${monthIdx > 0 ? `<button type="button" class="btn" id="copy-prev-budgets">Copy ${escapeHtml(formatMonthLabel(MONTHS[monthIdx - 1]))} Limits</button>` : ''}<button type="button" class="btn btn-primary" id="budget-add-tx">+ Record Expense</button></div></div>
<section class="kpi-band">
  <article class="kpi-tile"><div class="kpi-head"><span class="kpi-label">Total Planned</span></div><div class="kpi-value">${formatWholeUSD(sum.totalBudget)}</div><div class="kpi-foot"><span>${formatPercent(sum.income > 0 ? sum.totalBudget / sum.income : 0, 0)} of ${formatWholeUSD(sum.income)} income</span></div></article>
  <article class="kpi-tile tone-rust"><div class="kpi-head"><span class="kpi-label">Actual Spent</span></div><div class="kpi-value">${formatUSD(sum.expenses)}</div><div class="kpi-foot"><span>${formatPercent(sum.totalBudget > 0 ? sum.expenses / sum.totalBudget : 0, 1)} used${sum.unpaidBills > 0 ? ` &middot; +${formatWholeUSD(sum.unpaidBills)} due` : ''}</span></div></article>
  <article class="kpi-tile tone-slate"><div class="kpi-head"><span class="kpi-label">Budget Remaining</span></div><div class="kpi-value">${formatUSD(sum.budgetRemaining)}</div><div class="kpi-foot"><span>${sum.unpaidBills > 0 ? `${formatWholeUSD(Math.max(0, sum.projectedBudgetRemaining))} left after due (${overCats.length} over${projOverCats.length ? `, ${projOverCats.length} proj` : ''})` : (overCats.length > 0 ? `${overCats.length} over limit` : 'Every category under cap')}</span></div></article>
  <article class="kpi-tile tone-amber"><div class="kpi-head"><span class="kpi-label">Planned Savings</span></div><div class="kpi-value">${formatWholeUSD(Math.max(0, unallocated))}</div><div class="kpi-foot"><span>Income minus envelopes</span></div></article>
</section>
<section class="ledger-grid split-7-5">
  <div class="sheet"><div class="sheet-head"><div><h2 class="sheet-title">Daily Spending Pace</h2><p class="sheet-sub">Cumulative spend through day ${paceData.maxDay} of ${paceData.daysInMonth} vs even monthly pace</p></div><span class="tag ${sum.expenses <= (sum.totalBudget * paceData.maxDay / paceData.daysInMonth) ? 'tag-sage' : 'tag-rust'}">${sum.expenses <= (sum.totalBudget * paceData.maxDay / paceData.daysInMonth) ? 'Under pace' : 'Front-loaded (mortgage)'}</span></div>${renderDailyPaceChart(paceData, sum.totalBudget)}</div>
  <div class="sheet"><div class="sheet-head"><div><h2 class="sheet-title">Envelope Mix by Group</h2><p class="sheet-sub">Fixed obligations (incl. unpaid bills) vs everyday &amp; flexible spending</p></div></div><div class="meter-list" style="margin-top:4px;">${groupRows}</div><div class="sheet-sub" style="margin-top:auto;padding-top:10px;border-top:1px solid var(--rule);">Zero-based target: <strong>${formatWholeUSD(sum.totalBudget)}</strong> planned expenses + <strong>${formatWholeUSD(Math.max(0, unallocated))}</strong> savings = <strong>${formatWholeUSD(sum.income)}</strong> income.</div></div>
</section>
<section class="budget-grid" aria-label="Editable category budgets">${cardsHtml}</section>`;

  bindBudgetsEvents(container, ctx);
}

export function bindBudgetsEvents(container, ctx) {
  const { state, monthKey } = ctx;
  container.querySelector('#budget-add-tx')?.addEventListener('click', () => ctx.openTransactionModal(null));
  container.querySelector('#copy-prev-budgets')?.addEventListener('click', () => {
    const idx = MONTHS.indexOf(monthKey);
    if (idx > 0) {
      for (const [catId, val] of Object.entries(getMonthBudgets(state, MONTHS[idx - 1]))) setBudgetLimit(state, monthKey, catId, val);
      ctx.notify(`Copied limits from ${formatMonthLabel(MONTHS[idx - 1])}`);
      ctx.rerender();
    }
  });
  container.querySelectorAll('[data-step-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const catId = btn.dataset.stepCat;
      const input = container.querySelector(`[data-limit-input="${catId}"]`);
      if (!input) return;
      const nextVal = Math.max(0, (Number(input.value) || 0) + Number(btn.dataset.stepDelta));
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
