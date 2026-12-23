/**
 * radar.js — el minuto a minuto.
 * Una tarjeta por CASO (no por nota): si cinco medios cuentan lo mismo,
 * es una sola tarjeta que dice cuántos y cuán independientes son.
 */
import { h, icon, mount, debounce, filtrosPlegables } from '../core/dom.js';
import { AREAS, ESPECTACULO, CONTINGENTE, colorArea, etiquetaArea } from '../core/areas.js';
import { state, set, itemPorId, relacionadosDe, esVisto, esFavorito, toggleFavorito } from '../core/store.js';
import { relativeLabel } from '../analysis/dates.js';
import { HEAT } from '../analysis/score.js';
import { VERDICTS } from '../analysis/signals.js';
import { repiteTitular } from '../analysis/text.js';


/** Aplica los filtros activos sobre los casos del feed. */
/** Cómo se ordena el radar. */
export const ORDENES = {
  puntaje: { label: 'Lo más relevante', fn: (a, b) => (b.score ?? 0) - (a.score ?? 0) },
  nuevo:   { label: 'Lo más nuevo', fn: (a, b) => new Date(b.latest) - new Date(a.latest) },
  calor:   { label: 'Lo más caliente', fn: (a, b) => PESO_CALOR[b.heat] - PESO_CALOR[a.heat] || new Date(b.latest) - new Date(a.latest) },
  respaldo:{ label: 'Lo más respaldado', fn: (a, b) => b.independentGroups - a.independentGroups || (b.score ?? 0) - (a.score ?? 0) },
};
const PESO_CALOR = { ardiendo: 4, caliente: 3, tibio: 2, frio: 1 };

export function casosFiltrados() {
  const f = state.filtros;
  const feed = state.feed;
  if (!feed) return [];
  const q = f.q.trim().toLowerCase();

  return feed.clusters.filter((c) => {
    if (f.area !== 'todas' && c.area !== f.area) return false;
    // El filtro de espectáculos vale siempre, no solo en "Todo": antes el
    // chip decía "Todo 81" y "Actualidad 103", que no puede ser.
    // Antes esto era "Solo espectáculos" y dejaba fuera policial y ciudad:
    // el río Mapocho y lo de Bellavista quedaban invisibles de fábrica,
    // que es justo lo contrario de lo que sirve para hablar de actualidad.
    if (f.soloEspectaculos && !CONTINGENTE.includes(c.area)) return false;
    if (f.calor !== 'todos' && c.heat !== f.calor) return false;
    if (f.confianza !== 'todas' && c.trustTop !== f.confianza) return false;
    if (f.ocultarVistos && esVisto(c.id)) return false;
    // El botón de la llama guardaba casos que después no había dónde mirar.
    if (f.soloGuardados && !esFavorito(c.id)) return false;
    if (q) {
      const hay = c.itemIds.map(itemPorId).filter(Boolean)
        .map((i) => `${i.title} ${i.summary || ''} ${i.sourceName} ${i.brief?.who || ''}`).join(' ').toLowerCase();
      if (!q.split(/\s+/).every((t) => hay.includes(t))) return false;
    }
    return true;
  }).sort((ORDENES[f.orden] || ORDENES.puntaje).fn);
}

/**
 * Cuántos casos quedarían en cada área con los demás filtros puestos.
 *
 * Antes contaba sobre el feed entero: buscabas algo, los números no se
 * movían, y "Todo" decía 81 mientras "Actualidad" decía 103. El número de un
 * chip tiene que ser lo que vas a ver si lo pulsas.
 */
function conteosPorArea() {
  const previo = state.filtros;
  const contar = (patch) => {
    state.filtros = { ...previo, area: 'todas', ...patch };
    const v = casosFiltrados();
    state.filtros = previo;
    const out = {};
    for (const c of v) out[c.area] = (out[c.area] || 0) + 1;
    out.todas = v.length;
    return out;
  };
  // Dos cuentas: la que manda, y la de las áreas que "Lo que se comenta"
  // apaga. Sin la segunda, esas áreas salían sin número y no se podía saber
  // si escondían algo o estaban vacías.
  const out = contar({});
  out._apagadas = previo.soloEspectaculos ? contar({ soloEspectaculos: false }) : out;
  return out;
}

