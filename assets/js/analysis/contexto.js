/**
 * contexto.js — convierte una búsqueda en una línea de tiempo contable.
 *
 * Una búsqueda devuelve hasta cien titulares y la mayoría son el mismo hecho
 * contado por veinte medios distintos. Eso no es una línea de tiempo: es
 * ruido con fechas. Aquí se agrupan los titulares que hablan del mismo
 * momento y cada grupo pasa a ser un hito, con su fecha, su titular y
 * cuántos medios lo cubrieron.
 *
 * Cuántos medios cubrieron un hecho resulta ser el mejor indicador de si ese
 * hecho importa. Un titular que solo publicó un medio suele ser una nota de
 * relleno; uno que publicaron quince fue un momento de verdad. Por eso la
 * selección de hitos ordena por cobertura, pero reparte por años: si no,
 * los últimos dos meses se comen la lista entera y la historia parece
 * empezar ayer, que es el problema que veníamos a resolver.
 */

import { tokenSet, containment, titleCore, fold } from './text.js';

/** Palabras que no distinguen un hecho de otro. */
const VACIAS = new Set([
  'de', 'la', 'el', 'los', 'las', 'en', 'y', 'a', 'del', 'con', 'por', 'para',
  'un', 'una', 'al', 'su', 'sus', 'que', 'se', 'tras', 'sobre', 'como', 'más',
  'chile', 'chileno', 'chilena', 'hoy', 'nuevo', 'nueva', 'video', 'fotos',
]);

const utiles = (texto) => new Set([...tokenSet(fold(titleCore(texto)))]
  .filter((w) => w.length > 2 && !VACIAS.has(w)));

/**
 * Un hito tiene que hablar de lo que buscamos.
 *
 * El buscador devuelve resultados laxos: pedirle "Codelco Andina río Blanco
 * derrame" trae también "El Santo del día: San Federico" y "erupción del
 * volcán Calbuco". Sueltos se notan; colados en una línea de tiempo son
 * peores, porque la reserva de un hueco por año los asciende justo cuando
 * son lo único de ese año, y entonces la historia que le enseñas a alguien
 * dice que en 2018 lo que pasó fue una fila para cupos de pre kínder.
 *
 * El filtro es deliberadamente tonto: el titular tiene que nombrar algo de
 * lo que preguntaste. No juzga si la nota es interesante, solo si va del
 * tema. Prefiero perder un hito bueno a colar uno absurdo.
 */
export function esPertinente(titulo, obligatorias = []) {
  if (!obligatorias.length) return true;
  const palabras = new Set(fold(titulo).split(/[^a-z0-9ñ]+/).filter(Boolean));
  return obligatorias.some((o) => {
    // Palabras cortas fuera: comparar por trozos hacía que "río" encajara
    // dentro de "martirio" y la línea de tiempo de un derrame minero
    // terminara con "la memoria litúrgica del martirio de San Juan Bautista".
    const partes = fold(o).split(/[^a-z0-9ñ]+/).filter((w) => w.length >= 4);
    if (!partes.length) return false;
    // De un nombre de varias palabras se exigen todas: con una bastaba, y
    // "río Blanco" se daba por cumplido con cualquier río del país.
    return partes.every((w) => palabras.has(w));
  });
}

/** Dos notas son el mismo hecho si comparten casi todo y caen casi el mismo día. */
const MISMO_HECHO = 0.62;
const DIAS_CERCA = 5;

/**
 * Agrupa las notas de una búsqueda en hechos.
 *
 * El parecido se mide en las dos direcciones y se queda con el mayor: un
 * titular corto ("Parived desalojó el departamento") está contenido casi
 * entero en uno largo, pero el largo no está contenido en el corto, y son
 * el mismo hecho.
 */
