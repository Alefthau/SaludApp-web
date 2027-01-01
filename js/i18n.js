// Textos de la interfaz en español e inglés. Los datos guardados no se traducen.
const STRINGS = {
  es: {
    appName: 'SaludApp web',
    localOnly: 'Tus datos viven solo en este navegador. Exporta una copia de seguridad de vez en cuando: si borras los datos de este sitio, se pierden.',
    empty: 'Todavía no hay datos. Importa la copia de tu móvil en Respaldo o empieza a añadir registros.',
    add: 'Añadir', edit: 'Editar', save: 'Guardar', cancel: 'Cancelar', del: 'Borrar',
    search: 'Buscar', settings: 'Ajustes', backup: 'Respaldo',
    confirmDelete: '¿Borrar este registro? No se puede deshacer.',
    openDrive: 'Abrir adjunto en Drive',
    preserved: 'Datos conservados, edición en camino. Se guardan y se exportan tal cual; esta web aún no los edita.',
    noRecords: 'Sin registros.',
    language: 'Idioma', theme: 'Tema', themeAuto: 'Automático', themeLight: 'Claro', themeDark: 'Oscuro',
    version: 'Versión',
  },
  en: {
    appName: 'SaludApp web',
    localOnly: 'Your data lives only in this browser. Export a backup from time to time: clearing this site\u2019s data will delete it.',
    empty: 'No data yet. Import your phone backup under Backup or start adding records.',
    add: 'Add', edit: 'Edit', save: 'Save', cancel: 'Cancel', del: 'Delete',
    search: 'Search', settings: 'Settings', backup: 'Backup',
    confirmDelete: 'Delete this record? This cannot be undone.',
    openDrive: 'Open attachment in Drive',
    preserved: 'Data preserved, editing on its way. Records are kept and exported as-is; this web app does not edit them yet.',
    noRecords: 'No records.',
    language: 'Language', theme: 'Theme', themeAuto: 'Automatic', themeLight: 'Light', themeDark: 'Dark',
    version: 'Version',
  },
};

let lang = 'es';
export function setLang(l) { lang = STRINGS[l] ? l : 'es'; }
export function getLang() { return lang; }
export function t(key) { return STRINGS[lang][key] ?? STRINGS.es[key] ?? key; }
