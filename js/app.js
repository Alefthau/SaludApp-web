// SaludApp web (fase 1). Programa vacío: sin datos de nadie, sin cuentas,
// sin red salvo los archivos del propio programa. Los datos viven en
// IndexedDB en este navegador y salen solo si exportas tu copia.
import { COLLECTIONS, parseImport, previewImport, buildExport, recordKey } from './backup.js';
import * as db from './db.js';
import { formatDate, formatDateTime, todayIso, nowTime, showValue, num, driveLink } from './format.js';
import { lineChart } from './charts.js';
import { t, setLang, getLang } from './i18n.js';

export const VERSION = '1.0.1';

const $ = sel => document.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let state = { collections: {}, singletons: {}, rootExtras: {}, activeUserId: null };
let pendingImport = null;

async function loadState() {
  state.collections = await db.getAllCollections();
  state.singletons = await db.getMeta('singletons', {});
  state.rootExtras = await db.getMeta('rootExtras', {});
  state.activeUserId = await db.getMeta('activeUserId', null);
}
const records = c => state.collections[c] || [];
const totalRecords = () => Object.values(state.collections).reduce((a, r) => a + r.length, 0);
const userId = () => state.activeUserId || records('patientProfiles')[0]?.userId || 'user_default';

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._h);
  toast._h = setTimeout(() => { el.hidden = true; }, 3500);
}