export function agruparHechos(notas = [], obligatorias = [], tema = []) {
  const conSet = notas
    .map((n) => ({ ...n, set: utiles(n.titulo) }))
    .filter((n) => n.set.size >= 2 && esPertinente(n.titulo, obligatorias))
    .sort((a, z) => Date.parse(a.fecha) - Date.parse(z.fecha));

  const hechos = [];
  for (const n of conSet) {
    const t = Date.parse(n.fecha);
    let destino = null;
    for (const h of hechos) {
      if (Math.abs(t - h._t) > DIAS_CERCA * 864e5) continue;
      const p = Math.max(containment(n.set, h._set), containment(h._set, n.set));
      if (p >= MISMO_HECHO) { destino = h; break; }
    }
    if (destino) {
      destino.medios.add(n.medio || '—');
      destino.notas.push({ titulo: n.titulo, medio: n.medio, url: n.url, fecha: n.fecha });
      // El titular más corto suele ser el más limpio: menos coletillas del medio.
      if (n.titulo.length < destino.titulo.length) destino.titulo = n.titulo;
      continue;
    }
    hechos.push({
      _t: t, _set: n.set,
      // Una consulta por facetas trae sus propias palabras clave: las de
      // "permisos" no sirven para juzgar un resultado de "sanciones".
      _tema: n.tema && n.tema.length ? n.tema : tema,
      faceta: n.faceta || null,
      fecha: n.fecha, año: n.año, titulo: n.titulo,
      medios: new Set([n.medio || '—']),
      notas: [{ titulo: n.titulo, medio: n.medio, url: n.url, fecha: n.fecha }],
    });
  }

  return hechos.map((h) => ({
    fecha: h.fecha,
    año: h.año,
    titulo: h.titulo,
    cobertura: h.medios.size,
    url: h.notas[0].url,
    medio: h.notas[0].medio,
    // ¿Habla del asunto, o solo nombra a la persona? Buscar "Tonka Tomicic
    // departamento parived" también devuelve "Así lució Tonka Tomicic a la
    // espera del partido entre Chile y Brasil": la nombra, pero no tiene
    // nada que ver, y colada en la línea de tiempo hace que el guion diga
    // que la historia del desalojo empieza en una foto de fútbol de 2015.
    faceta: h.faceta,
    deltema: (h._tema || tema).some((t) => h._set.has(t)),
  }));
}

/**
 * Elige los hitos que se van a enseñar, repartidos en el tiempo.
 *
 * Primero se reserva un hueco por año (el hecho más cubierto de ese año),
 * porque un año sin hito desaparece de la historia. Con lo que sobra se
 * completa por cobertura. Así una historia de 2012 a 2026 enseña su arco
 * entero y no catorce notas de diciembre.
 */
export function baseDelTema(hechos = []) {
  // Si hay hechos que tocan el tema, la línea de tiempo se arma solo con
  // ellos. Los que únicamente nombran a la persona se guardan por si no
  // hubiera suficientes: es mejor una línea corta que una desviada.
  const delTema = hechos.filter((h) => h.deltema);
  return delTema.length >= 2 ? delTema : hechos;
}

export function elegirHitos(hechos = [], max = 14) {
  const base = baseDelTema(hechos);

  if (base.length <= max) return [...base].sort((a, z) => Date.parse(a.fecha) - Date.parse(z.fecha));

  const porAño = new Map();
  for (const h of base) {
    const l = porAño.get(h.año) || [];
    l.push(h);
    porAño.set(h.año, l);
  }

  const elegidos = new Set();
  // Un hueco por año, para que la historia no empiece ayer.
  for (const [, lista] of porAño) {
    lista.sort((a, z) => z.cobertura - a.cobertura);
    elegidos.add(lista[0]);
  }
  // Y un hueco por faceta, para que no se pierda ningún hilo. Ordenando
  // solo por cobertura, el de "permisos" desaparecía entero: las sanciones
  // las cubren más medios, y son justo las que no explican de dónde viene.
  const porFaceta = new Map();
  for (const h of base) {
    if (!h.faceta) continue;
    const l = porFaceta.get(h.faceta) || [];
    l.push(h);
    porFaceta.set(h.faceta, l);
  }
  for (const [, lista] of porFaceta) {
    if (lista.some((h) => elegidos.has(h))) continue;
    lista.sort((a, z) => z.cobertura - a.cobertura);
    elegidos.add(lista[0]);
  }
  const resto = base
    .filter((h) => !elegidos.has(h))
    .sort((a, z) => z.cobertura - a.cobertura);
  for (const h of resto) {
    if (elegidos.size >= max) break;
    elegidos.add(h);
  }

  return [...elegidos].sort((a, z) => Date.parse(a.fecha) - Date.parse(z.fecha));
}

