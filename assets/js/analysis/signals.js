/**
 * signals.js — implementación literal de la tabla "Señales dentro de una nota"
 * de la Guía de medios, más los avisos de la sección "Antes de creer o compartir".
 *
 * Cada señal devuelve: id, tipo (buena|alerta|roja), etiqueta, qué indica, y
 * las frases exactas de la nota que la dispararon, para que puedas verificar
 * tú misma en vez de creerle al detector.
 */
import { clean, fold, sentences, truncate } from './text.js';

/* ───────────────────────── Catálogo de señales ───────────────────────── */

export const SIGNAL_DEFS = {
  citaDirecta: {
    id: 'citaDirecta', tipo: 'buena', peso: +2,
    label: 'Cita a la persona afectada',
    means: 'Buena: se puede comprobar. Hay una declaración textual atribuible.',
  },
  respaldo: {
    id: 'respaldo', tipo: 'buena', peso: +2,
    label: 'Muestra documento, fallo o video',
    means: 'Buena: hay respaldo material que puedes pedir o mostrar.',
  },
  respuestaAludido: {
    id: 'respuestaAludido', tipo: 'buena', peso: +1,
    label: 'El aludido respondió en sus redes',
    means: 'Buena: hay una contraparte, no es un relato de un solo lado.',
  },
  condicional: {
    id: 'condicional', tipo: 'alerta', peso: -2,
    label: 'Usa “habría”, “trascendió” o “aseguran”',
    means: 'Sin confirmar: el medio no se hace cargo del dato.',
  },
  fuentesCercanas: {
    id: 'fuentesCercanas', tipo: 'roja', peso: -3,
    label: 'Cita solo “fuentes cercanas”',
    means: 'No se puede comprobar: no hay a quién verificarle nada.',
  },
  titularSinNombre: {
    id: 'titularSinNombre', tipo: 'alerta', peso: -1,
    label: 'Titular que no nombra al protagonista',
    means: 'Gancho para clics: lee antes de creer.',
  },
  datoNoVerificable: {
    id: 'datoNoVerificable', tipo: 'alerta', peso: -2,
    label: 'Datos “a los que tuvo acceso”',
    means: 'No puedes comprobar la cifra. Típico en notas de rating.',
  },
  mediaSospechosa: {
    id: 'mediaSospechosa', tipo: 'alerta', peso: -1,
    label: 'Imagen o audio como prueba principal',
    means: 'Puede ser montaje o inteligencia artificial. Revisa el original.',
  },
  rebote: {
    id: 'rebote', tipo: 'alerta', peso: -1,
    label: 'Rebota a otro medio',
    means: 'Si varios sitios repiten la misma fuente, cuenta como una sola.',
  },
  publicidad: {
    id: 'publicidad', tipo: 'alerta', peso: -1,
    label: 'Contenido de auspiciador',
    means: 'La nota mezcla información con promoción.',
  },
};

/* ───────────────────────── Patrones ───────────────────────── */

