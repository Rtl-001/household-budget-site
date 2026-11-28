import { escapeHtml, formatCompactUSD, formatMonthLabel, formatPercent, formatUSD, formatWholeUSD } from './format.js';

export function renderCategoryDonutChart(breakdown, totalSpent) {
  const W = 540;
  const H = 198;
  const cx = 98;
  const cy = 99;
  const r = 68;
  const stroke = 24;
  const circ = 2 * Math.PI * r;

  let offset = 0;
  let arcs = '';
  let legend = '';

  breakdown.filter((b) => b.spent > 0).forEach((item, idx) => {
    const share = totalSpent > 0 ? item.spent / totalSpent : 0;
    const segLen = Math.max(0, share * circ - 1.5);
    const tip = escapeHtml(`${item.name}: ${formatUSD(item.spent)} (${formatPercent(share)})`);
    arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${item.color}" stroke-width="${stroke}" stroke-dasharray="${segLen.toFixed(2)} ${(circ - segLen).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" data-tooltip="${tip}"/>`;
    offset += share * circ;
    if (idx < 8) {
      const ly = 21 + idx * 22;
      legend += `<g data-tooltip="${tip}"><rect x="210" y="${ly - 9}" width="10" height="10" rx="2" fill="${item.color}"/><text x="227" y="${ly}" fill="#17231e" font-size="12" font-weight="600">${escapeHtml(item.name)}</text><text x="458" y="${ly}" text-anchor="end" fill="#17231e" font-size="12" font-weight="700">${formatWholeUSD(item.spent)}</text><text x="524" y="${ly}" text-anchor="end" fill="#4a5851" font-size="12" font-weight="600">${formatPercent(share, 0)}</text></g>`;
    }
  });

  return `<div class="chart-box"><svg class="chart-svg" viewBox="0 0 ${W} ${H}" font-family="var(--font-sans)" role="img" aria-label="Category spending breakdown donut chart"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ece5d8" stroke-width="${stroke}"/>${arcs}<text x="${cx}" y="${cy - 5}" text-anchor="middle" fill="#4a5851" font-size="10.5" font-weight="700" letter-spacing="0.06em">TOTAL SPENT</text><text x="${cx}" y="${cy + 18}" text-anchor="middle" fill="#17231e" font-size="20" font-weight="700" font-family="var(--font-serif)">${formatWholeUSD(totalSpent)}</text>${legend}</svg></div>`;
}

export function renderDailyPaceChart(paceData, budgetTotal) {
  const { points, daysInMonth } = paceData;
  const W = 640;
  const H = 166;
  const pad = { top: 14, right: 18, bottom: 24, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxSpend = points.length ? points[points.length - 1].cumulative : 0;
  const yMax = Math.ceil(Math.max(budgetTotal, maxSpend, 1000) / 1000) * 1000;
  const xOf = (day) => pad.left + ((day - 1) / Math.max(1, daysInMonth - 1)) * plotW;
  const yOf = (val) => pad.top + plotH - (val / yMax) * plotH;
  const f = (n) => n.toFixed(1);

  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const val = (yMax / 4) * i;
    const y = yOf(val);
    grid += `<line x1="${pad.left}" y1="${f(y)}" x2="${W - pad.right}" y2="${f(y)}" stroke="${i ? '#e5ded1' : '#bfb4a0'}"${i ? ' stroke-dasharray="3 3"' : ''}/><text x="${pad.left - 8}" y="${f(y + 4)}" text-anchor="end" fill="#4a5851" font-size="11.5" font-weight="600">${formatCompactUSD(val)}</text>`;
  }
  for (const dayTick of [1, 7, 14, 21, daysInMonth]) {
    grid += `<text x="${f(xOf(dayTick))}" y="${H - 7}" text-anchor="middle" fill="#4a5851" font-size="11.5" font-weight="600">Day ${dayTick}</text>`;
  }

  const idealLine = `<line x1="${f(xOf(1))}" y1="${f(yOf(0))}" x2="${f(xOf(daysInMonth))}" y2="${f(yOf(budgetTotal))}" stroke="#8c9690" stroke-width="1.6" stroke-dasharray="5 4"/>`;
  const budgetCapLine = `<line x1="${pad.left}" y1="${f(yOf(budgetTotal))}" x2="${W - pad.right}" y2="${f(yOf(budgetTotal))}" stroke="#b57a1d" stroke-width="1.2" stroke-dasharray="2 3"/>`;
  const pathD = points.map((p, i) => `${i ? 'L' : 'M'}${f(xOf(p.day))},${f(yOf(p.cumulative))}`).join(' ');
  const last = points[points.length - 1] || { day: 1, cumulative: 0 };
  const areaD = `${pathD} L${f(xOf(last.day))},${f(yOf(0))} L${f(xOf(1))},${f(yOf(0))} Z`;

  const dots = points.filter((p) => p.daily > 0 || p.day === last.day).map((p) => {
    const tip = escapeHtml(`Day ${p.day}: +${formatUSD(p.daily)} · Cumulative ${formatUSD(p.cumulative)}`);
    return `<circle cx="${f(xOf(p.day))}" cy="${f(yOf(p.cumulative))}" r="${p.day === last.day ? 4.5 : 3}" fill="#1e5643" stroke="#fdfbf6" stroke-width="1.5" data-tooltip="${tip}"/>`;
  }).join('');

  return `<div class="chart-box"><svg class="chart-svg" viewBox="0 0 ${W} ${H}" font-family="var(--font-sans)" role="img" aria-label="Cumulative monthly spending pace versus budget guideline">${grid}${budgetCapLine}${idealLine}<path d="${areaD}" fill="rgba(30, 86, 67, 0.11)"/><path d="${pathD}" fill="none" stroke="#1e5643" stroke-width="2.4" stroke-linejoin="round"/>${dots}</svg><div class="chart-legend"><span class="legend-item"><span class="legend-line" style="background:#1e5643"></span>Actual Cumulative Spend</span><span class="legend-item"><span class="legend-line" style="background:#8c9690"></span>Even Daily Pace</span><span class="legend-item"><span class="legend-line" style="background:#b57a1d"></span>Monthly Budget Cap (${formatWholeUSD(budgetTotal)})</span></div></div>`;
}

export function renderSavingsRateChart(series, targetRate, activeMonth) {
  const W = 540;
  const H = 178;
  const pad = { top: 18, right: 16, bottom: 26, left: 42 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxPct = Math.max(0.45, ...series.map((s) => s.savingsRate + 0.05));
  const yOf = (r) => pad.top + plotH - (Math.max(0, r) / maxPct) * plotH;
  const f = (n) => n.toFixed(1);

  let grid = '';
  for (const pct of [0, 0.15, 0.30, 0.45]) {
    if (pct > maxPct + 0.01) continue;
    const y = yOf(pct);
    grid += `<line x1="${pad.left}" y1="${f(y)}" x2="${W - pad.right}" y2="${f(y)}" stroke="${pct ? '#e5ded1' : '#bfb4a0'}"/><text x="${pad.left - 7}" y="${f(y + 4)}" text-anchor="end" fill="#4a5851" font-size="11.5" font-weight="600">${Math.round(pct * 100)}%</text>`;
  }

  const slotW = plotW / series.length;
  const barW = Math.min(44, slotW * 0.56);
  let bars = '';
  series.forEach((s, idx) => {
    const cx = pad.left + slotW * idx + slotW / 2;
    const h = Math.max(2, (Math.max(0, s.savingsRate) / maxPct) * plotH);
    const y = pad.top + plotH - h;
    const sel = s.monthKey === activeMonth;
    const fill = sel ? '#17342b' : s.savingsRate >= targetRate ? '#2a6b54' : '#b57a1d';
    const tip = escapeHtml(`${formatMonthLabel(s.monthKey)}: ${formatPercent(s.savingsRate)} saved (${formatWholeUSD(s.net)})`);
    bars += `<rect x="${f(cx - barW / 2)}" y="${f(y)}" width="${f(barW)}" height="${f(h)}" rx="2" fill="${fill}" data-tooltip="${tip}"/><text x="${f(cx)}" y="${f(y - 5)}" text-anchor="middle" fill="#17231e" font-size="11.5" font-weight="700">${Math.round(s.savingsRate * 100)}%</text><text x="${f(cx)}" y="${H - 7}" text-anchor="middle" fill="${sel ? '#17231e' : '#4a5851'}" font-size="12" font-weight="${sel ? 700 : 600}">${formatMonthLabel(s.monthKey).split(' ')[0]}</text>`;
  });

  const targetY = yOf(targetRate);
  const targetLine = `<line x1="${pad.left}" y1="${f(targetY)}" x2="${W - pad.right}" y2="${f(targetY)}" stroke="#b54523" stroke-width="1.6" stroke-dasharray="5 3"/><rect x="${f(W - pad.right - 64)}" y="${f(targetY - 17)}" width="62" height="15" rx="2" fill="#fdfbf6" stroke="#dfbbb0"/><text x="${f(W - pad.right - 33)}" y="${f(targetY - 6)}" text-anchor="middle" fill="#b54523" font-size="9.8" font-weight="700">Goal ${Math.round(targetRate * 100)}%</text>`;

  return `<div class="chart-box"><svg class="chart-svg" viewBox="0 0 ${W} ${H}" font-family="var(--font-sans)" role="img" aria-label="Monthly household savings rate versus target">${grid}${bars}${targetLine}</svg></div>`;
}