/** Cuántos casos hay en total, sin ningún filtro puesto. */
function totalSinFiltrar() {
  return (state.feed?.clusters || []).length;
}

/** Si el caso es un momento de una historia en curso, cuál y cuál momento. */
function momentoDe(clusterId) {
  for (const hh of state.red?.historias || []) {
    if (hh.tipo === 'cobertura') continue;
    const i = hh.capitulos.findIndex((c) => (c.clusterIds || [c.clusterId]).includes(clusterId));
    if (i >= 0) return { hist: hh, n: i + 1, total: hh.capitulos.length };
  }
  return null;
}

function tarjeta(c, onAbrir) {
  const lead = itemPorId(c.leadId);
  if (!lead) return null;
  const mom = momentoDe(c.id);
  const b = lead.brief || {};
  const ver = VERDICTS[b.verdict] || VERDICTS.neutro;
  const visto = esVisto(c.id);
  const fav = esFavorito(c.id);

  const fuentes = c.groups.flatMap((g) => g.sources);
  const chips = fuentes.slice(0, 4).map((nombre) => {
    const it = c.itemIds.map(itemPorId).find((x) => x?.sourceName === nombre);
    return h('span', { class: 'src-chip', dataset: { trust: it?.sourceTrust || 'media' } }, it?.sourceShort || nombre);
  });
  if (fuentes.length > 4) chips.push(h('span', { class: 'src-chip' }, `+${fuentes.length - 4}`));

  return h('article', {
    class: 'case', dataset: { heat: c.heat, visto: String(visto) },
    style: visto ? { opacity: '.72' } : null,
    tabindex: '0', role: 'button',
    'aria-label': `${lead.title}. ${HEAT[c.heat].label}. ${c.size} nota(s) de ${c.independentGroups} grupo(s).`,
    onclick: () => onAbrir(c.id),
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAbrir(c.id); } },
  },
    lead.image ? h('div', { class: 'case-media' },
      h('img', { src: lead.image, alt: lead.imageCaption || '', loading: 'lazy', decoding: 'async',
                 onerror: (e) => { e.target.closest('.case-media')?.remove(); } })) : null,

    h('div', { class: 'case-body' },
      h('div', { class: 'case-meta' },
        h('span', { class: `tag tag-solid heat-${c.heat}` }, HEAT[c.heat].label),
        h('span', {}, relativeLabel(c.latest)),
        h('span', {}, '·'),
        h('span', { class: 'case-area', style: { '--c': colorArea(c.area) } }, etiquetaArea(c.area)),
        c.size > 1 ? h('span', { style: { marginLeft: 'auto', color: 'var(--cyan)' } }, `${c.size} notas`) : null,
      ),
      // Saber que esto ya venía de antes cambia cómo se graba el video.
      mom ? h('a', {
        class: 'case-hist', href: '#/historias',
        onclick: (e) => e.stopPropagation(),
        title: `Momento ${mom.n} de ${mom.total} en "${mom.hist.titulo}"`,
      }, icon('historia', 'ico ico-sm'),
        `Momento ${mom.n} de ${mom.total} · ${mom.hist.titulo}`) : null,
      h('h3', { class: 'case-title' }, lead.title),
      repiteTitular(b.central, lead.title) ? null : h('p', { class: 'case-central' }, b.central),
      h('div', { class: 'confirm-note ' + (c.independentGroups >= 2 ? 'is-multi' : 'is-single') }, c.note),
      h('div', { class: 'case-foot' },
        chips,
        h('span', { style: { flex: '1' } }),
        h('span', { class: `tag tag-plain t-${ver.tone}` }, ver.label),
        h('button', {
          class: 'btn btn-sm btn-ghost', type: 'button',
          'aria-label': fav ? 'Quitar de guardados' : 'Guardar caso',
          title: fav ? 'Quitar de guardados' : 'Guardar caso',
          onclick: (e) => { e.stopPropagation(); const now = toggleFavorito(c.id); e.currentTarget.style.color = now ? 'var(--amber)' : ''; },
          style: fav ? { color: 'var(--amber)' } : null,
        }, icon('flame', 'ico ico-sm')),
      ),
    ),
  );
}