// --- Definición de secciones editables (fase 1) ------------------------------
// fields: [clave, etiqueta, tipo]  tipo: text|date|time|number|textarea|check|select:a|b
const F = {
  fecha: ['date', 'Fecha', 'date'], hora: ['time', 'Hora', 'time'], notas: ['notes', 'Notas', 'textarea'],
};
const SECTIONS = {
  citas: {
    title: 'Citas', collection: 'appointments', dateKey: 'date',
    fields: [F.fecha, F.hora, ['specialty', 'Especialidad', 'text'], ['doctor', 'Médico', 'text'],
      ['location', 'Lugar', 'text'], ['status', 'Estado', 'select:pending|completed|cancelled'],
      ['reasonForVisit', 'Motivo', 'textarea'], ['diagnosis', 'Diagnóstico', 'textarea'],
      ['treatmentPrescribed', 'Tratamiento o pauta', 'textarea'], ['followUpNotes', 'Pautas de seguimiento', 'textarea'],
      ['recordNumber', 'N.º de expediente', 'text'], ['contactName', 'Contacto', 'text'],
      ['contactPhone', 'Teléfono de contacto', 'text'], F.notas],
    titleOf: r => [r.specialty, r.doctor].filter(Boolean).join(' · ') || 'Cita',
    subOf: r => [formatDateTime(r.date, r.time), r.location, r.reasonForVisit].filter(Boolean).join(' — '),
  },
  pendientes: {
    title: 'Pendientes', collection: 'pendingAppointments', dateKey: 'originDate',
    fields: [['title', 'Título', 'text'], ['specialty', 'Especialidad', 'text'], ['doctor', 'Médico', 'text'],
      ['status', 'Estado', 'text'], ['dateText', 'Fecha (texto)', 'text'], ['nextAction', 'Siguiente paso', 'textarea'],
      ['originReport', 'Informe de origen', 'text'], ['originDate', 'Fecha de origen', 'date'], F.notas],
    titleOf: r => r.title || 'Pendiente',
    subOf: r => [r.specialty, r.status, r.dateText, r.nextAction].filter(Boolean).join(' — '),
  },
  medicos: {
    title: 'Médicos', collection: 'doctorAgendaContacts',
    fields: [['fullName', 'Nombre', 'text'], ['specialty', 'Especialidad', 'text'], ['phone', 'Teléfono', 'text'],
      ['phoneExtension', 'Extensión', 'text'], ['consultationCenter', 'Centro', 'text'], ['email', 'Correo', 'text'],
      ['consultationDaysHours', 'Días y horario de consulta', 'text'], ['roomOrOffice', 'Consulta / despacho', 'text'], F.notas],
    titleOf: r => r.fullName || 'Médico',
    subOf: r => [r.specialty, r.consultationCenter, r.phone].filter(Boolean).join(' — '),
  },
  constantes: {
    title: 'Constantes', collection: 'vitalSigns', dateKey: 'date',
    fields: [F.fecha, F.hora, ['bloodPressureSystolic', 'Tensión sistólica (mmHg)', 'number'],
      ['bloodPressureDiastolic', 'Tensión diastólica (mmHg)', 'number'], ['heartRate', 'Pulsaciones (lpm)', 'number'],
      ['glucose', 'Glucosa', 'number'], ['weight', 'Peso (kg)', 'number'], ['temperature', 'Temperatura (°C)', 'number'],
      ['oxygenLevel', 'Oxígeno (%)', 'number'], ['sleepHours', 'Horas de sueño', 'number'], F.notas],
    titleOf: r => formatDateTime(r.date, r.time),
    subOf: r => [
      r.bloodPressureSystolic ? `TA ${r.bloodPressureSystolic}/${r.bloodPressureDiastolic ?? '?'}` : '',
      r.heartRate ? `${r.heartRate} lpm` : '', r.weight ? `${r.weight} kg` : '',
      r.temperature ? `${r.temperature} °C` : '', r.oxygenLevel ? `SpO₂ ${r.oxygenLevel}%` : '',
      r.glucose ? `Glucosa ${r.glucose}` : '',
    ].filter(Boolean).join(' · '),
  },
  sintomas: {
    title: 'Síntomas', collection: 'symptomLogs', dateKey: 'date',
    fields: [F.fecha, F.hora, ['symptomName', 'Síntoma', 'text'], ['severity', 'Intensidad (0-10)', 'number'],
      ['bodyLocation', 'Zona del cuerpo', 'text'], ['duration', 'Duración', 'text'],
      ['triggers', 'Desencadenantes', 'text'], ['medicationOrRemedy', 'Remedio', 'text'],
      ['reliefLevel', 'Alivio', 'text'], ['painWalking', 'Dolor al caminar (0-10)', 'number'],
      ['painAtRest', 'Dolor en reposo (0-10)', 'number'], F.notas],
    titleOf: r => r.symptomName || 'Síntoma',
    subOf: r => [formatDateTime(r.date, r.time), r.severity !== undefined && r.severity !== '' ? `intensidad ${r.severity}` : '', r.bodyLocation].filter(Boolean).join(' — '),
  },
  medicacion: {
    title: 'Medicación', collection: 'medications',
    fields: [['name', 'Nombre', 'text'], ['dosage', 'Dosis', 'text'], ['frequency', 'Pauta', 'text'],
      ['description', 'Descripción', 'textarea'], ['active', 'Activa', 'check'], ['isChronic', 'Crónica', 'check'],
      ['startDate', 'Fecha de inicio', 'date'], ['endDate', 'Fecha de fin', 'date'],
      ['nextDispensationDate', 'Próxima dispensación', 'date'], ['remainingQuantity', 'Cantidad restante', 'number'],
      ['doseQuantity', 'Cantidad por toma', 'number'], ['alarmTime', 'Hora de aviso', 'time'], F.notas],
    titleOf: r => r.name || 'Medicamento',
    subOf: r => [r.dosage, r.frequency, r.active === false ? 'inactiva' : ''].filter(Boolean).join(' — '),
  },
  vacunas: {
    title: 'Vacunas', collection: 'vaccinationRecords', dateKey: 'dateAdministered',
    fields: [['vaccineName', 'Vacuna', 'text'], ['doseDescription', 'Dosis', 'text'],
      ['dateAdministered', 'Fecha de administración', 'date'], ['batchLot', 'Lote', 'text'],
      ['healthCenter', 'Centro', 'text'], ['administeredBy', 'Administrada por', 'text'],
      ['nextDueDate', 'Próxima dosis', 'date'], ['sideEffectsOrNotes', 'Efectos o notas', 'textarea']],
    titleOf: r => r.vaccineName || 'Vacuna',
    subOf: r => [formatDate(r.dateAdministered), r.doseDescription, r.nextDueDate ? `próxima ${formatDate(r.nextDueDate)}` : ''].filter(Boolean).join(' — '),
  },
  tratamientos: {
    title: 'Tratamientos especiales', collection: 'specialMedications', dateKey: 'administrationDate',
    fields: [['name', 'Nombre', 'text'], ['category', 'Categoría', 'text'], ['cycleNumber', 'Ciclo', 'text'],
      ['administrationDate', 'Fecha de administración', 'date'], ['administrationTime', 'Hora', 'time'],
      ['route', 'Vía', 'text'], ['dosage', 'Dosis', 'text'], ['hospitalCenter', 'Centro', 'text'],
      ['preMedication', 'Premedicación', 'text'], ['nextSessionDate', 'Próxima sesión', 'date'],
      ['sideEffectsOrToxicity', 'Efectos o toxicidad', 'textarea'], F.notas],
    titleOf: r => r.name || 'Tratamiento',
    subOf: r => [formatDate(r.administrationDate), r.dosage, r.nextSessionDate ? `próxima ${formatDate(r.nextSessionDate)}` : ''].filter(Boolean).join(' — '),
  },
  agua: {
    title: 'Agua', collection: 'hydrationLogs', dateKey: 'date',
    fields: [F.fecha, F.hora, ['amountMl', 'Cantidad (ml)', 'number'], ['drinkType', 'Bebida', 'text'], F.notas],
    titleOf: r => `${r.amountMl ?? 'sin dato'} ml`,
    subOf: r => [formatDateTime(r.date, r.time), r.drinkType].filter(Boolean).join(' — '),
  },
  sueno: {
    title: 'Sueño', collection: 'sleepLogs', dateKey: 'date',
    fields: [F.fecha, ['bedtime', 'Hora de acostarse', 'time'], ['wakeTime', 'Hora de levantarse', 'time'],
      ['durationHours', 'Duración (horas)', 'number'], ['sleepQuality', 'Calidad', 'text'],
      ['interruptions', 'Interrupciones', 'number'], ['awakeMinutes', 'Minutos despierto', 'number'], F.notas],
    titleOf: r => formatDate(r.date),
    subOf: r => [r.durationHours ? `${r.durationHours} h` : '', r.sleepQuality].filter(Boolean).join(' — '),
  },
  animo: {
    title: 'Ánimo', collection: 'moodLogs', dateKey: 'date',
    fields: [F.fecha, F.hora, ['moodScore', 'Ánimo (0-10)', 'number'], ['moodLabel', 'Etiqueta', 'text'],
      ['stressLevel', 'Estrés (0-10)', 'number'], ['energyLevel', 'Energía (0-10)', 'number'],
      ['factors', 'Factores', 'text'], F.notas],
    titleOf: r => r.moodLabel || (r.moodScore !== undefined ? `Ánimo ${r.moodScore}/10` : 'Ánimo'),
    subOf: r => formatDateTime(r.date, r.time),
  },
  calendario: {
    title: 'Calendario', collection: 'plannerEvents', dateKey: 'date',
    fields: [['title', 'Título', 'text'], F.fecha, F.hora, ['type', 'Tipo', 'text'],
      ['location', 'Lugar', 'text'], ['details', 'Detalles', 'textarea']],
    titleOf: r => r.title || 'Evento',
    subOf: r => [formatDateTime(r.date, r.time), r.location].filter(Boolean).join(' — '),
  },
  notas: {
    title: 'Notas', collection: 'userNotes',
    fields: [['title', 'Título', 'text'], ['body', 'Texto', 'textarea']],
    titleOf: r => r.title || 'Nota',
    subOf: r => String(r.body || '').slice(0, 120),
  },
  diario: {
    title: 'Diario personal', collection: 'personalDiaryEntries', dateKey: 'date',
    fields: [['title', 'Título', 'text'], F.fecha, ['body', 'Texto', 'textarea']],
    titleOf: r => r.title || formatDate(r.date),
    subOf: r => formatDate(r.date),
  },
  ejercicio: {
    title: 'Ejercicio', collection: 'exerciseSessions', dateKey: 'fecha',
    fields: [['fecha', 'Fecha', 'date'], ['plan_dia', 'Plan del día', 'text'], ['minutos', 'Minutos', 'number'],
      ['esfuerzo', 'Esfuerzo (0-10)', 'number'], ['fatiga_manana', 'Fatiga por la mañana', 'number'],
      ['hinchazon', 'Hinchazón', 'text'], ['sintomas', 'Síntomas', 'text'], ['semaforo', 'Semáforo', 'text'],
      ['notas', 'Notas', 'textarea']],
    titleOf: r => formatDate(r.fecha),
    subOf: r => [r.plan_dia, r.minutos ? `${r.minutos} min` : '', r.semaforo].filter(Boolean).join(' — '),
  },
  actividad: {
    title: 'Actividad', collection: 'activityLogs', dateKey: 'date',
    fields: [F.fecha, F.hora, ['activityType', 'Tipo de actividad', 'text'], ['steps', 'Pasos', 'number'],
      ['distanceKm', 'Distancia (km)', 'number'], ['durationSeconds', 'Duración (segundos)', 'number'],
      ['caloriesKcal', 'Calorías (kcal)', 'number'], ['cardioMinutes', 'Minutos cardio', 'number'], F.notas],
    titleOf: r => r.activityType || formatDate(r.date),
    subOf: r => [formatDate(r.date), r.steps ? `${r.steps} pasos` : '', r.distanceKm ? `${r.distanceKm} km` : ''].filter(Boolean).join(' — '),
  },
};