/** El resumen de un expediente: cuánto abarca y cómo se reparte por año. */
export function resumirExpediente(hechos = []) {
  if (!hechos.length) return null;
  const porAño = new Map();
  for (const h of hechos) porAño.set(h.año, (porAño.get(h.año) || 0) + 1);
  const años = [...porAño.keys()].sort();
  const medios = new Set(hechos.map((h) => h.medio).filter(Boolean));
  return {
    desde: hechos[0].fecha,
    hasta: hechos[hechos.length - 1].fecha,
    años,
    hechos: hechos.length,
    medios: medios.size,
    porAño: años.map((a) => ({ año: a, n: porAño.get(a) })),
  };
}

/**
 * Arma un expediente completo a partir de las notas crudas de una búsqueda.
 * Devuelve null cuando no hay material: es mejor no enseñar nada que enseñar
 * una línea de tiempo de un solo punto, que no explica nada.
 */
export function armarExpediente({ clave, etiqueta, consulta, tipo, notas, obligatorias = [], tema = [] }) {
  const hechos = agruparHechos(notas, obligatorias, tema.map((t) => fold(t)));
  if (hechos.length < 2) return null;
  // El resumen se calcula sobre la misma base que los hitos. Calculándolo
  // sobre todos los hechos, la ficha anunciaba "2015–2026" y después
  // enseñaba una línea de tiempo que empezaba en 2022, porque lo de 2015
  // no era del tema y se había descartado.
  const base = baseDelTema(hechos);
  const hitos = elegirHitos(hechos);
  const resumen = resumirExpediente(base);
  return { clave, etiqueta, consulta, tipo, tema, hitos, ...resumen };
}

// ─────────────────────────────────────────────────────────────────────
// Qué expedientes vale la pena abrir
// ─────────────────────────────────────────────────────────────────────

/**
 * No se abre un expediente por cada caso: serían casi doscientas búsquedas
 * en cada recolección y la mayoría devolvería la misma nota de hoy. Se abren
 * por protagonista recurrente y por pareja de una historia, que es donde hay
 * algo que contar hacia atrás.
 */
const TOPE_EXPEDIENTES = 26;

/** Palabras que aparecen en todas las noticias y no sirven para buscar. */
const GENERICAS = new Set([
  'tras', 'luego', 'ahora', 'sigue', 'dice', 'dijo', 'aseguró', 'reveló',
  'confirmó', 'anunció', 'habló', 'contó', 'respondió', 'aclaró', 'sobre',
  'contra', 'entre', 'entrevista', 'programa', 'redes', 'sociales', 'video',
  'fotos', 'imágenes', 'polémica', 'critican', 'piden', 'nuevo', 'nueva',
  'primera', 'último', 'última', 'años', 'año', 'días', 'día', 'mientras',
]);

/**
 * Las palabras que mejor distinguen de qué va este asunto.
 *
 * Importa más de lo que parece: una búsqueda con solo el nombre devuelve lo
 * de los últimos tres meses y nada más, porque el buscador premia lo
 * reciente. Añadirle el tema es lo que abre los años. Medido: "SQM" devuelve
 * un año; "SQM litio Chile" devuelve cuatro.
 */
