/**
 * linea.js — la línea de tiempo.
 *
 * Todo lo que pasó, en orden, sobre un eje de horas. Sirve para dos cosas:
 * ver de un vistazo a qué hora se movió el día, y seguir una historia
 * concreta capítulo a capítulo sin perder la referencia temporal.
 */
import { h, icon, mount, copy } from '../core/dom.js';
import { state } from '../core/store.js';
import { relativeLabel, longDate } from '../analysis/dates.js';

const HEATS = ['ardiendo', 'caliente', 'tibio', 'frio'];
let rango = 24;          // horas hacia atrás
let soloHistorias = false;

export function renderLinea(root, historiaId = null) {
  const feed = state.feed;
  if (!feed) return mount(root, h('div', { class: 'skel', style: { height: '400px' } }));

  const red = state.red;
  const historia = historiaId && red ? (red.historias || []).find((x) => x.id === historiaId) : null;

  const items = new Map((feed.items || []).map((i) => [i.id, i]));
  const enHistoria = feed.enHistoria || {};

  let casos = (feed.clusters || []).slice();
  if (historia) {
    const ids = new Set(historia.capitulos.map((c) => c.clusterId));
    casos = casos.filter((c) => ids.has(c.id));
  } else {
    const corte = Date.now() - rango * 3600000;
    casos = casos.filter((c) => new Date(c.latest).getTime() >= corte);
    if (soloHistorias) casos = casos.filter((c) => enHistoria[c.id]);
  }
  casos.sort((a, b) => new Date(b.latest) - new Date(a.latest));

  const porDia = new Map();
  for (const c of casos) {
    const d = new Date(c.latest);
    const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    if (!porDia.has(k)) porDia.set(k, { fecha: d, casos: [] });
    porDia.get(k).casos.push(c);
  }

  mount(root,
    cabecera(historia),
    historia ? null : controles(() => renderLinea(root, historiaId), feed),
    casos.length
      ? h('div', { class: 'tl-wrap' }, [...porDia.values()].map((dia) => bloqueDia(dia, items, enHistoria, historia)))
      : h('div', { class: 'empty' },
          h('p', {}, 'Nada en esta ventana de tiempo.'),
          h('button', { class: 'btn', onclick: () => { rango = 72; soloHistorias = false; renderLinea(root, historiaId); } }, 'Ampliar a 3 días')));
}

function cabecera(historia) {
  if (historia) {
    return h('header', { class: 'vista-head' },
      h('a', { class: 'volver', href: '#/historias' }, icon('x'), 'Todas las historias'),
      h('h1', {}, historia.titulo),
      h('p', { class: 'lead' }, `${historia.capitulos.length} capítulos a lo largo de ${historia.horas < 48 ? `${historia.horas} horas` : `${Math.round(historia.horas / 24)} días`}. ${historia.razon}`));
  }
  return h('header', { class: 'vista-head' },
    h('h1', {}, 'Línea de tiempo'),
    h('p', { class: 'lead' }, 'Todo en orden de llegada. El punto de color dice qué tan caliente está cada caso, y la etiqueta morada marca los que son capítulo de una historia más larga.'));
}

function controles(redibujar, feed) {
  const n = Object.keys(feed.enHistoria || {}).length;
  return h('div', { class: 'tl-controles' },
    h('div', { class: 'chips' },
      [[6, 'Últimas 6 h'], [12, '12 h'], [24, '24 h'], [72, '3 días'], [168, 'Semana']].map(([v, l]) =>
        h('button', { class: `chip${rango === v ? ' chip-on' : ''}`, onclick: () => { rango = v; redibujar(); } }, l))),
    n > 0 && h('button', {
      class: `chip${soloHistorias ? ' chip-on' : ''}`,
      onclick: () => { soloHistorias = !soloHistorias; redibujar(); },
    }, icon('historia'), `Solo capítulos de historias (${n})`));
}

function bloqueDia({ fecha, casos }, items, enHistoria, historia) {
  const hoy = new Date();
  const esHoy = fecha.toDateString() === hoy.toDateString();
  const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1);
  const esAyer = fecha.toDateString() === ayer.toDateString();
  const etiqueta = esHoy ? 'Hoy' : esAyer ? 'Ayer' : fecha.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });

  return h('section', { class: 'tl-dia' },
    h('h2', { class: 'tl-fecha' }, h('span', {}, etiqueta), h('span', { class: 'tl-conteo' }, `${casos.length} caso${casos.length > 1 ? 's' : ''}`)),
    h('ol', { class: 'tl' }, casos.map((c) => fila(c, items, enHistoria, historia))));
}

function fila(c, items, enHistoria, historia) {
  const lead = items.get(c.leadId);
  if (!lead) return null;
  const hora = new Date(c.latest).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  const hist = enHistoria[c.id];
  const cap = historia?.capitulos.find((x) => x.clusterId === c.id);

  return h('li', { class: `tl-item heat-${c.heat}` },
    h('div', { class: 'tl-eje' },
      h('time', { class: 'tl-hora', datetime: c.latest }, hora),
      h('span', { class: `tl-punto p-${c.heat}` })),
    h('div', { class: 'tl-card' },
      cap && h('span', { class: 'cap-n' }, `Capítulo ${cap.n} de ${historia.capitulos.length}`),
      h('a', { class: 'tl-tit', href: `#/caso/${c.id}` }, lead.title),
      lead.brief?.central && h('p', { class: 'tl-central' }, lead.brief.central),
      h('p', { class: 'tl-meta' },
        h('span', { class: `tag t-${lead.sourceTrust}` }, lead.sourceName),
        c.size > 1 ? h('span', { class: 'chip chip-xs' }, `${c.size} medios`) : null,
        c.independentGroups >= 2 ? h('span', { class: 'ok-pill' }, `${c.independentGroups} grupos`) : h('span', { class: 'warn-pill' }, 'una sola fuente'),
        !historia && hist ? h('a', { class: 'hist-pill', href: `#/linea/${hist.id}` }, icon('historia'), `${hist.titulo} · cap. ${hist.n}/${hist.total}`) : null)));
}
