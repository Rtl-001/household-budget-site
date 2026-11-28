export function getEveryDollarAllocation(state, monthKey) {
  const s = getMonthSummary(state, monthKey);
  const { income, expenses: spent, unpaidBills: billsDue, goalTransfers, plannedGoals, safeToSpend } = s;
  const accounted = roundCents(spent + billsDue + goalTransfers + safeToSpend);
  const denom = Math.max(1, income, accounted);
  return {
    income,
    spent,
    billsDue,
    goalTransfers,
    plannedGoals,
    safeToSpend,
    freeBuffer: safeToSpend,
    accounted,
    shortfall: roundCents(Math.max(0, spent + billsDue - income)),
    pcts: {
      spent: (spent / denom) * 100,
      billsDue: (billsDue / denom) * 100,
      goalTransfers: (goalTransfers / denom) * 100,
      safeToSpend: (safeToSpend / denom) * 100,
    },
  };
}

export function getHouseholdBalances(state, monthKey) {
  const s = getMonthSummary(state, monthKey);
  const opening = state.household?.checkingOpening ?? 3856;
  const reservesTotal = roundCents(state.goals.reduce((acc, g) => acc + g.saved, 0));
  const checkingBalance = roundCents(Math.max(0, opening + s.net));
  const totalBalance = roundCents(checkingBalance + reservesTotal);
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const daysLeft = monthKey === DEFAULT_MONTH ? Math.max(1, daysInMonth - TODAY_DAY) : 0;
  return { checkingBalance, reservesTotal, totalBalance, daysLeft, daysInMonth };
}

export function getMonthSummary(state, monthKey) {
  const txs = getMonthTransactions(state, monthKey);
  const budgets = getMonthBudgets(state, monthKey);
  let income = 0;
  let expenses = 0;
  const byCategory = {};
  const byMember = { Joint: 0, Elena: 0, Daniel: 0 };

  for (const cat of CATEGORIES) {
    if (cat.id !== 'income') byCategory[cat.id] = 0;
  }
  for (const row of txs) {
    if (row.type === 'income') {
      income = roundCents(income + row.amount);
    } else {
      expenses = roundCents(expenses + row.amount);
      byCategory[row.category] = roundCents((byCategory[row.category] || 0) + row.amount);
      byMember[row.member] = roundCents((byMember[row.member] || 0) + row.amount);
    }
  }

  const totalBudget = roundCents(Object.values(budgets).reduce((acc, v) => acc + v, 0));
  const net = roundCents(income - expenses);
  const savingsRate = income > 0 ? net / income : 0;
  const unpaidBills = roundCents(
    state.bills.filter((b) => !b.paidMonths.includes(monthKey)).reduce((acc, b) => acc + b.amount, 0)
  );
  const plannedGoals = roundCents(state.goals.reduce((acc, g) => acc + g.monthlyPlan, 0));
  const availableAfterBills = roundCents(Math.max(0, net - unpaidBills));
  const goalTransfers = roundCents(Math.min(plannedGoals, availableAfterBills));
  const safeToSpend = roundCents(Math.max(0, availableAfterBills - goalTransfers));
  const projectedExpenses = roundCents(expenses + unpaidBills);

  return {
    monthKey,
    income,
    expenses,
    net,
    savingsRate,
    totalBudget,
    budgetRemaining: roundCents(totalBudget - expenses),
    unpaidBills,
    projectedExpenses,
    projectedBudgetRemaining: roundCents(totalBudget - projectedExpenses),
    plannedGoals,
    goalTransfers,
    safeToSpend,
    byCategory,
    byMember,
    txCount: txs.length,
  };
}

