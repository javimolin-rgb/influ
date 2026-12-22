/**
 * sagas.js — encadena casos que son capítulos de una misma historia.
 *
 * Un "caso" (cluster) es un hecho: varios medios contando lo mismo hoy.
 * Una "historia" es el relato completo: la pelea del lunes, la disculpa del
 * martes y la reacción del miércoles son tres casos y UNA historia.
 *
 * Se unen cuando comparten gente y tema, dentro de una ventana de semanas.
 * Nunca se unen solo por compartir un nombre muy repetido: hace falta una
 * pareja de protagonistas en común, o un protagonista más parecido de texto.
 */
import { tokenSet, jaccard, fold, titleCore } from './text.js';
import { entityKey, entityList } from './relations.js';
import { canonicalizar } from './graph.js';

const VENTANA_DIAS = 21;
const UMBRAL = 4;

/* ── perfil de un caso ─────────────────────────────────────────── */

/** Reúne en un solo objeto todo lo que identifica a un caso. */
function perfil(cluster, byId, clave = (k) => k) {
  const items = cluster.itemIds.map((id) => byId.get(id)).filter(Boolean);
  const lead = byId.get(cluster.leadId) || items[0];
  if (!lead) return null;

  const personas = new Map();
  const otras = new Map();
  for (const it of items) {
    for (const e of entityList(it.brief || {})) {
      const destino = e.type === 'persona' ? personas : otras;
      const k = clave(e.key);
      const prev = destino.get(k);
      // Se queda la forma más larga del nombre: "Matías Torres" sobre "Mati Torres".
      const name = prev && prev.name.length >= e.name.length ? prev.name : e.name;
      destino.set(k, { ...e, key: k, name, count: (prev?.count || 0) + (e.count || 1) });
    }
  }

  const prot = lead.brief?.entities?.protagonist;
  const texto = items.map((i) => `${titleCore(i.title)} ${i.brief?.central || i.summary || ''}`).join(' ');

  return {
    cluster,
    lead,
    items,
    t: new Date(cluster.latest).getTime(),
    desde: new Date(cluster.firstSeen).getTime(),
    personas,
    otras,
    protagonista: prot ? clave(entityKey({ ...prot, type: 'persona' })) : null,
    set: tokenSet(texto.slice(0, 600)),
    area: cluster.area || lead.area,
  };
}

/* ── ¿son la misma historia? ───────────────────────────────────── */

/**
 * Puntaje de continuidad entre dos casos. Devuelve el puntaje y la razón
 * legible, porque la plataforma tiene que poder explicar por qué los unió.
 */
export function continuidad(a, b) {
  const razones = [];
  let score = 0;

  const comunes = [...a.personas.keys()].filter((k) => b.personas.has(k));
  const nombres = comunes.map((k) => a.personas.get(k).name);

  // Dos personas en común es la señal más fuerte: es la misma dupla.
  if (comunes.length >= 2) {
    score += 3 + Math.min(comunes.length - 2, 2);
    razones.push(`${nombres.slice(0, 2).join(' y ')} aparecen en ambos`);
  } else if (comunes.length === 1) {
    score += 1;
    razones.push(`${nombres[0]} aparece en ambos`);
  }

  // Mismo protagonista: el relato sigue a la misma persona.
  if (a.protagonista && a.protagonista === b.protagonista) {
    score += 2;
    const n = a.personas.get(a.protagonista)?.name;
    if (n && !razones.some((r) => r.startsWith(n))) razones.push(`${n} es protagonista de los dos`);
  }

  // Mismo programa, canal o institución de fondo.
  const esc = [...a.otras.keys()].filter((k) => b.otras.has(k));
  if (esc.length) {
    score += Math.min(esc.length, 2) * 0.5;
    razones.push(`mismo entorno: ${esc.map((k) => a.otras.get(k).name).slice(0, 2).join(', ')}`);
  }

  // Parecido de texto: que además se esté hablando de lo mismo.
  const sim = jaccard(a.set, b.set);
  if (sim > 0.08) {
    score += sim * 6;
    if (sim > 0.2) razones.push('cuentan lo mismo con otras palabras');
  }

  // Sin ninguna persona en común no hay historia, por mucho que el texto se parezca.
  if (comunes.length === 0) score = Math.min(score, 1.5);

  return { score, razones, comunes };
}

/* ── construcción ──────────────────────────────────────────────── */

