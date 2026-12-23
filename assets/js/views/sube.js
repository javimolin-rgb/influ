/**
 * Qué área sube: el pulso del día por tema.
 *
 * Tres columnas y ninguna inventada. El ritmo sale de la hora a la que
 * publican los medios; las búsquedas, del volumen que da Google Trends; los
 * casos, de tu propio radar. Donde se busca más de lo que tienes, hay hueco.
 */
import { h, mount, icon } from '../core/dom.js';
import { state } from '../core/store.js';
import { AREAS, colorArea, etiquetaArea } from '../core/areas.js';
import { pulsoPorArea, VENTANA_H } from '../analysis/pulso.js';
import { guessArea } from '../analysis/extract.js';
import { extractEntities } from '../analysis/entities.js';
import { relativeLabel } from '../analysis/dates.js';

const pct = (x) => `${x >= 0 ? '+' : ''}${Math.round(x * 100)}%`;
const pp = (x) => `${x >= 0 ? '+' : ''}${Math.round(x * 100)} pp`;
const miles = (n) => (n >= 1000 ? `${Math.round(n / 1000)} mil` : String(n || 0));

/** Clasifica el texto de una búsqueda con el mismo criterio que una nota. */
const clasificar = (texto, titulo) =>
  guessArea(texto, extractEntities({ title: titulo, summary: '', body: texto }), titulo);

export function renderSube(root, { onAbrir, onArea } = {}) {
  const feed = state.feed;
  if (!feed?.items?.length) {
    return mount(root, h('div', { class: 'empty' },
      icon('pulse', 'ico-xl'),
      h('h3', {}, 'Todavía no hay con qué medir'),
      h('p', {}, 'El pulso necesita notas con hora de publicación. Pulsa «Actualizar ahora».')));
  }

  const porId = new Map(feed.items.map((i) => [i.id, i]));
  const casos = (feed.clusters || []).map((c) => ({ area: c.area || porId.get(c.leadId)?.area }));
  const p = pulsoPorArea({
    items: feed.items,
    casos,
    busquedas: state.tendencias?.busquedas || [],
    clasificar,
  });

  const conMovimiento = p.filas.filter((f) => f.cambio !== null);
  const sube = conMovimiento.filter((f) => f.cambio > 0.15);
  const baja = conMovimiento.filter((f) => f.cambio < -0.15);
  const huecos = p.filas.filter((f) => f.hueco > 0.05).sort((a, z) => z.hueco - a.hueco);

  mount(root,
    cabecera(p),
    resumen(sube, baja, huecos),
    h('section', { class: 'pls-sec' },
      h('h2', { class: 'pls-h' }, 'Área por área'),
      h('div', { class: 'pls-tabla' },
        h('div', { class: 'pls-fila pls-cab' },
          h('span', {}, 'Área'),
          h('span', { class: 'pls-num', title: `Notas publicadas en las últimas ${VENTANA_H} horas, comparadas con las ${VENTANA_H} anteriores y con el ritmo general` }, 'Ritmo'),
          h('span', { class: 'pls-num' }, 'Notas'),
          h('span', { class: 'pls-num' }, 'Búsquedas'),
          h('span', { class: 'pls-num' }, 'Casos')),
        p.filas.map((f) => fila(f, onArea)))),
    p.deFuera.length ? deFuera(p.deFuera) : null,
    nota(p));
}

function cabecera(p) {
  return h('header', { class: 'view-head' },
    h('div', {},
      h('h1', {}, 'Qué sube'),
      h('p', { class: 'view-sub' },
        `Ventana de ${p.ventana} h · ${p.notasReciente} notas frente a ${p.notasPrevio} de las ${p.ventana} h anteriores`)),
    h('span', { class: 'pls-corte' }, `Última nota ${relativeLabel(new Date(p.corte).toISOString())}`));
}

