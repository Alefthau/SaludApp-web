// Tests de ida y vuelta importar -> exportar. Datos inventados de prueba,
// solo aquí: el sitio publicado es el programa vacío.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLLECTIONS, parseImport, previewImport, buildExport, recordKey, canonicalStringify } from '../js/backup.js';

function fakeBackup() {
  const root = {
    app: 'SaludApp', version: 8, exportVersion: 8,
    exportDate: '2027-01-01 10:00:00', exportTimestamp: 1798797600000,
    activeUserId: 'user_default',
    excludedData: ['poi_cache', 'api_keys_and_tokens', 'ephemeral_pdf_temp_files'],
    patientProfiles: [{ id: 'p1', userId: 'user_default', fullName: 'Persona Prueba', bloodType: 'O+', campoFuturo: { x: 1 } }],
    labReports: [{ id: 'lab1', userId: 'user_default', sampleDate: '2026-12-01', reportDate: '2026-12-02', laboratory: 'Lab Prueba', summary: '' }],
    biomarkers: [{ id: 'b1', userId: 'user_default', date: '2026-12-01', biomarkerName: 'PCR', value: 0.5, unit: 'mg/L', reportId: 'lab1', desconocido: [1, 2] }],
    vitalSigns: [{ id: 'v1', userId: 'user_default', date: '2026-12-31', time: '09:00', bloodPressureSystolic: 120, weight: 80 }],
    medications: [{ id: 'm1', userId: 'user_default', name: 'Medicamento Prueba', dosage: '10 mg', active: true }],
    appointments: [{ id: 'a1', userId: 'user_default', date: '2027-02-01', time: '08:30', specialty: 'Prueba', driveWebUrl: 'https://drive.example.invalid/x' }],
    nutritionFoodItems: [{ id: 'f1', name: 'Alimento Prueba', category: 'Frutas' }],
    routePoints: [{ id: 'rp1', sessionId: 'rs1', latitude: 0, longitude: 0 }],
    coleccionFutura: [{ id: 'z1', dato: 'se conserva' }, { sinId: true }],
    claveRaizFutura: { algo: 'se conserva' },
    exerciseProfile: { selectedDolencias: [], nivelBase: 'base', n3DoctorApproved: false },
    waterSettings: { dailyTargetMl: 2000 },
    summary: { biomarkersCount: 1 },
  };
  // Alias duplicados tal como los escribe Android
  root.allUsers = root.patientProfiles;
  root.biomarkerLogs = root.biomarkers;
  root.vitals = root.vitalSigns;
  root.patientProfile = root.patientProfiles[0];
  for (const c of COLLECTIONS) if (!root[c]) root[c] = [];
  return root;
}

function importIntoState(parsed, state = { collections: {}, singletons: {}, rootExtras: {}, activeUserId: null }) {
  const existing = {};
  for (const [c, list] of Object.entries(state.collections)) {
    existing[c] = new Map(list.map(r => [recordKey(c, r), r]));
  }
  const preview = previewImport(parsed, existing);
  for (const { collection, record } of preview.nuevos) {
    if (!state.collections[collection]) state.collections[collection] = [];
    state.collections[collection].push(record);
  }
  for (const [k, v] of Object.entries(parsed.singletons)) {
    if (state.singletons[k] === undefined) state.singletons[k] = v;
  }
  for (const [k, v] of Object.entries(parsed.rootExtras)) {
    if (!(k in state.rootExtras)) state.rootExtras[k] = v;
  }
  if (parsed.activeUserId && !state.activeUserId) state.activeUserId = parsed.activeUserId;
  return { state, preview };
}

test('ida y vuelta: importar copia esquema 8 y reexportar sin perder nada', () => {
  const original = fakeBackup();
  const parsed = parseImport(JSON.stringify(original));
  assert.equal(parsed.kind, 'copia');
  const { state, preview } = importIntoState(parsed);
  assert.equal(preview.conflictos.length, 0);
  // Los alias no duplican registros
  assert.equal(state.collections.patientProfiles.length, 1);
  assert.equal(state.collections.biomarkers.length, 1);
  assert.equal(state.collections.vitalSigns.length, 1);

  const out = buildExport(state, new Date('2027-01-01T12:00:00'));
  assert.equal(out.app, 'SaludApp');
  assert.equal(out.version, 8);
  assert.equal(out.exportVersion, 8);
  for (const c of COLLECTIONS) assert.ok(Array.isArray(out[c]), `falta ${c}`);
  // Conteos y campos desconocidos intactos
  assert.equal(out.biomarkers[0].desconocido.length, 2);
  assert.equal(out.patientProfiles[0].campoFuturo.x, 1);
  assert.equal(out.coleccionFutura.length, 2);
  assert.equal(out.coleccionFutura[0].dato, 'se conserva');
  assert.deepEqual(out.claveRaizFutura, { algo: 'se conserva' });
  assert.equal(out.waterSettings.dailyTargetMl, 2000);
  assert.equal(out.exerciseProfile.nivelBase, 'base');
  assert.equal(out.patientProfile.id, 'p1');
  assert.deepEqual(out.allUsers, out.patientProfiles);
  assert.deepEqual(out.biomarkerLogs, out.biomarkers);
  assert.equal(out.summary.biomarkersCount, 1);
  assert.equal(out.summary.labReportsCount, 1);
  assert.equal(out.appointments[0].driveWebUrl, 'https://drive.example.invalid/x');
});