export function temaDe(textos = [], excluir = []) {
  const fuera = new Set(excluir.flatMap((e) => fold(e).split(/[^a-z0-9ñ]+/)).filter(Boolean));
  const cuenta = new Map();
  for (const t of textos) {
    for (const w of new Set(fold(titleCore(t)).split(/[^a-z0-9ñ]+/))) {
      if (w.length < 5 || VACIAS.has(w) || GENERICAS.has(w) || fuera.has(w)) continue;
      cuenta.set(w, (cuenta.get(w) || 0) + 1);
    }
  }
  return [...cuenta.entries()]
    .sort((a, z) => (z[1] - a[1]) || (z[0].length - a[0].length))
    .slice(0, 3)
    .map(([w]) => w);
}

/**
 * Las cuatro preguntas que se le hacen a una empresa o a un organismo.
 *
 * A una persona se le pregunta por su asunto del día y basta. A una empresa
 * no: lo que hay que saber es desde cuándo está, quién la autorizó, cuántas
 * veces la han sancionado y quién respondió por ella cada vez. Eso no sale
 * de los titulares de hoy, hay que preguntarlo aparte.
 *
 * Cada faceta lleva su propia lista de palabras, que sirve para dos cosas:
 * construir la consulta y, después, decidir si un resultado es del tema. El
 * buscador devuelve de todo, y sin esto el expediente de Codelco se llenaba
 * de acuerdos comerciales y sellos de responsabilidad.
 */
export const FACETAS = [
  {
    id: 'llegada', etiqueta: 'Llegada y operación',
    consulta: 'llegó a Chile OR inicio de operaciones OR adquirió OR fundada OR yacimiento',
    tema: ['llego', 'llegada', 'operaciones', 'adquirio', 'compro', 'fundada', 'yacimiento', 'faena', 'planta', 'inauguro'],
  },
  {
    id: 'permisos', etiqueta: 'Permisos',
    consulta: 'permiso ambiental OR aprobación OR resolución OR tramitación OR rechazo',
    tema: ['permiso', 'permisos', 'ambiental', 'aprobacion', 'aprobado', 'resolucion', 'tramitacion', 'rechazo', 'rechaza', 'calificacion'],
  },
  {
    id: 'sanciones', etiqueta: 'Sanciones',
    consulta: 'multa OR sanción OR cargos OR superintendencia OR demanda OR condena',
    // "cargos" se queda en la consulta pero no en el tema: significa
    // tanto una imputación como un puesto de trabajo, y colaba
    // "Carabineros ofrece empleos: conoce los cargos" como si fuera una
    // sanción. "Formulan cargos" sí es inequívoco.
    tema: ['multa', 'multan', 'sancion', 'sanciona', 'sancionatorio', 'formula', 'formulan',
      'superintendencia', 'demanda', 'demandan', 'condena', 'sumario', 'infraccion', 'incumplimiento'],
  },
  {
    id: 'responsabilidad', etiqueta: 'Quién respondió',
    consulta: 'ministro OR gobierno OR contraloría OR comisión investigadora OR renuncia',
    tema: ['ministro', 'ministra', 'gobierno', 'contraloria', 'comision', 'investigadora', 'renuncia', 'renuncio', 'destituido', 'interpelacion', 'presidente'],
  },
];

const claveDe = (s) => fold(s).replace(/[^a-z0-9ñ]+/g, '-').replace(/^-|-$/g, '');

/**
 * Decide qué buscar. Devuelve encargos, no resultados: quien los ejecuta es
 * la ingesta, que sabe de red y de caché, y así esta parte se puede probar
 * sin tocar internet.
 */
