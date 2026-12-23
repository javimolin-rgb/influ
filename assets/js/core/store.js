/**
 * store.js — estado de la aplicación y lo que se guarda en el navegador.
 *
 * Todo lo tuyo (calendario, guiones, favoritos, filtros) vive en el
 * localStorage de tu navegador. No se sube a ninguna parte. Por eso existe
 * exportar/importar: es tu copia de seguridad y tu forma de pasarlo a otro
 * equipo. Si limpias los datos del navegador, se borra.
 */

const KEY = 'radar.chani.v1';
const SCHEMA = 1;

const DEFAULTS = {
  schema: SCHEMA,
  tema: 'oscuro',
  tendencias: null,   // lo más buscado en Google Chile, cruzado con los casos
  contexto: null,     // el trasfondo de cada asunto: expedientes con años de cobertura
  radarTanda: 18,   // cuántos casos pinta el Radar; crece con «Ver más»
  filtros: { area: 'todas', calor: 'todos', confianza: 'todas', soloEspectaculos: true, ocultarVistos: false, soloGuardados: false, orden: 'puntaje', q: '' },
  calendario: [],      // { id, fecha, hora, titulo, estado, caso, notas, plataformas[] }
  guiones: {},         // itemId → { texto, actualizado }
  favoritos: [],       // itemIds
  vistos: [],          // itemIds ya revisados
  codigosAbiertos: ['stickynotes', 'guion'],
  ultimoCaso: null,    // el último caso abierto en el estudio, para volver a él
  autoRefrescar: true,
};

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const data = JSON.parse(raw);
    if (data.schema !== SCHEMA) return migrate(data);
    return { ...structuredClone(DEFAULTS), ...data, filtros: { ...DEFAULTS.filtros, ...(data.filtros || {}) } };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

function migrate(old) {
  // Hoy solo existe el esquema 1. Cuando cambie, aquí se traduce lo viejo
  // en vez de borrarlo.
  return { ...structuredClone(DEFAULTS), ...old, schema: SCHEMA };
}

/* ── estado en memoria ─────────────────────────────────────── */

export const state = {
  ...read(),
  /* No persistente: */
  feed: null,          // data/feed.json
  registry: null,      // data/sources.json
  status: null,        // data/status.json
  red: null,           // data/red.json — historias y mapa de contactos
  vista: 'radar',
  casoActivo: null,
  historiaActiva: null,
  cargando: false,
  ultimoError: null,
  mesVisible: new Date(),
  diaSeleccionado: null,
};

const listeners = new Set();

/** Suscribe una función a los cambios. Devuelve cómo desuscribirse. */
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** Cambia el estado y avisa. `persist` guarda en el navegador. */
export function set(patch, { persist = true, silent = false } = {}) {
  Object.assign(state, patch);
  if (persist) save();
  if (!silent) emit();
}

export function emit(evento = 'change') {
  for (const fn of listeners) { try { fn(state, evento); } catch (e) { console.error('[store]', e); } }
}

let guardarPendiente;
export function save() {
  clearTimeout(guardarPendiente);
  guardarPendiente = setTimeout(() => {
    try {
      const { feed, registry, status, vista, casoActivo, cargando, ultimoError, mesVisible, diaSeleccionado, ...guardable } = state;
      localStorage.setItem(KEY, JSON.stringify(guardable));
    } catch (e) {
      console.warn('No se pudo guardar en el navegador:', e.message);
    }
  }, 220);
}

/* ── calendario ────────────────────────────────────────────── */

export const ESTADOS = {
  idea:      { label: 'Idea',      hint: 'Anotado, sin desarrollar.' },
  planificado:{ label: 'Planificado', hint: 'Con fecha y hora asignada.' },
  grabado:   { label: 'Grabado',   hint: 'Ya tienes el material.' },
  publicado: { label: 'Publicado', hint: 'Está arriba.' },
};

