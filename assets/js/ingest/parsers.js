/**
 * parsers.js — RSS 2.0, Atom y news-sitemaps de Google, sin dependencias.
 *
 * Se parsea con expresiones regulares a propósito: así el MISMO código corre
 * en el navegador y en Node (la Acción de GitHub), sin DOMParser ni librerías.
 * Los feeds de prensa son regulares; cuando algo no calce, el ítem se descarta
 * en vez de romper la carga completa.
 */

/* ── utilidades XML ─────────────────────────────────────────────── */

/* Entidades con nombre que aparecen de verdad en la prensa en español.
   Las numéricas (&#8216;) se resuelven aparte, con el código del carácter. */
const ENT = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
  ntilde: 'ñ', Ntilde: 'Ñ', uuml: 'ü', Uuml: 'Ü',
  agrave: 'à', egrave: 'è', ccedil: 'ç', auml: 'ä', ouml: 'ö',
  iquest: '¿', iexcl: '¡', ordf: 'ª', ordm: 'º', deg: '°',
  laquo: '«', raquo: '»', ldquo: '\u201c', rdquo: '\u201d',
  lsquo: '\u2018', rsquo: '\u2019', sbquo: '\u201a', bdquo: '\u201e',
  hellip: '…', mdash: '—', ndash: '–', minus: '−', bull: '·', middot: '·',
  euro: '€', pound: '£', yen: '¥', cent: '¢', copy: '©', reg: '®', trade: '™',
  times: '×', divide: '÷', plusmn: '±', frac12: '½', frac14: '¼',
  larr: '←', rarr: '→', harr: '↔', dagger: '†', sect: '§', para: '¶',
  ensp: ' ', emsp: ' ', thinsp: ' ', zwnj: '', zwj: '', shy: '',
};

export function decodeXml(s = '') {
  // Varios medios publican el texto codificado dos veces ("&amp;#8216;"),
  // así que se decodifica hasta que deje de cambiar, con tope para no
  // quedarse dando vueltas con una entrada maliciosa.
  let out = String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  for (let i = 0; i < 3; i++) {
    const next = decodeOnce(out);
    if (next === out) break;
    out = next;
  }
  return out.trim();
}

function decodeOnce(s) {
  return String(s)
    .replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]{1,8});/g, (m, g) => {
      if (ENT[g] !== undefined) return ENT[g];           // respeta mayúsculas
      const k = g.toLowerCase();
      if (ENT[k] !== undefined) return ENT[k];
      if (k[0] === '#') {
        const n = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return m;
    });
}

/** Primer valor de <tag>…</tag>, admitiendo prefijos de namespace. */
export function tag(xml, name, { ns = true } = {}) {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pat = ns ? `(?:[a-zA-Z0-9_-]+:)?${n}` : n;
  const m = xml.match(new RegExp(`<${pat}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${pat}>`, 'i'));
  if (m) return decodeXml(m[1]);
  const self = xml.match(new RegExp(`<${pat}\\s[^>]*?\\/?>`, 'i'));
  return self ? '' : null;
}

/** Todos los valores de un tag. */
export function tagAll(xml, name) {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pat = `(?:[a-zA-Z0-9_-]+:)?${n}`;
  return [...xml.matchAll(new RegExp(`<${pat}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${pat}>`, 'gi'))].map((m) => decodeXml(m[1]));
}

/** Valor de un atributo en el primer tag que coincida. */
export function attr(xml, name, attrName) {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pat = `(?:[a-zA-Z0-9_-]+:)?${n}`;
  const m = xml.match(new RegExp(`<${pat}\\b[^>]*\\b${attrName}\\s*=\\s*["']([^"']*)["']`, 'i'));
  return m ? decodeXml(m[1]) : null;
}

/** Bloques <tag>…</tag> completos. */
export function blocks(xml, name) {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pat = `(?:[a-zA-Z0-9_-]+:)?${n}`;
  return [...xml.matchAll(new RegExp(`<${pat}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${pat}>`, 'gi'))].map((m) => m[1]);
}

/** Fecha en ISO, o null. Acepta RFC822 (RSS) e ISO8601 (Atom/sitemap). */
export function toIso(s) {
  if (!s) return null;
  const d = new Date(String(s).trim());
  return isNaN(d) ? null : d.toISOString();
}

/* ── detección de formato ───────────────────────────────────────── */

