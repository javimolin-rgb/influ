/**
 * graph.js — el mapa de contactos.
 *
 * Junta todas las notas y arma una sola red: cada persona, programa, canal o
 * institución es un nodo; cada vez que dos aparecen relacionados en una nota,
 * se dibuja una arista con el color del tipo de vínculo.
 *
 * Trae además el acomodo de la red (force layout) escrito a mano, para que el
 * navegador no tenga que descargar ninguna librería.
 */
import { fold } from './text.js';
import { extractRelations, entityList, vinculo } from './relations.js';

/* ── canonizar nombres ─────────────────────────────────────────── */

/**
 * La misma persona se escribe distinto en cada medio. Antes de armar la red
 * hay que decidir un nombre único por persona, o el mapa muestra a "Rodrigo
 * Gallina" y "Gallina Avilés" como dos nodos distintos.
 */
/**
 * Distancia de edición con transposición, cortada en 1.
 *
 * Los medios escriben mal los apellidos y cada errata creaba una persona
 * nueva: "Claudia Schmitd" y "Claudia Schmidt" salían como dos nombres en el
 * reparto de la misma historia.
 */
function aUnaLetra(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;

  if (la === lb) {
    const d = [];
    for (let i = 0; i < la; i++) if (a[i] !== b[i]) { d.push(i); if (d.length > 2) return false; }
    if (d.length <= 1) return true;
    // Dos letras cambiadas solo vale si están pegadas y son un intercambio.
    const [i, j] = d;
    return j === i + 1 && a[i] === b[j] && a[j] === b[i];
  }

  // Una letra de más: el más corto tiene que estar dentro del más largo.
  const [corto, largo] = la < lb ? [a, b] : [b, a];
  let i = 0, j = 0, saltos = 0;
  while (i < corto.length && j < largo.length) {
    if (corto[i] === largo[j]) { i++; j++; continue; }
    if (++saltos > 1) return false;
    j++;
  }
  return true;
}

/** Misma persona escrita con una errata: mismo pila, apellido casi igual. */
function mismaPersonaConErrata(partes, pg) {
  if (partes.length < 2 || pg.length < 2) return false;
  if (partes[0] !== pg[0] || partes[0].length < 4) return false;
  const apA = partes[partes.length - 1], apB = pg[pg.length - 1];
  if (apA.length < 5 || apB.length < 5 || apA === apB) return false;
  return aUnaLetra(apA, apB);
}

export function canonicalizar(nombres = []) {
  const lista = [...nombres].sort((a, b) => b.menciones - a.menciones || b.name.length - a.name.length);
  const canon = new Map();     // clave original → clave canónica
  const dueños = [];           // representantes elegidos

  for (const n of lista) {
    const f = fold(n.name);
    const partes = f.split(/\s+/).filter((w) => w.length > 2 && !CONECT.has(w));

    const match = dueños.find((d) => {
      const g = fold(d.name);
      if (g === f) return true;
      if (g.includes(f) || f.includes(g)) return true;
      const pg = g.split(/\s+/).filter((w) => w.length > 2 && !CONECT.has(w));
      // Dos palabras largas en común: mismo nombre y mismo apellido.
      const comunes = partes.filter((w) => pg.includes(w) && w.length > 3);
      if (comunes.length >= 2) return true;
      // Trozos que se encadenan: "Rodrigo Gallina" + "Gallina Avilés".
      if (partes.length >= 2 && pg.length >= 2) {
        if (partes[partes.length - 1] === pg[0] && partes[partes.length - 1].length >= 5) return true;
        if (pg[pg.length - 1] === partes[0] && partes[0].length >= 5) return true;
        // Apodo cariñoso: mismo apellido y el nombre de pila es un recorte
        // del otro. "Cami Andrade" es "Camila Andrade".
        const apA = partes[partes.length - 1], apB = pg[pg.length - 1];
        if (mismaPersonaConErrata(partes, pg)) return true;
        if (apA === apB && apA.length >= 4) {
          const n1 = partes[0], n2 = pg[0];
          if (n1.length >= 3 && n2.length >= 3 && (n1.startsWith(n2) || n2.startsWith(n1))) return true;
        }
      }
      return false;
    });

    if (match) {
      canon.set(n.key, match.key);
      match.menciones += n.menciones;
      // Se queda la forma más larga: suele ser el nombre completo.
      if (n.name.split(/\s+/).length > match.name.split(/\s+/).length) match.name = n.name;
    } else {
      const d = { ...n };
      dueños.push(d);
      canon.set(n.key, d.key);
    }
  }

  return { canon, dueños };
}

