/**
 * Qué está buscando Chile ahora mismo.
 *
 * Fuente: el feed público de Google Trends para Chile, que da el término,
 * cuánta gente lo busca y las noticias que Google asocia a cada búsqueda.
 *
 * Lo que NO se puede leer, y conviene tener claro antes de prometerlo:
 * TikTok e Instagram no publican sus tendencias sin credenciales de su API,
 * Reddit responde 403 a peticiones sin cuenta, y no existe ninguna fuente
 * pública de lo que la gente le pregunta a ChatGPT o a otras IA. Si algún
 * día abren un endpoint, se añade aquí; mientras tanto la pantalla dice
 * qué se está midiendo y qué no, en vez de aparentar que lo cubre todo.
 */

export const FUENTE_TRENDS = 'https://trends.google.com/trending/rss?geo=CL';

const limpiar = (x = '') => x
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .trim();

const etiqueta = (bloque, tag) => {
  const m = bloque.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? limpiar(m[1]) : '';
};

/** Convierte "1000+" o "20 mil+" en un número con el que poder ordenar. */
export function aNumero(trafico = '') {
  const t = String(trafico).toLowerCase().replace(/\s/g, '');
  const m = t.match(/([\d.,]+)/);
  if (!m) return 0;
  const n = parseFloat(m[1].replace(/\./g, '').replace(',', '.')) || 0;
  if (/mill/.test(t)) return n * 1e6;
  if (/mil|k\b/.test(t)) return n * 1000;
  return n;
}

/** Lee el RSS de Google Trends y devuelve las búsquedas, de más a menos. */
export function parseTrends(xml = '') {
  const items = String(xml).match(/<item>([\s\S]*?)<\/item>/gi) || [];
  const out = [];
  for (const bruto of items) {
    const termino = etiqueta(bruto, 'title');
    if (!termino) continue;

    const notas = [];
    for (const n of bruto.match(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/gi) || []) {
      const titulo = etiqueta(n, 'ht:news_item_title');
      const url = etiqueta(n, 'ht:news_item_url');
      if (titulo && url) notas.push({ titulo, url, medio: etiqueta(n, 'ht:news_item_source') });
    }

    const trafico = etiqueta(bruto, 'ht:approx_traffic');
    out.push({
      termino,
      trafico,
      busquedas: aNumero(trafico),
      desde: etiqueta(bruto, 'pubDate') || null,
      imagen: etiqueta(bruto, 'ht:picture') || null,
      notas: notas.slice(0, 4),
    });
  }
  return out.sort((a, b) => b.busquedas - a.busquedas);
}
