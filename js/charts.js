// Gráficas SVG propias, sin librerías externas.
import { formatDate } from './format.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * points: [{date:'AAAA-MM-DD', value:number, label?}] ordenados o no.
 * Devuelve HTML con un SVG de línea y puntos, o texto si no hay datos.
 */
export function lineChart(points, { unit = '', height = 180 } = {}) {
  const pts = (points || [])
    .filter(p => p && Number.isFinite(p.value) && p.date)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (!pts.length) return '<p class="muted">Sin valores numéricos para graficar.</p>';
  if (pts.length === 1) {
    return `<p class="muted">Un solo valor: <strong>${esc(pts[0].value)} ${esc(unit)}</strong> el ${esc(formatDate(pts[0].date))}.</p>`;
  }
  const W = 640, H = height, padL = 52, padR = 14, padT = 14, padB = 34;
  const values = pts.map(p => p.value);
  let min = Math.min(...values), max = Math.max(...values);
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  min -= span * 0.08; max += span * 0.08;
  const x = i => padL + (i / (pts.length - 1)) * (W - padL - padR);
  const y = v => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const circles = pts.map((p, i) =>
    `<circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="3.5" class="chart-dot"><title>${esc(formatDate(p.date))}: ${esc(p.value)} ${esc(unit)}</title></circle>`).join('');
  const grid = [0, 0.5, 1].map(f => {
    const v = min + f * (max - min);
    return `<line x1="${padL}" x2="${W - padR}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="chart-grid"/>
      <text x="${padL - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" class="chart-label">${esc(Math.round(v * 100) / 100)}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfica de evolución">
    ${grid}
    <polyline points="${line}" class="chart-line" fill="none"/>
    ${circles}
    <text x="${padL}" y="${H - 8}" class="chart-label">${esc(formatDate(pts[0].date))}</text>
    <text x="${W - padR}" y="${H - 8}" text-anchor="end" class="chart-label">${esc(formatDate(pts[pts.length - 1].date))}</text>
  </svg>`;
}