export function detectFormat(xml = '') {
  const head = xml.slice(0, 1500);
  if (/<sitemapindex/i.test(head)) return 'sitemapindex';
  if (/<urlset/i.test(head)) return 'sitemap';
  if (/<rss|<rdf:RDF/i.test(head)) return 'rss';
  if (/<feed[\s>]/i.test(head)) return 'atom';
  if (/^\s*\{/.test(head)) return 'json';
  if (/<html/i.test(head)) return 'html';
  return 'desconocido';
}

/* ── parsers ────────────────────────────────────────────────────── */

/** RSS 2.0 y RDF. */
export function parseRss(xml) {
  return blocks(xml, 'item').map((b) => {
    const encoded = tag(b, 'encoded');                      // content:encoded
    const desc = tag(b, 'description');
    const img =
      attr(b, 'thumbnail', 'url') ||
      attr(b, 'content', 'url') ||
      attr(b, 'enclosure', 'url') ||
      firstImgIn(encoded || desc || '');
    return {
      url: tag(b, 'link') || attr(b, 'link', 'href') || tag(b, 'guid'),
      title: tag(b, 'title'),
      summary: desc,
      body: encoded || null,
      published: toIso(tag(b, 'pubDate') || tag(b, 'date') || tag(b, 'published')),
      author: tag(b, 'creator') || tag(b, 'author'),
      categories: tagAll(b, 'category').filter(Boolean).slice(0, 8),
      image: img,
      imageCaption: null,
    };
  }).filter((i) => i.url && i.title);
}

/** Atom 1.0. */
export function parseAtom(xml) {
  return blocks(xml, 'entry').map((b) => {
    const content = tag(b, 'content') || tag(b, 'summary');
    const linkAlt = b.match(/<link\b[^>]*rel\s*=\s*["']alternate["'][^>]*href\s*=\s*["']([^"']+)["']/i)
                 || b.match(/<link\b[^>]*href\s*=\s*["']([^"']+)["']/i);
    return {
      url: linkAlt ? decodeXml(linkAlt[1]) : tag(b, 'id'),
      title: tag(b, 'title'),
      summary: tag(b, 'summary') || null,
      body: content,
      published: toIso(tag(b, 'published') || tag(b, 'updated')),
      author: tag(b, 'name'),
      categories: [...b.matchAll(/<category\b[^>]*term\s*=\s*["']([^"']+)["']/gi)].map((m) => decodeXml(m[1])).slice(0, 8),
      image: firstImgIn(content || ''),
      imageCaption: null,
    };
  }).filter((i) => i.url && i.title);
}

/**
 * News-sitemap de Google. Es el formato más rico para último minuto:
 * trae titular, fecha exacta de publicación, imagen y pie de foto.
 */
export function parseNewsSitemap(xml) {
  return blocks(xml, 'url').map((b) => {
    const news = blocks(b, 'news')[0] || b;
    const title = tag(news, 'title') || tag(b, 'title');
    const pub = tag(news, 'publication_date') || tag(b, 'lastmod');
    const imgBlock = blocks(b, 'image')[0] || '';
    return {
      url: tag(b, 'loc'),
      title,
      summary: null,
      body: null,
      published: toIso(pub),
      author: null,
      categories: (tag(news, 'keywords') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8),
      image: tag(imgBlock, 'loc') || null,
      imageCaption: tag(imgBlock, 'caption') || null,
    };
  }).filter((i) => i.url && i.title);
}

/** Sitemap genérico sin bloque <news:news>: solo loc + lastmod + imagen. */
export function parseSitemap(xml) {
  return blocks(xml, 'url').map((b) => {
    const imgBlock = blocks(b, 'image')[0] || '';
    const loc = tag(b, 'loc');
    return {
      url: loc,
      title: tag(b, 'title') || titleFromSlug(loc),
      titleFromSlug: !tag(b, 'title'),
      summary: null,
      body: null,
      published: toIso(tag(b, 'lastmod')),
      author: null,
      categories: [],
      image: tag(imgBlock, 'loc') || null,
      imageCaption: tag(imgBlock, 'caption') || null,
    };
  }).filter((i) => i.url && i.title);
}

/** Índice de sitemaps: devuelve las URLs hijas con su lastmod. */
export function parseSitemapIndex(xml) {
  return blocks(xml, 'sitemap').map((b) => ({
    url: tag(b, 'loc'),
    lastmod: toIso(tag(b, 'lastmod')),
  })).filter((s) => s.url);
}

/** Elige el parser según el contenido. */
export function parseFeed(xml) {
  const fmt = detectFormat(xml);
  switch (fmt) {
    case 'rss':   return { format: fmt, items: parseRss(xml) };
    case 'atom':  return { format: fmt, items: parseAtom(xml) };
    case 'sitemap': {
      // El prefijo del namespace varía por medio: <news:news> en La Cuarta,
      // <n:news> en BioBioChile. Se acepta cualquiera.
      const items = /<(?:[a-z0-9_-]+:)?news\b/i.test(xml) ? parseNewsSitemap(xml) : parseSitemap(xml);
      return { format: fmt, items };
    }
    case 'sitemapindex': return { format: fmt, items: [], children: parseSitemapIndex(xml) };
    default: return { format: fmt, items: [], error: `Formato no reconocido (${fmt})` };
  }
}

/* ── apoyo ──────────────────────────────────────────────────────── */

function firstImgIn(html = '') {
  const m = String(html).match(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i);
  return m ? decodeXml(m[1]) : null;
}

/** Último recurso: reconstruye un titular desde el slug de la URL. */
export function titleFromSlug(url = '') {
  try {
    const path = new URL(url).pathname.replace(/\/+$/, '');
    const slug = path.split('/').filter(Boolean).pop() || '';
    const words = decodeURIComponent(slug).replace(/\.(html?|php)$/i, '').replace(/[-_]+/g, ' ').trim();
    if (words.length < 8) return null;
    return words.charAt(0).toUpperCase() + words.slice(1);
  } catch { return null; }
}

/**
 * Extrae datos de la página del artículo: JSON-LD NewsArticle y metadatos
 * Open Graph. Es lo que permite tener cuerpo real y no solo el titular.
 */
export function parseArticleHtml(html = '') {
  const out = { title: null, summary: null, body: null, image: null, published: null, author: null, section: null };

  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(m[1].trim().replace(/^\uFEFF/, '')); } catch { continue; }
    const nodes = [];
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(walk);
      nodes.push(n);
      if (n['@graph']) walk(n['@graph']);
    };
    walk(data);
    const art = nodes.find((n) => /NewsArticle|Article|ReportageNewsArticle|BlogPosting/i.test(String(n['@type'] || '')));
    if (!art) continue;
    out.title ||= str(art.headline);
    out.summary ||= str(art.description);
    out.body ||= str(art.articleBody);
    out.published ||= toIso(art.datePublished || art.dateCreated);
    out.author ||= str(art.author?.name || (Array.isArray(art.author) ? art.author[0]?.name : null));
    out.section ||= str(art.articleSection);
    const img = art.image;
    out.image ||= str(typeof img === 'string' ? img : img?.url || (Array.isArray(img) ? (typeof img[0] === 'string' ? img[0] : img[0]?.url) : null));
    if (out.body) break;
  }

  out.title ||= meta(html, 'og:title') || meta(html, 'twitter:title');
  out.summary ||= meta(html, 'og:description') || meta(html, 'description');
  out.image ||= meta(html, 'og:image') || meta(html, 'twitter:image');
  out.published ||= toIso(meta(html, 'article:published_time') || meta(html, 'publishdate'));
  out.section ||= meta(html, 'article:section');

  if (!out.body) {
    const art = html.match(/<article\b[\s\S]*?<\/article>/i);
    // El <article> suele traer menú, migas de pan, fecha suelta y notas
    // relacionadas. Se podan antes de quedarse con el texto.
    if (art) out.body = podar(art[0]);
  }
  return out;
}

/** Quita del HTML los bloques que nunca son el cuerpo de la nota. */
export function podar(html = '') {
  return String(html)
    .replace(/<(nav|aside|header|footer|form|figure|figcaption|time|noscript|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(ul|ol)\b[^>]*class=["'][^"']*(?:breadcrumb|migas|menu|nav|tags?|social|share|relacionad)[^"']*["'][\s\S]*?<\/\1>/gi, ' ')
    .replace(/<div\b[^>]*class=["'][^"']*(?:breadcrumb|migas|relacionad|related|compart|share|social|newsletter|suscri|banner|publicidad|ads?|widget|sidebar|autor-|byline|tags?-)[^"']*["'][\s\S]*?<\/div>/gi, ' ')
    .replace(/<(h[1-6])\b[^>]*>\s*(?:lee tambi[ée]n|te puede interesar|relacionad\w*)\s*<\/\1>/gi, ' ');
}

// El articleBody del JSON-LD llega como texto JSON, pero varios medios
// guardan ahí entidades HTML sin resolver ("&#8216;"). Se decodifican igual.
function str(v) { return typeof v === 'string' && v.trim() ? decodeXml(v) || null : null; }

export function meta(html = '', name) {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m =
    html.match(new RegExp(`<meta\\b[^>]*(?:property|name)\\s*=\\s*["']${n}["'][^>]*\\bcontent\\s*=\\s*["']([^"']*)["']`, 'i')) ||
    html.match(new RegExp(`<meta\\b[^>]*\\bcontent\\s*=\\s*["']([^"']*)["'][^>]*(?:property|name)\\s*=\\s*["']${n}["']`, 'i'));
  return m ? decodeXml(m[1]) : null;
}
