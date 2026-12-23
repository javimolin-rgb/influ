/**
 * mapa.js — el mapa de contactos.
 *
 * Cada nombre que aparece en las noticias es un punto; cada vínculo, una
 * línea con el color de su tipo. El mapa crece solo: cada persona nueva que
 * aparece en una nota se engancha a las que ya estaban.
 *
 * Se puede tocar un nombre para quedarse solo con su círculo cercano, y desde
 * ahí saltar a los casos donde sale.
 */
import { h, s as svg, icon, mount, toast, $, filtrosPlegables } from '../core/dom.js';
import { state, set } from '../core/store.js';
import { layout, vecinos, egoNet } from '../analysis/graph.js';
import { VINCULOS, vinculo, frasearVinculo, ESTADOS } from '../analysis/relations.js';
import { relativeLabel } from '../analysis/dates.js';

/* El color del círculo dice de qué área es la persona. */
const AREAS_MAPA = {
  famosos: 'Famosos y redes', realities: 'Realities', tv: 'TV y rating',
  musica: 'Música', judicial: 'Judicial', actualidad: 'Actualidad',
  internacional: 'Internacional',
};

const TIPO_NODO = {
  persona: { label: 'Persona', forma: 'circulo' },
  programa: { label: 'Programa', forma: 'cuadrado' },
  canal: { label: 'Canal', forma: 'cuadrado' },
  institucion: { label: 'Institución', forma: 'rombo' },
};

let vista = { foco: null, saltos: 1, tipo: 'todos', estado: 'todos', minPeso: 2 };