// Secciones fase 2: datos conservados y exportados, edición en camino.
const PRESERVED = {
  nutricion: { title: 'Nutrición', collections: ['nutritionLogs', 'nutritionFoodItems', 'recipes', 'nutritionProfiles'] },
  historial: { title: 'Historial clínico', collections: ['clinicalHistoryRecords', 'healthCategories'] },
  indices: { title: 'Índices', collections: ['biomarkerReferences'] },
  calidad: { title: 'Calidad de vida', collections: ['cycleLogs'] },
  mapa: { title: 'Mapa y rutas', collections: ['routeSessions', 'routePoints', 'poiUserFlags'] },
  enlaces: { title: 'Servicios y enlaces', collections: ['preventiveAlerts'] },
  noticias: { title: 'Noticias de salud', collections: ['healthNewsItems', 'followedDiseases'] },
  informes: { title: 'Informes e IA', collections: ['exerciseChecks', 'exerciseTests', 'medicalAppointmentHistory'] },
};

const COLLECTION_ROUTE = {};
for (const [route, def] of Object.entries(SECTIONS)) COLLECTION_ROUTE[def.collection] = route;
Object.assign(COLLECTION_ROUTE, {
  patientProfiles: 'ice', labReports: 'analiticas', biomarkers: 'analiticas',
  medicationIntakes: 'medicacion', medicationReminders: 'medicacion',
});
for (const [route, def] of Object.entries(PRESERVED)) {
  for (const c of def.collections) COLLECTION_ROUTE[c] = route;
}

const NAV = [
  ['', [['inicio', 'Inicio'], ['buscar', 'Buscador']]],
  ['Organización personal', [['calendario', 'Calendario'], ['notas', 'Notas'], ['diario', 'Diario personal']]],
  ['Ficha y citas', [['ice', 'Ficha ICE'], ['citas', 'Citas'], ['pendientes', 'Pendientes'], ['medicos', 'Médicos']]],
  ['Métricas', [['analiticas', 'Analíticas'], ['constantes', 'Constantes'], ['sintomas', 'Síntomas']]],
  ['Medicación', [['medicacion', 'Medicación'], ['vacunas', 'Vacunas'], ['tratamientos', 'Tratamientos especiales']]],
  ['Actividad y ejercicio', [['actividad', 'Actividad'], ['ejercicio', 'Ejercicio']]],
  ['Calidad de vida', [['agua', 'Agua'], ['nutricion', 'Nutrición'], ['animo', 'Ánimo'], ['sueno', 'Sueño'], ['calidad', 'Ciclo']]],
  ['Más', [['historial', 'Historial clínico'], ['indices', 'Índices'], ['mapa', 'Mapa y rutas'],
    ['enlaces', 'Servicios y enlaces'], ['noticias', 'Noticias de salud'], ['informes', 'Informes e IA']]],
  ['', [['respaldo', 'Respaldo'], ['ajustes', 'Ajustes']]],
];

function navCount(route) {
  if (SECTIONS[route]) return records(SECTIONS[route].collection).length;
  if (PRESERVED[route]) return PRESERVED[route].collections.reduce((a, c) => a + records(c).length, 0);
  if (route === 'analiticas') return records('labReports').length;
  if (route === 'ice') return records('patientProfiles').length;
  return null;
}

function renderNav(active) {
  $('#sideNav').innerHTML = NAV.map(([group, items]) =>
    (group ? `<h3>${esc(group)}</h3>` : '') + items.map(([route, label]) => {
      const n = navCount(route);
      return `<a href="#/${route}" class="${route === active ? 'active' : ''}">${esc(label)}${n ? `<span class="count">${n}</span>` : ''}</a>`;
    }).join('')
  ).join('');
}

function genericTitle(r) {
  for (const k of ['title', 'name', 'fullName', 'biomarkerName', 'vaccineName', 'symptomName', 'laboratory', 'specialty', 'nameEs', 'category']) {
    if (r[k]) return String(r[k]);
  }
  for (const k of ['date', 'fecha', 'sampleDate', 'dateAdministered', 'administrationDate']) {
    if (r[k]) return formatDate(r[k]);
  }
  return 'Registro';
}

function driveButton(r) {
  const url = driveLink(r);
  return url ? `<a class="btn secondary small" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(t('openDrive'))}</a>` : '';
}

