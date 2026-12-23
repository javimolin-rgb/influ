/**
 * extract.js — de una nota a una ficha para grabar.
 * Saca idea central, puntos clave, qué falta confirmar y el gancho.
 *
 * El resumen es extractivo: elige y ordena frases que el medio ya escribió,
 * nunca inventa texto. Si una frase aparece en la ficha, está en la nota.
 */
import { clean, sentences, tokens, tokenSet, jaccard, containment, truncate, upperFirst, wordCount, speakSeconds, titleCore } from './text.js';
import { analyzeSignals, VERDICTS } from './signals.js';
import { extractDates, primaryDate } from './dates.js';
import { extractEntities, extractQuotes } from './entities.js';

/* Frases de relleno que la prensa pone al final y no aportan al contenido. */
const RUIDO = /^(?:(?:tambi[ée]n )?(?:puedes )?lee(?:r)? (?:tambi[ée]n|m[áa]s)|ver resumen|resumen|lee tambi[ée]n|te puede interesar|revisa (?:ac[áa]|aqu[íi])|mira (?:ac[áa]|aqu[íi])|s[íi]guenos|suscr[íi]bete|descarga la app|compartir|comentarios?|publicidad|foto[s]?:|imagen:|cr[ée]ditos?:|fuente:|etiquetas?:|tags?:|\(.*\)$)/i;

/* Bloques de "notas relacionadas": el medio pega titular + fecha al final del
   cuerpo. Se reconocen porque terminan en un día y mes sin punto final. */
