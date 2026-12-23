/**
 * score.js — qué grabar primero.
 * El puntaje de último minuto combina: qué tan reciente es, cuánto alcance
 * tiene el medio, cuántos medios independientes lo tienen, qué tan verificable
 * se ve y qué tan jugoso es el tema para video corto.
 */

/**
 * Decaimiento por antigüedad. Vida media de 4 h: una nota de 1 h conserva
 * el 84% de su puntaje, una de 12 h el 13%, y una de ayer prácticamente nada.
 */
export function freshness(published, now = Date.now(), halfLifeMin = 240) {
  const t = new Date(published).getTime();
  if (isNaN(t)) return 0.25;
  const mins = Math.max(0, (now - t) / 60000);
  return Math.pow(0.5, mins / halfLifeMin);
}

const VERDICT_W = {
  'comprobable': 1.15,
  'parcial': 1.05,
  'neutro': 1.0,
  'sin-confirmar': 0.88,
  'no-verificable': 0.72,
};

const TRUST_W = { alta: 1.0, media: 0.85, baja: 0.65 };

/** Temas que rinden en vertical corto. */
const JUGOSO = [
  { rx: /\b(querella|demanda|fallo|multa|juicio|tribunal|formaliz)/i, w: 0.9, label: 'judicial' },
  { rx: /\b(quiebre|separaci[óo]n|infidelidad|termin[óo]|pelea|enfrent|funa|pol[ée]mica|escándalo|esc[áa]ndalo)/i, w: 1.0, label: 'conflicto' },
  { rx: /\b(despid|renunci|sale de|deja el canal|fichaje|llega a)\b/i, w: 0.85, label: 'movimiento' },
  { rx: /\b(embarazo|matrimonio|pedida de mano|nacimiento|hijo)/i, w: 0.75, label: 'vida' },
  { rx: /\b(rating|puntos|sintoniz)/i, w: 0.6, label: 'rating' },
  { rx: /\b(viral|se viraliz|revuelo|estall|indignaci[óo]n)/i, w: 0.9, label: 'viral' },
  { rx: /\b(eliminad|nominaci[óo]n|placa|ganador|final del reality)/i, w: 0.8, label: 'reality' },
  { rx: /\b(muerte|falleci|luto|accidente|grave)/i, w: 0.7, label: 'duro' },
];

export function juiciness(text = '') {
  let best = 0, labels = [];
  for (const j of JUGOSO) if (j.rx.test(text)) { best = Math.max(best, j.w); labels.push(j.label); }
  return { value: 0.4 + best * 0.6, labels };
}

/**
 * Puntaje de un ítem suelto (antes de agrupar).
 * @returns {{score:number, parts:object}}
 */
export function scoreItem(item, source, brief, now = Date.now()) {
  const fresh = freshness(item.published, now);
  const reach = source?.reach ?? 0.5;
  const trust = TRUST_W[source?.trust] ?? 0.8;
  const verdict = VERDICT_W[brief?.verdict] ?? 1;
  const { value: juice, labels } = juiciness(`${item.title} ${item.summary || ''}`);
  const hasImage = item.image ? 1.06 : 0.94;
  const hasQuote = brief?.quotes?.length ? 1.05 : 1;

  const score = 100 * fresh * (0.45 + reach * 0.3 + trust * 0.25) * verdict * juice * hasImage * hasQuote;
  return {
    score: Math.round(score * 10) / 10,
    parts: { fresh: +fresh.toFixed(3), reach, trust, verdict, juice: +juice.toFixed(2), labels, hasImage: !!item.image },
  };
}

/**
 * Puntaje de un grupo de notas sobre el mismo hecho.
 * Las confirmaciones independientes son el factor que más sube: es el criterio
 * de la Guía ("si varios sitios repiten la misma fuente, cuenta como una sola").
 */
export function scoreCluster(cluster, now = Date.now()) {
  const top = cluster.items[0];
  const base = Math.max(...cluster.items.map((i) => i.score ?? 0));
  const indep = cluster.independentGroups;
  const confirmBoost = indep >= 3 ? 1.45 : indep === 2 ? 1.25 : 1.0;
  const hasAlta = cluster.items.some((i) => i.sourceTrust === 'alta') ? 1.12 : 1;
  const spread = Math.min(cluster.items.length, 6) / 6;         // cuántos lo tienen
  const velocity = velocityOf(cluster, now);

  const score = base * confirmBoost * hasAlta * (0.85 + spread * 0.15) * (1 + velocity * 0.25);
  return {
    score: Math.round(score * 10) / 10,
    confirmBoost, velocity: +velocity.toFixed(2),
    heat: heatLabel(score, indep, velocity),
  };
}

