// Copia de seguridad SaludApp: esquema 8 (Android), paquete de ordenador
// saludapp.desktop.operations v1 y contratos saludapp-analitica/visita/alimento v1.
// Módulo puro: funciona en el navegador y en Node (tests). Sin red, sin datos de ejemplo.

export const EXPORT_VERSION = 8;

// Colecciones canónicas de la copia completa (BackupJsonSerializer, esquema 8).
export const COLLECTIONS = [
  'patientProfiles', 'labReports', 'biomarkers', 'biomarkerReferences',
  'vitalSigns', 'medications', 'medicationReminders', 'medicationIntakes',
  'appointments', 'pendingAppointments', 'medicalAppointmentHistory',
  'activityLogs', 'moodLogs', 'vaccinationRecords', 'specialMedications',
  'hydrationLogs', 'sleepLogs', 'nutritionLogs', 'recipes', 'cycleLogs',
  'nutritionProfiles', 'nutritionFoodItems', 'clinicalHistoryRecords',
  'preventiveAlerts', 'healthCategories', 'symptomLogs', 'exerciseSessions',
  'exerciseChecks', 'exerciseTests', 'poiUserFlags', 'routeSessions',
  'routePoints', 'doctorAgendaContacts', 'userNotes', 'plannerEvents',
  'personalDiaryEntries', 'followedDiseases', 'healthNewsItems',
];

// Alias que la copia de Android escribe duplicados; al importar se funden en la canónica.
export const ALIASES = {
  allUsers: 'patientProfiles',
  biomarkerLogs: 'biomarkers',
  vitals: 'vitalSigns',
  reminders: 'medicationReminders',
  intakes: 'medicationIntakes',
  vaccines: 'vaccinationRecords',
};

// Objetos únicos (no listas) que viajan en la raíz de la copia.
export const SINGLETONS = ['patientProfile', 'nutritionProfile', 'exerciseProfile', 'waterSettings', 'ocularHistory'];

const ROOT_META = new Set([
  'app', 'version', 'exportVersion', 'exportDate', 'exportTimestamp',
  'activeUserId', 'excludedData', 'summary', ...SINGLETONS,
]);

export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return '[' + value.map(canonicalStringify).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalStringify(value[k])).join(',') + '}';
}

// Huella estable (FNV-1a 64 con dos pasadas) para registros sin id e ids deterministas.
export function fingerprint(text) {
  let h1 = 0xcbf29ce484222325n, h2 = 0x84222325cbf29ce4n;
  const prime = 0x100000001b3n, mask = 0xffffffffffffffffn;
  for (let i = 0; i < text.length; i++) {
    const c = BigInt(text.charCodeAt(i));
    h1 = ((h1 ^ c) * prime) & mask;
    h2 = ((h2 ^ (c + BigInt(i % 251))) * prime) & mask;
  }
  const hex = n => n.toString(16).padStart(16, '0');
  return hex(h1) + hex(h2);
}

export function recordKey(collection, record) {
  const id = record?.id ?? record?.poiId;
  if (id !== undefined && id !== null && String(id) !== '') return String(id);
  return 'sin-id:' + fingerprint(collection + '|' + canonicalStringify(record));
}

function emptyCollections() {
  const out = {};
  for (const c of COLLECTIONS) out[c] = [];
  return out;
}

function pushRecord(collections, collection, record) {
  if (!collections[collection]) collections[collection] = [];
  if (record && typeof record === 'object' && !Array.isArray(record)) collections[collection].push(record);
}

// --- Contratos v1 -----------------------------------------------------------

function contractId(prefix, payload) {
  return prefix + '-' + fingerprint(canonicalStringify(payload)).slice(0, 32);
}

