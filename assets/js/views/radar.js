/**
 * radar.js — el minuto a minuto.
 * Una tarjeta por CASO (no por nota): si cinco medios cuentan lo mismo,
 * es una sola tarjeta que dice cuántos y cuán independientes son.
 */
import { h, icon, mount, debounce } from '../core/dom.js';
import { state, set, itemPorId, relacionadosDe, esVisto, esFavorito, toggleFavorito } from '../core/store.js';
import { relativeLabel } from '../analysis/dates.js';
import { HEAT } from '../analysis/score.js';
import { VERDICTS } from '../analysis/signals.js';

const AREAS = {
  todas:        'Todo',
  famosos:      'Famosos y redes',
  realities:    'Realities',
  tv:           'TV y rating',
  musica:       'Música',
  judicial:     'Judicial',
  actualidad:   'Actualidad',
  internacional:'Internacional',
};
const ESPECTACULO = ['famosos', 'realities', 'tv', 'musica'];

/** Aplica los filtros activos sobre los casos del feed. */
export function casosFiltrados() {
  const f = state.filtros;
  const feed = state.feed;
  if (!feed) return [];
  const q = f.q.trim().toLowerCase();

  return feed.clusters.filter((c) => {
    if (f.area !== 'todas' && c.area !== f.area) return false;
    if (f.soloEspectaculos && f.area === 'todas' && !ESPECTACULO.includes(c.area)) return false;
    if (f.calor !== 'todos' && c.heat !== f.calor) return false;
    if (f.confianza !== 'todas' && c.trustTop !== f.confianza) return false;
    if (q) {
      const hay = c.itemIds.map(itemPorId).filter(Boolean)
        .map((i) => `${i.title} ${i.summary || ''} ${i.sourceName} ${i.brief?.who || ''}`).join(' ').toLowerCase();
      if (!q.split(/\s+/).every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}

function conteosPorArea() {
  const out = {};
  for (const c of state.feed?.clusters || []) out[c.area] = (out[c.area] || 0) + 1;
  out.todas = state.filtros.soloEspectaculos
    ? ESPECTACULO.reduce((a, k) => a + (out[k] || 0), 0)
    : (state.feed?.clusters.length || 0);
  return out;
}

function tarjeta(c, onAbrir) {
  const lead = itemPorId(c.leadId);
  if (!lead) return null;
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
        h('span', {}, AREAS[c.area] || c.area),
        c.size > 1 ? h('span', { style: { marginLeft: 'auto', color: 'var(--cyan)' } }, `${c.size} notas`) : null,
      ),
      h('h3', { class: 'case-title' }, lead.title),
      b.central ? h('p', { class: 'case-central' }, b.central) : null,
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

export function renderRadar(root, { onAbrir }) {
  const feed = state.feed;
  const cuenta = conteosPorArea();
  const casos = casosFiltrados();
  const f = state.filtros;

  const setF = (patch) => set({ filtros: { ...state.filtros, ...patch } });

  const buscador = h('div', { class: 'field', style: { minWidth: '220px', flex: '1', maxWidth: '360px' } },
    icon('search', 'ico ico-sm'),
    h('input', {
      type: 'search', placeholder: 'Buscar persona, programa, palabra…', value: f.q,
      'aria-label': 'Buscar en los casos',
      oninput: debounce((e) => setF({ q: e.target.value }), 220),
    }));

  const chipsArea = h('div', { class: 'chips' },
    Object.entries(AREAS).map(([k, label]) => h('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(f.area === k),
      onclick: () => setF({ area: k }),
    }, label, cuenta[k] ? h('span', { class: 'chip-count' }, String(cuenta[k])) : null)));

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
    h('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(f.soloEspectaculos),
      title: 'Oculta actualidad general y deja solo farándula, realities, TV y música',
      onclick: () => setF({ soloEspectaculos: !f.soloEspectaculos }),
    }, 'Solo espectáculos'),
  );

  const cuerpo = !feed
    ? h('div', { class: 'radar-grid' }, Array.from({ length: 6 }, () => h('div', { class: 'skel', style: { height: '280px' } })))
    : casos.length
      ? h('div', { class: 'radar-grid' }, casos.map((c) => tarjeta(c, onAbrir)).filter(Boolean))
      : h('div', { class: 'empty' },
          icon('radar'),
          h('h3', {}, 'Nada con esos filtros'),
          h('p', {}, f.soloEspectaculos
            ? 'Puede que lo de último minuto sea actualidad general. Apaga “Solo espectáculos” para verlo todo.'
            : 'Prueba a borrar la búsqueda o cambiar el área.'),
          h('button', { class: 'btn', type: 'button', onclick: () => setF({ area: 'todas', calor: 'todos', confianza: 'todas', q: '', soloEspectaculos: false }) }, 'Quitar todos los filtros'));

  mount(root,
    h('div', { class: 'view-head' },
      h('h1', {}, 'Radar'),
      h('p', {}, 'Cada tarjeta es un caso, no una nota. Si varios medios cuentan lo mismo, aparecen juntos y te dice cuántos grupos independientes son, siguiendo el criterio de tu guía.'),
    ),
    toolbar,
    chipsArea,
    h('div', { style: { height: '20px' } }),
    cuerpo,
  );
}
