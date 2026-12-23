/**
 * entities.js — quién y dónde. Saca personas, canales, programas y lugares
 * de una nota, para que el panel te diga de inmediato de quién estás hablando.
 */
import { clean, fold, sentences } from './text.js';

/** Canales y señales de TV chilena. */
export const CANALES = [
  { id: 'tvn', name: 'TVN', rx: /\bTVN\b|Televisi[óo]n Nacional de Chile/i },
  { id: 'mega', name: 'Mega', rx: /\bMega\b(?!noticias)|\bMegamedia\b/i },
  { id: 'chv', name: 'Chilevisión', rx: /\bChilevisi[óo]n\b|\bCHV\b/i },
  { id: 'canal13', name: 'Canal 13', rx: /\bCanal 13\b|\bTrece\b/i },
  { id: 'la_red', name: 'La Red', rx: /\bLa Red\b/i },
  { id: 'tv+', name: 'TV+', rx: /\bTV\+|\bTV M[áa]s\b/i },
  { id: 'cnn_chile', name: 'CNN Chile', rx: /\bCNN Chile\b/i },
  { id: 'netflix', name: 'Netflix', rx: /\bNetflix\b/i },
  { id: 'prime', name: 'Prime Video', rx: /\bPrime Video\b|\bAmazon Prime\b/i },
];

/** Programas y franjas que mueven la conversación en Chile. */
export const PROGRAMAS = [
  { id: 'granhermano', name: 'Gran Hermano', rx: /\bGran Hermano\b|\bGH\b(?=\s|$)/i, tipo: 'reality' },
  { id: 'mastechef', name: 'MasterChef', rx: /\bMaster\s?Chef\b/i, tipo: 'reality' },
  { id: 'tierrabrava', name: 'Tierra Brava', rx: /\bTierra Brava\b/i, tipo: 'reality' },
  { id: 'granrival', name: 'El Gran Rival', rx: /\bEl Gran Rival\b/i, tipo: 'reality' },
  { id: 'mucho_gusto', name: 'Mucho Gusto', rx: /\bMucho Gusto\b/i, tipo: 'matinal' },
  { id: 'contigo', name: 'Contigo en la Mañana', rx: /\bContigo en la Ma[ñn]ana\b/i, tipo: 'matinal' },
  { id: 'buenos_dias', name: 'Buenos Días a Todos', rx: /\bBuenos D[íi]as a Todos\b|\bBDAT\b/i, tipo: 'matinal' },
  { id: 'tuday', name: 'Tu Día', rx: /\bTu D[íi]a\b/i, tipo: 'matinal' },
  { id: 'primer_plano', name: 'Primer Plano', rx: /\bPrimer Plano\b/i, tipo: 'farandula' },
  { id: 'zona_famosos', name: 'Zona de Estrellas', rx: /\bZona de Estrellas\b/i, tipo: 'farandula' },
  // Sin la sigla "PH": choca con el pH del agua en notas ambientales.
  { id: 'podemos_hablar', name: 'Podemos Hablar', rx: /\bPodemos Hablar\b/i, tipo: 'estelar' },
  { id: 'vina', name: 'Festival de Viña', rx: /\bFestival de Vi[ñn]a\b|\bVi[ñn]a del Mar\b(?=.*festival)|\bQuinta Vergara\b/i, tipo: 'festival' },
  { id: 'copihue', name: 'Copihue de Oro', rx: /\bCopihue de Oro\b/i, tipo: 'premiacion' },
  // Streaming de farándula: hoy es donde se arman y se rompen las peleas.
  { id: 'once_stream', name: 'Once Stream', rx: /\bOnce\s?Stream\b/i, tipo: 'streaming' },
  { id: 'pero_respeto', name: 'Pero Con Respeto', rx: /\bPero Con Respeto\b/i, tipo: 'streaming' },
  { id: 'not_news', name: 'Not News', rx: /\bNot\s?News\b/i, tipo: 'streaming' },
  { id: 'only_fama', name: 'Only Fama', rx: /\bOnly Fama\b/i, tipo: 'streaming' },
  { id: 'sin_editar', name: 'Sin Editar', rx: /\bSin Editar\b/i, tipo: 'streaming' },
  { id: 'la_junta', name: 'La Junta', rx: /\bLa Junta\b/i, tipo: 'streaming' },
  { id: 'me_late', name: 'Me Late', rx: /\bMe Late\b/i, tipo: 'farandula' },
  { id: 'hay_que_decirlo', name: 'Hay Que Decirlo', rx: /\bHay Que Decirlo\b/i, tipo: 'farandula' },
  { id: 'divina_comida', name: 'La Divina Comida', rx: /\bLa Divina Comida\b/i, tipo: 'estelar' },
  { id: 'fiebre_baile', name: 'Fiebre de Baile', rx: /\bFiebre de Baile\b/i, tipo: 'reality' },
  { id: 'aqui_se_baila', name: 'Aquí se Baila', rx: /\bAqu[íi] se Baila\b/i, tipo: 'reality' },
  { id: 'gran_estreno', name: 'El Discípulo del Chef', rx: /\bEl Disc[íi]pulo del Chef\b/i, tipo: 'reality' },
  { id: 'manana_te_cuento', name: 'Mañana Te Cuento', rx: /\bMa[ñn]ana Te Cuento\b/i, tipo: 'streaming' },
  { id: 'palabra_de_bio', name: 'Palabra de Bío', rx: /\bPalabra de B[íi]o\b/i, tipo: 'streaming' },
  { id: 'vertigo', name: 'Vértigo Extremo', rx: /\bV[ée]rtigo Extremo\b/i, tipo: 'estelar' },
  { id: 'glamorama', name: 'Glamorama', rx: /\bGlamorama\b/i, tipo: 'farandula' },
];