export function getCategoryBreakdown(state, monthKey) {
  const summary = getMonthSummary(state, monthKey);
  const budgets = getMonthBudgets(state, monthKey);
  const pendingByCat = {};

  for (const b of state.bills) {
    if (!b.paidMonths.includes(monthKey)) {
      pendingByCat[b.category] = roundCents((pendingByCat[b.category] || 0) + b.amount);
    }
  }

  return CATEGORIES
    .filter((c) => c.id !== 'income')
    .map((cat) => {
      const spent = roundCents(summary.byCategory[cat.id] || 0);
      const pendingBills = roundCents(pendingByCat[cat.id] || 0);
      const projected = roundCents(spent + pendingBills);
      const limit = budgets[cat.id] || 0;
      const remaining = roundCents(limit - spent);
      const projectedRemaining = roundCents(limit - projected);
      const pct = limit > 0 ? spent / limit : 0;
      const projectedPct = limit > 0 ? projected / limit : 0;
      const isPostedOver = limit > 0 && spent > limit;
      const isProjectedOver = !isPostedOver && limit > 0 && projected > limit;
      const status = isPostedOver ? 'over' : isProjectedOver ? 'proj-over' : (cat.group !== 'Fixed' && pct >= 0.9) ? 'warn' : 'ok';
      return {
        ...cat,
        spent,
        pendingBills,
        projected,
        limit,
        remaining,
        projectedRemaining,
        pct,
        projectedPct,
        isPostedOver,
        isProjectedOver,
        status,
        share: summary.expenses > 0 ? spent / summary.expenses : 0,
      };
    })
    .sort((a, b) => b.spent - a.spent);
}

export function getCategoryMap() {
  return Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
}

export function getMonthTransactions(state, monthKey) {
  return state.transactions
    .filter((row) => row.date.startsWith(monthKey))
    .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.id.localeCompare(a.id)));
}

export function getMonthBudgets(state, monthKey) {
  return state.budgets[monthKey] || state.budgets[DEFAULT_MONTH];
}

export function getSixMonthSeries(state) {
  return MONTHS.map((monthKey) => getMonthSummary(state, monthKey));
}

