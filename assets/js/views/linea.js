/**
 * linea.js — la línea de tiempo.
 *
 * Todo lo que pasó, en orden, sobre un eje de horas. Sirve para dos cosas:
 * ver de un vistazo a qué hora se movió el día, y seguir una historia
 * concreta momento a momento sin perder la referencia temporal.
 */
import { h, icon, mount, copy } from '../core/dom.js';
import { state } from '../core/store.js';
import { relativeLabel, longDate } from '../analysis/dates.js';

const HEATS = ['ardiendo', 'caliente', 'tibio', 'frio'];
let rango = 24;          // horas hacia atrás
let soloHistorias = false;
let area = 'todas';
// Por tandas: con la ventana abierta la línea medía casi 30.000 px de alto.
// Al tocar cualquier filtro se vuelve a la primera, abajo.
let tanda = 25;

const AREAS = {
  todas: 'Todo', famosos: 'Famosos y redes', realities: 'Realities',
  tv: 'TV y rating', musica: 'Música', judicial: 'Judicial',
  actualidad: 'Actualidad', internacional: 'Internacional',
};
const ESPECTACULO = ['famosos', 'realities', 'tv', 'musica'];

/** Los casos que pasan todo menos el filtro que se está contando. */
function pasan(feed, enHistoria, { rango: hrs, area: ar, soloHistorias: soloH }) {
  const corte = Date.now() - hrs * 3600000;
  return (feed.clusters || []).filter((c) => {
    if (new Date(c.latest).getTime() < corte) return false;
    if (ar === 'espectaculos' ? !ESPECTACULO.includes(c.area) : ar !== 'todas' && c.area !== ar) return false;
    if (soloH && !enHistoria[c.id]) return false;
    return true;
  });
}

export function renderLinea(root, historiaId = null) {
  const feed = state.feed;
  if (!feed) return mount(root, h('div', { class: 'skel', style: { height: '400px' } }));

  const red = state.red;
  const historia = historiaId && red ? (red.historias || []).find((x) => x.id === historiaId) : null;

  const items = new Map((feed.items || []).map((i) => [i.id, i]));
  const enHistoria = feed.enHistoria || {};

  let casos;
  if (historia) {
    // Un momento puede abarcar varios casos: con clusterId a secas se perdían
    // los demás y la historia salía más corta de lo que es.
    const ids = new Set(historia.capitulos.flatMap((c) => c.clusterIds || [c.clusterId]));
    casos = (feed.clusters || []).filter((c) => ids.has(c.id));
  } else {
    casos = pasan(feed, enHistoria, { rango, area, soloHistorias });
  }
  casos.sort((a, b) => new Date(b.latest) - new Date(a.latest));

  // Dentro de una historia se muestran todos sus momentos: son pocos y
  // cortarlos rompería el relato. El corte es solo para la línea general.
  const total = casos.length;
  if (!historia) casos = casos.slice(0, tanda);
  const quedan = total - casos.length;

  const porDia = new Map();
  for (const c of casos) {
    const d = new Date(c.latest);
    const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    if (!porDia.has(k)) porDia.set(k, { fecha: d, casos: [] });
    porDia.get(k).casos.push(c);
  }

  mount(root,
    cabecera(historia),
    historia ? null : controles(() => renderLinea(root, historiaId), feed, enHistoria),
    casos.length
      ? h('div', {},
          h('div', { class: 'tl-wrap' }, [...porDia.values()].map((dia) => bloqueDia(dia, items, enHistoria, historia))),
          quedan > 0
            ? h('div', { class: 'ver-mas' },
                h('button', {
                  class: 'btn', type: 'button',
                  onclick: () => { tanda += 25; renderLinea(root, historiaId); },
                }, `Ver ${Math.min(quedan, 25)} casos más`),
                h('span', { class: 'ver-mas-n' }, `${casos.length} de ${total}`))
            : null)
      : h('div', { class: 'empty' },
          h('p', {}, 'Nada en esta ventana de tiempo.'),
          h('button', { class: 'btn', onclick: () => { rango = 168; soloHistorias = false; area = 'todas'; renderLinea(root, historiaId); } }, 'Soltar los filtros')));
}

/** Cuánto duró la historia, en palabras que signifiquen algo. */
function lapso(horas) {
  if (!horas || horas < 1) return 'en menos de una hora';
  if (horas === 1) return 'en una hora';
  if (horas < 48) return `a lo largo de ${horas} horas`;
  return `a lo largo de ${Math.round(horas / 24)} días`;
}

function cabecera(historia) {
  if (historia) {
    return h('header', { class: 'vista-head' },
      h('a', { class: 'volver', href: '#/historias' }, icon('x'), 'Todas las historias'),
      h('h1', {}, historia.titulo),
      h('p', { class: 'lead' }, `${historia.capitulos.length} momentos ${lapso(historia.horas)}. ${historia.razon}`));
  }
  return h('header', { class: 'vista-head' },
    h('h1', {}, 'Línea de tiempo'),
    h('p', { class: 'lead' }, 'Todo en orden de llegada, agrupado por hora. El punto de color dice qué tan caliente está cada caso, y la etiqueta morada marca los que son momento de una historia más larga.'));
}

