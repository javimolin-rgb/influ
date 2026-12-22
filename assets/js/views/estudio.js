/**
 * estudio.js — donde se escribe y se graba.
 * Editor de guion con cronómetro de lectura, teleprónter y lista final.
 */
import { h, icon, mount, copy, download, toast, debounce, $ } from '../core/dom.js';
import { state, set, itemPorId, clusterPorId, fuentePorId, relacionadosDe, guardarGuion, leerGuion } from '../core/store.js';
import { speakSeconds, wordCount } from '../analysis/text.js';
import { CODES, makeContext } from '../codes/registry.js';
import { outToText } from '../codes/render.js';
import { VERDICTS } from '../analysis/signals.js';

export function renderEstudio(root, { onVolver }) {
  const id = state.casoActivo;
  const item = id ? itemPorId(id) : null;

  if (!item) {
    return mount(root, h('div', { class: 'empty' },
      icon('studio'), h('h3', {}, 'El estudio está vacío'),
      h('p', {}, 'Abre un caso en el Radar y pulsa “Escribir el guion”. Aquí arriba aparece el texto con su cronómetro y el teleprónter.'),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: onVolver }, 'Ir al Radar')));
  }

  const cluster = clusterPorId(id) || state.feed?.clusters.find((c) => c.itemIds.includes(id));
  const source = fuentePorId(item.sourceId) || { name: item.sourceName };
  const related = (relacionadosDe(cluster) || []).filter((r) => r.id !== item.id);
  const ctx = makeContext({ item, cluster, source, related });
  const b = item.brief || {};

  const guionInicial = leerGuion(id) || borrador(ctx);

  const contador = h('span', { class: 'out-meta' });
  const ta = h('textarea', {
    class: 'ta', rows: '18', 'aria-label': 'Guion',
    oninput: debounce((e) => { guardarGuion(id, e.target.value); actualizar(); }, 400),
  }, guionInicial);

  function actualizar() {
    const t = ta.value;
    const s = speakSeconds(t);
    contador.textContent = `${wordCount(t)} palabras · ${s} s hablados · ${s <= 45 ? 'cabe en un vertical' : s <= 90 ? 'largo para TikTok, bien para Reels' : 'muy largo: córtalo'}`;
    contador.style.color = s <= 45 ? 'var(--cyan)' : s <= 90 ? 'var(--amber)' : 'var(--coral)';
  }

  const editor = h('div', { class: 'card' },
    h('div', { class: 'section-label' }, 'Guion', contador),
    ta,
    h('div', { style: { display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' } },
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => teleprompter(ta.value) }, icon('play', 'ico ico-sm'), 'Teleprónter'),
      h('button', { class: 'btn', type: 'button', onclick: () => copy(ta.value, 'Guion copiado') }, icon('copy', 'ico ico-sm'), 'Copiar'),
      h('button', { class: 'btn', type: 'button', onclick: () => download(`guion-${id}.txt`, ta.value) }, icon('download', 'ico ico-sm'), 'Descargar'),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { ta.value = borrador(ctx); guardarGuion(id, ta.value); actualizar(); toast('Borrador regenerado'); } }, icon('refresh', 'ico ico-sm'), 'Rehacer borrador'),
    ));

  const ver = VERDICTS[b.verdict] || VERDICTS.neutro;
  const apoyo = h('aside', { class: 'caso-aside' },
    h('div', { class: 'card' },
      h('div', { class: 'section-label' }, 'El caso'),
      h('h4', { style: { marginBottom: '6px' } }, item.title),
      h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' } },
        h('span', { class: 'src-chip', dataset: { trust: item.sourceTrust } }, item.sourceName),
        h('span', { class: `tag tag-plain t-${ver.tone}` }, ver.label)),
      h('p', { style: { fontSize: 'var(--fs-sm)', color: 'var(--txt-2)' } }, b.central || ''),
      h('button', { class: 'btn btn-sm btn-block', style: { marginTop: '10px' }, type: 'button', onclick: () => set({ vista: 'caso' }) }, 'Ver la ficha completa')),

    b.pendientes?.length ? h('div', { class: 'card' },
      h('div', { class: 'section-label' }, 'No lo afirmes'),
      h('div', { class: 'chk' }, b.pendientes.map((p) => h('div', { class: 'chk-item', dataset: { done: 'false' } },
        h('span', { class: 'chk-mark' }, '!'), h('div', {}, h('b', {}, p.label)))))) : null,

    h('div', { class: 'card' },
      h('div', { class: 'section-label' }, 'Pegar al guion'),
      h('div', { style: { display: 'grid', gap: '6px' } },
        (b.hooks || []).slice(0, 3).map((hk) => h('button', {
          class: 'btn btn-sm btn-block', type: 'button', style: { justifyContent: 'flex-start', textAlign: 'left', height: 'auto', padding: '8px 10px', whiteSpace: 'normal' },
          onclick: () => { ta.value = `${hk.text}\n\n${ta.value}`; guardarGuion(id, ta.value); actualizar(); toast('Gancho agregado arriba'); },
        }, hk.text)),
        (b.quotes || []).slice(0, 2).map((q) => h('button', {
          class: 'btn btn-sm btn-block', type: 'button', style: { justifyContent: 'flex-start', textAlign: 'left', height: 'auto', padding: '8px 10px', whiteSpace: 'normal' },
          onclick: () => { ta.value += `\n\nY textual dijo: "${q.text}".`; guardarGuion(id, ta.value); actualizar(); toast('Cita agregada al final'); },
        }, `"${q.text.slice(0, 70)}…"`)))),

    h('div', { class: 'card' },
      h('div', { class: 'section-label' }, 'Lista final'),
      h('div', { class: 'chk' }, listaFinal(ctx).map((c) => h('label', { class: 'chk-item', dataset: { done: 'false' }, style: { cursor: 'pointer' } },
        h('input', { type: 'checkbox', style: { accentColor: 'var(--cyan)', width: '18px', height: '18px' },
          onchange: (e) => { e.target.closest('.chk-item').dataset.done = String(e.target.checked); } }),
        h('div', {}, h('b', {}, c.label), h('span', {}, c.hint)))))),
  );

  mount(root,
    h('div', { class: 'view-head' },
      h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px' } },
        h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: onVolver }, icon('chevL', 'ico ico-sm'), 'Radar')),
      h('h1', {}, 'Estudio'),
      h('p', {}, 'Escribe, mide cuánto dura hablado y grábalo con el teleprónter. El guion se guarda solo mientras escribes.')),
    h('div', { class: 'caso-layout' }, editor, apoyo));

  actualizar();
}

