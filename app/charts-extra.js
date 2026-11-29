import { escapeHtml, formatCompactUSD, formatMonthLabel, formatPercent, formatUSD, formatWholeUSD } from './format.js';

export function renderCashflowChart(series, activeMonth) {
  const W = 640;
  const H = 196;
  const pad = { top: 24, right: 14, bottom: 22, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxVal = Math.max(10000, ...series.map((s) => Math.max(s.income, s.expenses)));
  const niceMax = Math.ceil(maxVal / 2000) * 2000;
  const yOf = (v) => pad.top + plotH - (Math.max(0, v) / niceMax) * plotH;
  const f = (n) => n.toFixed(1);

  let gridSvg = '';
  for (let i = 0; i <= 4; i++) {
    const val = (niceMax / 4) * i;
    const y = yOf(val);
    gridSvg += `<line x1="${pad.left}" y1="${f(y)}" x2="${W - pad.right}" y2="${f(y)}" stroke="${i ? '#e5ded1' : '#bfb4a0'}" stroke-width="${i ? 1 : 1.2}"${i ? ' stroke-dasharray="3 3"' : ''}/>`;
    gridSvg += `<text${i === 1 || i === 3 ? ' class="chart-mid-tick"' : ''} x="${pad.left - 7}" y="${f(y + 4.5)}" text-anchor="end" fill="#3a4841" font-size="13.5" font-weight="600">${formatCompactUSD(val)}</text>`;
  }

  const slotW = plotW / series.length;
  const barW = Math.min(29, slotW * 0.3);
  const gap = 4;
  let barsSvg = '';
  const netPts = [];

  series.forEach((item, idx) => {
    const cx = pad.left + slotW * idx + slotW / 2;
    const sel = item.monthKey === activeMonth;
    const incH = (item.income / niceMax) * plotH;
    const expH = (item.expenses / niceMax) * plotH;
    const incY = pad.top + plotH - incH;
    const expY = pad.top + plotH - expH;
    netPts.push({ x: cx, y: yOf(Math.max(0, item.net)), item });

    const label = formatMonthLabel(item.monthKey).split(' ')[0];
    const tip = escapeHtml(`${formatMonthLabel(item.monthKey)}: Income ${formatWholeUSD(item.income)} · Spent ${formatWholeUSD(item.expenses)} · Surplus ${formatWholeUSD(item.net)} (${formatPercent(item.savingsRate, 0)})`);

    if (sel) {
      const colX = cx - slotW * 0.46;
      const colW = slotW * 0.92;
      barsSvg += `<rect x="${f(colX)}" y="${pad.top - 18}" width="${f(colW)}" height="${plotH + 21}" rx="3" fill="#eee7d7" stroke="#d4c7ad"/><rect x="${f(colX)}" y="${pad.top - 18}" width="${f(colW)}" height="3" rx="1.5" fill="#c9a25b"/>`;
    }

    barsSvg += `<rect x="${f(cx - barW - gap / 2)}" y="${f(incY)}" width="${f(barW)}" height="${f(incH)}" rx="2" fill="${sel ? '#154a38' : '#3a7a62'}" data-tooltip="${tip}"/>`;
    barsSvg += `<rect x="${f(cx + gap / 2)}" y="${f(expY)}" width="${f(barW)}" height="${f(expH)}" rx="2" fill="${sel ? '#b54523' : '#d28265'}" data-tooltip="${tip}"/>`;
    if (sel) {
      barsSvg += `<text class="chart-bar-val" x="${f(cx - barW / 2 - gap / 2)}" y="${f(incY - 4.5)}" text-anchor="middle" fill="#154a38" font-size="12.5" font-weight="700">${formatCompactUSD(item.income)}</text>`;
      barsSvg += `<text class="chart-bar-val" x="${f(cx + barW / 2 + gap / 2)}" y="${f(expY - 4.5)}" text-anchor="middle" fill="#9c381b" font-size="12.5" font-weight="700">${formatCompactUSD(item.expenses)}</text>`;
    }
    barsSvg += `<text x="${f(cx)}" y="${H - 5}" text-anchor="middle" fill="${sel ? '#17231e' : '#3a4841'}" font-size="14" font-weight="${sel ? 700 : 600}">${label}</text>`;
  });

  const lineD = netPts.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)},${f(p.y)}`).join(' ');
  let lineSvg = `<path d="${lineD}" fill="none" stroke="#b57a1d" stroke-width="2.6" stroke-linejoin="round"/>`;
  let activeNet = 0;
  let activeLabel = '';

  for (const p of netPts) {
    const sel = p.item.monthKey === activeMonth;
    const tip = escapeHtml(`${formatMonthLabel(p.item.monthKey)} Net Surplus: ${formatUSD(p.item.net)} (${formatPercent(p.item.savingsRate)})`);
    lineSvg += `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${sel ? 5.5 : 3.8}" fill="#fdfbf6" stroke="#b57a1d" stroke-width="2.4" data-tooltip="${tip}"/>`;
    if (sel) {
      activeNet = p.item.net;
      activeLabel = formatMonthLabel(p.item.monthKey).split(' ')[0];
      const by = Math.min(pad.top + plotH - 24, p.y + 9);
      lineSvg += `<g class="chart-surplus-pill"><rect x="${f(p.x - 40)}" y="${f(by)}" width="80" height="22" rx="3" fill="#fdfbf6" stroke="#b57a1d" stroke-width="1.6"/><text x="${f(p.x)}" y="${f(by + 15.5)}" text-anchor="middle" fill="#683d03" font-size="14" font-weight="700">+${formatWholeUSD(p.item.net)}</text></g>`;
    }
  }

  return `<div class="chart-box"><svg class="chart-svg" viewBox="0 0 ${W} ${H}" font-family="var(--font-sans)" role="img" aria-label="Six-month household income, spending, and net surplus chart">${gridSvg}${barsSvg}${lineSvg}</svg><div class="chart-legend"><span class="legend-item"><span class="legend-swatch" style="background:#154a38"></span>Income</span><span class="legend-item"><span class="legend-swatch" style="background:#b54523"></span>Spending</span><span class="legend-item"><span class="legend-line" style="background:#b57a1d"></span>Net Surplus</span>${activeLabel ? `<span class="legend-callout">${escapeHtml(activeLabel)}: <strong>+${formatWholeUSD(activeNet)}</strong></span>` : ''}</div></div>`;
}

