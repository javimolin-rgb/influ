/**
 * registry.js — los códigos con barra.
 *
 * Los siete primeros son los del video (/flashcards, /stickynotes, /eli5,
 * /coreconcepts, /storymap, /socrates, /compare), adaptados de estudiar
 * materia a preparar un video sobre un caso. Los demás son los que hacen
 * falta para grabar: gancho, guion, caption, verificación y riesgo.
 *
 * Cada código entrega dos cosas:
 *   build()  → una tarjeta armada aquí mismo con los datos de la nota,
 *              sin internet y sin API. Es lo que ves en pantalla.
 *   prompt() → el texto listo para pegar en ChatGPT o Claude si quieres
 *              una versión más larga. Lleva la nota dentro, así que el
 *              modelo no inventa de dónde salió.
 */
import { truncate, upperFirst, speakSeconds, clean, fold, aSegundos} from '../analysis/text.js';
import { relativeLabel, longDate } from '../analysis/dates.js';

/* ── apoyo ─────────────────────────────────────────────────────── */

const bullets = (arr) => arr.map((t) => `- ${t}`).join('\n');
const nz = (v, alt = '—') => (v == null || v === '' ? alt : v);

/** Contexto que recibe cada código. */
export function makeContext({ item, cluster = null, source = {}, related = [], expediente = null, historia = null }) {
  const b = item.brief || {};
  return {
    item, cluster, source, related, expediente, historia,
    brief: b,
    titulo: item.title,
    medio: item.sourceName,
    url: item.url,
    cuando: item.published,
    quien: b.who || b.entities?.protagonist?.name || null,
    idea: b.central || item.summary || item.title,
    puntos: (b.keyPoints || []).map((k) => k.text),
    citas: b.quotes || [],
    fechas: (b.dates || []).filter((d) => d.date || d.time),
    personas: b.entities?.people || [],
    canales: b.entities?.canales || [],
    programas: b.entities?.programas || [],
    cifras: b.entities?.figures || [],
    pendientes: b.pendientes || [],
    sensibles: b.sensitive || [],
    veredicto: b.verdict,
    senales: b.signals || [],
  };
}

/** Las demás personas del caso, sin repetir al protagonista. */
function otras(c, n = 3) {
  const q = (c.quien || '').toLowerCase();
  return c.personas
    .map((p) => p.name)
    .filter((nombre) => {
      const x = nombre.toLowerCase();
      return q && !x.includes(q) && !q.includes(x);
    })
    .slice(0, n);
}

/** Bloque de contexto que se incrusta en todos los prompts. */
function fuenteBlock(c) {
  return [
    `FUENTE: ${c.medio} — ${c.url}`,
    `PUBLICADO: ${c.cuando ? longDate(c.cuando) : 'sin fecha'}`,
    `TITULAR: ${c.titulo}`,
    c.idea ? `ENTRADILLA: ${c.idea}` : null,
    c.puntos.length ? `CUERPO:\n${bullets(c.puntos)}` : null,
    c.citas.length ? `CITAS TEXTUALES:\n${bullets(c.citas.map((q) => `"${q.text}"${q.speaker ? ` — ${q.speaker}` : ''}`))}` : null,
    c.pendientes.length ? `SIN CONFIRMAR:\n${bullets(c.pendientes.map((p) => p.label))}` : null,
  ].filter(Boolean).join('\n');
}

const REGLAS = `REGLAS:
- Usa solo lo que está en la fuente. Si falta un dato, escribe "no está en la nota".
- No inventes citas, cifras ni fechas.
- Distingue lo confirmado de lo que el medio da como rumor.
- Español de Chile, natural y hablado, sin solemnidad.`;

/* ── los códigos ───────────────────────────────────────────────── */

