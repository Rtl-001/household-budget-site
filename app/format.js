export function formatUSD(amount, decimals = 2) {
  const value = Number.isFinite(amount) ? amount : 0;
  const sign = value < 0 ? '-' : '';
  const parts = Math.abs(value).toFixed(decimals).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${parts.join('.')}`;
}

export function formatWholeUSD(amount) {
  return formatUSD(Math.round(amount), 0);
}

export function formatSignedUSD(amount, decimals = 2) {
  return amount > 0 ? `+${formatUSD(amount, decimals)}` : formatUSD(amount, decimals);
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
  const list = full ? MONTH_FULL : MONTH_NAMES;
  return `${list[(mon || 1) - 1] || 'Jan'} ${year}`;
}

export function formatShortDate(isoDate) {
  const parts = String(isoDate).split('-').map(Number);
  return parts.length === 3 ? `${MONTH_NAMES[parts[1] - 1] || 'Jan'} ${parts[2]}` : isoDate;
}

export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