export function renderMapa(root) {
  const red = state.red;
  if (!red) {
    return mount(root, cabecera(), h('div', { class: 'empty' },
      icon('red', 'ico-xl'),
      h('p', {}, 'Armando el mapa de contactos…'),
      h('p', { class: 'muted' }, 'Se construye con la última recolección. Si no aparece, pulsa Actualizar ahora.')));
  }

  const g = red.graph;
  const filtrado = filtrar(g, vista);

  if (!filtrado.nodes.length) {
    return mount(root, cabecera(), controles(g, () => renderMapa(root)),
      h('div', { class: 'empty' }, h('p', {}, 'Ningún vínculo pasa este filtro.'),
        h('button', { class: 'btn', onclick: () => { vista.minPeso = 1; vista.tipo = 'todos'; vista.estado = 'todos'; vista.foco = null; renderMapa(root); } }, 'Soltar filtros')));
  }

  const W = 1100, H = 760;
  const puestos = layout(filtrado.nodes, filtrado.edges, { width: W, height: H, pasos: filtrado.nodes.length > 90 ? 200 : 320 });
  const pos = new Map(puestos.map((n) => [n.key, n]));

  const lienzo = svg('svg', {
    class: 'red-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMid meet',
    role: 'img', 'aria-label': `Mapa de ${puestos.length} nombres y ${filtrado.edges.length} vínculos`,
  });

  // Callar que faltan cien nombres haría creer que el mapa está completo.
  const aviso = filtrado.ocultos
    ? h('p', { class: 'red-aviso' },
        `Se muestran los ${filtrado.nodes.length} nombres más conectados. Quedan ${filtrado.ocultos} fuera: busca uno por nombre o sube la fuerza mínima para despejar.`)
    : null;

  const capaLineas = svg('g', { class: 'red-lineas' });
  const capaNodos = svg('g', { class: 'red-nodos' });

  for (const e of filtrado.edges) {
    const A = pos.get(e.a), B = pos.get(e.b);
    if (!A || !B) continue;
    const v = vinculo(e.type);
    const linea = svg('line', {
      x1: A.x, y1: A.y, x2: B.x, y2: B.y,
      class: `red-linea v-${v.color} e-${e.estado || 'confirmado'}`,
      'stroke-width': Math.min(1 + Math.log2(1 + e.weight) * 0.9, 6),
      dataset: { a: e.a, b: e.b },
    });
    linea.appendChild(svg('title', {},
      `${frasearVinculo(e, A.name, B.name)}\n${e.evidence || ''}`));
    capaLineas.appendChild(linea);
  }

  // Las etiquetas se colocan por orden de importancia y se omite la que
  // chocaría con una ya puesta: un mapa con nombres encimados no se lee.
  const radio = (n) => 6 + Math.min(Math.sqrt(n.menciones) * 2.1, 16);
  // Los puntos también son obstáculos: una etiqueta encima de otro nodo es
  // tan ilegible como una encima de otra etiqueta.
  const puestas = puestos.map((n) => {
    const r = radio(n) + 2;
    return { x1: n.x - r, x2: n.x + r, y1: n.y - r, y2: n.y + r };
  });
  const choca = (caja) => puestas.some((q) =>
    !(caja.x2 < q.x1 || caja.x1 > q.x2 || caja.y2 < q.y1 || caja.y1 > q.y2));
  const cabe = (n, r) => {
    const ancho = Math.min(n.name.length, 20) * 5.6 + 8;
    // Se prueba debajo y, si no cabe, encima del punto.
    for (const dy of [r + 4, -(r + 17)]) {
      const caja = { x1: n.x - ancho / 2, x2: n.x + ancho / 2, y1: n.y + dy, y2: n.y + dy + 14 };
      if (!choca(caja)) { puestas.push(caja); return dy > 0 ? r + 13 : -(r + 7); }
    }
    return null;
  };
  const porPeso = [...puestos].sort((a, b) => (b.grado + b.menciones / 4) - (a.grado + a.menciones / 4));
  const conEtiqueta = new Map();     // key → desplazamiento vertical de la etiqueta
  for (const n of porPeso) {
    const r = radio(n);
    const dy = cabe(n, r);
    if (dy != null) conEtiqueta.set(n.key, dy);
    else if (vista.foco === n.key) conEtiqueta.set(n.key, r + 13);
  }

  for (const n of puestos) {
    const r = 6 + Math.min(Math.sqrt(n.menciones) * 2.1, 16);
    const grupo = svg('g', {
      class: `red-nodo t-${n.type}${vista.foco === n.key ? ' es-foco' : ''}`,
      dataset: { key: n.key },
      tabindex: '0', role: 'button',
      'aria-label': `${n.name}, ${n.grado} vínculos, ${n.nCasos} casos`,
      onclick: () => { vista.foco = vista.foco === n.key ? null : n.key; renderMapa(root); },
      onkeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); vista.foco = vista.foco === n.key ? null : n.key; renderMapa(root); } },
    });
    grupo.appendChild(forma(n, r));
    if (conEtiqueta.has(n.key)) {
      grupo.appendChild(svg('text', { x: n.x, y: n.y + conEtiqueta.get(n.key), class: 'red-etq' }, corto(n.name)));
    }
    grupo.appendChild(svg('title', {}, `${n.name}\n${TIPO_NODO[n.type]?.label || n.type} · ${n.grado} vínculos · ${n.nCasos} casos`));
    capaNodos.appendChild(grupo);
  }

  lienzo.appendChild(capaLineas);
  lienzo.appendChild(capaNodos);

  mount(root,
    cabecera(),
    // En el teléfono estos controles empujaban el grafo a 490 px: se abría
    // el mapa y no se veía mapa. Plegados, el grafo entra en pantalla.
    filtrosPlegables(filtrosMapaActivos(), controles(g, () => renderMapa(root))),
    h('div', { class: 'red-layout' },
      h('div', { class: 'red-lienzo card' }, lienzo, aviso, leyenda(filtrado)),
      panel(g, root)));
}

function forma(n, r) {
  if (n.type === 'persona') return svg('circle', { cx: n.x, cy: n.y, r, class: `red-p a-${n.area}` });
  if (n.type === 'institucion') {
    const d = r * 1.15;
    return svg('polygon', { points: `${n.x},${n.y - d} ${n.x + d},${n.y} ${n.x},${n.y + d} ${n.x - d},${n.y}`, class: 'red-i' });
  }
  const l = r * 1.7;
  return svg('rect', { x: n.x - l / 2, y: n.y - l / 2, width: l, height: l, rx: 3, class: `red-c tn-${n.type}` });
}

const corto = (s) => (s.length > 20 ? `${s.slice(0, 19)}…` : s);

/* ── filtros ───────────────────────────────────────────────────── */

