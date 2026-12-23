/**
 * contexto.js — de dónde viene cada historia.
 *
 * El Radar es bueno contando lo de hoy y malo explicando por qué importa.
 * Si Parived desaloja el departamento de Tonka Tomicic, la nota de hoy no
 * dice quién es Parived, ni desde cuándo, ni por qué había ropa de ella en
 * un departamento de Vitacura. Y eso es justo lo que hay que saber para
 * contarlo en un video: la gente no quiere el titular, quiere la historia.
 *
 * Aquí se busca ese trasfondo. Para una persona, una empresa o una pareja de
 * nombres se consulta el buscador de Google Noticias, que devuelve la
 * cobertura histórica y no solo la de hoy. Medido con casos reales:
 *
 *   "Tonka Tomicic" "Parived"      →  92 notas, 21 medios, desde octubre
 *   minera Dominga Chile permiso   →  47 notas, 33 medios, desde 2012
 *
 * Esa segunda línea es la que importa para lo que no es farándula: una
 * minera, un permiso, un ministerio. La cobertura va saltando de gobierno en
 * gobierno y el buscador la trae entera, con fecha y medio, que es lo que
 * permite decir "esto empezó en 2012" sin inventar nada.
 *
 * Lo que NO hace: no resume, no interpreta y no rellena huecos. Si un año no
 * tiene notas, ese año no existe en la línea de tiempo. Un hito es siempre un
 * titular real, con su fecha y su medio, para que puedas citarlo.
 */

import { parseRss } from './parsers.js';

/** El buscador de Google Noticias, acotado a Chile y en español. */
export function urlBusqueda(consulta) {
  const q = encodeURIComponent(consulta);
  return `https://news.google.com/rss/search?q=${q}&hl=es-419&gl=CL&ceid=CL:es-419`;
}

/**
 * Google Noticias pega el medio al final del titular con un guion:
 * "Parived desalojó el departamento - BioBioChile". Se separa, porque el
 * medio va aparte y porque si no, el nombre del medio ensucia la comparación
 * entre titulares al quitar repetidos.
 */
export function partirTitulo(t = '') {
  let titulo = t.trim();
  let medio = null;
  // En bucle y no una vez: algunos titulares llegan con dos nombres pegados,
  // "… en Vitacura - m360.cl - Meganoticias", y cortando solo el último
  // quedaba "m360.cl" dentro del titular, que luego se lee en un guion.
  for (let i = 0; i < 3; i++) {
    const m = /^(.*\S)\s+[-–—]\s+([^-–—]{2,40})$/.exec(titulo);
    // Un nombre de medio o va en una sola palabra ("m360.cl", "BioBioChile")
    // o empieza en mayúscula ("CNN Chile"). Sin esta condición, un titular
    // con guiones de inciso — "Lo que pasó - y nadie contó - en el Mapocho"
    // — se quedaba en "Lo que pasó".
    if (!m) break;
    const trozo = m[2].trim();
    const pareceMedio = !/\s/.test(trozo) || /^[A-ZÁÉÍÓÚÑ0-9]/.test(trozo);
    if (!pareceMedio || /[.!?¿¡]\s*$/.test(trozo) || trozo.split(/\s+/).length > 5) break;
    if (!medio) medio = m[2].trim();
    titulo = m[1].trim();
  }
  return { titulo, medio };
}

/** Las notas de una búsqueda, ya con medio separado y fecha utilizable. */
export function parseBusqueda(xml) {
  return parseRss(xml)
    .map((it) => {
      const { titulo, medio } = partirTitulo(it.title);
      const fecha = it.published ? new Date(it.published) : null;
      if (!titulo || !fecha || Number.isNaN(+fecha)) return null;
      return {
        titulo,
        medio: medio || it.author || null,
        url: it.url,
        fecha: fecha.toISOString(),
        año: fecha.getUTCFullYear(),
      };
    })
    .filter(Boolean);
}