/** Primer borrador, armado con /guion. */
function borrador(ctx) {
  const code = CODES.find((c) => c.id === 'guion');
  const out = code.build(ctx);
  return out.items.map((b) => b.text).join('\n\n');
}

function listaFinal(ctx) {
  const l = [
    { label: 'Nombré el medio en el video', hint: `Di "lo leí en ${ctx.medio}". Es tu respaldo.` },
    { label: 'No afirmé lo que no está confirmado', hint: ctx.pendientes.length ? `Pendiente: ${ctx.pendientes[0].label.toLowerCase()}.` : 'No hay pendientes marcados.' },
    { label: 'Revisé si el aludido respondió', hint: ctx.quien ? `Mira el Instagram de ${ctx.quien}.` : 'Busca a la persona aludida.' },
    { label: 'El gancho está en los primeros 3 segundos', hint: 'Sin saludo, sin presentación. Directo.' },
    { label: 'Hay texto en pantalla', hint: 'La mayoría te ve sin sonido.' },
    { label: 'El caption lleva el crédito', hint: 'Usa /caption para tenerlo listo.' },
  ];
  if (ctx.sensibles.length) l.unshift({ label: 'Revisé el tema sensible', hint: ctx.sensibles.map((s) => s.rule).join(' ') });
  return l;
}

/* ── teleprónter ──────────────────────────────────────────── */

function teleprompter(texto) {
  if (!texto.trim()) return toast('Escribe algo primero', 'bad');

  const contenido = h('div', {
    style: {
      fontSize: '34px', lineHeight: '1.55', fontWeight: '600', color: '#fff',
      padding: '60vh 6vw', whiteSpace: 'pre-wrap', textAlign: 'center', letterSpacing: '-.01em',
    },
  }, texto);

  const scroller = h('div', { style: { position: 'absolute', inset: '0', overflow: 'hidden' } }, contenido);

  let vel = 42, corriendo = true, raf, last = performance.now(), y = 0;

  const velLabel = h('span', { style: { fontVariantNumeric: 'tabular-nums', minWidth: '58px', textAlign: 'center' } }, `${vel}`);
  const btnPlay = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { corriendo = !corriendo; btnPlay.textContent = corriendo ? 'Pausar' : 'Seguir'; last = performance.now(); } }, 'Pausar');

  const barra = h('div', {
    style: {
      position: 'absolute', bottom: '0', left: '0', right: '0', display: 'flex', gap: '10px',
      alignItems: 'center', justifyContent: 'center', padding: '16px', background: 'rgba(0,0,0,.72)',
      backdropFilter: 'blur(8px)', zIndex: '2',
    },
  },
    h('button', { class: 'btn', type: 'button', onclick: () => { vel = Math.max(10, vel - 8); velLabel.textContent = vel; } }, '− lento'),
    velLabel,
    h('button', { class: 'btn', type: 'button', onclick: () => { vel = Math.min(140, vel + 8); velLabel.textContent = vel; } }, '+ rápido'),
    btnPlay,
    h('button', { class: 'btn', type: 'button', onclick: () => { y = 0; contenido.style.transform = 'translateY(0)'; } }, 'Reiniciar'),
    h('button', { class: 'btn btn-ghost', style: { color: '#fff' }, type: 'button', onclick: cerrar }, 'Cerrar (Esc)'),
  );

  // Línea guía: dónde mirar mientras lees.
  const guia = h('div', { style: { position: 'absolute', top: '38%', left: '0', right: '0', height: '2px', background: 'rgba(255,90,95,.45)', zIndex: '1', pointerEvents: 'none' } });

  const capa = h('div', {
    style: { position: 'fixed', inset: '0', background: '#000', zIndex: '200' },
    role: 'dialog', 'aria-label': 'Teleprónter',
  }, scroller, guia, barra);

  function tick(now) {
    const dt = (now - last) / 1000; last = now;
    if (corriendo) { y += vel * dt; contenido.style.transform = `translateY(${-y}px)`; }
    raf = requestAnimationFrame(tick);
  }

  function cerrar() {
    cancelAnimationFrame(raf);
    document.removeEventListener('keydown', teclas);
    capa.remove();
  }

  function teclas(e) {
    if (e.key === 'Escape') cerrar();
    if (e.key === ' ') { e.preventDefault(); btnPlay.click(); }
    if (e.key === 'ArrowUp') { vel = Math.min(140, vel + 8); velLabel.textContent = vel; }
    if (e.key === 'ArrowDown') { vel = Math.max(10, vel - 8); velLabel.textContent = vel; }
  }

  document.body.appendChild(capa);
  document.addEventListener('keydown', teclas);
  raf = requestAnimationFrame(tick);
}