export const CODES = [
  /* ---------- 1. del video ---------- */
  {
    id: 'flashcards', slash: '/flashcards', name: 'Flashcards', grupo: 'estudio', video: true,
    icon: 'cards', color: 'violeta',
    desc: 'Tarjetas de pregunta y respuesta para memorizar el caso antes de grabar.',
    build(c) {
      const cards = [];
      if (c.quien) cards.push({ q: '¿De quién estamos hablando?', a: c.quien });
      cards.push({ q: '¿Qué pasó, en una frase?', a: truncate(c.idea, 220) });
      if (c.cuando) cards.push({ q: '¿Cuándo se publicó?', a: `${longDate(c.cuando)} (${relativeLabel(c.cuando)})` });
      cards.push({ q: '¿Quién lo informó primero?', a: `${c.medio}${c.cluster ? ` · ${c.cluster.firstBy} fue el primero del grupo` : ''}` });
      c.puntos.slice(0, 4).forEach((p, i) => cards.push({ q: `Dato clave ${i + 1}`, a: truncate(p, 240) }));
      c.citas.slice(0, 2).forEach((q) => cards.push({ q: `¿Qué dijo${q.speaker ? ' ' + q.speaker : ''} textual?`, a: `"${q.text}"` }));
      c.cifras.slice(0, 2).forEach((f) => cards.push({ q: `¿Qué significa la cifra ${f.raw}?`, a: 'Revísala en la nota antes de decirla en cámara.' }));
      if (c.pendientes.length) cards.push({ q: '¿Qué NO puedo afirmar?', a: c.pendientes.map((p) => p.label).join(' · ') });
      return { type: 'cards', title: 'Flashcards del caso', items: cards, meta: `${cards.length} tarjetas` };
    },
    prompt: (c) => `/flashcards\n\nArma 12 flashcards de pregunta y respuesta sobre este caso, para que yo lo memorice antes de grabar un video corto. Respuestas de máximo 2 líneas. Incluye al menos una tarjeta sobre qué NO está confirmado.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'stickynotes', slash: '/stickynotes', name: 'Sticky notes', grupo: 'estudio', video: true,
    icon: 'board', color: 'amarillo',
    desc: 'Pizarra visual: la idea central al medio y alrededor todo lo que la rodea.',
    build(c) {
      const notes = [
        { head: 'En simple', body: truncate(c.idea, 170), tone: 'amarillo' },
        { head: 'Quién', body: c.quien ? [c.quien, otras(c).length ? `con ${otras(c).join(', ')}` : ''].filter(Boolean).join('\n') : 'La nota no nombra a un protagonista claro.', tone: 'rosa' },
        { head: 'Cuándo', body: c.cuando ? `${longDate(c.cuando)}\n${relativeLabel(c.cuando)}` : 'Sin fecha.', tone: 'azul' },
        { head: 'Dónde salió', body: `${c.medio}${c.cluster && c.cluster.size > 1 ? `\ny ${c.cluster.size - 1} medio(s) más` : ''}`, tone: 'verde' },
      ];
      c.puntos.slice(0, 4).forEach((p, i) => notes.push({ head: `Dato ${i + 1}`, body: truncate(p, 165), tone: 'lila' }));
      if (c.citas[0]) notes.push({ head: 'La frase', body: `"${truncate(c.citas[0].text, 150)}"`, tone: 'naranja' });
      if (c.cifras.length) notes.push({ head: 'Cifras', body: c.cifras.map((f) => f.raw).join(' · '), tone: 'verde' });
      if (c.programas.length || c.canales.length) notes.push({ head: 'TV', body: [...c.programas.map((p) => p.name), ...c.canales.map((x) => x.name)].join(' · '), tone: 'azul' });
      if (c.pendientes.length) notes.push({ head: 'Ojo', body: c.pendientes.slice(0, 3).map((p) => p.label).join('\n'), tone: 'rojo' });
      notes.push({ head: 'Por qué importa', body: porQueImporta(c), tone: 'amarillo' });
      return { type: 'board', title: truncate(c.titulo, 70), center: c.quien || truncate(c.titulo, 40), items: notes, meta: `${notes.length} notas` };
    },
    prompt: (c) => `/stickynotes\n\nConvierte este caso en una pizarra de post-its. Al centro la idea principal en 6 palabras. Alrededor, 9 notas cortas: En simple / Quién / Cuándo / Qué pasó / La frase / Las cifras / Quién lo niega / Qué falta confirmar / Por qué importa. Máximo 20 palabras por nota.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'eli5', slash: '/eli5', name: 'Explícamelo simple', grupo: 'estudio', video: true,
    icon: 'spark', color: 'cian',
    desc: 'El caso contado como si tu público no supiera nada del tema. Sirve de guion base.',
    build(c) {
      const pasos = [];
      pasos.push({ n: 1, head: 'Lo que pasó', text: simplify(c.idea) });
      c.puntos.slice(0, 3).forEach((p, i) => pasos.push({ n: i + 2, head: ['Por qué pasó', 'Qué vino después', 'Dónde está ahora'][i] || `Detalle ${i + 1}`, text: simplify(p) }));
      if (c.pendientes.length) pasos.push({ n: pasos.length + 1, head: 'Lo que todavía no se sabe', text: c.pendientes.map((p) => p.label.toLowerCase()).join(', ') + '.' });
      return { type: 'steps', title: 'Explicado simple', items: pasos, meta: `${speakSeconds(pasos.map((p) => p.text).join(' '))} s hablado` };
    },
    prompt: (c) => `/eli5\n\nExplícame este caso como si yo no supiera nada del tema y tuviera 20 segundos. Lenguaje de conversación, frases cortas, sin tecnicismos ni nombres de leyes. Numera 4 pasos y termina diciendo qué falta por confirmar.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'coreconcepts', slash: '/coreconcepts', name: 'Conceptos clave', grupo: 'estudio', video: true,
    icon: 'key', color: 'verde',
    desc: 'Los términos, nombres y cifras que tienes que manejar para no equivocarte al grabar.',
    build(c) {
      const items = [];
      const vistos = new Set();
      c.personas.slice(0, 6).forEach((p) => {
        const k = p.name.toLowerCase();
        if ([...vistos].some((v) => v.includes(k) || k.includes(v))) return;
        vistos.add(k);
        items.push({ term: p.name, kind: p.name === c.quien ? 'protagonista' : 'persona', def: `Aparece ${p.count} ${p.count === 1 ? 'vez' : 'veces'} en la nota.` });
      });
      c.programas.forEach((p) => items.push({ term: p.name, kind: p.tipo || 'programa', def: 'Programa mencionado en el caso.' }));
      c.canales.forEach((x) => items.push({ term: x.name, kind: 'canal', def: 'Canal involucrado.' }));
      (c.brief.entities?.instituciones || []).forEach((x) => items.push({ term: x.name, kind: 'institución', def: 'Organismo mencionado. Revisa qué rol cumple antes de nombrarlo.' }));
      c.cifras.forEach((f) => items.push({ term: f.raw, kind: f.kind, def: 'Cifra textual de la nota. No la redondees.' }));
      c.fechas.slice(0, 3).forEach((d) => items.push({ term: upperFirst(d.raw), kind: 'fecha', def: d.date ? `Equivale a ${d.date}.` : `Hora: ${d.time}.` }));
      return { type: 'glossary', title: 'Conceptos del caso', items, meta: `${items.length} términos` };
    },
    prompt: (c) => `/coreconcepts\n\nLista los conceptos, nombres, cargos, organismos y cifras que necesito entender para hablar de esto con propiedad. Cada uno con una definición de una línea, y marca cuáles suelen confundirse entre sí.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'storymap', slash: '/storymap', name: 'Mapa del caso', grupo: 'estudio', video: true,
    icon: 'map', color: 'naranja',
    desc: 'La historia en orden, numerada, para contarla sin perderte.',
    build(c) {
      const hitos = (c.item.timeline || []).map((e, i) => ({
        n: i + 1,
        when: e.when ? (e.when.length > 10 ? e.when.replace('T', ' ') : e.when) : '',
        label: e.label,
        kind: e.kind,
      }));
      if (!hitos.length) {
        hitos.push({ n: 1, when: c.cuando || '', label: `${c.medio} publica la nota`, kind: 'publicacion' });
      }
      const escenas = c.puntos.slice(0, 5).map((p, i) => ({ n: i + 1, text: truncate(p, 150) }));
      return { type: 'map', title: 'Mapa del caso', hitos, escenas, meta: `${hitos.length} hitos · ${escenas.length} escenas` };
    },
    prompt: (c) => `/storymap\n\nArma el mapa de esta historia en 8 hitos numerados y en orden cronológico, como una línea de tiempo. En cada hito: fecha (o "sin fecha"), qué pasó en una línea, y quién actuó. Al final, una casilla con "lo que viene".\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'socrates', slash: '/socrates', name: 'Modo Sócrates', grupo: 'estudio', video: true,
    icon: 'ask', color: 'indigo',
    desc: 'Te hace las preguntas incómodas antes de que te las haga un comentario.',
    build(c) {
      const qs = [
        { q: `¿Quién dijo esto primero y cómo lo sabe?`, why: `La nota la firma ${c.medio}. Si cita a otro medio, la fuente original es ese.` },
        { q: `¿${c.quien || 'La persona aludida'} respondió algo?`, why: c.senales.some((s) => s.id === 'respuestaAludido') ? 'La nota recoge una respuesta: cítala.' : 'La nota no recoge respuesta. Dilo así en cámara.' },
        { q: '¿Qué parte de esto es hecho y qué parte es interpretación?', why: c.pendientes.length ? `Marcado como dudoso: ${c.pendientes.map((p) => p.label).join(', ')}.` : 'No se detectó lenguaje condicional.' },
        { q: '¿A quién perjudica que yo publique esto?', why: c.sensibles.length ? `Hay material sensible: ${c.sensibles.map((s) => s.label).join(', ')}.` : 'No se detectó material sensible, igual piénsalo.' },
        { q: '¿Qué diría la otra parte si viera mi video?', why: 'Si no puedes responderla, te falta un lado de la historia.' },
        { q: '¿Estaría cómoda diciendo esto si la persona me estuviera viendo?', why: 'Es la prueba más rápida para saber si el tono se te pasó.' },
      ];
      return { type: 'questions', title: 'Preguntas antes de grabar', items: qs, meta: `${qs.length} preguntas` };
    },
    prompt: (c) => `/socrates\n\nNo me expliques el caso. Hazme 6 preguntas, una por una, que pongan a prueba si de verdad lo entendí y si estoy en condiciones de opinar al aire. Después de cada respuesta mía, dime qué me falta. Parte por la pregunta 1 y espera.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'compare', slash: '/compare', name: 'Comparar versiones', grupo: 'estudio', video: true,
    icon: 'scale', color: 'rosa',
    desc: 'Pone lado a lado lo que dice cada medio o cada parte del conflicto.',
    build(c) {
      const cols = [];
      const fuentes = c.cluster ? c.related.concat([c.item]) : [c.item];
      const vistos = new Set();
      for (const it of fuentes) {
        if (vistos.has(it.sourceId)) continue;
        vistos.add(it.sourceId);
        cols.push({
          head: it.sourceName,
          trust: it.sourceTrust,
          when: relativeLabel(it.published),
          title: it.title,
          verdict: it.brief?.verdict,
          url: it.url,
          rows: [
            ['Titular', truncate(it.title, 120)],
            ['Idea central', truncate(it.brief?.central || '—', 160)],
            ['Confianza', `${it.sourceTrust} · riesgo de rumor ${it.sourceRumor}`],
            ['Señales', (it.brief?.signals || []).map((s) => s.label).slice(0, 3).join(' · ') || 'ninguna'],
          ],
        });
      }
      return {
        type: 'compare', title: cols.length > 1 ? 'Qué dice cada medio' : 'Solo hay una versión',
        items: cols,
        note: cols.length > 1 ? (c.cluster?.note || '') : 'Ningún otro medio del registro lo tiene todavía. Trátalo como fuente única.',
        meta: `${cols.length} versión(es)`,
      };
    },
    prompt: (c) => `/compare\n\nCompara en una tabla lo que afirma cada parte de este conflicto: qué dice cada una, en qué coinciden, en qué se contradicen y qué dato zanjaría la discusión. Si solo hay una versión, dilo y explica qué falta oír.\n\n${fuenteBlock(c)}${c.related.length ? `\n\nOTRAS VERSIONES:\n${c.related.map((r) => `- ${r.sourceName}: ${r.title}`).join('\n')}` : ''}\n\n${REGLAS}`,
  },

  /* ---------- añadidos para grabar ---------- */
  {
    id: 'gancho', slash: '/gancho', name: 'Ganchos', grupo: 'guion',
    icon: 'hook', color: 'rojo',
    desc: 'Cinco aperturas distintas para los primeros 3 segundos.',
    build(c) {
      const items = (c.brief.hooks || []).map((h) => ({
        text: h.text, kind: h.tipo, seconds: speakSeconds(h.text),
      }));
      return { type: 'hooks', title: 'Primeros 3 segundos', items, meta: `${items.length} opciones` };
    },
    prompt: (c) => `/gancho\n\nEscribe 8 ganchos distintos para los primeros 3 segundos de un video vertical sobre este caso. Uno por línea, máximo 12 palabras, hablados, sin signos de exclamación. Varía el tipo: pregunta, cifra, cita, contradicción, nombre. No exageres lo que la nota no dice.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'guion', slash: '/guion', name: 'Guion 40 s', grupo: 'guion',
    icon: 'script', color: 'violeta',
    desc: 'Guion vertical con tiempos, listo para teleprónter.',
    build(c) {
      const beats = [];
      const hook = c.brief.hooks?.[0]?.text || `Esto es lo que pasó con ${c.quien || 'el caso'}.`;
      // Cada bloque se recorta a los segundos que anuncia su franja. Antes
      // el guion pedía 40 s y entregaba 51, incumpliendo casi todos los
      // tramos: mostrar un objetivo y no respetarlo no sirve de nada.
      beats.push({ t: '0-3s', label: 'Gancho', text: aSegundos(hook, OBJETIVOS['Gancho']) });
      beats.push({ t: '3-10s', label: 'Qué pasó', text: aSegundos(simplify(c.idea), OBJETIVOS['Qué pasó']) });
      c.puntos.slice(0, 2).forEach((p, i) => beats.push({
        t: `${10 + i * 9}-${19 + i * 9}s`, label: `Dato ${i + 1}`,
        text: aSegundos(simplify(p), OBJETIVOS[`Dato ${i + 1}`] || 9),
      }));
      // Si el gancho ya es una cita, no repitas esa misma frase como "La frase".
      const hookPlano = fold(hook).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
      const cita = (c.citas || []).find((q) => {
        const plano = fold(q.text).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (!plano) return false;
        const trozo = plano.slice(0, 48);
        return !hookPlano.includes(trozo) && !plano.includes(hookPlano.slice(0, 48));
      });
      if (cita) beats.push({ t: '28-34s', label: 'La frase', text: `Y textual dijo: "${aSegundos(cita.text, OBJETIVOS['La frase'] - 2)}".` });
      beats.push({
        t: '34-40s', label: 'Cierre',
        text: c.pendientes.length
          ? `Ojo: ${c.pendientes[0].label.toLowerCase()}. Lo leí en ${c.medio}. ¿Tú qué opinas?`
          : `Lo leí en ${c.medio}. ¿Tú qué opinas?`,
      });
      const total = beats.reduce((a, b) => a + speakSeconds(b.text), 0);
      return { type: 'script', title: 'Guion vertical', items: beats, meta: `${total} s leídos · ${beats.length} bloques` };
    },
    prompt: (c) => `/guion\n\nEscribe un guion de 40 segundos para TikTok e Instagram Reels sobre este caso, hablado en primera persona, español de Chile. Formato: marca de tiempo, qué digo, y entre corchetes qué se ve en pantalla. Bloques: gancho (0-3s), qué pasó, dos datos, la cita, cierre con pregunta. Marca con "⚠" cualquier frase que afirme algo no confirmado.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'contado', slash: '/contado', name: 'Guion contado', grupo: 'guion',
    icon: 'script', color: 'ambar',
    desc: 'Guion largo que cuenta la historia entera, con el trasfondo y sus fechas.',
    /*
     * El guion de 40 s sirve para una noticia suelta, pero no para contar
     * una historia, y una historia es lo que la gente se queda a escuchar.
     * Este dura unos dos minutos y tiene lo que al corto le falta: de dónde
     * viene el asunto, quién es cada uno, y qué sigue sin saberse.
     *
     * "Más completo" no es "más largo": cada línea del trasfondo es un
     * titular real con su fecha, sacado del expediente. Si no hay
     * expediente, ese bloque no existe en vez de rellenarse con palabras.
     */
    build(c) {
      const beats = [];
      const seg = (label, texto, extra = {}) => {
        const t = pulir(clean(texto || ''));
        if (t) beats.push({ label, text: pulir(aSegundos(t, objetivoDe(label))), ...extra });
      };

      const hook = c.brief.hooks?.[0]?.text || `Esto es lo que pasó con ${c.quien || 'el caso'}.`;
      seg('Gancho', hook);
      seg('Lo que pasó hoy', simplify(c.idea));

      // ── el trasfondo, que es lo que convierte una noticia en historia ──
      const exp = c.expediente;
      // Cuatro momentos como mucho: con más, el video deja de ser un video.
      const momentos = elegirMomentos(exp?.hitos || [], 4);
      if (momentos.length >= 2) {
        // El año lo marca el primer momento que se va a CONTAR, no el primero
        // del expediente: decía "esto viene de 2015" y luego empezaba en 2023.
        const primero = new Date(momentos[0].fecha).getUTCFullYear();
        const ultimo = new Date(momentos[momentos.length - 1].fecha).getUTCFullYear();
        seg('De dónde viene', primero < ultimo
          ? `Esto viene de ${primero}. Te lo ordeno.`
          : 'Esto no empezó hoy. Te lo ordeno.');
        for (const x of momentos) {
          // En pantalla, además de la fecha, de qué hilo es: en una empresa
          // "PERMISOS · 2017" y "SANCIONES · 2024" cuentan la historia solos,
          // que es justo lo que se ve cuando te miran sin sonido.
          const hilo = ETIQUETA_FACETA[x.faceta];
          beats.push({
            label: new Date(x.fecha).getUTCFullYear().toString(),
            text: pulir(aSegundos(`${mesAño(x.fecha)}: ${simplify(x.titulo)}`, 11)),
            pantalla: hilo ? `${hilo.toUpperCase()} · ${mesAño(x.fecha)}` : mesAño(x.fecha),
          });
        }
      }

      // ── quién es quién, que es lo que la gente pregunta en comentarios ──
      const reparto = otras(c, 3);
      if (reparto.length) {
        seg('Quién es quién', `En esto aparecen ${lista(reparto)}.`);
      }

      c.puntos.slice(0, 3).forEach((p, i) => seg(`Dato ${i + 1}`, simplify(p)));

      const hookPlano = fold(hook).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
      const cita = (c.citas || []).find((q) => {
        const plano = fold(q.text).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
        return plano && !hookPlano.includes(plano.slice(0, 48)) && !plano.includes(hookPlano.slice(0, 48));
      });
      if (cita) seg('La frase', `Y textual dijo: "${cita.text}".`);

      const dudas = c.pendientes.map((p) => enVozAlta(p.label)).filter(Boolean).slice(0, 2);
      if (dudas.length) seg('Lo que todavía no se sabe', dudas.join(' '));

      seg('Cierre', `Todo esto lo leí en ${c.medio}${exp ? ' y en los medios que te fui nombrando' : ''}. ¿Tú qué opinas?`);

      const total = beats.reduce((a, b) => a + speakSeconds(b.text), 0);
      const conFecha = beats.filter((b) => /^\d{4}$/.test(b.label)).length;
      return {
        type: 'script', title: 'Guion contado', items: beats,
        meta: `${total} s leídos · ${beats.length} bloques${conFecha ? ` · ${conFecha} momentos con fecha` : ' · sin trasfondo todavía'}`,
      };
    },
    prompt: (c) => `/contado\n\nEscribe un guion de dos minutos para TikTok e Instagram, hablado en primera persona, español de Chile. No es un resumen: es una historia contada. Estructura: gancho, lo que pasó hoy, de dónde viene esto (usa las fechas del trasfondo, en orden), quién es quién, los datos, la cita textual, lo que todavía no se sabe, y cierre con pregunta. Cada afirmación tiene que poder respaldarse con las fuentes de abajo. Marca con "⚠" cualquier frase que afirme algo no confirmado.\n\n${fuenteBlock(c)}${trasfondoBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'caption', slash: '/caption', name: 'Caption y hashtags', grupo: 'guion',
    icon: 'tag', color: 'cian',
    desc: 'Texto de publicación para Instagram y TikTok, con etiquetas.',
    build(c) {
      const base = truncate(c.idea, 170);
      const cierre = c.pendientes.length ? '\n\nTodavía no está confirmado todo. Te cuento qué sí y qué no.' : '';
      const tags = hashtagsFor(c);
      return {
        type: 'caption', title: 'Para publicar',
        items: [
          { label: 'Instagram', text: `${base}${cierre}\n\nFuente: ${c.medio}\n\n${tags.join(' ')}`, limit: 2200 },
          { label: 'TikTok', text: `${truncate(c.idea, 120)} ${tags.slice(0, 5).join(' ')}`, limit: 2200 },
          { label: 'Crédito', text: `Información de ${c.medio}. Link en la bio.`, limit: 150 },
        ],
        meta: `${tags.length} etiquetas`,
      };
    },
    prompt: (c) => `/caption\n\nEscribe el texto de publicación para Instagram (hasta 300 caracteres) y para TikTok (hasta 150), más 12 hashtags en español de Chile mezclando amplios y de nicho. Incluye el crédito al medio. Nada de clickbait que la nota no respalde.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'angulos', slash: '/angulos', name: 'Ángulos', grupo: 'guion',
    icon: 'compass', color: 'indigo',
    desc: 'Distintas formas de contar el mismo caso, para no repetir formato.',
    build(c) {
      const quien = c.quien || 'la protagonista';
      const items = [
        { head: 'Reacción', text: `Tu cara mientras lo lees. Lees el titular en voz alta y reaccionas en tiempo real.` },
        { head: 'Contexto', text: `Lo que nadie está contando: de dónde viene este conflicto y qué pasó antes.` },
        { head: 'Explicativo', text: `Te explico en 30 segundos qué significa esto para ${quien}.` },
        { head: 'Duda razonable', text: c.pendientes.length ? `Por qué yo todavía no me creo esto: ${c.pendientes[0].label.toLowerCase()}.` : `Lo que falta por saber de este caso.` },
        { head: 'Comparación', text: `Esto ya pasó antes. Te muestro con qué se parece.` },
        { head: 'Encuesta', text: `¿Le crees o no le crees? Dale play y decide tú.` },
      ];
      return { type: 'list', title: 'Seis maneras de contarlo', items, meta: `${items.length} ángulos` };
    },
    prompt: (c) => `/angulos\n\nDame 8 ángulos distintos para contar este mismo caso en video corto, sin repetir formato. Para cada uno: nombre del ángulo, la primera frase, y a qué tipo de público le habla. Marca cuál recomiendas y por qué.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'bruto', slash: '/bruto', name: 'Qué grabar', grupo: 'produccion',
    icon: 'camera', color: 'verde',
    desc: 'Lista de planos y apoyos visuales para el montaje.',
    build(c) {
      const shots = [
        { n: 1, shot: 'Primer plano, hablando a cámara', note: 'El gancho. Mírala fijo, sin parpadear mucho.' },
        { n: 2, shot: 'Captura del titular', note: `Pantallazo de la nota de ${c.medio}, con el logo visible. Da credibilidad.` },
      ];
      if (c.item.image) shots.push({ n: shots.length + 1, shot: 'Foto de la nota', note: c.item.imageCaption || 'Imagen publicada por el medio. Acredítala en pantalla.', image: c.item.image });
      if (c.citas[0]) shots.push({ n: shots.length + 1, shot: 'Texto en pantalla con la cita', note: `"${truncate(c.citas[0].text, 90)}"` });
      if (c.cifras.length) shots.push({ n: shots.length + 1, shot: 'Cifra grande en pantalla', note: c.cifras.map((f) => f.raw).join(' · ') });
      if (c.pendientes.length) shots.push({ n: shots.length + 1, shot: 'Aviso "sin confirmar"', note: 'Rótulo de esquina mientras hablas de la parte dudosa.' });
      shots.push({ n: shots.length + 1, shot: 'Plano de cierre', note: 'La pregunta al público. Deja un segundo de silencio al final.' });
      return { type: 'shots', title: 'Plan de grabación', items: shots, meta: `${shots.length} planos` };
    },
    prompt: (c) => `/bruto\n\nArma la lista de planos para este video: qué grabo yo a cámara, qué pongo de apoyo visual, qué texto va en pantalla y en qué segundo. Considera que me estoy maquillando mientras hablo, así que los planos de apoyo tapan los cortes.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'verificar', slash: '/verificar', name: 'Verificar', grupo: 'verificacion',
    icon: 'check', color: 'azul',
    desc: 'La lista de la Guía aplicada a este caso, paso por paso.',
    build(c) {
      const items = [
        { label: 'Busca quién lo dijo primero', done: !!c.cluster, detail: c.cluster ? `El primero del grupo fue ${c.cluster.firstBy}, ${relativeLabel(c.cluster.firstSeen)}.` : `Solo tienes ${c.medio}. Busca si alguien lo publicó antes.` },
        { label: 'Revisa si el aludido respondió', done: c.senales.some((s) => s.id === 'respuestaAludido'), detail: c.quien ? `Abre el Instagram de ${c.quien} antes de grabar.` : 'Busca la cuenta de la persona aludida.' },
        { label: 'Búscalo en BioBio o La Cuarta', done: !!c.cluster?.groups?.some((g) => /bío bío|copesa/i.test(g.groupName)), detail: 'Son las dos primeras opciones de la Guía para confirmar un cahuín.' },
        { label: 'Cuenta fuentes independientes, no sitios', done: (c.cluster?.independentGroups || 1) >= 2, detail: c.cluster?.note || 'Un solo medio: todavía es una sola fuente.' },
        { label: 'Desconfía de imágenes y audios', done: !c.senales.some((s) => s.id === 'mediaSospechosa'), detail: 'Puede ser montaje o inteligencia artificial. Pide el original.' },
        { label: 'No difundas material sensible', done: !c.sensibles.length, detail: c.sensibles.length ? c.sensibles.map((s) => `${s.label}: ${s.rule}`).join(' ') : 'No se detectó material sensible en esta nota.' },
      ];
      const listos = items.filter((i) => i.done).length;
      return { type: 'checklist', title: 'Antes de creer o compartir', items, meta: `${listos} de ${items.length} cumplidos` };
    },
    prompt: (c) => `/verificar\n\nAplica esta lista a la nota y dime en cuáles falla: 1) quién lo dijo primero, 2) si el aludido respondió, 3) si está en un medio de confianza alta, 4) cuántas fuentes verdaderamente independientes hay, 5) si la prueba es una imagen o audio que podría ser falso, 6) si hay material que no debería difundirse. Termina con un veredicto de una línea: lo grabo, lo grabo con reservas, o no lo grabo.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'riesgo', slash: '/riesgo', name: 'Riesgo', grupo: 'verificacion',
    icon: 'shield', color: 'rojo',
    desc: 'Qué puede salirte caro de este caso, legal y reputacionalmente.',
    build(c) {
      const items = [];
      for (const s of c.sensibles) items.push({ level: 'alto', head: s.label, text: s.rule });
      if (c.veredicto === 'no-verificable' || c.veredicto === 'sin-confirmar') {
        items.push({ level: 'alto', head: 'Afirmar lo no confirmado', text: 'Di "según tal medio" o "estaría", nunca lo des por hecho. Es la diferencia entre comentar y acusar.' });
      }
      if (/querella|demanda|injuria|calumnia/i.test(`${c.titulo} ${c.idea}`)) {
        items.push({ level: 'alto', head: 'Hay acciones legales de por medio', text: 'En un caso donde ya alguien se querelló, repetir la acusación te expone igual que al que la dijo primero.' });
      }
      if (c.quien) items.push({ level: 'medio', head: 'Persona identificable', text: `Estás nombrando a ${c.quien}. Que todo lo que digas esté en la nota y puedas mostrarlo.` });
      if (!items.length) items.push({ level: 'bajo', head: 'Sin alertas detectadas', text: 'No se detectó material sensible ni lenguaje sin confirmar. Igual nombra la fuente.' });
      items.push({ level: 'info', head: 'Siempre', text: 'Nombra el medio en el video y en el caption. Es tu respaldo y es lo correcto.' });
      return { type: 'risk', title: 'Qué cuidar', items, meta: items.filter((i) => i.level === 'alto').length ? `${items.filter((i) => i.level === 'alto').length} alerta(s) alta(s)` : 'sin alertas altas' };
    },
    prompt: (c) => `/riesgo\n\nRevisa este caso como si fueras mi abogada y además mi community manager. Dime: qué frases no debería decir tal cual, cómo reformularlas para que sean seguras, qué material no debería mostrar, y qué comentario negativo me van a hacer. Sé concreta.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
  {
    id: 'preguntas', slash: '/preguntas', name: 'Para el público', grupo: 'produccion',
    icon: 'chat', color: 'amarillo',
    desc: 'Preguntas de cierre que generan comentarios de verdad.',
    build(c) {
      const quien = c.quien || 'ella';
      const items = [
        { text: `¿Le crees a ${quien} o no?`, why: 'Binaria: la gente responde sin pensarlo.' },
        { text: `¿Tú qué habrías hecho en su lugar?`, why: 'Invita a contar una historia propia.' },
        { text: `¿Esto es noticia o es puro show?`, why: 'Divide opiniones, y eso mueve el algoritmo.' },
        { text: `¿Seguimos este caso mañana?`, why: 'Te compromete a una segunda parte y te asegura retorno.' },
        { text: c.pendientes.length ? `¿Esperamos la confirmación o ya está claro?` : `¿Te sorprendió o lo veías venir?`, why: 'Honesta con lo que todavía no se sabe.' },
      ];
      return { type: 'list', title: 'Cierres que generan comentarios', items: items.map((i) => ({ head: i.text, text: i.why })), meta: `${items.length} opciones` };
    },
    prompt: (c) => `/preguntas\n\nDame 8 preguntas de cierre para este video que de verdad generen comentarios, no las típicas de "¿qué opinas?". Para cada una, explica en media línea por qué funciona. Español de Chile.\n\n${fuenteBlock(c)}\n\n${REGLAS}`,
  },
];

export const GRUPOS = {
  estudio:      { label: 'Entender el caso', hint: 'Los siete códigos del video, aplicados a la noticia.' },
  guion:        { label: 'Escribir el video', hint: 'De la ficha al texto que vas a decir.' },
  produccion:   { label: 'Grabar y publicar', hint: 'Planos, cierre y texto de publicación.' },
  verificacion: { label: 'Antes de publicar', hint: 'La parte que te evita el problema.' },
};

export const CODE_BY_ID = Object.fromEntries(CODES.map((c) => [c.id, c]));
export const CODE_BY_SLASH = Object.fromEntries(CODES.map((c) => [c.slash, c]));

/* ── apoyo de contenido ────────────────────────────────────────── */

/** Acorta y suaviza una frase de prensa para que suene hablada. */
/**
 * Cuánto debería durar cada tramo de un vertical de 40 s.
 *
 * Vive aquí, junto al generador que la respeta, y la importa el estudio para
 * mostrarla. Antes había una copia en cada sitio y no coincidían: la vista
 * pedía 8 s donde el generador recortaba a 7.
 */
export const OBJETIVOS = {
  'Gancho': 3,
  'Qué pasó': 8,
  'Dato 1': 9,
  'Dato 2': 9,
  'La frase': 6,
  'Cierre': 6,
  // El guion contado respira: los bloques son más largos a propósito.
  'Lo que pasó hoy': 12,
  'De dónde viene': 10,
  'Quién es quién': 12,
  'Dato 3': 9,
  'Lo que todavía no se sabe': 9,
};
export const objetivoDe = (label) => OBJETIVOS[label] || 8;

function simplify(s = '') {
  return clean(String(s)
    .replace(/^(?:Cabe (?:destacar|señalar|mencionar) que|Es (?:importante|necesario) (?:destacar|señalar) que|En (?:este|ese) sentido,|Por su parte,|Asimismo,|No obstante,|Sin embargo,)\s*/i, '')
    .replace(/\b(?:en el marco de|en el contexto de)\b/gi, 'por')
    .replace(/\b(?:realizó una|llevó a cabo una)\b/gi, 'hizo una')
    .replace(/\bse[ñn]al[óo] que\b/gi, 'dijo que')
    .replace(/\bmanifest[óo] que\b/gi, 'dijo que'));
}

function porQueImporta(c) {
  if (c.programas.length) return `Toca a ${c.programas[0].name}, que ya tiene público propio.`;
  if (c.canales.length) return `Involucra a ${c.canales[0].name}: hay canal de por medio.`;
  if (/querella|demanda|fallo|multa/i.test(`${c.titulo} ${c.idea}`)) return 'Pasó de pelea de redes a causa judicial.';
  if (c.cluster && c.cluster.size > 2) return `Ya lo tienen ${c.cluster.size} medios: está escalando.`;
  return 'Es reciente y todavía nadie lo ha comentado en video.';
}

function hashtagsFor(c) {
  const base = ['#faranduilachilena', '#chile', '#noticiaschile'];
  const out = new Set(['#farandulachilena', '#chile', '#noticiaschile', '#cahuin']);
  if (c.quien) out.add('#' + c.quien.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z]/g, '').toLowerCase());
  for (const p of c.programas) out.add('#' + p.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase());
  for (const x of c.canales) out.add('#' + x.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase());
  for (const t of (c.brief.entities?.tags || [])) out.add(t.toLowerCase());
  const area = { famosos: '#famososchile', realities: '#realitychile', tv: '#tvchilena', musica: '#musicachilena', judicial: '#casojudicial', actualidad: '#actualidadchile', internacional: '#internacional' }[c.item.area];
  if (area) out.add(area);
  return [...out].slice(0, 12);
}


