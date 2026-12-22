/**
 * cluster.js — agrupa las notas que hablan del mismo hecho.
 *
 * Regla de la Guía que se aplica aquí: "si varios sitios repiten la misma
 * fuente, cuenta como una sola". Por eso el grupo no cuenta medios, cuenta
 * GRUPOS DUEÑOS distintos: BioBioChile y Página 7 son el mismo grupo, así que
 * juntos siguen siendo una confirmación, no dos.
 */
import { tokenSet, jaccard, titleCore, fold } from './text.js';

const UMBRAL = 0.34;          // similitud mínima de titulares para unir
const VENTANA_H = 36;         // no une notas separadas por más de 36 h

/**
 * @param {Array} items notas normalizadas, ya con .score y .sourceGroup
 * @returns {Array} clusters ordenados por puntaje
 */
export function clusterItems(items = [], { umbral = UMBRAL, ventanaH = VENTANA_H } = {}) {
  const prepared = items
    .map((it) => ({ ...it, _set: tokenSet(`${titleCore(it.title)} ${it.summary || ''}`.slice(0, 400)), _t: new Date(it.published).getTime() }))
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  const clusters = [];
  for (const it of prepared) {
    let home = null, bestSim = 0;
    for (const c of clusters) {
      if (Math.abs(it._t - c._t) > ventanaH * 3600000) continue;
      const sim = Math.max(...c.items.map((m) => jaccard(it._set, m._set)));
      if (sim >= umbral && sim > bestSim) { bestSim = sim; home = c; }
    }
    if (home) { home.items.push(it); home._t = Math.max(home._t, it._t); }
    else clusters.push({ items: [it], _t: it._t });
  }

  return clusters.map(finalizeCluster);
}

function finalizeCluster(c) {
  const items = c.items.sort((a, b) => new Date(b.published) - new Date(a.published));
  const lead = items.reduce((best, i) => ((i.score ?? 0) > (best.score ?? 0) ? i : best), items[0]);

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
