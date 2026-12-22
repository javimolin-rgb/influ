/**
 * text.js — utilidades de texto en español.
 * Módulo puro (sin DOM, sin Node): lo importan tanto el navegador como scripts/ingest.mjs.
 */

/** Palabras vacías del español + ruido típico de titulares de prensa chilena. */
export const STOPWORDS = new Set(`
a al algo algunas algunos ante antes aquel aquella aquello aqui aquí asi así aun aún
cada como con contra cual cuales cuando cuanto de del desde donde dos e el ella ellas ellos en entre era
eran es esa esas ese eso esos esta estan están estas este esto estos fue fueron ha habia había han hasta hay
la las le les lo los mas más me mi mis mucho muy nada ni no nos nuestra nuestro o os otra otro para pero poco
por porque que qué quien quién quienes se sea segun según ser si sí sin sobre solo sólo son su sus tambien también
tan tanto te tiene tienen todo todos tras tu tus un una uno unos vez y ya
ademas además ahora aqui bien cabe casi cierto como cualquier dentro despues después durante
ello entonces esa ese eso hacia incluso junto luego mientras mismo mucha muchas muchos nunca
otras otros pues quiza quizá siempre siendo tal tampoco tener tenia tenía toda todas tuvo
via vía etc ex vs
anos años ano año hoy ayer manana mañana dia día dias días
dijo dice senalo señaló afirmo afirmó conto contó revelo reveló aseguro aseguró indico indicó
tras luego pese aunque sino
foto fotos video videos imagen imagenes imágenes mira revisa acá aca aqui
`.trim().split(/\s+/));

/** Quita acentos y pasa a minúsculas. Para comparar, nunca para mostrar. */
export function fold(s = '') {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Quita las etiquetas, conservando los saltos de párrafo. */
function sinEtiquetas(t) {
  return t
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<figcaption[\s\S]*?<\/figcaption>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|br)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
}

/** Traduce las entidades a los caracteres que representan. */
function sinEntidades(t) {
  return t
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&[a-z]+;/gi, ' ');
}

/**
 * Convierte HTML a texto plano legible.
 *
 * Hay feeds que entregan el HTML escapado (&lt;p&gt;). Si se quitan primero
 * las etiquetas y después se traducen las entidades, esas etiquetas aparecen
 * recién al final y salen impresas en la tarjeta: "<p>Tras más de diez
 * años...". Por eso se pasa dos veces.
 */