const RELACIONADA = /(?:lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|domingo)\s+\d{1,2}\s+(?:de\s+)?(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/i;

const esRuido = (s) => {
  const t = s.trim();
  if (RUIDO.test(t)) return true;
  if (wordCount(t) < 4) return true;
  if (/^[\W\d]+$/.test(t)) return true;
  // Titular de nota relacionada: lleva la fecha pegada y no cierra con punto.
  if (RELACIONADA.test(t) && !/[.!?]\s*$/.test(t)) return true;
  if (/\|\s*(?:BioBioChile|La Cuarta|P[áa]gina 7|Meganoticias|24 Horas)\s*$/i.test(t)) return true;
  if (/(?:tambi[ée]n puedes leer|lee tambi[ée]n|te puede interesar|ver resumen)/i.test(t)) return true;
  return false;
};

/** Frecuencia de términos normalizada: el "centroide" del documento. */
function centroid(sents) {
  const df = new Map();
  for (const s of sents) for (const t of new Set(tokens(s))) df.set(t, (df.get(t) || 0) + 1);
  const tf = new Map();
  for (const s of sents) for (const t of tokens(s)) tf.set(t, (tf.get(t) || 0) + 1);
  const n = sents.length || 1;
  const w = new Map();
  for (const [t, f] of tf) {
    const idf = Math.log(1 + n / (1 + (df.get(t) || 0)));
    w.set(t, f * (0.5 + idf));
  }
  const max = Math.max(1, ...w.values());
  for (const [t, v] of w) w.set(t, v / max);
  return w;
}

/**
 * Resumen extractivo con MMR: puntúa por centroide + cercanía al titular +
 * posición, y penaliza lo que ya se parece a lo elegido, para no repetir.
 */
function rank(sents, { title = '', want = 5, lambda = 0.72 } = {}) {
  if (!sents.length) return [];
  const w = centroid(sents);
  const titleSet = tokenSet(title);

  const scored = sents.map((s, i) => {
    const tk = tokens(s);
    const dense = tk.length ? tk.reduce((a, t) => a + (w.get(t) || 0), 0) / Math.sqrt(tk.length) : 0;
    const titleSim = jaccard(tokenSet(s), titleSet);
    const pos = 1 / (1 + i * 0.28);                       // la entradilla pesa más
    const lenPenalty = wordCount(s) > 48 ? 0.75 : wordCount(s) < 7 ? 0.6 : 1;
    const hasFact = /\d|[«"“]/.test(s) ? 1.12 : 1;         // cifras y citas suman
    return { text: clean(s), i, base: (dense * 0.52 + titleSim * 0.26 + pos * 0.22) * lenPenalty * hasFact };
  });

  const picked = [];
  const pool = [...scored].sort((a, b) => b.base - a.base);
  while (picked.length < want && pool.length) {
    let best = null, bestVal = -Infinity;
    for (const c of pool) {
      const red = picked.length ? Math.max(...picked.map((p) => jaccard(tokenSet(c.text), tokenSet(p.text)))) : 0;
      const val = lambda * c.base - (1 - lambda) * red * 2;
      if (val > bestVal) { bestVal = val; best = c; }
    }
    if (!best || bestVal < 0.04) break;
    picked.push(best);
    pool.splice(pool.indexOf(best), 1);
  }
  return picked.sort((a, b) => a.i - b.i);
}

/**
 * Construye la ficha completa de una nota.
 * @param {object} item nota normalizada
 * @param {object} source ficha del medio en data/sources.json
 */
export function buildBrief(item = {}, source = {}) {
  const title = clean(item.title || '');
  const summary = clean(item.summary || '');
  const body = clean(item.body || '');
  const full = [summary, body].filter(Boolean).join('\n');

  const sents = sentences(full).filter((s) => !esRuido(s));
  const entities = extractEntities({ title, summary, body });
  const signals = analyzeSignals({ title, summary, body, sourceId: source.id });
  const dates = extractDates(`${title}\n${full}`, item.published || Date.now());
  const quotes = extractQuotes(full);

  /* ── Idea central ───────────────────────────────────────────────
     La entradilla real si existe y aporta; si no, la frase mejor
     puntuada; si no hay cuerpo, el titular limpio. */
  const ranked = rank(sents, { title, want: 6 });
  const lead = sents.find((s) => wordCount(s) >= 9 && wordCount(s) <= 55 && jaccard(tokenSet(s), tokenSet(title)) > 0.08);
  const central = clean(lead || ranked[0]?.text || summary || titleCore(title));

  /* ── Puntos clave ──────────────────────────────────────────────
     Se excluye la frase usada como idea central para no repetirla. */
  const centralSet = tokenSet(central);
  const keyPoints = [];
  for (const r of ranked) {
    // Fuera la chatarra de la página. Al leer el HTML se cuelan la firma y
    // los botones, y acababan dentro de un "Dato" del guion: «Nacional
    // "Chile necesita soluciones": Ministro Mas se reúne… Por Javiera
    // Rodríguez Compartir ¿Qué pasó?». Eso no es un dato, y además lee en
    // voz alta el nombre de la periodista que firma.
    if (CHATARRA_WEB.test(r.text)) continue;
    const set = tokenSet(r.text);
    // Fuera si repite la idea central, aunque sea un recorte de ella…
    if (jaccard(set, centralSet) >= 0.5 || containment(set, centralSet) >= 0.72) continue;
    // …y fuera si repite un punto ya elegido.
    if (keyPoints.some((k) => containment(set, tokenSet(k.text)) >= 0.72)) continue;
    keyPoints.push({ text: r.text, seconds: speakSeconds(r.text) });
    if (keyPoints.length >= 5) break;
  }

  /* ── Qué falta confirmar ───────────────────────────────────────
     Sale de las señales de alerta y de las reglas de la Guía. */
  const pendientes = [];
  for (const s of signals.signals) {
    if (s.tipo === 'buena') continue;
    pendientes.push({ label: s.label, why: s.means, quote: s.evidence?.[0]?.quote || '' });
  }
  if (!signals.signals.some((s) => s.id === 'respuestaAludido')) {
    pendientes.push({ label: 'Falta la respuesta del aludido', why: 'Revisa si la persona contestó en sus redes antes de darlo por cerrado.', quote: '' });
  }
  if (source.trust === 'baja') {
    pendientes.push({ label: `${source.name} es fuente de aviso`, why: 'La Guía lo clasifica como confianza baja. No lo compartas sin otra fuente.', quote: '' });
  }
  if (source.id === 'elfiltrador' && /rating|puntos/i.test(full)) {
    pendientes.push({ label: 'Cifras de rating no comprobables', why: 'El Filtrador cita datos “a los que tuvo acceso”. No los presentes como oficiales.', quote: '' });
  }

  /* ── Ángulo y gancho ───────────────────────────────────────────── */
  const who = entities.protagonist?.name || entities.canales[0]?.name || entities.programas[0]?.name || null;
  const when = primaryDate(dates);
  const topFigure = entities.figures[0] || null;
  const topQuote = quotes.sort((a, b) => (a.length > 140 ? 1 : 0) - (b.length > 140 ? 1 : 0) || b.length - a.length)[0] || null;

  const hooks = buildHooks({ title, who, topQuote, topFigure, verdict: signals.verdict, source });

  return {
    central,
    centralSeconds: speakSeconds(central),
    keyPoints,
    pendientes: dedupeBy(pendientes, (p) => p.label).slice(0, 6),
    entities,
    quotes,
    dates,
    primaryDate: when,
    signals: signals.signals,
    sensitive: signals.sensitive,
    verdict: signals.verdict,
    verdictInfo: VERDICTS[signals.verdict],
    signalScore: signals.score,
    hooks,
    who,
    area: decidirArea(item.url, `${title} ${full}`, entities, title),
    readSeconds: speakSeconds(full),
    hasBody: body.length > 200,
  };
}

function dedupeBy(arr, key) {
  const seen = new Set();
  return arr.filter((x) => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Cinco aperturas posibles, construidas con material de la nota. */
function buildHooks({ title, who, topQuote, topFigure, verdict, source }) {
  const t = titleCore(title);
  const out = [];
  if (topQuote) out.push({ tipo: 'cita', text: `"${truncate(topQuote.text, 90)}"${topQuote.speaker ? ` — eso dijo ${topQuote.speaker}.` : '.'}` });
  if (who) out.push({ tipo: 'nombre', text: `${who}. Anota ese nombre, porque hoy no se habla de otra cosa.` });
  if (topFigure) out.push({ tipo: 'cifra', text: `${topFigure.raw}. Esa es la cifra, y te explico de dónde sale.` });
  if (verdict === 'sin-confirmar' || verdict === 'no-verificable') {
    out.push({ tipo: 'duda', text: `Ojo con esto, porque lo están dando por hecho y todavía no está confirmado.` });
  } else {
    out.push({ tipo: 'noticia', text: `Esto se confirmó recién y te lo cuento en un minuto.` });
  }
  out.push({ tipo: 'pregunta', text: `¿Supiste lo de ${who || truncate(t, 40)}? Porque pasó hace poco.` });
  out.push({ tipo: 'contexto', text: `Lo leí en ${source.name || 'la fuente'} y necesito que lo sepas.` });
  return dedupeBy(out, (h) => h.text).slice(0, 5);
}

/**
 * Área por la ruta de la URL. Es la señal más fiable: el propio medio ya
 * clasificó la nota al publicarla en /espectaculos/, /nacional/ o /tendencias/.
 */
export function areaFromUrl(url = '') {
  const p = String(url).toLowerCase();
  if (/\/(espectaculos|farandula|glamorama|entretencion|famosos|celebridades)\b/.test(p)) return 'famosos';
  if (/\/(redes-sociales|viral|tendencias|dopamina)\b/.test(p)) return 'famosos';
  if (/\/(reality|realities|gran-hermano|tierra-brava)\b/.test(p)) return 'realities';
  if (/\/(tv|television|rating|series-y-cine|cine|teleseries)\b/.test(p)) return 'tv';
  if (/\/(musica|conciertos|festivales)\b/.test(p)) return 'musica';
  if (/\/(policial|cronica-policial|sucesos|seguridad)\b/.test(p)) return 'policial';
  if (/\/(judicial|tribunales)\b/.test(p)) return 'judicial';
  if (/\/(medio-ambiente|medioambiente|ciudad|urbanismo|transporte|vivienda)\b/.test(p)) return 'ciudad';
  if (/\/(internacional|mundo)\b/.test(p)) return 'internacional';
  if (/\/(nacional|politica|economia|sociedad|regiones|ciencia|salud|educacion|deportes|actualidad)\b/.test(p)) return 'actualidad';
  return null;
}

/** Área temática de la nota, según el vocabulario que usa. */
/**
 * El área definitiva de una nota.
 *
 * La sección de la URL mandaba siempre, y casi todos los medios chilenos
 * meten los crímenes en /nacional/ o /chile/, que aquí se leían como
 * "actualidad": de siete titulares con femicidios, robos o Fiscalía, seis
 * acababan en el cajón genérico. Cuando la URL solo da ese cajón, el texto
 * decide si hay algo más preciso.
 */
const GENERICAS = ['actualidad'];
const PRECISAS = ['policial', 'ciudad', 'judicial', 'realities', 'musica'];

export function decidirArea(url, texto, entities, titulo) {
  const porUrl = areaFromUrl(url);
  if (porUrl && !GENERICAS.includes(porUrl)) return porUrl;
  const porTexto = guessArea(texto, entities, titulo);
  if (porUrl && !PRECISAS.includes(porTexto)) return porUrl;
  return porTexto || porUrl;
}

export function guessArea(text = '', entities = {}, titulo = '') {
  const t = text.toLowerCase();
  const tit = String(titulo).toLowerCase();

  // Policial y ciudad pesan mucho, así que una sola palabra suelta perdida
  // en un cuerpo largo no puede decidir: "Google Pay" acababa en policial
  // por mencionar un robo de tarjetas. Vale si está en el TITULAR, o si el
  // cuerpo insiste al menos dos veces.
  const fuerte = (re) => {
    if (re.test(tit)) return 4;
    const n = (t.match(new RegExp(re.source, 'g')) || []).length;
    return n >= 2 ? 3 : 0;
  };
  const score = {
    judicial: /\b(querella|demanda judicial|fallo|sentencia|juicio|formaliz|imputad|audiencia|juzgado|abogad[oa]|multa de)/.test(t) ? 3 : 0,
    realities: (entities.programas || []).some((p) => p.tipo === 'reality') ? 3 : /\breality|particip|eliminad|placa|nominaci/.test(t) ? 2 : 0,
    tv: /\brating|puntos|matinal|canal|programa|estelar|televisi|conductor|animador|panelista|despid/.test(t) ? 2
      // Una parrilla —"Meganoticias Prime - martes 22 de diciembre"— es TV,
      // no farándula, y antes caía en el montón de lo no clasificado.
      : /\b(prime|central|noticias)\s*[-–]\s*(lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|domingo)/i.test(titulo) ? 3 : 0,
    musica: /\bcanci[óo]n|disco|[áa]lbum|concierto|gira|festival|cantante|banda|single|spotify/.test(t) ? 2 : 0,
    famosos: /\bpareja|relaci[óo]n|pololeo|separaci[óo]n|quiebre|romance|embarazo|matrimonio|instagram|tiktok|redes/.test(t) ? 2 : 0,
    // Cine y series tenía mucho peso en lo que se busca y ninguna casilla:
    // la muerte de Clint Eastwood y una cuarta Iron Man caían las dos en
    // "famosos" por descarte.
    cine: fuerte(/\b(pel[íi]cula|filme|largometraje|cineasta|director de cine|actor|actriz|Hollywood|hollywood|Oscar|[óo]scars?|Marvel|marvel|DC\b|Netflix|netflix|HBO|Disney|estreno|taquilla|secuela|precuela|temporada \d|serie de|miniserie|rodaje|guionista|festival de cine|Cannes|Sundance)\b/),
    internacional: /\bestados unidos|espa[ñn]a|argentina|m[ée]xico|colombia|hollywood|eeuu|brasil/.test(t) ? 2 : 0,
    // Lo policial movía tanta conversación como la farándula y se perdía
    // dentro de "actualidad": el caso de Bellavista entraba ahí.
    policial: fuerte(/\b(homicidio|asesinat|asesinad|crimen|cr[íi]menes|balea|dispar|apu[ñn]ala|secuestr|portonazo|encerron|turbazo|rob[oa]|asalt|narco|droga[dr]|sedante|escopolamina|burundanga|detenid|deten[ck]i[óo]n|PDI|carabiner[oa]s|fiscal[íi]a investiga|cuerpo sin vida|hallaron muerto|femicidio|violaci[óo]n|abuso sexual|desaparecid)/),
    // Y lo urbano y ambiental: el río Mapocho, el metro, la basura, el smog.
    ciudad: fuerte(/\b(r[íi]o mapocho|mapocho|contaminaci[óo]n|contaminad|derrame|aguas servidas|sanitaria|alcantarill|basura|vertedero|smog|preemergencia|emergencia ambiental|metro de santiago|transantiago|red movilidad|micros?\b|congesti[óo]n|socav[óo]n|incendi[oa]|aluvi[óo]n|corte de agua|apag[óo]n|sequ[íi]a|ola de calor)/),
    // El deporte se buscaba harto y caía entero en "actualidad": un refuerzo
    // de Colo Colo y la NBA quedaban junto a una ley de presupuesto. Los
    // nombres de club van sin \b delante porque ya empiezan en letra.
    deportes: fuerte(/\b(gol(es|azo)?|fútbol|futbol|futbolista|partido|clásico|Colo Colo|colo colo|universidad de chile|universidad cat[óo]lica|la roja|selecci[óo]n chilena|ANFP|anfp|primera divisi[óo]n|tabla de posiciones|libertadores|sudamericana|fichaje|refuerzo|plantel|hinchada|hinchas|entrenador|t[ée]cnico del|NBA|nba|basquetbol|b[áa]squetbol|tenista|ATP|atp|Garin|Jarry|mundial de|panamericanos|medalla)\b/),
    actualidad: /\bgobierno|ministr|elecci[óo]n|congreso|alcald|sismo|temporal|emergencia|crisis|presidente de la rep[úu]blica|econom[íi]a|inflaci[óo]n|sueldo m[íi]nimo/.test(t) ? 3 : 0,
  };
  const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  // Sin coincidencias va a "actualidad" y no a "famosos". El defecto
  // anterior llenaba la farándula con todo lo que no encajaba: de 99 notas,
  // 79 estaban ahí por descarte, y cualquier recuento por área mentía.
  return best && best[1] > 0 ? best[0] : 'actualidad';
}

/** Línea de tiempo del caso a partir de las fechas detectadas. */
export function buildTimeline(brief, item) {
  const events = [];
  if (item.published) events.push({ when: item.published, label: `Publicado por ${item.sourceName || 'la fuente'}`, kind: 'publicacion' });
  for (const d of brief.dates) {
    if (!d.date) continue;
    events.push({ when: `${d.date}${d.time ? 'T' + d.time : ''}`, label: upperFirst(d.raw), kind: d.kind });
  }
  return dedupeBy(events, (e) => `${e.when}|${e.label}`)
    .sort((a, b) => new Date(a.when) - new Date(b.when));
}


/**
 * Restos de la interfaz del medio que sobreviven a la limpieza del HTML.
 * Si una frase los contiene, no es una frase de la noticia: es el molde de
 * la página que quedó pegado.
 */
const CHATARRA_WEB = /\b(?:Compartir|Comparte|Comp[áa]rtelo|S[íi]guenos|Suscr[íi]bete|Newsletter|Lee tambi[ée]n|Te puede interesar|Ver comentarios|Publicidad|Copiar enlace|WhatsApp Facebook|Facebook Twitter|Tambi[ée]n te puede)\b|\bPor\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ]*\s+(?:Compartir|Comparte|\d{1,2}\s+de)/;