const RX = {
  // "habría", "trascendió", "aseguran", y familia condicional del español.
  condicional: /\b(habr[íi]an?|ser[íi]an?|estar[íi]an?|tendr[íi]an?|podr[íi]an?|trascendi[óo]|trascendido|aseguran|asegurar[íi]an?|apuntan|apuntar[íi]an?|se rumorea|rumorean|al parecer|todo indica|no se descarta|se especula|especulan|versiones indican|se comenta)\b/gi,
  fuentesCercanas: /\b(fuentes? cercanas?|cercanos? (?:a|al|a la)|personas? cercanas?|entorno (?:de|del|de la)|fuentes? (?:no identificadas?|reservadas?|an[óo]nimas?)|allegados?(?: a| al)?|quienes? conocen)\b/gi,
  citaDirecta: /[«"“][^»"”]{25,}[»"”]|\b(declar[óo]|afirm[óo]|sostuvo|expres[óo]|relat[óo]|escribi[óo] en su (?:cuenta|historia|publicaci[óo]n)|public[óo] en su (?:instagram|tiktok|x|twitter|cuenta))\b/gi,
  respaldo: /\b(fallo|sentencia|resoluci[óo]n|querella|demanda|denuncia formal|multa|oficio|acta|contrato|certificado|parte policial|informe|expediente|documento|el video muestra|en el video se (?:ve|escucha)|registro audiovisual|c[áa]mara de seguridad)\b/gi,
  respuestaAludido: /\b(respondi[óo] (?:en|a trav[ée]s de)|desminti[óo]|neg[óo] (?:los|las|el|la|tajantemente)|aclar[óo] (?:en|que)|sali[óo] al paso|se defendi[óo]|rompi[óo] el silencio)\b/gi,
  datoNoVerificable: /\b(a (?:los |las )?que tuvo acceso|seg[úu]n (?:datos|cifras|antecedentes) (?:a los que|obtenidos)|en exclusiva (?:conoci[óo]|supo)|pudo conocer este medio|supo este medio)\b/gi,
  mediaSospechosa: /\b(audio filtrado|video filtrado|captura(?:s)? de pantalla|pantallazo|imagen que circula|se viraliz[óo] (?:un|una) (?:audio|video|imagen)|c(?:i|í)rcula en redes)\b/gi,
  rebote: /\b(seg[úu]n (?:consign[óo]|public[óo]|inform[óo]|report[óo])|consign[óo] (?:el|la|lo)|de acuerdo (?:a|con) (?:lo (?:publicado|informado)|el medio|la revista|el portal)|replic[óo] (?:el|la)|recogi[óo] (?:el|la)|cit[óo] (?:a|el|la))\b/gi,
  publicidad: /\b(contenido patrocinado|en alianza con|presentado por|branded content|publirreportaje|auspiciad[oa]r?(?:es)? (?:de|del)|#?ad\b|#publicidad)\b/gi,
};

/* Palabras que, en un titular, suelen reemplazar al nombre del protagonista. */
const ANONIMOS = /\b(una? (?:conocid[oa]|famos[oa]|ex ?chica|ex ?participante|animador[a]?|actriz|actor|modelo|rostro|influencer|cantante|periodista)|este (?:rostro|famoso)|esta (?:famosa|figura)|querid[oa] (?:animador[a]?|actriz|actor|rostro)|ex de|la pareja de|el novio de|la novia de|figura de(?:l| la)? (?:tv|televisi[óo]n|farándula))\b/i;

/* Detecta nombres propios: dos o más palabras capitalizadas seguidas. */
const RX_NOMBRE = /\b([A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}(?:\s+(?:de|del|la|los|las|da|di|van|von)\s+)?(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,})+)\b/g;

/* Temas sensibles del apartado "No difundas…" de la Guía. */
export const SENSITIVE_DEFS = {
  intimo: {
    id: 'intimo', label: 'Material íntimo',
    rule: 'No difundas videos ni imágenes íntimas. Ni para comentarlas.',
    rx: /\b(video[s]? [íi]ntimo[s]?|pack(?:s)?\b|desnud[oa]s?|nudes|sextorsi[óo]n|material [íi]ntimo|filtraci[óo]n de fotos [íi]ntimas|onlyfans filtrad)/i,
  },
  menores: {
    id: 'menores', label: 'Menores de edad',
    rule: 'No entregues datos de menores: ni nombre, ni colegio, ni imagen.',
    rx: /\b(menor(?:es)? de edad|ni[ñn][oa]s?\b|adolescente|hij[oa] (?:menor|de \d{1,2} a[ñn]os)|de \d{1,2} a[ñn]os|colegio|escolar|liceo)\b/i,
  },
  salud: {
    id: 'salud', label: 'Salud y salud mental',
    rule: 'No publiques información de salud sin consentimiento de la persona.',
    // Palabras como "rehabilitación" o "diagnóstico" son demasiado comunes fuera
    // de la salud (se rehabilita un río, se diagnostica una falla), así que
    // aquí van solo en contextos que hablan de la salud de una persona.
    rx: /\b(c[áa]ncer|quimioterapia|internad[oa] en (?:la |una )?(?:cl[íi]nica|hospital)|cl[íi]nica psiqui[áa]trica|salud mental|depresi[óo]n|intento de suicidio|suicid|adicci[óo]n a|rehabilitaci[óo]n por (?:drogas|alcohol|adicci)|centro de rehabilitaci[óo]n|vih\b|enfermedad (?:grave|terminal)|estado de salud|diagn[óo]stico m[ée]dico|tratamiento m[ée]dico|operaci[óo]n de urgencia|riesgo vital)\b/i,
  },
  judicialAbierto: {
    id: 'judicialAbierto', label: 'Causa judicial en curso',
    rule: 'Mientras no haya fallo, di “acusado” o “formalizado”, nunca “culpable”.',
    rx: /\b(formalizad[oa]|imputad[oa]|investigaci[óo]n (?:en curso|desformalizada)|fiscal[íi]a investiga|querella|en calidad de imputad|presunt[oa])\b/i,
  },
  violencia: {
    id: 'violencia', label: 'Violencia de género o abuso',
    rule: 'Nombra a la víctima solo si ella se hizo pública. Evita el morbo y el detalle gráfico.',
    rx: /\b(violencia (?:intrafamiliar|de g[ée]nero)|abuso sexual|violaci[óo]n|acoso sexual|femicidio|agresi[óo]n sexual|v[íi]ctima de)\b/i,
  },
};

/* ───────────────────────── Motor ───────────────────────── */

function evidenceFor(text, rx, max = 3) {
  const found = [];
  const seen = new Set();
  const re = new RegExp(rx.source, rx.flags.includes('g') ? rx.flags : rx.flags + 'g');
  const sents = sentences(text);
  for (const s of sents) {
    re.lastIndex = 0;
    const m = re.exec(s);
    if (!m) continue;
    const key = fold(m[0]);
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ match: clean(m[0]), quote: truncate(s, 200) });
    if (found.length >= max) break;
  }
  return found;
}