// --- Formulario genérico: conserva los campos no editados --------------------
function openForm({ title, fields, record, onSave }) {
  const dlg = document.createElement('dialog');
  const values = record || {};
  dlg.innerHTML = `<form method="dialog" id="recForm">
    <h2 style="margin-top:0">${esc(title)}</h2>
    ${fields.map(([key, label, type]) => {
      const v = values[key];
      if (type === 'check') {
        return `<div class="checkrow"><input type="checkbox" name="${key}" id="f-${key}" ${v ? 'checked' : ''}><label for="f-${key}">${esc(label)}</label></div>`;
      }
      if (type.startsWith('select:')) {
        const opts = type.slice(7).split('|');
        return `<label for="f-${key}">${esc(label)}</label><select name="${key}" id="f-${key}">
          <option value="">sin dato</option>
          ${opts.map(o => `<option value="${esc(o)}" ${v === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}
          ${v && !opts.includes(v) ? `<option value="${esc(v)}" selected>${esc(v)}</option>` : ''}
        </select>`;
      }
      if (type === 'textarea') {
        return `<label for="f-${key}">${esc(label)}</label><textarea name="${key}" id="f-${key}">${esc(v ?? '')}</textarea>`;
      }
      const inputType = type === 'number' ? 'number' : type;
      const step = type === 'number' ? ' step="any"' : '';
      return `<label for="f-${key}">${esc(label)}</label><input type="${inputType}"${step} name="${key}" id="f-${key}" value="${esc(v ?? '')}">`;
    }).join('')}
    <div class="row" style="margin-top:1rem">
      <button type="submit" class="btn">${esc(t('save'))}</button>
      <button type="button" class="btn secondary" id="cancelBtn">${esc(t('cancel'))}</button>
    </div>
  </form>`;
  document.body.appendChild(dlg);
  dlg.showModal();
  dlg.querySelector('#cancelBtn').onclick = () => { dlg.close(); dlg.remove(); };
  dlg.querySelector('#recForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const out = { ...(record || {}) };
    for (const [key, , type] of fields) {
      if (type === 'check') out[key] = fd.get(key) === 'on';
      else if (type === 'number') { const n = num(fd.get(key)); out[key] = n; }
      else out[key] = String(fd.get(key) ?? '').trim();
    }
    dlg.close(); dlg.remove();
    await onSave(out);
  });
}

function newRecordDefaults(collection) {
  const r = { id: crypto.randomUUID(), userId: userId() };
  const now = Date.now();
  if (['medicationIntakes', 'vaccinationRecords', 'specialMedications', 'hydrationLogs', 'sleepLogs',
    'moodLogs', 'symptomLogs', 'activityLogs', 'exerciseSessions', 'doctorAgendaContacts'].includes(collection)) r.timestamp = now;
  if (collection === 'userNotes' || collection === 'personalDiaryEntries') { r.createdAt = now; r.updatedAt = now; }
  if (collection === 'plannerEvents') r.createdAt = now;
  if (collection === 'pendingAppointments') r.createdAt = now;
  return r;
}

async function saveRecord(collection, record, isNew) {
  const rec = isNew ? { ...newRecordDefaults(collection), ...record } : record;
  if (!rec.id) rec.id = crypto.randomUUID();
  if (collection === 'userNotes' || collection === 'personalDiaryEntries') rec.updatedAt = Date.now();
  await db.putRecord(collection, rec);
  await loadState();
  toast('Guardado en este navegador.');
  render();
}

async function removeRecord(collection, record) {
  if (!confirm(t('confirmDelete'))) return;
  await db.deleteRecord(collection, record);
  await loadState();
  toast('Registro borrado.');
  render();
}

function sortRecords(list, dateKey) {
  return [...list].sort((a, b) => {
    const da = String(a[dateKey] || a.date || a.fecha || ''), dbb = String(b[dateKey] || b.date || b.fecha || '');
    if (da !== dbb) return dbb.localeCompare(da);
    return String(b.time || b.hora || '').localeCompare(String(a.time || a.hora || ''));
  });
}

function recordCard(route, def, r) {
  const key = recordKey(def.collection, r);
  return `<article class="card">
    <h3>${esc(def.titleOf(r))}</h3>
    <p class="muted">${esc(def.subOf(r))}</p>
    <div class="row">
      <button class="btn secondary small" data-edit="${esc(key)}">${esc(t('edit'))}</button>
      <button class="btn danger small" data-del="${esc(key)}">${esc(t('del'))}</button>
      ${driveButton(r)}
    </div>
  </article>`;
}

function bindCards(route, def) {
  const byKey = new Map(records(def.collection).map(r => [recordKey(def.collection, r), r]));
  document.querySelectorAll('[data-edit]').forEach(btn => btn.onclick = () => {
    const r = byKey.get(btn.dataset.edit);
    openForm({ title: `${t('edit')} · ${def.title}`, fields: def.fields, record: r, onSave: out => saveRecord(def.collection, out, false) });
  });
  document.querySelectorAll('[data-del]').forEach(btn => btn.onclick = () => removeRecord(def.collection, byKey.get(btn.dataset.del)));
}

function listView(route, extraHtml = '', bindExtra = null) {
  const def = SECTIONS[route];
  const list = sortRecords(records(def.collection), def.dateKey);
  $('#app').innerHTML = `
    <div class="row spread"><h1>${esc(def.title)}</h1>
      <button class="btn" id="addBtn">+ ${esc(t('add'))}</button></div>
    ${extraHtml}
    ${list.length ? list.map(r => recordCard(route, def, r)).join('') : `<p class="muted">${esc(t('noRecords'))}</p>`}`;
  $('#addBtn').onclick = () => {
    const blank = {};
    for (const [key, , type] of def.fields) {
      if (key === 'date' || key === 'fecha') blank[key] = todayIso();
      if (key === 'time' || key === 'hora') blank[key] = nowTime();
      if (type === 'check') blank[key] = key === 'active';
    }
    openForm({ title: `${t('add')} · ${def.title}`, fields: def.fields, record: blank, onSave: out => saveRecord(def.collection, out, true) });
  };
  bindCards(route, def);
  if (bindExtra) bindExtra();
}

// --- Vistas especiales --------------------------------------------------------
function viewInicio() {
  const today = todayIso();
  const upcoming = records('appointments')
    .filter(a => String(a.date || '') >= today && a.status !== 'cancelled')
    .sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 3);
  const waterToday = records('hydrationLogs').filter(h => h.date === today)
    .reduce((a, h) => a + (num(h.amountMl) || 0), 0);
  const lastVital = sortRecords(records('vitalSigns'), 'date')[0];
  const kpis = [
    ['Citas próximas', upcoming.length], ['Medicación activa', records('medications').filter(m => m.active !== false).length],
    ['Analíticas', records('labReports').length], ['Agua hoy (ml)', waterToday],
    ['Pendientes', records('pendingAppointments').length], ['Registros totales', totalRecords()],
  ];
  $('#app').innerHTML = `
    <h1>Inicio</h1>
    <p class="notice">${esc(t('localOnly'))}</p>
    ${totalRecords() === 0 ? `<div class="card"><h3>Programa vacío</h3>
      <p>${esc(t('empty'))}</p>
      <div class="row"><a class="btn" href="#/respaldo">Importar copia del móvil</a></div></div>` : ''}
    <div class="grid">${kpis.map(([l, n]) => `<div class="kpi"><div class="num">${esc(n)}</div><div class="lbl">${esc(l)}</div></div>`).join('')}</div>
    ${upcoming.length ? `<h2>Próximas citas</h2>${upcoming.map(a =>
      `<article class="card"><h3>${esc([a.specialty, a.doctor].filter(Boolean).join(' · ') || 'Cita')}</h3>
       <p class="muted">${esc(formatDateTime(a.date, a.time))}${a.location ? ' — ' + esc(a.location) : ''}</p></article>`).join('')}` : ''}
    ${lastVital ? `<h2>Últimas constantes</h2><article class="card">
      <h3>${esc(formatDateTime(lastVital.date, lastVital.time))}</h3>
      <p class="muted">${esc(SECTIONS.constantes.subOf(lastVital))}</p></article>` : ''}`;
}

function viewBuscar() {
  $('#app').innerHTML = `<h1>Buscador</h1>
    <label for="q">Buscar en todos tus registros guardados en este navegador</label>
    <input id="q" type="search" placeholder="Ej.: una especialidad, un medicamento, una fecha…" autocomplete="off">
    <div id="results" style="margin-top:1rem"></div>`;
  const input = $('#q');
  input.focus();
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    const box = $('#results');
    if (q.length < 2) { box.innerHTML = '<p class="muted">Escribe al menos 2 letras.</p>'; return; }
    const hits = [];
    for (const [collection, list] of Object.entries(state.collections)) {
      for (const r of list) {
        const text = Object.entries(r)
          .filter(([k, v]) => typeof v === 'string' && !/base64/i.test(k) && v.length < 2000)
          .map(([, v]) => v).join(' ').toLowerCase();
        if (text.includes(q)) hits.push({ collection, r });
        if (hits.length >= 100) break;
      }
      if (hits.length >= 100) break;
    }
    box.innerHTML = hits.length ? hits.map(({ collection, r }) => {
      const route = COLLECTION_ROUTE[collection] || 'respaldo';
      return `<article class="card"><h3>${esc(genericTitle(r))}</h3>
        <p class="muted"><span class="badge">${esc(collection)}</span> ${esc(formatDate(r.date || r.fecha || r.sampleDate || ''))}</p>
        <div class="row"><a class="btn secondary small" href="#/${route}">Abrir sección</a>${driveButton(r)}</div></article>`;
    }).join('') : '<p class="muted">Sin resultados.</p>';
  });
}

const ICE_FIELDS = [
  ['fullName', 'Nombre completo', 'text'], ['birthDate', 'Fecha de nacimiento', 'date'],
  ['gender', 'Sexo', 'text'], ['bloodType', 'Grupo sanguíneo', 'text'],
  ['height', 'Altura', 'text'], ['allergies', 'Alergias', 'textarea'],
  ['chronicConditions', 'Enfermedades crónicas', 'textarea'],
  ['emergencyContactName', 'Contacto de emergencia', 'text'],
  ['emergencyContactPhone', 'Teléfono de emergencia', 'text'],
  ['emergencyContactRelation', 'Relación', 'text'],
  ['primaryDoctorName', 'Médico principal', 'text'], ['primaryDoctorPhone', 'Teléfono del médico', 'text'],
  ['healthInsurance', 'Seguro / mutualidad', 'text'], ['policyNumber', 'N.º de póliza', 'text'],
  ['organDonor', 'Donante de órganos', 'check'], ['medicalNotes', 'Notas médicas', 'textarea'],
];

function viewIce() {
  const profile = records('patientProfiles')[0];
  $('#app').innerHTML = `<h1>Ficha ICE</h1>
    <p class="notice">${esc(t('localOnly'))}</p>
    ${profile ? `<article class="card"><h3>${esc(profile.fullName || 'Sin nombre')}</h3>
      ${ICE_FIELDS.filter(([k]) => profile[k] !== undefined && profile[k] !== '')
        .map(([k, label, type]) => `<p><span class="muted">${esc(label)}:</span> ${esc(type === 'date' ? formatDate(profile[k]) : showValue(profile[k]))}</p>`).join('')}
      <div class="row"><button class="btn secondary small" id="editIce">${esc(t('edit'))}</button></div></article>`
    : `<p class="muted">${esc(t('noRecords'))}</p>
       <div class="row"><button class="btn" id="editIce">Crear ficha ICE</button></div>`}`;
  $('#editIce').onclick = () => openForm({
    title: 'Ficha ICE', fields: ICE_FIELDS, record: profile || {},
    onSave: async out => {
      const rec = profile ? out : { id: crypto.randomUUID(), userId: 'user_default', ...out };
      await db.putRecord('patientProfiles', rec);
      state.singletons.patientProfile = rec;
      await db.setMeta('singletons', state.singletons);
      await loadState(); toast('Ficha guardada.'); render();
    },
  });
}

function viewAnaliticas() {
  const reports = sortRecords(records('labReports'), 'sampleDate');
  const biomarkers = records('biomarkers');
  const names = [...new Set(biomarkers.map(b => b.biomarkerName).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  $('#app').innerHTML = `<div class="row spread"><h1>Analíticas</h1>
      <button class="btn" id="addReport">+ ${esc(t('add'))}</button></div>
    <div class="card"><h3>Evolución de un biomarcador</h3>
      <label for="bioSel">Biomarcador</label>
      <select id="bioSel"><option value="">Elige uno…</option>
      ${names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select>
      <div id="bioChart" style="margin-top:.6rem"></div>
      <div id="bioTable"></div>
    </div>
    <h2>Informes</h2>
    ${reports.length ? reports.map(r => {
      const mine = biomarkers.filter(b => b.reportId === r.id);
      return `<article class="card"><h3>${esc(formatDate(r.sampleDate || r.reportDate))}${r.laboratory ? ' · ' + esc(r.laboratory) : ''}</h3>
        <p class="muted">${mine.length} resultados${r.summary ? ' — ' + esc(String(r.summary).slice(0, 160)) : ''}</p>
        ${mine.length ? `<table><thead><tr><th>Biomarcador</th><th>Valor</th><th>Referencia</th></tr></thead>
          <tbody>${mine.map(b => `<tr><td>${esc(b.biomarkerName)}</td>
            <td>${esc(b.value ?? b.rawValueText ?? 'sin dato')} ${esc(b.unit || '')}${b.labFlag ? ' ' + esc(b.labFlag) : ''}</td>
            <td>${esc(b.referenceRange || 'sin dato')}</td></tr>`).join('')}</tbody></table>` : ''}
        <div class="row">
          <button class="btn secondary small" data-edit-report="${esc(recordKey('labReports', r))}">${esc(t('edit'))}</button>
          <button class="btn secondary small" data-add-bio="${esc(r.id)}">+ Resultado</button>
          <button class="btn danger small" data-del-report="${esc(recordKey('labReports', r))}">${esc(t('del'))}</button>
          ${driveButton(r)}
        </div></article>`;
    }).join('') : `<p class="muted">${esc(t('noRecords'))}</p>`}`;

  const reportFields = [['sampleDate', 'Fecha de muestra', 'date'], ['reportDate', 'Fecha del informe', 'date'],
    ['laboratory', 'Laboratorio', 'text'], ['summary', 'Resumen', 'textarea']];
  const bioFields = [['biomarkerName', 'Biomarcador', 'text'], ['date', 'Fecha', 'date'],
    ['value', 'Valor', 'number'], ['rawValueText', 'Valor en texto', 'text'], ['unit', 'Unidad', 'text'],
    ['referenceRange', 'Rango de referencia', 'text'], ['labFlag', 'Marca del laboratorio', 'text'],
    ['notes', 'Notas', 'textarea']];
  $('#addReport').onclick = () => openForm({
    title: 'Nueva analítica', fields: reportFields, record: { sampleDate: todayIso(), reportDate: todayIso() },
    onSave: out => saveRecord('labReports', { sourceType: 'manual', fileName: '', storedPdfUri: '', pageCount: 0, analyzedPages: 0, uncertaintiesJson: '[]', timestamp: Date.now(), ...out }, true),
  });
  const byKey = new Map(reports.map(r => [recordKey('labReports', r), r]));
  document.querySelectorAll('[data-edit-report]').forEach(b => b.onclick = () => openForm({
    title: 'Editar analítica', fields: reportFields, record: byKey.get(b.dataset.editReport),
    onSave: out => saveRecord('labReports', out, false),
  }));
  document.querySelectorAll('[data-del-report]').forEach(b => b.onclick = () => removeRecord('labReports', byKey.get(b.dataset.delReport)));
  document.querySelectorAll('[data-add-bio]').forEach(b => b.onclick = () => {
    const rep = reports.find(r => r.id === b.dataset.addBio);
    openForm({
      title: 'Nuevo resultado', fields: bioFields,
      record: { date: rep?.sampleDate || todayIso() },
      onSave: out => saveRecord('biomarkers', {
        reportId: rep?.id ?? null, laboratory: rep?.laboratory || '', reportDate: rep?.reportDate || '',
        status: '', pdfUri: '', pdfFileName: '', pageNumber: null, evidenceText: '', uncertainty: '', sourceType: 'manual', ...out,
      }, true),
    });
  });
  $('#bioSel').addEventListener('change', ev => {
    const name = ev.target.value;
    const mine = biomarkers.filter(b => b.biomarkerName === name);
    const unit = mine.find(b => b.unit)?.unit || '';
    $('#bioChart').innerHTML = name
      ? lineChart(mine.map(b => ({ date: b.date || b.reportDate, value: num(b.value) })), { unit })
      : '';
    $('#bioTable').innerHTML = name ? `<table><thead><tr><th>Fecha</th><th>Valor</th><th>Referencia</th></tr></thead>
      <tbody>${sortRecords(mine, 'date').map(b => `<tr><td>${esc(formatDate(b.date || b.reportDate))}</td>
        <td>${esc(b.value ?? b.rawValueText ?? 'sin dato')} ${esc(b.unit || '')}</td>
        <td>${esc(b.referenceRange || 'sin dato')}</td></tr>`).join('')}</tbody></table>` : '';
  });
}

function viewMedicacion() {
  const intakes = sortRecords(records('medicationIntakes'), 'date').slice(0, 30);
  const extra = `<div class="card"><h3>Tomas registradas</h3>
    ${intakes.length ? `<table><thead><tr><th>Fecha</th><th>Medicamento</th><th>Dosis</th></tr></thead>
      <tbody>${intakes.map(i => `<tr><td>${esc(formatDateTime(i.date, i.time))}</td>
        <td>${esc(i.medicationName || '')}</td><td>${esc(i.dosage || '')}</td></tr>`).join('')}</tbody></table>`
      : '<p class="muted">Sin tomas registradas.</p>'}
    <p class="muted">En cada medicamento, «Registrar toma» añade la toma de ahora. Los avisos del navegador no son alarmas fiables: para eso sigue usando el móvil.</p></div>`;
  listView('medicacion', extra, () => {
    document.querySelectorAll('article.card').forEach(card => {
      const editBtn = card.querySelector('[data-edit]');
      if (!editBtn) return;
      const med = records('medications').find(m => recordKey('medications', m) === editBtn.dataset.edit);
      if (!med) return;
      const btn = document.createElement('button');
      btn.className = 'btn small';
      btn.textContent = 'Registrar toma';
      btn.onclick = async () => {
        await db.putRecord('medicationIntakes', {
          id: crypto.randomUUID(), userId: userId(), medicationId: med.id,
          medicationName: med.name || '', dosage: med.dosage || '',
          date: todayIso(), time: nowTime(), timestamp: Date.now(), stockDeductedQuantity: 0,
        });
        await loadState(); toast('Toma registrada.'); render();
      };
      editBtn.parentElement.prepend(btn);
    });
  });
}

function viewAgua() {
  const today = todayIso();
  const total = records('hydrationLogs').filter(h => h.date === today)
    .reduce((a, h) => a + (num(h.amountMl) || 0), 0);
  const target = num(state.singletons.waterSettings?.dailyTargetMl);
  const extra = `<div class="card"><h3>Hoy: ${esc(total)} ml${target ? ` de ${esc(target)} ml` : ''}</h3>
    <div class="row">
      ${[150, 250, 330, 500].map(ml => `<button class="btn secondary small" data-water="${ml}">+ ${ml} ml</button>`).join('')}
    </div></div>`;
  listView('agua', extra, () => {
    document.querySelectorAll('[data-water]').forEach(b => b.onclick = async () => {
      await db.putRecord('hydrationLogs', {
        id: crypto.randomUUID(), userId: userId(), date: todayIso(), time: nowTime(),
        amountMl: Number(b.dataset.water), drinkType: 'Agua', notes: '', timestamp: Date.now(),
      });
      await loadState(); toast('Agua registrada.'); render();
    });
  });
}

function viewConstantes() {
  const vitals = records('vitalSigns');
  const extra = `<div class="card"><h3>Peso</h3>${lineChart(vitals.map(v => ({ date: v.date, value: num(v.weight) })), { unit: 'kg' })}
    <h3>Tensión sistólica</h3>${lineChart(vitals.map(v => ({ date: v.date, value: num(v.bloodPressureSystolic) })), { unit: 'mmHg' })}</div>`;
  listView('constantes', extra);
}

function viewPreserved(route) {
  const def = PRESERVED[route];
  let extra = '';
  if (route === 'indices') {
    const profile = records('patientProfiles')[0];
    const heightM = num(profile?.height) ? (num(profile.height) > 3 ? num(profile.height) / 100 : num(profile.height)) : null;
    const lastWeight = sortRecords(records('vitalSigns').filter(v => num(v.weight)), 'date')[0];
    if (heightM && lastWeight) {
      const bmi = num(lastWeight.weight) / (heightM * heightM);
      extra = `<div class="card"><h3>IMC</h3><p><strong>${esc(bmi.toFixed(1))}</strong> con ${esc(lastWeight.weight)} kg del ${esc(formatDate(lastWeight.date))} y altura ${esc(profile.height)}.</p>
        <p class="muted">Cálculo orientativo a partir de tus constantes; no es un diagnóstico.</p></div>`;
    }
  }
  $('#app').innerHTML = `<h1>${esc(def.title)}</h1>
    <p class="notice">${esc(t('preserved'))}</p>${extra}
    ${def.collections.map(c => {
      const list = records(c);
      return `<h2>${esc(c)} <span class="badge">${list.length}</span></h2>
        ${list.length ? sortRecords(list, 'date').slice(0, 100).map(r =>
          `<article class="card"><h3>${esc(genericTitle(r))}</h3>
           <p class="muted">${esc(formatDate(r.date || r.fecha || r.sampleDate || r.expirationDate || ''))}</p>
           <div class="row">${driveButton(r)}</div></article>`).join('')
        : `<p class="muted">${esc(t('noRecords'))}</p>`}`;
    }).join('')}`;
}

// --- Respaldo ------------------------------------------------------------------
function exportBackup() {
  const data = buildExport(state);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const d = new Date();
  const pad = x => String(x).padStart(2, '0');
  const name = `saludapp-copia-${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}.json`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Copia exportada a tu equipo.');
}

const KIND_LABEL = {
  copia: 'Copia completa de SaludApp', ordenador: 'Paquete del programa de ordenador',
  analitica: 'Contrato de analítica v1', visita: 'Contrato de visita v1', alimento: 'Contrato de alimento v1',
};

function viewRespaldo() {
  const counts = COLLECTIONS.filter(c => records(c).length)
    .map(c => `<tr><td>${esc(c)}</td><td>${records(c).length}</td></tr>`).join('');
  const unknown = Object.keys(state.collections).filter(c => !COLLECTIONS.includes(c) && records(c).length);
  $('#app').innerHTML = `<h1>Respaldo</h1>
    <p class="notice">${esc(t('localOnly'))} Los adjuntos (PDF, fotos) no viajan dentro del JSON: si un registro trae enlace de Drive, verás el botón para abrirlo.</p>
    <div class="card"><h3>Exportar copia</h3>
      <p>Descarga un JSON esquema 8, el mismo formato que la copia del móvil, con todo lo guardado en este navegador (${totalRecords()} registros). Guárdalo donde quieras: es tu copia de seguridad.</p>
      <div class="row"><button class="btn" id="exportBtn">Exportar copia JSON</button></div></div>
    <div class="card"><h3>Importar</h3>
      <p>Acepta la copia completa del móvil (esquema 8), el paquete del programa de ordenador y los contratos de analítica, visita y alimento v1.
      Primero verás una previsualización: solo se añaden registros nuevos, nunca se pisa ni se borra nada.</p>
      <label for="importFile">Archivo JSON</label>
      <input type="file" id="importFile" accept=".json,application/json">
      <div id="importPreview" style="margin-top:.8rem"></div></div>
    <div class="card"><h3>Lo que hay guardado aquí</h3>
      ${counts ? `<table><thead><tr><th>Colección</th><th>Registros</th></tr></thead><tbody>${counts}</tbody></table>`
        : '<p class="muted">Nada todavía: el programa está vacío.</p>'}
      ${unknown.length ? `<p class="muted">Colecciones conservadas tal cual: ${unknown.map(c => `${esc(c)} (${records(c).length})`).join(', ')}.</p>` : ''}
    </div>
    <div class="card"><h3>Borrar todo lo de este navegador</h3>
      <p>Exporta antes tu copia. Esto no toca el móvil ni ningún otro equipo.</p>
      <div class="row"><button class="btn danger" id="clearBtn">Borrar todos los datos locales</button></div></div>`;

  $('#exportBtn').onclick = exportBackup;
  $('#clearBtn').onclick = async () => {
    if (!confirm('¿Borrar TODOS los datos guardados en este navegador? Exporta antes tu copia.')) return;
    if (!confirm('Última confirmación: se borra todo lo local y no se puede deshacer.')) return;
    await db.clearAllData();
    await loadState();
    toast('Datos locales borrados.');
    render();
  };
  $('#importFile').addEventListener('change', async ev => {
    const file = ev.target.files[0];
    const box = $('#importPreview');
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImport(text);
      const existing = {};
      for (const [c, list] of Object.entries(state.collections)) {
        existing[c] = new Map(list.map(r => [recordKey(c, r), r]));
      }
      const preview = previewImport(parsed, existing);
      pendingImport = { parsed, preview };
      const rows = Object.entries(preview.porColeccion)
        .map(([c, n]) => `<tr><td>${esc(c)}</td><td>${n.nuevos}</td><td>${n.duplicados}</td><td>${n.conflictos}</td></tr>`).join('');
      box.innerHTML = `<p><strong>${esc(KIND_LABEL[parsed.kind] || parsed.kind)}</strong> ·
        ${preview.nuevos.length} nuevos, ${preview.duplicados.length} duplicados (se saltan),
        ${preview.conflictos.length} conflictos (no se pisa lo que hay).</p>
        ${rows ? `<table><thead><tr><th>Colección</th><th>Nuevos</th><th>Duplicados</th><th>Conflictos</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
        <div class="row">
          <button class="btn" id="applyImport" ${preview.nuevos.length ? '' : 'disabled'}>Importar ${preview.nuevos.length} registros nuevos</button>
          <button class="btn secondary" id="cancelImport">Cancelar</button>
        </div>`;
      $('#cancelImport').onclick = () => { pendingImport = null; box.innerHTML = ''; ev.target.value = ''; };
      $('#applyImport').onclick = async () => {
        const { parsed: p, preview: pv } = pendingImport;
        await db.putRecords(pv.nuevos.map(({ collection, record }) => ({ collection, record })));
        // Objetos únicos y claves desconocidas: solo si no hay ya un valor (no pisar).
        let changedMeta = false;
        for (const [k, v] of Object.entries(p.singletons)) {
          if (state.singletons[k] === undefined) { state.singletons[k] = v; changedMeta = true; }
        }
        for (const [k, v] of Object.entries(p.rootExtras)) {
          if (!(k in state.rootExtras)) { state.rootExtras[k] = v; changedMeta = true; }
        }
        if (changedMeta) {
          await db.setMeta('singletons', state.singletons);
          await db.setMeta('rootExtras', state.rootExtras);
        }
        if (p.activeUserId && !state.activeUserId) await db.setMeta('activeUserId', p.activeUserId);
        pendingImport = null;
        await loadState();
        toast(`Importados ${pv.nuevos.length} registros nuevos.`);
        render();
      };
    } catch (err) {
      pendingImport = null;
      box.innerHTML = `<p class="notice">${esc(err.message || 'No se pudo leer el archivo.')}</p>`;
    }
  });
}