function parseLabContract(root) {
  const collections = emptyCollections();
  const reports = Array.isArray(root.analiticas) ? root.analiticas
    : (root.analitica ? [root.analitica] : [root]);
  for (const rep of reports) {
    if (!rep || typeof rep !== 'object') continue;
    const fechaMuestra = rep.fechaMuestra ?? rep.fechaInforme ?? '';
    const report = {
      id: contractId('lab', { f: fechaMuestra, l: rep.laboratorio ?? '', r: rep.resumen ?? '' }),
      userId: 'user_default',
      sampleDate: fechaMuestra || '',
      reportDate: rep.fechaInforme ?? fechaMuestra ?? '',
      laboratory: rep.laboratorio ?? '',
      fileName: '',
      storedPdfUri: '',
      pageCount: rep.paginas ?? 0,
      analyzedPages: rep.paginas ?? 0,
      summary: rep.resumen ?? '',
      uncertaintiesJson: JSON.stringify(rep.incertidumbres ?? []),
      sourceType: 'json_import',
      timestamp: Date.now(),
    };
    pushRecord(collections, 'labReports', report);
    for (const r of (Array.isArray(rep.resultados) ? rep.resultados : [])) {
      if (!r || typeof r !== 'object' || !r.nombre) continue;
      const valor = (r.valor === null || r.valor === undefined || r.valor === '') ? null : Number(String(r.valor).replace(',', '.'));
      pushRecord(collections, 'biomarkers', {
        id: contractId('bio', { rep: report.id, n: r.nombre, v: r.valor ?? null, t: r.resultadoTexto ?? '' }),
        userId: 'user_default',
        date: fechaMuestra || '',
        biomarkerName: r.nombre,
        value: Number.isFinite(valor) ? valor : null,
        rawValueText: r.resultadoTexto ?? (r.valor ?? ''),
        unit: r.unidad ?? '',
        referenceRange: r.rangoReferencia ?? '',
        status: '',
        notes: r.notas ?? '',
        pdfUri: '',
        pdfFileName: '',
        reportDate: report.reportDate,
        laboratory: report.laboratory,
        pageNumber: r.pagina ?? null,
        evidenceText: r.evidencia ?? '',
        labFlag: r.marcaLaboratorio ?? '',
        reportId: report.id,
        uncertainty: r.incertidumbre ?? '',
        sourceType: 'json_import',
      });
    }
  }
  return collections;
}

function parseVisitContract(root) {
  const collections = emptyCollections();
  const visits = Array.isArray(root.visitas) ? root.visitas : (root.visita ? [root.visita] : [root]);
  for (const v of visits) {
    if (!v || typeof v !== 'object' || !v.fecha) continue;
    pushRecord(collections, 'appointments', {
      id: contractId('visita', v),
      userId: 'user_default',
      date: v.fecha,
      time: v.hora ?? '',
      specialty: v.especialidad ?? '',
      doctor: v.medico ?? '',
      location: v.lugar ?? '',
      notes: '',
      contactName: '',
      contactPhone: '',
      isAlertActive: false,
      status: 'completed',
      reasonForVisit: v.motivo ?? '',
      diagnosis: v.diagnosticoClinico ?? '',
      treatmentPrescribed: v.tratamientoPauta ?? '',
      followUpNotes: v.pautasSeguimiento ?? '',
      medicalReportUri: '',
      medicalReportFileName: '',
      driveReportUri: '',
      driveReportStatus: '',
      pendingLocalReportUri: '',
      appointmentType: null,
      recordNumber: v.numeroExpediente ?? '',
      googleCalendarIntentOpenedDate: null,
    });
  }
  return collections;
}

