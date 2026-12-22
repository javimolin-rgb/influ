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
import { tokenSet, jaccard, containment, fold, titleCore } from './text.js';
import { entityKey, entityList } from './relations.js';
import { canonicalizar } from './graph.js';
import { clasificarHecho, familiaHecho, etiquetaHecho } from './hechos.js';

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
  const protK = prot ? clave(entityKey({ ...prot, type: 'persona' })) : null;

  // Quién pesa de verdad en este caso. Una periodista que entrevista aparece
  // una sola vez y nunca como protagonista: nombrarla no vuelve dos historias
  // la misma. Cecilia Gutiérrez llegó a fusionar el caso Pancha Merino con el
  // de Marcelo Salas solo por firmar ambas notas.
  for (const [k, e] of personas) {
    e.sustantiva = k === protK || e.count >= 2;
  }
  const texto = items.map((i) => `${titleCore(i.title)} ${i.brief?.central || i.summary || ''}`).join(' ');

  return {
    cluster,
    lead,
    items,
    t: new Date(cluster.latest).getTime(),
    desde: new Date(cluster.firstSeen).getTime(),
    personas,
    otras,
    protagonista: protK,
    set: tokenSet(texto.slice(0, 600)),
    hecho: clasificarHecho(lead.title, lead.brief?.central || lead.summary || ''),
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

  const compartidas = [...a.personas.keys()].filter((k) => b.personas.has(k));
  // Solo vincula quien tiene peso en los dos casos; el resto es de paso.
  const comunes = compartidas.filter((k) => a.personas.get(k).sustantiva && b.personas.get(k).sustantiva);
  const dePaso = compartidas.filter((k) => !comunes.includes(k));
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

  // Un nombre mencionado al pasar en ambos lados suma algo, pero muy poco.
  if (dePaso.length && comunes.length) score += Math.min(dePaso.length, 2) * 0.25;

  // Sin ninguna persona de peso en común no hay historia, por mucho que el
  // texto se parezca ni por mucho que compartan nombres de paso.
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
    if (miembros.length < 2) continue;
    const idxs = new Set(miembros.map((m) => m.i));
    const razones = [...new Set(enlaces.filter((e) => idxs.has(e.a) && idxs.has(e.b)).flatMap((e) => e.razones))];
    const h = armar(miembros.map((m) => m.p), razones, raiz);
    // Un solo momento no es una historia, pero tampoco es ruido: es un hecho
    // que varios medios están cubriendo a la vez. Se marca y la vista lo
    // separa, en vez de descartarlo o hacerlo pasar por secuencia.
    h.tipo = h.capitulos.length >= 2 ? 'historia' : 'cobertura';
    historias.push(h);
  }

  return historias.sort((a, b) => new Date(b.hasta) - new Date(a.hasta));
}

/**
 * Agrupa los casos de una historia en momentos.
 *
 * Cuatro medios contando el mismo despido no son cuatro capítulos: son un
 * momento cubierto por cuatro medios. Antes la vista mostraba "Francesco
 * Gazzella, 4 capítulos" cuando los cuatro titulares decían lo mismo, y eso
 * hacía parecer que la historia avanzaba cuando no se había movido.
 */
const TRES_DIAS = 3 * 86400000;

function enMomentos(orden) {
  const huella = (p) => tokenSet(`${titleCore(p.lead.title)} ${p.lead.brief?.central || ''}`.slice(0, 300));
  const momentos = [];

  for (const p of orden) {
    const h = huella(p);
    const fam = familiaHecho(p.hecho);
    let destino = null;

    for (const m of momentos) {
      // Mismo hecho y a pocos días: es el mismo momento contado por otro
      // medio. Esta es la señal buena; el parecido de texto no sirve aquí
      // porque dentro de una historia todos los titulares usan las mismas
      // palabras, hablen del hecho que hablen.
      const mismaFamilia = fam && m.familia === fam;
      const cerca = Math.abs(p.desde - m.desde) <= TRES_DIAS;
      if (mismaFamilia && cerca) { destino = m; break; }

    }

    // Una nota en la que no se reconoce ningún hecho no es prueba de que la
    // historia avanzó: casi siempre es otro medio contando lo mismo con un
    // titular hecho de puras comillas. Así que se arrima al momento más
    // parecido en vez de abrir uno nuevo y hacer parecer que hubo novedad.
    if (!destino && !fam) {
      let mejor = null, mejorSim = 0;
      for (const m of momentos) {
        const sim = Math.max(jaccard(h, m.huella), containment(h, m.huella), containment(m.huella, h));
        if (sim > mejorSim) { mejorSim = sim; mejor = m; }
      }
      if (mejor && mejorSim >= 0.25) destino = mejor;
      else {
        // Sin parecido de texto, al menos la cercanía en el tiempo: dentro de
        // la misma historia y el mismo día y medio, es el mismo momento.
        const cerca = momentos
          .filter((m) => Math.abs(p.desde - m.desde) <= 36 * 3600000)
          .sort((a, b) => Math.abs(p.desde - a.desde) - Math.abs(p.desde - b.desde))[0];
        if (cerca) destino = cerca;
      }
    }

    if (destino) {
      destino.casos.push(p);
      destino.huella = new Set([...destino.huella, ...h]);
      destino.desde = Math.min(destino.desde, p.desde);
    } else {
      momentos.push({ casos: [p], huella: h, familia: fam, hecho: p.hecho, desde: p.desde });
    }
  }
  return momentos;
}

