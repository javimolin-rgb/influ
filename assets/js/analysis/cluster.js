/**
 * cluster.js — agrupa las notas que hablan del mismo hecho.
 *
 * Regla de la Guía que se aplica aquí: "si varios sitios repiten la misma
 * fuente, cuenta como una sola". Por eso el grupo no cuenta medios, cuenta
 * GRUPOS DUEÑOS distintos: BioBioChile y Página 7 son el mismo grupo, así que
 * juntos siguen siendo una confirmación, no dos.
 */
import { tokenSet, jaccard, containment, titleCore, fold } from './text.js';
import { clasificarHecho, familiaHecho } from './hechos.js';
import { canonicalizar } from './graph.js';
import { entityKey } from './relations.js';

const UMBRAL = 0.34;          // similitud mínima de titulares para unir
const VENTANA_H = 36;         // no une notas separadas por más de 36 h

/**
 * Jaccard castiga a los titulares de largo distinto: "Rating matinal lunes
 * 21" y "El matinal que está terminando el año en la cima" cuentan lo mismo
 * y daban 0,33, bajo el umbral. Por eso el 96% de los casos tenía una sola
 * nota y el radar mostraba la misma noticia tres veces.
 *
 * La contención (cuánto del titular corto está dentro del largo) sí los
 * reconoce, pero sola une de más. Los umbrales de abajo salen de medir los
 * pares reales del feed: los duplicados verdaderos llegan a 0,75 o traen
 * el mismo hecho, y los falsos (los distintos momentos de una historia,
 * los ratings de días distintos) se quedan en 0,60.
 */
const CONTENCION_SOLA = 0.7;    // tan parecidos que no hace falta nada más
const CONTENCION_HECHO = 0.38;  // con el mismo hecho detrás, basta menos
const CONTENCION_GENTE = 0.38;  // con el mismo elenco, menos todavía

/* La declaración es el cajón de sastre: no alcanza para unir por sí sola. */
const FAMILIAS_DEBILES = new Set(['declaracion', null, undefined]);

/**
 * Lugares que distinguen un hecho de otro. Dos temblores del mismo día, uno
 * en el norte y otro en el sur, comparten casi todas las palabras del titular
 * ("temblor", "magnitud", "epicentro", "revisa") y se fundían en uno solo.
 */