/** Marcas de medios: aparecen en toda nota y no son personas ni protagonistas. */
export const MEDIOS = /^(bio\s?bio\s?chile|bio\s?bio|biobio|palabra de bio|la cuarta|p[áa]gina 7|pagina siete|meganoticias|mega|fm\s?dos|el filtrador|te cach[ée]|fotech|copuchando|maldita far[áa]ndula|fast check|mala espina|24 horas|t13|chv noticias|cnn chile|la tercera|emol|publimetro|the clinic|el mostrador|ada|adn radio|cooperativa|radio bio\s?bio)$/i;

/** Instituciones que aparecen en notas judiciales. */
/*
 * `generica: true` marca a las que son un sustantivo común antes que una
 * organización con nombre propio. A "Anglo American" tiene sentido
 * preguntarle desde cuándo opera y quién la autorizó; a "Fiscalía" no, y
 * preguntárselo traía expedientes con la Fiscalía de Morelos y la de
 * Oaxaca, porque la palabra se usa igual en media América Latina.
 */
export const INSTITUCIONES = [
  { id: 'cntv', name: 'CNTV', rx: /\bCNTV\b|Consejo Nacional de Televisi[óo]n/i },
  { id: 'fiscalia', name: 'Fiscalía', rx: /\bFiscal[íi]a\b|\bMinisterio P[úu]blico\b/i, generica: true },
  { id: 'corte', name: 'Tribunales', rx: /\bCorte (?:Suprema|de Apelaciones)\b|\b\d+[°º] Juzgado\b|\bTribunal\b/i, generica: true },
  { id: 'sernac', name: 'SERNAC', rx: /\bSERNAC\b/i },
  { id: 'pdi', name: 'PDI', rx: /\bPDI\b|Polic[íi]a de Investigaciones/i },
  { id: 'carabineros', name: 'Carabineros', rx: /\bCarabineros\b/i },
  { id: 'seremi', name: 'Seremi de Salud', rx: /\bSeremi(?:a|[íi]a)? de Salud\b/i, generica: true },
  { id: 'contraloria', name: 'Contraloría', rx: /\bContralor[íi]a\b/i },
  { id: 'sma', name: 'Superintendencia del Medio Ambiente', rx: /\bSuperintendencia del Medio Ambiente\b|\bSMA\b/ },
  { id: 'inapi', name: 'Suseso', rx: /\bSuseso\b/i },
];

/**
 * Empresas que salen en las noticias chilenas con nombre propio.
 *
 * Las instituciones de arriba son organismos del Estado. Faltaban las
 * empresas, y eso dejaba fuera justo las historias que más trasfondo
 * necesitan: que Codelco derrame relave en el río Blanco o que Anglo
 * American reciba cargos de la Superintendencia no se entiende sin saber
 * desde cuándo operan ahí, quién les dio el permiso y cuántas veces las
 * han sancionado antes.
 *
 * La lista es de las grandes y conocidas. Para el resto está el detector
 * por forma del nombre, más abajo.
 */
export const EMPRESAS = [
  { id: 'codelco', name: 'Codelco', rx: /\bCodelco\b/i, rubro: 'minera' },
  { id: 'anglo', name: 'Anglo American', rx: /\bAnglo American\b/i, rubro: 'minera' },
  { id: 'bhp', name: 'BHP', rx: /\bBHP\b|Minera Escondida/i, rubro: 'minera' },
  { id: 'sqm', name: 'SQM', rx: /\bSQM\b|Soquimich/i, rubro: 'minera' },
  { id: 'antofagasta', name: 'Antofagasta Minerals', rx: /Antofagasta Minerals|Los Pelambres/i, rubro: 'minera' },
  { id: 'collahuasi', name: 'Collahuasi', rx: /\bCollahuasi\b/i, rubro: 'minera' },
  { id: 'andesiron', name: 'Andes Iron', rx: /\bAndes Iron\b|\bDominga\b/i, rubro: 'minera' },
  { id: 'albemarle', name: 'Albemarle', rx: /\bAlbemarle\b/i, rubro: 'minera' },
  { id: 'aguasandinas', name: 'Aguas Andinas', rx: /\bAguas Andinas\b/i, rubro: 'sanitaria' },
  { id: 'esval', name: 'Esval', rx: /\bEsval\b|\bEssbio\b/i, rubro: 'sanitaria' },
  { id: 'enel', name: 'Enel', rx: /\bEnel\b/i, rubro: 'energía' },
  { id: 'colbun', name: 'Colbún', rx: /\bColb[úu]n\b/i, rubro: 'energía' },
  { id: 'copec', name: 'Copec', rx: /\bCopec\b/i, rubro: 'energía' },
  { id: 'enap', name: 'ENAP', rx: /\bENAP\b/, rubro: 'energía' },
  { id: 'metro', name: 'Metro de Santiago', rx: /Metro de Santiago/i, rubro: 'transporte' },
  { id: 'latam', name: 'LATAM', rx: /\bLATAM Airlines\b/i, rubro: 'transporte' },
  { id: 'falabella', name: 'Falabella', rx: /\bFalabella\b/i, rubro: 'retail' },
  { id: 'cencosud', name: 'Cencosud', rx: /\bCencosud\b|\bJumbo\b|\bSanta Isabel\b/i, rubro: 'retail' },
  { id: 'walmartcl', name: 'Walmart Chile', rx: /Walmart Chile|\bL[íi]der\b(?= supermercado)/i, rubro: 'retail' },
  { id: 'bancochile', name: 'Banco de Chile', rx: /Banco de Chile\b/i, rubro: 'banca' },
  { id: 'bancoestado', name: 'BancoEstado', rx: /\bBancoEstado\b|Banco Estado\b/i, rubro: 'banca' },
  { id: 'santandercl', name: 'Santander', rx: /\bBanco Santander\b/i, rubro: 'banca' },
  { id: 'entel', name: 'Entel', rx: /\bEntel\b/i, rubro: 'telecom' },
  { id: 'movistar', name: 'Movistar', rx: /\bMovistar\b/i, rubro: 'telecom' },
  { id: 'wom', name: 'WOM', rx: /\bWOM\b/, rubro: 'telecom' },
];

