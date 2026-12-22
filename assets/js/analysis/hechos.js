/**
 * hechos.js — qué pasó, no con qué palabras se contó.
 *
 * Dentro de una misma historia los titulares comparten casi todo el
 * vocabulario: los mismos nombres, el mismo programa, la misma pelea. Medido
 * por parecido de texto, "Gallina renuncia a Once Stream" y "Gallina aceptó
 * las disculpas de Pamela" salen más parecidos (0,47) que dos notas que sí
 * cuentan el mismo hecho (0,25). El texto no separa los momentos.
 *
 * Lo que los separa es el hecho: una renuncia, una disculpa, una aceptación.
 * Este módulo lo nombra, y así la plataforma distingue un momento nuevo de
 * otro medio contando el de ayer.
 */
import { fold } from './text.js';

/**
 * Catálogo de hechos. El orden importa: gana el primero que calce, así que
 * van de lo más específico a lo más general. "Aceptó las disculpas" tiene
 * que resolverse antes que "disculpas", o toda aceptación sería una disculpa.
 */
export const HECHOS = [
  { id: 'aceptacion', familia: 'aceptacion', label: 'Acepta las disculpas', rx: /\b(acept\w+ (?:las? )?(?:disculpas|perd[óo]n)|hicieron las paces|limaron asperezas|se reconciliaron|perdon[óo]|zanjaron|hicieron las pases|sellaron la paz|dieron vuelta la p[áa]gina)\b/ },
  { id: 'disculpa', familia: 'respuesta', label: 'Pide disculpas', rx: /\b(pid\w+ (?:disculpas|perd[óo]n)|pidi[óo] perd[óo]n|ofreci[óo] disculpas|mea culpa|se disculp\w+|disculpas p[úu]blicas|reconoci[óo] su error|me equivoqu[ée]|asumi[óo] su error)\b/ },
  { id: 'renuncia', familia: 'salida', label: 'Renuncia o salida', rx: /\b(renunci\w+|dej[óo] el (?:programa|canal|equipo)|se va de|salida de|desvinculaci[óo]n|despid\w+|lo echaron|fue despedid|no seguir[áa]|da un paso al costado|se baj[óo] de|adi[óo]s a)\b/ },
  { id: 'legal', familia: 'legal', label: 'Acción judicial', rx: /\b(querella|demand\w+|denunci\w+|tribunal|juzgado|formaliz\w+|audiencia|fiscal[íi]a|corte|recurso de|acci[óo]n legal|citaci[óo]n|medidas cautelares|prisi[óo]n preventiva)\b/ },
  { id: 'muerte', familia: 'muerte', label: 'Muerte', rx: /\b(muri[óo]|muere|falleci[óo]|fallece|fallecid[oa]s?|difunt[oa]s?|deceso|luto|funeral|velorio|q\.?e\.?p\.?d|a los \d{1,3} a[ñn]os|p[ée]rdida de|despedida a)\b/ },
  { id: 'nacimiento', familia: 'nacimiento', label: 'Embarazo o nacimiento', rx: /\b(embaraz\w+|espera\w* (?:un|su) (?:beb|hij)|ser[áa] (?:madre|padre|abuel[ao])|se convertir[áa] en (?:madre|padre|abuel[ao])|naci[óo]|dio a luz|g[ée]nero reveal|baby shower)\b/ },
  { id: 'romance', familia: 'romance', label: 'Romance', rx: /\b(romance|pololeo|nueva pareja|est[áa]n juntos|confirm\w+ su relaci[óo]n|se cas\w+|matrimonio|compromiso|anillo|vinculad\w+ amorosamente|a los besos)\b/ },
  { id: 'ruptura', familia: 'ruptura', label: 'Quiebre', rx: /\b(separaci[óo]n|se separ\w+|quiebre|termin\w+ su relaci[óo]n|fin del matrimonio|divorci\w+|ruptura|ya no est[áa]n)\b/ },
  { id: 'conflicto', familia: 'conflicto', label: 'Pelea o encontrón', rx: /\b(pele\w+|discusi[óo]n|discuti\w+|encar\w+|enfrentamiento|se fueron a las manos|tenso momento|arremeti[óo]|lapid[óo]|fun[óo]|disparo contra|cr[íi]tic\w+(?: \w+){0,3} contra|descarg[óo] contra|respondi[óo] a|se lanz[óo] contra|no tuvo filtro|dispar[óo] contra)\b/ },
  { id: 'descargo', familia: 'respuesta', label: 'Rompe el silencio', rx: /\b(rompi[óo] el silencio|rompe el silencio|alz[óo] la voz|dio su versi[óo]n|cont[óo] su verdad|aclar\w+|desminti[óo]|se defendi[óo]|sali[óo] al paso|respondi[óo] a los rumores|habl[óo] por primera vez)\b/ },
  { id: 'logro', familia: 'logro', label: 'Logro o celebración', rx: /\b(graduaci[óo]n|se gradu[óo]|titul[óo]|premi\w+|galard[óo]n|r[ée]cord|campe[óo]n|gan[óo] el|triunf\w+|logro|aniversario|cumplea[ñn]os|celebr\w+|felicit\w+)\b/ },
  { id: 'salud', familia: 'salud', label: 'Salud', rx: /\b(hospitaliz\w+|cl[íi]nica|operaci[óo]n|cirug[íi]a|diagn[óo]stic\w+|enfermedad|c[áa]ncer|neumon[íi]a|accidente|se recupera|estado de salud|uci|urgencia)\b/ },
  { id: 'fichaje', familia: 'fichaje', label: 'Fichaje o nuevo proyecto', rx: /\b(fich\w+|nuevo (?:programa|proyecto|desaf[íi]o|trabajo)|se suma a|llega a|debut\w+|regresa a|vuelve a|estreno|firm[óo] con|nueva temporada|se integra)\b/ },
  { id: 'denuncia_publica', familia: 'denuncia', label: 'Acusación pública', rx: /\b(acus\w+|denunci[óo] p[úu]blicamente|destap[óo]|revel[óo] que|expuso|filtr\w+|funa|advertencia a|amenaz\w+)\b/ },
  { id: 'declaracion', familia: 'declaracion', label: 'Declaración', rx: /\b(revel[óo]|cont[óo]|confes[óo]|sincer[óo]|reconoci[óo]|admiti[óo]|asegur[óo]|explic[óo]|detall[óo]|se refiri[óo] a)\b/ },
];

