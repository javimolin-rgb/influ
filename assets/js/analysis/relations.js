/**
 * relations.js — de qué se conoce una persona con otra.
 *
 * La regla de oro: el vínculo solo vale si el lenguaje que lo nombra está
 * ENTRE los dos nombres. "Pancha Merino pide disculpas a Cami Andrade tras
 * dichos sobre la muerte de su padre" relaciona a las dos por la disculpa,
 * no por el padre: la palabra "padre" viene después del segundo nombre y por
 * eso no cuenta.
 *
 * Tres cosas más que hace y que un buscador de palabras sueltas no hace:
 *
 *  1. Distingue listas de relaciones. "Luz Valdivieso, María José Prieto y
 *     Belén Soto le manifestaron su apoyo" es una lista de tres que apoyan a
 *     una cuarta persona: entre ellas no hay vínculo de apoyo.
 *
 *  2. Guarda la dirección. No es lo mismo que Maripán demande a Carmen
 *     Tuitera que al revés, y en cámara se dice distinto.
 *
 *  3. Marca el estado. Un romance desmentido y un romance confirmado no se
 *     cuentan igual, y la Guía lo pide: "habría", "supuesto" y "trascendió"
 *     bajan la confianza.
 */
import { clean, fold, sentences, truncate } from './text.js';

/* ── tipos de vínculo ───────────────────────────────────────────
   `peso` desempata cuando una frase dispara más de uno: gana el más
   específico. `verbo` es la forma dirigida, para decirlo en voz alta. */