function armar(perfiles, razones, raiz) {
  const orden = [...perfiles].sort((a, b) => a.desde - b.desde);
  const ultimo = orden[orden.length - 1];
  const momentos = enMomentos(orden);

  // El reparto: quién aparece y en cuántos capítulos.
  const cast = new Map();
  for (const p of orden) {
    for (const [k, e] of p.personas) {
      const prev = cast.get(k);
      cast.set(k, {
        key: k, name: e.name, type: 'persona',
        menciones: (prev?.menciones || 0) + e.count,
        capitulos: (prev?.capitulos || 0) + 1,
        // Quien solo pasó por la nota no encabeza el reparto ni el título.
        pesa: (prev?.pesa || 0) + (e.sustantiva ? 1 : 0),
      });
    }
    for (const [k, e] of p.otras) {
      const prev = cast.get(k);
      cast.set(k, { key: k, name: e.name, type: e.type, menciones: (prev?.menciones || 0) + (e.count || 1), capitulos: (prev?.capitulos || 0) + 1 });
    }
  }
  const reparto = [...cast.values()].sort((a, b) => b.capitulos - a.capitulos || b.menciones - a.menciones);
  const conPeso = reparto.filter((r) => r.type === 'persona' && r.pesa > 0);
  const protagonistas = (conPeso.length ? conPeso : reparto.filter((r) => r.type === 'persona')).slice(0, 2);

  const horas = (ultimo.t - orden[0].desde) / 3600000;
  const desdeUltimo = (Date.now() - ultimo.t) / 3600000;

  return {
    id: `h-${orden[0].cluster.id}`,
    titulo: protagonistas.length >= 2
      ? `${protagonistas[0].name} y ${protagonistas[1].name}`
      : protagonistas[0]?.name || orden[0].lead.title.slice(0, 60),
    subtitulo: ultimo.lead.title,
    // Cada capítulo es un MOMENTO de la historia, no un titular suelto.
    capitulos: momentos.map((m, n) => {
      // Manda el caso con más respaldo: más medios independientes detrás.
      const guia = [...m.casos].sort((x, y) =>
        (y.cluster.independentGroups || 1) - (x.cluster.independentGroups || 1)
        || y.items.length - x.items.length)[0];
      const medios = [...new Set(m.casos.flatMap((p) => p.items.map((i) => i.sourceName)))];
      return {
        n: n + 1,
        hecho: m.hecho || guia.hecho || null,
        quePaso: etiquetaHecho(m.hecho || guia.hecho) || null,
        clusterId: guia.cluster.id,
        clusterIds: m.casos.map((p) => p.cluster.id),
        titulo: guia.lead.title,
        medio: guia.lead.sourceName,
        medios,
        nMedios: medios.length,
        url: guia.lead.url,
        image: m.casos.map((p) => p.lead.image).find(Boolean) || null,
        cuando: m.casos.reduce((a, p) => (p.cluster.firstSeen < a ? p.cluster.firstSeen : a), m.casos[0].cluster.firstSeen),
        hasta: m.casos.reduce((a, p) => (p.cluster.latest > a ? p.cluster.latest : a), m.casos[0].cluster.latest),
        notas: m.casos.reduce((a, p) => a + p.items.length, 0),
        gruposIndependientes: Math.max(...m.casos.map((p) => p.cluster.independentGroups || 1)),
        heat: m.casos.reduce((best, p) => (PESO_HEAT[p.cluster.heat] > PESO_HEAT[best] ? p.cluster.heat : best), 'frio'),
        central: guia.lead.brief?.central || guia.lead.summary || '',
        // Otros titulares del mismo momento, para ver cómo lo cuenta cada medio.
        otrosTitulares: m.casos.filter((p) => p !== guia).map((p) => ({ titulo: p.lead.title, medio: p.lead.sourceName, url: p.lead.url })),
      };
    }),
    momentos: momentos.length,
    casos: orden.length,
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
  for (const h of historias) for (const c of h.capitulos) {
    for (const id of c.clusterIds || [c.clusterId]) m.set(id, h);
  }
  return m;
}
