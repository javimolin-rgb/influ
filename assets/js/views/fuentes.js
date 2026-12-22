/**
 * fuentes.js — el registro de medios de la guía, con su estado en vivo.
 * Aquí se ve de un vistazo en qué medio apoyarse para qué, y qué feed
 * respondió en la última recolección.
 */
import { h, icon, mount } from '../core/dom.js';
import { state } from '../core/store.js';
import { relativeLabel } from '../analysis/dates.js';

const TIPOS = { medio: 'Medio con redacción', portal: 'Portal de farándula', tv: 'Medio de TV', radio: 'Medio de radio', blog: 'Blog', verificador: 'Verificador', redes: 'Cuenta de redes' };
const ROLES = { confirmar: 'Confirmar', primicia: 'Primicia', desmentidos: 'Desmentidos', verificar: 'Verificar', liviano: 'Liviano', aviso: 'Aviso' };

export function renderFuentes(root) {
  const reg = state.registry;
  if (!reg) return mount(root, h('div', { class: 'skel', style: { height: '400px' } }));

  const estado = Object.fromEntries((state.status?.sources || []).map((s) => [s.id, s]));
  const areas = Object.entries(reg.areas);
  const conteo = {};
  for (const it of state.feed?.items || []) conteo[it.sourceId] = (conteo[it.sourceId] || 0) + 1;

  const filas = reg.sources.map((s) => {
    const st = estado[s.id] || {};
    const ok = st.ok;
    return h('tr', {},
      h('td', {},
        h('span', { class: 'src-name' }, s.name),
        h('span', { class: 'src-note' }, [s.strength, s.caution ? `Ojo: ${s.caution}` : ''].filter(Boolean).join(' ')),
        // El motivo de no tener feed se muestra una sola vez, en la columna
        // de estado; aquí sería repetirlo.
      ),
      h('td', {}, h('span', { style: { fontSize: 'var(--fs-xs)', color: 'var(--txt-2)' } }, TIPOS[s.type] || s.type),
        h('span', { class: 'src-note' }, reg.groups[s.group]?.name || '')),
      h('td', {}, h('span', { class: `tag t-${s.trust}` }, s.trust)),
      h('td', {}, h('span', { class: `tag t-${s.rumorRisk}` }, s.rumorRisk)),
      h('td', {}, h('span', { style: { fontSize: 'var(--fs-xs)' } }, ROLES[s.role] || '—')),
      h('td', {}, h('div', { class: 'area-dots', title: areas.filter(([k]) => s.areas.includes(k)).map(([, v]) => v.label).join(', ') },
        areas.map(([k]) => h('span', { class: 'area-dot', dataset: { on: String(s.areas.includes(k)) } })))),
      h('td', {},
        ok
          ? h('div', {}, h('span', { class: 'tag t-alta' }, `${st.count} notas`),
              h('span', { class: 'src-note' }, st.newest ? `última ${relativeLabel(st.newest)}` : ''))
          : h('div', {}, h('span', { class: `tag ${st.disabled ? 't-mid' : 't-baja'}` }, st.disabled ? 'sin feed' : 'falló'),
              st.error ? h('span', { class: 'src-note' }, st.error) : null)),
      h('td', {}, h('a', { href: s.homepage, target: '_blank', rel: 'noopener noreferrer', class: 'btn btn-sm btn-ghost' }, icon('external', 'ico ico-sm'))),
    );
  });

  const playbook = h('div', { class: 'card card-pad-0' },
    h('div', { class: 'card-head' }, icon('key'), h('h3', {}, 'Qué usar para qué')),
    h('div', {}, reg.playbook.map((p) => {
      const n1 = reg.sources.find((s) => s.id === p.first) || reg.watchAccounts.find((a) => a.id === p.first);
      const n2 = reg.sources.find((s) => s.id === p.second) || reg.watchAccounts.find((a) => a.id === p.second);
      return h('div', { class: 'play-row' },
        h('span', { class: 'need' }, p.need),
        h('span', { class: 'src-chip', dataset: { trust: n1?.trust || 'media' } }, n1?.name || p.first),
        h('span', { class: 'src-chip', dataset: { trust: n2?.trust || 'media' } }, n2?.name || p.second));
    })));

  const cuentas = h('div', { class: 'card card-pad-0' },
    h('div', { class: 'card-head' }, icon('eye'), h('h3', {}, 'Cuentas para enterarse temprano'),
      h('span', { class: 'out-meta' }, 'no se leen solas: ábrelas tú')),
    h('div', { class: 'card-body' },
      h('p', { style: { fontSize: 'var(--fs-xs)', color: 'var(--txt-3)', marginBottom: '12px' } },
        'Instagram no deja leer cuentas desde fuera sin credenciales, así que estas no entran al Radar automáticamente. Quedan como enlaces para revisarlas a mano. Todas son de confianza baja: sirven de aviso, nunca de confirmación.'),
      h('div', { class: 'steps' }, reg.watchAccounts.map((a) => h('div', { class: 'ev-row' },
        h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
          h('h5', {}, a.name),
          h('span', { class: 'tag t-baja' }, 'confianza baja'),
          a.followers ? h('span', { class: 'm' }, `${(a.followers / 1000).toFixed(0)} mil seguidores`) : null,
          h('span', { style: { flex: '1' } }),
          h('a', { class: 'btn btn-sm', href: a.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir', icon('external', 'ico ico-sm'))),
        h('span', { class: 'm' }, a.note))))));

  mount(root,
    h('div', { class: 'view-head' },
      h('h1', {}, 'Fuentes'),
      h('p', {}, reg.note)),

    h('div', { class: 'card card-pad-0', style: { overflowX: 'auto', marginBottom: '24px' } },
      h('table', { class: 'src-table' },
        h('thead', {}, h('tr', {},
          ['Medio', 'Tipo y grupo', 'Confianza', 'Riesgo', 'Para qué', 'Áreas', 'Última recolección', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, filas))),

    h('div', { style: { display: 'grid', gap: '24px', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))' } },
      playbook, cuentas),

    h('div', { class: 'card', style: { marginTop: '24px' } },
      h('div', { class: 'section-label' }, 'Cómo leer esta tabla'),
      h('div', { class: 'steps' },
        [['Confianza', 'Cuánto puedes apoyarte en el medio sin buscar otra fuente. Alta no significa infalible: igual mira qué fuente cita cada nota.'],
         ['Riesgo de rumor', 'Qué tan probable es encontrar datos sin confirmar. Alto no significa falso, significa que hay que verificar.'],
         ['Grupo', 'Quién es el dueño. Dos medios del mismo grupo no cuentan como dos confirmaciones: por eso el Radar los agrupa.'],
         ['Última recolección', 'Qué respondió el feed del medio la última vez que corrió la recolección automática, cada diez minutos.'],
        ].map(([k, v]) => h('div', { class: 'gloss-row' }, h('b', {}, k), h('span', {}, v))))),
  );
}
