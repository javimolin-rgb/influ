#!/usr/bin/env node
/**
 * ingest.mjs — recolector que corre en la Acción de GitHub.
 *
 * Lee cada medio de data/sources.json, normaliza las notas, enriquece las más
 * recientes con el cuerpo real del artículo, construye la ficha de cada una,
 * las agrupa por hecho y escribe data/feed.json para que la página lo lea.
 *
 * Usa exactamente los mismos módulos de análisis que el navegador, así que lo
 * que ves en la página es lo que calculó esto.
 *
 * Uso:  node scripts/ingest.mjs [--limit N] [--no-enrich] [--source id] [--quiet]
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { fetchText, pool, sleep, UA } from '../assets/js/ingest/fetcher.js';
import { loadEndpoint, dedupeItems, scrubChrome, cerrarEnFrase } from '../assets/js/ingest/normalize.js';
import { parseArticleHtml } from '../assets/js/ingest/parsers.js';
import { stripHtml, clean, truncate } from '../assets/js/analysis/text.js';
import { buildBrief, buildTimeline } from '../assets/js/analysis/extract.js';
import { scoreItem, scoreCluster, reetiquetarCalor } from '../assets/js/analysis/score.js';
import { clusterItems, confirmationNote } from '../assets/js/analysis/cluster.js';
import { buildHistorias } from '../assets/js/analysis/sagas.js';
import { comprimirCaso, mezclarArchivo, revivir, DIAS_ARCHIVO } from '../assets/js/analysis/archivo.js';
import { parseTrends, FUENTE_TRENDS } from '../assets/js/ingest/tendencias.js';
import { cruzarTendencias } from '../assets/js/analysis/tendencias.js';
import { buildGraph } from '../assets/js/analysis/graph.js';
import { urlBusqueda, parseBusqueda } from '../assets/js/ingest/contexto.js';
import { planExpedientes, armarExpediente } from '../assets/js/analysis/contexto.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = resolve(ROOT, 'data');

/* ── opciones ─────────────────────────────────────────────────── */
const argv = process.argv.slice(2);
const opt = {
  limit:   num('--limit', 300),
  enrich:  !argv.includes('--no-enrich'),
  enrichMax: num('--enrich-max', 45),
  maxAgeH: num('--max-age', 48),
  only:    val('--source'),
  quiet:   argv.includes('--quiet'),
};
function num(flag, def) { const i = argv.indexOf(flag); return i >= 0 ? Number(argv[i + 1]) || def : def; }
function val(flag) { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : null; }
const log = (...a) => { if (!opt.quiet) console.log(...a); };

/* ── recolección ──────────────────────────────────────────────── */