async function viewAjustes() {
  const estimate = await db.storageEstimate();
  const used = estimate?.usage ? `${(estimate.usage / 1024).toFixed(0)} KB usados en este navegador` : 'sin dato de espacio';
  $('#app').innerHTML = `<h1>Ajustes</h1>
    <div class="card"><h3>${esc(t('version'))} ${esc(VERSION)}</h3>
      <p class="muted">SaludApp web, fase 1. Programa vacío y sin cuentas: tus datos solo están en este navegador (${esc(used)}).
      Sin Health Connect, sin GPS, sin widgets y sin alarmas fiables: eso sigue en la app del móvil. Sin sincronización entre equipos: la copia JSON es el puente.</p></div>
    <div class="card"><h3>${esc(t('language'))}</h3>
      <select id="langSel">
        <option value="es" ${getLang() === 'es' ? 'selected' : ''}>Español</option>
        <option value="en" ${getLang() === 'en' ? 'selected' : ''}>English</option>
      </select>
      <h3 style="margin-top:1rem">${esc(t('theme'))}</h3>
      <select id="themeSel">
        <option value="auto">${esc(t('themeAuto'))}</option>
        <option value="light">${esc(t('themeLight'))}</option>
        <option value="dark">${esc(t('themeDark'))}</option>
      </select></div>
    <div class="card"><h3>Copia de seguridad</h3>
      <p>${esc(t('localOnly'))}</p>
      <div class="row"><a class="btn" href="#/respaldo">Ir a Respaldo</a></div></div>`;
  $('#themeSel').value = localStorage.getItem('saludapp-web-theme') || 'auto';
  $('#langSel').addEventListener('change', ev => {
    localStorage.setItem('saludapp-web-lang', ev.target.value);
    setLang(ev.target.value);
    document.documentElement.lang = ev.target.value;
    render();
  });
  $('#themeSel').addEventListener('change', ev => {
    localStorage.setItem('saludapp-web-theme', ev.target.value);
    applyTheme();
  });
}