/** La lectura en una frase, que es para lo que se abre esta vista. */
function resumen(sube, baja, huecos) {
  const trozos = [];
  if (sube.length) {
    trozos.push(h('p', {},
      'Sube ', ...entre(sube.map((f) => marca(f))), '.'));
  } else {
    trozos.push(h('p', {}, 'Ahora mismo no hay ningún área subiendo con claridad.'));
  }
  if (baja.length) trozos.push(h('p', { class: 'pls-baja' }, 'Pierde fuerza ', ...entre(baja.map((f) => marca(f))), '.'));
  if (huecos.length) {
    // Con el término a la vista y no solo el área. Trends mete búsquedas que
    // no son de acá aunque vengan en español —béisbol venezolano, cantantes
    // de otros países—, y filtrarlas a ojo sería adivinar: es más honesto
    // enseñar qué las empuja y que lo juzgues tú en un segundo.
    trozos.push(h('p', {},
      'Se busca más de lo que tienes en ',
      ...entre(huecos.map((f) => h('span', {},
        marca(f),
        f.terminos[0] ? h('span', { class: 'pls-leve' }, ` (${f.terminos[0].termino})`) : null))),
      '. Ahí es donde puedes llegar primero.'));
  }
  return h('section', { class: 'pls-resumen' }, trozos);
}

/** "a, b y c", con el área en su color. */
function entre(nodos) {
  const out = [];
  nodos.forEach((n, i) => {
    if (i > 0) out.push(h('span', {}, i === nodos.length - 1 ? ' y ' : ', '));
    out.push(n);
  });
  return out;
}

const marca = (f) => h('strong', { class: 'pls-marca', style: { '--c': colorArea(f.area) } }, f.etiqueta);

function fila(f, onArea) {
  const dir = f.cambio === null ? 'quieta' : f.cambio > 0.15 ? 'arriba' : f.cambio < -0.15 ? 'abajo' : 'igual';
  return h('button', {
    class: `pls-fila pls-${dir}`,
    type: 'button',
    style: { '--c': colorArea(f.area) },
    // Lleva al radar ya filtrado por esa área: ver que algo sube sin poder
    // abrirlo es media respuesta.
    onclick: () => onArea?.(f.area),
    title: `Ver los casos de ${f.etiqueta} en el radar`,
  },
    h('span', { class: 'pls-area' }, h('i', { class: 'pls-punto' }), f.etiqueta),
    h('span', { class: 'pls-num pls-cambio' },
      f.cambio === null
        ? h('em', { title: 'Hacen falta al menos 6 notas entre las dos ventanas para que el porcentaje signifique algo' }, 'pocos datos')
        : pct(f.cambio)),
    h('span', { class: 'pls-num pls-leve' }, `${f.reciente} / ${f.previo}`),
    h('span', { class: 'pls-num' },
      f.busquedas ? miles(f.busquedas) : h('span', { class: 'pls-leve' }, '—')),
    h('span', { class: 'pls-num pls-leve' }, String(f.casos)),
    f.hueco > 0.05 ? h('span', { class: 'pls-hueco' }, `hueco ${pp(f.hueco)}`) : null,
    f.terminos.length
      ? h('span', { class: 'pls-terminos' }, f.terminos.slice(0, 4).map((t) => t.termino).join(' · '))
      : null);
}

function deFuera(lista) {
  return h('section', { class: 'pls-sec' },
    h('h2', { class: 'pls-h' }, 'Se busca, pero no es de Chile'),
    h('p', { class: 'pls-sub' },
      'Google Trends con geo=CL trae tráfico que no es de acá: partidos de la NBA con titulares en inglés, '
      + 'códigos de promoción de apuestas, ligas de otros países. No entran en el pulso de ningún área, '
      + 'pero se enseñan para que no parezca que se perdieron.'),
    h('ul', { class: 'pls-fuera' },
      lista.map((x) => h('li', {}, h('span', {}, x.termino), h('b', {}, miles(x.volumen))))));
}

function nota(p) {
  return h('p', { class: 'pls-nota' },
    icon('info'),
    h('span', {},
      `El ritmo compara las últimas ${p.ventana} horas con las ${p.ventana} anteriores, pero no en bruto: `
      + 'de madrugada los medios chilenos publican la mitad, y midiendo así todas las áreas parecían caer un 40%. '
      + 'Lo que se compara es el trozo que se lleva cada área, no cuántas notas hay. '
      + 'Las búsquedas son el volumen de Google Trends del día, no de la ventana: no hay fuente pública con el detalle por hora.'));
}
