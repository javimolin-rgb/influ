/**
 * Cruza lo que Chile busca con lo que ella ya tiene en el Radar.
 *
 * El valor no está en la lista de búsquedas: está en saber cuáles de esas
 * búsquedas NO tienen todavía un caso. Eso es un tema caliente que nadie de
 * su lista ha cubierto, o que la recolección no alcanzó, y es justo donde
 * se puede llegar primero.
 */
import { tokenSet, containment, titleCore, fold } from './text.js';

/** Palabras sin valor para emparejar: unen cosas que no tienen que ver. */
const VACIAS = new Set(['de', 'la', 'el', 'los', 'las', 'en', 'y', 'a', 'del',
  'con', 'por', 'para', 'un', 'una', 'al', 'chile', 'hoy', 'vs']);

// Con dos tercios del término presente se da por cubierto. Por debajo
// prefiere decir "no lo tienes" antes que emparejar mal: un falso
// emparejamiento esconde el hueco, que es justo lo que interesa ver.
//
// 0,65 y no 0,67: dos de tres palabras son 0,666… y con 0,67 quedaba fuera
// por tres milésimas el caso principal del Mapocho, que no dice "río".
const UMBRAL = 0.65;

const utiles = (s) => new Set([...s].filter((w) => w.length > 2 && !VACIAS.has(w)));

/**
 * @param {Array} busquedas  lo que devuelve parseTrends
 * @param {Array} clusters   los casos del Radar
 * @param {Array} items      las notas, para leer los titulares
 */
export function cruzarTendencias(busquedas = [], clusters = [], items = []) {
  const porId = new Map(items.map((i) => [i.id, i]));

  // Un índice por caso: su titular más los de sus notas secundarias.
  const indice = clusters.map((c) => {
    const textos = (c.itemIds || [c.leadId])
      .map((id) => porId.get(id)?.title || '').filter(Boolean);
    // El desempate usa el mismo orden que el Radar: primero cuántos medios
    // lo cuentan, y si siguen empatados, el puntaje del caso.
    return { id: c.id, area: c.area, peso: (c.itemIds || []).length || 1, score: c.score || 0,
      set: utiles(tokenSet(textos.map(titleCore).join(' '))) };
  });

  return busquedas.map((b) => {
    const termino = utiles(tokenSet(fold(b.termino)));
    let mejor = null, mejorPuntaje = 0;

    if (termino.size) {
      // La contención decide SI un caso habla del término; el puntaje del
      // Radar decide CUÁL mostrar. Al revés se colaba una nota tangencial:
      // "Naya Fácil opina de la contaminación del río Mapocho" contenía las
      // tres palabras y ganaba al caso grande, "Contaminación en el
      // Mapocho: Club de Golf", que no dice "río" y se quedaba en 0,67.
      const elegibles = [];
      for (const c of indice) {
        if (!c.set.size) continue;
        const p = containment(termino, c.set);
        if (p >= UMBRAL) elegibles.push({ c, p });
      }
      elegibles.sort((a, z) => (z.c.score - a.c.score) || (z.p - a.p));
      if (elegibles.length) { mejor = elegibles[0].c; mejorPuntaje = elegibles[0].p; }
      else {
        for (const c of indice) {
          const p = c.set.size ? containment(termino, c.set) : 0;
          if (p > mejorPuntaje) mejorPuntaje = p;
        }
      }
    }

    const cubierto = !!mejor;
    return {
      ...b,
      casoId: cubierto ? mejor.id : null,
      area: cubierto ? mejor.area : null,
      coincidencia: Number(mejorPuntaje.toFixed(2)),
    };
  });
}
