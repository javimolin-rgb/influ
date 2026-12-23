/**
 * app.js — arranque, navegación y actualización.
 */
import { h, icon, mount, $, toast } from './core/dom.js';
import { state, set, subscribe, save } from './core/store.js';
import { relativeLabel } from './analysis/dates.js';
import { renderRadar } from './views/radar.js';
import { renderCaso } from './views/caso.js';
import { renderCalendario } from './views/calendario.js';
import { renderEstudio } from './views/estudio.js';
import { renderFuentes } from './views/fuentes.js';
import { renderHistorias } from './views/historias.js';
import { renderMapa } from './views/mapa.js';
import { renderLinea } from './views/linea.js';
import { renderTendencias } from './views/tendencias.js';
import { renderSube } from './views/sube.js';
import { reetiquetarCalor } from './analysis/score.js';

const BASE = new URL('.', location.href);
const VISTAS = {
  radar:      { label: 'Radar',      icon: 'radar',    titulo: 'Radar',      sub: 'último minuto' },
  historias:  { label: 'Historias',  icon: 'historia', titulo: 'Historias',  sub: 'casos encadenados' },
  mapa:       { label: 'Mapa',       icon: 'red',      titulo: 'Mapa',       sub: 'red de contactos' },
  linea:      { label: 'Línea',      icon: 'linea',    titulo: 'Línea de tiempo', sub: 'todo en orden' },
  caso:       { label: 'Caso',       icon: 'case',     titulo: 'Caso',       sub: 'ficha para grabar' },
  estudio:    { label: 'Estudio',    icon: 'studio',   titulo: 'Estudio',    sub: 'guion y teleprónter' },
  calendario: { label: 'Calendario', icon: 'calendar', titulo: 'Calendario', sub: 'plan de contenido' },
  fuentes:    { label: 'Fuentes',    icon: 'sources',  titulo: 'Fuentes',    sub: 'registro de medios' },
  tendencias: { label: 'Tendencias', icon: 'search',   titulo: 'Tendencias', sub: 'qué busca Chile' },
  sube:       { label: 'Qué sube',   icon: 'pulse',    titulo: 'Qué sube',   sub: 'el pulso por área' },
};

/* ── carga de datos ───────────────────────────────────────── */

async function cargarJson(nombre, obligatorio = true) {
  const res = await fetch(new URL(`data/${nombre}`, BASE), { cache: 'no-store' });
  if (!res.ok) {
    if (obligatorio) throw new Error(`No se pudo leer data/${nombre} (HTTP ${res.status}).`);
    return null;
  }
  return res.json();
}

async function cargarTodo() {
  set({ cargando: true, ultimoError: null }, { persist: false });
  try {
    const [registry, feed, status, red, tendencias, contexto] = await Promise.all([
      cargarJson('sources.json'),
      cargarJson('feed.json', false),
      cargarJson('status.json', false),
      cargarJson('red.json', false),
      cargarJson('tendencias.json', false),
      cargarJson('contexto.json', false),
    ]);
    // El calor se decide aquí y no en la recolección: guardado, una tarjeta
    // seguiría diciendo "ardiendo" nueve horas después. Ver score.js.
    if (feed?.clusters) reetiquetarCalor(feed.clusters);
    set({ registry, feed, status, red, tendencias, contexto, cargando: false }, { persist: false });
    if (!feed) toast('Todavía no hay datos recolectados. Pulsa “Actualizar ahora” o espera a que corra la Acción.', 'bad');
  } catch (e) {
    set({ cargando: false, ultimoError: e.message }, { persist: false });
    toast(e.message, 'bad');
  }
}

/**
 * Rehace historias y mapa de contactos en el navegador, con la misma lógica
 * que usa la Acción. Si algo falla, se conserva lo anterior antes que dejar
 * las vistas en blanco.
 */
