import { escapeHtml, formatMonthLabel, formatPercent, formatUSD } from './format.js';

export function renderFundFlowChart(flow, monthKey) {
  const W = 656, H = 246, poolX = 304, poolW = 16, poolH = 150, poolTop = 58;
  const lx = 194, lw = 10, rx = 426, rw = 11, minY = 40, maxY = 238;
  const total = Math.max(1, flow.income, flow.outcomeTotal);
  const f = (n) => n.toFixed(1);

  const place = (items, minPitch) => {
    const n = items.length;
    if (!n) return [];
    const bandH = items.map((it) => (it.amount / total) * poolH);
    const rawH = bandH.map((b) => Math.max(4, b));
    const gap = n > 1 ? Math.min(18, Math.max(6, (maxY - minY - rawH.reduce((s, h) => s + h, 0)) / (n - 1))) : 0;
    const cy = [];
    let cur = minY;
    for (let i = 0; i < n; i++) {
      const h = rawH[i];
      cy.push(i ? Math.max(cy[i - 1] + minPitch, cur + h / 2) : Math.max(minY + Math.max(h / 2, 11), cur + h / 2));
      cur = cy[i] + h / 2 + gap;
    }
    const lastHalf = Math.max(rawH[n - 1] / 2, 12);
    if (cy[n - 1] + lastHalf > maxY) {
      cy[n - 1] = maxY - lastHalf;
      for (let i = n - 2; i >= 0; i--) cy[i] = Math.min(cy[i], cy[i + 1] - Math.max(minPitch, (rawH[i] + rawH[i + 1]) / 2 + 4));
    }
    const shift = (minY + maxY - (cy[0] - rawH[0] / 2 + cy[n - 1] + rawH[n - 1] / 2)) / 2;
    return items.map((it, i) => ({ ...it, y: cy[i] + shift - rawH[i] / 2, h: rawH[i], cy: cy[i] + shift, bandH: bandH[i] }));
  };

  const curve = (x0, a0, b0, x1, a1, b1) => {
    const mx = f((x0 + x1) / 2);
    return `M${f(x0)},${f(a0)} C${mx},${f(a0)} ${mx},${f(a1)} ${f(x1)},${f(a1)} L${f(x1)},${f(b1)} C${mx},${f(b1)} ${mx},${f(b0)} ${f(x0)},${f(b0)} Z`;
  };

  let rib = '', bars = '', lbl = '', pyL = poolTop, pyR = poolTop;

  for (const s of place(flow.sources, 30)) {
    const pTop = pyL;
    pyL += s.bandH;
    const vb = Math.max(2.6, s.bandH) / 2;
    const tip = escapeHtml(`${s.label}: ${formatUSD(s.amount)} (${formatPercent(flow.income > 0 ? s.amount / flow.income : 0)} of income)`);
    rib += `<path d="${curve(lx + lw, s.cy - vb, s.cy + vb, poolX, pTop, pyL)}" fill="${s.color}" fill-opacity="0.24" data-tooltip="${tip}"/>`;
    bars += `<rect x="${lx}" y="${f(s.y)}" width="${lw}" height="${f(s.h)}" rx="2" fill="${s.color}" data-tooltip="${tip}"/>`;
    if (s.h < 9) lbl += `<line x1="${lx - 1}" y1="${f(s.cy)}" x2="${lx - 8}" y2="${f(s.cy)}" stroke="${s.color}" stroke-width="1.2"/>`;
    lbl += `<text x="${lx - (s.h < 9 ? 11 : 8)}" y="${f(s.cy + 4.5)}" text-anchor="end" font-size="13" fill="#17231e" data-tooltip="${tip}"><tspan font-weight="600" fill="#2c3a34">${escapeHtml(s.label)} </tspan><tspan font-weight="700">${formatUSD(s.amount)}</tspan></text>`;
  }

  for (const o of place(flow.outcomes, 28)) {
    const pTop = pyR;
    pyR += o.bandH;
    const vb = Math.max(2.6, o.bandH) / 2;
    const tip = escapeHtml(`${o.label}: ${formatUSD(o.amount)} (${formatPercent(flow.income > 0 ? o.amount / flow.income : 0)} of income)`);
    const due = o.kind === 'due';
    const fill = due ? 'url(#hb-due-hatch)' : o.color;
    rib += `<path d="${curve(poolX + poolW, pTop, pyR, rx, o.cy - vb, o.cy + vb)}" fill="${fill}"${due ? ' stroke="#b54523" stroke-opacity="0.55" stroke-width="0.9"' : ` fill-opacity="${o.kind === 'safe' ? 0.42 : o.kind === 'goal' ? 0.32 : 0.26}"`} data-tooltip="${tip}"/>`;
    bars += `<rect x="${rx}" y="${f(o.y)}" width="${rw}" height="${f(o.h)}" rx="${due ? 1.5 : 2}" fill="${fill}"${due ? ' stroke="#b54523" stroke-width="1.1"' : ''} data-tooltip="${tip}"/>`;
    const tx = rx + rw + (o.h < 9 ? 12 : 8);
    if (o.h < 9) lbl += `<line x1="${rx + rw + 1}" y1="${f(o.cy)}" x2="${rx + rw + 9}" y2="${f(o.cy)}" stroke="#b54523" stroke-width="1.2" stroke-dasharray="2 1.5"/>`;
    if (o.kind === 'safe') {
      lbl += `<rect x="${tx - 5}" y="${f(o.cy - 11.5)}" width="166" height="23" rx="3" fill="#e6efe9" stroke="#1e5643" data-tooltip="${tip}"/>`;
      lbl += `<text x="${tx + 2}" y="${f(o.cy + 4.5)}" font-size="13.2" font-weight="700" fill="#154a38" data-tooltip="${tip}">${escapeHtml(o.label)} ${formatUSD(o.amount)}</text>`;
    } else {
      lbl += `<text x="${tx}" y="${f(o.cy + 4.5)}" font-size="13" fill="#17231e" data-tooltip="${tip}"><tspan font-weight="600" fill="#2c3a34">${escapeHtml(o.label)} </tspan><tspan font-weight="700"${due ? ' fill="#9c381b"' : ''}>${formatUSD(o.amount)}</tspan></text>`;
    }
  }

  const cx = poolX + poolW / 2;
  const fullMonth = escapeHtml(formatMonthLabel(monthKey, true));
  const cTip = escapeHtml(`${formatMonthLabel(monthKey, true)} Total Household Income: ${formatUSD(flow.income)}`);
  return `<div class="chart-box"><svg class="chart-svg flow-svg" viewBox="0 0 ${W} ${H}" font-family="var(--font-sans)" role="img" aria-label="Every dollar accounted income flow for ${fullMonth}"><defs><pattern id="hb-due-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="8" height="8" fill="#f7d9cf"/><rect width="4" height="8" fill="#b54523"/></pattern></defs><text x="${lx + lw}" y="15" text-anchor="end" fill="#4a5851" font-size="10.2" font-weight="700" letter-spacing="0.08em">INCOME SOURCES</text><text x="${rx}" y="15" fill="#4a5851" font-size="10.2" font-weight="700" letter-spacing="0.08em">ALLOCATION &amp; OUTCOMES</text><text x="${cx}" y="13" text-anchor="middle" fill="#4a5851" font-size="10.2" font-weight="700" letter-spacing="0.08em">TOTAL INCOME</text><text x="${cx}" y="31" text-anchor="middle" fill="#17231e" font-size="15.5" font-weight="700" font-family="var(--font-serif)">${formatUSD(flow.income)}</text><line x1="${cx}" y1="36" x2="${cx}" y2="${poolTop - 3}" stroke="#c9a25b" stroke-width="1.3"/>${rib}<rect x="${poolX}" y="${poolTop}" width="${poolW}" height="${poolH}" rx="2.5" fill="#17342b" data-tooltip="${cTip}"/><rect x="${poolX}" y="${poolTop}" width="${poolW}" height="3.5" rx="1.5" fill="#c9a25b"/>${bars}${lbl}</svg></div>`;
}

export function renderSparkline(values, strokeColor = '#1e5643') {
  if (!values || values.length < 2) return '';
  const W = 72, H = 22, min = Math.min(...values), span = Math.max(...values) - min || 1;
  const coords = values.map((v, i) => ({
    x: (3 + (i / (values.length - 1)) * (W - 7)).toFixed(1),
    y: (H - 4 - ((v - min) / span) * (H - 8)).toFixed(1),
  }));
  const pts = coords.map((p) => `${p.x},${p.y}`).join(' ');
  const last = coords[coords.length - 1];
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M${coords[0].x},${H - 1} L${pts.replace(/ /g, ' L')} L${last.x},${H - 1} Z" fill="${strokeColor}" opacity="0.12"/><polyline points="${pts}" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${last.x}" cy="${last.y}" r="2.4" fill="${strokeColor}"/></svg>`;
}