/** Qué tan rápido se está replicando: notas por hora en la última ventana. */
function velocityOf(cluster, now) {
  const times = cluster.items.map((i) => new Date(i.published).getTime()).filter((t) => !isNaN(t)).sort();
  if (times.length < 2) return 0;
  const spanH = Math.max(0.25, (times[times.length - 1] - times[0]) / 3600000);
  const recent = times.filter((t) => now - t < 3 * 3600000).length;
  return Math.min(2, (recent / spanH) / 2);
}

function heatLabel(score, indep, velocity) {
  if (score >= 95 && indep >= 2) return 'ardiendo';
  if (score >= 70) return 'caliente';
  if (score >= 40) return 'tibio';
  return 'frio';
}

/* ── El calor, otra vez ───────────────────────────────────────
   heatLabel compara el puntaje contra números fijos (95, 70, 40), y el
   puntaje lleva dentro un decaimiento exponencial que encoge TODO por igual
   cada cuatro horas. Dicho de otro modo: la etiqueta no medía qué tan
   grande era un caso, medía hace cuánto se publicó.

   Lo que salía de ahí, medido sobre datos reales: de 188 casos, 173 ya
   nacían "frío" al recolectar, y ocho horas después lo eran los 188. Entre
   ellos, la denuncia contra Anglo American por el Mapocho, que era
   justamente lo que más se movía ese día. Una tarjeta que dice "ya pasó,
   úsalo solo si tienes un ángulo propio" sobre la noticia del día no es un
   aviso: es ruido que enseña a no mirar la etiqueta.

   Recalcular el puntaje no arregla nada, y conviene saber por qué: como el
   decaimiento multiplica todos los casos por la misma constante, el ORDEN
   no cambia ni un puesto. Lo único que cambia es el número, y con él la
   etiqueta, hacia "frío" para todos.

   Así que el calor pasa a ser relativo a la tanda que tienes delante —cuál
   es el más fuerte de lo que hay ahora— con dos frenos para que no mienta
   en un día muerto: "ardiendo" exige que varios medios independientes lo
   tengan, y nada puede estar caliente si su nota más nueva es de ayer. */

/** Horas desde las que un caso está frío, por mucho que encabece la tanda. */
export const HORAS_FRIO = 18;
/** Horas dentro de las que un caso se considera todavía en movimiento. */
export const HORAS_VIVO = 6;

const horasDesde = (iso, now) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Infinity : (now - t) / 36e5;
};

/**
 * Reetiqueta el calor de una tanda de casos ya puntuados.
 *
 * Se llama al cargar y no al recolectar: si se guardara, una tarjeta
 * seguiría diciendo "ardiendo" nueve horas después, cuando ya no lo está.
 */
export function reetiquetarCalor(clusters = [], now = Date.now()) {
  if (!clusters.length) return clusters;

  const orden = [...clusters].sort((a, z) => (z.score || 0) - (a.score || 0));
  const puesto = new Map(orden.map((c, i) => [c, i / Math.max(1, orden.length - 1)]));

  for (const c of clusters) {
    const pos = puesto.get(c) ?? 1;
    const h = horasDesde(c.latest || c.firstSeen, now);
    const indep = c.independentGroups || 1;
    const vivo = h <= HORAS_VIVO;

    let calor;
    if (h > HORAS_FRIO) calor = 'frio';                    // de ayer: frío y punto
    else if (pos <= 0.05 && indep >= 2 && vivo) calor = 'ardiendo';
    else if (pos <= 0.20 && (indep >= 2 || vivo)) calor = 'caliente';
    else if (pos <= 0.50) calor = 'tibio';
    else calor = 'frio';

    c.heat = calor;
    c.horas = Math.round(h * 10) / 10;
  }
  return clusters;
}

export const HEAT = {
  ardiendo: { label: 'Ardiendo', hint: 'Lo más fuerte que tienes ahora, con varios medios independientes y de las últimas horas. Graba esto primero.' },
  caliente: { label: 'Caliente', hint: 'Arriba en la tanda de hoy, y reciente o con varios medios detrás. Buen candidato.' },
  tibio:    { label: 'Tibio',    hint: 'En la mitad de arriba de lo que tienes. Sirve de relleno o para un segundo video.' },
  frio:     { label: 'Frío',     hint: 'Abajo en la tanda, o la última nota es de hace más de 18 horas. Úsalo solo si tienes un ángulo propio.' },
};