async function rearmarRed(feed) {
  try {
    const [{ buildHistorias }, { buildGraph }] = await Promise.all([
      import('./analysis/sagas.js'),
      import('./analysis/graph.js'),
    ]);
    const historias = buildHistorias(feed.clusters, feed.items);
    const graph = buildGraph(feed.items, feed.clusters, { minGrado: 1 });
    feed.enHistoria = {};
    for (const x of historias) {
      for (const c of x.capitulos) {
        feed.enHistoria[c.clusterId] = { id: x.id, titulo: x.titulo, n: c.n, total: x.capitulos.length, estado: x.estado };
      }
    }
    feed.historias = historias.length;
    return { schema: 1, generated: feed.generated, counts: { historias: historias.length, nodos: graph.nodes.length, vinculos: graph.edges.length }, historias, graph };
  } catch (e) {
    console.error('[red]', e);
    return state.red;
  }
}

/** Trae los medios en vivo desde el navegador. */
async function actualizarEnVivo() {
  if (state.cargando) return;
  if (!state.registry) return toast('Falta el registro de medios.', 'bad');
  set({ cargando: true, ultimoError: null }, { persist: false });
  pintarPulso('loading', 'consultando medios…');

  try {
    const { refrescarEnVivo } = await import('./ingest/live.js');
    const feed = await refrescarEnVivo(state.registry, state.feed, ({ hechos, total, medio }) => {
      pintarPulso('loading', `${hechos}/${total} · ${medio}`);
    });
    const fallidos = (feed.estado || []).filter((s) => !s.ok);

    // Las historias y el mapa se rehacen aquí mismo con los datos recién
    // traídos: si no, quedarían mostrando la foto de la última Acción.
    pintarPulso('loading', 'encadenando historias…');
    const red = await rearmarRed(feed);

    set({ feed, red, cargando: false }, { persist: false });
    toast(fallidos.length
      ? `${feed.counts.clusters} casos. ${fallidos.length} medio(s) no respondieron: ${fallidos.map((f) => f.name).join(', ')}.`
      : `${feed.counts.clusters} casos de ${feed.counts.sourcesOk} medios.`, fallidos.length ? '' : 'ok');
  } catch (e) {
    set({ cargando: false, ultimoError: e.message }, { persist: false });
    toast(`No se pudo actualizar en vivo: ${e.message}`, 'bad');
  }
}

/* ── estructura ───────────────────────────────────────────── */

function construirRail() {
  const nav = h('nav', { class: 'nav', 'aria-label': 'Secciones' },
    Object.entries(VISTAS).map(([id, v]) => h('button', {
      class: 'nav-item', type: 'button', id: `nav-${id}`,
      onclick: () => irA(id),
    }, icon(v.icon), h('span', {}, v.label), h('span', { class: 'nav-count', id: `count-${id}` }))));

  return h('aside', { class: 'rail' },
    h('div', { class: 'brand' },
      h('div', { class: 'brand-mark' }, 'R'),
      h('div', {}, h('div', { class: 'brand-name' }, 'Radar'), h('div', { class: 'brand-sub' }, 'Chile · minuto a minuto'))),
    nav,
    h('div', { class: 'rail-foot' },
      h('button', {
        class: 'nav-item', type: 'button', title: 'Cambiar entre claro y oscuro',
        onclick: () => {
          const t = state.tema === 'claro' ? 'oscuro' : 'claro';
          set({ tema: t });
          document.documentElement.dataset.tema = t;
        },
      }, icon(state.tema === 'claro' ? 'moon' : 'sun'), h('span', {}, state.tema === 'claro' ? 'Oscuro' : 'Claro')),
      h('a', { class: 'nav-item', href: 'https://github.com/javimolin-rgb/influ', target: '_blank', rel: 'noopener noreferrer' },
        icon('link'), h('span', {}, 'Repositorio'))),
  );
}

/* ── navegación de teléfono ───────────────────────────────── */

// En el teléfono no caben ocho secciones en una barra. Cuatro fijas, las que
// se usan al grabar, y el resto en una hoja. Antes había un carrusel
// horizontal que mostraba UNA sección y dejaba las otras siete fuera de
// pantalla: parecía que la app tenía una sola pestaña.
const TABS = ['radar', 'historias', 'estudio', 'calendario'];
const EN_HOJA = ['tendencias', 'sube', 'mapa', 'linea', 'fuentes', 'caso'];