function applyTheme() {
  const theme = localStorage.getItem('saludapp-web-theme') || 'auto';
  if (theme === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = theme;
}

// --- Enrutado ------------------------------------------------------------------
function currentRoute() {
  const h = location.hash.replace(/^#\/?/, '').split('?')[0];
  return h || 'inicio';
}

function render() {
  const route = currentRoute();
  renderNav(route);
  closeNav();
  if (route === 'inicio') viewInicio();
  else if (route === 'buscar') viewBuscar();
  else if (route === 'ice') viewIce();
  else if (route === 'analiticas') viewAnaliticas();
  else if (route === 'medicacion') viewMedicacion();
  else if (route === 'agua') viewAgua();
  else if (route === 'constantes') viewConstantes();
  else if (route === 'respaldo') viewRespaldo();
  else if (route === 'ajustes') viewAjustes();
  else if (SECTIONS[route]) listView(route);
  else if (PRESERVED[route]) viewPreserved(route);
  else viewInicio();
  $('#app').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function closeNav() {
  $('#sideNav').classList.remove('open');
  $('#scrim').hidden = true;
  $('#menuBtn').setAttribute('aria-expanded', 'false');
}

async function init() {
  applyTheme();
  setLang(localStorage.getItem('saludapp-web-lang') || 'es');
  document.documentElement.lang = getLang();
  $('#versionLabel').textContent = `v${VERSION}`;
  $('#menuBtn').onclick = () => {
    const nav = $('#sideNav');
    const open = nav.classList.toggle('open');
    $('#scrim').hidden = !open;
    $('#menuBtn').setAttribute('aria-expanded', String(open));
  };
  $('#scrim').onclick = closeNav;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeNav(); });
  window.addEventListener('hashchange', render);
  await loadState();
  db.requestPersistence();
  render();
  if ('serviceWorker' in navigator) {
    try { await navigator.serviceWorker.register('sw.js'); } catch { /* sin SW sigue funcionando con red */ }
  }
}

init().catch(err => {
  $('#app').innerHTML = `<p class="notice">No se pudo abrir la base local del navegador: ${esc(err.message || err)}</p>`;
});