export function renderCategoryDonutChart(breakdown, totalSpent) {
  const W = 540;
  const H = 176;
  const cx = 92;
  const cy = 88;
  const r = 61;
  const stroke = 22;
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
      const ly = 18 + idx * 20;
      legend += `<g data-tooltip="${tip}"><rect x="200" y="${ly - 9}" width="10" height="10" rx="2" fill="${item.color}"/><text x="217" y="${ly}" fill="#17231e" font-size="12" font-weight="600">${escapeHtml(item.name)}</text><text x="458" y="${ly}" text-anchor="end" fill="#17231e" font-size="12" font-weight="700">${formatWholeUSD(item.spent)}</text><text x="524" y="${ly}" text-anchor="end" fill="#4a5851" font-size="12" font-weight="600">${formatPercent(share, 0)}</text></g>`;
    }
  });

  return `<div class="chart-box"><svg class="chart-svg" viewBox="0 0 ${W} ${H}" font-family="var(--font-sans)" role="img" aria-label="Category spending breakdown donut chart"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ece5d8" stroke-width="${stroke}"/>${arcs}<text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="#4a5851" font-size="10" font-weight="700" letter-spacing="0.06em">TOTAL SPENT</text><text x="${cx}" y="${cy + 17}" text-anchor="middle" fill="#17231e" font-size="19" font-weight="700" font-family="var(--font-serif)">${formatWholeUSD(totalSpent)}</text>${legend}</svg></div>`;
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
  const H = 160;
  const pad = { top: 16, right: 16, bottom: 24, left: 42 };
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
    bars += `<rect x="${f(cx - barW / 2)}" y="${f(y)}" width="${f(barW)}" height="${f(h)}" rx="2" fill="${fill}" data-tooltip="${tip}"/><text x="${f(cx)}" y="${f(y - 5)}" text-anchor="middle" fill="#17231e" font-size="11.5" font-weight="700">${Math.round(s.savingsRate * 100)}%</text><text x="${f(cx)}" y="${H - 6}" text-anchor="middle" fill="${sel ? '#17231e' : '#4a5851'}" font-size="12" font-weight="${sel ? 700 : 600}">${formatMonthLabel(s.monthKey).split(' ')[0]}</text>`;
  });

  const targetY = yOf(targetRate);
  const targetLine = `<line x1="${pad.left}" y1="${f(targetY)}" x2="${W - pad.right}" y2="${f(targetY)}" stroke="#b54523" stroke-width="1.6" stroke-dasharray="5 3"/><rect x="${f(W - pad.right - 64)}" y="${f(targetY - 17)}" width="62" height="15" rx="2" fill="#fdfbf6" stroke="#dfbbb0"/><text x="${f(W - pad.right - 33)}" y="${f(targetY - 6)}" text-anchor="middle" fill="#b54523" font-size="9.8" font-weight="700">Goal ${Math.round(targetRate * 100)}%</text>`;

  return `<div class="chart-box"><svg class="chart-svg" viewBox="0 0 ${W} ${H}" font-family="var(--font-sans)" role="img" aria-label="Monthly household savings rate versus target">${grid}${bars}${targetLine}</svg></div>`;
}