export const VINCULOS = [
  {
    id: 'familia', label: 'Familia', color: 'violeta', peso: 7,
    verbo: 'es familia de', simetrico: true,
    rx: /\b(hij[oa]s?|madre|padre|mam[áa]|pap[áa]|herman[oa]s?|sobrin[oa]s?|prim[oa]s?|niet[oa]s?|abuel[oa]s?|cu[ñn]ad[oa]s?|suegr[oa]s?|yerno|nuera|t[íi][oa]s?|hijastr[oa]|padrastro|madrastra)\b/i,
  },
  {
    id: 'romance', label: 'Vínculo sentimental', color: 'rosa', peso: 6,
    verbo: 'tiene o tuvo relación con', simetrico: true,
    rx: /\b(pareja|polol[oa]s?|pololea\w*|pololeo|novi[oa]s?|romance|relaci[óo]n sentimental|amor[íi]o|matrimonio|cas[óo]\\b|casad[oa]s?|casamiento|casarse|esposos?|esposa|marido|c[óo]nyuge|separaci[óo]n|separ[óoa]\w*|divorci\w+|ex\s+(?:pareja|polola|pololo|marido|esposa|esposo|mujer)|infidelidad|enga[ñn][óo]|affaire|salen juntos|est[áa]n juntos|a los besos|vinculad[oa] (?:amorosa|sentimental)\w*)\b/i,
  },
  {
    id: 'reconciliacion', label: 'Disculpa o acercamiento', color: 'verde', peso: 6,
    // Pesa más que el conflicto a propósito: si pelearon y después se
    // disculparon, el estado de hoy es la disculpa.
    verbo: 'se disculpó con', simetrico: false,
    rx: /\b(disculp\w+|perd[óo]n\w*|reconcili\w+|lim[óoa]\w* asperezas|hicieron las paces|pidi[óo] perd[óo]n|acept[óoa]\w* las disculpas|aclararon|mea culpa|retract\w+)\b/i,
  },
  {
    id: 'legal', label: 'Causa legal', color: 'ambar', peso: 5,
    verbo: 'tiene causa contra', simetrico: false,
    rx: /\b(demand[óoa]\w*|demanda|querell\w+|denunci[óoa]\w*|denuncia|acci[óo]n legal|juicio|tribunal\w*|fiscal[íi]a|querellante|sobresei\w+|conden[óoa]\w*|absolv\w+|multa\w*|orden de alejamiento|medida cautelar|injurias|calumnias|formaliz\w+|imputad[oa])\b/i,
  },
  {
    id: 'conflicto', label: 'Conflicto', color: 'coral', peso: 4,
    verbo: 'se enfrentó a', simetrico: false,
    rx: /\b(pele[óoa]\w*|pelea\w*|enfrent\w+|encar[óoa]\w*|fun[óoa]\w*|funa\w*|arremet\w+|descarg[óoa]\w* contra|critic[óoa]\w*|acus[óoa]\w*|emplaz[óoa]\w*|lanz[óoa]\w* contra|replic[óoa]\w*|desminti[óoa]\w*|dej[óoa]\w* en rid[íi]culo|trat[óoa]\w* de|quiebre|tensi[óo]n|discusi[óo]n|discut\w+|rencilla|pol[ée]mica con|conflicto|lapid[óoa]\w*|fulmin[óoa]\w*|parar? los carros|puso en su lugar|esc[áa]ndalo con|problema con|roce con|quiebre con|encontr[óo]n con|dardo\\w* (?:a|contra)|palo\\w* (?:a|contra)|indirecta\\w* (?:a|para)|papel[óo]n con|rifirrafe)\b/i,
  },
  {
    // "la familia de X" a secas: vale menos que una disculpa o un romance
    // explícito, porque suele nombrar a terceros, no al vínculo entre los dos.
    id: 'familia_vaga', label: 'Familia', color: 'violeta', peso: 3,
    verbo: 'es familia de', simetrico: true,
    rx: /\bfamili\w+\b/i,
  },
  {
    id: 'apoyo', label: 'Apoyo público', color: 'verde', peso: 3,
    verbo: 'apoyó a', simetrico: false,
    rx: /\b(defend\w+|defensa de|respald[óoa]\w*|apoy[óoa]|apoyar\w*|manifest\w+ su apoyo|felicit[óoa]\w*|agradec\w+|elogi[óoa]\w*|aplaud\w+|salud[óoa]\w*|homenaje\w*|dedic[óoa]\w*)\b/i,
  },
  {
    id: 'trabajo', label: 'Trabajan juntos', color: 'cian', peso: 2,
    verbo: 'trabaja con', simetrico: true,
    rx: /\b(compa[ñn]er[oa]s?|conduc\w+|anim\w+|panelista\w*|elenco|equipo|particip\w+|fich[óoa]\w*|fichar?|contrat\w+|grab\w+ con|debut\w+|integra\w*|jurado|entrevist\w+|invit[óoa]\w*|colabor\w+|dueto|cant\w+ con|estren\w+|vuelve a|regres[óoa]\w*|retorn\w+|se suma a|lleg[óoa]\w* a|sali[óo] de|salida de|renunci[óoa]\w*|despid\w+|desvincul\w+|echaron|dirig\w+|entrenador?a? d|t[ée]cnico d|club|refuerzo|proyecto con|trabaj\\w+ con|sociedad con|negocio con|dueto con|reencuentro con|reuni[óo]n con|junto a|alianza con|sociedad\\w* con|profesor\\w* |alumn[oa]\\w* d|maestr[oa] d|disc[íi]pul[oa] d)\b/i,
  },
  {
    id: 'lista', label: 'Nombrados juntos', color: 'gris', peso: 1,
    verbo: 'aparece en la misma lista que', simetrico: true, rx: null,
  },
  {
    id: 'mencion', label: 'Aparecen juntos', color: 'gris', peso: 1,
    verbo: 'aparece junto a', simetrico: true, rx: null,
  },
];

const PORID = new Map(VINCULOS.map((v) => [v.id, v]));
export const vinculo = (id) => PORID.get(id === 'familia_vaga' ? 'familia' : id) || PORID.get('mencion');

/* ── estado de lo que se afirma ─────────────────────────────────
   La Guía lo pide: un romance desmentido y uno confirmado no se cuentan
   igual, y "habría" no es lo mismo que "es". */
export const ESTADOS = {
  confirmado: { label: '', nota: 'la nota lo afirma', clase: '' },
  presunto:   { label: 'presunto', nota: 'la nota usa condicional o lo da como rumor', clase: 'es-presunto' },
  desmentido: { label: 'desmentido', nota: 'alguien lo niega en la propia nota', clase: 'es-desmentido' },
};

const RX_DESMENTIDO = /\b(desminti[óoa]\w*|desmentir|niega|neg[óo]|descart[óoa]\w*|aclar[óoa]\w* que no|no es (?:cierto|efectivo|verdad)|es falso|puso pa[ñn]os fr[íi]os|sali[óo] al paso|frena\w* los rumores|termin[óoa]\w* con los rumores)\b/i;
const RX_PRESUNTO   = /\b(habr[íi]a\w*|supuest[oa]s?|presunt[oa]s?|trascendi[óo]|al parecer|se rumorea|rumor\w*|aseguran que|apuntan? a|estar[íi]a\w*|ser[íi]a\w*|tendr[íi]a\w*|no confirmad[oa]|sin confirmar|versiones? que)\b/i;

