/**
 * relations.js — de qué se conoce una persona con otra.
 *
 * Lee cada oración de la nota, busca dos entidades nombradas dentro de ella y
 * clasifica el vínculo por el lenguaje que las une. No inventa: si no reconoce
 * el verbo, el vínculo queda como "aparecen juntos" y se dice así.
 *
 * El resultado alimenta el mapa de contactos: cada tipo de vínculo tiene su
 * color, y la arista guarda la frase donde se vio, para poder mostrarla.
 */
import { clean, fold, sentences, truncate } from './text.js';

/* ── tipos de vínculo ──────────────────────────────────────────────
   El orden importa: se evalúa de arriba abajo y gana el primero que
   calza, así "demandó" pesa más que "enfrentó" aunque aparezcan juntos. */
export const VINCULOS = [
  {
    id: 'legal',
    label: 'Causa legal',
    verbo: 'tiene causa con',
    color: 'ambar',
    peso: 5,
    rx: /\b(demand[óoa]\w*|querell\w+|denunci[óoa]\w*|acus\w+ (?:formal|penal)\w*|juicio|tribunal\w*|fiscal[íi]a|querellante|sobresei\w+|conden[óoa]\w*|absolv\w+|multa\w*|orden de alejamiento|medida cautelar|demanda)\b/i,
  },
  {
    id: 'conflicto',
    label: 'Conflicto',
    verbo: 'está enfrentado con',
    color: 'coral',
    peso: 4,
    rx: /\b(pele[óoa]\w*|pelea\w*|enfrent\w+|encar[óoa]\w*|fun[óoa]\w*|funa\w*|arremet\w+|descarg[óoa]\w* contra|critic[óoa]\w*|trat[óoa]\w* de \w+|acus[óoa]\w*|emplaz[óoa]\w*|disparad\w+ contra|lanz[óoa]\w* contra|respond\w+ a|replic[óoa]\w*|desminti[óoa]\w*|dej[óoa]\w* en rid[íi]culo|tir[óoa]\w* \w+ contra|quiebre|tensi[óo]n|discusi[óo]n|rencilla|polémica con|conflicto)\b/i,
  },
  {
    id: 'reconciliacion',
    label: 'Disculpa o acercamiento',
    verbo: 'se reconcilió con',
    color: 'verde',
    // Pesa más que el conflicto a propósito: si una nota dice que pelearon y
    // que después se disculparon, el estado al día de hoy es la disculpa.
    peso: 6,
    rx: /\b(disculp\w+|perd[óo]n\w*|reconcili\w+|lim[óoa]\w* asperezas|hicieron las paces|pidi[óo] perd[óo]n|acept[óoa]\w* las disculpas|aclararon)\b/i,
  },
  {
    id: 'romance',
    label: 'Vínculo sentimental',
    verbo: 'tiene o tuvo relación con',
    color: 'rosa',
    peso: 5,
    rx: /\b(pareja|pololo|polola|pololea\w*|pololeo|novi[oa]s?|romance|relaci[óo]n sentimental|amor[íi]o|matrimonio|cas[óoa]\w*|esposo|esposa|marido|c[óo]nyuge|separaci[óo]n|separ[óoa]\w*|divorci\w+|ex\s+(?:pareja|polola|pololo|marido|esposa|esposo|mujer)|infidelidad|enga[ñn][óo]|affaire|salen juntos|est[áa]n juntos)\b/i,
  },
  {
    id: 'familia',
    label: 'Familia',
    verbo: 'es familia de',
    color: 'violeta',
    peso: 7,
    rx: /\b(hij[oa]s?|madre|padre|mam[áa]|pap[áa]|herman[oa]s?|sobrin[oa]s?|prim[oa]s?|niet[oa]s?|abuel[oa]s?|cu[ñn]ad[oa]s?|suegr[oa]s?|yern[o]|nuera|t[íi][oa]s?|famili\w+)\b/i,
  },
  {
    id: 'trabajo',
    label: 'Trabajan juntos',
    verbo: 'trabaja con',
    color: 'cian',
    peso: 2,
    rx: /\b(compa[ñn]er[oa]s?|conduc\w+|anim\w+|co-?anim\w+|panelista\w*|elenco|equipo|particip\w+|fich[óoa]\w*|contrat\w+|grab\w+ con|debut\w+|integra\w*|jurado|entrevist[óoa]\w*|invit[óoa]\w*|colabor\w+|dueto|cant\w+ con|estren\w+)\b/i,
  },
  {
    id: 'apoyo',
    label: 'Apoyo público',
    verbo: 'apoyó a',
    color: 'verde',
    peso: 3,
    rx: /\b(defend\w+|defensa de|respald[óoa]\w*|apoy[óoa]\w*|felicit[óoa]\w*|agradec\w+|elogi[óoa]\w*|aplaud\w+|salud[óoa]\w*)\b/i,
  },
  {
    id: 'mencion',
    label: 'Aparecen juntos',
    verbo: 'aparece junto a',
    color: 'gris',
    peso: 1,
    rx: null,
  },
];

