/**
 * estudio.js — donde se escribe y se graba.
 *
 * El guion no es un bloque de texto: es una secuencia con tiempos. En un
 * vertical el gancho tiene tres segundos y el cierre seis, y saber cuál se
 * pasó es la diferencia entre un video que retiene y uno que no. Por eso
 * cada bloque lleva su propio cronómetro, su objetivo y lo que va en
 * pantalla mientras se habla: grabando maquillándose, el texto sobreimpreso
 * es la mitad del mensaje, porque casi nadie mira con sonido.
 */
import { h, icon, mount, copy, download, toast, debounce } from '../core/dom.js';
import { state, set, itemPorId, clusterPorId, fuentePorId, relacionadosDe, guardarGuion, leerGuion, guionPlano, expedientesDe } from '../core/store.js';
import { speakSeconds, wordCount } from '../analysis/text.js';
import { CODES, makeContext, objetivoDe } from '../codes/registry.js';
import { VERDICTS } from '../analysis/signals.js';

/* Los tiempos de cada tramo viven con el generador que los respeta. */

/** Palabras por segundo al hablar. 2,7 es un ritmo normal de vertical. */
const WPS = 2.7;

export function renderEstudio(root, { onVolver }) {
  // El id activo puede ser el de un caso o el de una nota suelta: desde el
  // radar llega el del caso, y antes eso dejaba el estudio en blanco.
  // Al recargar la página el caso activo se pierde, pero el guion sigue
  // guardado: sin esto el estudio aparecía vacío con el trabajo adentro.
  const activo = state.casoActivo || state.ultimoCaso;
  const clusterDirecto = activo ? clusterPorId(activo) : null;
  const item = clusterDirecto ? itemPorId(clusterDirecto.leadId) : (activo ? itemPorId(activo) : null);
  const id = item?.id || activo;

  if (!item) {
    return mount(root, h('div', { class: 'empty' },
      icon('studio'), h('h3', {}, 'El estudio está vacío'),
      h('p', {}, 'Abre un caso en el Radar y pulsa “Escribir el guion”. Aquí arriba aparece el texto con su cronómetro y el teleprónter.'),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: onVolver }, 'Ir al Radar')));
  }

  const cluster = clusterDirecto || state.feed?.clusters.find((c) => c.itemIds.includes(id));
  if (state.ultimoCaso !== activo) set({ ultimoCaso: activo });
  const source = fuentePorId(item.sourceId) || { name: item.sourceName };
  const related = (relacionadosDe(cluster) || []).filter((r) => r.id !== item.id);
  const ctx = makeContext({ item, cluster, source, related, expediente: expedientesDe(cluster, item)[0] || null });
  const b = item.brief || {};

  // ── el guion, por bloques ────────────────────────────────────
  let bloques = leerGuion(id) || borrador(ctx);
  const guardar = debounce(() => guardarGuion(id, bloques), 350);

  const resumen = h('span', { class: 'out-meta' });
  const barra = h('div', { class: 'tiempo-barra' });
  const lista = h('div', { class: 'bloques' });

  /** Redibuja solo los contadores: escribir no debe perder el foco. */
  function medir() {
    const total = bloques.reduce((a, b2) => a + speakSeconds(b2.texto || ''), 0);
    const pal = bloques.reduce((a, b2) => a + wordCount(b2.texto || ''), 0);
    resumen.textContent = `${pal} palabras · ${total} s hablados · ${veredictoDuracion(total)}`;
    resumen.className = `out-meta dur-${total <= 45 ? 'ok' : total <= 90 ? 'medio' : 'largo'}`;

    // La barra reparte el ancho por el peso real de cada bloque.
    barra.textContent = '';
    for (const b2 of bloques) {
      const s2 = speakSeconds(b2.texto || '');
      if (!s2) continue;
      const obj = objetivoDe(b2.label);
      barra.appendChild(h('span', {
        class: `tb-seg${s2 > obj * 1.6 ? ' tb-pasado' : ''}`,
        style: { flexGrow: String(s2) },
        title: `${b2.label}: ${s2} s (objetivo ${obj} s)`,
      }, s2 >= 3 ? `${s2}s` : ''));
    }
  }

  function pintar() {
    lista.textContent = '';
    bloques.forEach((b2, i) => lista.appendChild(fila(b2, i)));
    medir();
  }

  function fila(b2, i) {
    const seg = h('span', { class: 'bl-seg' });
    const ta = h('textarea', {
      class: 'ta ta-bloque', rows: '3', 'aria-label': `Qué digo en ${b2.label}`,
      placeholder: 'Qué digo aquí…',
      oninput: (e) => { b2.texto = e.target.value; refrescarSeg(); medir(); guardar(); },
    }, b2.texto || '');
    const pan = h('input', {
      class: 'input in-pantalla', type: 'text', value: b2.pantalla || '',
      placeholder: 'Texto en pantalla (para quien mira sin sonido)',
      'aria-label': `Texto en pantalla en ${b2.label}`,
      oninput: (e) => { b2.pantalla = e.target.value; guardar(); },
    });

    function refrescarSeg() {
      const s2 = speakSeconds(b2.texto || ''), obj = objetivoDe(b2.label);
      seg.textContent = `${s2}s / ${obj}s`;
      seg.className = `bl-seg${s2 > obj * 1.6 ? ' bl-pasado' : s2 ? ' bl-ok' : ''}`;
    }
    refrescarSeg();

    const mover = (d) => {
      const j = i + d;
      if (j < 0 || j >= bloques.length) return;
      [bloques[i], bloques[j]] = [bloques[j], bloques[i]];
      guardarGuion(id, bloques); pintar();
    };

    return h('article', { class: 'bloque' },
      h('div', { class: 'bl-cab' },
        h('input', {
          class: 'bl-label', type: 'text', value: b2.label || '', 'aria-label': 'Nombre del bloque',
          oninput: (e) => { b2.label = e.target.value; refrescarSeg(); medir(); guardar(); },
        }),
        seg,
        h('div', { class: 'bl-acc' },
          h('button', { class: 'ico-btn', type: 'button', title: 'Subir', 'aria-label': `Subir ${b2.label}`, onclick: () => mover(-1) }, '↑'),
          h('button', { class: 'ico-btn', type: 'button', title: 'Bajar', 'aria-label': `Bajar ${b2.label}`, onclick: () => mover(1) }, '↓'),
          h('button', {
            class: 'ico-btn', type: 'button', title: 'Quitar', 'aria-label': `Quitar ${b2.label}`,
            onclick: () => { bloques.splice(i, 1); guardarGuion(id, bloques); pintar(); },
          }, '×'))),
      ta, pan);
  }

  pintar();

  const editor = h('div', { class: 'card' },
    h('div', { class: 'section-label' }, 'Guion', resumen),
    barra,
    lista,
    h('button', {
      class: 'btn btn-sm btn-block mas-bloque', type: 'button',
      onclick: () => { bloques.push({ label: 'Bloque', texto: '', pantalla: '' }); guardarGuion(id, bloques); pintar(); },
    }, '+ Agregar bloque'),
    h('div', { class: 'estudio-acc' },
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => teleprompter(bloques) }, icon('play', 'ico ico-sm'), 'Teleprónter'),
      h('button', { class: 'btn', type: 'button', onclick: () => copy(guionPlano(bloques, { conPantalla: true }), 'Guion copiado') }, icon('copy', 'ico ico-sm'), 'Copiar'),
      h('button', { class: 'btn', type: 'button', onclick: () => download(`guion-${id}.txt`, guionPlano(bloques, { conPantalla: true })) }, icon('download', 'ico ico-sm'), 'Descargar'),
      h('button', {
        class: 'btn btn-ghost', type: 'button',
        title: 'Un guion de unos 40 segundos: solo lo de hoy',
        onclick: () => { bloques = borrador(ctx, 'guion'); guardarGuion(id, bloques); pintar(); toast('Guion corto listo'); },
      }, icon('refresh', 'ico ico-sm'), 'Versión corta'),
      (ctx.expediente?.hitos?.length || 0) >= 2 ? h('button', {
        class: 'btn btn-ghost', type: 'button',
        title: 'Unos dos minutos: con el trasfondo y sus fechas',
        onclick: () => { bloques = borrador(ctx, 'contado'); guardarGuion(id, bloques); pintar(); toast('Guion contado listo'); },
      }, icon('refresh', 'ico ico-sm'), 'Versión contada') : null,
      historiaDe(cluster) && h('button', {
        class: 'btn', type: 'button',
        onclick: () => { bloques = borradorHistoria(historiaDe(cluster), ctx); guardarGuion(id, bloques); pintar(); toast('Guion de la historia completa'); },
      }, icon('historia', 'ico ico-sm'), 'Contar la historia completa')));

  /** Agrega texto al final del bloque que corresponda, o crea uno. */
  function pegarEn(label, texto, { arriba = false } = {}) {
    const i = bloques.findIndex((b2) => b2.label === label);
    if (i >= 0) {
      bloques[i].texto = bloques[i].texto?.trim() ? `${bloques[i].texto.trim()} ${texto}` : texto;
    } else if (arriba) {
      bloques.unshift({ label, texto, pantalla: '' });
    } else {
      bloques.push({ label, texto, pantalla: '' });
    }
    guardarGuion(id, bloques); pintar();
  }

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

    (() => {
      // Ganchos, citas y datos salían en tres listas independientes, así que
      // una cita que además era el gancho aparecía dos veces. Y volvía a
      // aparecer aunque ya estuviera pegada en el guion.
      const vistos = new Set(bloques.map((x) => huellaTexto(x.texto)).filter(Boolean));
      const ops = [];
      const añadir = (texto, tipo, pegar, etiqueta) => {
        const f = huellaTexto(texto);
        if (!f || vistos.has(f)) return;
        vistos.add(f);
        ops.push({ texto, tipo, pegar, etiqueta });
      };
      for (const hk of (b.hooks || []).slice(0, 3)) {
        añadir(hk.text, 'Gancho', () => { pegarEn('Gancho', hk.text, { arriba: true }); toast('Gancho puesto arriba'); }, hk.text);
      }
      for (const q of (b.quotes || []).slice(0, 2)) {
        añadir(q.text, 'Cita', () => { pegarEn('La frase', `Y textual dijo: "${q.text}".`); toast('Cita agregada'); }, `"${q.text.slice(0, 70)}…"`);
      }
      for (const k of (b.keyPoints || []).slice(0, 3)) {
        añadir(k.text, 'Dato', () => { pegarEn('Dato', k.text); toast('Dato agregado'); }, k.text.slice(0, 80));
      }
      if (!ops.length) return null;
      return h('div', { class: 'card' },
        h('div', { class: 'section-label' }, 'Pegar al guion'),
        h('div', { style: { display: 'grid', gap: '6px' } },
          ops.map((o) => h('button', { class: 'btn btn-sm btn-block pegar', type: 'button', onclick: o.pegar },
            h('span', { class: 'pegar-tipo' }, o.tipo),
            h('span', {}, o.etiqueta)))));
    })(),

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
      h('p', {}, 'Cada bloque lleva su tiempo hablado y su texto en pantalla. La barra de arriba muestra en qué se te va el video. Se guarda solo mientras escribes.')),
    h('div', { class: 'caso-layout' }, editor, apoyo));

  medir();
}