/**
 * Empresas que no están en la lista, reconocidas por la forma del nombre.
 *
 * En Chile las empresas se nombran casi siempre igual: "Minera Tres
 * Valles", "Aguas del Valle", "Grupo Patio", "Inmobiliaria Las Condes",
 * "Constructora Salfa". El patrón pide la palabra que indica el rubro y
 * después uno o dos nombres propios, porque "la minera" a secas no
 * identifica a nadie.
 */
const FORMA_EMPRESA = /\b((?:Minera|Compa[ñn][íi]a Minera|Sociedad|Empresas?|Grupo|Constructora|Inmobiliaria|Forestal|Pesquera|Salmonera|Agr[íi]cola|Naviera|Aseguradora|Isapre|AFP|Banco|Aguas|Transportes|Comercial|Industrias?|Laboratorio)\s+(?:de\s+)?[A-ZÁÉÍÓÚÑ][\wáéíóúñ'’]+(?:\s+(?:de|del|la|las|los)?\s*[A-ZÁÉÍÓÚÑ][\wáéíóúñ'’]+)?)/g;

/** Terminaciones societarias: "Andes Iron SpA", "Salfacorp S.A." */
const SUFIJO_EMPRESA = /\b([A-ZÁÉÍÓÚÑ][\wáéíóúñ'’]+(?:\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ'’]+){0,2})\s+(?:S\.?A\.?|SpA|SPA|Ltda\.?|S\.?A\.?C\.?I\.?)\b/g;

/* Lo que tiene forma de empresa pero no lo es. */
const NO_EMPRESA = /^(empresa|empresas|grupo|sociedad|banco|aguas|minera|compa[ñn][íi]a)\s*$|^(?:Grupo|Empresas?)\s+(?:de|del)\s/i;

export function extractEmpresas(text = '') {
  const vistas = new Map();
  const anotar = (nombre, rubro) => {
    const limpio = clean(nombre).replace(/\s{2,}/g, ' ').trim();
    if (!limpio || limpio.length < 5 || NO_EMPRESA.test(limpio)) return;
    const k = fold(limpio);
    const prev = vistas.get(k);
    if (prev) { prev.count++; return; }
    vistas.set(k, { name: limpio, type: 'empresa', rubro: rubro || null, count: 1 });
  };

  for (const e of EMPRESAS) {
    const n = (text.match(new RegExp(e.rx.source, 'gi')) || []).length;
    if (n) vistas.set(fold(e.name), { name: e.name, id: e.id, type: 'empresa', rubro: e.rubro, count: n });
  }
  for (const m of text.matchAll(FORMA_EMPRESA)) anotar(m[1]);
  for (const m of text.matchAll(SUFIJO_EMPRESA)) anotar(m[1]);

  return [...vistas.values()].sort((a, b) => b.count - a.count).slice(0, 8);
}

/* Palabras capitalizadas que NO son nombres de persona. */
const NO_PERSONA = new Set([
  'chile','santiago','instagram','tiktok','twitter','facebook','youtube','whatsapp','mega','tvn','canal',
  'gran','hermano','la','el','los','las','del','de','en','por','para','con','una','uno','este','esta',
  'según','tras','ahora','hoy','ayer','mañana','tambien','también','pero','aunque','mientras','cuando',
  'biobiochile','cuarta','pagina','página','filtrador','fotech','copuchando','tecache','caché','fmdos',
  'horas','noticias','meganoticias','espectaculos','espectáculos','farandula','farándula','television','televisión',
  'video','videos','foto','fotos','programa','capitulo','capítulo','temporada','reality','matinal',
  'enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre',
  'lunes','martes','miercoles','miércoles','jueves','viernes','sabado','sábado','domingo',
  'exclusiva','urgente','ultima','última','hora','oficial','vivo','nuevo','nueva','gran','mejor',
  // Chatarra de interfaz que se cuela al leer el HTML de la nota
  'ver','resumen','leer','seguir','compartir','siguiente','anterior','portada','inicio','menu','menú',
  'suscribete','suscríbete','newsletter','podcast','radio','señal','contacto','publicidad','cookies',
  'puedes','tambien','también','relacionadas','relacionado','etiquetas','comentarios',
  // Nombres de secciones que se pegan al nombre al leer el HTML
  'entretencion','entretención','comunicaciones','deportes','nacional','internacional','tendencias',
  'actualidad','sociedad','cultura','economia','economía','politica','política','tecnologia','tecnología',
  'opinion','opinión','reportajes','cronica','crónica','dopamina','glamorama','pese','mas','más',
  // Cosas en mayúscula que no son personas
  'alfombra','roja','ambiente','navidad','pascua','mundial','copa','america','américa','libertadores',
  'patrias','fiestas','semana','santa','nuevo','viejo','oro','plata','bronce','primera','segunda',
  'cumbre','feria','expo','congreso','encuentro','ceremonia','gala','estreno','adelanto','avance',
]);

