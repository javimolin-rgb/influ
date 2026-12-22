/**
 * calendario.js — mes, día y plan de contenido.
 * Lo que agendas vive en tu navegador. Exporta de vez en cuando.
 */
import { h, icon, mount, toast, download, copy } from '../core/dom.js';
import { state, set, addEvento, updateEvento, removeEvento, eventosDe, ESTADOS, itemPorId } from '../core/store.js';
import { longDate, dayKey, MESES } from '../analysis/dates.js';

const DOW = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

/* Dónde se publica. Se guardaba desde el principio y no se veía en ninguna parte. */
const PLATAFORMAS = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };

/** Lunes de la semana en que cae el día 1, para empezar la grilla. */
function inicioGrilla(d) {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const dow = (first.getDay() + 6) % 7;            // 0 = lunes
  return new Date(first.getFullYear(), first.getMonth(), 1 - dow);
}

export function renderCalendario(root, { onAbrirCaso }) {
  const mes = state.mesVisible;
  const hoyKey = dayKey(new Date());
  const selKey = state.diaSeleccionado || hoyKey;
  const ini = inicioGrilla(mes);

  const mover = (n) => set({ mesVisible: new Date(mes.getFullYear(), mes.getMonth() + n, 1) });

  const celdas = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i);
    const k = dayKey(d);
    const evs = eventosDe(k);
    const fuera = d.getMonth() !== mes.getMonth();
    return h('button', {
      class: 'cal-day', type: 'button',
      dataset: { out: String(fuera), today: String(k === hoyKey), n: evs.length ? `${evs.length} ●` : '' },
      'aria-selected': String(k === selKey),
      'aria-label': `${longDate(d)}, ${evs.length} elemento(s)`,
      onclick: () => set({ diaSeleccionado: k }),
    },
      h('span', { class: 'cal-num' }, String(d.getDate())),
      evs.slice(0, 3).map((e) => h('span', { class: 'cal-ev', dataset: { estado: e.estado }, title: e.titulo }, (e.hora ? e.hora + ' ' : '') + e.titulo)),
      evs.length > 3 ? h('span', { class: 'cal-num', style: { color: 'var(--txt-3)' } }, `+${evs.length - 3}`) : null,
    );
  });

  const grilla = h('div', { class: 'cal-grid' },
    DOW.map((d) => h('div', { class: 'cal-dow' }, d)),
    celdas);

  const total = state.calendario.length;
  const porEstado = state.calendario.reduce((a, e) => ({ ...a, [e.estado]: (a[e.estado] || 0) + 1 }), {});

  mount(root,
    h('div', { class: 'view-head' },
      h('h1', {}, 'Calendario'),
      h('p', {}, 'Tu plan de grabación y publicación. Todo lo que agendas se guarda en este navegador, así que exporta de vez en cuando para no perderlo.')),

    h('div', { class: 'cal-layout' },
      h('div', {},
        h('div', { class: 'cal-head' },
          h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': 'Mes anterior', onclick: () => mover(-1) }, icon('chevL')),
          h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': 'Mes siguiente', onclick: () => mover(1) }, icon('chevR')),
          h('span', { class: 'cal-title' }, `${MESES[mes.getMonth()]} ${mes.getFullYear()}`),
          h('button', { class: 'btn btn-sm', type: 'button', onclick: () => set({ mesVisible: new Date(), diaSeleccionado: hoyKey }) }, 'Hoy'),
          h('span', { style: { flex: '1' } }),
          h('span', { class: 'topbar-sub' }, `${total} en total`),
        ),
        grilla,
        h('div', { class: 'chips', style: { marginTop: '14px' } },
          Object.entries(ESTADOS).map(([k, v]) => h('span', { class: 'chip', title: v.hint, style: { cursor: 'default' } },
            h('span', { class: 'cal-ev', dataset: { estado: k }, style: { padding: '0 4px' } }, ''), v.label,
            h('span', { class: 'chip-count' }, String(porEstado[k] || 0))))),
      ),
      panelDia(selKey, onAbrirCaso),
    ),
  );
}

/**
 * Lo que viene y lo que quedó atrás sin grabar.
 *
 * Con solo la grilla y el panel de un día había que ir pinchando día por día
 * para saber qué tenía pendiente.
 */
