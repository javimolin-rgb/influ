/**
 * normalize.js — deja todas las notas con la misma forma, vengan de donde vengan,
 * y descarta lo que no sirve para último minuto.
 */
import { clean, stripHtml, truncate } from '../analysis/text.js';
import { parseFeed, titleFromSlug } from './parsers.js';

/** Secciones que no son noticias y ensucian el radar. */
// Las columnas y editoriales no son hechos: una columna titulada "La renuncia
// que espero" se coló en el caso de la renuncia de Gallina solo por compartir
// la palabra, y encabezó la tarjeta sin cuerpo ni resumen.
const URL_EXCLUIR = /\/(tag|etiqueta|autor|author|categoria|category|page|pagina|buscar|search|horoscopo|loteria|kino|loto|resultados-loto|clasificados|servicios|suscri|tienda|shop|opinion|opiniones|columna|columnas|columnas-bbcl|editorial|cartas-al-director|blogs?|podcast\/?$|en-vivo\/?$)\//i;
const TITULO_EXCLUIR = /^(horóscopo|horoscopo|loto|kino|resultados del|sorteo|\s*$)/i;

/** Trozos de interfaz que vienen pegados al cuerpo del artículo. */
const CHATARRA = [
  /\bVer Resumen\b/gi, /\bResumen autom[áa]tico\b/gi,
  /\bTambi[ée]n puedes leer\b[\s\S]{0,160}?(?=\.|$)/gi,
  /\bLee tambi[ée]n\b[\s\S]{0,160}?(?=\.|$)/gi,
  /\bTe puede interesar\b[\s\S]{0,160}?(?=\.|$)/gi,
  /\bS[íi]guenos en\b[\s\S]{0,80}?(?=\.|$)/gi,
  /\bSuscr[íi]bete\b[\s\S]{0,80}?(?=\.|$)/gi,
  /\bCompartir en\b[\s\S]{0,60}?(?=\.|$)/gi,
  /\bEtiquetas?:[\s\S]{0,120}?(?=\.|$)/gi,
  // Navegación entre notas: se colaba entera en los puntos clave y acababa
  // en el guion como algo que decir a cámara ("Ir a la siguiente nota…").
  /\bIr a la (?:siguiente|anterior) nota\b[\s\S]{0,160}?(?=\.|["»”]\s|$)["»”]?/gi,
  /\bContin[úu]a leyendo\b[\s\S]{0,120}?(?=\.|$)/gi,
  /\b(?:Revisa|Mira|Vea|Lee)\s+(?:tambi[ée]n|ac[áa]|aqu[íi])\b[\s\S]{0,120}?(?=\.|["»”]\s|$)["»”]?/gi,
  /\b(?:Pincha|Haz clic)\s+(?:ac[áa]|aqu[íi])\b[\s\S]{0,120}?(?=\.|$)/gi,
  /\b[ÚUu]nete a nuestro canal\b[\s\S]{0,120}?(?=\.|$)/gi,
  /\bDescarga la app\b[\s\S]{0,100}?(?=\.|$)/gi,
  /\bM[áa]s informaci[óo]n en\b[\s\S]{0,100}?(?=\.|$)/gi,
  /\bNoticia en desarrollo\b\.?/gi,
  // Pies de foto que el medio deja pegados al texto
  /\b(?:imagen|foto|ilustraci[óo]n)\s+(?:referencial\s+)?generad[ao]\s+con\s+(?:inteligencia artificial|IA)\b/gi,
  /\bgenerad[ao] con Inteligencia Artificial\b/gi,
  /\b(?:Foto|Imagen|Cr[ée]dito|Fuente)\s*:\s*[A-Z][\w\s.@/-]{0,40}?(?=\s[A-Z][a-z]|\.|$)/g,
  /\bArchivo\s*\|\s*[A-Za-z\s]{0,30}/g,
];

/* Sello de fecha de los enlaces a notas relacionadas que los medios dejan
   incrustados en el cuerpo: "… Lunes 21 Diciembre, 2026 | 12:53 …".
   Se reemplaza por un punto para que además corte la oración y no pegue
   el titular ajeno con la frase siguiente. */
const SELLO_FECHA = /\s*(?:lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|domingo)\s+\d{1,2}\s+(?:de\s+)?(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre),?\s+\d{4}\s*(?:\|\s*\d{1,2}[:.]\d{2}\s*(?:hrs?\.?)?)?\s*/gi;

export function scrubChrome(text = '') {
  let t = String(text);
  for (const rx of CHATARRA) t = t.replace(rx, ' ');
  t = t.replace(SELLO_FECHA, '. ');
  return t.replace(/\s*\.\s*\./g, '.').replace(/\s{2,}/g, ' ').trim();
}

/**
 * Deja el texto en la última frase completa.
 *
 * Varios feeds cortan el resumen a un número de caracteres, así que llega
 * partido: "...la última Superluna de 2026, un fenómeno que". Al pegarle
 * después una frase del cuerpo quedaba un resumen que se contradecía solo:
 * "un fenómeno que La última Superluna de 2026 se verá la noche del 23...".
 */
export function cerrarEnFrase(t = '') {
  const s2 = String(t).trim();
  if (!s2) return '';
  if (/[.!?…»"']$/.test(s2)) return s2;
  // Un corte deja puntos suspensivos o una palabra a medias; se vuelve al
  // último punto que cierre una frase de verdad.
  const corte = Math.max(s2.lastIndexOf('. '), s2.lastIndexOf('! '), s2.lastIndexOf('? '));
  // Se conserva lo que haya antes del último punto, si queda algo que valga.
  if (corte >= 0 && corte + 1 >= 30) return s2.slice(0, corte + 1).trim();
  // Sin ninguna frase completa, es preferible no tener resumen que tener uno
  // que termina en "un fenómeno que".
  return '';
}

/** Dominio sin www, para mostrar. */
export function prettyHost(u) {
  try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; }
}

/** Quita parámetros de seguimiento para que la misma nota no aparezca dos veces. */
export function canonicalUrl(u) {
  try {
    const url = new URL(u);
    const basura = /^(utm_|fbclid|gclid|mc_|ref|ref_src|igshid|si|_ga|outputType)/i;
    [...url.searchParams.keys()].forEach((k) => { if (basura.test(k)) url.searchParams.delete(k); });
    url.hash = '';
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
    return url.toString();
  } catch { return u; }
}

/** Identificador estable de una nota, derivado de su URL canónica. */
export function itemId(url) {
  const s = canonicalUrl(url);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

/**
 * Convierte una entrada cruda del feed en una nota normalizada.
 * @param {object} raw salida de parsers
 * @param {object} source ficha del medio
 */
/**
 * Varios medios firman el titular: "…magnitud del sismo - Meganoticias".
 * Si no se quita, ese nombre se lee como una entidad más y acaba apareciendo
 * en el mapa de contactos relacionado con todo lo que cuenta ese medio.
 */
function quitarFirma(title, source = {}) {
  const nombres = [source.name, source.short, source.homepage ? prettyHost(source.homepage) : null]
    .filter(Boolean)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!nombres.length) return title;
  const rx = new RegExp(`\\s*[-|–—·]\\s*(?:${nombres.join('|')})\\s*$`, 'i');
  const limpio = title.replace(rx, '').trim();
  // Si quitar la firma deja un titular inservible, se deja como estaba.
  return limpio.length >= 12 ? limpio : title;
}

export function normalizeItem(raw, source, groups = {}) {
  if (!raw?.url) return null;
  const url = canonicalUrl(raw.url);
  if (URL_EXCLUIR.test(url)) return null;

  const title = quitarFirma(clean(stripHtml(raw.title || titleFromSlug(url) || '')), source);
  if (!title || title.length < 12 || TITULO_EXCLUIR.test(title)) return null;

  const summaryRaw = raw.summary ? cerrarEnFrase(scrubChrome(stripHtml(raw.summary))) : '';
  const bodyRaw = raw.body ? scrubChrome(stripHtml(raw.body)) : '';
  // Muchos feeds repiten el resumen dentro del cuerpo; nos quedamos con el más largo.
  // El recorte del cuerpo también parte frases: se cierra en la última entera.
  const summary = clean(summaryRaw && summaryRaw !== bodyRaw ? summaryRaw : cerrarEnFrase(truncate(bodyRaw, 300)));
  const body = clean(bodyRaw.length > summaryRaw.length ? bodyRaw : '');

  const group = groups[source.group];

  return {
    id: itemId(url),
    url,
    host: prettyHost(url),
    title,
    summary: summary || null,
    body: body || null,
    image: raw.image || null,
    imageCaption: raw.imageCaption ? clean(stripHtml(raw.imageCaption)) : null,
    author: raw.author ? clean(raw.author) : null,
    categories: (raw.categories || []).map((c) => clean(c)).filter(Boolean),
    published: raw.published || null,
    titleFromSlug: !!raw.titleFromSlug,
    fetched: new Date().toISOString(),
    sourceId: source.id,
    sourceName: source.name,
    sourceShort: source.short,
    sourceType: source.type,
    sourceTrust: source.trust,
    sourceRumor: source.rumorRisk,
    sourceGroup: source.group,
    sourceGroupName: group?.name || source.name,
    sourceRole: source.role,
  };
}

/**
 * Elige el sitemap hijo que trae las notas nuevas.
 *
 * WordPress numera los suyos (post-sitemap24.xml) y el último número es el
 * vigente. El lastmod del índice no sirve solo: El Filtrador declara un
 * lastmod reciente en post-sitemap.xml, que contiene notas de 2018. Por eso
 * manda el número cuando lo hay, y el lastmod solo como respaldo.
 */
export function pickNewestChild(children = []) {
  const numerados = children
    .map((c) => ({ ...c, n: Number((c.url.match(/(\d+)\.xml(?:$|\?)/) || [])[1]) }))
    .filter((c) => Number.isFinite(c.n));
  if (numerados.length >= 2) return numerados.sort((a, b) => b.n - a.n)[0];

  const conFecha = children.filter((c) => c.lastmod);
  if (conFecha.length) return conFecha.sort((a, b) => new Date(b.lastmod) - new Date(a.lastmod))[0];
  return children[children.length - 1];
}

/**
 * Lee un endpoint completo y devuelve sus notas normalizadas.
 * Resuelve índices de sitemap siguiendo el hijo que corresponda.
 */
export async function loadEndpoint(endpoint, source, { fetchText, groups = {}, maxAgeH = 72, limit = 60 } = {}) {
  const { text } = await fetchText(endpoint.url);
  let parsed = parseFeed(text);

  if (parsed.format === 'sitemapindex') {
    let children = parsed.children || [];
    if (endpoint.match) children = children.filter((c) => c.url.includes(endpoint.match));
    if (!children.length) throw new Error(`El índice no trae hijos que calcen con "${endpoint.match || '*'}"`);
    const target = pickNewestChild(children);
    const sub = await fetchText(target.url);
    parsed = parseFeed(sub.text);
  }

  if (parsed.error) throw new Error(parsed.error);

  const corte = Date.now() - maxAgeH * 3600000;
  const items = parsed.items
    .map((r) => normalizeItem(r, source, groups))
    .filter(Boolean)
    .filter((i) => {
      if (!i.published) return true;               // sin fecha: se conserva, se ordenará al final
      const t = new Date(i.published).getTime();
      return t >= corte && t <= Date.now() + 6 * 3600000;   // descarta fechas futuras absurdas
    })
    .sort((a, b) => new Date(b.published || 0) - new Date(a.published || 0))
    .slice(0, limit);

  return { items, format: parsed.format, endpoint: endpoint.url };
}

/** Quita repetidos por URL canónica, quedándose con el que tenga más datos. */
export function dedupeItems(items = []) {
  const map = new Map();
  for (const it of items) {
    const prev = map.get(it.id);
    if (!prev) { map.set(it.id, it); continue; }
    const richer = (a) => (a.body ? 2 : 0) + (a.summary ? 1 : 0) + (a.image ? 1 : 0);
    if (richer(it) > richer(prev)) map.set(it.id, it);
  }
  return [...map.values()];
}