/* Frases hechas en mayúscula que el buscador de nombres confunde con personas. */
const FALSOS_NOMBRES = /^(alfombra roja|medio ambiente|a[ñn]o nuevo|semana santa|fiestas patrias|copa am[ée]rica|copa libertadores|gran premio|primera dama|casa blanca|casa rosada|corte suprema|tercera edad|salud mental|redes sociales|inteligencia artificial|caja negra|punto final|tiempo real|[úu]ltima hora|buenos aires|nueva york|los [áa]ngeles|estados unidos|reino unido|am[ée]rica latina|sudam[ée]rica|latinoam[ée]rica|medio oriente|mar caribe|gran santiago|regi[óo]n metropolitana|colo colo|universidad de chile|universidad cat[óo]lica|santiago wanderers|deportes iquique|deportes antofagasta|deportes temuco|deportes la serena|uni[óo]n espa[ñn]ola|uni[óo]n la calera|audax italiano|palestino|everton|cobreloa|cobresal|[ñn]ublense|huachipato|magallanes|coquimbo unido|o'?higgins|curic[óo] unido|la roja|real madrid|boca juniors|river plate)$/i;

const CONECTORES = new Set(['de', 'del', 'la', 'las', 'los', 'da', 'di', 'van', 'von']);

/* Palabras que, en español, abren una oración nueva. Si una aparece al final
   de un supuesto nombre, es que se pegó la frase siguiente:
   "Pamela Díaz Durante la entrevista…" → el nombre es "Pamela Díaz". */
const ABRE_FRASE = /\s+(Durante|Despu[ée]s|Luego|Mientras|Pese|Tras|Aunque|Cuando|Sin|Por|Seg[úu]n|En|Ya|As[íi]|Adem[áa]s|Sin embargo|No obstante|Tambi[ée]n|Ahora|Hoy|Ayer|Este|Esta|Cabe|Todo|Lo|El|La|Desde|Hasta|Entre|Sobre|Bajo|Ante|Para|Con|Hace|Fue|Era|Son|Est[áa]|Esto|Eso|Un|Una|Unos|Unas|Al|Del|Que|Qui[ée]n|Cu[áa]ndo|D[óo]nde|Antes|Incluso|Finalmente|Actualmente|Recientemente|Posteriormente|Inmediatamente|Primero|Segundo|Ambos|Ambas|Varios|Varias|Muchos|Muchas|Otro|Otra|Otros|Otras|Cada|Toda|Todos|Todas|Nadie|Nada|Algunos|Algunas|Felicidades|Felicitaciones|Felicitamos|Gracias|Saludos|Besos|Abrazos|Vamos|Viva|Qu[ée]|Cu[áa]nto|Ojal[áa]|Por favor|Perd[óo]n|Lamentablemente|Afortunadamente|Obviamente|Claramente|Evidentemente|Realmente|Simplemente)$/;

/* Si la secuencia capitalizada empieza por una de estas, es una institución,
   un lugar o un cargo, no una persona. */
const PREFIJO_NO_PERSONA = /^(?:(?:el|la|lo|los|las|del|de la|de los)\s+)?(caso|casos|ex|exesposa|expareja|expolola|expololo|pirata|banda|clan|c[áa]rtel|puente|viaducto|t[úu]nel|autopista|ruta|carretera|embalse|central|planta|terminal|estadio|aeropuerto|c[áa]mara|sala|pleno|comisi[óo]n|bancada|mesa|directorio|consorcio|holding|sociedad|fundo|predio|edificio|torre|mall|strip|hospital|cesfam|liceo|jard[íi]n|penal|penitenciar\w*|c[áa]rcel|recinto|comisar[íi]a|cuartel|reten|ret[ée]n|presidente|presidenta|vicepresident\w+|director\w*|gerente|alcalde|alcaldesa|diputad[oa]|senador\w*|concejal\w*|gobernador\w*|delegad[oa]|juez|jueza|abogad[oa]|doctor\w*|profesor\w*|periodista|animador\w*|conductor\w*|panelista|cantante|actriz|actor|modelo|hij[oa]|madre|padre|herman[oa]|espos[oa]|viud[oa]|pareja|amig[oa]|vecin[oa]|testigo|v[íi]ctima|informes?|tema|asamblea|aguas|tranque|relaves|formulario|playa|balneario|caleta|quebrada|estero|canal|bocatoma|vertedero|relleno|planta|faena|piscina|cancha|gimnasio|previsi[óo]n|obras|cuenta|balance|acta|oficio|resoluci[óo]n|decreto|sumario|querella|denuncia|citaci[óo]n|audiencia|formalizaci[óo]n|licitaci[óo]n|contrato|convenio|futures|liga|serie|torneo|final|semifinal|partido|jornada|fecha|ronda|grupo|contaminaci[óo]n|emergencia|alerta|crisis|operativo|incendio|accidente|terremoto|sismo|aluvi[óo]n|derrame|brote|desalojo|allanamiento|portonazo|encerrona|balacera|bronces|seremi|seremía|serem[íi]a|ministerio|ministra|ministro|servicio|gobierno|consejo|tribunal|juzgado|corte|fiscal[íi]a|contralor[íi]a|comisi[óo]n|direcci[óo]n|secretar[íi]a|subsecretar[íi]a|instituto|universidad|hospital|cl[íi]nica|municipalidad|municipio|intendencia|delegaci[óo]n|superintendencia|norma|ley|plan|programa|proyecto|premio|festival|copa|torneo|liga|club|empresa|sociedad|banco|grupo|canal|radio|diario|revista|portal|agencia|polic[íi]a|carabineros|ej[ée]rcito|armada|congreso|senado|c[áa]mara|partido|movimiento|fundaci[óo]n|corporaci[óo]n|centro|colegio|liceo|escuela|anglo|codelco|metro|aeropuerto|estadio|teatro|museo|parque|plaza|avenida|calle|regi[óo]n|provincia|comuna|ciudad|puerto|san|santa|santo|cerro|r[íi]o|lago|valle|villa|poblaci[óo]n|selecci[óo]n|equipo|roja|federaci[óo]n|asociaci[óo]n|sindicato|comit[ée]|junta|mesa|unidad|brigada)\b/i;

/**
 * Sustantivos abstractos disfrazados de nombre.
 *
 * En un titular todo va capitalizado, así que "Sustentabilidad de Codelco
 * Andina" y "Rehabilitación del Consumo de Drogas" entraban al mapa como
 * personas: la estructura es idéntica a la de un apellido con partícula
 * ("Miguel de la Fuente"). Lo que los delata es la primera palabra: ningún
 * nombre de pila termina en -ción, -dad o -miento.
 */
const SUFIJO_ABSTRACTO = /^\w+(?:ci[óo]n|si[óo]n|dad|tad|miento|anza|encia|ancia|ismo|ura|eza|aje|er[íi]a|azgo)$/i;

/* Salvo estos, que sí son nombres de pila. */
const NOMBRES_PILA = new Set([
  'soledad', 'asunción', 'asuncion', 'concepción', 'concepcion', 'encarnación',
  'encarnacion', 'inmaculada', 'candelaria', 'milagros', 'dolores', 'mercedes',
  'remedios', 'caridad', 'trinidad', 'natividad', 'libertad', 'esperanza',
  'alianza', 'constanza', 'ventura', 'aurora', 'laura', 'ternura',
]);

/**
 * Palabras que nunca aparecen dentro del nombre de una persona, vayan donde
 * vayan: "Advertencias del Banco Central" no lo delata su primera palabra,
 * sino "Banco".
 */
const NUNCA_EN_NOMBRE = new Set([
  'park', 'splash', 'fantasilandia', 'parque', 'resort', 'camping', 'aqua',
  'banco', 'ministerio', 'municipalidad', 'fiscalia', 'superintendencia',
  'contraloria', 'subsecretaria', 'seremi', 'codelco', 'enap', 'sernac',
  'sename', 'serviu', 'premier', 'league', 'liga', 'federacion', 'asociacion',
  'sindicato', 'corporacion', 'fundacion', 'consorcio', 'holding', 'spa',
  'ltda', 'limitada', 'sociedad', 'instituto', 'universidad', 'hospital',
  'clinica', 'estadio', 'aeropuerto', 'tribunal', 'juzgado', 'congreso',
  'senado', 'camara', 'gobierno', 'metropolitano', 'nacional', 'regional',
]);

/** ¿La primera palabra es un sustantivo común en vez de un nombre? */
function arrancaEnSustantivo(nombre) {
  const primera = String(nombre).trim().split(/[ \u00a0]+/)[0] || '';
  if (NOMBRES_PILA.has(primera.toLowerCase())) return false;
  // Sustantivos colectivos que encabezan frase y se leían como apellido:
  // "Vecinos de San Joaquín" entraba al mapa como si fuera una persona.
  if (COLECTIVOS.test(primera)) return true;
  return SUFIJO_ABSTRACTO.test(primera);
}

const COLECTIVOS = /^(premios?|galardones?|vecinos?|habitantes?|pobladores?|residentes?|familiares?|allegados?|testigos?|usuarios?|clientes?|pasajeros?|hinchas?|seguidores?|trabajadores?|funcionarios?|dirigentes?|autoridades?|expertos?|especialistas?|cercanos?|amigos?|padres?|madres?|hijos?|apoderados?|estudiantes?|alumnos?|profesores?|comerciantes?|transportistas?|conductores?|manifestantes?|detenidos?|imputados?|v[íi]ctimas?)$/i;

/* Topónimos chilenos frecuentes que vienen en dos palabras. */
const LUGARES = /^(vi[ñn]a del mar|puente alto|las condes|lo barnechea|la florida|san bernardo|puerto montt|punta arenas|los [áa]ngeles|la serena|villa alemana|quinta normal|estaci[óo]n central|san miguel|san joaqu[íi]n|la reina|[ñn]u[ñn]oa|providencia|maip[úu]|pudahuel|quilicura|renca|conchal[íi]|independencia|recoleta|cerro navia|lo prado|el bosque|la pintana|la granja|san ram[óa]n|pedro aguirre cerda|los bronces|el teniente|chuquicamata|p[ée]rez caldera|farellones|el colorado|la parva|valle nevado|portillo|lo herrera|lo espejo|cajon del maipo|caj[óo]n del maipo)$/i;

/**
 * En la farándula chilena el apodo va entre comillas en medio del nombre:
 * Rodrigo "Gallina" Avilés, Daniela "Chilindrina" Castro. Las comillas cortan
 * la secuencia capitalizada y el nombre se pierde o queda a medias, así que
 * se quitan ANTES de buscar, pero solo cuando encierran una sola palabra
 * capitalizada pegada a otra: un diálogo entrecomillado no se toca.
 */
function soltarApodos(t = '') {
  return t.replace(
    /([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)([ \u00a0]+)['\u2018\u2019"\u201c\u201d«»]([A-ZÁÉÍÓÚÑ][a-záéíóúñ]{1,14})['\u2018\u2019"\u201c\u201d«»]/g,
    '$1$2$3');
}

/**
 * Nombres propios de persona: secuencias de palabras capitalizadas,
 * admitiendo conectores en minúscula ("Juan Pablo de la Fuente").
 */
/**
 * Títulos de obra que el buscador de nombres confunde con personas.
 *
 * "Million Dollar Baby" y "American Sniper" son dos mayúsculas seguidas,
 * igual que "Clint Eastwood", y entraban al mapa como si fueran gente. En
 * una nota sobre su muerte, eso daba la historia "Clint Eastwood y Million
 * Dollar Baby", y encima gastaba dos expedientes de los veintiséis.
 *
 * Se reconocen por cómo las escriben los medios: entre asteriscos, que es
 * lo que queda del cursiva al leer el HTML, o con el año entre paréntesis
 * detrás. Las dos señales vienen del propio texto, así que no hace falta
 * una lista de películas que habría que mantener para siempre.
 */
function titulosDeObra(texto = '') {
  const fuera = new Set();
  // 1. Entre asteriscos: lo que queda de la cursiva al leer el HTML.
  for (const m of texto.matchAll(/\*([^*\n]{3,60})\*/g)) fuera.add(fold(m[1]));

  // 2. Enumeradas detrás de una palabra que anuncia obras: "películas
  //    premiadas como Sin perdón y Million Dollar Baby".
  const OBRA = /\b(?:pel[íi]culas?|filmes?|cintas?|largometrajes?|series?|teleseries?|discos?|[áa]lbum(?:es)?|canci[óo]n(?:es)?|libros?|novelas?|obras?)\b[^.;:\n]{0,40}?\b(?:como|por|tales como|entre ellas|incluyen|destacan)\s+([^.;:\n]{3,90})/gi;
  for (const m of texto.matchAll(OBRA)) {
    for (const trozo of m[1].split(/\s*(?:,|\sy\s|\se\s)\s*/)) {
      const t = trozo.trim();
      if (/^[A-ZÁÉÍÓÚÑ]/.test(t)) fuera.add(fold(t.replace(/\s*\((?:19|20)\d\d\)\s*$/, '')));
    }
  }

  // Deliberadamente NO se usa "Nombre (2005)" a secas como señal. Pilla
  // "Million Dollar Baby (2005)", pero también borraría a una persona
  // escrita como "Tonka Tomicic (1976)", y perder a alguien de verdad es
  // peor que dejar colada una película. El guion con rango de años,
  // "(1930-2026)", que es el de las esquelas, no entra en ninguna regla.
  return fuera;
}

export function extractPeople(text = '', { min = 2 } = {}) {
  const obras = titulosDeObra(text);
  const src = soltarApodos(clean(text));
  const counts = new Map();
  // Sin "y" entre partes: "Marcelo y Camila" son dos personas, no una.
  // La partícula puede ser de más de una palabra ("Miguel de la Fuente"):
  // con una sola, ese apellido no se reconocía y la persona faltaba del mapa.
  const rx = /\b([A-ZÁÉÍÓÚÑ][a-záéíóúñ'’]{1,})((?:(?:[ \u00a0]+(?:de|del|la|las|los|da|di|van|von)){1,2})?[ \u00a0]+[A-ZÁÉÍÓÚÑ][a-záéíóúñ'’]{1,})+/g;

  for (const m of src.matchAll(rx)) {
    // Los apodos entre comillas ("Gallina") dejan restos pegados al apellido.
    let raw = clean(m[0]).replace(/['\u2018\u2019"\u201c\u201d]/g, '').replace(/\s{2,}/g, ' ').trim();
    // "Pamela Díaz Desde Medio Ambiente" es un nombre con la frase siguiente
    // pegada: se corta en la primera palabra que abre oración y se conserva
    // lo que va antes, en vez de perder el nombre completo.
    raw = cortarEnAperturaDeFrase(soltarArranque(soltarPrefijoNominal(raw)));
    if (!raw) continue;
    const parts = raw.split(/\s+/);
    const capital = parts.filter((p) => !CONECTORES.has(p.toLowerCase()));
    if (capital.length < min) continue;
    if (capital.some((p) => NO_PERSONA.has(fold(p)))) continue;
    if (PREFIJO_NO_PERSONA.test(raw)) continue;
    if (arrancaEnSustantivo(raw)) continue;
    if (capital.some((w) => NUNCA_EN_NOMBRE.has(fold(w)))) continue;
    if (LUGARES.test(fold(raw)) || LUGARES.test(fold(raw).split(/\s+de\s+/)[0])) continue;
    // Ninguna de las dos palabras puede ser un encabezado de sección.
    if (raw.split(/\s+/).some((w) => ENCABEZADOS.test(w))) continue;
    if (MEDIOS.test(fold(raw))) continue;          // el nombre del medio no es protagonista
    if (FALSOS_NOMBRES.test(fold(raw))) continue;
    if (obras.has(fold(raw))) continue;          // es una película, un disco o un libro
    if (capital.length > 3) continue;                    // nadie se llama con cuatro apellidos aquí
    // Descarta títulos de programas ya catalogados.
    if (PROGRAMAS.some((p) => p.rx.test(raw)) || CANALES.some((c) => c.rx.test(raw))) continue;
    const key = fold(raw);
    const prev = counts.get(key);
    counts.set(key, { name: raw, count: (prev?.count || 0) + 1 });
  }

  const lista = [...counts.values()].sort((a, b) => b.count - a.count || b.name.length - a.name.length);

  // "Rodrigo Gallina" y "Gallina Avilés" son la misma persona vista en trozos:
  // se conserva la mención más completa y se suman sus apariciones.
  const fusionado = [];
  for (const p of lista) {
    const f = fold(p.name);
    const dentro = fusionado.find((q) => {
      const g = fold(q.name);
      return g.includes(f) || f.includes(g) || compartenApellido(g, f) || encadenan(g, f);
    });
    if (dentro) {
      dentro.count += p.count;
      // Si el nuevo trozo alarga el nombre ("Rodrigo Gallina" + "Gallina
      // Avilés"), se guarda la forma completa: "Rodrigo Gallina Avilés".
      const unido = encadenar(dentro.name, p.name);
      if (unido) dentro.name = unido;
      continue;
    }
    fusionado.push({ ...p });
  }
  return fusionado.map((p) => ({ ...p, type: 'persona' }));
}

/**
 * Corta un nombre en la primera palabra que, en español, abre una oración
 * nueva. Devuelve "" si no queda un nombre utilizable.
 */
function cortarEnAperturaDeFrase(raw) {
  const partes = raw.split(/\s+/);
  for (let i = 1; i < partes.length; i++) {
    if (ABRE_FRASE.test(` ${partes[i]}`)) return partes.slice(0, i).join(' ');
  }
  return raw;
}

/**
 * "Rodrigo Gallina" y "Gallina Avilés" son la misma persona escrita en dos
 * trozos que se solapan: el final de uno es el comienzo del otro. Pasa siempre
 * con los apodos entre comillas (Rodrigo 'Gallina' Avilés).
 */
function encadenan(a, b) {
  const pa = a.split(/\s+/), pb = b.split(/\s+/);
  if (pa.length < 2 || pb.length < 2) return false;
  const solapa = (x, y) => x[x.length - 1] === y[0] && x[x.length - 1].length >= 5;
  return solapa(pa, pb) || solapa(pb, pa);
}

/** Devuelve el nombre completo que resulta de encadenar dos trozos. */
function encadenar(a, b) {
  const pa = fold(a).split(/\s+/), pb = fold(b).split(/\s+/);
  const une = (x, y, nx, ny) =>
    x[x.length - 1] === y[0] && x.length + y.length - 1 > Math.max(x.length, y.length)
      ? [...nx, ...ny.slice(1)].join(' ')
      : null;
  const na = a.split(/\s+/), nb = b.split(/\s+/);
  return une(pa, pb, na, nb) || une(pb, pa, nb, na);
}

/** Dos nombres que comparten nombre de pila y apellido son el mismo. */
function compartenApellido(a, b) {
  const pa = a.split(/\s+/).filter((w) => !CONECTORES.has(w));
  const pb = b.split(/\s+/).filter((w) => !CONECTORES.has(w));
  if (pa.length < 2 || pb.length < 2) return false;
  const comunes = pa.filter((w) => pb.includes(w) && w.length > 3);
  return comunes.length >= 2;
}

/** Busca un catálogo fijo (canales, programas, instituciones) dentro del texto. */
function matchCatalog(text, catalog, type) {
  const out = [];
  for (const entry of catalog) {
    const m = text.match(entry.rx);
    if (m) out.push({ name: entry.name, id: entry.id, type, tipo: entry.tipo, generica: entry.generica || false, count: (text.match(new RegExp(entry.rx.source, 'gi')) || []).length });
  }
  return out.sort((a, b) => b.count - a.count);
}

/** Arrobas y hashtags citados en la nota. */
export function extractHandles(text = '') {
  const handles = [...new Set((text.match(/@[A-Za-z0-9._]{3,30}/g) || []).map((h) => h.trim()))];
  const tags = [...new Set((text.match(/#[A-Za-z0-9áéíóúñÁÉÍÓÚÑ_]{2,30}/g) || []).map((h) => h.trim()))];
  return { handles, tags };
}

/** Cifras con unidad: montos, porcentajes, puntos de rating, UTM. */
export function extractFigures(text = '') {
  const src = clean(text);
  const out = [];
  const push = (raw, kind) => { if (!out.some((o) => o.raw === raw)) out.push({ raw: clean(raw), kind }); };
  for (const m of src.matchAll(/\$\s?[\d.,]+\s?(?:millones?|mil(?:lones)?)?/gi)) push(m[0], 'monto');
  for (const m of src.matchAll(/\b[\d.,]+\s?(?:UTM|UF|UTA)\b/gi)) push(m[0], 'monto');
  for (const m of src.matchAll(/\b[\d.,]+\s?(?:%|por ciento)\b/gi)) push(m[0], 'porcentaje');
  for (const m of src.matchAll(/\b[\d.,]+\s+puntos?(?:\s+de\s+rating)?\b/gi)) push(m[0], 'rating');
  for (const m of src.matchAll(/\b[\d.,]+\s?(?:mil|millones?)\s+(?:de\s+)?(?:seguidores|views|visualizaciones|reproducciones|personas)\b/gi)) push(m[0], 'audiencia');
  return out;
}

/**
 * Una interjección pegada al nombre: «Felicidades Kathy preciosa» daba una
 * persona llamada "Felicidades Kathy". Se quita la primera palabra, no el
 * nombre entero, siempre que lo que queda siga siendo un nombre.
 */
/**
 * Recorta "Pregunta de", "Reacción de", "Palabras de"… dejando a la persona.
 *
 * Estos arrancaban el nombre con un sustantivo ("Pregunta de Mónica Rincón")
 * o, peor, hacían que PREFIJO_NO_PERSONA descartara la secuencia entera y la
 * persona desapareciera: "Reacción de Vale Roth" no devolvía a nadie.
 */
const PREFIJO_RECORTABLE = /^(?:la |el |las |los )?(?:pregunta|preguntas|respuesta|respuestas|reacci[óo]n|reacciones|declaraci[óo]n|declaraciones|comentario|comentarios|mensaje|mensajes|palabras|frase|frases|dicho|dichos|burla|burlas|cr[íi]tica|cr[íi]ticas|elogio|elogios|disculpa|disculpas|confesi[óo]n|confesiones|descargo|descargos|advertencia|advertencias|amenaza|amenazas|promesa|promesas|versi[óo]n|relato|testimonio|carta|entrevista|posteo|publicaci[óo]n|video|foto|fotos)\s+(?:de|del|a|contra|sobre|para|con)\s+/i;

function soltarPrefijoNominal(raw = '') {
  const sin = raw.replace(PREFIJO_RECORTABLE, '');
  // Solo sirve si lo que queda sigue pareciendo un nombre completo.
  return sin !== raw && sin.split(/[ \u00a0]+/).length >= 2 ? sin : raw;
}

function soltarArranque(raw = '') {
  const parts = raw.split(/\s+/);
  if (parts.length < 2) return raw;
  if (!ARRANQUES.test(parts[0]) && !FUNCION_INICIAL.test(parts[0])) return raw;
  // Se quita siempre. Si lo que queda es una sola palabra, el filtro de
  // longitud la descarta más abajo; conservar el original en su lugar creaba
  // nombres falsos: "Tanto Camila" acababa encadenado en "Tanto Camila
  // Andrade" y titulando una historia entera.
  return parts.slice(1).join(' ');
}

/**
 * Palabras que en español abren oración pero nunca empiezan un nombre.
 *
 * Una cita empieza con mayúscula aunque la primera palabra sea un "si"
 * condicional, y el extractor, que busca mayúsculas seguidas, leía
 * `" Si Vasco tiene otra manera de trabajar..."` como una persona llamada
 * "Si Vasco Moulian". De ahí salía el título de historia "Hugo Valencia y
 * Si Vasco Moulian", que no significa nada.
 *
 * Deliberadamente NO están aquí los artículos (La, El, Los, Las): sí abren
 * nombres propios de verdad, como La Legua o Los Andes, y quitarlos haría
 * más daño que bien. Tampoco están las que son apellidos reales en español
 * (Bueno, Claro, Mas), por el mismo motivo.
 */
const FUNCION_INICIAL = /^(si|y|e|o|u|pero|aunque|cuando|como|mientras|porque|pues|entonces|adem[áa]s|tambi[ée]n|luego|ya|no|s[íi]|tras|hoy|ayer|ma[ñn]ana|ahora|antes|despu[ée]s|siempre|nunca|solo|tan|tanto|qu[ée]|qui[ée]n|cu[áa]l|c[óo]mo|d[óo]nde|cu[áa]ndo|cu[áa]nto|este|esta|esto|ese|esa|eso|aquel|mi|tu|su|nuestro|hay|es|era|fue|son|eran|est[áa]|estaba|han|ha|hab[íi]a|desde|hasta|para|por|con|sin|sobre|entre|durante|nada|nadie|todo|todos|algo|alguien|igual|incluso|quiz[áa]s?|creo|s[ée]|dice|dijo|hablando|resulta|parece|vale)$/i;

const ARRANQUES = /^(seg[úu]n|tanto|cuanto|felicidades|felicitaciones|felicito|felicitamos|bravo|gracias|saludos|besos|abrazos|vamos|viva|ojal[áa]|perd[óo]n|chao|hola|adi[óo]s|querid[oa]|estimad[oa]|amiga|amigo|reina|linda|lindo|grande|crack|bienvenid[oa]|feliz|felices|mir[áa]|mira|revisa|conoce|descubre|ent[ée]rate|ch[ée]quea|lee|vean|ojo|atenci[óo]n|urgente|video|fotos?|im[áa]genes)$/i;

/**
 * Encabezados de sección. Los medios de verificación los usan como estructura
 * fija y, al ir capitalizados y seguidos, se leen como nombre y apellido:
 * "Síntesis Contexto: Desde 2014…" daba una persona llamada así.
 */
const ENCABEZADOS = /^(s[íi]ntesis|contexto|resumen|conclusi[óo]n|conclusiones|antecedentes|verificaci[óo]n|metodolog[íi]a|an[áa]lisis|desarrollo|hallazgos|fuentes|referencias|actualizaci[óo]n|aclaraci[óo]n|correcci[óo]n|nota del editor|descargo|cronolog[íi]a|claves|contexto adicional|qu[ée] sabemos|qu[ée] dice|lo que sabemos|en resumen|ficha|datos|cifras|glosario|recuadro|destacado|relacionad[oa]s?|te puede interesar|lee tambi[ée]n|revisa|m[áa]s informaci[óo]n)$/i;

/** Un punto al final, para que dos campos pegados no formen un nombre falso. */
const cerrarFrase = (t = '') => (/[.!?…:»"']\s*$/.test(t) ? t : `${t}.`);

/** Perfil completo de entidades de una nota. */
export function extractEntities(item = {}) {
  const title = clean(item.title || '');
  const text = clean([item.title, item.summary, item.body].filter(Boolean).map(cerrarFrase).join(' '));

  const people = extractPeople(text);
  // El protagonista: la persona nombrada en el titular, si la hay; si no, la más repetida.
  const ft = fold(title);
  const inTitle = people
    .filter((p) => ft.includes(fold(p.name)))
    .sort((a, b) => ft.indexOf(fold(a.name)) - ft.indexOf(fold(b.name)));
  const protagonist = inTitle[0] || people[0] || null;

  return {
    protagonist,
    people: people.slice(0, 12),
    canales: matchCatalog(text, CANALES, 'canal'),
    programas: matchCatalog(text, PROGRAMAS, 'programa'),
    instituciones: matchCatalog(text, INSTITUCIONES, 'institucion'),
    empresas: extractEmpresas(text),
    figures: extractFigures(text),
    ...extractHandles(text),
  };
}

/** Frases textuales entrecomilladas, que sirven para citar en cámara. */
export function extractQuotes(text = '', max = 6) {
  const src = clean(text);
  const out = [];
  for (const m of src.matchAll(/[«"\u201c]([^»"\u201d]{20,320})[»"\u201d]/g)) {
    const q = clean(m[1]);
    // Con comillas rectas no se distingue apertura de cierre: si el número de
    // comillas de la nota es impar, un tramo de narración puede colarse como
    // cita. Se descarta lo que empieza como continuación de la frase anterior.
    if (/^[,.;:)\]]/.test(q)) continue;
    if (/^(?:relat|dij|expres|afirm|se[ñn]al|agreg|sostuv|conclu|indic|coment|a[ñn]adi)/i.test(q)) continue;
    if (!/[a-záéíóúñ]/i.test(q)) continue;
    if (/[:;,]$/.test(q)) continue;                      // fragmento, no frase cerrada
    if (q.split(/\s+/).length < 4) continue;             // demasiado corto para ser una cita
    if (!out.some((o) => o.text === q)) out.push({ text: q, length: q.length });
    if (out.length >= max) break;
  }
  // A quién se le atribuye: nombre propio en la misma oración.
  for (const q of out) {
    const s = sentences(src).find((x) => x.includes(q.text.slice(0, 40)));
    const who = s ? extractPeople(s.replace(q.text, ' '))[0] : null;
    q.speaker = who ? who.name : null;
  }
  return out;
}