function parseFoodContract(root) {
  const collections = emptyCollections();
  const foods = Array.isArray(root.alimentos) ? root.alimentos : (root.alimento ? [root.alimento] : [root]);
  for (const f of foods) {
    if (!f || typeof f !== 'object' || !f.nombre) continue;
    const v = (f.valoresPorPorcion && typeof f.valoresPorPorcion === 'object') ? f.valoresPorPorcion : f;
    const num = x => (x === null || x === undefined || x === '') ? null : (Number.isFinite(Number(x)) ? Number(x) : null);
    const rec = {
      id: contractId('alimento', f),
      name: f.nombre,
      category: f.categoria ?? '',
      typicalServing: f.porcion ?? '',
      caloriesPerServing: num(v.caloriasKcal),
      proteinGrams: num(v.proteinasG),
      carbsGrams: num(v.carbohidratosG ?? v.carbohidratos),
      fatGrams: num(v.grasasG ?? v.grasas),
      fiberGrams: num(v.fibraG ?? v.fibra),
      glycemicIndex: num(f.indiceGlucemico),
      sodiumLevel: f.nivelSodio === 'Medio' ? 'Moderado' : (f.nivelSodio ?? null),
      purinesLevel: f.nivelPurinas === 'Medio' ? 'Moderado' : (f.nivelPurinas ?? null),
      isGlutenFree: f.sinGluten ?? null,
      isLactoseFree: f.sinLactosa ?? null,
      antiInflammatoryScore: num(f.puntuacionAntiinflamatoria),
      generalSuitability: f.idoneidadGeneral ?? null,
      contraindicatedConditions: f.condicionesContraindicadas ?? '',
      highlyRecommendedConditions: f.condicionesMuyRecomendadas ?? '',
      clinicalBenefits: f.paraQueEsBueno ?? f.descripcion ?? '',
      warningsOrPrecautions: f.advertencias ?? '',
      ingredients: f.ingredientes ?? '',
      purchased: f.comprado ?? false,
      expirationDate: f.fechaCaducidad ?? null,
      imageUrl: null,
    };
    if (f.marca) rec.brand = f.marca;
    if (f.codigoBarras) rec.barcode = f.codigoBarras;
    if (f.comercio) rec.store = f.comercio;
    const grams = num(f.gramos);
    if (grams !== null) rec.servingGrams = grams;
    const extra = {
      saturatedFatGrams: v.grasasSaturadasG, sugarsGrams: v.azucaresG, saltGrams: v.salG ?? v.sal,
      calciumMg: v.calcioMg ?? v.calcio, chlorideMg: v.cloruroMg ?? v.cloruro,
      ironMg: v.hierroMg ?? v.hierro, phosphorusMg: v.fosforoMg,
      magnesiumMg: v.magnesioMg ?? v.magnesio, seleniumMcg: v.selenioMcg ?? v.selenio,
      oleicAcidGrams: v.acidoOleicoG,
    };
    for (const [k, val] of Object.entries(extra)) { const n = num(val); if (n !== null) rec[k] = n; }
    if (f.vitaminas) rec.vitamins = typeof f.vitaminas === 'string' ? f.vitaminas : JSON.stringify(f.vitaminas);
    pushRecord(collections, 'nutritionFoodItems', rec);
  }
  return collections;
}

// --- Lectura de cualquier archivo importable --------------------------------

/**
 * Devuelve { kind, collections, singletons, rootExtras, activeUserId }
 * kind: 'copia' | 'ordenador' | 'analitica' | 'visita' | 'alimento'
 * Lanza Error con mensaje en claro si no reconoce el formato.
 */
