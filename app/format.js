export function formatUSD(amount, decimals = 2) {
  const value = Number.isFinite(amount) ? amount : 0;
  const sign = value < 0 ? '-' : '';
  const fixed = Math.abs(value).toFixed(decimals);
  const parts = fixed.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${parts.join('.')}`;
}

export function formatWholeUSD(amount) {
  return formatUSD(Math.round(amount), 0);
}

export function formatSignedUSD(amount, decimals = 2) {
  if (amount > 0) return `+${formatUSD(amount, decimals)}`;
  return formatUSD(amount, decimals);
}

export function formatCompactUSD(amount) {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}$${k >= 10 ? k.toFixed(0) : k.toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${sign}$${Math.round(abs)}`;
}

export function formatPercent(ratio, decimals = 1) {
  const value = Number.isFinite(ratio) ? ratio * 100 : 0;
  return `${value.toFixed(decimals)}%`;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function formatMonthLabel(monthKey, full = false) {
  const [year, mon] = monthKey.split('-').map(Number);
  const idx = (mon || 1) - 1;
  const list = full ? MONTH_FULL : MONTH_NAMES;
  return `${list[idx] || 'Jan'} ${year}`;
}

export function formatShortDate(isoDate) {
  const parts = String(isoDate).split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  return `${MONTH_NAMES[parts[1] - 1] || 'Jan'} ${parts[2]}`;
}

export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function transactionsToCsv(rows, categoryMap) {
  const header = ['Date', 'Payee', 'Category', 'Type', 'Member', 'Amount (USD)', 'Notes'];
  const esc = (cell) => {
    const str = String(cell ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [header.join(',')];
  for (const tx of rows) {
    const cat = categoryMap[tx.category]?.name || tx.category;
    const amt = tx.type === 'income' ? tx.amount.toFixed(2) : (-tx.amount).toFixed(2);
    lines.push([tx.date, tx.payee, cat, tx.type, tx.member, amt, tx.note || ''].map(esc).join(','));
  }
  return lines.join('\n');
}