/**
 * Nombra el hecho de un texto, o null si no reconoce ninguno.
 * Mira el titular primero porque es donde el medio pone la acción.
 */
const RX_ANTECEDENTE = /(?:tras|luego de|despu[ée]s de|en medio de|a ra[íi]z de|por la|producto de|a prop[óo]sito de)\s+(?:\w+\s+){0,2}$/;

/**
 * Lo que va detrás de "tras" es el antecedente, no el hecho: en "rompe el
 * silencio tras discusión con Gallina" lo que pasó es que habló, la discusión
 * es de ayer. Sin esta distinción toda la historia se clasificaba como pelea.
 */
function calza(h, texto) {
  const m = texto.match(h.rx);
  if (!m) return false;
  const antes = texto.slice(Math.max(0, m.index - 26), m.index);
  return !RX_ANTECEDENTE.test(antes);
}

/**
 * Nombra el hecho de un texto, o null si no reconoce ninguno.
 * Mira el titular primero porque es donde el medio pone la acción.
 */
export function clasificarHecho(titulo = '', central = '') {
  const t = fold(titulo);
  for (const h of HECHOS) if (calza(h, t)) return h.id;
  const c = fold(central);
  for (const h of HECHOS) if (calza(h, c)) return h.id;
  // Si solo aparece como antecedente, al menos se nombra.
  for (const h of HECHOS) if (h.rx.test(t)) return h.id;
  return null;
}

export const hecho = (id) => HECHOS.find((h) => h.id === id) || null;
export const etiquetaHecho = (id) => hecho(id)?.label || null;
export const familiaHecho = (id) => hecho(id)?.familia || null;