const PORID = new Map(VINCULOS.map((v) => [v.id, v]));
export const vinculo = (id) => PORID.get(id) || PORID.get('mencion');

/* ── claves de entidad ─────────────────────────────────────────── */

/** Identificador estable de una entidad, para unir menciones entre notas. */
export function entityKey(e) {
  if (!e) return null;
  if (e.type === 'persona') return `persona:${fold(e.name)}`;
  return `${e.type}:${e.id || fold(e.name)}`;
}

/** Todas las entidades de una nota, aplanadas y con su clave. */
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

/* ── extracción ────────────────────────────────────────────────── */

/**
 * Vínculos que se ven dentro de UNA nota.
 * @returns {Array<{a,b,type,evidence,weight}>}
 */
export function extractRelations({ title = '', summary = '', body = '', brief = {} } = {}) {
  const entidades = entityList(brief);
  if (entidades.length < 2) return [];

  const texto = clean([title, summary, body].filter(Boolean).join('. '));
  const frases = sentences(texto);
  // El titular pesa el doble: si dos nombres comparten titular, el vínculo es central.
  const tramos = [{ t: clean(title), peso: 2 }, ...frases.map((t) => ({ t, peso: 1 }))];

  const found = new Map();

  for (const { t, peso } of tramos) {
    if (!t || t.length < 12) continue;
    const ft = fold(t);

    // Qué entidades caen en esta frase, y en qué posición.
    const dentro = [];
    for (const e of entidades) {
      const alias = aliases(e);
      let pos = -1;
      for (const a of alias) {
        const i = ft.indexOf(a);
        if (i >= 0 && (pos < 0 || i < pos)) pos = i;
      }
      if (pos >= 0) dentro.push({ e, pos });
    }
    if (dentro.length < 2) continue;
    dentro.sort((x, y) => x.pos - y.pos);

    for (let i = 0; i < dentro.length; i++) {
      for (let j = i + 1; j < dentro.length; j++) {
        const A = dentro[i], B = dentro[j];
        if (A.e.key === B.e.key) continue;
        // Dos entidades muy separadas en una frase larga rara vez se relacionan.
        if (B.pos - A.pos > 220) continue;

        const entre = t.slice(
          Math.max(0, Math.round(A.pos * (t.length / ft.length))),
          Math.min(t.length, Math.round(B.pos * (t.length / ft.length)) + 90)
        );
        const tipo = classify(entre) || classify(t) || 'mencion';

        const [k1, k2] = [A.e.key, B.e.key].sort();
        const id = `${k1}|${k2}`;
        const prev = found.get(id);
        const w = (PORID.get(tipo)?.peso || 1) * peso;

        if (!prev) {
          found.set(id, { a: k1, b: k2, type: tipo, evidence: truncate(clean(t), 180), weight: w, hits: 1 });
        } else {
          prev.hits++;
          prev.weight += w;
          // Gana el vínculo más específico visto hasta ahora.
          if ((PORID.get(tipo)?.peso || 1) > (PORID.get(prev.type)?.peso || 1)) {
            prev.type = tipo;
            prev.evidence = truncate(clean(t), 180);
          }
        }
      }
    }
  }

  return [...found.values()];
}

/** Formas en que puede escribirse una entidad dentro del texto. */
function aliases(e) {
  const base = fold(e.name);
  const out = new Set([base]);
  if (e.type === 'persona') {
    const partes = base.split(/\s+/).filter((p) => p.length > 2 && !/^(de|del|la|las|los|da|di|van|von|y)$/.test(p));
    // El apellido solo basta cuando es largo y poco común en el idioma.
    if (partes.length >= 2) {
      const ap = partes[partes.length - 1];
      if (ap.length >= 5) out.add(ap);
    }
  }
  return [...out];
}

function classify(trozo = '') {
  let mejor = null;
  for (const v of VINCULOS) {
    if (!v.rx || !v.rx.test(trozo)) continue;
    if (!mejor || v.peso > mejor.peso) mejor = v;
  }
  return mejor ? mejor.id : null;
}