function construirTabbar() {
  const tab = (id) => h('button', {
    class: 'tab', type: 'button', id: `tab-${id}`,
    onclick: () => { cerrarHoja(); irA(id); },
  }, icon(VISTAS[id].icon), h('span', {}, VISTAS[id].label));

  return h('nav', { class: 'tabbar', 'aria-label': 'Secciones' },
    TABS.map(tab),
    h('button', {
      class: 'tab', type: 'button', id: 'tab-mas', 'aria-haspopup': 'true',
      onclick: (e) => { e.stopPropagation(); alternarHoja(); },
    }, icon('more'), h('span', {}, 'Más')));
}

function construirHoja() {
  const fila = (id) => h('button', {
    class: 'hoja-it', type: 'button', id: `hoja-${id}`,
    onclick: () => { cerrarHoja(); irA(id); },
  }, icon(VISTAS[id].icon), h('span', {}, VISTAS[id].titulo),
     h('small', {}, VISTAS[id].sub));

  return h('div', { class: 'hoja-capa', id: 'hoja-capa', hidden: true, onclick: cerrarHoja },
    h('div', { class: 'hoja', onclick: (e) => e.stopPropagation() },
      h('div', { class: 'hoja-asa' }),
      EN_HOJA.map(fila),
      h('div', { class: 'hoja-sep' }),
      h('button', {
        class: 'hoja-it', type: 'button',
        onclick: () => {
          const t = state.tema === 'claro' ? 'oscuro' : 'claro';
          set({ tema: t });
          document.documentElement.dataset.tema = t;
          cerrarHoja();
        },
      }, icon(state.tema === 'claro' ? 'moon' : 'sun'),
         h('span', {}, state.tema === 'claro' ? 'Tema oscuro' : 'Tema claro')),
      h('a', {
        class: 'hoja-it', href: 'https://github.com/javimolin-rgb/influ',
        target: '_blank', rel: 'noopener noreferrer', onclick: cerrarHoja,
      }, icon('link'), h('span', {}, 'Repositorio'))));
}

function alternarHoja() {
  const c = document.getElementById('hoja-capa');
  if (c) c.hidden ? abrirHoja() : cerrarHoja();
}
function abrirHoja() {
  const c = document.getElementById('hoja-capa');
  if (!c) return;
  c.hidden = false;
  requestAnimationFrame(() => c.classList.add('abierta'));
}
function cerrarHoja() {
  const c = document.getElementById('hoja-capa');
  if (!c || c.hidden) return;
  c.classList.remove('abierta');
  setTimeout(() => { c.hidden = true; }, 180);
}

let pulsoEl, subEl, tituloEl;

function construirTopbar() {
  pulsoEl = h('span', { class: 'pulse', id: 'pulso' }, h('span', { class: 'pulse-dot' }), h('span', { class: 'pulse-txt' }, 'cargando…'));
  tituloEl = h('h1', {}, 'Radar');
  subEl = h('span', { class: 'topbar-sub' }, '');

  return h('header', { class: 'topbar' },
    tituloEl, subEl,
    h('span', { class: 'topbar-spacer' }),
    pulsoEl,
    h('button', {
      class: 'btn btn-primary', type: 'button', id: 'btn-refrescar',
      title: 'Consulta los medios en vivo, sin esperar a la recolección automática',
      onclick: actualizarEnVivo,
    }, icon('refresh', 'ico ico-sm'), h('span', {}, 'Actualizar ahora')),
  );
}

function pintarPulso(estado, texto) {
  if (!pulsoEl) return;
  pulsoEl.dataset.state = estado;
  pulsoEl.querySelector('.pulse-txt').textContent = texto;
}

function actualizarPulso() {
  if (state.cargando) return;
  if (state.ultimoError) return pintarPulso('error', 'sin datos');
  const f = state.feed;
  if (!f) return pintarPulso('error', 'sin datos');
  const edad = (Date.now() - new Date(f.generated).getTime()) / 60000;
  pintarPulso(edad > 25 ? 'stale' : 'ok',
    `${f.counts.clusters} casos · ${relativeLabel(f.generated)}${f.generatedBy === 'navegador' ? ' (en vivo)' : ''}`);
}

