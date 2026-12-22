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

export const HEAT = {
  ardiendo: { label: 'Ardiendo', hint: 'Varios medios independientes y subiendo rápido. Graba esto primero.' },
  caliente: { label: 'Caliente', hint: 'Tema fuerte y reciente. Buen candidato.' },
  tibio:    { label: 'Tibio',    hint: 'Sirve de relleno o para un segundo video del día.' },
  frio:     { label: 'Frío',     hint: 'Ya pasó o tiene poco recorrido. Úsalo solo si tienes un ángulo propio.' },
};