function loQueViene() {
  const hoy = dayKey(new Date());
  const pend = state.calendario
    .filter((e) => e.estado !== 'publicado')
    .sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')));

  const atrasados = pend.filter((e) => e.fecha < hoy && e.estado !== 'grabado');
  const proximos = pend.filter((e) => e.fecha >= hoy).slice(0, 8);
  if (!atrasados.length && !proximos.length) return null;

  const fila = (e) => h('button', {
    class: 'viene-it', type: 'button',
    onclick: () => set({ diaSeleccionado: e.fecha, mesVisible: new Date(e.fecha + 'T12:00:00') }),
  },
    h('span', { class: 'viene-dia' }, etiquetaDia(e.fecha) + (e.hora ? ` ${e.hora}` : '')),
    h('span', { class: 'viene-tit' }, e.titulo),
    h('span', { class: 'cal-ev', dataset: { estado: e.estado } }, ESTADOS[e.estado]?.label || e.estado));

  return h('div', { class: 'card' },
    h('div', { class: 'section-label' }, 'Lo que viene'),
    atrasados.length ? h('p', { class: 'viene-aviso' }, `${atrasados.length} sin grabar de días pasados`) : null,
    h('div', { class: 'viene' }, atrasados.map(fila), proximos.map(fila)));
}

/** "Hoy", "Mañana" o la fecha corta. */
function etiquetaDia(k) {
  const hoy = dayKey(new Date());
  const man = new Date(); man.setDate(man.getDate() + 1);
  if (k === hoy) return 'Hoy';
  if (k === dayKey(man)) return 'Mañana';
  return new Date(k + 'T12:00:00').toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' });
}

function panelDia(fecha, onAbrirCaso) {
  const evs = eventosDe(fecha);
  const d = new Date(fecha + 'T12:00:00');

  return h('aside', { class: 'cal-aside' },
    h('div', { class: 'card' },
      h('div', { class: 'section-label' }, longDate(d)),
      evs.length
        ? h('div', {}, evs.map((e) => filaEvento(e, onAbrirCaso)))
        : h('p', { style: { color: 'var(--txt-3)', fontSize: 'var(--fs-sm)', marginBottom: '12px' } }, 'Nada agendado este día.'),
      h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => abrirFormulario({ fecha }) }, icon('plus', 'ico ico-sm'), 'Agregar')),

    loQueViene(),

    h('div', { class: 'card' },
      h('div', { class: 'section-label' }, 'Tus datos'),
      h('p', { style: { fontSize: 'var(--fs-xs)', color: 'var(--txt-3)', marginBottom: '10px' } },
        'El calendario y los guiones se guardan solo en este navegador. Si borras los datos del sitio, se pierden.'),
      h('div', { style: { display: 'grid', gap: '8px' } },
        h('button', { class: 'btn btn-block', type: 'button', onclick: exportarTodo }, icon('download', 'ico ico-sm'), 'Exportar copia'),
        h('label', { class: 'btn btn-block', style: { cursor: 'pointer' } }, icon('upload', 'ico ico-sm'), 'Importar copia',
          h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onchange: importarArchivo })))),
  );
}

function filaEvento(e, onAbrirCaso) {
  return h('div', { class: 'ev-row' },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
      e.hora ? h('span', { class: 'm', style: { fontFamily: 'var(--mono)', color: 'var(--coral)' } }, e.hora) : null,
      h('select', {
        class: 'sel', style: { minHeight: '24px', padding: '0 6px', fontSize: 'var(--fs-2xs)' },
        'aria-label': 'Estado',
        onchange: (ev) => updateEvento(e.id, { estado: ev.target.value }),
      }, Object.entries(ESTADOS).map(([k, v]) => h('option', { value: k, selected: e.estado === k }, v.label))),
      h('span', { style: { flex: '1' } }),
      h('button', { class: 'btn btn-sm btn-ghost', type: 'button', title: 'Editar', onclick: () => abrirFormulario(e) }, icon('edit', 'ico ico-sm')),
      h('button', { class: 'btn btn-sm btn-ghost', type: 'button', title: 'Eliminar', onclick: () => { if (confirm(`¿Eliminar "${e.titulo}"?`)) removeEvento(e.id); } }, icon('trash', 'ico ico-sm'))),
    h('h5', {}, e.titulo),
    e.notas ? h('span', { class: 'm' }, e.notas.slice(0, 150)) : null,
    (e.plataformas || []).length ? h('div', { class: 'ev-plats' },
      e.plataformas.map((k) => h('span', { class: 'plat' }, PLATAFORMAS[k] || k))) : null,
    e.caso ? h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
      itemPorId(e.caso.id) ? h('button', { class: 'btn btn-sm', type: 'button', onclick: () => onAbrirCaso(e.caso.id) }, 'Abrir ficha') : null,
      h('a', { class: 'btn btn-sm btn-ghost', href: e.caso.url, target: '_blank', rel: 'noopener noreferrer' }, e.caso.medio, icon('external', 'ico ico-sm'))) : null,
  );
}