export function parseImport(text) {
  const clean = String(text).replace(/^\uFEFF/, '').trim();
  if (!clean) throw new Error('El archivo está vacío.');
  let root;
  try { root = JSON.parse(clean); } catch { throw new Error('El archivo no es un JSON válido.'); }
  if (!root || typeof root !== 'object' || Array.isArray(root)) throw new Error('El JSON no tiene la forma esperada.');

  // Paquete del programa de ordenador
  if (root.schema_id === 'saludapp.desktop.operations') {
    if (root.schema_version !== 1) throw new Error('Versión de paquete de ordenador no soportada: ' + root.schema_version);
    const collections = emptyCollections();
    const singletons = {};
    for (const op of (Array.isArray(root.operations) ? root.operations : [])) {
      const records = op?.records;
      if (!records || typeof records !== 'object') continue;
      for (const [name, arr] of Object.entries(records)) {
        const canonical = ALIASES[name] || name;
        if (Array.isArray(arr)) for (const r of arr) pushRecord(collections, canonical, r);
      }
    }
    if (root.waterSettings && typeof root.waterSettings === 'object') singletons.waterSettings = root.waterSettings;
    return { kind: 'ordenador', collections, singletons, rootExtras: {}, activeUserId: null };
  }

  // Contratos v1
  if (typeof root.formato === 'string') {
    if (root.version !== 1) throw new Error('Versión de contrato no soportada: ' + root.version);
    const map = {
      'saludapp-analitica': ['analitica', parseLabContract],
      'saludapp-visita': ['visita', parseVisitContract],
      'saludapp-alimento': ['alimento', parseFoodContract],
    };
    const entry = map[root.formato.trim()];
    if (!entry) throw new Error('Formato no reconocido: «' + root.formato + '».');
    return { kind: entry[0], collections: entry[1](root), singletons: {}, rootExtras: {}, activeUserId: null };
  }

  // Copia completa (esquema 8 y anteriores compatibles por colecciones)
  const version = root.exportVersion ?? root.version;
  const looksLikeBackup = root.app === 'SaludApp' || COLLECTIONS.some(c => Array.isArray(root[c]))
    || Object.keys(ALIASES).some(a => Array.isArray(root[a]));
  if (!looksLikeBackup) throw new Error('No reconozco este archivo: no es una copia de SaludApp, ni un paquete de ordenador, ni un contrato v1.');
  if (typeof version === 'number' && version > EXPORT_VERSION) {
    throw new Error('La copia es de un esquema más nuevo (' + version + ') que el que entiende esta web (' + EXPORT_VERSION + '). Actualiza la web antes de importarla.');
  }
  const collections = emptyCollections();
  const singletons = {};
  const rootExtras = {};
  for (const [key, value] of Object.entries(root)) {
    if (ROOT_META.has(key)) {
      if (SINGLETONS.includes(key) && value !== null && value !== undefined) singletons[key] = value;
      continue;
    }
    const canonical = ALIASES[key] || key;
    if (Array.isArray(value)) {
      // Colección conocida o desconocida: se conserva registro a registro tal cual.
      for (const r of value) {
        if (r && typeof r === 'object' && !Array.isArray(r)) pushRecord(collections, canonical, r);
        else pushRecord(collections, canonical, { __valor: r });
      }
    } else {
      // Clave raíz desconocida: se guarda y se reexporta tal cual.
      rootExtras[key] = value;
    }
  }
  return {
    kind: 'copia', collections, singletons, rootExtras,
    activeUserId: root.activeUserId ?? null,
  };
}

// --- Previsualización: nuevos / duplicados / conflictos ----------------------

export function previewImport(parsed, existing) {
  // existing: { coleccion: Map(clave -> registro) } o { coleccion: [registros] }
  const result = { nuevos: [], duplicados: [], conflictos: [], porColeccion: {} };
  const seen = new Map();
  for (const [collection, records] of Object.entries(parsed.collections)) {
    const ex = existing[collection];
    const exMap = ex instanceof Map ? ex
      : new Map((Array.isArray(ex) ? ex : []).map(r => [recordKey(collection, r), r]));
    const counts = { nuevos: 0, duplicados: 0, conflictos: 0 };
    for (const record of records) {
      const key = recordKey(collection, record);
      const seenKey = collection + '|' + key;
      const prior = exMap.get(key) ?? seen.get(seenKey);
      let bucket;
      if (prior === undefined) { bucket = 'nuevos'; seen.set(seenKey, record); }
      else if (canonicalStringify(prior) === canonicalStringify(record)) bucket = 'duplicados';
      else bucket = 'conflictos';
      counts[bucket]++;
      result[bucket].push({ collection, key, record });
    }
    if (records.length) result.porColeccion[collection] = counts;
  }
  return result;
}

// --- Exportación esquema 8 ----------------------------------------------------