export function buildHistorias(clusters = [], items = [], opts = {}) {
  const { ventanaDias = VENTANA_DIAS, umbral = UMBRAL } = opts;
  const byId = new Map(items.map((i) => [i.id, i]));

  // Un solo nombre por persona en todo el feed, igual que en el mapa: si no,
  // "Mati Torres" y "Matías Torres" romperían el hilo en dos historias.
  const censo = new Map();
  for (const it of items) {
    for (const e of entityList(it.brief || {})) {
      if (e.type !== 'persona') continue;
      const prev = censo.get(e.key);
      if (prev) prev.menciones += e.count || 1;
      else censo.set(e.key, { key: e.key, name: e.name, menciones: e.count || 1 });
    }
  }
  const { canon } = canonicalizar([...censo.values()]);
  const clave = (k) => canon.get(k) || k;

  const perfiles = clusters.map((c) => perfil(c, byId, clave)).filter(Boolean);
  if (!perfiles.length) return [];

  // Union-find: si A sigue a B y B sigue a C, los tres son una sola historia.
  const padre = perfiles.map((_, i) => i);
  const find = (i) => (padre[i] === i ? i : (padre[i] = find(padre[i])));
  const une = (i, j) => { const a = find(i), b = find(j); if (a !== b) padre[a] = b; };

  const ventanaMs = ventanaDias * 86400000;
  const enlaces = [];

  for (let i = 0; i < perfiles.length; i++) {
    for (let j = i + 1; j < perfiles.length; j++) {
      const A = perfiles[i], B = perfiles[j];
      if (Math.abs(A.t - B.t) > ventanaMs) continue;
      const { score, razones } = continuidad(A, B);
      if (score >= umbral) {
        une(i, j);
        enlaces.push({ a: i, b: j, score, razones });
      }
    }
  }

  // Agrupa por raíz.
  const grupos = new Map();
  perfiles.forEach((p, i) => {
    const r = find(i);
    if (!grupos.has(r)) grupos.set(r, []);
    grupos.get(r).push({ p, i });
  });

  const historias = [];
  for (const [raiz, miembros] of grupos) {
    if (miembros.length < 2) continue;      // una historia necesita al menos dos capítulos
    const idxs = new Set(miembros.map((m) => m.i));
    const razones = [...new Set(enlaces.filter((e) => idxs.has(e.a) && idxs.has(e.b)).flatMap((e) => e.razones))];
    historias.push(armar(miembros.map((m) => m.p), razones, raiz));
  }

  return historias.sort((a, b) => new Date(b.hasta) - new Date(a.hasta));
}

function armar(perfiles, razones, raiz) {
  const orden = [...perfiles].sort((a, b) => a.desde - b.desde);
  const ultimo = orden[orden.length - 1];

  // El reparto: quién aparece y en cuántos capítulos.
  const cast = new Map();
  for (const p of orden) {
    for (const [k, e] of p.personas) {
      const prev = cast.get(k);
      cast.set(k, { key: k, name: e.name, type: 'persona', menciones: (prev?.menciones || 0) + e.count, capitulos: (prev?.capitulos || 0) + 1 });
    }
    for (const [k, e] of p.otras) {
      const prev = cast.get(k);
      cast.set(k, { key: k, name: e.name, type: e.type, menciones: (prev?.menciones || 0) + (e.count || 1), capitulos: (prev?.capitulos || 0) + 1 });
    }
  }
  const reparto = [...cast.values()].sort((a, b) => b.capitulos - a.capitulos || b.menciones - a.menciones);
  const protagonistas = reparto.filter((r) => r.type === 'persona').slice(0, 2);

  const horas = (ultimo.t - orden[0].desde) / 3600000;
  const desdeUltimo = (Date.now() - ultimo.t) / 3600000;

  return {
    id: `h-${orden[0].cluster.id}`,
    titulo: protagonistas.length >= 2
      ? `${protagonistas[0].name} y ${protagonistas[1].name}`
      : protagonistas[0]?.name || orden[0].lead.title.slice(0, 60),
    subtitulo: ultimo.lead.title,
    capitulos: orden.map((p, n) => ({
      n: n + 1,
      clusterId: p.cluster.id,
      titulo: p.lead.title,
      medio: p.lead.sourceName,
      url: p.lead.url,
      image: p.lead.image || null,
      cuando: p.cluster.firstSeen,
      hasta: p.cluster.latest,
      notas: p.items.length,
      gruposIndependientes: p.cluster.independentGroups,
      heat: p.cluster.heat,
      central: p.lead.brief?.central || p.lead.summary || '',
    })),
    reparto: reparto.slice(0, 18),
    protagonistas: protagonistas.map((p) => p.name),
    desde: orden[0].cluster.firstSeen,
    hasta: ultimo.cluster.latest,
    horas: Math.round(horas),
    estado: desdeUltimo < 12 ? 'viva' : desdeUltimo < 72 ? 'enfriando' : 'cerrada',
    area: ultimo.area,
    heat: orden.reduce((best, p) => (PESO_HEAT[p.cluster.heat] > PESO_HEAT[best] ? p.cluster.heat : best), 'frio'),
    notas: orden.reduce((a, p) => a + p.items.length, 0),
    razon: razones.slice(0, 3).join(' · '),
    raiz,
  };
}

const PESO_HEAT = { ardiendo: 4, caliente: 3, tibio: 2, frio: 1 };

/** Índice casoId → historia, para enlazar desde la ficha. */
export function indexHistorias(historias = []) {
  const m = new Map();
  for (const h of historias) for (const c of h.capitulos) m.set(c.clusterId, h);
  return m;
}
