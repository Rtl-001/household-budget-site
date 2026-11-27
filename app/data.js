export function getEveryDollarAllocation(state, monthKey) {
  const summary = getMonthSummary(state, monthKey);
  const plannedGoals = state.goals.reduce((sum, g) => sum + g.monthlyPlan, 0);
  const income = summary.income;
  const spent = summary.expenses;
  const billsDue = summary.unpaidBills;
  const availableAfterBills = Math.max(0, income - spent - billsDue);
  const goalTransfers = Math.min(plannedGoals, availableAfterBills);
  const freeBuffer = Math.max(0, availableAfterBills - goalTransfers);
  const accounted = spent + billsDue + goalTransfers + freeBuffer;
  const denom = Math.max(1, income, accounted);
  return {
    income,
    spent,
    billsDue,
    goalTransfers,
    plannedGoals,
    freeBuffer,
    accounted,
    shortfall: Math.max(0, spent + billsDue - income),
    pcts: {
      spent: (spent / denom) * 100,
      billsDue: (billsDue / denom) * 100,
      goalTransfers: (goalTransfers / denom) * 100,
      freeBuffer: (freeBuffer / denom) * 100,
    },
  };
}

export function getHouseholdBalances(state, monthKey) {
  const summary = getMonthSummary(state, monthKey);
  const opening = state.household?.checkingOpening ?? 3856.00;
  const reservesTotal = state.goals.reduce((s, g) => s + g.saved, 0);
  const checkingBalance = Math.max(0, opening + summary.net);
  const totalBalance = checkingBalance + reservesTotal;
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const daysLeft = monthKey === DEFAULT_MONTH ? Math.max(1, daysInMonth - TODAY_DAY) : 0;
  return {
    checkingBalance,
    reservesTotal,
    totalBalance,
    daysLeft,
    daysInMonth,
  };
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

  for (const tx of txs) {
    if (tx.type === 'income') {
      income += tx.amount;
    } else {
      expenses += tx.amount;
      byCategory[tx.category] = (byCategory[tx.category] || 0) + tx.amount;
      byMember[tx.member] = (byMember[tx.member] || 0) + tx.amount;
    }
  }

  const totalBudget = Object.values(budgets).reduce((sum, v) => sum + v, 0);
  const net = income - expenses;
  const savingsRate = income > 0 ? net / income : 0;
  const unpaidBills = state.bills
    .filter((b) => !b.paidMonths.includes(monthKey))
    .reduce((sum, b) => sum + b.amount, 0);

  return {
    monthKey,
    income,
    expenses,
    net,
    savingsRate,
    totalBudget,
    budgetRemaining: totalBudget - expenses,
    unpaidBills,
    safeToSpend: Math.max(0, net - unpaidBills),
    byCategory,
    byMember,
    txCount: txs.length,
  };
}

export function getCategoryMap() {
  return Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
}

export function getMonthTransactions(state, monthKey) {
  return state.transactions
    .filter((tx) => tx.date.startsWith(monthKey))
    .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.id.localeCompare(a.id)));
}

export function getMonthBudgets(state, monthKey) {
  return state.budgets[monthKey] || state.budgets[DEFAULT_MONTH];
}

export function getSixMonthSeries(state) {
  return MONTHS.map((monthKey) => getMonthSummary(state, monthKey));
}