/** Reparte n elementos a lo largo de una lista, para no quedarse solo con el principio. */
function repartir(lista, n) {
  if (lista.length <= n) return lista;
  const paso = (lista.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => lista[Math.round(i * paso)]);
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "octubre de 2026". En un guion hablado, el día exacto sobra y estorba. */
function mesAño(iso) {
  const d = new Date(iso);
  return `${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

/** "A, B y C", que es como se dice en voz alta. */
function lista(xs) {
  if (xs.length <= 1) return xs[0] || '';
  return `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;
}

/** El trasfondo, para que el modelo no invente las fechas. */
function trasfondoBlock(c) {
  const e = c.expediente;
  if (!e?.hitos?.length) return '';
  return `\n\nTRASFONDO (titulares reales, no los cambies de fecha):\n${
    e.hitos.map((x) => `- ${x.fecha.slice(0, 10)} — ${x.titulo} (${x.medio || 's/m'})`).join('\n')}`;
}


/**
 * Traduce un aviso del Radar a algo que se pueda decir en voz alta.
 *
 * Los pendientes están escritos para ella mientras prepara el video: "Usa
 * 'habría', 'trascendió' o 'aseguran'" es una instrucción de redacción. El
 * guion los leía tal cual, así que el bloque de cierre terminaba diciéndole
 * a la cámara que usara la palabra "habría", que no significa nada para
 * quien mira. Aquí cada aviso se convierte en la duda real que hay detrás.
 *
 * Lo que no está en la lista se descarta: antes que decir una frase rara,
 * mejor que el bloque no exista.
 */
function enVozAlta(label = '') {
  const l = fold(label);
  if (l.includes('respuesta del aludido')) return 'Todavía no hay respuesta de la otra parte.';
  if (l.includes('habria') || l.includes('trascendio')) return 'Ojo: esto está como versión, no como hecho confirmado.';
  if (l.includes('rebota a otro medio')) return 'Por ahora lo sostiene un solo medio.';
  if (l.includes('no comprobables') || l.includes('tuvo acceso')) return 'Las cifras no son oficiales.';
  if (l.includes('imagen o audio')) return 'La prueba es una imagen o un audio, y eso se puede manipular.';
  if (l.includes('fuente anonima') || l.includes('anonim')) return 'La fuente es anónima.';
  return null;
}


/**
 * Deja una frase lista para leer en voz alta.
 *
 * Los titulares y los extractos vienen con comillas a medio cerrar, porque
 * al recortar una cita a los segundos que caben se queda la de abrir y se
 * pierde la de cerrar. Leído está bien, pero en el teleprónter se ve una
 * comilla suelta y una frase que empieza en minúscula a mitad de oración.
 * También se arregla el "?." que sale de pegarle un punto a un titular que
 * ya era pregunta.
 */
function pulir(t = '') {
  let x = String(t).trim();
  if (!x) return '';
  // Comillas descompensadas: si hay un número impar, sobra una.
  const rectas = (x.match(/"/g) || []).length;
  if (rectas % 2) x = x.replace(/"/g, '');
  for (const [abre, cierra] of [['“', '”'], ['«', '»']]) {
    const a = (x.match(new RegExp(abre, 'g')) || []).length;
    const c = (x.match(new RegExp(cierra, 'g')) || []).length;
    if (a !== c) x = x.split(abre).join('').split(cierra).join('');
  }
  x = x.replace(/^[\s"“”«»,;:.\-–—]+/, '').trim();
  if (!x) return '';
  // Un punto detrás de otro signo no se lee: se queda el primero.
  x = x.replace(/([?!…])\s*\.+$/, '$1').replace(/\.{2,}$/, '…');
  if (!/[.?!…:]$/.test(x)) x += '.';
  return x.charAt(0).toUpperCase() + x.slice(1);
}


/** Nombre corto de cada hilo, para el texto en pantalla. */
const ETIQUETA_FACETA = {
  llegada: 'Desde cuándo',
  permisos: 'Permisos',
  sanciones: 'Sanciones',
  responsabilidad: 'Quién respondió',
};


/** El orden en que se cuenta la historia de una empresa o un organismo. */
const ORDEN_FACETAS = ['llegada', 'permisos', 'sanciones', 'responsabilidad'];

/**
 * Los cuatro momentos que se van a contar.
 *
 * Repartiéndolos solo por fecha salían dos de "desde cuándo" y ninguno de
 * "permisos", que es el hilo que más explica: sin el permiso de 2017 y el
 * rechazo de 2022, la multa de 2025 parece que salió de la nada. Cuando el
 * expediente viene por hilos, se toma uno de cada uno y se cuentan en el
 * orden en que se entienden: desde cuándo, quién lo autorizó, qué
 * sanciones hubo y quién respondió.
 */
function elegirMomentos(hitos, n) {
  const porFaceta = new Map();
  for (const h of hitos) if (h.faceta) {
    const l = porFaceta.get(h.faceta) || [];
    l.push(h);
    porFaceta.set(h.faceta, l);
  }
  if (porFaceta.size < 2) return repartir(hitos, n);

  const elegidos = [];
  for (const f of ORDEN_FACETAS) {
    const l = porFaceta.get(f);
    if (!l?.length) continue;
    // De cada hilo, el que más medios cubrieron.
    elegidos.push([...l].sort((a, z) => z.cobertura - a.cobertura)[0]);
  }
  // El último siempre es lo más reciente, aunque no tenga hilo: es el
  // momento en el que estamos y con el que enlaza "lo que pasó hoy".
  const ultimo = hitos[hitos.length - 1];
  if (ultimo && !elegidos.includes(ultimo)) elegidos.push(ultimo);

  return elegidos
    .sort((a, z) => Date.parse(a.fecha) - Date.parse(z.fecha))
    .slice(-n);
}