function controles(redibujarCrudo, feed, enHistoria) {
  // Cualquier cambio de filtro vuelve a la primera tanda: si no, cambiabas
  // de área y seguías con 100 casos pintados de la búsqueda anterior.
  const redibujar = () => { tanda = 25; redibujarCrudo(); };
  const cuenta = (patch) => pasan(feed, enHistoria, { rango, area, soloHistorias, ...patch }).length;

  // Antes los rangos no decían nada y varios daban lo mismo: con un feed de
  // un día, "3 días" y "Semana" devuelven exactamente los mismos casos.
  const rangos = [[6, '6 h'], [12, '12 h'], [24, '24 h'], [72, '3 días'], [168, 'Semana']]
    .map(([v, l]) => ({ v, l, n: cuenta({ rango: v }) }));
  const utiles = rangos.filter((r, i) => i === 0 || r.n > rangos[i - 1].n || r.v === rango);

  const areas = [['todas', AREAS.todas], ['espectaculos', 'Solo espectáculos'],
    ...Object.entries(AREAS).filter(([k]) => k !== 'todas')]
    .map(([k, l]) => ({ k, l, n: cuenta({ area: k }) }))
    .filter((a) => a.n > 0 || a.k === area);

  const nHist = cuenta({ soloHistorias: true });

  return h('div', { class: 'tl-controles' },
    h('div', { class: 'chips' },
      utiles.map(({ v, l, n }) => h('button', {
        class: `chip${rango === v ? ' chip-on' : ''}`,
        onclick: () => { rango = v; redibujar(); },
      }, l, h('span', { class: 'chip-count' }, String(n))))),
    h('div', { class: 'chips' },
      areas.map(({ k, l, n }) => h('button', {
        class: `chip${area === k ? ' chip-on' : ''}`,
        onclick: () => { area = k; redibujar(); },
      }, l, h('span', { class: 'chip-count' }, String(n))))),
    nHist > 0 && h('button', {
      class: `chip${soloHistorias ? ' chip-on' : ''}`,
      onclick: () => { soloHistorias = !soloHistorias; redibujar(); },
    }, icon('historia'), `Solo lo que sigue una historia (${nHist})`));
}

function bloqueDia({ fecha, casos }, items, enHistoria, historia) {
  const hoy = new Date();
  const esHoy = fecha.toDateString() === hoy.toDateString();
  const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1);
  const esAyer = fecha.toDateString() === ayer.toDateString();
  const etiqueta = esHoy ? 'Hoy' : esAyer ? 'Ayer' : fecha.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });

  // La vista existe para ver a qué hora se movió el día, pero agrupaba solo
  // por día: con un feed de 24 horas era una lista plana de 130 titulares.
  const porHora = new Map();
  for (const c of casos) {
    const hh = new Date(c.latest).getHours();
    if (!porHora.has(hh)) porHora.set(hh, []);
    porHora.get(hh).push(c);
  }
  const horas = [...porHora.entries()].sort((a, b) => b[0] - a[0]);
  const pico = Math.max(...horas.map(([, cs]) => cs.length), 1);

  return h('section', { class: 'tl-dia' },
    h('h2', { class: 'tl-fecha' },
      h('span', {}, etiqueta),
      h('span', { class: 'tl-conteo' }, `${casos.length} caso${casos.length > 1 ? 's' : ''}`)),
    horas.map(([hh, cs]) => h('div', { class: 'tl-hora-bloque' },
      h('h3', { class: 'tl-hora-tit' },
        h('span', { class: 'tl-hh' }, `${String(hh).padStart(2, '0')}:00`),
        // Una barra proporcional deja ver de un vistazo cuándo se movió el día.
        h('span', { class: 'tl-barra', style: { width: `${Math.round((cs.length / pico) * 100)}%` } }),
        h('span', { class: 'tl-hora-n' }, String(cs.length))),
      h('ol', { class: 'tl' }, cs.map((c) => fila(c, items, enHistoria, historia))))));
}

function fila(c, items, enHistoria, historia) {
  const lead = items.get(c.leadId);
  if (!lead) return null;
  const hora = new Date(c.latest).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  const hist = enHistoria[c.id];
  const cap = historia?.capitulos.find((x) => (x.clusterIds || [x.clusterId]).includes(c.id));

  return h('li', { class: `tl-item heat-${c.heat}` },
    h('div', { class: 'tl-eje' },
      h('time', { class: 'tl-hora', datetime: c.latest }, hora),
      h('span', { class: `tl-punto p-${c.heat}` })),
    h('div', { class: 'tl-card' },
      cap && h('span', { class: 'cap-n' }, `Momento ${cap.n} de ${historia.capitulos.length}`),
      h('a', { class: 'tl-tit', href: `#/caso/${c.id}` }, lead.title),
      lead.brief?.central && h('p', { class: 'tl-central' }, lead.brief.central),
      h('p', { class: 'tl-meta' },
        h('span', { class: `tag t-${lead.sourceTrust}` }, lead.sourceName),
        // "2 medios" junto a "una sola fuente" se leía como una contradicción;
        // son dos medios del mismo dueño, y así se dice.
        c.independentGroups >= 2
          ? h('span', { class: 'ok-pill' }, `${c.independentGroups} grupos independientes`)
          : h('span', { class: 'warn-pill' }, c.size > 1 ? `${c.size} medios, un solo grupo` : 'una sola fuente'),
        !historia && hist ? h('a', { class: 'hist-pill', href: `#/linea/${hist.id}` }, icon('historia'), `${hist.titulo} · momento ${hist.n}/${hist.total}`) : null)));
}
