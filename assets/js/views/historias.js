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
import { tokenSet, containment } from '../analysis/text.js';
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
  const avanzan = todas.filter((x) => x.tipo !== 'cobertura');
  const repiten = todas.filter((x) => x.tipo === 'cobertura');
  const porEstado = (xs) => (filtro === 'todas' ? xs : xs.filter((x) => x.estado === filtro));
  const lista = porEstado(avanzan);
  const coberturas = porEstado(repiten);

  mount(root,
    cabecera(),
    h('div', { class: 'chips filtros' },
      [['todas', `Todas ${avanzan.length + repiten.length}`],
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
          h('p', {}, 'Ninguna historia tiene todavía dos momentos distintos.'),
          h('p', { class: 'muted' },
            'Una historia es una secuencia: pasó algo, después pasó otra cosa. Eso toma días, y el radar lleva poco recolectando. ',
            'Abajo están los hechos que hoy cubren varios medios a la vez: son los candidatos a convertirse en historia.')),

    // Un hecho que cubren varios medios no es una secuencia, pero sí es la
    // señal de que algo está pegando ahora. Va aparte, no mezclado.
    coberturas.length
      ? h('section', { class: 'cob-bloque' },
          h('h2', { class: 'cob-titulo' },
            icon('radar'), `Un hecho, varios medios `,
            h('span', { class: 'cob-n' }, String(coberturas.length))),
          h('p', { class: 'cob-nota' },
            'Esto todavía no es una historia: es un solo hecho que varias redacciones están contando al mismo tiempo. ',
            'Si mañana aparece un capítulo nuevo, sube a la lista de arriba.'),
          h('div', { class: 'cob-lista' }, coberturas.map((x) => filaCobertura(x))))
      : null);
}

/** ¿El resumen es el titular otra vez? */
function repiteTitular(central, titulo) {
  if (!central) return true;
  const a = tokenSet(central), b = tokenSet(titulo);
  return containment(a, b) > 0.8 || containment(b, a) > 0.8;
}

/** Un hecho con cobertura múltiple: compacto, sin fingir que es una secuencia. */
function filaCobertura(x) {
  const c = x.capitulos[0];
  return h('article', { class: 'cob' },
    h('div', { class: 'cob-cab' },
      c.quePaso && h('span', { class: `tag hecho-${c.hecho}` }, c.quePaso),
      h('span', { class: `tag tag-solid est-${x.estado}` }, ESTADOS[x.estado].label),
      h('span', { class: 'cob-medios' }, `${c.nMedios} medio${c.nMedios > 1 ? 's' : ''}`),
      c.gruposIndependientes >= 2 ? h('span', { class: 'ok-pill' }, `${c.gruposIndependientes} grupos`) : ''),
    h('a', { class: 'cob-tit', href: `#/caso/${c.clusterId}` }, c.titulo),
    // Varios medios abren la nota repitiendo el titular: mostrarlo dos veces
    // no agrega nada y hace parecer que hay más texto del que hay.
    repiteTitular(c.central, c.titulo) ? null : h('p', { class: 'cob-central' }, c.central),
    c.otrosTitulares?.length
      ? h('details', { class: 'cob-otros' },
          h('summary', {}, `Cómo lo titularon los otros ${c.otrosTitulares.length}`),
          h('ul', {}, c.otrosTitulares.map((o) =>
            h('li', {}, h('span', { class: 'cob-medio' }, o.medio), ' ', o.titulo))))
      : null);
}

function cabecera() {
  const todas = state.red?.historias || [];
  const n = todas.filter((x) => x.tipo !== 'cobertura').length;
  return h('header', { class: 'vista-head' },
    h('h1', {}, 'Historias'),
    h('p', { class: 'lead' },
      n ? `${n} ${n === 1 ? 'historia avanza' : 'historias avanzan'}. ` : '',
      'Una historia es una secuencia de momentos: pasó algo, después pasó otra cosa. ',
      'Cuatro medios contando el mismo despido son un momento, no cuatro: la plataforma los junta y dice qué pasó en cada uno.'));
}

function tarjeta(x) {
  const personas = x.reparto.filter((r) => r.type === 'persona').slice(0, 6);
  const entorno = x.reparto.filter((r) => r.type !== 'persona').slice(0, 4);

  return h('article', { class: `hist card estado-${x.estado}` },
    h('div', { class: 'hist-head' },
      h('div', {},
        h('span', { class: `tag tag-solid est-${x.estado}` }, ESTADOS[x.estado].label),
        h('span', { class: 'hist-meta' },
          `${x.capitulos.length} momento${x.capitulos.length > 1 ? 's' : ''} · ${x.notas} notas · ${x.horas < 48 ? `${x.horas} h` : `${Math.round(x.horas / 24)} días`}`)),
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
          // Lo primero es QUÉ pasó en este momento, no el titular de un medio.
          c.quePaso && h('span', { class: `tag hecho-${c.hecho}` }, c.quePaso),
          h('a', { class: 'hilo-tit', href: `#/caso/${c.clusterId}` }, c.titulo),
          h('p', { class: 'hilo-meta' },
            h('time', { datetime: c.cuando }, longDate(c.cuando)),
            ' · ', `${c.nMedios} medio${c.nMedios > 1 ? 's' : ''}`,
            c.nMedios > 1 ? h('span', { class: 'hilo-medios' }, c.medios.slice(0, 4).join(', ')) : h('span', { class: 'hilo-medios' }, c.medio),
            c.gruposIndependientes >= 2 ? h('span', { class: 'ok-pill' }, `${c.gruposIndependientes} grupos`) : ''),
          i === x.capitulos.length - 1 && c.central && !repiteTitular(c.central, c.titulo)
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
  L.push(`${x.capitulos.length} momento(s) · ${x.notas} notas · estado: ${ESTADOS[x.estado].label.toLowerCase()} (${ESTADOS[x.estado].nota})`);
  L.push(`Por qué están juntos: ${x.razon}`);
  L.push('');
  for (const c of x.capitulos) {
    L.push(`${c.n}. ${c.quePaso ? `[${c.quePaso}] ` : ''}${longDate(c.cuando)} — ${c.titulo}`);
    L.push(`   ${c.nMedios} medio(s): ${c.medios.join(', ')} · ${c.gruposIndependientes} grupo(s) independiente(s)`);
    if (c.central) L.push(`   ${c.central}`);
    L.push(`   ${c.url}`);
    L.push('');
  }
  const p = x.reparto.filter((r) => r.type === 'persona').map((r) => r.name);
  if (p.length) L.push(`Quiénes aparecen: ${p.join(', ')}`);
  return L.join('\n');
}