/**
 * Analiza una nota y devuelve sus señales.
 * @param {{title?:string, summary?:string, body?:string, sourceId?:string}} item
 * @returns {{signals:Array, sensitive:Array, score:number, verdict:string}}
 */
export function analyzeSignals(item = {}) {
  const title = clean(item.title || '');
  const bodyText = clean([item.summary, item.body].filter(Boolean).join('\n'));
  const full = `${title}\n${bodyText}`;
  const signals = [];

  for (const key of ['condicional', 'fuentesCercanas', 'citaDirecta', 'respaldo', 'respuestaAludido', 'datoNoVerificable', 'mediaSospechosa', 'rebote', 'publicidad']) {
    const ev = evidenceFor(full, RX[key]);
    if (ev.length) signals.push({ ...SIGNAL_DEFS[key], evidence: ev, count: ev.length });
  }

  // "Cita solo fuentes cercanas": la señal roja aplica cuando NO hay cita directa
  // ni respaldo documental que la compense. Si los hay, baja a alerta.
  const fc = signals.find((s) => s.id === 'fuentesCercanas');
  if (fc) {
    const compensada = signals.some((s) => s.id === 'citaDirecta' || s.id === 'respaldo');
    if (compensada) { fc.tipo = 'alerta'; fc.peso = -1; fc.means = 'Hay fuentes sin identificar, pero la nota además cita o muestra respaldo.'; }
  }

  // Titular que no nombra al protagonista.
  if (title) {
    RX_NOMBRE.lastIndex = 0;
    const tieneNombre = RX_NOMBRE.test(title);
    const usaAnonimo = ANONIMOS.test(title);
    if (!tieneNombre && usaAnonimo) {
      signals.push({ ...SIGNAL_DEFS.titularSinNombre, evidence: [{ match: title.match(ANONIMOS)[0], quote: title }], count: 1 });
    }
  }

  // Temas sensibles.
  const sensitive = [];
  for (const def of Object.values(SENSITIVE_DEFS)) {
    if (def.rx.test(full)) {
      const m = full.match(def.rx);
      sensitive.push({ id: def.id, label: def.label, rule: def.rule, match: m ? clean(m[0]) : '' });
    }
  }

  const score = signals.reduce((a, s) => a + s.peso * Math.min(s.count, 2), 0);
  return { signals, sensitive, score, verdict: verdictFor(score, signals) };
}

function verdictFor(score, signals) {
  const hasRoja = signals.some((s) => s.tipo === 'roja');
  if (hasRoja && score <= -2) return 'no-verificable';
  if (score >= 3) return 'comprobable';
  if (score >= 1) return 'parcial';
  if (score <= -3) return 'sin-confirmar';
  return 'neutro';
}

export const VERDICTS = {
  'comprobable':    { label: 'Comprobable',     tone: 'ok',   hint: 'Cita y respaldo a la vista. Igual nombra la fuente al grabar.' },
  'parcial':        { label: 'Parcialmente comprobable', tone: 'ok', hint: 'Hay algo verificable, pero no todo. Di qué parte está confirmada.' },
  'neutro':         { label: 'Sin señales claras', tone: 'mid', hint: 'La nota no da pistas fuertes en ningún sentido. Busca una segunda fuente.' },
  'sin-confirmar':  { label: 'Sin confirmar',    tone: 'warn', hint: 'Lenguaje condicional. Trátalo como aviso, no como hecho.' },
  'no-verificable': { label: 'No verificable',   tone: 'bad',  hint: 'Solo fuentes sin identificar. No lo afirmes en cámara.' },
};