test('importar dos veces es idempotente: todo duplicado, nada se pisa', () => {
  const parsed = parseImport(JSON.stringify(fakeBackup()));
  const { state } = importIntoState(parsed);
  const before = canonicalStringify(state.collections);
  const second = importIntoState(parseImport(JSON.stringify(fakeBackup())), state);
  assert.equal(second.preview.nuevos.length, 0);
  assert.equal(second.preview.conflictos.length, 0);
  assert.ok(second.preview.duplicados.length > 0);
  assert.equal(canonicalStringify(state.collections), before);
});

test('conflicto: mismo id con contenido distinto no pisa lo guardado', () => {
  const { state } = importIntoState(parseImport(JSON.stringify(fakeBackup())));
  const changed = fakeBackup();
  changed.medications = [{ id: 'm1', userId: 'user_default', name: 'Otro Nombre', dosage: '99 mg', active: true }];
  const { preview } = importIntoState(parseImport(JSON.stringify(changed)), state);
  assert.equal(preview.conflictos.length, 1);
  assert.equal(state.collections.medications[0].name, 'Medicamento Prueba');
});

test('paquete de ordenador saludapp.desktop.operations v1', () => {
  const pkg = {
    schema_id: 'saludapp.desktop.operations', schema_version: 1, export_id: 'exp-1',
    operations: [{
      operation_uuid: 'op-1', operation_type: 'appointment', title: 'Cita',
      records: { appointments: [{ id: 'a9', userId: 'user_default', date: '2027-03-01', specialty: 'Prueba' }] },
    }, {
      operation_uuid: 'op-2', operation_type: 'vital_sign', title: 'Constantes',
      records: { vitalSigns: [{ id: 'v9', userId: 'user_default', date: '2027-03-01', weight: 81 }] },
    }],
  };
  const parsed = parseImport(JSON.stringify(pkg));
  assert.equal(parsed.kind, 'ordenador');
  const { state, preview } = importIntoState(parsed);
  assert.equal(preview.nuevos.length, 2);
  assert.equal(state.collections.appointments[0].id, 'a9');
  const out = buildExport(state);
  assert.equal(out.vitalSigns.length, 1);
});

test('contratos v1: analítica, visita y alimento', () => {
  const lab = parseImport(JSON.stringify({
    formato: 'saludapp-analitica', version: 1,
    analiticas: [{ fechaMuestra: '2026-12-01', laboratorio: 'Lab Prueba', resultados: [
      { nombre: 'PCR', valor: 0.5, unidad: 'mg/L', rangoReferencia: '< 5' },
      { nombre: 'Cualitativo', valor: null, resultadoTexto: 'Negativo' },
    ] }],
  }));
  assert.equal(lab.kind, 'analitica');
  assert.equal(lab.collections.labReports.length, 1);
  assert.equal(lab.collections.biomarkers.length, 2);
  assert.equal(lab.collections.biomarkers[1].value, null);
  assert.equal(lab.collections.biomarkers[0].reportId, lab.collections.labReports[0].id);
  // Idempotente: reimportar el mismo contrato no duplica
  const { state } = importIntoState(lab);
  const again = importIntoState(parseImport(JSON.stringify({
    formato: 'saludapp-analitica', version: 1,
    analiticas: [{ fechaMuestra: '2026-12-01', laboratorio: 'Lab Prueba', resultados: [
      { nombre: 'PCR', valor: 0.5, unidad: 'mg/L', rangoReferencia: '< 5' },
      { nombre: 'Cualitativo', valor: null, resultadoTexto: 'Negativo' },
    ] }],
  })), state);
  assert.equal(again.preview.nuevos.length, 0);

  const visita = parseImport(JSON.stringify({
    formato: 'saludapp-visita', version: 1,
    visitas: [{ fecha: '2026-12-15', especialidad: 'Prueba', medico: 'Dra. Prueba', diagnosticoClinico: 'Sin dato' }],
  }));
  assert.equal(visita.collections.appointments.length, 1);
  assert.equal(visita.collections.appointments[0].specialty, 'Prueba');
  assert.equal(visita.collections.appointments[0].status, 'completed');

  const alimento = parseImport(JSON.stringify({
    formato: 'saludapp-alimento', version: 1,
    alimentos: [{ nombre: 'Alimento Prueba', categoria: 'Frutas', marca: '', comercio: '',
      valoresPorPorcion: { caloriasKcal: 50, proteinasG: 1 } }],
  }));
  assert.equal(alimento.collections.nutritionFoodItems.length, 1);
  assert.equal(alimento.collections.nutritionFoodItems[0].caloriesPerServing, 50);
  assert.ok(!('brand' in alimento.collections.nutritionFoodItems[0]));
});

test('programa vacío: exportar sin datos da esquema 8 con colecciones vacías', () => {
  const out = buildExport({ collections: {}, singletons: {}, rootExtras: {}, activeUserId: null });
  assert.equal(out.version, 8);
  for (const c of COLLECTIONS) assert.deepEqual(out[c], []);
  assert.equal(out.summary.hasProfile, false);
});

test('rechaza formatos desconocidos y esquemas más nuevos', () => {
  assert.throws(() => parseImport('{"hola":1}'), /No reconozco/);
  assert.throws(() => parseImport('no json'), /JSON válido/);
  const future = fakeBackup();
  future.exportVersion = 99; future.version = 99;
  assert.throws(() => parseImport(JSON.stringify(future)), /más nuevo/);
});