/* ── verbos recíprocos ──────────────────────────────────────────
   Si el verbo va DESPUÉS de una lista de nombres y es recíproco, la
   relación es entre los miembros de la lista: "Pamela y Gallina pelearon".
   Si no lo es, la lista es sujeto de algo que le pasa a un tercero:
   "Luz, María José y Belén le manifestaron su apoyo" — a otra persona. */
const RX_RECIPROCO = /\b(se \w+aron|se \w+ieron|\w+aron juntos|pelearon|discutieron|protagonizaron|coincidieron|comparten|compartieron|se enfrentaron|se reconciliaron|se separaron|se casaron|terminaron|son pareja|est[áa]n juntos|hicieron las paces|limaron asperezas|se conocieron|se reencontraron|se saludaron|se v[ei]eron|fueron vistos|trabajan juntos|se fueron a las manos)\b/i;

/** Lo que puede separar dos nombres de una misma enumeración. */
const RX_SEPARADOR_LISTA = /^[\s,;]*(?:y|e|junto a|junto con|además de|así como|con)?[\s,;]*$/i;

/* ── claves de entidad ──────────────────────────────────────── */

export function entityKey(e) {
  if (!e) return null;
  if (e.type === 'persona') return `persona:${fold(e.name)}`;
  return `${e.type}:${e.id || fold(e.name)}`;
}

export function entityList(brief = {}) {
  const en = brief.entities || {};
  const out = [];
  const push = (arr = [], type) => {
    for (const e of arr) {
      const ent = { ...e, type: e.type || type };
      const key = entityKey(ent);
      if (key && !out.some((o) => o.key === key)) out.push({ ...ent, key });
    }
  };
  push(en.people, 'persona');
  push(en.programas, 'programa');
  push(en.canales, 'canal');
  push(en.instituciones, 'institucion');
  return out;
}

/* ── extracción ─────────────────────────────────────────────── */

/**
 * @returns {Array<{a,b,type,dir,estado,evidence,weight,hits}>}
 *   `dir` es 'ab', 'ba' o null cuando el vínculo es simétrico.
 */