/** Primer borrador, armado con /guion: cada beat es un bloque. */
/**
 * El borrador de fábrica.
 *
 * Cuando hay trasfondo se abre con el guion contado y no con el de 40 s: un
 * guion corto sirve para una noticia suelta, pero si la plataforma ya sabe
 * de dónde viene el asunto, empezar por el resumen de hoy es desperdiciarlo.
 * El corto sigue a un botón de distancia.
 */
function borrador(ctx, formato) {
  const largoPosible = (ctx.expediente?.hitos?.length || 0) >= 2;
  const id = formato || (largoPosible ? 'contado' : 'guion');
  const out = CODES.find((c) => c.id === id).build(ctx);
  return out.items.map((b) => ({
    label: b.label,
    texto: b.text,
    // Lo que se sobreimprime: en el gancho, el gancho mismo; después, la idea corta.
    pantalla: b.label === 'Gancho' ? recorte(b.text, 48) : '',
  }));
}

/**
 * Guion que cuenta la historia entera, momento por momento. Sirve para los
 * videos de "te explico cómo llegamos acá", que necesitan el orden de los
 * hechos y no solo la última nota.
 */
function borradorHistoria(hist, ctx) {
  const bl = [{
    label: 'Gancho',
    texto: `Esto de ${hist.titulo} viene de antes. Te lo ordeno en ${hist.capitulos.length} momentos.`,
    pantalla: hist.titulo,
  }];
  hist.capitulos.forEach((c, i) => {
    bl.push({
      label: c.quePaso || `Momento ${i + 1}`,
      texto: simplificar(c.central || c.titulo),
      pantalla: c.quePaso || '',
    });
  });
  bl.push({
    label: 'Cierre',
    texto: `Eso es todo hasta ahora. Lo leí en ${hist.capitulos[hist.capitulos.length - 1].medio || ctx.medio}. ¿Tú qué opinas?`,
    pantalla: '¿Tú qué opinas?',
  });
  return bl;
}

