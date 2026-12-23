/** dom.js — lo mínimo para construir interfaz sin framework. */

/** Crea un elemento. Los atributos que empiezan con "on" son eventos. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') aplicarEstilo(el, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

function append(el, kids) {
  for (const c of kids.flat(Infinity)) {
    // El 0 también se descarta: `lista.length && h(...)` devuelve 0 cuando la
    // lista está vacía, y eso pintaba un "0" suelto en la ficha de historia.
    // Un número que sí se quiere mostrar se pasa como texto.
    if (c == null || c === false || c === '' || c === 0) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const $  = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export function mount(el, ...kids) { clear(el); append(el, kids); return el; }

/** Ícono SVG del juego interno. */
const PATHS = {
  radar:    'M12 2a10 10 0 1 0 10 10M12 7a5 5 0 1 0 5 5M12 12l7-7',
  case:     'M4 5h16v14H4zM4 9h16M8 13h8M8 16h5',
  studio:   'M12 3v12M8 7l4-4 4 4M5 15v4h14v-4',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4M9 14h2M15 14h2M9 18h2',
  sources:  'M4 6h16M4 12h16M4 18h10M19 16v5M16.5 18.5h5',
  search:   'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  pulse:    'M3 12h4l2.5-7 4 14 2.5-7h5',
  refresh:  'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
  copy:     'M8 8h11v11H8zM5 16V5h11',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  plus:     'M12 5v14M5 12h14',
  check:    'M4 12l5 5L20 6',
  x:        'M6 6l12 12M18 6L6 18',
  chevL:    'M15 5l-7 7 7 7',
  chevR:    'M9 5l7 7-7 7',
  flame:    'M12 2s5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 1-3s1 2 2 2 0-6 2-9z',
  clock:    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 3',
  alert:    'M12 3l9 17H3zM12 9v5M12 17h.01',
  shield:   'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  cards:    'M7 5h10v14H7zM4 8v11h10',
  board:    'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  spark:    'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
  key:      'M14 4a5 5 0 1 0-4.5 7L4 16.5V20h3.5l1-1h2v-2h2v-2l1.5-1.5A5 5 0 0 0 14 4z',
  map:      'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  ask:      'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 1-1 1.7M12 17h.01',
  scale:    'M12 3v18M5 7h14M7 7l-3 6h6zM17 7l-3 6h6z',
  hook:     'M12 3v9a4 4 0 1 1-4-4M12 3l3 3M12 3L9 6',
  script:   'M6 3h9l3 3v15H6zM9 9h7M9 13h7M9 17h4',
  tag:      'M3 12l9-9h8v8l-9 9zM16 8h.01',
  compass:  'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15 9l-2 4-4 2 2-4z',
  camera:   'M4 8h3l2-2h6l2 2h3v11H4zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  chat:     'M4 5h16v11H9l-5 4z',
  sun:      'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v2M12 20v2M4 12H2M22 12h-2M5 5L3.6 3.6M20.4 20.4L19 19M19 5l1.4-1.4M3.6 20.4L5 19',
  moon:     'M20 14a8 8 0 1 1-10-10 7 7 0 0 0 10 10z',
  trash:    'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  edit:     'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  download: 'M12 4v11M8 11l4 4 4-4M4 20h16',
  upload:   'M12 20V9M8 13l4-4 4 4M4 4h16',
  link:     'M10 13a4 4 0 0 0 6 .5l2-2a4 4 0 0 0-6-6l-1 1M14 11a4 4 0 0 0-6-.5l-2 2a4 4 0 0 0 6 6l1-1',
  play:     'M7 4l12 8-12 8z',
  eye:      'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  red:      'M6 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 22a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM19 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM7 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM7.8 6.2l9.4 2.6M7 14V7M8.6 17.4l8-2M8.4 16.2l8.8-7',
  linea:    'M3 12h18M6 12V7M6 12v5M12 12V5M12 12v7M18 12V8M18 12v4',
  historia: 'M5 4h9l5 5v11H5zM14 4v5h5M8 13h7M8 17h5',
  zoomin:   'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3M11 8v6M8 11h6',
  zoomout:  'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3M8 11h6',
  more:     'M5 12h.01M12 12h.01M19 12h.01',   // los tres puntos de «Más» en el teléfono
  filtro:   'M3 5h18M7 12h10M11 19h2',
};