const CONECT = new Set(['de', 'del', 'la', 'las', 'los', 'da', 'di', 'van', 'von', 'y']);

/* ── construcción de la red ────────────────────────────────────── */

export function buildGraph(items = [], clusters = [], { minGrado = 1 } = {}) {
  const porItem = new Map(items.map((i) => [i.id, i]));
  const clusterDe = new Map();
  for (const c of clusters) for (const id of c.itemIds || []) clusterDe.set(id, c);

  // 1. Censo de entidades.
  const censo = new Map();
  for (const it of items) {
    for (const e of entityList(it.brief || {})) {
      const prev = censo.get(e.key);
      if (prev) { prev.menciones += e.count || 1; }
      else censo.set(e.key, { key: e.key, name: e.name, type: e.type, menciones: e.count || 1 });
    }
  }

  // 2. Un nombre por persona.
  const personas = [...censo.values()].filter((e) => e.type === 'persona');
  const { canon } = canonicalizar(personas);
  const clave = (k) => canon.get(k) || k;

  // 3. Nodos.
  const nodes = new Map();
  for (const it of items) {
    const cl = clusterDe.get(it.id);
    for (const e of entityList(it.brief || {})) {
      const k = clave(e.key);
      let n = nodes.get(k);
      if (!n) {
        n = {
          key: k, name: e.name, type: e.type, tipo: e.tipo || null,
          menciones: 0, notas: 0, casos: new Set(), areas: new Map(),
          primero: it.published, ultimo: it.published, protagonista: 0,
        };
        nodes.set(k, n);
      }
      if (e.name.split(/\s+/).length > n.name.split(/\s+/).length) n.name = e.name;
      n.menciones += e.count || 1;
      n.notas++;
      if (cl) n.casos.add(cl.id);
      const a = it.area || 'famosos';
      n.areas.set(a, (n.areas.get(a) || 0) + 1);
      if (it.published < n.primero) n.primero = it.published;
      if (it.published > n.ultimo) n.ultimo = it.published;
      const prot = it.brief?.entities?.protagonist;
      if (prot && clave(`persona:${fold(prot.name)}`) === k) n.protagonista++;
    }
  }

  // 4. Aristas.
  const edges = new Map();
  for (const it of items) {
    const cl = clusterDe.get(it.id);
    for (const r of extractRelations(it)) {
      const a = clave(r.a), b = clave(r.b);
      if (a === b) continue;
      // Al canonizar los nombres el orden alfabético puede darse vuelta, y
      // con él la dirección: "Maripán demandó a Tuitera" no es lo mismo al
      // revés. Por eso la dirección se gira junto con las claves.
      const invertir = a > b;
      const [k1, k2] = invertir ? [b, a] : [a, b];
      const dir = r.dir ? (invertir ? (r.dir === 'ab' ? 'ba' : 'ab') : r.dir) : null;
      const primero = r.primero ? clave(r.primero) : null;

      const id = `${k1}|${k2}`;
      let e = edges.get(id);
      if (!e) {
        e = {
          id, a: k1, b: k2, type: r.type, dir, estado: r.estado || 'confirmado', primero,
          weight: 0, hits: 0, evidence: r.evidence, casos: new Set(), medios: new Set(),
          estados: new Set(),
        };
        edges.set(id, e);
      }
      e.weight += r.weight;
      e.hits += r.hits || 1;
      if (cl) e.casos.add(cl.id);
      e.medios.add(it.sourceName);
      e.estados.add(r.estado || 'confirmado');

      // Se queda el vínculo más específico; a igualdad, el que esté confirmado.
      const masEspecifico = vinculo(r.type).peso > vinculo(e.type).peso;
      const igualYMasFirme = r.type === e.type && e.estado !== 'confirmado' && r.estado === 'confirmado';
      if (masEspecifico || igualYMasFirme) {
        e.type = r.type; e.dir = dir; e.estado = r.estado || 'confirmado';
        e.primero = primero; e.evidence = r.evidence;
      }
    }
  }

  // 5. Grado y poda.
  const grado = new Map();
  for (const e of edges.values()) {
    grado.set(e.a, (grado.get(e.a) || 0) + 1);
    grado.set(e.b, (grado.get(e.b) || 0) + 1);
  }

  const vivos = new Set();
  for (const [k, n] of nodes) if ((grado.get(k) || 0) >= minGrado) vivos.add(k);

  const nodeList = [...nodes.values()]
    .filter((n) => vivos.has(n.key))
    .map((n) => ({
      key: n.key, name: n.name, type: n.type, tipo: n.tipo,
      menciones: n.menciones, notas: n.notas,
      casos: [...n.casos], nCasos: n.casos.size,
      grado: grado.get(n.key) || 0,
      area: [...n.areas.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'famosos',
      primero: n.primero, ultimo: n.ultimo,
      protagonista: n.protagonista,
    }))
    .sort((a, b) => b.grado - a.grado || b.menciones - a.menciones);

  const edgeList = [...edges.values()]
    .filter((e) => vivos.has(e.a) && vivos.has(e.b))
    .map((e) => ({
      id: e.id, a: e.a, b: e.b, type: e.type,
      dir: e.dir || null, estado: e.estado || 'confirmado', primero: e.primero || null,
      // Si un medio lo afirma y otro lo desmiente, hay que poder decirlo.
      disputado: e.estados.size > 1,
      weight: Math.round(e.weight), hits: e.hits,
      evidence: e.evidence,
      casos: [...e.casos], nCasos: e.casos.size,
      medios: [...e.medios],
    }))
    .sort((a, b) => b.weight - a.weight);

  return { nodes: nodeList, edges: edgeList };
}

/* ── acomodo de la red ─────────────────────────────────────────── */

/**
 * Force layout escrito a mano: repulsión entre todos, resortes en las
 * aristas y un tirón suave al centro. Determinista: la misma red siempre
 * queda igual, así el mapa no "salta" entre visitas.
 */
export function layout(nodes, edges, { width = 1000, height = 700, pasos = 320 } = {}) {
  const N = nodes.length;
  if (!N) return [];

  const idx = new Map(nodes.map((n, i) => [n.key, i]));
  const P = nodes.map((n, i) => {
    // Semilla fija a partir del nombre: sin azar, sin saltos entre cargas.
    const h = hash(n.key);
    const ang = (h % 1000) / 1000 * Math.PI * 2;
    const rad = 0.18 + ((h >> 10) % 1000) / 1000 * 0.42;
    return { x: width / 2 + Math.cos(ang) * width * rad, y: height / 2 + Math.sin(ang) * height * rad, vx: 0, vy: 0 };
  });

  const E = edges
    .map((e) => ({ s: idx.get(e.a), t: idx.get(e.b), w: Math.min(e.weight, 40) }))
    .filter((e) => e.s != null && e.t != null);

  const masa = nodes.map((n) => 1 + Math.log2(1 + n.grado));
  const kRep = 2600;
  const kAtr = 0.0075;
  const centro = 0.0022;

  for (let paso = 0; paso < pasos; paso++) {
    const enfria = 1 - paso / pasos;

    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        let dx = P[i].x - P[j].x, dy = P[i].y - P[j].y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1) { dx = ((i * 31 + j) % 7) - 3; dy = ((i * 17 + j) % 7) - 3; d2 = dx * dx + dy * dy || 1; }
        if (d2 > 520 * 520) continue;                   // lejos: se ignoran
        const f = (kRep * masa[i] * masa[j]) / d2;
        const d = Math.sqrt(d2);
        P[i].vx += (dx / d) * f; P[i].vy += (dy / d) * f;
        P[j].vx -= (dx / d) * f; P[j].vy -= (dy / d) * f;
      }
    }

    for (const e of E) {
      const dx = P[e.t].x - P[e.s].x, dy = P[e.t].y - P[e.s].y;
      const d = Math.hypot(dx, dy) || 1;
      const ideal = 120 - Math.min(e.w, 30) * 1.6;
      const f = kAtr * (d - ideal) * (1 + Math.log2(1 + e.w) * 0.35);
      P[e.s].vx += (dx / d) * f * 40; P[e.s].vy += (dy / d) * f * 40;
      P[e.t].vx -= (dx / d) * f * 40; P[e.t].vy -= (dy / d) * f * 40;
    }

    for (let i = 0; i < N; i++) {
      P[i].vx += (width / 2 - P[i].x) * centro;
      P[i].vy += (height / 2 - P[i].y) * centro;
      P[i].x += Math.max(-22, Math.min(22, P[i].vx * 0.08 * enfria));
      P[i].y += Math.max(-22, Math.min(22, P[i].vy * 0.08 * enfria));
      P[i].vx *= 0.82; P[i].vy *= 0.82;
    }
  }

  // Encaja todo dentro del lienzo.
  const xs = P.map((p) => p.x), ys = P.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const m = 56;
  const sx = (width - m * 2) / Math.max(1, maxX - minX);
  const sy = (height - m * 2) / Math.max(1, maxY - minY);
  // Una red chica (el círculo de una sola persona) puede crecer más: si no,
  // quedan ocho puntos apretados en medio de un lienzo vacío.
  const tope = nodes.length <= 12 ? 3.2 : nodes.length <= 28 ? 2.3 : 1.6;
  const s = Math.min(sx, sy, tope);

  return nodes.map((n, i) => ({
    ...n,
    x: m + (P[i].x - minX) * s + (width - m * 2 - (maxX - minX) * s) / 2,
    y: m + (P[i].y - minY) * s + (height - m * 2 - (maxY - minY) * s) / 2,
  }));
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