export function stripHtml(html = '') {
  let t = sinEtiquetas(String(html));
  const antes = t;
  t = sinEntidades(t);
  if (t !== antes && /<[a-z/!][^>]*>/i.test(t)) t = sinEtiquetas(t);
  return t
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Normaliza espacios y comillas tipográficas. */
export function clean(s = '') {
  return String(s)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Corta un texto en oraciones. Protege abreviaturas y siglas frecuentes
 * (Sr., Sra., EE.UU., U. de Chile) para no partir donde no corresponde.
 */
export function sentences(text = '') {
  if (!text) return [];
  const guarded = String(text)
    // El raspado pega frases sin espacio ("el escenario.Noticia en
    // desarrollo"): sin esto quedaban como una sola y salían enteras en un
    // punto clave. Solo cuando antes del punto hay minúscula, para no partir
    // BIOBIOCHILE.CL ni las iniciales.
    .replace(/([a-záéíóúñ])\.(?=[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2})/g, '$1. ')
    // Puntos suspensivos mal formados que dejaban "públicamente.." al final.
    .replace(/([a-záéíóúñ0-9])\.{2}(?!\.)/g, '$1.')
    .replace(/\b(Sr|Sra|Srta|Dr|Dra|Lic|Prof|Av|Gral|Cap|Ud|Uds|etc|p\.?\s?ej|aprox)\./gi, '$1\u0001')
    .replace(/\b([A-ZÁÉÍÓÚÑ])\.(?=[A-ZÁÉÍÓÚÑ]\.)/g, '$1\u0001')
    .replace(/\b(EE|UU|RR|HH|SS)\./g, '$1\u0001');
  return guarded
    .split(/(?<=[.!?…])\s+(?=[«"'¿¡A-ZÁÉÍÓÚÑ0-9])/)
    .map((s) => s.replace(/\u0001/g, '.').trim())
    .filter((s) => s.length > 1);
}

/** Tokens significativos (sin stopwords, sin números sueltos, mínimo 3 letras). */
export function tokens(text = '') {
  return fold(text)
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

/** Conjunto de tokens, para comparar dos textos. */
export function tokenSet(text = '') {
  return new Set(tokens(text));
}

/** Similitud de Jaccard entre dos conjuntos. 0 = nada en común, 1 = idénticos. */
export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const t of small) if (big.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

/**
 * Coeficiente de contención: |A∩B| / min(|A|,|B|).
 * A diferencia de Jaccard, da ~1 cuando una frase es un recorte de la otra,
 * que es justo el caso de una entradilla frente al primer párrafo completo.
 */
export function containment(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const t of small) if (big.has(t)) inter++;
  return inter / small.size;
}

/** Frecuencia de términos, ordenada de mayor a menor. */
export function termFreq(text = '', limit = 20) {
  const freq = new Map();
  for (const t of tokens(text)) freq.set(t, (freq.get(t) || 0) + 1);
  return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

/** Recorta en el límite de palabra y agrega puntos suspensivos. */
export function truncate(s = '', max = 180) {
  const t = clean(s);
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[,;:.\s]+$/, '') + '…';
}

/** Cuenta palabras. */
export function wordCount(s = '') {
  return clean(s).split(/\s+/).filter(Boolean).length;
}

/** Segundos de lectura en voz alta a ritmo de video vertical (~2.7 palabras/seg). */
export function speakSeconds(s = '', wps = 2.7) {
  return Math.round(wordCount(s) / wps);
}

/**
 * Recorta un texto para que quepa en los segundos que se le dan al hablar.
 *
 * El guion mostraba el objetivo de cada bloque y entregaba un borrador que
 * lo incumplía en casi todos: el gancho pedía 3 s y traía 6, el total pedía
 * 40 s y traía 51. Se corta en frase; si no hay, en coma; si tampoco, en
 * palabra entera. Nunca a media palabra.
 */
export function aSegundos(texto = '', segundos = 8, wps = 2.7) {
  const t = String(texto).trim();
  if (!t) return '';
  if (speakSeconds(t, wps) <= segundos) return t;

  const palabras = t.split(/\s+/);
  const cabe = Math.max(3, Math.floor(segundos * wps));
  if (palabras.length <= cabe) return t;

  const corto = palabras.slice(0, cabe).join(' ');

  // Primero, la última frase completa que quepa.
  const frase = corto.search(/[.!?…][^.!?…]*$/);
  if (frase > 0 && frase >= corto.length * 0.45) return corto.slice(0, frase + 1).trim();

  // Si no, la última coma: corta la subordinada y deja algo que se puede leer.
  const coma = corto.lastIndexOf(',');
  if (coma > 0 && coma >= corto.length * 0.5) return corto.slice(0, coma).trim() + '…';

  return corto.replace(/[\s,;:]+$/, '') + '…';
}

/** Primera letra en mayúscula, sin tocar el resto. */
export function upperFirst(s = '') {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** Quita de un titular los adornos de clickbait para comparar mejor. */
export function titleCore(title = '') {
  return clean(String(title)
    .replace(/^\s*(ÚLTIMA HORA|URGENTE|EXCLUSIVO|EN VIVO|VIDEO|FOTOS?|OFICIAL)\s*[:|\-–—]\s*/i, '')
    .replace(/\s*[|·–—-]\s*[^|·–—-]{0,30}$/, ''));
}

/**
 * ¿El resumen solo repite el titular?
 *
 * Varios medios ponen la bajada igual al título. Mostrar las dos cosas gasta
 * media tarjeta para no decir nada nuevo.
 */
export function repiteTitular(central, titulo) {
  if (!central) return true;
  const a = tokenSet(central), b = tokenSet(titulo);
  if (!a.size || !b.size) return true;
  return containment(a, b) > 0.8 || containment(b, a) > 0.8;
}