const LUGAR = /\b(?:norte|sur|centro|zona central|altiplano|austral|arica|iquique|antofagasta|calama|copiap[óo]|la serena|coquimbo|valpara[íi]so|vi[ñn]a del mar|san antonio|quillota|santiago|regi[óo]n metropolitana|rancagua|curic[óo]|talca|linares|chill[áa]n|concepci[óo]n|los [áa]ngeles|temuco|villarrica|valdivia|osorno|puerto montt|chilo[ée]|coyhaique|punta arenas|ays[ée]n|magallanes|atacama|tarapac[áa]|[ñn]uble|biob[íi]o|araucan[íi]a|los r[íi]os|los lagos|maule|o'?higgins)\b/gi;

/** Los lugares nombrados en un texto, en minúscula y sin repetir. */
function lugares(t = '') {
  return new Set((t.toLowerCase().match(LUGAR) || []).map((x) => x.trim()));
}

/** ¿Hablan de sitios distintos, sin ninguno en común? */
function lugaresEnConflicto(a, b) {
  if (!a.size || !b.size) return false;
  for (const x of a) if (b.has(x)) return false;
  return true;
}

/**
 * @param {Array} items notas normalizadas, ya con .score y .sourceGroup
 * @returns {Array} clusters ordenados por puntaje
 */
export function clusterItems(items = [], { umbral = UMBRAL, ventanaH = VENTANA_H } = {}) {
  // Un solo nombre por persona, igual que en el mapa y en las historias. Sin
  // esto el agrupador leía "Diego Armando Maradona" y "Diego Maradona" como
  // dos personas, no veía protagonista en común y dejaba la condena al
  // equipo médico repartida en dos casos.
  const censo = new Map();
  for (const it of items) {
    for (const e of (it.brief?.entities?.people || [])) {
      const k = entityKey({ ...e, type: 'persona' });
      if (!k) continue;
      const prev = censo.get(k);
      if (prev) prev.menciones += e.count || 1;
      else censo.set(k, { key: k, name: e.name, menciones: e.count || 1 });
    }
  }
  const { canon } = canonicalizar([...censo.values()]);
  const clave = (nombre) => {
    const k = entityKey({ name: nombre, type: 'persona' });
    return k ? (canon.get(k) || k) : (nombre || '').toLowerCase();
  };

  const prepared = items
    .map((it) => {
      const b = it.brief || {};
      return {
        ...it,
        _set: tokenSet(`${titleCore(it.title)} ${it.summary || ''}`.slice(0, 400)),
        _tit: tokenSet(titleCore(it.title)),
        _prot: b.entities?.protagonist?.name ? clave(b.entities.protagonist.name) : null,
        _gente: new Set((b.entities?.people || []).map((x) => clave(x.name))),
        _fam: familiaHecho(clasificarHecho(it.title, b.central || it.summary || '')),
        _lugares: lugares(it.title),
        _t: new Date(it.published).getTime(),
      };
    })
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  const clusters = [];
  for (const it of prepared) {
    let home = null, bestSim = 0;
    for (const c of clusters) {
      if (Math.abs(it._t - c._t) > ventanaH * 3600000) continue;
      // Un caso es UN hecho: si la nota choca con cualquiera de sus miembros,
      // no entra, por mucho que se parezca a otro. Sin esto, la reacción de
      // Gallina a las disculpas se colaba en el caso de su renuncia por
      // parecerse a una tercera nota del grupo.
      let sim = 0, vetada = false;
      for (const m of c.items) {
        const s2 = parecido(it, m, umbral);
        if (s2 < 0) { vetada = true; break; }
        if (s2 > sim) sim = s2;
      }
      if (!vetada && sim > 0 && sim > bestSim) { bestSim = sim; home = c; }
    }
    if (home) { home.items.push(it); home._t = Math.max(home._t, it._t); }
    else clusters.push({ items: [it], _t: it._t });
  }

  return fusionar(clusters, umbral, ventanaH).map(finalizeCluster);
}

/**
 * Segunda pasada: funde grupos entre sí.
 *
 * La primera pasada es voraz — cada nota entra a un grupo y ahí se queda —
 * y eso pierde las cadenas. Cuatro notas del despido de Gazzella quedaban en
 * tres grupos: la primera y la tercera no se parecen lo suficiente entre sí,
 * pero las dos se parecen a la cuarta. Si A toca a C y C toca a B, las tres
 * cuentan el mismo hecho.
 */
function fusionar(clusters, umbral, ventanaH) {
  const padre = clusters.map((_, i) => i);
  const find = (i) => (padre[i] === i ? i : (padre[i] = find(padre[i])));
  const ventanaMs = ventanaH * 3600000;

  for (let i = 0; i < clusters.length; i++) {
    for (let j = i + 1; j < clusters.length; j++) {
      if (find(i) === find(j)) continue;
      if (Math.abs(clusters[i]._t - clusters[j]._t) > ventanaMs) continue;

      // Basta un par que se reconozca, y ninguno que se contradiga.
      let toca = false, vetado = false;
      for (const a of clusters[i].items) {
        for (const b of clusters[j].items) {
          const s = parecido(a, b, umbral);
          if (s < 0) { vetado = true; break; }
          if (s > 0) toca = true;
        }
        if (vetado) break;
      }
      if (toca && !vetado) padre[find(i)] = find(j);
    }
  }

  const grupos = new Map();
  clusters.forEach((c, i) => {
    const r = find(i);
    if (!grupos.has(r)) grupos.set(r, { items: [], _t: 0 });
    const g = grupos.get(r);
    g.items.push(...c.items);
    g._t = Math.max(g._t, c._t);
  });
  return [...grupos.values()];
}

/**
 * Cuánto se parecen dos notas: un número para elegir el mejor grupo, 0 si no
 * alcanzan, y -1 cuando hay prueba de que son hechos distintos (veto).
 */
function parecido(a, b, umbral) {
  // Dos vetos antes de medir nada: por mucho que se parezcan las palabras,
  // no son el mismo hecho.
  if (lugaresEnConflicto(a._lugares, b._lugares)) return -1;

  const fuerteA = a._fam && !FAMILIAS_DEBILES.has(a._fam);
  const fuerteB = b._fam && !FAMILIAS_DEBILES.has(b._fam);
  const comunes = [...a._gente].filter((x) => b._gente.has(x)).length;
  const mismoElenco = comunes >= 2;

  // Con el mismo elenco y dos hechos distintos, lo que cambia es el momento:
  // la renuncia de Gallina y su reacción a las disculpas comparten medio
  // titular, y juntarlas esconde que pasó algo nuevo. Con una sola persona
  // en común no se veta: ahí "discusión" y "muerte" suelen ser el mismo
  // suceso contado desde dos ángulos.
  if (fuerteA && fuerteB && a._fam !== b._fam && mismoElenco) return -1;

  const jac = jaccard(a._set, b._set);
  if (jac >= umbral) return jac;

  const con = Math.max(containment(a._tit, b._tit), containment(b._tit, a._tit));

  // Casi el mismo titular: no hace falta más prueba.
  if (con >= CONTENCION_SOLA) return con;

  const mismaFamilia = fuerteA && a._fam === b._fam;
  if (mismaFamilia && con >= CONTENCION_HECHO) return con;

  // Mismo protagonista, o el mismo par de personas: es la misma nota contada
  // por otro medio, aunque cada uno destaque un verbo distinto.
  // Probado y descartado: pedir más parecido cuando un lado tiene hecho
  // reconocido y el otro no. Ese patrón aparece igual en las fusiones buenas
  // (Argandoña 0,50; Colo Colo 0,43) que en las malas (0,40), así que no
  // separa nada: solo movía el umbral ajustado a los ejemplos del día.
  const mismaGente = (a._prot && a._prot === b._prot) || mismoElenco;
  if (mismaGente && con >= CONTENCION_GENTE) return con;

  return 0;
}

/** Qué tan buena es una nota para encabezar el caso. */
function valorDeTitular(i) {
  let v = i.score ?? 0;
  const largo = (i.title || '').trim().length;
  if (largo < 30) v -= 12;            // "Rodrigo gallina renuncia once stream"
  if (i.titleFromSlug) v -= 8;        // titular reconstruido desde la URL
  if ((i.body || '').length > 400) v += 10;
  else if ((i.summary || '').length > 80) v += 4;
  else v -= 6;                        // sin nada que leer detrás
  return v;
}

function finalizeCluster(c) {
  const items = c.items.sort((a, b) => new Date(b.published) - new Date(a.published));
  // El titular del caso es el que va a leer ella, así que gana el que tenga
  // algo que contar. El puntaje solo mide interés; una nota corta y sin
  // cuerpo puede ganarle a la que trae el hecho completo.
  const lead = items.reduce((best, i) => (valorDeTitular(i) > valorDeTitular(best) ? i : best), items[0]);

  const groups = new Map();
  for (const i of items) {
    const g = i.sourceGroup || `solo:${i.sourceId}`;
    if (!groups.has(g)) groups.set(g, { group: g, groupName: i.sourceGroupName || i.sourceName, sources: [], trust: i.sourceTrust });
    const entry = groups.get(g);
    if (!entry.sources.includes(i.sourceName)) entry.sources.push(i.sourceName);
  }
  const groupList = [...groups.values()];

  const first = items.reduce((a, b) => (new Date(a.published) < new Date(b.published) ? a : b));
  const verificadores = items.filter((i) => i.sourceType === 'verificador');

  return {
    id: lead.id,
    lead,
    items,
    size: items.length,
    groups: groupList,
    independentGroups: groupList.length,
    sharedOwner: groupList.filter((g) => g.sources.length > 1),
    firstSeen: first.published,
    firstBy: first.sourceName,
    latest: items[0].published,
    trustTop: items.some((i) => i.sourceTrust === 'alta') ? 'alta' : items.some((i) => i.sourceTrust === 'media') ? 'media' : 'baja',
    hasVerificador: verificadores.length > 0,
    verificadores: verificadores.map((v) => ({ name: v.sourceName, url: v.url, title: v.title })),
    _t: c._t,
  };
}

/**
 * Explica en una línea el estado de confirmación del grupo,
 * siguiendo el criterio de la Guía.
 */
export function confirmationNote(cluster) {
  const n = cluster.independentGroups;
  const compartidos = cluster.sharedOwner;
  const parts = [];

  if (n >= 3) parts.push(`${n} grupos independientes lo publican.`);
  else if (n === 2) parts.push('Dos grupos independientes lo publican.');
  else parts.push('Un solo grupo lo publica: todavía es una sola fuente.');

  for (const g of compartidos) {
    parts.push(`${g.sources.join(' y ')} son del mismo grupo (${g.groupName}): cuentan como una.`);
  }
  if (cluster.hasVerificador) parts.push('Hay un verificador en el grupo: revisa qué concluyó.');
  if (cluster.trustTop !== 'alta') parts.push('Ningún medio de confianza alta lo tiene aún.');

  return parts.join(' ');
}

/** Agrupa por área temática, para las pestañas del radar. */
export function groupByArea(clusters = []) {
  const map = new Map();
  for (const c of clusters) {
    const a = c.lead.area || 'famosos';
    if (!map.has(a)) map.set(a, []);
    map.get(a).push(c);
  }
  return map;
}

/** Busca texto libre dentro de los grupos. */
export function searchClusters(clusters = [], query = '') {
  const q = fold(query).trim();
  if (!q) return clusters;
  const terms = q.split(/\s+/).filter(Boolean);
  return clusters.filter((c) =>
    c.items.some((i) => {
      const hay = fold(`${i.title} ${i.summary || ''} ${i.sourceName}`);
      return terms.every((t) => hay.includes(t));
    })
  );
}
