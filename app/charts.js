import { escapeHtml, formatCompactUSD, formatMonthLabel, formatPercent, formatUSD, formatWholeUSD } from './format.js';

export function renderCashflowChart(series, activeMonth) {
  const W = 580;
  const H = 136;
  const pad = { top: 19, right: 14, bottom: 20, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxVal = Math.max(10000, ...series.map((s) => Math.max(s.income, s.expenses)));
  const niceMax = Math.ceil(maxVal / 2000) * 2000;
  const yOf = (v) => pad.top + plotH - (Math.max(0, v) / niceMax) * plotH;

  const gridSteps = 4;
  let gridSvg = '';
  for (let i = 0; i <= gridSteps; i++) {
    const val = (niceMax / gridSteps) * i;
    const y = yOf(val);
    const isMid = i === 1 || i === 3;
    gridSvg += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${i === 0 ? '#bfb4a0' : '#e5ded1'}" stroke-width="${i === 0 ? 1.2 : 1}" ${i > 0 ? 'stroke-dasharray="3 3"' : ''}/>`;
    gridSvg += `<text class="${isMid ? 'chart-mid-tick' : ''}" x="${pad.left - 7}" y="${(y + 4.5).toFixed(1)}" text-anchor="end" fill="#3a4841" font-size="13.5" font-weight="600" font-family="var(--font-sans)">${formatCompactUSD(val)}</text>`;
  }

  const slotW = plotW / series.length;
  const barW = Math.min(25, slotW * 0.28);
  const gap = 4;
  let barsSvg = '';
  const netPts = [];

  series.forEach((item, idx) => {
    const cx = pad.left + slotW * idx + slotW / 2;
    const isSelected = item.monthKey === activeMonth;
    const incH = (item.income / niceMax) * plotH;
    const expH = (item.expenses / niceMax) * plotH;
    const incY = pad.top + plotH - incH;
    const expY = pad.top + plotH - expH;
    const netY = yOf(Math.max(0, item.net));
    netPts.push({ x: cx, y: netY, item });

    const label = formatMonthLabel(item.monthKey).split(' ')[0];
    const tip = escapeHtml(
      `${formatMonthLabel(item.monthKey)}: Income ${formatWholeUSD(item.income)} · Spent ${formatWholeUSD(item.expenses)} · Surplus ${formatWholeUSD(item.net)} (${formatPercent(item.savingsRate, 0)})`
    );

    if (isSelected) {
      barsSvg += `<rect x="${(cx - slotW * 0.45).toFixed(1)}" y="${pad.top - 16}" width="${(slotW * 0.9).toFixed(1)}" height="${plotH + 20}" rx="3" fill="#ece4d4" stroke="#d5cab4" stroke-width="1"/>`;
    }

    barsSvg += `<rect x="${(cx - barW - gap / 2).toFixed(1)}" y="${incY.toFixed(1)}" width="${barW.toFixed(1)}" height="${incH.toFixed(1)}" rx="2" fill="${isSelected ? '#154a38' : '#2a6b54'}" data-tooltip="${tip}"/>`;
    barsSvg += `<rect x="${(cx + gap / 2).toFixed(1)}" y="${expY.toFixed(1)}" width="${barW.toFixed(1)}" height="${expH.toFixed(1)}" rx="2" fill="${isSelected ? '#b54523' : '#cb7253'}" data-tooltip="${tip}"/>`;
    if (isSelected) {
      barsSvg += `<text class="chart-bar-val" x="${(cx - barW / 2 - gap / 2).toFixed(1)}" y="${(incY - 4).toFixed(1)}" text-anchor="middle" fill="#154a38" font-size="11" font-weight="700" font-family="var(--font-sans)">${formatCompactUSD(item.income)}</text>`;
      barsSvg += `<text class="chart-bar-val" x="${(cx + barW / 2 + gap / 2).toFixed(1)}" y="${(expY - 4).toFixed(1)}" text-anchor="middle" fill="#9c381b" font-size="11" font-weight="700" font-family="var(--font-sans)">${formatCompactUSD(item.expenses)}</text>`;
    }
    barsSvg += `<text x="${cx.toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="${isSelected ? '#17231e' : '#3a4841'}" font-size="13.5" font-weight="${isSelected ? '700' : '600'}" font-family="var(--font-sans)">${label}</text>`;
  });

  const lineD = netPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  let lineSvg = `<path d="${lineD}" fill="none" stroke="#b57a1d" stroke-width="2.6" stroke-linejoin="round"/>`;
  let activeNet = 0;
  let activeLabel = '';
  for (const p of netPts) {
    const isSelected = p.item.monthKey === activeMonth;
    const tip = escapeHtml(`${formatMonthLabel(p.item.monthKey)} Net Surplus: ${formatUSD(p.item.net)} (${formatPercent(p.item.savingsRate)})`);
    lineSvg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isSelected ? 5.2 : 3.8}" fill="#fdfbf6" stroke="#b57a1d" stroke-width="2.3" data-tooltip="${tip}"/>`;
    if (isSelected) {
      activeNet = p.item.net;
      activeLabel = formatMonthLabel(p.item.monthKey).split(' ')[0];
      const badgeLabel = `+${formatWholeUSD(p.item.net)}`;
      const bx = p.x - 36;
      const by = Math.min(pad.top + plotH - 23, p.y + 10);
      lineSvg += `<g class="chart-surplus-pill"><rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="72" height="22" rx="3" fill="#fdfbf6" stroke="#b57a1d" stroke-width="1.5"/><text x="${p.x.toFixed(1)}" y="${(by + 15.5).toFixed(1)}" text-anchor="middle" fill="#683d03" font-size="13" font-weight="700" font-family="var(--font-sans)">${badgeLabel}</text></g>`;
    }
  }

  return `
    <div class="chart-box">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Six-month household income, spending, and net surplus chart">
        ${gridSvg}
        ${barsSvg}
        ${lineSvg}
      </svg>
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-swatch" style="background:#1e5643"></span>Income</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#b54523"></span>Spending</span>
        <span class="legend-item"><span class="legend-line" style="background:#b57a1d"></span>Net Surplus</span>
        ${activeLabel ? `<span class="legend-callout">${escapeHtml(activeLabel)}: <strong>+${formatWholeUSD(activeNet)}</strong></span>` : ''}
      </div>
    </div>
  `;
}

