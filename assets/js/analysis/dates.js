/**
 * dates.js — fechas y horas en español, tal como aparecen en la prensa chilena.
 * Resuelve relativas ("este lunes", "ayer") contra la fecha de publicación de la nota.
 */
import { clean } from './text.js';

export const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const MES_RX = '(?:ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sep(?:tiembre)?|sept|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)';
const DIAS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const DIA_RX = '(?:lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|domingo)';

function mesIndex(s) {
  const f = s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 3);
  return ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'].indexOf(f);
}
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Extrae menciones de fecha y hora de un texto.
 * @param {string} text
 * @param {Date|string} [ref] fecha de publicación, para resolver las relativas
 * @returns {Array<{raw:string,kind:string,date:string|null,time:string|null,confidence:string}>}
 */
export function extractDates(text = '', ref = new Date()) {
  const base = ref instanceof Date ? ref : new Date(ref);
  const anchor = isNaN(base) ? new Date() : base;
  const src = clean(text);
  const out = [];
  const seen = new Set();

  const push = (raw, kind, date, time, confidence = 'alta') => {
    // Las horas se deduplican por valor: "21:30 horas" y "a las 21:30 horas"
    // son la misma hora detectada por dos patrones que se solapan.
    const key = kind === 'hora' ? `hora|${time}` : `${kind}|${date || ''}|${time || ''}|${raw.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ raw: clean(raw), kind, date, time, confidence });
  };

  // 1. "21 de diciembre de 2026" / "21 de dic" / "21 de diciembre"
  for (const m of src.matchAll(new RegExp(`\\b(\\d{1,2})\\s+de\\s+(${MES_RX})(?:\\s+(?:de|del)\\s+(\\d{4}))?`, 'gi'))) {
    const d = +m[1], mi = mesIndex(m[2]);
    const y = m[3] ? +m[3] : anchor.getFullYear();
    if (mi >= 0 && d >= 1 && d <= 31) push(m[0], 'fecha', `${y}-${pad(mi + 1)}-${pad(d)}`, null, m[3] ? 'alta' : 'media');
  }

  // 2. Numéricas: 21/12/2026, 21-12-26
  for (const m of src.matchAll(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/g)) {
    const d = +m[1], mo = +m[2];
    let y = +m[3]; if (y < 100) y += 2000;
    if (d <= 31 && mo >= 1 && mo <= 12) push(m[0], 'fecha', `${y}-${pad(mo)}-${pad(d)}`, null, 'alta');
  }

  // 3. Relativas con día de la semana: "este lunes", "el próximo viernes", "el martes pasado"
  for (const m of src.matchAll(new RegExp(`\\b(?:este|el|la|pr[óo]ximo|pasado)?\\s*(${DIA_RX})(\\s+(?:pasado|pr[óo]ximo|que viene))?\\b`, 'gi'))) {
    const nombre = m[1].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const target = DIAS.findIndex((d) => d.normalize('NFD').replace(/[\u0300-\u036f]/g, '') === nombre);
    if (target < 0) continue;
    const atras = /pasado/i.test(m[0]);
    const adelante = /pr[óo]ximo|que viene/i.test(m[0]);
    const cur = anchor.getDay();
    let delta = target - cur;
    if (atras) { if (delta >= 0) delta -= 7; }
    else if (adelante) { if (delta <= 0) delta += 7; }
    // Sin "pasado" ni "próximo" se toma la ocurrencia más cercana dentro de la
    // semana: "este viernes" dicho un martes es el viernes que viene; "este
    // lunes" dicho un martes es el de ayer.
    else { if (delta > 3) delta -= 7; else if (delta < -3) delta += 7; }
    const d = new Date(anchor); d.setDate(d.getDate() + delta);
    push(m[0], 'dia-semana', iso(d), null, 'media');
  }

  // 4. Relativas sueltas
  const rels = [
    [/\bhoy\b/gi, 0], [/\bayer\b/gi, -1], [/\banteayer|antes de ayer\b/gi, -2],
    [/\bma[ñn]ana\b/gi, +1], [/\bpasado ma[ñn]ana\b/gi, +2],
    [/\besta (?:tarde|noche|ma[ñn]ana|madrugada)\b/gi, 0],
    [/\banoche\b/gi, -1],
  ];
  for (const [rx, off] of rels) {
    for (const m of src.matchAll(rx)) {
      const d = new Date(anchor); d.setDate(d.getDate() + off);
      push(m[0], 'relativa', iso(d), null, 'media');
    }
  }

  // 5. Horas: "21:30 horas", "a las 9 de la mañana"
  for (const m of src.matchAll(/\b(\d{1,2}):(\d{2})\s*(?:hrs?\.?|horas)?\b/g)) {
    const h = +m[1], mi = +m[2];
    if (h <= 23 && mi <= 59) push(m[0], 'hora', null, `${pad(h)}:${pad(mi)}`, 'alta');
  }
  for (const m of src.matchAll(/\ba las (\d{1,2})(?::(\d{2}))?\s*(?:de la (ma[ñn]ana|tarde|noche)|hrs?\.?|horas|AM|PM)?/gi)) {
    let h = +m[1]; const mi = m[2] ? +m[2] : 0;
    const franja = (m[3] || '').toLowerCase();
    if (/tarde|noche/.test(franja) && h < 12) h += 12;
    if (h <= 23) push(m[0], 'hora', null, `${pad(h)}:${pad(mi)}`, franja ? 'alta' : 'media');
  }

  // 6. Plazos y ventanas
  for (const m of src.matchAll(/\b(?:en|dentro de|hace)\s+(\d{1,3})\s+(minutos?|horas?|d[íi]as?|semanas?|meses|a[ñn]os?)\b/gi)) {
    push(m[0], 'plazo', null, null, 'media');
  }

  return out;
}

/** La fecha más relevante de una nota: la primera explícita, si no la primera relativa. */
export function primaryDate(dates = []) {
  return dates.find((d) => d.kind === 'fecha' && d.confidence === 'alta')
      || dates.find((d) => d.date)
      || null;
}

/** "hace 4 min", "hace 2 h", "ayer 21:30" — etiqueta corta para el radar. */
export function relativeLabel(when, now = Date.now()) {
  const t = when instanceof Date ? when.getTime() : new Date(when).getTime();
  if (isNaN(t)) return '';
  const diff = Math.round((now - t) / 1000);
  if (diff < 0) return 'programado';
  if (diff < 60) return 'recién';
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  const d = Math.floor(diff / 86400);
  if (d === 1) return 'ayer';
  if (d < 7) return `hace ${d} días`;
  const dt = new Date(t);
  return `${dt.getDate()} ${MESES[dt.getMonth()].slice(0, 3)}`;
}

/** Fecha larga en español: "lunes 22 de diciembre de 2026". */
export function longDate(d) {
  const dt = d instanceof Date ? d : new Date(d);
  if (isNaN(dt)) return '';
  return `${DIAS[dt.getDay()]} ${dt.getDate()} de ${MESES[dt.getMonth()]} de ${dt.getFullYear()}`;
}

/** Clave YYYY-MM-DD en hora local. */
export function dayKey(d) {
  const dt = d instanceof Date ? d : new Date(d);
  return isNaN(dt) ? '' : iso(dt);
}

/**
 * "14 feb 2022". Para líneas de tiempo largas, donde longDate ("lunes 14 de
 * febrero de 2022") se come un renglón entero por hito y en el teléfono
 * deja la fecha compitiendo con el titular.
 */
export function shortDate(d) {
  const x = new Date(d);
  if (Number.isNaN(+x)) return '';
  return `${x.getDate()} ${MESES[x.getMonth()].slice(0, 3)} ${x.getFullYear()}`;
}