async function main() {
  const t0 = Date.now();
  const registry = JSON.parse(await readFile(resolve(DATA, 'sources.json'), 'utf8'));
  const sources = registry.sources.filter((s) => s.enabled && s.endpoints?.length && (!opt.only || s.id === opt.only));

  log(`\n▶ Recolectando ${sources.length} medios…\n`);

  const status = [];
  const collected = [];

  const results = await pool(sources, async (source) => {
    const endpoints = [...source.endpoints].sort((a, b) => (b.primary ? 1 : 0) - (a.primary ? 1 : 0));
    const errores = [];
    for (const ep of endpoints) {
      try {
        const { items, format } = await loadEndpoint(ep, source, {
          fetchText, groups: registry.groups, maxAgeH: opt.maxAgeH, limit: 60,
        });
        // Cero notas recientes casi siempre significa endpoint congelado
        // (le pasa al news-sitemap viejo de BioBio). Se prueba el siguiente
        // antes de darlo por bueno; si no hay otro, se informa igual.
        if (!items.length && ep !== endpoints[endpoints.length - 1]) {
          errores.push(`${ep.url} → sin notas en las últimas ${opt.maxAgeH} h`);
          continue;
        }
        return { source, items, format, endpoint: ep.url, errores };
      } catch (e) {
        errores.push(`${ep.url} → ${e.message}`);
      }
    }
    throw Object.assign(new Error(errores.join(' | ')), { source });
  }, 5);

  for (const r of results) {
    if (r.ok) {
      const { source, items, format, endpoint } = r.value;
      collected.push(...items);
      status.push({ id: source.id, name: source.name, ok: true, count: items.length, format, endpoint, newest: items[0]?.published || null });
      log(`  ✓ ${source.name.padEnd(24)} ${String(items.length).padStart(3)} notas  [${format}]`);
    } else {
      const s = r.error.source || r.item;
      status.push({ id: s?.id, name: s?.name, ok: false, count: 0, error: truncate(r.error.message, 240) });
      log(`  ✗ ${(s?.name || '?').padEnd(24)} ${truncate(r.error.message, 90)}`);
    }
  }

  // Medios sin endpoint en vivo: quedan registrados para que la página lo diga.
  for (const s of registry.sources.filter((x) => !x.enabled || !x.endpoints?.length)) {
    status.push({ id: s.id, name: s.name, ok: false, count: 0, disabled: true, error: s.unavailable || 'Desactivado en data/sources.json' });
  }

  let items = dedupeItems(collected)
    .sort((a, b) => new Date(b.published || 0) - new Date(a.published || 0))
    .slice(0, opt.limit);
  log(`\n  ${items.length} notas únicas tras deduplicar.`);

  /* ── enriquecimiento ────────────────────────────────────────────
     Solo las más recientes que no traen cuerpo. Se visita la página del
     artículo para sacar JSON-LD y Open Graph: así hay puntos clave reales
     y no solo el titular. Se limita el total y se espacia por dominio. */
  if (opt.enrich) {
    const faltantes = items.filter((i) => !i.body || i.body.length < 400).slice(0, opt.enrichMax);
    log(`\n▶ Enriqueciendo ${faltantes.length} notas desde su página…`);
    let ok = 0;
    const porHost = new Map();
    for (const i of faltantes) porHost.set(i.host, [...(porHost.get(i.host) || []), i]);

    const tandas = await pool([...porHost.entries()], async ([host, lista]) => {
      let n = 0;
      for (const item of lista) {
        try {
          const { text } = await fetchText(item.url, { timeout: 12000, ttl: 0 });
          const art = parseArticleHtml(text);
          if (art.body) { item.body = scrubChrome(clean(stripHtml(art.body))).slice(0, 9000); n++; }
          // Los sitemaps sin <news:title> dejan un titular armado con el slug;
          // el de la página es el real.
          if (item.titleFromSlug && art.title) { item.title = clean(stripHtml(art.title)); item.titleFromSlug = false; }
          // El JSON-LD de algunos medios trae la descripción con etiquetas
          // dentro, y sin stripHtml salían impresas en la tarjeta.
          if (!item.summary && art.summary) item.summary = cerrarEnFrase(scrubChrome(clean(stripHtml(art.summary)))) || null;
          if (!item.image && art.image) item.image = art.image;
          if (!item.author && art.author) item.author = clean(stripHtml(art.author));
          if (!item.published && art.published) item.published = art.published;
          if (art.section) item.section = clean(stripHtml(art.section));
        } catch { /* una nota sin cuerpo no detiene el resto */ }
        await sleep(350);                     // cortesía con el servidor
      }
      return n;
    }, 4);
    ok = tandas.reduce((a, r) => a + (r.ok ? r.value : 0), 0);
    log(`  ✓ ${ok} notas con cuerpo completo.`);
  }

  /* ── análisis ─────────────────────────────────────────────────── */
  log(`\n▶ Analizando…`);
  const byId = Object.fromEntries(registry.sources.map((s) => [s.id, s]));
  const now = Date.now();

  for (const it of items) {
    const source = byId[it.sourceId] || {};
    const brief = buildBrief(it, source);
    const { score, parts } = scoreItem(it, source, brief, now);
    it.score = score;
    it.scoreParts = parts;
    it.area = brief.area;
    it.brief = slimBrief(brief);
    it.timeline = buildTimeline(brief, it).slice(0, 12);
  }

  const clusters = clusterItems(items).map((c) => {
    const s = scoreCluster(c, now);
    return {
      id: c.id,
      score: s.score,
      heat: s.heat,
      velocity: s.velocity,
      size: c.size,
      independentGroups: c.independentGroups,
      groups: c.groups.map((g) => ({ group: g.group, groupName: g.groupName, sources: g.sources })),
      sharedOwner: c.sharedOwner.map((g) => ({ groupName: g.groupName, sources: g.sources })),
      firstSeen: c.firstSeen,
      firstBy: c.firstBy,
      latest: c.latest,
      trustTop: c.trustTop,
      hasVerificador: c.hasVerificador,
      verificadores: c.verificadores,
      note: confirmationNote(c),
      area: c.lead.area,
      leadId: c.lead.id,
      itemIds: c.items.map((i) => i.id),
    };
  }).sort((a, b) => b.score - a.score);

  // El calor es relativo a la tanda entera, así que se pone al final. Lo
  // guardado se vuelve a calcular al abrir la página, pero que el archivo
  // tampoco mienta mientras tanto.
  reetiquetarCalor(clusters, now);

  const heats = clusters.reduce((a, c) => ({ ...a, [c.heat]: (a[c.heat] || 0) + 1 }), {});
  log(`  ${clusters.length} casos agrupados.  ${Object.entries(heats).map(([k, v]) => `${k}:${v}`).join('  ')}`);

  /* ── historias y red de contactos ─────────────────────────────── */
  /* ── archivo ───────────────────────────────────────────────────
     Los feeds de los medios abarcan unas pocas horas, así que sin memoria
     entre corridas una historia nunca podía durar más de un día. Se guarda
     una versión mínima de cada caso y las historias se arman sobre todo lo
     acumulado, no solo sobre lo de ahora. */
  const porId = new Map(items.map((i) => [i.id, i]));
  let archivoPrevio = [];
  try { archivoPrevio = JSON.parse(await readFile(resolve(DATA, 'archivo.json'), 'utf8')).casos || []; } catch { /* primera corrida */ }
  const archivo = mezclarArchivo(archivoPrevio, clusters.map((c) => comprimirCaso(c, porId)).filter(Boolean));
  const dias = archivo.length
    ? Math.round((Date.now() - new Date(archivo[archivo.length - 1].hasta).getTime()) / 86400000)
    : 0;
  log(`\n▶ Archivo: ${archivo.length} casos, ${dias} días de memoria.`);
  await writeFile(resolve(DATA, 'archivo.json'),
    JSON.stringify({ generated: new Date().toISOString(), dias: DIAS_ARCHIVO, casos: archivo }, null, 0), 'utf8');

  // Las historias se arman sobre el archivo, que ya incluye lo de esta
  // corrida. Los casos de ahora van en su forma completa.
  const rev = revivir(archivo.filter((r) => !porId.has(`arch-${r.id}`) && !clusters.some((c) => c.id === r.id)));
  const historias = buildHistorias([...clusters, ...rev.clusters], [...items, ...rev.items]);
  const graph = buildGraph(items, clusters, { minGrado: 1 });
  log(`  ${historias.length} historias encadenadas · red de ${graph.nodes.length} nombres y ${graph.edges.length} vínculos.`);

  // Índice liviano para que la ficha de un caso sepa a qué historia pertenece
  // sin tener que cargar el archivo completo de la red.
  const enHistoria = {};
  // Una cobertura es un solo momento contado por varios medios, no una
  // historia que avanza: marcarla dejaba etiquetas de "capítulo 1 de 1".
  for (const h of historias.filter((x) => x.tipo !== 'cobertura')) {
    for (const c of h.capitulos) {
      // Un momento puede abarcar varios casos.
      for (const id of (c.clusterIds || [c.clusterId])) {
        enHistoria[id] = { id: h.id, titulo: h.titulo, n: c.n, total: h.capitulos.length, estado: h.estado };
      }
    }
  }

  /* ── salida ───────────────────────────────────────────────────── */
  const feed = {
    schema: 2,
    generated: new Date().toISOString(),
    generatedBy: process.env.GITHUB_RUN_ID ? `github-actions#${process.env.GITHUB_RUN_ID}` : 'local',
    tookMs: Date.now() - t0,
    counts: { items: items.length, clusters: clusters.length, sourcesOk: status.filter((s) => s.ok).length, sourcesTotal: status.length },
    heats,
    historias: historias.length,
    enHistoria,
    items,
    clusters,
  };

  const red = {
    schema: 1,
    generated: feed.generated,
    counts: { historias: historias.filter((x) => x.tipo !== 'cobertura').length, coberturas: historias.filter((x) => x.tipo === 'cobertura').length, grupos: historias.length, nodos: graph.nodes.length, vinculos: graph.edges.length },
    historias,
    graph,
  };

  if (!existsSync(DATA)) await mkdir(DATA, { recursive: true });
  // Qué busca Chile ahora mismo, y cuáles de esas búsquedas no tienen
  // todavía un caso en el Radar: eso es un hueco que ella puede llenar.
  let tendencias = [];
  try {
    const { text: xml } = await fetchText(FUENTE_TRENDS, { timeout: 15000, ttl: 0 });
    tendencias = cruzarTendencias(parseTrends(xml), clusters, items);
    log(`tendencias: ${tendencias.length} búsquedas, ${tendencias.filter((t) => !t.casoId).length} sin caso`);
  } catch (e) {
    log(`tendencias: no se pudieron leer (${e.message})`);
  }
  await writeFile(resolve(DATA, 'tendencias.json'),
    JSON.stringify({ generated: new Date().toISOString(), fuente: 'Google Trends Chile', busquedas: tendencias }), 'utf8');

  /* ── el trasfondo de cada asunto ──────────────────────────────────
     Dos consultas por expediente y no una: sin operador de fecha el
     buscador premia lo reciente y devuelve solo los últimos tres meses,
     que es justo lo que ya tenemos. La segunda, con "before:", es la que
     abre los años. Medido con la minera Dominga: la primera consulta da
     2026; la segunda, de 2015 a 2026, con la aprobación, el rechazo y el
     inicio de obras. */
  const corte = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const plan = planExpedientes({ clusters, items, historias });
  const expedientes = [];
  let fallos = 0;
  for (let i = 0; i < plan.length; i += 4) {
    const tanda = plan.slice(i, i + 4);
    const hechos = await Promise.all(tanda.map(async (enc) => {
      const notas = [];
      const pedir = async (q, faceta, tema) => {
        try {
          const { text } = await fetchText(urlBusqueda(q), { timeout: 20000, ttl: 6 * 3600e3 });
          notas.push(...parseBusqueda(text).map((n) => ({ ...n, faceta, tema })));
        } catch { fallos++; }
      };
      // Lo del día, y lo del día pero hacia atrás.
      await pedir(enc.consulta, null, enc.tema);
      await pedir(`${enc.consulta} before:${corte}`, null, enc.tema);
      // Y, si es una empresa o un organismo, sus cuatro preguntas. Solo
      // hacia atrás: lo reciente ya lo trajeron las dos de arriba, y cada
      // consulta de más es medio segundo más de recolección.
      for (const f of enc.facetas || []) {
        await pedir(`${f.consulta} before:${corte}`, f.id, f.tema);
      }
      // El mismo enlace sale en las dos consultas cuando cae justo en el corte.
      const unicas = [...new Map(notas.map((n) => [n.url, n])).values()];
      return armarExpediente({ ...enc, notas: unicas });
    }));
    expedientes.push(...hechos.filter(Boolean));
  }
  const conAños = expedientes.filter((e) => e.años.length > 1).length;
  const orgs = expedientes.filter((e) => e.tipo === 'organizacion').length;
  log(`contexto: ${expedientes.length} expedientes de ${plan.length} pedidos (${orgs} de empresas u organismos), ${conAños} con más de un año${fallos ? `, ${fallos} consultas fallidas` : ''}`);
  await writeFile(resolve(DATA, 'contexto.json'),
    JSON.stringify({ generated: new Date().toISOString(), expedientes }), 'utf8');

  await writeFile(resolve(DATA, 'feed.json'), JSON.stringify(feed), 'utf8');
  await writeFile(resolve(DATA, 'red.json'), JSON.stringify(red), 'utf8');
  // Memoria entre corridas: sin ella, un tropiezo de red se lee igual que un
  // medio muerto. Se arrastra cuándo fue la última vez que cada fuente trajo
  // algo, para poder distinguirlos en la tabla de Fuentes.
  let previo = [];
  try { previo = JSON.parse(await readFile(resolve(DATA, 'status.json'), 'utf8')).sources || []; } catch { /* primera corrida */ }
  const antes = Object.fromEntries(previo.map((s) => [s.id, s]));
  for (const s of status) {
    const p = antes[s.id] || {};
    s.lastOk = s.count > 0 ? feed.generated : (p.lastOk || null);
    s.fallosSeguidos = s.count > 0 ? 0 : (p.fallosSeguidos || 0) + 1;
  }

  await writeFile(resolve(DATA, 'status.json'), JSON.stringify({ generated: feed.generated, tookMs: feed.tookMs, ventanaH: opt.maxAgeH, tope: opt.limit, sources: status }, null, 2), 'utf8');

  log(`\n✓ data/feed.json  (${(JSON.stringify(feed).length / 1024).toFixed(0)} KB)`);
  log(`✓ data/red.json   (${(JSON.stringify(red).length / 1024).toFixed(0)} KB)  en ${((Date.now() - t0) / 1000).toFixed(1)}s\n`);
}