export function roundCents(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

const STORAGE_KEY = 'hearthbook_alvarez_kim_v2';
export const MONTHS = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
export const DEFAULT_MONTH = '2026-11';
export const TODAY_DAY = 26;

export const MEMBERS = [
  { id: 'Joint', label: 'Joint', role: 'Shared checking', incomeShare: 0 },
  { id: 'Elena', label: 'Elena', role: 'Civil Engineer', monthlyNet: 5280 },
  { id: 'Daniel', label: 'Daniel', role: 'Pediatric PT', monthlyNet: 4140 },
];

export const CATEGORIES = [
  { id: 'housing', name: 'Housing & Mortgage', short: 'Housing', color: '#1b493b', group: 'Fixed' },
  { id: 'groceries', name: 'Groceries & Market', short: 'Groceries', color: '#2e6f56', group: 'Everyday' },
  { id: 'childcare', name: 'Childcare & School', short: 'Childcare', color: '#335c72', group: 'Fixed' },
  { id: 'utilities', name: 'Utilities & Internet', short: 'Utilities', color: '#6b7d4c', group: 'Fixed' },
  { id: 'dining', name: 'Dining & Coffee', short: 'Dining', color: '#b84a27', group: 'Flexible' },
  { id: 'transport', name: 'Transit & Auto', short: 'Transit', color: '#b57a1d', group: 'Everyday' },
  { id: 'health', name: 'Health & Vet', short: 'Health', color: '#7c4d5b', group: 'Everyday' },
  { id: 'home', name: 'Home, Kids & Fun', short: 'Home & Kids', color: '#5b5678', group: 'Flexible' },
  { id: 'income', name: 'Household Income', short: 'Income', color: '#1e5643', group: 'Income' },
];

const bud = (housing, groceries, childcare, utilities, dining, transport, health, home) => (
  { housing, groceries, childcare, utilities, dining, transport, health, home }
);
const txRows = (ym, rows) => rows.map(([id, d, payee, category, amount, member, note]) => (
  { id: `t-${id}`, date: `${ym}-${d}`, payee, category, type: category === 'income' ? 'income' : 'expense', amount, member, note }
));
const billRow = (id, name, category, amount, dueDay, autopay, account, paidNov) => (
  { id, name, category, amount, dueDay, autopay, account, paidMonths: paidNov ? [...MONTHS] : MONTHS.slice(0, 5) }
);
const goalRow = (id, name, purpose, saved, target, monthlyPlan, targetDate, accent) => (
  { id, name, purpose, saved, target, monthlyPlan, targetDate, accent }
);

export function createSeedState() {
  return {
    household: {
      name: 'Alvarez-Kim Household',
      membersLine: 'Elena, Daniel, Maya (9) & Leo (6)',
      location: 'Portland, OR',
      targetSavingsRate: 0.25,
      checkingOpening: 3856,
      referenceDay: TODAY_DAY,
    },
    budgets: {
      '2026-06': bud(2450, 920, 880, 340, 380, 360, 260, 440),
      '2026-07': bud(2450, 950, 940, 370, 400, 380, 260, 480),
      '2026-08': bud(2450, 950, 940, 380, 380, 370, 260, 450),
      '2026-09': bud(2450, 940, 890, 350, 360, 360, 280, 440),
      '2026-10': bud(2450, 960, 890, 360, 370, 360, 280, 460),
      '2026-11': bud(2450, 980, 890, 390, 360, 360, 280, 460),
    },
    transactions: [
      ...txRows('2026-11', [
        ['1101', '01', 'Cascade Credit Union Mortgage', 'housing', 2385, 'Joint', 'Principal, interest & escrow'],
        ['1102', '01', 'NW Structural Group Payroll', 'income', 2640, 'Elena', 'Bi-monthly net paycheck'],
        ['1103', '01', 'Willamette Pediatric Rehab', 'income', 2070, 'Daniel', 'Bi-monthly net paycheck'],
        ['1104', '02', 'Oak Creek Afterschool Care', 'childcare', 680, 'Joint', 'Maya & Leo November tuition'],
        ['1105', '03', "Trader Joe's Hawthorne", 'groceries', 184.4, 'Elena', 'Weekly pantry & produce'],
        ['1106', '04', 'FiberNet Portland', 'utilities', 74.99, 'Joint', 'Gigabit home internet'],
        ['1107', '05', 'TriMet Monthly Passes', 'transport', 112, 'Elena', 'Commuter rail & bus'],
        ['1108', '06', "Ken's Artisan Pizza", 'dining', 86.5, 'Joint', 'Friday family dinner'],
        ['1109', '08', 'Portland Farmers Market', 'groceries', 94.25, 'Daniel', 'Apples, squash, bread & eggs'],
        ['1110', '09', 'Portland General Electric', 'utilities', 148.6, 'Joint', 'Autumn heat & lighting'],
        ['1111', '10', 'Cedar Mill Veterinary', 'health', 132, 'Elena', 'Miso annual checkup & vaccines'],
        ['1112', '11', 'WinCo Bulk Groceries', 'groceries', 228.75, 'Joint', 'Dry goods, oats & dairy'],
        ['1113', '12', 'Maple Street Music Lessons', 'childcare', 185, 'Joint', 'Maya piano & Leo rhythm class'],
        ['1114', '13', 'Shell Station — Burnside', 'transport', 58.4, 'Daniel', 'Suburban wagon refuel'],
        ['1115', '14', "Powell's City of Books", 'home', 64.2, 'Elena', 'Kids chapter books & gift'],
        ['1116', '15', 'NW Structural Group Payroll', 'income', 2640, 'Elena', 'Bi-monthly net paycheck'],
        ['1117', '15', 'Willamette Pediatric Rehab', 'income', 2070, 'Daniel', 'Bi-monthly net paycheck'],
        ['1118', '16', 'Heart Coffee Roasters', 'dining', 34.8, 'Daniel', 'Whole beans & pastries'],
        ['1119', '17', 'New Seasons Market', 'groceries', 196.9, 'Elena', 'Mid-month groceries & lunchbox'],
        ['1120', '18', 'Pacific Auto Insurance', 'transport', 138, 'Joint', 'Two-driver family policy'],
        ['1121', '19', 'Rose City Dental Care', 'health', 96.5, 'Joint', 'Kids fluoride & copay'],
        ['1122', '20', 'Laurelhurst Hardware', 'home', 118.45, 'Daniel', 'Weatherstripping & porch bulbs'],
        ['1123', '21', 'Pho Oregon Family Supper', 'dining', 92.4, 'Joint', 'Saturday warm bowls'],
        ['1124', '22', 'City of Portland Water', 'utilities', 98.2, 'Joint', 'Water & sewer monthly share'],
        ['1125', '23', "Trader Joe's #143 Hawthorne", 'groceries', 244.6, 'Joint', 'Thanksgiving turkey, produce & pantry'],
        ['1126', '24', "Lauretta Jean's & Coava", 'dining', 48.2, 'Elena', 'Thanksgiving pecan pie & coffee beans'],
        ['1127', '24', 'REI Pearl District', 'home', 164.8, 'Joint', "Leo's rain boots & Maya's wool socks"],
        ['1128', '25', 'Bistro Marigold', 'dining', 134.5, 'Joint', 'Elena & Daniel 11th anniversary dinner'],
        ['1129', '25', 'NW Structural Seismic Review', 'income', 420, 'Elena', 'Laurelhurst bungalow permit review'],
        ['1130', '26', 'Portland Parks — Buckman Pool', 'home', 54, 'Daniel', 'Maya & Leo winter swim lessons'],
      ]),
      ...txRows('2026-10', [
        ['1001', '01', 'NW Structural Group Payroll', 'income', 5280, 'Elena', 'October bi-monthly net pay'],
        ['1002', '01', 'Willamette Pediatric Rehab', 'income', 4140, 'Daniel', 'October bi-monthly net pay'],
        ['1003', '01', 'Cascade Credit Union Mortgage', 'housing', 2385, 'Joint', 'Principal, interest & escrow'],
        ['1004', '03', 'Oak Creek Afterschool & Music', 'childcare', 865, 'Joint', 'Maya & Leo care + piano lessons'],
        ['1005', '09', "Trader Joe's & WinCo Markets", 'groceries', 912.3, 'Joint', 'Weekly produce, dairy & bulk staples'],
        ['1006', '12', 'PGE, Portland Water & FiberNet', 'utilities', 342.8, 'Joint', 'Electric, water & gigabit fiber'],
        ['1007', '16', "Ken's Artisan & Heart Coffee", 'dining', 348.5, 'Joint', 'Friday pizza nights & espresso beans'],
        ['1008', '18', 'Pacific Auto, Shell & TriMet', 'transport', 336.4, 'Joint', 'Family policy, commuter rail & fuel'],
        ['1009', '21', 'Hawthorne Optical & Pharmacy', 'health', 214, 'Elena', 'Contacts refill & family flu shots'],
        ['1010', '27', 'Laurelhurst Hardware & Pumpkins', 'home', 428.9, 'Daniel', 'Kids Halloween costumes, bulbs & mulch'],
      ]),
      ...txRows('2026-09', [
        ['0901', '01', 'NW Structural Group Payroll', 'income', 5280, 'Elena', 'September net pay'],
        ['0902', '01', 'Willamette Pediatric Rehab', 'income', 4140, 'Daniel', 'September net pay'],
        ['0903', '01', 'Cascade Credit Union Mortgage', 'housing', 2385, 'Joint', 'Principal, interest & escrow'],
        ['0904', '04', 'Oak Creek Afterschool & Supplies', 'childcare', 918, 'Joint', 'Fall tuition + 4th/1st grade kits'],
        ['0905', '10', 'New Seasons & Farmers Market', 'groceries', 886.2, 'Joint', 'Lunchbox snacks & late summer produce'],
        ['0906', '14', 'PGE, Water & FiberNet', 'utilities', 318.4, 'Joint', 'Electric, water & fiber internet'],
        ['0907', '18', 'Por Que No & Coava Coffee', 'dining', 324, 'Joint', 'Back-to-school tacos & morning coffee'],
        ['0908', '20', 'Les Schwab Tires & TriMet', 'transport', 374.5, 'Daniel', 'Wagon tire rotation, passes & fuel'],
        ['0909', '22', 'Sellwood Pediatrics & Copays', 'health', 195, 'Joint', 'Maya & Leo school physicals'],
        ['0910', '26', "Powell's & Nordstrom Rack", 'home', 412.6, 'Elena', 'Kids fall sneakers & rain jackets'],
      ]),
      ...txRows('2026-08', [
        ['0801', '01', 'NW Structural & Willamette PT', 'income', 9420, 'Joint', 'Elena & Daniel August combined net'],
        ['0802', '01', 'Cascade Credit Union Mortgage', 'housing', 2385, 'Joint', 'Principal, interest & escrow'],
        ['0803', '05', 'OMSI Science & Swim Day Camp', 'childcare', 960, 'Joint', 'Maya & Leo two-week summer camp'],
        ['0804', '11', "Trader Joe's & PSU Farmers Market", 'groceries', 942.5, 'Joint', 'Hood strawberries, peaches & pantry'],
        ['0805', '14', 'PGE Peak Summer & FiberNet', 'utilities', 392, 'Joint', 'August heatwave AC & home fiber'],
        ['0806', '19', 'Salt & Straw & Hawthorne Carts', 'dining', 398.4, 'Joint', 'Summer patio suppers & cones'],
        ['0807', '22', 'Pacific Auto & Coast Road Fuel', 'transport', 358.2, 'Daniel', 'Astoria weekend gas & insurance'],
        ['0808', '25', 'Rose City Dental & Rx', 'health', 184, 'Joint', 'Cleanings & allergy meds'],
        ['0809', '28', 'REI & Portland Nursery', 'home', 468, 'Joint', 'Camp lantern & backyard chairs'],
      ]),
      ...txRows('2026-07', [
        ['0701', '01', 'NW Structural & Willamette PT', 'income', 9420, 'Joint', 'Elena & Daniel July combined net'],
        ['0702', '01', 'OHSU Guest PT Workshop', 'income', 360, 'Daniel', 'Pediatric gait workshop honorarium'],
        ['0703', '01', 'Cascade Credit Union Mortgage', 'housing', 2385, 'Joint', 'Principal, interest & escrow'],
        ['0704', '05', 'Trackers Earth Summer Camp', 'childcare', 930, 'Joint', 'Maya & Leo outdoor nature camp'],
        ['0705', '12', 'New Seasons & WinCo Groceries', 'groceries', 968, 'Joint', 'Fourth of July cookout & weekly'],
        ['0706', '15', 'PGE, Water & FiberNet', 'utilities', 368.5, 'Joint', 'Garden watering, electric & fiber'],
        ['0707', '19', 'Division Street Food Carts', 'dining', 412, 'Joint', 'Family outings & iced coffee'],
        ['0708', '23', 'Pacific Auto, Oil Service & Fuel', 'transport', 394.6, 'Joint', '60k wagon service & gorge drives'],
        ['0709', '26', 'Cedar Mill Vet & Pharmacy', 'health', 242, 'Elena', 'Miso flea preventatives & Rx'],
        ['0710', '29', 'River City Bicycles', 'home', 520, 'Joint', "Leo's upgraded 20-inch bike & helmet"],
      ]),
      ...txRows('2026-06', [
        ['0601', '01', 'NW Structural & Willamette PT', 'income', 9240, 'Joint', 'Pre-raise June combined net pay'],
        ['0602', '01', 'Cascade Credit Union Mortgage', 'housing', 2385, 'Joint', 'Principal, interest & escrow'],
        ['0603', '04', 'Oak Creek Afterschool & Gifts', 'childcare', 855, 'Joint', 'Final school month & teacher cards'],
        ['0604', '10', "Trader Joe's & WinCo Markets", 'groceries', 894.4, 'Joint', 'Weekly family groceries'],
        ['0605', '13', 'PGE, Water & FiberNet', 'utilities', 326, 'Joint', 'Mild June utilities & fiber'],
        ['0606', '18', "Ken's Artisan & Heart Coffee", 'dining', 342.1, 'Joint', 'End-of-school pizza & roasters'],
        ['0607', '21', 'Pacific Auto & TriMet Passes', 'transport', 344, 'Joint', 'Monthly transit & auto policy'],
        ['0608', '24', 'Rose City Dental & Copays', 'health', 218, 'Joint', 'Elena & Daniel checkups'],
        ['0609', '28', 'Parr Lumber & Portland Nursery', 'home', 396.5, 'Daniel', 'Cedar raised garden beds & tomatoes'],
      ]),
    ],
    bills: [
      billRow('b-1', 'Cascade Credit Union Mortgage', 'housing', 2385, 1, true, 'Joint Checking', true),
      billRow('b-2', 'Oak Creek Afterschool Care', 'childcare', 680, 2, true, 'Joint Checking', true),
      billRow('b-3', 'FiberNet Gigabit Internet', 'utilities', 74.99, 4, true, 'Joint Visa', true),
      billRow('b-4', 'Portland General Electric', 'utilities', 148.6, 9, true, 'Joint Checking', true),
      billRow('b-5', 'Maple Street Music Lessons', 'childcare', 185, 12, false, 'Joint Checking', true),
      billRow('b-6', 'Pacific Auto Insurance', 'transport', 138, 18, true, 'Joint Visa', true),
      billRow('b-7', 'City of Portland Water', 'utilities', 98.2, 22, false, 'Joint Checking', true),
      billRow('b-8', 'NW Natural Heating Gas', 'utilities', 86.4, 28, false, 'Joint Checking', false),
      billRow('b-9', 'Mint Family Mobile (2 Lines)', 'utilities', 62, 29, true, 'Joint Visa', false),
      billRow('b-10', 'Recology Curbside & Compost', 'housing', 44.5, 30, false, 'Joint Checking', false),
    ],
    goals: [
      goalRow('g-1', 'Six-Month Emergency Cushion', 'High-yield reserve covering core family expenses', 21400, 25000, 600, '2027-05', '#1e5643'),
      goalRow('g-2', 'Maya & Leo College 529', 'Oregon 529 education savings plan', 14850, 24000, 450, '2028-09', '#2d556b'),
      goalRow('g-3', 'Roof & Gutter Replacement', '2027 preventive home maintenance reserve', 5900, 8500, 325, '2027-07', '#a86f14'),
      goalRow('g-4', 'Hood River Summer Cabin Trip', 'Weeklong family retreat & kayak rentals', 2850, 4200, 225, '2027-06', '#b54523'),
    ],
  };
}

let cachedState = null;

export function loadStore() {
  if (cachedState) return cachedState;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.transactions) && Array.isArray(parsed.bills) && Array.isArray(parsed.goals)) {
        cachedState = parsed;
        return cachedState;
      }
    }
  } catch {
    // Fall back to in-memory seed
  }
  cachedState = createSeedState();
  return cachedState;
}

export function saveStore(state) {
  cachedState = state;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function toggleBillPaid(state, billId, monthKey) {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) return null;
  const exists = bill.paidMonths.includes(monthKey);
  bill.paidMonths = exists ? bill.paidMonths.filter((m) => m !== monthKey) : [...bill.paidMonths, monthKey];
  saveStore(state);
  return { bill, paid: !exists };
}