function filtrar(g, v) {
  let base = g;
  if (v.foco) base = egoNet(g, v.foco, v.saltos);

  let edges = base.edges.filter((e) => e.weight >= v.minPeso);
  // Casi seis de cada diez vínculos son solo "aparecen juntos", que no dice
  // nada: con esto se ven únicamente los que explican de qué se conocen.
  if (v.tipo === 'significan') edges = edges.filter((e) => e.type !== 'mencion' && e.type !== 'lista');
  else if (v.tipo !== 'todos') edges = edges.filter((e) => e.type === v.tipo || (v.tipo === 'familia' && e.type === 'familia_vaga'));
  if (v.estado && v.estado !== 'todos') edges = edges.filter((e) => (e.estado || 'confirmado') === v.estado);

  const vivos = new Set(edges.flatMap((e) => [e.a, e.b]));
  if (v.foco) vivos.add(v.foco);
  let nodes = base.nodes.filter((n) => vivos.has(n.key));

  // Un mapa con 200 nombres no se lee: se queda con los más conectados.
  // buildGraph ya los entrega ordenados por grado.
  const TOPE = v.foco ? 70 : 60;
  let ocultos = 0;
  if (nodes.length > TOPE) {
    const quedan = new Set(nodes.slice(0, TOPE).map((n) => n.key));
    if (v.foco) quedan.add(v.foco);
    ocultos = nodes.length - quedan.size;
    nodes = nodes.filter((n) => quedan.has(n.key));
    edges = edges.filter((e) => quedan.has(e.a) && quedan.has(e.b));

    // El corte quita aristas después de elegir los nodos, así que algunos se
    // quedaban sin ninguna: doce puntos sueltos flotando sin explicación.
    const unidos = new Set(edges.flatMap((e) => [e.a, e.b]));
    if (v.foco) unidos.add(v.foco);
    const antes = nodes.length;
    nodes = nodes.filter((n) => unidos.has(n.key));
    ocultos += antes - nodes.length;
  }
  return { nodes, edges, ocultos };
}

/* ── buscador ──────────────────────────────────────────────────── */

/** Los nombres que calzan, los más conectados primero. */
function sugerencias(g, q) {
  const t = String(q || '').trim().toLowerCase();
  if (t.length < 2) return [];
  const norm = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const n = norm(t);
  return g.nodes
    .filter((x) => norm(x.name).includes(n))
    .sort((a, b) => Number(norm(b.name).startsWith(n)) - Number(norm(a.name).startsWith(n)) || b.grado - a.grado)
    .slice(0, 6);
}

/** Centra el mapa en un nombre y deja el campo con ese nombre escrito. */
function elegir(key, redibujar) {
  vista.foco = key;
  vista.q = '';
  redibujar();
}

/** Dibuja la lista de propuestas sin volver a montar la vista entera. */
function pintarSugerencias(g, redibujar) {
  const caja = $('.red-controles .sug');
  if (!caja) return;
  caja.textContent = '';
  for (const n of sugerencias(g, vista.q)) {
    caja.appendChild(h('button', {
      class: 'sug-it', type: 'button',
      onclick: () => elegir(n.key, redibujar),
    }, n.name, h('span', { class: 'sug-n' }, `${n.grado} vínculo${n.grado === 1 ? '' : 's'}`)));
  }
}

/* ── piezas ────────────────────────────────────────────────────── */

function cabecera() {
  return h('header', { class: 'vista-head' },
    h('h1', {}, 'Mapa de contactos'),
    h('p', { class: 'lead' },
      'Quién aparece con quién en las noticias de los últimos días. El color de la línea dice de qué se conocen. ',
      'Toca un nombre para ver solo su círculo cercano.'));
}

/** Cuántos controles del mapa se apartan de su valor de fábrica. */
function filtrosMapaActivos() {
  let n = 0;
  if (vista.foco) n++;
  if (vista.tipo !== 'todos') n++;
  if (vista.estado !== 'todos') n++;
  if (vista.minPeso !== 2) n++;
  return n;
}

