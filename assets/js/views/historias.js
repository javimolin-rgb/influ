/**
 * historias.js — los casos encadenados como relato.
 *
 * Un caso es un hecho suelto. Una historia es el hilo completo: la pelea del
 * lunes, la disculpa del martes y la reacción del miércoles son tres casos y
 * un solo relato. Esta vista muestra el hilo en orden y dice por qué la
 * plataforma los unió, para que se pueda discutir el criterio.
 */
import { h, icon, mount, copy, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { relativeLabel, longDate } from '../analysis/dates.js';
import { vinculo } from '../analysis/relations.js';

const ESTADOS = {
  viva: { label: 'Viva', nota: 'se movió en las últimas 12 horas' },
  enfriando: { label: 'Enfriando', nota: 'sin novedades hace más de medio día' },
  cerrada: { label: 'Cerrada', nota: 'lleva días sin capítulos nuevos' },
};

let filtro = 'todas';

export function renderHistorias(root) {
  const red = state.red;
  if (!red) {
    return mount(root, cabecera(), h('div', { class: 'empty' },
      icon('historia', 'ico-xl'),
      h('p', {}, 'Buscando hilos entre los casos…')));
  }

  const todas = red.historias || [];
  const lista = filtro === 'todas' ? todas : todas.filter((x) => x.estado === filtro);

  mount(root,
    cabecera(),
    h('div', { class: 'chips filtros' },
      [['todas', `Todas ${todas.length}`],
       ['viva', `Vivas ${todas.filter((x) => x.estado === 'viva').length}`],
       ['enfriando', `Enfriando ${todas.filter((x) => x.estado === 'enfriando').length}`],
       ['cerrada', `Cerradas ${todas.filter((x) => x.estado === 'cerrada').length}`]]
        .map(([id, label]) => h('button', {
          class: `chip${filtro === id ? ' chip-on' : ''}`,
          onclick: () => { filtro = id; renderHistorias(root); },
        }, label))),
    lista.length
      ? h('div', { class: 'hist-lista' }, lista.map((hh) => tarjeta(hh)))
      : h('div', { class: 'empty' },
          h('p', {}, 'Todavía no hay hilos con esa condición.'),
          h('p', { class: 'muted' }, 'Una historia necesita al menos dos casos que compartan protagonistas. Con el feed recién recolectado puede tomar unas horas.')));
}

function cabecera() {
  const n = state.red?.historias?.length || 0;
  return h('header', { class: 'vista-head' },
    h('h1', {}, 'Historias'),
    h('p', { class: 'lead' },
      n ? `${n} relatos en curso. ` : '',
      'Cada uno junta varios casos que son capítulos de lo mismo: misma gente, mismo tema, días distintos. ',
      'Abajo de cada título está por qué la plataforma los encadenó.'));
}

function tarjeta(x) {
  const personas = x.reparto.filter((r) => r.type === 'persona').slice(0, 6);
  const entorno = x.reparto.filter((r) => r.type !== 'persona').slice(0, 4);

  return h('article', { class: `hist card estado-${x.estado}` },
    h('div', { class: 'hist-head' },
      h('div', {},
        h('span', { class: `tag tag-solid est-${x.estado}` }, ESTADOS[x.estado].label),
        h('span', { class: 'hist-meta' },
          `${x.capitulos.length} capítulos · ${x.notas} notas · ${x.horas < 48 ? `${x.horas} h` : `${Math.round(x.horas / 24)} días`}`)),
      h('button', {
        class: 'btn btn-sm', title: 'Copiar el hilo completo como texto',
        onclick: () => copy(texto(x), 'Hilo copiado'),
      }, icon('copy'), 'Copiar hilo')),

    h('h2', { class: 'hist-tit' }, x.titulo),
    h('p', { class: 'hist-sub' }, x.subtitulo),
    h('p', { class: 'hist-razon' }, icon('link'), x.razon || 'comparten protagonistas'),

    h('ol', { class: 'hilo' }, x.capitulos.map((c, i) =>
      h('li', { class: 'hilo-cap' },
        h('span', { class: 'hilo-n' }, String(c.n)),
        h('div', { class: 'hilo-cuerpo' },
          h('a', { class: 'hilo-tit', href: `#/caso/${c.clusterId}` }, c.titulo),
          h('p', { class: 'hilo-meta' },
            h('time', { datetime: c.cuando }, longDate(c.cuando)),
            ' · ', c.medio,
            c.notas > 1 ? ` · ${c.notas} medios` : '',
            c.gruposIndependientes >= 2 ? h('span', { class: 'ok-pill' }, `${c.gruposIndependientes} grupos`) : ''),
          i === x.capitulos.length - 1 && c.central
            ? h('p', { class: 'hilo-central' }, c.central)
            : null)))),

    h('div', { class: 'hist-pie' },
      personas.length && h('div', { class: 'hist-reparto' },
        h('span', { class: 'campo-etq' }, 'Quiénes'),
        h('div', { class: 'chips' }, personas.map((p) =>
          h('a', { class: 'chip', href: `#/mapa` , onclick: () => toast(`Busca "${p.name}" en el mapa`) }, p.name,
            h('span', { class: 'chip-n' }, String(p.capitulos)))))),
      entorno.length && h('div', { class: 'hist-reparto' },
        h('span', { class: 'campo-etq' }, 'Dónde'),
        h('div', { class: 'chips' }, entorno.map((p) => h('span', { class: 'chip chip-sec' }, p.name)))),
      h('a', { class: 'btn btn-sm', href: `#/linea/${x.id}` }, icon('linea'), 'Ver en la línea de tiempo')));
}

/** El hilo como texto plano, para pegarlo en un guion o en notas. */
export function texto(x) {
  const L = [];
  L.push(`HISTORIA: ${x.titulo}`);
  L.push(`${x.capitulos.length} capítulos · ${x.notas} notas · estado: ${ESTADOS[x.estado].label.toLowerCase()} (${ESTADOS[x.estado].nota})`);
  L.push(`Por qué están juntos: ${x.razon}`);
  L.push('');
  for (const c of x.capitulos) {
    L.push(`${c.n}. ${longDate(c.cuando)} — ${c.titulo}`);
    L.push(`   ${c.medio}${c.notas > 1 ? ` y ${c.notas - 1} medio(s) más` : ''} · ${c.gruposIndependientes} grupo(s) independiente(s)`);
    if (c.central) L.push(`   ${c.central}`);
    L.push(`   ${c.url}`);
    L.push('');
  }
  const p = x.reparto.filter((r) => r.type === 'persona').map((r) => r.name);
  if (p.length) L.push(`Quiénes aparecen: ${p.join(', ')}`);
  return L.join('\n');
}