export function getCategoryBreakdown(state, monthKey) {
  const summary = getMonthSummary(state, monthKey);
  const budgets = getMonthBudgets(state, monthKey);
  return CATEGORIES
    .filter((c) => c.id !== 'income')
    .map((cat) => {
      const spent = summary.byCategory[cat.id] || 0;
      const limit = budgets[cat.id] || 0;
      const pct = limit > 0 ? spent / limit : 0;
      return {
        ...cat,
        spent,
        limit,
        remaining: limit - spent,
        pct,
        share: summary.expenses > 0 ? spent / summary.expenses : 0,
      };
    })
    .sort((a, b) => b.spent - a.spent);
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

export function createSeedState() {
  return {
    household: {
      name: 'Alvarez-Kim Household',
      membersLine: 'Elena, Daniel, Maya (9) & Leo (6)',
      location: 'Portland, OR',
      targetSavingsRate: 0.25,
      checkingOpening: 3856.00,
      referenceDay: TODAY_DAY,
    },
    budgets: {
      '2026-06': { housing: 2450, groceries: 920, childcare: 880, utilities: 340, dining: 380, transport: 360, health: 260, home: 440 },
      '2026-07': { housing: 2450, groceries: 950, childcare: 940, utilities: 370, dining: 400, transport: 380, health: 260, home: 480 },
      '2026-08': { housing: 2450, groceries: 950, childcare: 940, utilities: 380, dining: 380, transport: 370, health: 260, home: 450 },
      '2026-09': { housing: 2450, groceries: 940, childcare: 890, utilities: 350, dining: 360, transport: 360, health: 280, home: 440 },
      '2026-10': { housing: 2450, groceries: 960, childcare: 890, utilities: 360, dining: 370, transport: 360, health: 280, home: 460 },
      '2026-11': { housing: 2450, groceries: 980, childcare: 890, utilities: 390, dining: 360, transport: 360, health: 280, home: 460 },
    },
    transactions: [
      // November 2026 (active month — rich daily detail)
      { id: 't-1101', date: '2026-11-01', payee: 'Cascade Credit Union Mortgage', category: 'housing', type: 'expense', amount: 2385.00, member: 'Joint', note: 'Principal, interest & escrow' },
      { id: 't-1102', date: '2026-11-01', payee: 'NW Structural Group Payroll', category: 'income', type: 'income', amount: 2640.00, member: 'Elena', note: 'Bi-monthly net paycheck' },
      { id: 't-1103', date: '2026-11-01', payee: 'Willamette Pediatric Rehab', category: 'income', type: 'income', amount: 2070.00, member: 'Daniel', note: 'Bi-monthly net paycheck' },
      { id: 't-1104', date: '2026-11-02', payee: 'Oak Creek Afterschool Care', category: 'childcare', type: 'expense', amount: 680.00, member: 'Joint', note: 'Maya & Leo November tuition' },
      { id: 't-1105', date: '2026-11-03', payee: 'Trader Joe\'s Hawthorne', category: 'groceries', type: 'expense', amount: 184.40, member: 'Elena', note: 'Weekly pantry & produce' },
      { id: 't-1106', date: '2026-11-04', payee: 'FiberNet Portland', category: 'utilities', type: 'expense', amount: 74.99, member: 'Joint', note: 'Gigabit home internet' },
      { id: 't-1107', date: '2026-11-05', payee: 'TriMet Monthly Passes', category: 'transport', type: 'expense', amount: 112.00, member: 'Elena', note: 'Commuter rail & bus' },
      { id: 't-1108', date: '2026-11-06', payee: 'Ken\'s Artisan Pizza', category: 'dining', type: 'expense', amount: 86.50, member: 'Joint', note: 'Friday family dinner' },
      { id: 't-1109', date: '2026-11-08', payee: 'Portland Farmers Market', category: 'groceries', type: 'expense', amount: 94.25, member: 'Daniel', note: 'Apples, squash, bread & eggs' },
      { id: 't-1110', date: '2026-11-09', payee: 'Portland General Electric', category: 'utilities', type: 'expense', amount: 148.60, member: 'Joint', note: 'Autumn heat & lighting' },
      { id: 't-1111', date: '2026-11-10', payee: 'Cedar Mill Veterinary', category: 'health', type: 'expense', amount: 132.00, member: 'Elena', note: 'Miso annual checkup & vaccines' },
      { id: 't-1112', date: '2026-11-11', payee: 'WinCo Bulk Groceries', category: 'groceries', type: 'expense', amount: 228.75, member: 'Joint', note: 'Dry goods, oats & dairy' },
      { id: 't-1113', date: '2026-11-12', payee: 'Maple Street Music Lessons', category: 'childcare', type: 'expense', amount: 185.00, member: 'Joint', note: 'Maya piano & Leo rhythm class' },
      { id: 't-1114', date: '2026-11-13', payee: 'Shell Station — Burnside', category: 'transport', type: 'expense', amount: 58.40, member: 'Daniel', note: 'Suburban wagon refuel' },
      { id: 't-1115', date: '2026-11-14', payee: 'Powell\'s City of Books', category: 'home', type: 'expense', amount: 64.20, member: 'Elena', note: 'Kids chapter books & gift' },
      { id: 't-1116', date: '2026-11-15', payee: 'NW Structural Group Payroll', category: 'income', type: 'income', amount: 2640.00, member: 'Elena', note: 'Bi-monthly net paycheck' },
      { id: 't-1117', date: '2026-11-15', payee: 'Willamette Pediatric Rehab', category: 'income', type: 'income', amount: 2070.00, member: 'Daniel', note: 'Bi-monthly net paycheck' },
      { id: 't-1118', date: '2026-11-16', payee: 'Heart Coffee Roasters', category: 'dining', type: 'expense', amount: 34.80, member: 'Daniel', note: 'Whole beans & pastries' },
      { id: 't-1119', date: '2026-11-17', payee: 'New Seasons Market', category: 'groceries', type: 'expense', amount: 196.90, member: 'Elena', note: 'Mid-month groceries & lunchbox' },
      { id: 't-1120', date: '2026-11-18', payee: 'Pacific Auto Insurance', category: 'transport', type: 'expense', amount: 138.00, member: 'Joint', note: 'Two-driver family policy' },
      { id: 't-1121', date: '2026-11-19', payee: 'Rose City Dental Care', category: 'health', type: 'expense', amount: 96.50, member: 'Joint', note: 'Kids fluoride & copay' },
      { id: 't-1122', date: '2026-11-20', payee: 'Laurelhurst Hardware', category: 'home', type: 'expense', amount: 118.45, member: 'Daniel', note: 'Weatherstripping & porch bulbs' },
      { id: 't-1123', date: '2026-11-21', payee: 'Pho Oregon Family Supper', category: 'dining', type: 'expense', amount: 92.40, member: 'Joint', note: 'Saturday warm bowls' },
      { id: 't-1124', date: '2026-11-22', payee: 'City of Portland Water', category: 'utilities', type: 'expense', amount: 98.20, member: 'Joint', note: 'Water & sewer monthly share' },
      { id: 't-1125', date: '2026-11-23', payee: 'Trader Joe\'s #143 Hawthorne', category: 'groceries', type: 'expense', amount: 244.60, member: 'Joint', note: 'Thanksgiving turkey, produce & pantry' },
      { id: 't-1126', date: '2026-11-24', payee: 'Lauretta Jean\'s & Coava', category: 'dining', type: 'expense', amount: 48.20, member: 'Elena', note: 'Thanksgiving pecan pie & coffee beans' },
      { id: 't-1127', date: '2026-11-24', payee: 'REI Pearl District', category: 'home', type: 'expense', amount: 164.80, member: 'Joint', note: 'Leo\'s rain boots & Maya\'s wool socks' },
      { id: 't-1128', date: '2026-11-25', payee: 'Bistro Marigold', category: 'dining', type: 'expense', amount: 134.50, member: 'Joint', note: 'Elena & Daniel 11th anniversary dinner' },
      { id: 't-1129', date: '2026-11-25', payee: 'NW Structural Seismic Review', category: 'income', type: 'income', amount: 420.00, member: 'Elena', note: 'Laurelhurst bungalow permit review' },
      { id: 't-1130', date: '2026-11-26', payee: 'Portland Parks — Buckman Pool', category: 'home', type: 'expense', amount: 54.00, member: 'Daniel', note: 'Maya & Leo winter swim lessons' },

      // October 2026
      { id: 't-1001', date: '2026-10-01', payee: 'NW Structural Group Payroll', category: 'income', type: 'income', amount: 5280.00, member: 'Elena', note: 'October bi-monthly net pay' },
      { id: 't-1002', date: '2026-10-01', payee: 'Willamette Pediatric Rehab', category: 'income', type: 'income', amount: 4140.00, member: 'Daniel', note: 'October bi-monthly net pay' },
      { id: 't-1003', date: '2026-10-01', payee: 'Cascade Credit Union Mortgage', category: 'housing', type: 'expense', amount: 2385.00, member: 'Joint', note: 'Principal, interest & escrow' },
      { id: 't-1004', date: '2026-10-03', payee: 'Oak Creek Afterschool & Music', category: 'childcare', type: 'expense', amount: 865.00, member: 'Joint', note: 'Maya & Leo care + piano lessons' },
      { id: 't-1005', date: '2026-10-09', payee: 'Trader Joe\'s & WinCo Markets', category: 'groceries', type: 'expense', amount: 912.30, member: 'Joint', note: 'Weekly produce, dairy & bulk staples' },
      { id: 't-1006', date: '2026-10-12', payee: 'PGE, Portland Water & FiberNet', category: 'utilities', type: 'expense', amount: 342.80, member: 'Joint', note: 'Electric, water & gigabit fiber' },
      { id: 't-1007', date: '2026-10-16', payee: 'Ken\'s Artisan & Heart Coffee', category: 'dining', type: 'expense', amount: 348.50, member: 'Joint', note: 'Friday pizza nights & espresso beans' },
      { id: 't-1008', date: '2026-10-18', payee: 'Pacific Auto, Shell & TriMet', category: 'transport', type: 'expense', amount: 336.40, member: 'Joint', note: 'Family policy, commuter rail & fuel' },
      { id: 't-1009', date: '2026-10-21', payee: 'Hawthorne Optical & Pharmacy', category: 'health', type: 'expense', amount: 214.00, member: 'Elena', note: 'Contacts refill & family flu shots' },
      { id: 't-1010', date: '2026-10-27', payee: 'Laurelhurst Hardware & Pumpkins', category: 'home', type: 'expense', amount: 428.90, member: 'Daniel', note: 'Kids Halloween costumes, bulbs & mulch' },

      // September 2026
      { id: 't-0901', date: '2026-09-01', payee: 'NW Structural Group Payroll', category: 'income', type: 'income', amount: 5280.00, member: 'Elena', note: 'September net pay' },
      { id: 't-0902', date: '2026-09-01', payee: 'Willamette Pediatric Rehab', category: 'income', type: 'income', amount: 4140.00, member: 'Daniel', note: 'September net pay' },
      { id: 't-0903', date: '2026-09-01', payee: 'Cascade Credit Union Mortgage', category: 'housing', type: 'expense', amount: 2385.00, member: 'Joint', note: 'Principal, interest & escrow' },
      { id: 't-0904', date: '2026-09-04', payee: 'Oak Creek Afterschool & Supplies', category: 'childcare', type: 'expense', amount: 918.00, member: 'Joint', note: 'Fall tuition + 4th/1st grade kits' },
      { id: 't-0905', date: '2026-09-10', payee: 'New Seasons & Farmers Market', category: 'groceries', type: 'expense', amount: 886.20, member: 'Joint', note: 'Lunchbox snacks & late summer produce' },
      { id: 't-0906', date: '2026-09-14', payee: 'PGE, Water & FiberNet', category: 'utilities', type: 'expense', amount: 318.40, member: 'Joint', note: 'Electric, water & fiber internet' },
      { id: 't-0907', date: '2026-09-18', payee: 'Por Que No & Coava Coffee', category: 'dining', type: 'expense', amount: 324.00, member: 'Joint', note: 'Back-to-school tacos & morning coffee' },
      { id: 't-0908', date: '2026-09-20', payee: 'Les Schwab Tires & TriMet', category: 'transport', type: 'expense', amount: 374.50, member: 'Daniel', note: 'Wagon tire rotation, passes & fuel' },
      { id: 't-0909', date: '2026-09-22', payee: 'Sellwood Pediatrics & Copays', category: 'health', type: 'expense', amount: 195.00, member: 'Joint', note: 'Maya & Leo school physicals' },
      { id: 't-0910', date: '2026-09-26', payee: 'Powell\'s & Nordstrom Rack', category: 'home', type: 'expense', amount: 412.60, member: 'Elena', note: 'Kids fall sneakers & rain jackets' },

      // August 2026
      { id: 't-0801', date: '2026-08-01', payee: 'NW Structural & Willamette PT', category: 'income', type: 'income', amount: 9420.00, member: 'Joint', note: 'Elena & Daniel August combined net' },
      { id: 't-0802', date: '2026-08-01', payee: 'Cascade Credit Union Mortgage', category: 'housing', type: 'expense', amount: 2385.00, member: 'Joint', note: 'Principal, interest & escrow' },
      { id: 't-0803', date: '2026-08-05', payee: 'OMSI Science & Swim Day Camp', category: 'childcare', type: 'expense', amount: 960.00, member: 'Joint', note: 'Maya & Leo two-week summer camp' },
      { id: 't-0804', date: '2026-08-11', payee: 'Trader Joe\'s & PSU Farmers Market', category: 'groceries', type: 'expense', amount: 942.50, member: 'Joint', note: 'Hood strawberries, peaches & pantry' },
      { id: 't-0805', date: '2026-08-14', payee: 'PGE Peak Summer & FiberNet', category: 'utilities', type: 'expense', amount: 392.00, member: 'Joint', note: 'August heatwave AC & home fiber' },
      { id: 't-0806', date: '2026-08-19', payee: 'Salt & Straw & Hawthorne Carts', category: 'dining', type: 'expense', amount: 398.40, member: 'Joint', note: 'Summer patio suppers & cones' },
      { id: 't-0807', date: '2026-08-22', payee: 'Pacific Auto & Coast Road Fuel', category: 'transport', type: 'expense', amount: 358.20, member: 'Daniel', note: 'Astoria weekend gas & insurance' },
      { id: 't-0808', date: '2026-08-25', payee: 'Rose City Dental & Rx', category: 'health', type: 'expense', amount: 184.00, member: 'Joint', note: 'Cleanings & allergy meds' },
      { id: 't-0809', date: '2026-08-28', payee: 'REI & Portland Nursery', category: 'home', type: 'expense', amount: 468.00, member: 'Joint', note: 'Camp lantern & backyard chairs' },

      // July 2026
      { id: 't-0701', date: '2026-07-01', payee: 'NW Structural & Willamette PT', category: 'income', type: 'income', amount: 9420.00, member: 'Joint', note: 'Elena & Daniel July combined net' },
      { id: 't-0702', date: '2026-07-01', payee: 'OHSU Guest PT Workshop', category: 'income', type: 'income', amount: 360.00, member: 'Daniel', note: 'Pediatric gait workshop honorarium' },
      { id: 't-0703', date: '2026-07-01', payee: 'Cascade Credit Union Mortgage', category: 'housing', type: 'expense', amount: 2385.00, member: 'Joint', note: 'Principal, interest & escrow' },
      { id: 't-0704', date: '2026-07-05', payee: 'Trackers Earth Summer Camp', category: 'childcare', type: 'expense', amount: 930.00, member: 'Joint', note: 'Maya & Leo outdoor nature camp' },
      { id: 't-0705', date: '2026-07-12', payee: 'New Seasons & WinCo Groceries', category: 'groceries', type: 'expense', amount: 968.00, member: 'Joint', note: 'Fourth of July cookout & weekly' },
      { id: 't-0706', date: '2026-07-15', payee: 'PGE, Water & FiberNet', category: 'utilities', type: 'expense', amount: 368.50, member: 'Joint', note: 'Garden watering, electric & fiber' },
      { id: 't-0707', date: '2026-07-19', payee: 'Division Street Food Carts', category: 'dining', type: 'expense', amount: 412.00, member: 'Joint', note: 'Family outings & iced coffee' },
      { id: 't-0708', date: '2026-07-23', payee: 'Pacific Auto, Oil Service & Fuel', category: 'transport', type: 'expense', amount: 394.60, member: 'Joint', note: '60k wagon service & gorge drives' },
      { id: 't-0709', date: '2026-07-26', payee: 'Cedar Mill Vet & Pharmacy', category: 'health', type: 'expense', amount: 242.00, member: 'Elena', note: 'Miso flea preventatives & Rx' },
      { id: 't-0710', date: '2026-07-29', payee: 'River City Bicycles', category: 'home', type: 'expense', amount: 520.00, member: 'Joint', note: 'Leo\'s upgraded 20-inch bike & helmet' },

      // June 2026
      { id: 't-0601', date: '2026-06-01', payee: 'NW Structural & Willamette PT', category: 'income', type: 'income', amount: 9240.00, member: 'Joint', note: 'Pre-raise June combined net pay' },
      { id: 't-0602', date: '2026-06-01', payee: 'Cascade Credit Union Mortgage', category: 'housing', type: 'expense', amount: 2385.00, member: 'Joint', note: 'Principal, interest & escrow' },
      { id: 't-0603', date: '2026-06-04', payee: 'Oak Creek Afterschool & Gifts', category: 'childcare', type: 'expense', amount: 855.00, member: 'Joint', note: 'Final school month & teacher cards' },
      { id: 't-0604', date: '2026-06-10', payee: 'Trader Joe\'s & WinCo Markets', category: 'groceries', type: 'expense', amount: 894.40, member: 'Joint', note: 'Weekly family groceries' },
      { id: 't-0605', date: '2026-06-13', payee: 'PGE, Water & FiberNet', category: 'utilities', type: 'expense', amount: 326.00, member: 'Joint', note: 'Mild June utilities & fiber' },
      { id: 't-0606', date: '2026-06-18', payee: 'Ken\'s Artisan & Heart Coffee', category: 'dining', type: 'expense', amount: 342.10, member: 'Joint', note: 'End-of-school pizza & roasters' },
      { id: 't-0607', date: '2026-06-21', payee: 'Pacific Auto & TriMet Passes', category: 'transport', type: 'expense', amount: 344.00, member: 'Joint', note: 'Monthly transit & auto policy' },
      { id: 't-0608', date: '2026-06-24', payee: 'Rose City Dental & Copays', category: 'health', type: 'expense', amount: 218.00, member: 'Joint', note: 'Elena & Daniel checkups' },
      { id: 't-0609', date: '2026-06-28', payee: 'Parr Lumber & Portland Nursery', category: 'home', type: 'expense', amount: 396.50, member: 'Daniel', note: 'Cedar raised garden beds & tomatoes' },
    ],
    bills: [
      { id: 'b-1', name: 'Cascade Credit Union Mortgage', category: 'housing', amount: 2385.00, dueDay: 1, autopay: true, account: 'Joint Checking', paidMonths: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'] },
      { id: 'b-2', name: 'Oak Creek Afterschool Care', category: 'childcare', amount: 680.00, dueDay: 2, autopay: true, account: 'Joint Checking', paidMonths: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'] },
      { id: 'b-3', name: 'FiberNet Gigabit Internet', category: 'utilities', amount: 74.99, dueDay: 4, autopay: true, account: 'Joint Visa', paidMonths: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'] },
      { id: 'b-4', name: 'Portland General Electric', category: 'utilities', amount: 148.60, dueDay: 9, autopay: true, account: 'Joint Checking', paidMonths: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'] },
      { id: 'b-5', name: 'Maple Street Music Lessons', category: 'childcare', amount: 185.00, dueDay: 12, autopay: false, account: 'Joint Checking', paidMonths: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'] },
      { id: 'b-6', name: 'Pacific Auto Insurance', category: 'transport', amount: 138.00, dueDay: 18, autopay: true, account: 'Joint Visa', paidMonths: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'] },
      { id: 'b-7', name: 'City of Portland Water', category: 'utilities', amount: 98.20, dueDay: 22, autopay: false, account: 'Joint Checking', paidMonths: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'] },
      { id: 'b-8', name: 'NW Natural Heating Gas', category: 'utilities', amount: 86.40, dueDay: 28, autopay: false, account: 'Joint Checking', paidMonths: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10'] },
      { id: 'b-9', name: 'Mint Family Mobile (2 Lines)', category: 'utilities', amount: 62.00, dueDay: 29, autopay: true, account: 'Joint Visa', paidMonths: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10'] },
      { id: 'b-10', name: 'Recology Curbside & Compost', category: 'housing', amount: 44.50, dueDay: 30, autopay: false, account: 'Joint Checking', paidMonths: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10'] },
    ],
    goals: [
      { id: 'g-1', name: 'Six-Month Emergency Cushion', purpose: 'High-yield reserve covering core family expenses', saved: 21400, target: 25000, monthlyPlan: 600, targetDate: '2027-05', accent: '#1e5643' },
      { id: 'g-2', name: 'Maya & Leo College 529', purpose: 'Oregon 529 education savings plan', saved: 14850, target: 24000, monthlyPlan: 450, targetDate: '2028-09', accent: '#2d556b' },
      { id: 'g-3', name: 'Roof & Gutter Replacement', purpose: '2027 preventive home maintenance reserve', saved: 5900, target: 8500, monthlyPlan: 325, targetDate: '2027-07', accent: '#a86f14' },
      { id: 'g-4', name: 'Hood River Summer Cabin Trip', purpose: 'Weeklong family retreat & kayak rentals', saved: 2850, target: 4200, monthlyPlan: 225, targetDate: '2027-06', accent: '#b54523' },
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
    // Fall back to in-memory seed when storage is blocked
  }
  cachedState = createSeedState();
  return cachedState;
}

export function saveStore(state) {
  cachedState = state;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or privacy mode errors
  }
}

export function resetStore() {
  cachedState = createSeedState();
  saveStore(cachedState);
  return cachedState;
}

export function getDailyCumulativeSpend(state, monthKey) {
  const txs = getMonthTransactions(state, monthKey).filter((t) => t.type === 'expense');
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const maxDay = monthKey === DEFAULT_MONTH ? TODAY_DAY : daysInMonth;
  const daily = new Array(daysInMonth + 1).fill(0);
  for (const tx of txs) {
    const day = Number(tx.date.slice(8, 10));
    if (day >= 1 && day <= daysInMonth) daily[day] += tx.amount;
  }
  const points = [];
  let running = 0;
  for (let d = 1; d <= maxDay; d++) {
    running += daily[d];
    points.push({ day: d, daily: daily[d], cumulative: running });
  }
  return { points, daysInMonth, maxDay };
}

export function addTransaction(state, input) {
  const tx = {
    id: `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    date: input.date,
    payee: input.payee.trim(),
    category: input.type === 'income' ? 'income' : input.category,
    type: input.type,
    amount: Math.max(0.01, Number(input.amount) || 0),
    member: input.member || 'Joint',
    note: (input.note || '').trim(),
  };
  state.transactions.push(tx);
  saveStore(state);
  return tx;
}

export function updateTransaction(state, id, patch) {
  const idx = state.transactions.findIndex((t) => t.id === id);
  if (idx === -1) return null;
  const current = state.transactions[idx];
  const nextType = patch.type || current.type;
  state.transactions[idx] = {
    ...current,
    ...patch,
    payee: (patch.payee ?? current.payee).trim(),
    category: nextType === 'income' ? 'income' : (patch.category || current.category),
    amount: Math.max(0.01, Number(patch.amount ?? current.amount) || 0),
    note: (patch.note ?? current.note).trim(),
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

export function toggleBillPaid(state, billId, monthKey) {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) return null;
  const exists = bill.paidMonths.includes(monthKey);
  if (exists) {
    bill.paidMonths = bill.paidMonths.filter((m) => m !== monthKey);
  } else {
    bill.paidMonths.push(monthKey);
  }
  saveStore(state);
  return { bill, paid: !exists };
}

export function addBill(state, input) {
  const bill = {
    id: `b-${Date.now().toString(36)}`,
    name: input.name.trim(),
    category: input.category || 'utilities',
    amount: Math.max(1, Number(input.amount) || 0),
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
  goal.saved = Math.max(0, Math.round((goal.saved + Number(amount)) * 100) / 100);
  saveStore(state);
  return goal;
}

export function addGoal(state, input) {
  const accents = ['#1e5643', '#2d556b', '#a86f14', '#b54523', '#5b5678'];
  const goal = {
    id: `g-${Date.now().toString(36)}`,
    name: input.name.trim(),
    purpose: (input.purpose || 'Household savings target').trim(),
    saved: Math.max(0, Number(input.saved) || 0),
    target: Math.max(50, Number(input.target) || 1000),
    monthlyPlan: Math.max(25, Number(input.monthlyPlan) || 150),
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
