/**
 * Qué está buscando Chile, y qué de eso no tienes cubierto.
 */
import { h, mount, icon } from '../core/dom.js';
import { state, set } from '../core/store.js';
import { AREAS, colorArea, etiquetaArea } from '../core/areas.js';
import { relativeLabel } from '../analysis/dates.js';

const miles = (n) => n >= 1000 ? `${Math.round(n / 1000)} mil` : String(n || 0);

export function renderTendencias(root, { onAbrir } = {}) {
  const t = state.tendencias;

  if (!t || !t.busquedas?.length) {
    return mount(root,
      cabecera(null),
      h('div', { class: 'empty' },
        icon('search', 'ico-xl'),
        h('h3', {}, 'Todavía no hay tendencias'),
        h('p', {}, 'Se leen junto con los medios. Pulsa «Actualizar ahora» o espera a la próxima recolección.')));
  }

  const huecos = t.busquedas.filter((b) => !b.casoId);
  const cubiertas = t.busquedas.filter((b) => b.casoId);

  mount(root,
    cabecera(t),
    huecos.length
      ? h('section', { class: 'tnd-sec' },
          h('h2', { class: 'tnd-h' }, `Se busca y no lo tienes · ${huecos.length}`),
          h('p', { class: 'tnd-sub' }, 'Nadie de tus medios lo ha contado todavía, o la recolección no lo alcanzó. Aquí es donde puedes llegar primero.'),
          h('div', { class: 'tnd-lista' }, huecos.map((b) => fila(b, true, onAbrir))))
      : null,
    cubiertas.length
      ? h('section', { class: 'tnd-sec' },
          h('h2', { class: 'tnd-h' }, `Se busca y ya lo tienes · ${cubiertas.length}`),
          h('div', { class: 'tnd-lista' }, cubiertas.map((b) => fila(b, false, onAbrir))))
      : null,
    nota());
}

function cabecera(t) {
  return h('header', { class: 'view-head' },
    h('h1', {}, 'Tendencias'),
    h('p', {}, t
      ? `Lo más buscado en Google Chile${t.generated ? `, leído ${relativeLabel(t.generated)}` : ''}. Cruzado con tus casos para enseñarte los huecos.`
      : 'Lo más buscado en Google Chile, cruzado con tus casos.'));
}

function fila(b, esHueco, onAbrir) {
  const color = b.area ? colorArea(b.area) : null;
  return h('article', { class: `tnd${esHueco ? ' tnd-hueco' : ''}` },
    h('div', { class: 'tnd-vol' }, miles(b.busquedas), h('small', {}, 'búsquedas')),
    h('div', { class: 'tnd-cuerpo' },
      h('h3', { class: 'tnd-term' }, b.termino),
      b.area
        ? h('span', { class: 'tnd-area', style: { '--c': color } }, etiquetaArea(b.area))
        : h('span', { class: 'tnd-sin' }, 'sin caso en tu Radar'),
      b.notas?.length
        ? h('ul', { class: 'tnd-notas' }, b.notas.slice(0, 2).map((n) =>
            h('li', {}, h('a', { href: n.url, target: '_blank', rel: 'noopener noreferrer' }, n.titulo),
              n.medio ? h('small', {}, ` · ${n.medio}`) : null)))
        : null),
    b.casoId
      ? h('button', {
          class: 'btn btn-sm', type: 'button',
          onclick: () => onAbrir?.(b.casoId),
        }, 'Ver el caso')
      : null);
}

function nota() {
  return h('div', { class: 'card tnd-nota' },
    h('h3', {}, 'Qué se mide aquí, y qué no'),
    h('p', {}, 'Esto es Google Chile, que es la única fuente pública que dice qué busca el país en tiempo real, con el volumen de cada búsqueda.'),
    h('p', {}, h('strong', {}, 'No está TikTok ni Instagram: '), 'ninguna de las dos publica sus tendencias sin credenciales de su API, y no se pueden leer desde una página como esta. Reddit responde 403 a quien no tiene cuenta. Y no existe ninguna fuente pública de lo que la gente le pregunta a ChatGPT u otra IA: eso no lo publica nadie.'),
    h('p', { class: 'muted' }, 'Prefiero decírtelo a que creas que estás viendo las cinco y en realidad veas una.'));
}
