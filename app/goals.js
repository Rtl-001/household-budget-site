import { CATEGORIES, MEMBERS, getCategoryBreakdown, getMonthSummary, roundCents } from './data.js';
import { addGoal, contributeToGoal, deleteGoal } from './store-ops.js';
import { escapeHtml, formatMonthLabel, formatPercent, formatUSD, formatWholeUSD } from './format.js';

export function evaluateAffordability(state, monthKey, amount, categoryId) {
  const cost = roundCents(Math.max(0, Number(amount) || 0));
  const summary = getMonthSummary(state, monthKey);
  const breakdown = getCategoryBreakdown(state, monthKey);
  const cat = breakdown.find((c) => c.id === categoryId) || breakdown[0];
  const catAfter = roundCents((cat ? cat.projectedRemaining : 0) - cost);
  const safeAfter = roundCents(summary.safeToSpend - cost);
  const dueNote = cat && cat.pendingBills > 0 ? ` (incl. ${formatWholeUSD(cat.pendingBills)} due)` : '';

  if (cost <= 0) {
    return { tone: 'neutral', status: 'Enter amount', detail: `${formatWholeUSD(summary.safeToSpend)} safe to spend after bills & goal plan`, catAfter, safeAfter, bufferAfter: safeAfter };
  }
  if (safeAfter < 0) {
    return { tone: 'over', status: 'Skip or defer', detail: `Exceeds Safe to Spend by ${formatUSD(Math.abs(safeAfter))} — would trim goal transfers`, catAfter, safeAfter, bufferAfter: safeAfter };
  }
  if (cat && catAfter < 0) {
    return { tone: 'warn', status: 'Cash OK · Over cap', detail: `${formatUSD(Math.abs(catAfter))} over ${cat.short} cap${dueNote} · ${formatWholeUSD(safeAfter)} safe to spend left`, catAfter, safeAfter, bufferAfter: safeAfter };
  }
  return { tone: 'good', status: 'Yes, affordable', detail: `${formatUSD(catAfter)} left in ${cat ? cat.short : 'budget'}${dueNote} · ${formatWholeUSD(safeAfter)} safe to spend left`, catAfter, safeAfter, bufferAfter: safeAfter };
}

export function calculateFairShareSplit(poolAmount) {
  const elenaIncome = MEMBERS.find((m) => m.id === 'Elena')?.monthlyNet || 5280;
  const danielIncome = MEMBERS.find((m) => m.id === 'Daniel')?.monthlyNet || 4140;
  const combinedNet = elenaIncome + danielIncome;
  const elenaShare = elenaIncome / combinedNet;
  const danielShare = danielIncome / combinedNet;
  return { elenaIncome, danielIncome, combinedNet, elenaShare, danielShare, elenaDue: poolAmount * elenaShare, danielDue: poolAmount * danielShare };
}