/** Cuántos filtros se apartan de su valor por defecto. */
function filtrosActivos(f) {
  let n = 0;
  if (f.q) n++;
  if (f.calor !== 'todos') n++;
  if (f.confianza !== 'todas') n++;
  if (f.orden !== 'puntaje') n++;
  if (!f.soloEspectaculos) n++;   // el valor de fábrica es true
  if (f.ocultarVistos) n++;
  if (f.soloGuardados) n++;
  return n;
}

export function renderRadar(root, { onAbrir }) {
  const feed = state.feed;
  const cuenta = conteosPorArea();
  const casos = casosFiltrados();
  const f = state.filtros;

  // Al tocar un filtro se vuelve a la primera tanda: si no, cambiabas de área
  // y seguías con 90 tarjetas pintadas de la búsqueda anterior.
  const setF = (patch) => set({ filtros: { ...state.filtros, ...patch }, radarTanda: 18 });

  const buscador = h('div', { class: 'field', style: { minWidth: '220px', flex: '1', maxWidth: '360px' } },
    icon('search', 'ico ico-sm'),
    h('input', {
      type: 'search', placeholder: 'Buscar persona, programa, palabra…', value: f.q,
      'aria-label': 'Buscar en los casos',
      oninput: debounce((e) => setF({ q: e.target.value }), 220),
    }));

  const chipsArea = h('div', { class: 'chips' },
    Object.entries(AREAS).map(([k, meta]) => {
      const label = meta.label;
      // Con "Lo que se comenta" puesto, política e internacional no pueden
      // dar resultados: se muestran apagadas en vez de con un número falso.
      const apagada = f.soloEspectaculos && k !== 'todas' && !CONTINGENTE.includes(k);
      return h('button', {
        class: `chip chip-area${apagada ? ' chip-off' : ''}`,
        style: meta.color ? { '--c': meta.color } : null, type: 'button',
        'aria-pressed': String(f.area === k),
        title: apagada ? 'Apaga “Lo que se comenta” para ver esta área' : null,
        onclick: () => setF(apagada ? { area: k, soloEspectaculos: false } : { area: k }),
      }, label, (() => {
        const n = apagada ? (cuenta._apagadas?.[k] || 0) : (cuenta[k] || 0);
        return n ? h('span', { class: 'chip-count' }, String(n)) : null;
      })());
    }));

  // La barra de arriba cuenta todos los casos y los chips solo los que pasan
  // el filtro: dos cifras distintas en la misma pantalla. Esta línea las une.
  const total = totalSinFiltrar();
  const escondidos = total - cuenta.todas;
  const aviso = escondidos > 0
    ? h('p', { class: 'radar-aviso' },
        `Ves ${cuenta.todas} de ${total} casos. `,
        h('button', {
          class: 'lnk', type: 'button',
          // Se conserva el orden elegido: lo que se quita son los filtros.
          onclick: () => set({ filtros: {
            ...state.filtros, area: 'todas', calor: 'todos', confianza: 'todas',
            soloEspectaculos: false, ocultarVistos: false, soloGuardados: false, q: '',
          } }),
        }, `Quitar los filtros y ver los ${total}`))
    : null;

  const toolbar = h('div', { class: 'toolbar' },
    buscador,
    h('select', {
      class: 'sel', 'aria-label': 'Filtrar por temperatura',
      onchange: (e) => setF({ calor: e.target.value }),
    }, [['todos', 'Cualquier temperatura'], ...Object.entries(HEAT).map(([k, v]) => [k, v.label])]
        .map(([v, l]) => h('option', { value: v, selected: f.calor === v }, l))),
    h('select', {
      class: 'sel', 'aria-label': 'Filtrar por confianza del medio',
      onchange: (e) => setF({ confianza: e.target.value }),
    }, [['todas', 'Cualquier confianza'], ['alta', 'Confianza alta'], ['media', 'Confianza media'], ['baja', 'Confianza baja']]
        .map(([v, l]) => h('option', { value: v, selected: f.confianza === v }, l))),
    h('select', {
      class: 'sel', 'aria-label': 'Ordenar los casos',
      onchange: (e) => setF({ orden: e.target.value }),
    }, Object.entries(ORDENES).map(([v, o]) =>
      h('option', { value: v, selected: (f.orden || 'puntaje') === v }, o.label))),
    h('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(f.soloEspectaculos),
      title: 'Deja farándula, realities, TV, música, policial, ciudad y judicial. Oculta política, economía e internacional.',
      onclick: () => setF({ soloEspectaculos: !f.soloEspectaculos }),
    }, 'Lo que se comenta'),
    h('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(!!f.ocultarVistos),
      title: 'Esconde los casos que ya abriste',
      onclick: () => setF({ ocultarVistos: !f.ocultarVistos }),
    }, 'Ocultar vistos'),
    h('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(!!f.soloGuardados),
      title: 'Solo los casos que marcaste con la llama',
      onclick: () => setF({ soloGuardados: !f.soloGuardados }),
    }, icon('flame', 'ico ico-sm'), 'Guardados'),
  );

  // Se pintan por tandas. Con 183 casos la página medía 50.000 px de alto en
  // un teléfono: medio centenar de metros de scroll, y el navegador cargando
  // 183 imágenes de golpe. La tanda es la misma en escritorio, donde además
  // evita el tirón al abrir.
  const porTanda = 18;
  const visibles = casos.slice(0, state.radarTanda || porTanda);
  const quedan = casos.length - visibles.length;

  const verMas = quedan > 0
    ? h('div', { class: 'ver-mas' },
        h('button', {
          class: 'btn', type: 'button',
          onclick: () => set({ radarTanda: visibles.length + porTanda }, { persist: false }),
        }, `Ver ${Math.min(quedan, porTanda)} casos más`),
        h('span', { class: 'ver-mas-n' }, `${visibles.length} de ${casos.length}`))
    : null;

  const cuerpo = !feed
    ? h('div', { class: 'radar-grid' }, Array.from({ length: 6 }, () => h('div', { class: 'skel', style: { height: '280px' } })))
    : casos.length
      ? h('div', {}, h('div', { class: 'radar-grid' }, visibles.map((c) => tarjeta(c, onAbrir)).filter(Boolean)), verMas)
      : h('div', { class: 'empty' },
          icon('radar'),
          h('h3', {}, 'Nada con esos filtros'),
          h('p', {}, f.soloGuardados
            ? 'Todavía no guardaste ningún caso. Toca la llama de una tarjeta para tenerlo a mano.'
            : f.soloEspectaculos
              ? 'Puede que lo de último minuto sea política o economía. Apaga “Lo que se comenta” para verlo todo.'
              : 'Prueba a borrar la búsqueda o cambiar el área.'),
          h('button', { class: 'btn', type: 'button', onclick: () => setF({ area: 'todas', calor: 'todos', confianza: 'todas', q: '', soloEspectaculos: false, ocultarVistos: false, soloGuardados: false }) }, 'Quitar todos los filtros'));

  mount(root,
    h('div', { class: 'view-head' },
      h('h1', {}, 'Radar'),
      h('p', {}, 'Cada tarjeta es un caso, no una nota. Si varios medios cuentan lo mismo, aparecen juntos y te dice cuántos grupos independientes son, siguiendo el criterio de tu guía.'),
    ),
    filtrosPlegables(filtrosActivos(f), toolbar),
    chipsArea,
    aviso,
    h('div', { style: { height: '20px' } }),
    cuerpo,
  );
}
