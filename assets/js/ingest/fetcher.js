/**
 * fetcher.js — traer texto de la web desde los dos entornos.
 *
 * En la Acción de GitHub (Node) se piden las URLs directo.
 * En el navegador no se puede: los medios no envían cabeceras CORS, así que
 * la petición pasa por un reenviador público. Se prueban varios en cadena y se
 * recuerda cuál funcionó para cada dominio.
 *
 * Qué implica usar un reenviador: la URL pública que pides viaja por un
 * servidor de terceros. Son URLs de notas de prensa, nada privado, pero queda
 * dicho. El botón "Actualizar ahora" es lo único que los usa; la carga normal
 * lee data/feed.json, que genera la Acción sin intermediarios.
 */

export const IS_NODE = typeof process !== 'undefined' && !!process.versions?.node;

export const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/** Reenviadores públicos, en orden de preferencia. */
export const PROXIES = [
  { id: 'allorigins', label: 'AllOrigins', build: (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}` },
  { id: 'codetabs',   label: 'CodeTabs',   build: (u) => `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(u)}` },
  { id: 'corsproxy',  label: 'corsproxy.io', build: (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}` },
  { id: 'thingproxy', label: 'Jina Reader', build: (u) => `https://r.jina.ai/${u}`, textOnly: true },
];

const memory = new Map();          // host → id de reenviador que funcionó
const cache = new Map();           // url → { at, text }
const DEFAULT_TTL = 60_000;

function hostOf(u) { try { return new URL(u).host; } catch { return u; } }

async function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`timeout ${ms}ms en ${label}`)), ms); });
  try { return await Promise.race([promise, timeout]); } finally { clearTimeout(timer); }
}

/**
 * Pide una URL y devuelve su texto.
 * @returns {Promise<{text:string, via:string, status:number, url:string}>}
 */
export async function fetchText(url, { timeout = 15000, ttl = DEFAULT_TTL, proxies = PROXIES, forceProxy = false } = {}) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return { ...hit.value, cached: true };

  const attempts = [];

  // 1. Directo. En Node siempre; en el navegador también se intenta, porque
  //    algunos feeds (Feedburner, por ejemplo) sí permiten CORS.
  if (!forceProxy) {
    try {
      const res = await withTimeout(fetch(url, {
        redirect: 'follow',
        headers: IS_NODE ? { 'user-agent': UA, accept: 'application/rss+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.8' } : undefined,
      }), timeout, 'directo');
      if (res.ok) {
        const text = await res.text();
        if (text && text.length > 40) {
          const value = { text, via: 'directo', status: res.status, url };
          cache.set(url, { at: Date.now(), value });
          return value;
        }
        attempts.push(`directo: respuesta vacía (${text.length} b)`);
      } else attempts.push(`directo: HTTP ${res.status}`);
    } catch (e) { attempts.push(`directo: ${e.message}`); }
  }

  // 2. Reenviadores, empezando por el que ya funcionó para este dominio.
  if (!IS_NODE) {
    const host = hostOf(url);
    const pref = memory.get(host);
    const order = pref ? [...proxies].sort((a, b) => (a.id === pref ? -1 : b.id === pref ? 1 : 0)) : proxies;

    for (const p of order) {
      try {
        const res = await withTimeout(fetch(p.build(url), { redirect: 'follow' }), timeout, p.id);
        if (!res.ok) { attempts.push(`${p.id}: HTTP ${res.status}`); continue; }
        const text = await res.text();
        if (!text || text.length < 40) { attempts.push(`${p.id}: respuesta vacía`); continue; }
        memory.set(host, p.id);
        const value = { text, via: p.id, status: res.status, url };
        cache.set(url, { at: Date.now(), value });
        return value;
      } catch (e) { attempts.push(`${p.id}: ${e.message}`); }
    }
  }

  const err = new Error(`No se pudo leer ${url}`);
  err.attempts = attempts;
  throw err;
}

/** Ejecuta tareas con un tope de concurrencia, sin que una falla detenga al resto. */
export async function pool(items, worker, limit = 4) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      try { results[i] = { ok: true, value: await worker(items[i], i) }; }
      catch (e) { results[i] = { ok: false, error: e, item: items[i] }; }
    }
  });
  await Promise.all(runners);
  return results;
}

/** Pausa, para no golpear al mismo servidor. */
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function clearCache() { cache.clear(); }
