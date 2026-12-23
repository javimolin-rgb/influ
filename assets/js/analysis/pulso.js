/**
 * El pulso de cada área: qué sube, qué se busca y qué no estás cubriendo.
 *
 * Tres medidas, las tres de datos que existen hoy y no de un histórico que
 * todavía no hay:
 *
 *  1. RITMO. Cuántas notas se publicaron en las últimas horas comparado con
 *     las horas anteriores. Los medios publican con hora, así que esto se
 *     puede medir el primer día, sin esperar a que el archivo acumule.
 *  2. BÚSQUEDAS. Cuánta gente busca cada área ahora mismo, sumando el
 *     volumen que da Google Trends a cada término.
 *  3. CASOS. Cuántos casos tienes tú en el radar de esa área.
 *
 * La resta entre 2 y 3 es lo que interesa: un área que se busca mucho y
 * tienes poco es un hueco, y es donde conviene grabar.
 */

import { AREAS } from '../core/areas.js';

/** Horas de cada ventana. Seis: una tarde de noticias. */
export const VENTANA_H = 6;

const horas = (ms) => ms / 36e5;

/**
 * La hora de referencia es la de la nota más nueva, no la de ahora.
 *
 * Si se midiera contra el reloj, una recolección de hace cuatro horas daría
 * cero notas recientes en todas las áreas y la vista diría que no sube nada,
 * que es falso: lo que pasa es que los datos son de antes.
 */
export function horaDeCorte(items = []) {
  let max = 0;
  for (const i of items) {
    const t = Date.parse(i.published || i.firstSeen || '');
    if (!Number.isNaN(t) && t > max) max = t;
  }
  return max || Date.now();
}

/**
 * ¿Esta búsqueda es de Chile o se coló de fuera?
 *
 * Google Trends con geo=CL trae bastante tráfico que no es de acá: la NBA
 * con titulares en inglés y códigos de promoción de casas de apuestas
 * ("$25 Polymarket Promo Code for Pistons-Thunder"), la liga de béisbol
 * venezolana, cantantes de otros países. Sumarlo al pulso de un área diría
 * que el deporte chileno está subiendo cuando lo que sube es una promoción
 * de apuestas en Estados Unidos.
 *
 * Se detecta por el idioma de los titulares: si varias palabras muy comunes
 * del inglés aparecen y ninguna del español, no es prensa chilena. Es una
 * medida tosca a propósito; sirve para apartarlas, no para traducirlas.
 */
const ING = /\b(the|and|for|with|game|week|promo|code|odds|bet(?:s|ting)?|picks?|vs|preview|highlights|season|playoffs?)\b/gi;
const ESP = /\b(el|la|los|las|de|que|una|con|por|para|del|chile|chileno|chilena)\b/gi;

export function esDeFuera(b) {
  const tits = (b.notas || []).map((n) => n.titulo).join(' ');
  if (!tits.trim()) return false;
  const ing = (tits.match(ING) || []).length;
  const esp = (tits.match(ESP) || []).length;
  return ing >= 3 && ing > esp;
}

/** Área de una búsqueda, leída de sus titulares y no del término suelto. */
export function areaDeBusqueda(b, clasificar) {
  // Si Trends la cruzó con un caso tuyo, el área del caso manda: ya está
  // decidida con el texto entero de la noticia.
  if (b.area) return b.area;
  const titulares = (b.notas || []).map((n) => n.titulo).filter(Boolean);
  // El término solo trae dos palabras ("thunder - pistons") y con eso el
  // clasificador adivina mal. Sus titulares sí son noticias completas.
  const texto = [...titulares, b.termino].join('. ');
  return clasificar(texto, b.termino) || 'actualidad';
}

export function pulsoPorArea({ items = [], casos = [], busquedas = [], clasificar }) {
  const corte = horaDeCorte(items);
  const porArea = new Map();
  const dame = (a) => {
    if (!porArea.has(a)) porArea.set(a, { area: a, reciente: 0, previo: 0, busquedas: 0, terminos: [], casos: 0 });
    return porArea.get(a);
  };

  for (const i of items) {
    const t = Date.parse(i.published || i.firstSeen || '');
    if (Number.isNaN(t)) continue;
    const h = horas(corte - t);
    if (h < 0) continue;
    const r = dame(i.area || 'actualidad');
    if (h <= VENTANA_H) r.reciente++;
    else if (h <= VENTANA_H * 2) r.previo++;
  }

  for (const c of casos) dame(c.area || 'actualidad').casos++;

  const deFuera = [];
  for (const b of busquedas) {
    if (esDeFuera(b)) {
      // Apartadas, no borradas: saber que se busca y no es de acá también
      // es información, y se enseña en su propia línea.
      deFuera.push({ termino: b.termino, volumen: b.busquedas || 0 });
      continue;
    }
    const a = clasificar ? areaDeBusqueda(b, clasificar) : (b.area || 'actualidad');
    const r = dame(a);
    r.busquedas += b.busquedas || 0;
    r.terminos.push({ termino: b.termino, volumen: b.busquedas || 0, casoId: b.casoId || null });
  }

  const totalB = [...porArea.values()].reduce((s, r) => s + r.busquedas, 0) || 1;
  const totalC = [...porArea.values()].reduce((s, r) => s + r.casos, 0) || 1;

  // Cuántas notas hay en cada ventana, en total. Hace falta para no
  // confundir la hora del día con una noticia: de madrugada los medios
  // chilenos publican la mitad, y comparando cada área consigo misma TODAS
  // salían bajando un 40% a las tres de la mañana. Lo que importa es si un
  // área se queda con más trozo de la torta, no si la torta encogió.
  const sumaR = [...porArea.values()].reduce((s, r) => s + r.reciente, 0) || 1;
  const sumaP = [...porArea.values()].reduce((s, r) => s + r.previo, 0) || 1;

  const filas = [...porArea.values()].map((r) => {
    // Con tres o cuatro notas en total, un porcentaje es ruido con pinta de
    // dato: se marca como pocos datos y se enseña el número crudo.
    const comparable = r.reciente + r.previo >= 6 && r.previo > 0;
    const cambio = comparable
      ? ((r.reciente / sumaR) / (r.previo / sumaP)) - 1
      : null;
    const demanda = r.busquedas / totalB;
    const oferta = r.casos / totalC;
    return {
      ...r,
      etiqueta: AREAS[r.area]?.label || r.area,
      comparable,
      cambio,                                   // null = no hay con qué comparar
      demanda, oferta,
      hueco: r.busquedas > 0 ? demanda - oferta : 0,
      terminos: r.terminos.sort((a, z) => z.volumen - a.volumen),
    };
  });

  // Primero lo que sube, y a igualdad lo que más se busca.
  filas.sort((a, z) => (z.cambio ?? -9) - (a.cambio ?? -9) || z.busquedas - a.busquedas);
  return { corte, ventana: VENTANA_H, notasReciente: sumaR, notasPrevio: sumaP, filas, deFuera: deFuera.sort((a, z) => z.volumen - a.volumen) };
}
