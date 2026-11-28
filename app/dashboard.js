import {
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
import { renderCashflowChart, renderSparkline } from './charts.js';
import {
  escapeHtml,
  formatCompactUSD,
  formatMonthLabel,
  formatPercent,
  formatShortDate,
  formatSignedUSD,
  formatUSD,
  formatWholeUSD,
} from './format.js';

export function renderDashboard(container, ctx) {
  const { state, monthKey } = ctx;
  const sum = getMonthSummary(state, monthKey);
  const bal = getHouseholdBalances(state, monthKey);
  const alloc = getEveryDollarAllocation(state, monthKey);
  const series = getSixMonthSeries(state);
  const breakdown = getCategoryBreakdown(state, monthKey);
  const catMap = getCategoryMap();
  const prev = MONTHS.indexOf(monthKey) > 0 ? getMonthSummary(state, MONTHS[MONTHS.indexOf(monthKey) - 1]) : null;
  const shortMonth = formatMonthLabel(monthKey).split(' ')[0];

  const spendDelta = prev ? sum.expenses - prev.expenses : 0;
  const avgSpend = series.reduce((s, m) => s + m.expenses, 0) / series.length;
  const totalGoalTarget = state.goals.reduce((s, g) => s + g.target, 0);
  const paidBills = state.bills.filter((b) => b.paidMonths.includes(monthKey));
  const paidTotal = paidBills.reduce((s, b) => s + b.amount, 0);
  const unpaidCount = state.bills.length - paidBills.length;

  const upcomingBills = [...state.bills]
    .sort((a, b) => (a.paidMonths.includes(monthKey) ? 1 : 0) - (b.paidMonths.includes(monthKey) ? 1 : 0) || a.dueDay - b.dueDay)
    .slice(0, 3);
  const recentTxs = getMonthTransactions(state, monthKey).slice(0, 4);

  const postedOver = breakdown.filter((c) => c.isPostedOver);
  const projOver = breakdown.filter((c) => c.isProjectedOver);

  // Preview slot protection: pin over-cap, projected-over, or pending-bill categories into the 6 rows
  const priority = breakdown.filter((c) => c.isPostedOver || c.isProjectedOver || c.pendingBills > 0);
  const rest = breakdown.filter((c) => !c.isPostedOver && !c.isProjectedOver && !c.pendingBills);
  const shownCats = [...priority, ...rest].slice(0, 6).sort((a, b) => b.spent - a.spent);
  const shownIds = new Set(shownCats.map((c) => c.id));
  const hiddenCats = breakdown.filter((c) => !shownIds.has(c.id));

  const envSub = sum.unpaidBills > 0
    ? `<strong>${formatWholeUSD(sum.expenses)}</strong> spent + <strong>${formatWholeUSD(sum.unpaidBills)}</strong> due of ${formatWholeUSD(sum.totalBudget)} &middot; ${sum.projectedBudgetRemaining >= 0 ? `<strong>${formatWholeUSD(sum.projectedBudgetRemaining)}</strong> left` : `<strong class="is-over">${formatWholeUSD(Math.abs(sum.projectedBudgetRemaining))} over</strong>`}`
    : `<strong>${formatWholeUSD(sum.expenses)}</strong> of ${formatWholeUSD(sum.totalBudget)} planned &middot; ${sum.budgetRemaining >= 0 ? `<strong>${formatWholeUSD(sum.budgetRemaining)}</strong> under` : `<strong class="is-over">${formatWholeUSD(Math.abs(sum.budgetRemaining))} over</strong>`}${postedOver.length ? ` &middot; ${postedOver.length} over cap` : ''}`;

  const tags = [];
  if (postedOver.length === 1) tags.push(`<span class="tag tag-rust">${escapeHtml(postedOver[0].short)} +${formatWholeUSD(Math.abs(postedOver[0].remaining))} over</span>`);
  else if (postedOver.length > 1) tags.push(`<span class="tag tag-rust">${postedOver.length} over cap</span>`);
  if (projOver.length === 1) tags.push(`<span class="tag tag-proj">${escapeHtml(projOver[0].short)} +${formatWholeUSD(Math.abs(projOver[0].projectedRemaining))} due</span>`);
  else if (projOver.length > 1) tags.push(`<span class="tag tag-proj">${projOver.length} proj over</span>`);
  if (!tags.length) tags.push('<span class="tag tag-sage">All envelopes on pace</span>');

  const opening = state.household.checkingOpening ?? 3856;
  const kpis = [
    kpiTile('', 'Household Cash', renderSparkline(series.map((s) => opening + s.net + bal.reservesTotal), '#1e5643'), formatHeroUSD(bal.totalBalance), '', `Checking ${formatWholeUSD(bal.checkingBalance)} &middot; ${formatCompactUSD(bal.reservesTotal)} goals`, 'good', `${state.goals.length} funds`),
    kpiTile('tone-amber', `${escapeHtml(shortMonth)} Net Surplus`, renderSparkline(series.map((s) => s.net), '#1e5643'), formatHeroUSD(sum.net, true), sum.net >= 0 ? 'is-positive' : 'is-negative', `${formatWholeUSD(sum.income)} in &minus; ${formatWholeUSD(sum.expenses)} out`, sum.savingsRate >= state.household.targetSavingsRate ? 'good' : 'warn', `${formatPercent(sum.savingsRate, 1)} saved`),
    kpiTile('tone-slate', 'Safe to Spend', renderSparkline(series.map((s) => s.safeToSpend), '#2d556b'), formatHeroUSD(sum.safeToSpend), '', sum.unpaidBills > 0 ? `After ${formatWholeUSD(sum.unpaidBills)} bills + ${formatWholeUSD(sum.goalTransfers)} goal plan` : `After ${formatWholeUSD(sum.goalTransfers)} goal plan`, 'neutral', bal.daysLeft > 0 ? `${bal.daysLeft}d left` : 'Closed'),
    kpiTile('tone-rust', `Spent in ${escapeHtml(shortMonth)}`, renderSparkline(series.map((s) => s.expenses), '#b54523'), formatHeroUSD(sum.expenses), '', `${formatPercent(sum.totalBudget > 0 ? sum.expenses / sum.totalBudget : 0, 0)} of ${formatWholeUSD(sum.totalBudget)} plan`, spendDelta <= 0 ? 'good' : 'warn', prev ? `${spendDelta >= 0 ? '+' : ''}${formatWholeUSD(spendDelta)} vs prev` : 'Baseline'),
  ].join('');

  const allocParts = [
    ['Spent', alloc.spent, alloc.pcts.spent, '#b54523'],
    ...(alloc.billsDue > 0 ? [['Bills Due', alloc.billsDue, alloc.pcts.billsDue, '#b57a1d']] : []),
    ['Goals Plan', alloc.goalTransfers, alloc.pcts.goalTransfers, '#2d556b'],
    ['Safe to Spend', alloc.safeToSpend, alloc.pcts.safeToSpend, '#1e5643'],
  ];

  const chartMarkup = activeChartMode === 'donut' && cachedDonutChart
    ? cachedDonutChart(breakdown, sum.expenses)
    : renderCashflowChart(series, monthKey);

  const envelopeRows = shownCats.map((c) => {
    const spentPct = Math.min(100, c.pct * 100);
    const duePct = c.pendingBills > 0 && c.limit > 0 ? Math.min(Math.max(0, 100 - spentPct), (c.pendingBills / c.limit) * 100) : 0;
    const fillCls = c.isPostedOver ? 'over' : c.status === 'warn' ? 'warn' : '';
    return `<div class="meter-row"><div class="meter-top"><span class="meter-name"><span class="cat-dot" style="background:${c.color}"></span>${escapeHtml(c.name)}</span><span class="meter-figs"><strong>${formatWholeUSD(c.spent)}</strong>${c.pendingBills > 0 ? ` <span class="due-amt">+${formatWholeUSD(c.pendingBills)}</span>` : ''} / ${formatWholeUSD(c.limit)}${c.isPostedOver ? `<span class="over-badge">${formatWholeUSD(Math.abs(c.remaining))} over</span>` : ''}${c.isProjectedOver ? `<span class="proj-badge">${formatWholeUSD(Math.abs(c.projectedRemaining))} proj</span>` : ''}</span></div><div class="meter-track"><div class="meter-fill ${fillCls}" style="width:${spentPct.toFixed(1)}%"></div>${duePct > 0 ? `<div class="meter-due ${c.isProjectedOver ? 'is-proj-over' : ''}" style="width:${duePct.toFixed(1)}%" title="${escapeHtml(`${formatUSD(c.pendingBills)} pending in unpaid bills`)}"></div>` : ''}</div></div>`;
  }).join('');

  const billRows = upcomingBills.map((b) => {
    const paid = b.paidMonths.includes(monthKey);
    const away = b.dueDay - TODAY_DAY;
    const soon = !paid && monthKey === DEFAULT_MONTH && away >= 0 && away <= 4;
    const badge = away === 0 ? 'Due today' : away === 1 ? 'Tomorrow' : `In ${away} days`;
    const catShort = catMap[b.category]?.short || b.category;
    return `<div class="bill-row ${paid ? 'is-paid' : ''}"><button type="button" class="bill-check ${paid ? 'is-paid' : ''}" data-toggle-bill="${b.id}" aria-pressed="${paid}" aria-label="Mark ${escapeHtml(b.name)} ${paid ? 'unpaid' : 'paid'}">${paid ? '&#10003;' : ''}</button><div class="bill-info"><div class="bill-name"><span>${escapeHtml(b.name)}</span>${b.autopay ? '<span class="tag tag-sage">Autopay</span>' : ''}${soon ? `<span class="tag tag-rust">${badge}</span>` : ''}</div><div class="bill-meta">Due ${escapeHtml(shortMonth)} ${b.dueDay} &middot; ${escapeHtml(b.account)} &middot; ${escapeHtml(catShort)}</div></div><div class="bill-amount">${formatUSD(b.amount)}</div></div>`;
  }).join('');

  const activityRows = recentTxs.map((tx) => {
    const cat = catMap[tx.category] || { name: tx.category, short: tx.category, color: '#65716b' };
    const inc = tx.type === 'income';
    return `<tr class="is-clickable" data-edit-tx="${tx.id}"><td>${formatShortDate(tx.date)}</td><td><span class="payee-main">${escapeHtml(tx.payee)}</span><span class="payee-note">${escapeHtml(tx.note)}</span></td><td class="hide-sm"><span class="tag"><span class="cat-dot" style="background:${cat.color}"></span>${escapeHtml(cat.short || cat.name)}</span></td><td class="hide-sm"><span class="member-pill">${escapeHtml(tx.member)}</span></td><td class="num ${inc ? 'amt-income' : 'amt-expense'}">${inc ? formatSignedUSD(tx.amount) : `-${formatUSD(tx.amount)}`}</td></tr>`;
  }).join('');

  container.innerHTML = `<div class="page-header"><div><p class="page-kicker">Alvarez-Kim Family Book &middot; ${escapeHtml(state.household.membersLine || 'Elena & Daniel')} &middot; ${escapeHtml(state.household.location)}${monthKey === DEFAULT_MONTH ? ' &middot; Nov 26' : ''}</p><h1 class="page-title">Elena &amp; Daniel&rsquo;s ${escapeHtml(formatMonthLabel(monthKey, true))} Ledger</h1></div><div class="page-actions"><span class="tag tag-sage">${sum.txCount} entries &middot; ${formatWholeUSD(sum.income)} in</span>${tags.join('')}<a class="btn btn-sm hide-sm" href="#/reports">Monthly Statement &rsaquo;</a></div></div>
<section class="kpi-band" aria-label="Monthly household totals">${kpis}</section>
<section class="allocation-strip" aria-label="Every dollar accounted allocation"><div class="alloc-head"><span class="alloc-title">Every Dollar Accounted &middot; ${formatUSD(alloc.income)}</span><div class="alloc-legend">${allocParts.map(([lbl, amt, , col]) => `<span><i class="alloc-dot" style="background:${col}"></i>${lbl} <strong>${formatWholeUSD(amt)}</strong></span>`).join('')}</div></div><div class="alloc-bar" role="img" aria-label="Income allocated across spent, upcoming bills, goal transfers, and safe to spend">${allocParts.map(([, , pct, col]) => `<span style="width:${pct.toFixed(1)}%;background:${col}"></span>`).join('')}</div></section>
<section class="ledger-grid split-7-5"><div class="sheet"><div class="sheet-head"><div><h2 class="sheet-title">${activeChartMode === 'donut' ? `${escapeHtml(formatMonthLabel(monthKey))} Expense Mix` : '6-Month Family Cashflow & Surplus'}</h2><p class="sheet-sub">${activeChartMode === 'donut' ? 'Share of Alvarez-Kim monthly expenses' : 'Jun&ndash;Nov 2026 (USD)'}</p></div><div class="seg-group" role="tablist" aria-label="Chart view"><button type="button" class="seg-btn ${activeChartMode === 'cashflow' ? 'is-active' : ''}" data-chart-mode="cashflow">Cashflow</button><button type="button" class="seg-btn ${activeChartMode === 'donut' ? 'is-active' : ''}" data-chart-mode="donut">Categories</button></div></div>${chartMarkup}</div><div class="sheet"><div class="sheet-head"><div><h2 class="sheet-title">${escapeHtml(shortMonth)} Budget Envelopes</h2><p class="sheet-sub sheet-summary">${envSub}</p></div><a class="btn-link" href="#/budgets">Edit Limits &rsaquo;</a></div><div class="meter-list">${envelopeRows}</div>${hiddenCats.length ? `<div class="meter-foot">+${hiddenCats.length} under cap: ${hiddenCats.map((c) => `${escapeHtml(c.short)} ${formatWholeUSD(c.spent)}/${formatWholeUSD(c.limit)}`).join(' &middot; ')}</div>` : ''}</div></section>
<section class="ledger-grid split-5-7"><div class="sheet"><div class="sheet-head"><div><h2 class="sheet-title">Upcoming Bills</h2><p class="sheet-sub">${unpaidCount > 0 ? `${unpaidCount} due (${formatUSD(sum.unpaidBills)}) &middot; ${paidBills.length} paid (${formatWholeUSD(paidTotal)})` : `All ${state.bills.length} bills settled (${formatWholeUSD(paidTotal)})`}</p></div><a class="btn-link" href="#/bills">All ${state.bills.length} Bills &rsaquo;</a></div><div class="bill-list">${billRows}</div></div><div class="sheet"><div class="sheet-head"><div><h2 class="sheet-title">Recent Family Activity</h2><p class="sheet-sub">Latest entries through ${monthKey === DEFAULT_MONTH ? 'Nov 26' : escapeHtml(formatMonthLabel(monthKey))} &middot; click any row to edit</p></div><a class="btn-link" href="#/transactions">Full Ledger (${sum.txCount}) &rsaquo;</a></div><div class="table-wrap"><table class="ledger-table is-compact"><thead><tr><th>Date</th><th>Merchant &amp; Family Note</th><th class="hide-sm">Category</th><th class="hide-sm">By</th><th class="num">Amount</th></tr></thead><tbody>${activityRows}</tbody></table></div></div></section>
<section class="household-strip" aria-label="Savings and member summary"><div class="household-strip-col"><div><strong>Alvarez-Kim Reserve Funds</strong><div class="sheet-sub">${formatWholeUSD(bal.reservesTotal)} of ${formatWholeUSD(totalGoalTarget)} across ${state.goals.length} family goals</div></div><a class="btn btn-sm" href="#/goals">${formatPercent(totalGoalTarget > 0 ? bal.reservesTotal / totalGoalTarget : 0, 0)} &rsaquo;</a></div><div class="household-strip-col"><div><strong>Spending by Household Member</strong><div class="sheet-sub">Joint ${formatWholeUSD(sum.byMember.Joint || 0)} &middot; Elena ${formatWholeUSD(sum.byMember.Elena || 0)} &middot; Daniel ${formatWholeUSD(sum.byMember.Daniel || 0)}</div></div></div><div class="household-strip-col"><div><strong>Emergency Cushion Runway</strong><div class="sheet-sub">${(state.goals[0] ? (state.goals[0].saved / Math.max(1, avgSpend)).toFixed(1) : '0.0')} months of 6-mo avg spend</div></div><button type="button" class="btn btn-sm btn-primary" data-open-add="1">+ Log Spend</button></div></section>`;

  bindDashboardEvents(container, ctx);
}

export function bindDashboardEvents(container, ctx) {
  container.querySelectorAll('[data-chart-mode]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mode = btn.dataset.chartMode;
      if (mode === 'donut' && !cachedDonutChart) {
        const mod = await import('./charts-extra.js');
        cachedDonutChart = mod.renderCategoryDonutChart;
      }
      activeChartMode = mode;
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
    row.addEventListener('click', () => ctx.openTransactionModal(row.dataset.editTx));
  });

  container.querySelector('[data-open-add]')?.addEventListener('click', () => ctx.openTransactionModal(null));
}

let activeChartMode = 'cashflow';
let cachedDonutChart = null;

function kpiTile(tone, label, spark, valHtml, valCls, sub, deltaCls, deltaText) {
  return `<article class="kpi-tile ${tone}"><div class="kpi-head"><span class="kpi-label">${label}</span>${spark}</div><div class="kpi-value ${valCls}">${valHtml}</div><div class="kpi-foot"><span>${sub}</span><span class="kpi-delta ${deltaCls}">${deltaText}</span></div></article>`;
}

function formatHeroUSD(amount, signed = false) {
  const formatted = signed ? formatSignedUSD(amount, 2) : formatUSD(amount, 2);
  const dot = formatted.lastIndexOf('.');
  return dot < 0 ? formatted : `${formatted.slice(0, dot)}<span class="cents">${formatted.slice(dot)}</span>`;
}