export function planExpedientes({ clusters = [], items = [], historias = [] } = {}) {
  const porId = new Map(items.map((i) => [i.id, i]));
  const titulosDe = (c) => (c.itemIds || [c.leadId]).map((id) => porId.get(id)?.title).filter(Boolean);

  // Quién sale, en cuántos casos y con qué titulares.
  const gente = new Map();
  // El protagonista viene a veces como texto y a veces como {name, count}:
  // sin esto, la clave salía "[object Object]" y se llevaba el primer puesto
  // del plan con el peso sumado de todos los casos.
  const aNombre = (x) => (typeof x === 'string' ? x : x?.name) || '';
  const anotar = (bruto, tipo, cluster, titulos) => {
    const nombre = aNombre(bruto);
    if (!nombre || nombre.length < 4) return;
    const k = claveDe(nombre);
    const e = gente.get(k) || { nombre, tipo, casos: new Set(), titulos: [], puntaje: 0 };
    e.casos.add(cluster.id);
    e.titulos.push(...titulos);
    e.puntaje = Math.max(e.puntaje, cluster.score || 0);
    if (tipo !== 'persona') e.tipo = tipo;            // una institución manda sobre una persona homónima
    if (bruto && typeof bruto === 'object' && bruto.generica) e.generica = true;
    gente.set(k, e);
  };

  for (const c of clusters) {
    const titulos = titulosDe(c);
    for (const id of c.itemIds || [c.leadId]) {
      const e = porId.get(id)?.brief?.entities;
      if (!e) continue;
      if (e.protagonist) anotar(e.protagonist, 'persona', c, titulos);
      for (const p of e.people || []) anotar(p.name, 'persona', c, titulos);
      // El objeto entero y no solo el nombre: trae la marca de genérica.
      for (const o of e.instituciones || []) anotar(o, 'institucion', c, titulos);
      for (const o of e.empresas || []) anotar(o, 'empresa', c, titulos);
    }
  }

  const encargos = [];
  const vistos = new Set();

  // 1. Las historias: la pareja que las define. Es donde el trasfondo de una
  //    relación es exactamente lo que falta para poder contarla.
  for (const h of historias) {
    const prot = (h.protagonistas || []).slice(0, 2).map(aNombre).filter(Boolean);
    if (prot.length < 2) continue;
    const clave = `par:${prot.map(claveDe).sort().join('+')}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const titulos = (h.capitulos || []).map((c) => c.titulo).filter(Boolean);
    encargos.push({
      clave, tipo: 'relacion',
      etiqueta: prot.join(' y '),
      consulta: `${prot.map((p) => `"${p}"`).join(' ')} ${temaDe(titulos, prot).slice(0, 1).join(' ')}`.trim(),
      obligatorias: prot,
      tema: temaDe(titulos, prot).slice(0, 1),
      historiaId: h.id,
      peso: (h.capitulos || []).length * 10,
    });
  }

  // 2. Quien sale en varios casos, o protagoniza uno grande. Las empresas e
  //    instituciones entran con menos casos: es ahí donde la historia larga
  //    (cuándo llegó, quién la autorizó) vale más y el nombre no cambia.
  for (const [k, e] of gente) {
    const nCasos = e.casos.size;
    const umbral = e.tipo === 'persona' ? 3 : 1;
    if (nCasos < umbral && e.puntaje < 70) continue;
    const clave = `ent:${k}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const tema = temaDe(e.titulos, [e.nombre]);
    // Las genéricas quedan fuera: ver el comentario de INSTITUCIONES.
    const esOrganizacion = (e.tipo === 'empresa' || e.tipo === 'institucion') && !e.generica;
    encargos.push({
      clave, tipo: esOrganizacion ? 'organizacion' : 'persona',
      etiqueta: e.nombre,
      consulta: `"${e.nombre}" ${tema.join(' ')}`.trim(),
      obligatorias: [e.nombre],
      tema,
      // A una organización se le pregunta además por su historia: desde
      // cuándo opera, quién la autorizó, cuántas veces la han sancionado.
      facetas: esOrganizacion
        ? FACETAS.map((f) => ({ ...f, consulta: `"${e.nombre}" ${f.consulta}` }))
        : null,
      // Pesan más porque cada una abre cinco consultas en vez de dos: si
      // entran, que sea por delante y no a medias.
      peso: nCasos * 5 + Math.round(e.puntaje / 10) + (esOrganizacion ? 12 : 0),
    });
  }

  return encargos.sort((a, z) => z.peso - a.peso).slice(0, TOPE_EXPEDIENTES);
}