function controles(g, redibujar) {
  const usados = new Set(g.edges.map((e) => e.type));
  const hayVagos = g.edges.some((e) => e.type === 'mencion' || e.type === 'lista');
  const tipos = [
    ['todos', 'Todos los vínculos'],
    ...(hayVagos ? [['significan', 'Solo los que dicen algo']] : []),
    ...VINCULOS.map((v) => [v.id, vinculo(v.id).label]),
  ];

  return h('div', { class: 'red-controles' },
    // El buscador saltaba al primer parecido en cuanto había tres letras y
    // redibujaba, lo que borraba el campo: al teclear "Pamela" quedaba "ela".
    // Ahora propone y la elección es de ella.
    h('label', { class: 'campo campo-buscar' },
      h('span', { class: 'campo-etq' }, 'Buscar nombre'),
      h('input', {
        type: 'search', placeholder: 'Pamela, Canal 13…', class: 'input',
        value: vista.q || '', autocomplete: 'off',
        oninput: (e) => { vista.q = e.target.value; pintarSugerencias(g, redibujar); },
        onkeydown: (e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          const hit = sugerencias(g, vista.q)[0];
          if (hit) elegir(hit.key, redibujar);
        },
      }),
      h('div', { class: 'sug' })),
    h('label', { class: 'campo' },
      h('span', { class: 'campo-etq' }, 'Tipo de vínculo'),
      h('select', { class: 'input', onchange: (e) => { vista.tipo = e.target.value; redibujar(); } },
        tipos.filter(([id]) => id === 'todos' || id === 'significan' || usados.has(id)).map(([id, label]) =>
          h('option', { value: id, selected: vista.tipo === id }, label)))),
    h('label', { class: 'campo' },
      h('span', { class: 'campo-etq' }, `Fuerza mínima: ${vista.minPeso}`),
      h('input', {
        type: 'range', min: '1', max: '20', value: String(vista.minPeso), class: 'rango',
        oninput: (e) => { vista.minPeso = +e.target.value; redibujar(); },
      })),
    h('label', { class: 'campo' },
      h('span', { class: 'campo-etq' }, 'Certeza'),
      h('select', { class: 'input', onchange: (e) => { vista.estado = e.target.value; redibujar(); } },
        [['todos', 'Confirmados y presuntos'], ['confirmado', 'Solo confirmados'], ['presunto', 'Solo presuntos']]
          .map(([v, l]) => h('option', { value: v, selected: (vista.estado || 'todos') === v }, l)))),
    vista.foco && h('label', { class: 'campo' },
      h('span', { class: 'campo-etq' }, 'Alcance'),
      h('select', { class: 'input', onchange: (e) => { vista.saltos = +e.target.value; redibujar(); } },
        [['1', 'Contactos directos'], ['2', 'Contactos de contactos']].map(([v, l]) =>
          h('option', { value: v, selected: String(vista.saltos) === v }, l)))),
    vista.foco && h('button', { class: 'btn', onclick: () => { vista.foco = null; redibujar(); } }, icon('x'), 'Ver todo el mapa'));
}

/**
 * La leyenda explica lo que está en pantalla, no el catálogo entero.
 *
 * Antes listaba los once tipos de vínculo aunque el mapa dibujara cuatro, y
 * "Familia" salía dos veces, porque familia y familia_vaga comparten etiqueta.
 */
function leyenda(dibujado) {
  const tipos = new Set(dibujado.edges.map((e) => e.type));
  const formas = new Set(dibujado.nodes.map((n) => n.type));
  const hayPresunto = dibujado.edges.some((e) => (e.estado || 'confirmado') === 'presunto');
  const areas = new Set(dibujado.nodes.filter((n) => n.type === 'persona').map((n) => n.area).filter(Boolean));

  const vistos = new Set();
  const lineas = VINCULOS
    .filter((v) => v.id !== 'mencion' && tipos.has(v.id))
    .filter((v) => { const l = vinculo(v.id).label; if (vistos.has(l)) return false; vistos.add(l); return true; })
    .map((v) => h('span', { class: 'ley' }, h('i', { class: `ley-linea v-${v.color}` }), vinculo(v.id).label));

  return h('div', { class: 'red-leyenda' },
    lineas,
    tipos.has('mencion') ? h('span', { class: 'ley' }, h('i', { class: 'ley-linea v-gris' }), 'Aparecen juntos') : null,
    hayPresunto ? h('span', { class: 'ley sep' }, h('i', { class: 'ley-linea v-gris e-presunto' }), 'Presunto') : null,
    formas.has('persona') ? h('span', { class: 'ley sep' }, h('i', { class: 'ley-forma f-circulo' }), 'Persona') : null,
    (formas.has('programa') || formas.has('canal')) ? h('span', { class: 'ley' }, h('i', { class: 'ley-forma f-cuadrado' }), 'Programa o canal') : null,
    formas.has('institucion') ? h('span', { class: 'ley' }, h('i', { class: 'ley-forma f-rombo' }), 'Institución') : null,

    // El color del círculo venía sin explicar: había puntos violetas, verdes
    // y naranjos en un mapa cuya leyenda solo decía "Persona".
    areas.size ? h('span', { class: 'ley-sep-txt' }, 'Color del punto:') : null,
    [...areas].map((a) => h('span', { class: 'ley' },
      h('i', { class: `ley-punto a-${a}` }), AREAS_MAPA[a] || a)));
}

