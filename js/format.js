// Formato visible: fechas siempre DD/MM/AAAA. Internamente se guardan como
// vienen en la copia (AAAA-MM-DD), sin reescribirlas.

export function formatDate(value) {
  if (value === null || value === undefined || value === '') return 'sin dato';
  const s = String(value).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return s.slice(0, 10);
  const d = new Date(s);
  if (!Number.isNaN(d.getTime()) && /\d/.test(s)) {
    const pad = x => String(x).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }
  return s;
}

export function formatDateTime(dateValue, timeValue) {
  const d = formatDate(dateValue);
  const t = timeValue ? String(timeValue).slice(0, 5) : '';
  return t ? `${d} · ${t}` : d;
}

/** Fecha de hoy en formato interno AAAA-MM-DD (para guardar, no para mostrar). */
export function todayIso(d = new Date()) {
  const pad = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function nowTime(d = new Date()) {
  const pad = x => String(x).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function showValue(v) {
  if (v === null || v === undefined || v === '') return 'sin dato';
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  return String(v);
}

export function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Enlace a adjunto en Drive si el registro lo trae; nunca se inventa. */
export function driveLink(record) {
  if (!record || typeof record !== 'object') return null;
  for (const k of ['driveWebUrl', 'enlaceDrive', 'driveReportUri', 'driveUrl']) {
    const v = record[k];
    if (typeof v === 'string' && /^https?:\/\//i.test(v.trim())) return v.trim();
  }
  return null;
}