/* ── navegación ───────────────────────────────────────────── */

function irA(vista, { casoId } = {}) {
  const patch = { vista };
  if (casoId) patch.casoActivo = casoId;
  set(patch);
  location.hash = casoId ? `#/${vista}/${casoId}` : `#/${vista}`;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function leerHash() {
  const m = location.hash.match(/^#\/([a-z]+)(?:\/([\w.-]+))?/i);
  if (!m) return;
  const vista = VISTAS[m[1]] ? m[1] : 'radar';
  const patch = { vista };
  if (m[2]) {
    // La línea de tiempo recibe el id de una historia; el resto, el de un caso.
    if (vista === 'linea') patch.historiaActiva = m[2];
    else patch.casoActivo = m[2];
  } else if (vista === 'linea') patch.historiaActiva = null;
  set(patch, { silent: true });
}

/* ── pintado ──────────────────────────────────────────────── */

const raiz = {};

function pintar() {
  const v = state.vista;
  // Cada vez que se dibuja, y no solo al cargar: con el refresco automático
  // apagado y la página abierta toda la tarde, una tarjeta seguiría diciendo
  // "caliente" a las seis horas. Son 188 casos, no cuesta nada.
  if (state.feed?.clusters) reetiquetarCalor(state.feed.clusters);
  for (const [id, el] of Object.entries(raiz)) el.hidden = id !== v;

  for (const id of Object.keys(VISTAS)) {
    for (const pre of ['nav', 'tab', 'hoja']) {
      const btn = document.getElementById(`${pre}-${id}`);
      if (btn) id === v ? btn.setAttribute('aria-current', 'page') : btn.removeAttribute('aria-current');
    }
  }
  // «Más» se enciende cuando la sección abierta vive dentro de la hoja, para
  // que la barra nunca diga que estás en otro sitio del que estás.
  const btnMas = document.getElementById('tab-mas');
  if (btnMas) EN_HOJA.includes(v) ? btnMas.setAttribute('aria-current', 'page') : btnMas.removeAttribute('aria-current');

  const meta = VISTAS[v];
  tituloEl.textContent = meta.titulo;
  subEl.textContent = meta.sub;

  const cCasos = document.getElementById('count-radar');
  if (cCasos && state.feed) cCasos.textContent = String(state.feed.counts.clusters);
  const cHist = document.getElementById('count-historias');
  // Solo las que avanzan: una cobertura múltiple no es una historia, y poner
  // 8 en el contador cuando hay 1 haría creer que pasaron ocho cosas.
  if (cHist && state.red) {
    cHist.textContent = String((state.red.historias || []).filter((x) => x.tipo !== 'cobertura').length);
  }
  const cCal = document.getElementById('count-calendario');
  if (cCal) cCal.textContent = state.calendario.length ? String(state.calendario.length) : '';

  const opts = {
    onAbrir: (id) => irA('caso', { casoId: id }),
    onAbrirCaso: (id) => irA('caso', { casoId: id }),
    onVolver: () => irA('radar'),
    onIrEstudio: (id) => irA('estudio', { casoId: id }),
    // Desde "Qué sube" al radar ya filtrado por esa área: ver que algo sube
    // sin poder abrirlo deja la pregunta a medias.
    onArea: (area) => {
      set({ filtros: { ...state.filtros, area, soloEspectaculos: false } });
      irA('radar');
    },
  };

  try {
    if (v === 'radar')      renderRadar(raiz.radar, opts);
    if (v === 'caso')       renderCaso(raiz.caso, opts);
    if (v === 'estudio')    renderEstudio(raiz.estudio, opts);
    if (v === 'calendario') renderCalendario(raiz.calendario, opts);
    if (v === 'fuentes')    renderFuentes(raiz.fuentes);
    if (v === 'historias')  renderHistorias(raiz.historias);
    if (v === 'mapa')       renderMapa(raiz.mapa);
    if (v === 'linea')      renderLinea(raiz.linea, state.historiaActiva || null);
    if (v === 'tendencias') renderTendencias(raiz.tendencias, opts);
    if (v === 'sube')       renderSube(raiz.sube, opts);
  } catch (e) {
    console.error('[pintar]', e);
    mount(raiz[v], h('div', { class: 'empty' }, icon('alert'),
      h('h3', {}, 'Algo falló al dibujar esta vista'),
      h('p', {}, e.message),
      h('button', { class: 'btn', type: 'button', onclick: () => location.reload() }, 'Recargar')));
  }

  actualizarPulso();
}

/* ── arranque ─────────────────────────────────────────────── */

function iniciar() {
  document.documentElement.dataset.tema = state.tema;

  const app = h('div', { class: 'app' });
  const main = h('div', { class: 'main' }, construirTopbar());
  for (const id of Object.keys(VISTAS)) {
    raiz[id] = h('main', { class: 'view', id: `view-${id}`, hidden: true });
    main.appendChild(raiz[id]);
  }
  app.append(construirRail(), main, construirTabbar(), construirHoja());
  mount(document.getElementById('app') || document.body, app);

  leerHash();
  window.addEventListener('hashchange', () => { leerHash(); pintar(); });

  subscribe(() => pintar());
  pintar();

  // Pedimos a GitHub una recolección cada 10 minutos, pero medido en el
  // repositorio solo corre cada 5 o 7 horas: GitHub retrasa y se salta los
  // cron frecuentes, y no hay forma de obligarlo. Así que la app no se fía
  // del archivo publicado: si está viejo, sale a buscar los medios ella
  // misma desde el navegador, que es lo que de verdad da el último minuto.
  const FRESCURA_MIN = 25;
  const ESPERA_ENTRE_VIVOS_MIN = 15;
  let ultimoVivo = 0;

  const minutosDesde = (iso) => {
    const t = Date.parse(iso || '');
    return Number.isFinite(t) ? (Date.now() - t) / 60000 : Infinity;
  };
  const datosViejos = () => minutosDesde(state.feed?.generated) > FRESCURA_MIN;

  cargarTodo().then(() => {
    pintar();
    // Al abrir: si lo publicado ya no es "último minuto", se busca en vivo.
    if (state.autoRefrescar && datosViejos() && state.registry) {
      ultimoVivo = Date.now();
      actualizarEnVivo();
    }
  });

  setInterval(async () => {
    if (!state.autoRefrescar || state.cargando || document.hidden) return;
    try {
      const feed = await cargarJson('feed.json', false);
      if (feed && feed.generated !== state.feed?.generated) {
        set({ feed }, { persist: false });
        toast(`Datos nuevos: ${feed.counts.clusters} casos`, 'ok');
        return;
      }
    } catch { /* sin conexión: se reintenta en el próximo ciclo */ }

    // El archivo no se movió. Si además está viejo, lo traemos nosotros,
    // con un respiro entre intentos para no castigar a los medios.
    if (datosViejos() && (Date.now() - ultimoVivo) / 60000 >= ESPERA_ENTRE_VIVOS_MIN) {
      ultimoVivo = Date.now();
      actualizarEnVivo();
    }
  }, 120000);

  // En el teléfono la descripción de cada vista sale recortada a dos líneas;
  // un toque la abre. Es texto útil, así que se esconde, no se borra.
  document.addEventListener('click', (e) => {
    const p = e.target.closest?.('.view-head p, .vista-head p');
    if (p) p.classList.toggle('abierto');
  });

  // Atajos
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, select')) return;
    if (e.key === 'r') { e.preventDefault(); actualizarEnVivo(); }
    if (e.key === '/') { e.preventDefault(); irA('radar'); setTimeout(() => $('input[type=search]')?.focus(), 60); }
    const n = { 1: 'radar', 2: 'historias', 3: 'mapa', 4: 'linea', 5: 'caso', 6: 'estudio', 7: 'calendario', 8: 'fuentes' }[e.key];
    if (n) irA(n);
  });

  window.addEventListener('beforeunload', save);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
else iniciar();