function panel(g, root) {
  if (!vista.foco) {
    const top = g.nodes.filter((n) => n.type === 'persona').slice(0, 14);
    return h('aside', { class: 'red-panel' },
      h('div', { class: 'card' },
        h('h3', { class: 'card-tit' }, 'Los más conectados'),
        h('p', { class: 'muted sm' }, 'Quien aparece en más historias, con más gente alrededor.'),
        h('ol', { class: 'rank' }, top.map((n) =>
          h('li', { onclick: () => { vista.foco = n.key; renderMapa(root); } },
            h('span', { class: 'rank-n' }, n.name),
            h('span', { class: 'rank-v' }, `${n.grado} vínculos`))))),
      h('div', { class: 'card' },
        h('h3', { class: 'card-tit' }, 'Cómo leerlo'),
        h('ul', { class: 'nota-lista' },
          h('li', {}, 'El tamaño del punto es cuánto se habla de esa persona.'),
          h('li', {}, 'El grosor de la línea es cuántas veces aparecieron relacionados.'),
          h('li', {}, 'El color dice de qué: pelea, disculpa, pareja, familia, trabajo o causa legal.'),
          h('li', {}, 'La plataforma lee el lenguaje de la nota. Si no reconoce el verbo, la línea queda gris y dice solo que aparecen juntos.'))));
  }

  const n = g.nodes.find((x) => x.key === vista.foco);
  if (!n) { vista.foco = null; return h('aside', { class: 'red-panel' }); }
  const vec = vecinos(g, n.key);
  const casos = (state.feed?.clusters || []).filter((c) => n.casos.includes(c.id));

  return h('aside', { class: 'red-panel' },
    h('div', { class: 'card ficha-persona' },
      h('span', { class: 'kicker' }, TIPO_NODO[n.type]?.label || n.type),
      h('h2', {}, n.name),
      h('div', { class: 'chips' },
        h('span', { class: 'chip' }, `${n.grado} vínculos`),
        h('span', { class: 'chip' }, `${n.nCasos} casos`),
        h('span', { class: 'chip' }, `${n.menciones} menciones`),
        n.protagonista > 0 && h('span', { class: 'chip chip-on' }, `protagonista ${n.protagonista}×`)),
      h('p', { class: 'muted sm' }, `Visto por primera vez ${relativeLabel(n.primero)} · última vez ${relativeLabel(n.ultimo)}`)),

    h('div', { class: 'card' },
      h('h3', { class: 'card-tit' }, 'De qué se conocen'),
      vec.length
        ? h('ul', { class: 'vinc-lista' }, vec.slice(0, 16).map(({ node, edge }) => {
            const v = vinculo(edge.type);
            const est = ESTADOS[edge.estado] || ESTADOS.confirmado;
            const otro = edge.a === n.key ? n.name : node.name;
            const esto = edge.a === n.key ? node.name : n.name;
            return h('li', { class: `vinc ${est.clase}` },
              h('button', { class: 'vinc-nombre', onclick: () => { vista.foco = node.key; renderMapa(root); } }, node.name),
              h('span', { class: `vinc-tipo v-${v.color}` }, v.label),
              est.label && h('span', { class: `vinc-estado ${est.clase}` }, est.label),
              edge.disputado && h('span', { class: 'vinc-estado es-disputado' }, 'hay versiones distintas'),
              // La frase dirigida: no es lo mismo demandar que ser demandado.
              h('p', { class: 'vinc-frase' }, frasearVinculo(edge, otro, esto)),
              edge.evidence && h('p', { class: 'vinc-prueba' }, `"${edge.evidence}"`),
              h('span', { class: 'vinc-meta' }, `${edge.nCasos} caso${edge.nCasos > 1 ? 's' : ''} · ${edge.medios.slice(0, 2).join(', ')}`));
          }))
        : h('p', { class: 'muted' }, 'Sin vínculos con el filtro actual.')),

    casos.length && h('div', { class: 'card' },
      h('h3', { class: 'card-tit' }, 'Sale en estos casos'),
      h('ul', { class: 'mini-casos' }, casos.slice(0, 10).map((c) => {
        const lead = (state.feed?.items || []).find((i) => i.id === c.leadId);
        return h('li', {},
          h('a', { href: `#/caso/${c.id}` }, lead?.title || c.id),
          h('span', { class: 'mini-meta' }, `${lead?.sourceName || ''} · ${relativeLabel(c.latest)}`));
      }))));
}