/* ── formulario ───────────────────────────────────────────── */

function abrirFormulario(ev = {}) {
  const esNuevo = !ev.id;
  const dlg = h('dialog', { class: 'modal' });
  const f = {};

  const campo = (label, el, key) => { f[key] = el; return h('label', { class: 'lbl' }, label, el); };

  dlg.appendChild(h('form', { method: 'dialog', onsubmit: (e) => { e.preventDefault(); guardar(); } },
    h('div', { class: 'modal-head' },
      icon('calendar'),
      h('h3', {}, esNuevo ? 'Agregar al calendario' : 'Editar'),
      h('button', { class: 'btn btn-icon btn-ghost', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icon('x'))),
    h('div', { class: 'modal-body' },
      campo('Qué vas a grabar', h('input', { type: 'text', required: true, value: ev.titulo || '', placeholder: 'Ej.: Reacción a la querella de Maripán' }), 'titulo'),
      h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' } },
        campo('Día', h('input', { type: 'date', required: true, value: ev.fecha || dayKey(new Date()) }), 'fecha'),
        campo('Hora (opcional)', h('input', { type: 'time', value: ev.hora || '' }), 'hora')),
      campo('Estado', h('select', {}, Object.entries(ESTADOS).map(([k, v]) => h('option', { value: k, selected: (ev.estado || 'idea') === k }, `${v.label} — ${v.hint}`))), 'estado'),
      campo('Notas', h('textarea', { rows: '4', placeholder: 'Ángulo, gancho, qué mostrar…' }, ev.notas || ''), 'notas'),
      h('fieldset', { class: 'lbl plats-campo' },
        h('legend', {}, 'Dónde se publica'),
        h('div', { class: 'plats-ops' }, Object.entries(PLATAFORMAS).map(([k, l]) =>
          h('label', { class: 'plat-op' },
            h('input', {
              type: 'checkbox', value: k, name: 'plat',
              checked: (ev.plataformas || ['instagram', 'tiktok']).includes(k),
            }), l)))),
    ),
    h('div', { class: 'modal-foot' },
      h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Cancelar'),
      h('button', { class: 'btn btn-primary', type: 'submit' }, esNuevo ? 'Agregar' : 'Guardar')),
  ));

  function guardar() {
    const datos = {
      titulo: f.titulo.value.trim() || 'Sin título',
      fecha: f.fecha.value,
      hora: f.hora.value,
      estado: f.estado.value,
      notas: f.notas.value.trim(),
      plataformas: [...dlg.querySelectorAll('input[name=plat]:checked')].map((x) => x.value),
    };
    if (esNuevo) addEvento(datos); else updateEvento(ev.id, datos);
    dlg.close();
    toast(esNuevo ? 'Agregado' : 'Guardado', 'ok');
  }

  document.body.appendChild(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.showModal();
  setTimeout(() => f.titulo?.focus(), 50);
}

/* ── copia de seguridad ───────────────────────────────────── */

async function exportarTodo() {
  const { exportar } = await import('../core/store.js');
  download(`radar-respaldo-${dayKey(new Date())}.json`, exportar(), 'application/json');
  toast('Copia descargada', 'ok');
}

async function importarArchivo(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const { importar } = await import('../core/store.js');
    const r = importar(await file.text());
    toast(`Importado: ${r.eventos} en el calendario, ${r.guiones} guiones`, 'ok');
  } catch (err) {
    toast(`No se pudo importar: ${err.message}`, 'bad');
  } finally {
    e.target.value = '';
  }
}
