/**
 * render.js — dibuja lo que devuelve cada código.
 * Un tipo de salida, una función. Si un código inventa un tipo nuevo,
 * cae en el render genérico en vez de romper la vista.
 */
import { h, icon, copy, toast } from '../core/dom.js';
import { relativeLabel } from '../analysis/dates.js';

/* ── texto plano de cualquier salida, para copiar y exportar ── */
export function outToText(out, code) {
  const L = [`${code.slash.toUpperCase()} — ${out.title}`, ''];
  const items = out.items || [];
  switch (out.type) {
    case 'cards':     items.forEach((c, i) => L.push(`${i + 1}. ${c.q}\n   → ${c.a}`)); break;
    case 'board':     L.push(`[CENTRO] ${out.center}`, ''); items.forEach((n) => L.push(`[${n.head}] ${n.body.replace(/\n/g, ' · ')}`)); break;
    case 'steps':     items.forEach((s) => L.push(`${s.n}. ${s.head}\n   ${s.text}`)); break;
    case 'glossary':  items.forEach((g) => L.push(`${g.term} (${g.kind}) — ${g.def}`)); break;
    case 'map':
      L.push('HITOS:'); (out.hitos || []).forEach((x) => L.push(`  ${x.n}. ${x.when} — ${x.label}`));
      L.push('', 'ESCENAS:'); (out.escenas || []).forEach((x) => L.push(`  ${x.n}. ${x.text}`)); break;
    case 'questions': items.forEach((q, i) => L.push(`${i + 1}. ${q.q}\n   (${q.why})`)); break;
    case 'compare':   items.forEach((c) => { L.push(`— ${c.head} (${c.when}) —`); c.rows.forEach(([k, v]) => L.push(`  ${k}: ${v}`)); L.push(''); }); if (out.note) L.push(out.note); break;
    case 'hooks':     items.forEach((x, i) => L.push(`${i + 1}. [${x.kind}] ${x.text}`)); break;
    case 'script':    items.forEach((b) => L.push(`[${b.t}] ${b.label.toUpperCase()}\n${b.text}\n`)); break;
    case 'caption':   items.forEach((c) => L.push(`— ${c.label} —\n${c.text}\n`)); break;
    case 'shots':     items.forEach((s) => L.push(`${s.n}. ${s.shot}\n   ${s.note}`)); break;
    case 'checklist': items.forEach((c) => L.push(`[${c.done ? 'x' : ' '}] ${c.label}\n    ${c.detail}`)); break;
    case 'risk':      items.forEach((r) => L.push(`(${r.level}) ${r.head}: ${r.text}`)); break;
    default:          items.forEach((x) => L.push(`- ${x.head ? x.head + ': ' : ''}${x.text || x}`));
  }
  if (out.meta) L.push('', `— ${out.meta}`);
  return L.join('\n');
}

/* ── render por tipo ─────────────────────────────────────── */

