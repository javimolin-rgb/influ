/**
 * live.js — "Actualizar ahora" desde el navegador.
 *
 * La carga normal lee data/feed.json, que genera la Acción de GitHub cada diez
 * minutos. Esto es para cuando no quieres esperar: consulta los medios en vivo
 * y rehace el análisis con los MISMOS módulos que usa la Acción, así que el
 * resultado es idéntico, solo que más fresco.
 *
 * Como los medios no envían cabeceras CORS, las peticiones pasan por un
 * reenviador público (ver fetcher.js). Es más lento y a veces alguno falla:
 * los medios que no respondan se conservan con lo que ya había.
 */
import { fetchText, pool } from './fetcher.js';
import { loadEndpoint, dedupeItems } from './normalize.js';
import { buildBrief, buildTimeline } from '../analysis/extract.js';
import { scoreItem, scoreCluster, reetiquetarCalor } from '../analysis/score.js';
import { clusterItems, confirmationNote } from '../analysis/cluster.js';

/**
 * @param {object} registry data/sources.json
 * @param {object} previo feed.json actual, para no perder lo ya recolectado
 * @param {(p:{hechos:number,total:number,medio:string})=>void} onProgreso
 */
export async function refrescarEnVivo(registry, previo = null, onProgreso = () => {}) {
  const t0 = Date.now();
  const fuentes = registry.sources.filter((s) => s.enabled && s.endpoints?.length);
  const recolectado = [];
  const estado = [];
  let hechos = 0;

  const resultados = await pool(fuentes, async (source) => {
    const endpoints = [...source.endpoints].sort((a, b) => (b.primary ? 1 : 0) - (a.primary ? 1 : 0));
    let ultimo;
    for (const ep of endpoints) {
      try {
        const r = await loadEndpoint(ep, source, {
          fetchText: (u) => fetchText(u, { timeout: 14000, ttl: 30000 }),
          groups: registry.groups, maxAgeH: 24, limit: 40,
        });
        if (r.items.length || ep === endpoints[endpoints.length - 1]) return { source, ...r };
      } catch (e) { ultimo = e; }
    }
    throw Object.assign(ultimo || new Error('sin endpoints'), { source });
  }, 3);

  for (const r of resultados) {
    hechos++;
    if (r.ok) {
      recolectado.push(...r.value.items);
      estado.push({ id: r.value.source.id, name: r.value.source.name, ok: true, count: r.value.items.length, format: r.value.format });
      onProgreso({ hechos, total: fuentes.length, medio: r.value.source.name });
    } else {
      const s = r.error?.source || r.item;
      estado.push({ id: s?.id, name: s?.name, ok: false, count: 0, error: String(r.error?.message || r.error).slice(0, 200) });
    }
  }

  // Conserva lo que ya estaba: si un medio no respondió ahora, sus notas siguen.
  const previos = previo?.items || [];
  const items = dedupeItems([...recolectado, ...previos])
    .filter((i) => !i.published || Date.now() - new Date(i.published).getTime() < 26 * 3600000)
    .sort((a, b) => new Date(b.published || 0) - new Date(a.published || 0))
    .slice(0, 260);

  // Rehace el análisis de todo, para que el orden sea coherente.
  const byId = Object.fromEntries(registry.sources.map((s) => [s.id, s]));
  const now = Date.now();
  for (const it of items) {
    const source = byId[it.sourceId] || {};
    const brief = buildBrief(it, source);
    const { score, parts } = scoreItem(it, source, brief, now);
    it.score = score; it.scoreParts = parts; it.area = brief.area;
    it.brief = brief;
    it.timeline = buildTimeline(brief, it).slice(0, 12);
  }

  const clusters = clusterItems(items).map((c) => {
    const s = scoreCluster(c, now);
    return {
      id: c.id, score: s.score, heat: s.heat, velocity: s.velocity, size: c.size,
      independentGroups: c.independentGroups,
      groups: c.groups.map((g) => ({ group: g.group, groupName: g.groupName, sources: g.sources })),
      sharedOwner: c.sharedOwner.map((g) => ({ groupName: g.groupName, sources: g.sources })),
      firstSeen: c.firstSeen, firstBy: c.firstBy, latest: c.latest,
      trustTop: c.trustTop, hasVerificador: c.hasVerificador, verificadores: c.verificadores,
      note: confirmationNote(c), area: c.lead.area, leadId: c.lead.id,
      itemIds: c.items.map((i) => i.id),
    };
  }).sort((a, b) => b.score - a.score);

  // El calor es relativo a esta tanda, así que se pone cuando ya está entera.
  reetiquetarCalor(clusters, now);

  return {
    schema: 2,
    generated: new Date().toISOString(),
    generatedBy: 'navegador',
    tookMs: Date.now() - t0,
    counts: { items: items.length, clusters: clusters.length, sourcesOk: estado.filter((s) => s.ok).length, sourcesTotal: estado.length },
    heats: clusters.reduce((a, c) => ({ ...a, [c.heat]: (a[c.heat] || 0) + 1 }), {}),
    items, clusters, estado,
  };
}