export function renderCategoryDonutChart(breakdown, totalSpent) {
  const W = 540;
  const H = 198;
  const cx = 98;
  const cy = 99;
  const r = 68;
  const stroke = 24;
  const circ = 2 * Math.PI * r;

  const activeItems = breakdown.filter((b) => b.spent > 0);
  let offset = 0;
  let arcs = '';
  let legend = '';

  activeItems.forEach((item, idx) => {
    const share = totalSpent > 0 ? item.spent / totalSpent : 0;
    const segLen = Math.max(0, share * circ - 1.5);
    const tip = escapeHtml(`${item.name}: ${formatUSD(item.spent)} (${formatPercent(share)})`);
    arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${item.color}" stroke-width="${stroke}" stroke-dasharray="${segLen.toFixed(2)} ${(circ - segLen).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" data-tooltip="${tip}"/>`;
    offset += share * circ;

    if (idx < 8) {
      const ly = 21 + idx * 22;
      legend += `
        <g data-tooltip="${tip}">
          <rect x="210" y="${ly - 9}" width="10" height="10" rx="2" fill="${item.color}"/>
          <text x="227" y="${ly}" fill="#17231e" font-size="12" font-weight="600" font-family="var(--font-sans)">${escapeHtml(item.name)}</text>
          <text x="458" y="${ly}" text-anchor="end" fill="#17231e" font-size="12" font-weight="700" font-family="var(--font-sans)">${formatWholeUSD(item.spent)}</text>
          <text x="524" y="${ly}" text-anchor="end" fill="#4a5851" font-size="12" font-weight="600" font-family="var(--font-sans)">${formatPercent(share, 0)}</text>
        </g>
      `;
    }
  });

  return `
    <div class="chart-box">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Category spending breakdown donut chart">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ece5d8" stroke-width="${stroke}"/>
        ${arcs}
        <text x="${cx}" y="${cy - 5}" text-anchor="middle" fill="#4a5851" font-size="10.5" font-weight="700" letter-spacing="0.06em" font-family="var(--font-sans)">TOTAL SPENT</text>
        <text x="${cx}" y="${cy + 18}" text-anchor="middle" fill="#17231e" font-size="20" font-weight="700" font-family="var(--font-serif)">${formatWholeUSD(totalSpent)}</text>
        ${legend}
      </svg>
    </div>
  `;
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

  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const val = (yMax / 4) * i;
    const y = yOf(val);
    grid += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${i === 0 ? '#bfb4a0' : '#e5ded1'}" stroke-width="1" ${i > 0 ? 'stroke-dasharray="3 3"' : ''}/>`;
    grid += `<text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#4a5851" font-size="11.5" font-weight="600" font-family="var(--font-sans)">${formatCompactUSD(val)}</text>`;
  }

  for (const dayTick of [1, 7, 14, 21, daysInMonth]) {
    const x = xOf(dayTick);
    grid += `<text x="${x.toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="#4a5851" font-size="11.5" font-weight="600" font-family="var(--font-sans)">Day ${dayTick}</text>`;
  }

  const idealLine = `<line x1="${xOf(1).toFixed(1)}" y1="${yOf(0).toFixed(1)}" x2="${xOf(daysInMonth).toFixed(1)}" y2="${yOf(budgetTotal).toFixed(1)}" stroke="#8c9690" stroke-width="1.6" stroke-dasharray="5 4"/>`;
  const budgetCapLine = `<line x1="${pad.left}" y1="${yOf(budgetTotal).toFixed(1)}" x2="${W - pad.right}" y2="${yOf(budgetTotal).toFixed(1)}" stroke="#b57a1d" stroke-width="1.2" stroke-dasharray="2 3"/>`;

  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.day).toFixed(1)},${yOf(p.cumulative).toFixed(1)}`).join(' ');
  const last = points[points.length - 1] || { day: 1, cumulative: 0 };
  const areaD = `${pathD} L${xOf(last.day).toFixed(1)},${yOf(0).toFixed(1)} L${xOf(1).toFixed(1)},${yOf(0).toFixed(1)} Z`;

  const dots = points
    .filter((p) => p.daily > 0 || p.day === last.day)
    .map((p) => {
      const tip = escapeHtml(`Day ${p.day}: +${formatUSD(p.daily)} · Cumulative ${formatUSD(p.cumulative)}`);
      return `<circle cx="${xOf(p.day).toFixed(1)}" cy="${yOf(p.cumulative).toFixed(1)}" r="${p.day === last.day ? 4.5 : 3}" fill="#1e5643" stroke="#fdfbf6" stroke-width="1.5" data-tooltip="${tip}"/>`;
    })
    .join('');

  return `
    <div class="chart-box">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative monthly spending pace versus budget guideline">
        ${grid}
        ${budgetCapLine}
        ${idealLine}
        <path d="${areaD}" fill="rgba(30, 86, 67, 0.11)"/>
        <path d="${pathD}" fill="none" stroke="#1e5643" stroke-width="2.4" stroke-linejoin="round"/>
        ${dots}
      </svg>
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-line" style="background:#1e5643"></span>Actual Cumulative Spend</span>
        <span class="legend-item"><span class="legend-line" style="background:#8c9690"></span>Even Daily Pace</span>
        <span class="legend-item"><span class="legend-line" style="background:#b57a1d"></span>Monthly Budget Cap (${formatWholeUSD(budgetTotal)})</span>
      </div>
    </div>
  `;
}

export function renderSavingsRateChart(series, targetRate, activeMonth) {
  const W = 540;
  const H = 178;
  const pad = { top: 18, right: 16, bottom: 26, left: 42 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxPct = Math.max(0.45, ...series.map((s) => s.savingsRate + 0.05));
  const yOf = (r) => pad.top + plotH - (Math.max(0, r) / maxPct) * plotH;

  let grid = '';
  for (const pct of [0, 0.15, 0.30, 0.45]) {
    if (pct > maxPct + 0.01) continue;
    const y = yOf(pct);
    grid += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${pct === 0 ? '#bfb4a0' : '#e5ded1'}" stroke-width="1"/>`;
    grid += `<text x="${pad.left - 7}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#4a5851" font-size="11.5" font-weight="600" font-family="var(--font-sans)">${Math.round(pct * 100)}%</text>`;
  }

  const slotW = plotW / series.length;
  const barW = Math.min(44, slotW * 0.56);
  let bars = '';
  series.forEach((s, idx) => {
    const cx = pad.left + slotW * idx + slotW / 2;
    const h = Math.max(2, (Math.max(0, s.savingsRate) / maxPct) * plotH);
    const y = pad.top + plotH - h;
    const isSel = s.monthKey === activeMonth;
    const meets = s.savingsRate >= targetRate;
    const fill = isSel ? '#17342b' : meets ? '#2a6b54' : '#b57a1d';
    const tip = escapeHtml(`${formatMonthLabel(s.monthKey)}: ${formatPercent(s.savingsRate)} saved (${formatWholeUSD(s.net)})`);
    bars += `<rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${fill}" data-tooltip="${tip}"/>`;
    bars += `<text x="${cx.toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" fill="#17231e" font-size="11.5" font-weight="700" font-family="var(--font-sans)">${Math.round(s.savingsRate * 100)}%</text>`;
    bars += `<text x="${cx.toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${isSel ? '#17231e' : '#4a5851'}" font-size="12" font-weight="${isSel ? '700' : '600'}" font-family="var(--font-sans)">${formatMonthLabel(s.monthKey).split(' ')[0]}</text>`;
  });

  const targetY = yOf(targetRate);
  const targetLine = `
    <line x1="${pad.left}" y1="${targetY.toFixed(1)}" x2="${W - pad.right}" y2="${targetY.toFixed(1)}" stroke="#b54523" stroke-width="1.6" stroke-dasharray="5 3"/>
    <rect x="${(W - pad.right - 64).toFixed(1)}" y="${(targetY - 17).toFixed(1)}" width="62" height="15" rx="2" fill="#fdfbf6" stroke="#dfbbb0" stroke-width="1"/>
    <text x="${(W - pad.right - 33).toFixed(1)}" y="${(targetY - 6).toFixed(1)}" text-anchor="middle" fill="#b54523" font-size="9.8" font-weight="700" font-family="var(--font-sans)">Goal ${Math.round(targetRate * 100)}%</text>
  `;

  return `
    <div class="chart-box">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly household savings rate versus target">
        ${grid}
        ${bars}
        ${targetLine}
      </svg>
    </div>
  `;
}

export function renderSparkline(values, strokeColor = '#1e5643') {
  if (!values || values.length < 2) return '';
  const W = 72;
  const H = 22;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = values.map((v, i) => ({
    x: 3 + (i / (values.length - 1)) * (W - 7),
    y: H - 4 - ((v - min) / span) * (H - 8),
  }));
  const pts = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const last = coords[coords.length - 1];
  const area = `M${coords[0].x.toFixed(1)},${H - 1} L${pts.replace(/ /g, ' L')} L${last.x.toFixed(1)},${H - 1} Z`;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${area}" fill="${strokeColor}" opacity="0.12"/><polyline points="${pts}" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="2.4" fill="${strokeColor}"/></svg>`;
}