export function addEvento(ev) {
  const nuevo = {
    id: `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    fecha: ev.fecha,
    hora: ev.hora || '',
    titulo: ev.titulo || 'Sin título',
    estado: ev.estado || 'idea',
    caso: ev.caso || null,          // { id, url, titulo, medio }
    plataformas: ev.plataformas || ['instagram', 'tiktok'],
    notas: ev.notas || '',
    creado: new Date().toISOString(),
  };
  set({ calendario: [...state.calendario, nuevo] });
  return nuevo;
}

export function updateEvento(id, patch) {
  set({ calendario: state.calendario.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
}

export function removeEvento(id) {
  set({ calendario: state.calendario.filter((e) => e.id !== id) });
}

export function eventosDe(fechaISO) {
  return state.calendario
    .filter((e) => e.fecha === fechaISO)
    .sort((a, b) => (a.hora || '99').localeCompare(b.hora || '99'));
}

/* ── guiones y favoritos ───────────────────────────────────── */

/**
 * Un guion es una lista de bloques: cada uno con lo que se dice, lo que
 * aparece en pantalla y su propio tiempo. Antes era un texto plano; los
 * guiones ya escritos se siguen leyendo y se convierten en un bloque.
 */
export function guardarGuion(itemId, bloques) {
  const lista = Array.isArray(bloques) ? bloques : [{ label: 'Guion', texto: String(bloques || ''), pantalla: '' }];
  set({
    guiones: {
      ...state.guiones,
      [itemId]: { v: 2, bloques: lista, actualizado: new Date().toISOString() },
    },
  });
}

/** Devuelve siempre una lista de bloques, venga de donde venga. */
export function leerGuion(itemId) {
  const g = state.guiones[itemId];
  if (!g) return null;
  if (Array.isArray(g.bloques)) return g.bloques;
  // Formato viejo: un solo textarea guardado como cadena.
  if (typeof g.texto === 'string' && g.texto.trim()) {
    return [{ label: 'Guion', texto: g.texto, pantalla: '' }];
  }
  return null;
}

/** El guion en texto corrido, para copiar, descargar o leer en el teleprónter. */
export function guionPlano(bloques = [], { conPantalla = false } = {}) {
  return bloques
    .filter((b) => (b.texto || '').trim())
    .map((b) => {
      const cab = b.label ? `[${b.label}]\n` : '';
      const pan = conPantalla && (b.pantalla || '').trim() ? `\n(en pantalla: ${b.pantalla.trim()})` : '';
      return `${cab}${b.texto.trim()}${pan}`;
    })
    .join('\n\n');
}

export function toggleFavorito(itemId) {
  const yes = state.favoritos.includes(itemId);
  set({ favoritos: yes ? state.favoritos.filter((x) => x !== itemId) : [...state.favoritos, itemId] });
  return !yes;
}
export function esFavorito(id) { return state.favoritos.includes(id); }

export function marcarVisto(id) {
  if (state.vistos.includes(id)) return;
  set({ vistos: [...state.vistos.slice(-400), id] }, { silent: true });
}
export function esVisto(id) { return state.vistos.includes(id); }

/* ── copia de seguridad ────────────────────────────────────── */

export function exportar() {
  const { feed, registry, status, vista, casoActivo, cargando, ultimoError, mesVisible, diaSeleccionado, ...d } = state;
  return JSON.stringify({ ...d, exportado: new Date().toISOString() }, null, 2);
}

export function importar(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!data || typeof data !== 'object') throw new Error('El archivo no tiene el formato esperado.');
  const limpio = data.schema === SCHEMA ? data : migrate(data);
  set({
    calendario: Array.isArray(limpio.calendario) ? limpio.calendario : [],
    guiones: limpio.guiones || {},
    favoritos: Array.isArray(limpio.favoritos) ? limpio.favoritos : [],
    filtros: { ...DEFAULTS.filtros, ...(limpio.filtros || {}) },
    tema: limpio.tema || 'oscuro',
  });
  return { eventos: state.calendario.length, guiones: Object.keys(state.guiones).length };
}

export function borrarTodo() {
  localStorage.removeItem(KEY);
  set(structuredClone(DEFAULTS), { persist: false });
}

/* ── acceso al feed ────────────────────────────────────────── */

export function itemPorId(id) { return state.feed?.items.find((i) => i.id === id) || null; }
export function clusterPorId(id) { return state.feed?.clusters.find((c) => c.id === id) || null; }
export function fuentePorId(id) { return state.registry?.sources.find((s) => s.id === id) || null; }

export function relacionadosDe(cluster) {
  if (!cluster) return [];
  return cluster.itemIds.map(itemPorId).filter(Boolean);
}

/**
 * Los expedientes que explican de dónde viene un caso, del más pertinente al
 * menos. Primero el de la relación, cuando el caso pertenece a una historia
 * de dos personas: es el que de verdad contesta "¿y por qué están liados?".
 * Después el del protagonista, y luego el de cualquier otro nombre del caso.
 */
export function expedientesDe(cluster, item = null) {
  const todos = state.contexto?.expedientes;
  if (!todos?.length || !cluster) return [];

  const clave = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9ñ]+/g, '-').replace(/^-|-$/g, '');

  const historia = state.red?.historias?.find((h) => h.tipo !== 'cobertura'
    && (h.capitulos || []).some((c) => (c.clusterIds || [c.clusterId]).includes(cluster.id)));

  const nombres = new Set();
  const prot = item?.brief?.entities?.protagonist;
  const nombreProt = typeof prot === 'string' ? prot : prot?.name;
  if (nombreProt) nombres.add(clave(nombreProt));
  for (const p of item?.brief?.entities?.people || []) nombres.add(clave(p.name));
  for (const o of item?.brief?.entities?.instituciones || []) nombres.add(clave(o.name));
  for (const o of item?.brief?.entities?.empresas || []) nombres.add(clave(o.name));

  const empresas = new Set((item?.brief?.entities?.empresas || []).map((o) => clave(o.name)));

  const puntuar = (e) => {
    if (historia && e.historiaId === historia.id) return 3;
    const suyo = e.clave.replace(/^ent:/, '');
    if (nombreProt && suyo === clave(nombreProt)) return 2;
    // Una empresa del caso va por delante de una persona secundaria: en una
    // noticia de contaminación, el expediente que explica algo es el de la
    // minera, no el del vecino que salió citado una vez.
    if (empresas.has(suyo)) return 2;
    if (nombres.has(suyo)) return 1;
    return 0;
  };

  return todos
    .map((e) => ({ e, p: puntuar(e) }))
    .filter((x) => x.p > 0)
    // A igualdad, manda el expediente que abarca más años: es el que explica
    // de dónde viene esto, que es justo lo que no trae la nota de hoy.
    .sort((a, z) => (z.p - a.p) || ((z.e.años?.length || 0) - (a.e.años?.length || 0)))
    .map((x) => x.e);
}