/** Deja en la ficha solo lo que la página usa, para no inflar el JSON. */
function slimBrief(b) {
  return {
    central: b.central,
    centralSeconds: b.centralSeconds,
    keyPoints: b.keyPoints,
    pendientes: b.pendientes,
    quotes: b.quotes.slice(0, 4),
    dates: b.dates.slice(0, 8),
    primaryDate: b.primaryDate,
    signals: b.signals.map((s) => ({ id: s.id, tipo: s.tipo, label: s.label, means: s.means, count: s.count, evidence: s.evidence?.slice(0, 1) || [] })),
    sensitive: b.sensitive,
    verdict: b.verdict,
    signalScore: b.signalScore,
    hooks: b.hooks,
    who: b.who,
    readSeconds: b.readSeconds,
    hasBody: b.hasBody,
    entities: {
      protagonist: b.entities.protagonist,
      people: b.entities.people.slice(0, 8),
      canales: b.entities.canales,
      programas: b.entities.programas,
      instituciones: b.entities.instituciones,
      empresas: b.entities.empresas,
      figures: b.entities.figures.slice(0, 6),
      handles: b.entities.handles.slice(0, 6),
      tags: b.entities.tags.slice(0, 6),
    },
  };
}

main().catch((e) => { console.error('\n✗ Falló la recolección:', e); process.exit(1); });
