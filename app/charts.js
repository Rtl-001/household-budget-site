import { escapeHtml, formatCompactUSD, formatMonthLabel, formatPercent, formatUSD, formatWholeUSD } from './format.js';

export function renderCashflowChart(series, activeMonth) {
  const W = 640;
  const H = 158;
  const pad = { top: 22, right: 14, bottom: 21, left: 46 };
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

export function renderSparkline(values, strokeColor = '#1e5643') {
  if (!values || values.length < 2) return '';
  const W = 72;
  const H = 22;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const coords = values.map((v, i) => ({
    x: (3 + (i / (values.length - 1)) * (W - 7)).toFixed(1),
    y: (H - 4 - ((v - min) / span) * (H - 8)).toFixed(1),
  }));
  const pts = coords.map((p) => `${p.x},${p.y}`).join(' ');
  const last = coords[coords.length - 1];
  const area = `M${coords[0].x},${H - 1} L${pts.replace(/ /g, ' L')} L${last.x},${H - 1} Z`;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${area}" fill="${strokeColor}" opacity="0.12"/><polyline points="${pts}" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${last.x}" cy="${last.y}" r="2.4" fill="${strokeColor}"/></svg>`;
}