export function extractRelations({ title = '', summary = '', body = '', brief = {} } = {}) {
  const entidades = entityList(brief);
  if (entidades.length < 2) return [];

  const texto = clean([title, summary, body].filter(Boolean).join('. '));
  // El titular pesa el doble: dos nombres en un titular están relacionados.
  const tramos = [{ t: clean(title), peso: 2 }, ...sentences(texto).map((t) => ({ t, peso: 1 }))];

  const found = new Map();
  const anotar = (A, B, tipo, dir, estado, frase, peso) => {
    if (!A || !B || A.key === B.key) return;
    const invertir = A.key > B.key;
    const [k1, k2] = invertir ? [B.key, A.key] : [A.key, B.key];
    const d = dir ? (invertir ? (dir === 'ab' ? 'ba' : 'ab') : dir) : null;

    const id = `${k1}|${k2}`;
    const w = (PORID.get(tipo)?.peso || 1) * peso * (estado === 'desmentido' ? 0.5 : estado === 'presunto' ? 0.7 : 1);
    const prev = found.get(id);

    if (!prev) {
      found.set(id, {
        a: k1, b: k2, type: tipo, dir: d, estado,
        primero: A.key,                      // quién se nombra antes, para leerlo natural
        evidence: truncate(frase, 190), weight: w, hits: 1,
      });
      return;
    }
    prev.hits++;
    prev.weight += w;
    // Se queda el vínculo más específico; a igualdad, el más reciente que
    // además esté confirmado.
    const mejor = (PORID.get(tipo)?.peso || 1) > (PORID.get(prev.type)?.peso || 1);
    const igualYMasFirme = tipo === prev.type && prev.estado !== 'confirmado' && estado === 'confirmado';
    if (mejor || igualYMasFirme) {
      prev.type = tipo; prev.dir = d; prev.estado = estado; prev.primero = A.key;
      prev.evidence = truncate(frase, 190);
    }
  };

  for (const { t, peso } of tramos) {
    if (!t || t.length < 12) continue;
    const marcas = ubicar(t, entidades);
    if (marcas.length < 2) continue;

    const estado = RX_DESMENTIDO.test(t) ? 'desmentido' : RX_PRESUNTO.test(t) ? 'presunto' : 'confirmado';
    const grupos = agrupar(t, marcas);

    // 1. Entre grupos vecinos: el verbo que los separa manda, y da la dirección.
    for (let i = 0; i < grupos.length - 1; i++) {
      const G1 = grupos[i], G2 = grupos[i + 1];
      const entre = t.slice(G1.fin, G2.ini);
      if (entre.length > 190) continue;             // demasiado lejos para estar relacionados
      const bruto = clasificar(entre) || 'mencion';
      const sentido = direccion(entre);

      // "X, esposo de López, Gutiérrez precisó…" casa a X con López, no con
      // Gutiérrez. Un vínculo fuerte se aplica solo a los nombres que tocan
      // el verbo; uno débil ("hablaron con A, B y C") sí abarca la lista.
      const soloVecinos = ESTRECHOS.has(bruto);
      const desde = soloVecinos ? [G1.miembros[G1.miembros.length - 1]] : G1.miembros;
      const hasta = soloVecinos ? [G2.miembros[0]] : G2.miembros;

      for (const A of desde) for (const B of hasta) {
        const tipo = ajustarPorTipoDeEntidad(bruto, A.e, B.e, sentido);
        anotar(A.e, B.e, tipo, PORID.get(tipo)?.simetrico ? null : sentido, estado, t, peso);
      }
      // Los demás de la lista quedan nombrados, no vinculados.
      if (soloVecinos) {
        for (const A of G1.miembros) for (const B of G2.miembros) {
          if (A === desde[0] && B === hasta[0]) continue;
          anotar(A.e, B.e, 'mencion', null, estado, t, peso * 0.4);
        }
      }
    }

    // 2. Dentro de un grupo: solo si el verbo que sigue es recíproco.
    for (const G of grupos) {
      if (G.miembros.length < 2) continue;
      const despues = t.slice(G.fin, Math.min(t.length, G.fin + 140));
      const reciproco = RX_RECIPROCO.test(despues);
      const bruto = reciproco ? (clasificar(despues) || 'mencion') : 'lista';
      for (let i = 0; i < G.miembros.length; i++) {
        for (let j = i + 1; j < G.miembros.length; j++) {
          const A = G.miembros[i].e, B = G.miembros[j].e;
          anotar(A, B, ajustarPorTipoDeEntidad(bruto, A, B, null), null, estado, t, reciproco ? peso : peso * 0.5);
        }
      }
    }
  }

  return [...found.values()].map((e) => ({ ...e, weight: Math.round(e.weight * 10) / 10 }));
}

/**
 * Dónde cae cada entidad dentro de la frase.
 *
 * Primero se buscan los nombres completos y se reserva su tramo. Solo después
 * se prueba el apellido suelto, y nunca sobre un tramo ya reservado: si no,
 * "su hijo Facundo Orellana" se posaría sobre el "Orellana" de Kathy y las
 * dos personas quedarían en el mismo punto.
 */
function ubicar(frase, entidades) {
  const f = fold(frase);
  const marcas = [];
  const libre = (ini, fin) => !marcas.some((m) => ini < m.fin && fin > m.ini);

  // 1. Nombre completo.
  const pendientes = [];
  for (const e of [...entidades].sort((a, b) => b.name.length - a.name.length)) {
    const nombre = fold(e.name);
    let desde = 0, puesto = false;
    while (desde <= f.length) {
      const i = f.indexOf(nombre, desde);
      if (i < 0) break;
      if (libre(i, i + nombre.length)) { marcas.push({ e, ini: i, fin: i + nombre.length }); puesto = true; break; }
      desde = i + 1;
    }
    if (!puesto) pendientes.push(e);
  }

  // 2. Apellido suelto, solo donde no pisa a nadie.
  for (const e of pendientes) {
    for (const a of aliases(e)) {
      if (a === fold(e.name)) continue;
      let desde = 0, puesto = false;
      while (desde <= f.length) {
        const i = f.indexOf(a, desde);
        if (i < 0) break;
        if (libre(i, i + a.length)) { marcas.push({ e, ini: i, fin: i + a.length }); puesto = true; break; }
        desde = i + 1;
      }
      if (puesto) break;
    }
  }

  return marcas.sort((x, y) => x.ini - y.ini);
}