/** Los vecinos directos de un nodo, con el vínculo que los une. */
export function vecinos(graph, key) {
  const out = [];
  for (const e of graph.edges) {
    if (e.a === key) out.push({ key: e.b, edge: e });
    else if (e.b === key) out.push({ key: e.a, edge: e });
  }
  const byKey = new Map(graph.nodes.map((n) => [n.key, n]));
  return out
    .map((o) => ({ ...o, node: byKey.get(o.key) }))
    .filter((o) => o.node)
    .sort((a, b) => b.edge.weight - a.edge.weight);
}

/** Sub-red alrededor de una persona, hasta cierta distancia. */
export function egoNet(graph, key, saltos = 1) {
  const dentro = new Set([key]);
  let frente = [key];
  for (let d = 0; d < saltos; d++) {
    const siguiente = [];
    for (const k of frente) {
      for (const e of graph.edges) {
        if (e.a === k && !dentro.has(e.b)) { dentro.add(e.b); siguiente.push(e.b); }
        else if (e.b === k && !dentro.has(e.a)) { dentro.add(e.a); siguiente.push(e.a); }
      }
    }
    frente = siguiente;
  }
  return {
    nodes: graph.nodes.filter((n) => dentro.has(n.key)),
    edges: graph.edges.filter((e) => dentro.has(e.a) && dentro.has(e.b)),
  };
}