export function icon(name, cls = 'ico') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', PATHS[name] || PATHS.radar);
  svg.appendChild(p);
  return svg;
}

const NS = 'http://www.w3.org/2000/svg';

/** Igual que h(), pero para SVG: los nodos SVG necesitan su namespace. */
export function s(tag, props = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') aplicarEstilo(el, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat(Infinity)) {
    // El 0 también se descarta: `lista.length && h(...)` devuelve 0 cuando la
    // lista está vacía, y eso pintaba un "0" suelto en la ficha de historia.
    // Un número que sí se quiere mostrar se pasa como texto.
    if (c == null || c === false || c === '' || c === 0) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** Aviso breve en pantalla. */
let toastHost;
export function toast(msg, kind = '') {
  if (!toastHost) {
    toastHost = h('div', { class: 'toast-wrap', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(toastHost);
  }
  const t = h('div', { class: 'toast', dataset: { kind } }, msg);
  toastHost.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 320); }, 2800);
}

/** Copia al portapapeles con respaldo para navegadores sin permiso. */
export async function copy(text, label = 'Copiado') {
  try {
    await navigator.clipboard.writeText(text);
    toast(label, 'ok');
    return true;
  } catch {
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
    ta.value = text;
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand?.('copy');
    ta.remove();
    toast(ok ? label : 'No se pudo copiar', ok ? 'ok' : 'bad');
    return !!ok;
  }
}

/** Descarga un archivo generado en el navegador. */
export function download(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Escapa texto para interpolar en HTML. */
export function esc(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function debounce(fn, ms = 220) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}


/**
 * Filtros plegables para el teléfono.
 *
 * En escritorio los controles caben en una fila y se muestran siempre. En el
 * teléfono se apilan y se comían la primera pantalla entera: había que pasar
 * por delante de un buscador, tres desplegables y ocho chips antes de ver un
 * solo caso. Aquí se esconden detrás de un botón que además dice cuántos
 * filtros hay puestos, para que nunca se te olvide uno encendido.
 *
 * @param {number} activos  cuántos filtros no están en su valor por defecto
 * @param {Array}  hijos    los controles de siempre
 */
export function filtrosPlegables(activos, ...hijos) {
  const cuerpo = h('div', { class: 'filtros-cuerpo' }, ...hijos);
  const btn = h('button', {
    class: 'filtros-toggle', type: 'button', 'aria-expanded': 'false',
    onclick: () => {
      const abierto = cuerpo.classList.toggle('abierto');
      btn.setAttribute('aria-expanded', String(abierto));
      btn.classList.toggle('abierto', abierto);
    },
  }, icon('filtro'), h('span', {}, 'Filtros'),
     activos ? h('span', { class: 'filtros-n' }, String(activos)) : null,
     h('span', { class: 'filtros-flecha' }, '⌄'));

  return h('div', { class: 'filtros' }, btn, cuerpo);
}


/**
 * Aplica un objeto de estilos, variables CSS incluidas.
 *
 * Esto era un Object.assign(el.style, v), que para "color" o "width"
 * funciona y para "--c" no hace absolutamente nada: las propiedades
 * personalizadas solo entran por setProperty. El resultado es que los
 * colores por área —el punto de cada chip, el de cada caso, el del
 * trasfondo— llevaban desde el primer día pintándose todos del mismo gris,
 * que es el valor de reserva del CSS. Se veía bien, y por eso costó verlo.
 */
export function aplicarEstilo(el, estilos) {
  for (const [k, v] of Object.entries(estilos)) {
    if (v == null) continue;
    if (k.startsWith('--')) el.style.setProperty(k, String(v));
    else el.style[k] = v;
  }
}