export function renderGoals(container, ctx) {
  const { state, monthKey } = ctx;
  const summary = getMonthSummary(state, monthKey);
  const totalSaved = state.goals.reduce((s, g) => s + g.saved, 0);
  const totalTarget = state.goals.reduce((s, g) => s + g.target, 0);
  const monthlyPlan = state.goals.reduce((s, g) => s + g.monthlyPlan, 0);
  const overallPct = totalTarget > 0 ? totalSaved / totalTarget : 0;
  const { elenaIncome, danielIncome, combinedNet, elenaShare, danielShare } = calculateFairShareSplit(sharedPoolAmount);
  const expenseCats = CATEGORIES.filter((c) => c.id !== 'income');
  const verdict = evaluateAffordability(state, monthKey, affordDraft.amount, affordDraft.category);

  const cardsHtml = state.goals.map((goal) => {
    const pct = goal.target > 0 ? Math.min(1, goal.saved / goal.target) : 0;
    const left = Math.max(0, goal.target - goal.saved);
    const monthsLeft = goal.monthlyPlan > 0 ? Math.ceil(left / goal.monthlyPlan) : 0;
    const ringC = 2 * Math.PI * 26;
    return `<article class="goal-card" style="border-left-color:${goal.accent};"><div class="goal-top"><div><h2 class="goal-name">${escapeHtml(goal.name)}</h2><p class="goal-purpose">${escapeHtml(goal.purpose)}</p></div><svg class="goal-ring" width="60" height="60" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" fill="none" stroke="#ebe4d6" stroke-width="6"/><circle cx="32" cy="32" r="26" fill="none" stroke="${goal.accent}" stroke-width="6" stroke-dasharray="${(pct * ringC).toFixed(1)} ${ringC.toFixed(1)}" transform="rotate(-90 32 32)"/><text x="32" y="36" text-anchor="middle" fill="#17231e" font-size="12.5" font-weight="700" font-family="var(--font-sans)">${Math.round(pct * 100)}%</text></svg></div><div class="meter-top"><span class="goal-amount-big">${formatWholeUSD(goal.saved)}</span><span class="meter-figs">of <strong>${formatWholeUSD(goal.target)}</strong> target</span></div><div class="meter-track"><div class="meter-fill" style="width:${Math.round(pct * 100)}%;background:${goal.accent};"></div></div><div class="sheet-sub">${left === 0 ? 'Goal fully funded!' : `${formatWholeUSD(left)} remaining &middot; ${formatWholeUSD(goal.monthlyPlan)}/mo plan (~${monthsLeft} mo &middot; target ${escapeHtml(formatMonthLabel(goal.targetDate))})`}</div><div class="goal-actions"><button type="button" class="btn btn-sm btn-primary" data-contrib-id="${goal.id}" data-contrib-amt="100">+$100</button><button type="button" class="btn btn-sm" data-contrib-id="${goal.id}" data-contrib-amt="250">+$250</button><button type="button" class="btn btn-sm" data-contrib-custom="${goal.id}">Custom Deposit</button><button type="button" class="btn btn-sm btn-danger" style="margin-left:auto;" data-del-goal="${goal.id}">Remove</button></div></article>`;
  }).join('');

  container.innerHTML = `<div class="page-header"><div><p class="page-kicker">Alvarez-Kim Reserve Funds &middot; Elena, Daniel, Maya &amp; Leo</p><h1 class="page-title">Family Savings Goals</h1></div><div class="page-actions"><button type="button" class="btn btn-primary btn-sm-mobile" id="add-goal-btn">+ New Savings Goal</button></div></div>
<section class="kpi-band goals-kpis">
  <article class="kpi-tile"><div class="kpi-head"><span class="kpi-label">Total Reserved</span></div><div class="kpi-value">${formatWholeUSD(totalSaved)}</div><div class="kpi-foot"><span>Across ${state.goals.length} active funds</span></div></article>
  <article class="kpi-tile tone-slate"><div class="kpi-head"><span class="kpi-label">Combined Target</span></div><div class="kpi-value">${formatWholeUSD(totalTarget)}</div><div class="kpi-foot"><span>${formatPercent(overallPct, 1)} funded overall</span></div></article>
  <article class="kpi-tile tone-amber"><div class="kpi-head"><span class="kpi-label">Monthly Transfer Plan</span></div><div class="kpi-value">${formatWholeUSD(monthlyPlan)}/mo</div><div class="kpi-foot"><span>${formatPercent(summary.income > 0 ? monthlyPlan / summary.income : 0, 1)} of monthly income</span></div></article>
  <article class="kpi-tile"><div class="kpi-head"><span class="kpi-label">Remaining to Target</span></div><div class="kpi-value">${formatWholeUSD(Math.max(0, totalTarget - totalSaved))}</div><div class="kpi-foot"><span>~${monthlyPlan > 0 ? Math.ceil(Math.max(0, totalTarget - totalSaved) / monthlyPlan) : 0} months at current plan</span></div></article>
</section>
<section class="goals-grid" aria-label="Savings goal funds">${cardsHtml}</section>
<section class="ledger-grid split-7-5" aria-label="Household planning calculators">
  <div class="sheet" aria-label="Proportional household contribution calculator">
    <div class="sheet-head"><div><h2 class="sheet-title">Fair-Share Joint Contribution Calculator</h2><p class="sheet-sub">Splits shared bills &amp; savings proportionally by Elena &amp; Daniel&rsquo;s monthly take-home pay</p></div><div class="pool-control"><label for="shared-pool-input" class="sheet-sub">Pool ($)</label><input id="shared-pool-input" type="number" min="500" max="15000" step="100" value="${sharedPoolAmount}"></div></div>
    <div class="split-grid">
      <div class="split-box"><h4>Elena (${formatPercent(elenaShare, 1)})</h4><div class="split-fig">${formatWholeUSD(sharedPoolAmount * elenaShare)}/mo</div><div class="sheet-sub">Net ${formatWholeUSD(elenaIncome)} &middot; Keeps ${formatWholeUSD(Math.max(0, elenaIncome - sharedPoolAmount * elenaShare))}</div></div>
      <div class="split-box"><h4>Daniel (${formatPercent(danielShare, 1)})</h4><div class="split-fig">${formatWholeUSD(sharedPoolAmount * danielShare)}/mo</div><div class="sheet-sub">Net ${formatWholeUSD(danielIncome)} &middot; Keeps ${formatWholeUSD(Math.max(0, danielIncome - sharedPoolAmount * danielShare))}</div></div>
      <div class="split-box"><h4>Joint Pool</h4><div class="split-fig">${formatWholeUSD(sharedPoolAmount)}/mo</div><div class="sheet-sub">${formatPercent(sharedPoolAmount / combinedNet, 0)} of ${formatWholeUSD(combinedNet)} net</div></div>
    </div>
  </div>
  <div class="sheet afford-panel" aria-label="Can we afford this purchase planner">
    <div class="sheet-head"><div><h2 class="sheet-title">Can We Afford It? Planner</h2><p class="sheet-sub">Checks Safe to Spend (${formatWholeUSD(summary.safeToSpend)}) and envelope cap incl. pending bills</p></div></div>
    <div class="afford-form"><label class="afford-money" aria-label="Planned purchase amount"><span>$</span><input type="number" id="afford-amount" min="0" max="25000" step="5" value="${affordDraft.amount}"></label><select id="afford-category" aria-label="Planned purchase category">${expenseCats.map((c) => `<option value="${c.id}" ${affordDraft.category === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}</select><button type="button" class="btn btn-sm btn-primary" id="afford-log-btn">Log &rsaquo;</button></div>
    <div class="afford-verdict tone-${verdict.tone}" id="afford-verdict"><strong>${escapeHtml(verdict.status)}</strong><span>${escapeHtml(verdict.detail)}</span></div>
  </div>
</section>`;

  bindGoalsEvents(container, ctx);
}

export function openAddGoalModal(ctx) {
  ctx.openModal('New Household Savings Goal', `<form id="goal-form"><div class="form-grid"><div class="form-field full"><label for="gf-name">Goal Name</label><input id="gf-name" name="name" type="text" required placeholder="e.g., Heat Pump Upgrade"></div><div class="form-field full"><label for="gf-purpose">Purpose</label><input id="gf-purpose" name="purpose" type="text" placeholder="Why this fund matters"></div><div class="form-field"><label for="gf-saved">Starting Balance ($)</label><input id="gf-saved" name="saved" type="number" min="0" step="50" value="500" required></div><div class="form-field"><label for="gf-target">Target Amount ($)</label><input id="gf-target" name="target" type="number" min="100" step="100" value="4000" required></div><div class="form-field"><label for="gf-plan">Monthly Contribution ($)</label><input id="gf-plan" name="monthlyPlan" type="number" min="25" step="25" value="200" required></div><div class="form-field"><label for="gf-date">Target Month</label><input id="gf-date" name="targetDate" type="month" value="2027-12" required></div></div><div class="form-actions"><button type="button" class="btn" data-close-modal="1">Cancel</button><button type="submit" class="btn btn-primary">Create Goal</button></div></form>`, (body) => {
    body.querySelector('#goal-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      addGoal(ctx.state, {
        name: String(fd.get('name') || ''),
        purpose: String(fd.get('purpose') || ''),
        saved: Number(fd.get('saved')),
        target: Number(fd.get('target')),
        monthlyPlan: Number(fd.get('monthlyPlan')),
        targetDate: String(fd.get('targetDate') || '2027-12'),
      });
      ctx.closeModal();
      ctx.notify('Created new household savings goal');
      ctx.rerender();
    });
  });
}

export function bindGoalsEvents(container, ctx) {
  container.querySelector('#add-goal-btn')?.addEventListener('click', () => openAddGoalModal(ctx));
  container.querySelectorAll('[data-contrib-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const amt = Number(btn.dataset.contribAmt);
      const goal = contributeToGoal(ctx.state, btn.dataset.contribId, amt);
      if (goal) { ctx.notify(`Added ${formatWholeUSD(amt)} to ${goal.name}`); ctx.rerender(); }
    });
  });
  container.querySelectorAll('[data-contrib-custom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const goal = ctx.state.goals.find((g) => g.id === btn.dataset.contribCustom);
      if (!goal) return;
      ctx.openModal(`Deposit to ${goal.name}`, `<form id="custom-deposit-form"><div class="form-field"><label for="dep-amt">Transfer Amount (USD)</label><input id="dep-amt" name="amount" type="number" step="10" min="10" value="${goal.monthlyPlan}" required></div><div class="form-actions"><button type="button" class="btn" data-close-modal="1">Cancel</button><button type="submit" class="btn btn-primary">Record Deposit</button></div></form>`, (body) => {
        body.querySelector('#custom-deposit-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const amt = Number(new FormData(e.target).get('amount'));
          contributeToGoal(ctx.state, goal.id, amt);
          ctx.closeModal();
          ctx.notify(`Deposited ${formatWholeUSD(amt)} into ${goal.name}`);
          ctx.rerender();
        });
      });
    });
  });
  container.querySelectorAll('[data-del-goal]').forEach((btn) => {
    btn.addEventListener('click', () => { deleteGoal(ctx.state, btn.dataset.delGoal); ctx.notify('Removed savings goal'); ctx.rerender(); });
  });
  container.querySelector('#shared-pool-input')?.addEventListener('change', (e) => {
    sharedPoolAmount = Math.max(500, Number(e.target.value) || 5400);
    ctx.rerender();
  });

  const refreshAffordability = () => {
    const verdict = evaluateAffordability(ctx.state, ctx.monthKey, affordDraft.amount, affordDraft.category);
    const box = container.querySelector('#afford-verdict');
    if (box) {
      box.className = `afford-verdict tone-${verdict.tone}`;
      box.innerHTML = `<strong>${escapeHtml(verdict.status)}</strong><span>${escapeHtml(verdict.detail)}</span>`;
    }
  };
  container.querySelector('#afford-amount')?.addEventListener('input', (e) => { affordDraft.amount = Number(e.target.value) || 0; refreshAffordability(); });
  container.querySelector('#afford-category')?.addEventListener('change', (e) => { affordDraft.category = e.target.value; refreshAffordability(); });
  container.querySelector('#afford-log-btn')?.addEventListener('click', () => {
    ctx.openTransactionModal(null, { type: 'expense', amount: affordDraft.amount > 0 ? affordDraft.amount : '', category: affordDraft.category });
  });
}

let sharedPoolAmount = 5400;
const affordDraft = { amount: 45, category: 'home' };