/**
 * Junta en un grupo los nombres que sólo están separados por comas y "y":
 * son una enumeración, no una relación entre ellos.
 */
function agrupar(frase, marcas) {
  const grupos = [];
  let actual = { miembros: [marcas[0]], ini: marcas[0].ini, fin: marcas[0].fin };
  for (let i = 1; i < marcas.length; i++) {
    const hueco = frase.slice(marcas[i - 1].fin, marcas[i].ini);
    if (hueco.length <= 14 && RX_SEPARADOR_LISTA.test(hueco)) {
      actual.miembros.push(marcas[i]);
      actual.fin = marcas[i].fin;
    } else {
      grupos.push(actual);
      actual = { miembros: [marcas[i]], ini: marcas[i].ini, fin: marcas[i].fin };
    }
  }
  grupos.push(actual);
  return grupos;
}

/** Formas en que puede escribirse una entidad dentro del texto. */
function aliases(e) {
  const base = fold(e.name);
  const out = new Set([base]);
  if (e.type === 'persona') {
    const partes = base.split(/\s+/).filter((p) => p.length > 2 && !/^(de|del|la|las|los|da|di|van|von|y)$/.test(p));
    if (partes.length >= 2) {
      const ap = partes[partes.length - 1];
      if (ap.length >= 5) out.add(ap);          // el apellido solo, si es largo
    }
  }
  return [...out];
}

/**
 * Quién hace y quién recibe, según la preposición que precede al segundo
 * nombre. "Maripán presentó una querella CONTRA Tuitera" va de izquierda a
 * derecha; "terminó con disculpas públicas DE Maripán" va al revés, porque
 * el que se disculpa es el que viene después del "de".
 */
function direccion(entre = '') {
  const cola = entre.toLowerCase().trimEnd();
  if (/\b(?:de|del|de la|de los|de las|por parte de)\s*$/.test(cola)) return 'ba';
  if (/\b(?:contra|a|al|hacia|con|para|sobre|en contra de)\s*$/.test(cola)) return 'ab';
  return 'ab';
}

/* Vínculos que solo tienen sentido entre dos personas. */
const SOLO_PERSONAS = new Set(['familia', 'familia_vaga', 'romance', 'reconciliacion']);

/* Vínculos tan precisos que no se reparten a una lista entera. */
const ESTRECHOS = new Set(['familia', 'familia_vaga', 'romance', 'reconciliacion', 'legal']);

/**
 * Un canal no es pariente de nadie ni se reconcilia con nadie, y un programa
 * no pelea: pelea la persona que habla de él. Cuando el tipo de entidad no
 * calza con el vínculo, se baja a algo que sí puede ser.
 */
function ajustarPorTipoDeEntidad(tipo, A, B, sentido) {
  const personaA = A.type === 'persona', personaB = B.type === 'persona';

  if (SOLO_PERSONAS.has(tipo) && !(personaA && personaB)) {
    return personaA || personaB ? 'trabajo' : 'mencion';
  }
  // El que ataca tiene que ser alguien: "Moulian arremetió contra Gran
  // Hermano" vale; "Once Stream peleó con Pamela" es un cruce de nombres.
  if (tipo === 'conflicto' || tipo === 'apoyo') {
    const sujetoEsPersona = sentido === 'ba' ? personaB : personaA;
    if (!sujetoEsPersona) return 'mencion';
  }
  return tipo;
}

/** El vínculo más específico que aparece en un trozo de texto. */
function clasificar(trozo = '') {
  if (!trozo || trozo.length < 2) return null;
  let mejor = null;
  for (const v of VINCULOS) {
    if (!v.rx || !v.rx.test(trozo)) continue;
    if (!mejor || v.peso > mejor.peso) mejor = v;
  }
  return mejor ? mejor.id : null;
}

/** Cómo se dice el vínculo en voz alta, con nombres y dirección. */
export function frasearVinculo(edge, nombreA, nombreB) {
  const v = vinculo(edge.type);
  // Con dirección manda la dirección; sin ella, el orden en que se nombran.
  const alReves = edge.dir ? edge.dir === 'ba' : edge.primero === edge.b;
  const [x, y] = alReves ? [nombreB, nombreA] : [nombreA, nombreB];
  const base = `${x} ${v.verbo} ${y}`;
  if (edge.estado === 'desmentido') return `${base} — pero está desmentido en la nota`;
  if (edge.estado === 'presunto') return `${base} — la nota lo da como presunto`;
  return base;
}
