import { DEFAULT_MONTH, TODAY_DAY, createSeedState, getMonthBudgets, getMonthTransactions, roundCents, saveStore } from './data.js';

export function resetStore() {
  const fresh = createSeedState();
  saveStore(fresh);
  return fresh;
}

export function getDailyCumulativeSpend(state, monthKey) {
  const txs = getMonthTransactions(state, monthKey).filter((t) => t.type === 'expense');
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const maxDay = monthKey === DEFAULT_MONTH ? TODAY_DAY : daysInMonth;
  const daily = new Array(daysInMonth + 1).fill(0);
  for (const row of txs) {
    const day = Number(row.date.slice(8, 10));
    if (day >= 1 && day <= daysInMonth) daily[day] = roundCents(daily[day] + row.amount);
  }
  const points = [];
  let running = 0;
  for (let d = 1; d <= maxDay; d++) {
    running = roundCents(running + daily[d]);
    points.push({ day: d, daily: daily[d], cumulative: running });
  }
  return { points, daysInMonth, maxDay };
}

export function addTransaction(state, input) {
  const row = {
    id: `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    date: input.date,
    payee: input.payee.trim(),
    category: input.type === 'income' ? 'income' : input.category,
    type: input.type,
    amount: Math.max(0.01, roundCents(input.amount)),
    member: input.member || 'Joint',
    note: (input.note || '').trim(),
  };
  state.transactions.push(row);
  saveStore(state);
  return row;
}

export function updateTransaction(state, id, patch) {
  const idx = state.transactions.findIndex((t) => t.id === id);
  if (idx === -1) return null;
  const cur = state.transactions[idx];
  const nextType = patch.type || cur.type;
  state.transactions[idx] = {
    ...cur,
    ...patch,
    payee: (patch.payee ?? cur.payee).trim(),
    category: nextType === 'income' ? 'income' : (patch.category || cur.category),
    amount: Math.max(0.01, roundCents(patch.amount ?? cur.amount)),
    note: (patch.note ?? cur.note).trim(),
  };
  saveStore(state);
  return state.transactions[idx];
}

export function deleteTransaction(state, id) {
  state.transactions = state.transactions.filter((t) => t.id !== id);
  saveStore(state);
}

export function setBudgetLimit(state, monthKey, categoryId, limit) {
  if (!state.budgets[monthKey]) {
    state.budgets[monthKey] = { ...getMonthBudgets(state, DEFAULT_MONTH) };
  }
  state.budgets[monthKey][categoryId] = Math.max(0, Math.round(Number(limit) || 0));
  saveStore(state);
}

export function addBill(state, input) {
  const bill = {
    id: `b-${Date.now().toString(36)}`,
    name: input.name.trim(),
    category: input.category || 'utilities',
    amount: Math.max(1, roundCents(input.amount)),
    dueDay: Math.min(31, Math.max(1, Number(input.dueDay) || 15)),
    autopay: Boolean(input.autopay),
    account: (input.account || 'Joint Checking').trim(),
    paidMonths: [],
  };
  state.bills.push(bill);
  saveStore(state);
  return bill;
}

export function deleteBill(state, billId) {
  state.bills = state.bills.filter((b) => b.id !== billId);
  saveStore(state);
}

export function contributeToGoal(state, goalId, amount) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return null;
  goal.saved = Math.max(0, roundCents(goal.saved + Number(amount)));
  saveStore(state);
  return goal;
}

export function addGoal(state, input) {
  const accents = ['#1e5643', '#2d556b', '#a86f14', '#b54523', '#5b5678'];
  const goal = {
    id: `g-${Date.now().toString(36)}`,
    name: input.name.trim(),
    purpose: (input.purpose || 'Household savings target').trim(),
    saved: Math.max(0, roundCents(input.saved)),
    target: Math.max(50, roundCents(input.target) || 1000),
    monthlyPlan: Math.max(25, roundCents(input.monthlyPlan) || 150),
    targetDate: input.targetDate || '2027-12',
    accent: accents[state.goals.length % accents.length],
  };
  state.goals.push(goal);
  saveStore(state);
  return goal;
}

export function deleteGoal(state, goalId) {
  state.goals = state.goals.filter((g) => g.id !== goalId);
  saveStore(state);
}