/** La historia a la que pertenece este caso, si hay alguna. */
function historiaDe(cluster) {
  if (!cluster || !state.red?.historias) return null;
  return state.red.historias.find((hh) =>
    hh.tipo !== 'cobertura' && hh.capitulos.some((c) => (c.clusterIds || [c.clusterId]).includes(cluster.id))) || null;
}

const recorte = (t = '', n = 48) => (t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`);

/** Quita la voz de redacción para que suene a persona hablando. */
function simplificar(t = '') {
  return t
    .replace(/^(?:La|El|Los|Las)\s+(?:actriz|actor|animador[a]?|conductor[a]?|periodista|modelo|cantante|futbolista|influencer)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function veredictoDuracion(s) {
  if (!s) return 'todavía vacío';
  if (s <= 20) return 'corto: te queda espacio';
  if (s <= 45) return 'cabe en un vertical';
  if (s <= 90) return 'largo para TikTok, bien para Reels';
  return 'muy largo: córtalo';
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

function teleprompter(bloques) {
  const partes = (Array.isArray(bloques) ? bloques : [{ texto: String(bloques || '') }])
    .filter((b) => (b.texto || '').trim());
  if (!partes.length) return toast('Escribe algo primero', 'bad');

  // El teleprónter se mide en palabras por minuto, no en píxeles: así la
  // velocidad significa algo y se puede calzar con el ritmo de cada quien.
  let ppm = Math.round(WPS * 60);          // 162 ppm, el ritmo normal de un vertical
  let cuerpo = 34, espejo = false, corriendo = true;

  const contenido = h('div', { class: 'tp-texto' },
    partes.map((b) => h('p', { class: 'tp-parte' },
      b.label ? h('span', { class: 'tp-etq' }, b.label) : null,
      b.texto.trim(),
      (b.pantalla || '').trim() ? h('span', { class: 'tp-pantalla' }, `en pantalla: ${b.pantalla.trim()}`) : null)));

  const scroller = h('div', { class: 'tp-scroller' }, contenido);

  const totalPal = partes.reduce((a, b) => a + wordCount(b.texto), 0);
  const info = h('span', { class: 'tp-info' });
  const ppmLabel = h('span', { class: 'tp-num' });

  function recalcular() {
    const seg = Math.max(1, Math.round((totalPal / ppm) * 60));
    ppmLabel.textContent = `${ppm} ppm`;
    info.textContent = `${totalPal} palabras · ${seg} s a este ritmo`;
  }

  const btnPlay = h('button', { class: 'btn btn-primary', type: 'button',
    onclick: () => { corriendo = !corriendo; btnPlay.textContent = corriendo ? 'Pausar' : 'Seguir'; last = performance.now(); } }, 'Pausar');

  const barra = h('div', { class: 'tp-barra' },
    h('button', { class: 'btn', type: 'button', onclick: () => { ppm = Math.max(70, ppm - 10); recalcular(); } }, '− lento'),
    ppmLabel,
    h('button', { class: 'btn', type: 'button', onclick: () => { ppm = Math.min(260, ppm + 10); recalcular(); } }, '+ rápido'),
    btnPlay,
    h('button', { class: 'btn', type: 'button', onclick: () => { y = 0; contenido.style.transform = trans(); } }, 'Reiniciar'),
    h('button', { class: 'btn', type: 'button',
      onclick: () => { cuerpo = cuerpo >= 56 ? 24 : cuerpo + 8; contenido.style.fontSize = `${cuerpo}px`; } }, 'Aa'),
    // Para leer reflejada en un vidrio o en la cámara frontal.
    h('button', { class: 'btn', type: 'button',
      onclick: (e) => { espejo = !espejo; contenido.style.transform = trans(); e.target.classList.toggle('btn-primary', espejo); } }, 'Espejo'),
    info,
    h('button', { class: 'btn btn-ghost tp-cerrar', type: 'button', onclick: cerrar },
      'Cerrar', h('span', { class: 'solo-escritorio' }, ' (Esc)')),
  );

  const guia = h('div', { class: 'tp-guia' });
  const capa = h('div', { class: 'tp-capa', role: 'dialog', 'aria-label': 'Teleprónter' }, scroller, guia, barra);

  let raf, last = performance.now(), y = 0;
  const trans = () => `translateY(${-y}px)${espejo ? ' scaleX(-1)' : ''}`;

  function tick(now) {
    const dt = (now - last) / 1000; last = now;
    if (corriendo) {
      // Píxeles por segundo que hacen avanzar el texto al ritmo pedido.
      const alto = contenido.scrollHeight || 1;
      const seg = Math.max(1, (totalPal / ppm) * 60);
      y += (alto / seg) * dt;
      contenido.style.transform = trans();
    }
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
    if (e.key === 'ArrowUp') { ppm = Math.min(260, ppm + 10); recalcular(); }
    if (e.key === 'ArrowDown') { ppm = Math.max(70, ppm - 10); recalcular(); }
  }

  contenido.style.fontSize = `${cuerpo}px`;
  recalcular();
  document.body.appendChild(capa);
  document.addEventListener('keydown', teclas);
  raf = requestAnimationFrame(tick);
}


/** Misma frase aunque cambie la puntuación o el recorte. */
function huellaTexto(t = '') {
  const f = String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  return f ? f.slice(0, 60) : '';
}