function summaryOf(collections) {
  const n = c => (collections[c] || []).length;
  return {
    hasProfile: n('patientProfiles') > 0,
    patientProfilesCount: n('patientProfiles'),
    labReportsCount: n('labReports'),
    biomarkersCount: n('biomarkers'),
    biomarkerReferencesCount: n('biomarkerReferences'),
    vitalsCount: n('vitalSigns'),
    medicationsCount: n('medications'),
    remindersCount: n('medicationReminders'),
    intakesCount: n('medicationIntakes'),
    appointmentsCount: n('appointments'),
    medicalAppointmentHistoryCount: n('medicalAppointmentHistory'),
    activityLogsCount: n('activityLogs'),
    vaccinesCount: n('vaccinationRecords'),
    specialMedicationsCount: n('specialMedications'),
    clinicalHistoryCount: n('clinicalHistoryRecords'),
    moodLogsCount: n('moodLogs'),
    hydrationLogsCount: n('hydrationLogs'),
    sleepLogsCount: n('sleepLogs'),
    nutritionLogsCount: n('nutritionLogs'),
    cycleLogsCount: n('cycleLogs'),
    nutritionProfilesCount: n('nutritionProfiles'),
    preventiveAlertsCount: n('preventiveAlerts'),
    nutritionFoodItemsCount: n('nutritionFoodItems'),
    healthCategoriesCount: n('healthCategories'),
    symptomLogsCount: n('symptomLogs'),
    exerciseSessionsCount: n('exerciseSessions'),
    doctorAgendaContactsCount: n('doctorAgendaContacts'),
    userNotesCount: n('userNotes'),
    plannerEventsCount: n('plannerEvents'),
    personalDiaryEntriesCount: n('personalDiaryEntries'),
    healthNewsItemsCount: n('healthNewsItems'),
  };
}

/**
 * Construye el objeto de copia esquema 8 desde las colecciones guardadas.
 * state: { collections, singletons, rootExtras, activeUserId }
 */
export function buildExport(state, now = new Date()) {
  const collections = state.collections || {};
  const singletons = state.singletons || {};
  const pad = x => String(x).padStart(2, '0');
  const root = {
    app: 'SaludApp',
    version: EXPORT_VERSION,
    exportVersion: EXPORT_VERSION,
    exportDate: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
    exportTimestamp: now.getTime(),
    activeUserId: state.activeUserId ?? (collections.patientProfiles?.[0]?.userId ?? 'user_default'),
    excludedData: ['poi_cache', 'api_keys_and_tokens', 'ephemeral_pdf_temp_files'],
  };
  // Claves raíz desconocidas conservadas de la importación (sin pisar las propias).
  for (const [k, v] of Object.entries(state.rootExtras || {})) {
    if (!(k in root) && !COLLECTIONS.includes(k) && !(k in ALIASES)) root[k] = v;
  }
  for (const c of COLLECTIONS) root[c] = collections[c] || [];
  // Colecciones desconocidas conservadas tal cual.
  for (const [c, records] of Object.entries(collections)) {
    if (!COLLECTIONS.includes(c) && Array.isArray(records)) {
      root[c] = records.map(r => (r && typeof r === 'object' && '__valor' in r && Object.keys(r).length === 1) ? r.__valor : r);
    }
  }
  for (const [alias, canonical] of Object.entries(ALIASES)) root[alias] = root[canonical];
  // Objetos únicos: los guardados, o derivados del primer registro si no hay.
  if (singletons.patientProfile) root.patientProfile = singletons.patientProfile;
  else if (root.patientProfiles.length) {
    root.patientProfile = root.patientProfiles.find(p => p.userId === root.activeUserId || p.id === root.activeUserId) || root.patientProfiles[0];
  }
  if (singletons.nutritionProfile) root.nutritionProfile = singletons.nutritionProfile;
  else if (root.nutritionProfiles.length) root.nutritionProfile = root.nutritionProfiles[0];
  for (const s of ['exerciseProfile', 'waterSettings', 'ocularHistory']) {
    if (singletons[s] !== undefined) root[s] = singletons[s];
  }
  root.summary = summaryOf({ ...collections, medicalAppointmentHistory: root.medicalAppointmentHistory });
  return root;
}