const R = {
  cards: (out) => h('div', { class: 'fc-grid' },
    out.items.map((c) => {
      const el = h('button', {
        class: 'fc', type: 'button', dataset: { flipped: 'false' },
        'aria-label': `Tarjeta: ${c.q}. Toca para ver la respuesta.`,
        onclick: () => {
          const on = el.dataset.flipped === 'true';
          el.dataset.flipped = String(!on);
          el.querySelector('.face').textContent = on ? c.q : c.a;
          el.querySelector('.hint').textContent = on ? 'tocar para responder' : 'tocar para volver';
        },
      },
        h('span', { class: 'q face' }, c.q),
        h('span', { class: 'hint' }, 'tocar para responder'),
      );
      return el;
    }),
  ),

  board: (out) => h('div', { class: 'board' },
    h('div', { class: 'note note-center' }, out.center),
    out.items.map((n) => h('div', { class: `note n-${n.tone || 'amarillo'}` },
      h('b', {}, n.head), h('span', {}, n.body))),
  ),

  steps: (out) => h('div', { class: 'steps' },
    out.items.map((s) => h('div', { class: 'step' },
      h('div', { class: 'step-n' }, String(s.n)),
      h('div', {}, h('h5', {}, s.head), h('p', {}, s.text)))),
  ),

  glossary: (out) => out.items.length
    ? h('div', { class: 'gloss' }, out.items.map((g) => h('div', { class: 'gloss-row' },
        h('div', {}, h('b', {}, g.term), h('span', { class: 'kind' }, g.kind)),
        h('span', {}, g.def))))
    : vacio('La nota no trae nombres, cifras ni fechas que valga la pena fichar.'),

  map: (out) => h('div', {},
    h('div', { class: 'section-label' }, 'Línea de tiempo'),
    h('div', { class: 'tl' }, out.hitos.map((x) => h('div', { class: 'tl-item' },
      h('div', { class: 'tl-when' }, x.when || 'sin fecha'),
      h('div', { class: 'tl-label' }, x.label)))),
    out.escenas.length ? h('div', { class: 'section-label', style: { marginTop: '20px' } }, 'Escenas para contarlo') : null,
    out.escenas.length ? h('ol', { class: 'points' }, out.escenas.map((e) => h('li', {},
      h('span', { class: 'n' }, String(e.n)), h('span', {}, e.text), h('span', {})))) : null,
  ),

  questions: (out) => h('div', { class: 'steps' },
    out.items.map((q, i) => h('div', { class: 'step' },
      h('div', { class: 'step-n', style: { background: 'var(--indigo)' } }, String(i + 1)),
      h('div', {}, h('p', { style: { color: 'var(--txt-0)', fontWeight: '600' } }, q.q),
                   h('h5', { style: { marginTop: '4px', textTransform: 'none', letterSpacing: '0' } }, q.why)))),
  ),

  compare: (out) => h('div', {},
    out.note ? h('div', { class: 'confirm-note is-multi', style: { marginBottom: '12px' } }, out.note) : null,
    h('div', { class: 'cmp' }, out.items.map((c) => h('div', { class: 'cmp-col' },
      h('header', {},
        h('b', {}, c.head),
        h('div', { style: { display: 'flex', gap: '6px', marginTop: '4px', alignItems: 'center' } },
          h('span', { class: `tag t-${c.trust}` }, c.trust),
          h('span', { class: 'out-meta' }, c.when))),
      c.rows.map(([k, v]) => h('div', { class: 'cmp-row' }, h('span', { class: 'k' }, k), v)),
      h('div', { class: 'cmp-row' }, h('a', { href: c.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir la nota →'))))),
  ),

  hooks: (out) => h('div', { class: 'steps' },
    out.items.map((x, i) => h('div', { class: 'step' },
      h('div', { class: 'step-n', style: { background: 'var(--coral)', color: '#fff' } }, String(i + 1)),
      h('div', {},
        h('h5', {}, `${x.kind} · ${x.seconds}s`),
        h('p', { style: { fontSize: 'var(--fs-md)', color: 'var(--txt-0)' } }, x.text),
        h('button', { class: 'btn btn-sm btn-ghost', type: 'button', style: { marginTop: '4px' }, onclick: () => copy(x.text, 'Gancho copiado') }, icon('copy', 'ico ico-sm'), 'Copiar')))),
  ),

  script: (out) => h('div', {},
    out.items.map((b) => h('div', { class: 'script-row' },
      h('span', { class: 't' }, b.t),
      h('span', { class: 'lb' }, b.label),
      h('span', { class: 'tx' }, b.text),
      h('button', { class: 'btn btn-sm btn-ghost', type: 'button', title: 'Copiar bloque', onclick: () => copy(b.text, 'Bloque copiado') }, icon('copy', 'ico ico-sm')))),
  ),

  caption: (out) => h('div', { class: 'steps' },
    out.items.map((c) => h('div', { class: 'card', style: { background: 'var(--bg-1)', padding: '14px' } },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' } },
        h('b', { style: { fontSize: 'var(--fs-xs)', textTransform: 'uppercase', letterSpacing: 'var(--track-wide)', color: 'var(--txt-3)' } }, c.label),
        h('span', { class: 'out-meta' }, `${c.text.length}/${c.limit}`),
        h('span', { style: { flex: '1' } }),
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => copy(c.text, `${c.label} copiado`) }, icon('copy', 'ico ico-sm'), 'Copiar')),
      h('p', { style: { fontSize: 'var(--fs-sm)', whiteSpace: 'pre-wrap', color: 'var(--txt-1)' } }, c.text))),
  ),

  shots: (out) => h('div', { class: 'steps' },
    out.items.map((s) => h('div', { class: 'step' },
      h('div', { class: 'step-n', style: { background: 'var(--lime)', color: 'var(--bg-0)' } }, String(s.n)),
      h('div', {},
        h('p', { style: { color: 'var(--txt-0)', fontWeight: '600', fontSize: 'var(--fs-sm)' } }, s.shot),
        h('h5', { style: { textTransform: 'none', letterSpacing: '0', marginTop: '2px' } }, s.note),
        s.image ? h('img', { src: s.image, alt: '', loading: 'lazy', style: { marginTop: '8px', borderRadius: 'var(--r-md)', maxHeight: '150px', objectFit: 'cover', width: '100%' } }) : null))),
  ),

  checklist: (out) => h('div', { class: 'chk' },
    out.items.map((c) => h('div', { class: 'chk-item', dataset: { done: String(!!c.done) } },
      h('span', { class: 'chk-mark' }, c.done ? '✓' : '!'),
      h('div', {}, h('b', {}, c.label), h('span', {}, c.detail)))),
  ),

  risk: (out) => h('div', {},
    out.items.map((r) => h('div', { class: 'risk-item', dataset: { level: r.level } },
      h('b', {}, r.head), h('span', {}, r.text))),
  ),

  list: (out) => h('div', { class: 'steps' },
    out.items.map((x, i) => h('div', { class: 'step' },
      h('div', { class: 'step-n', style: { background: 'var(--bg-4)', color: 'var(--txt-1)' } }, String(i + 1)),
      h('div', {},
        h('p', { style: { color: 'var(--txt-0)', fontWeight: '600', fontSize: 'var(--fs-sm)' } }, x.head),
        h('h5', { style: { textTransform: 'none', letterSpacing: '0', marginTop: '2px' } }, x.text)))),
  ),
};

const vacio = (msg) => h('p', { style: { color: 'var(--txt-3)', fontSize: 'var(--fs-sm)' } }, msg);

/** Dibuja la tarjeta completa de un código: cabecera + contenido + acciones. */
export function renderCode(code, ctx) {
  let out;
  try { out = code.build(ctx); }
  catch (e) {
    console.error(`[${code.slash}]`, e);
    return h('div', { class: 'out-card' },
      h('div', { class: 'out-head' }, h('span', { class: 'slash' }, code.slash), h('h4', {}, code.name)),
      h('div', { class: 'out-body' }, vacio(`Este código no pudo armarse con los datos de esta nota (${e.message}).`)));
  }

  const body = (R[out.type] || R.list)(out);

  return h('div', { class: 'out-card' },
    h('div', { class: 'out-head' },
      h('span', { class: 'slash' }, code.slash),
      h('h4', {}, out.title || code.name),
      out.meta ? h('span', { class: 'out-meta' }, out.meta) : null,
      h('button', {
        class: 'btn btn-sm btn-ghost', type: 'button', title: 'Copiar el resultado como texto',
        onclick: () => copy(outToText(out, code), `${code.slash} copiado`),
      }, icon('copy', 'ico ico-sm')),
      h('button', {
        class: 'btn btn-sm', type: 'button', title: 'Copiar el prompt para pegarlo en ChatGPT o Claude',
        onclick: () => copy(code.prompt(ctx), 'Prompt copiado: pégalo en ChatGPT o Claude'),
      }, icon('spark', 'ico ico-sm'), 'Prompt'),
    ),
    h('div', { class: 'out-body' }, body),
  );
}
