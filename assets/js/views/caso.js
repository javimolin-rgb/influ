/**
 * caso.js — el panel de un caso: la ficha para grabar y los códigos.
 */
import { h, icon, mount, copy, download, toast } from '../core/dom.js';
import { state, set, itemPorId, clusterPorId, relacionadosDe, fuentePorId, marcarVisto, addEvento } from '../core/store.js';
import { relativeLabel, longDate, dayKey } from '../analysis/dates.js';
import { VERDICTS } from '../analysis/signals.js';
import { HEAT } from '../analysis/score.js';
import { CODES, GRUPOS, makeContext } from '../codes/registry.js';
import { renderCode, outToText } from '../codes/render.js';

export function renderCaso(root, { onVolver, onIrEstudio }) {
  const cluster = clusterPorId(state.casoActivo);
  const item = cluster ? itemPorId(cluster.leadId) : itemPorId(state.casoActivo);

  if (!item) {
    return mount(root, h('div', { class: 'empty' },
      icon('case'), h('h3', {}, 'No hay ningún caso abierto'),
      h('p', {}, 'Elige uno en el Radar para ver su ficha y sus códigos.'),
      h('button', { class: 'btn btn-primary', type: 'application/button', onclick: onVolver }, 'Ir al Radar')));
  }

  marcarVisto(cluster?.id || item.id);
  const b = item.brief || {};
  const source = fuentePorId(item.sourceId) || { name: item.sourceName };
  const related = (relacionadosDe(cluster) || []).filter((r) => r.id !== item.id);
  const ctx = makeContext({ item, cluster, source, related });
  const ver = VERDICTS[b.verdict] || VERDICTS.neutro;

  /* ── cabecera ─────────────────────────────────────────── */
  const hero = h('div', { class: 'caso-hero' },
    h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
      h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: onVolver }, icon('chevL', 'ico ico-sm'), 'Radar'),
      cluster ? h('span', { class: `tag tag-solid heat-${cluster.heat}` }, HEAT[cluster.heat].label) : null,
      h('span', { class: `tag t-${ver.tone}` }, ver.label),
      b.sensitive?.length ? h('span', { class: 'tag t-baja' }, 'Tema sensible') : null,
    ),
    h('h2', {}, item.title),
    h('div', { class: 'caso-hero-meta' },
      h('span', { class: 'src-chip', dataset: { trust: item.sourceTrust } }, item.sourceName),
      h('span', {}, item.published ? `${longDate(item.published)} · ${relativeLabel(item.published)}` : 'sin fecha'),
      h('a', { href: item.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir la nota original ', icon('external', 'ico ico-sm')),
    ),
    h('p', { style: { fontSize: 'var(--fs-xs)', color: 'var(--txt-3)' } }, ver.hint),
    tiraHistoria(cluster),
  );

  /* ── ficha ────────────────────────────────────────────── */
  const ficha = h('div', { class: 'ficha' },
    h('div', {},
      h('div', { class: 'section-label' }, 'Idea central', h('span', { class: 'out-meta' }, `${b.centralSeconds || 0} s al leerla`)),
      h('p', { class: 'idea' }, b.central || item.summary || 'La nota no entrega más que el titular. Ábrela para leerla completa.')),

    b.keyPoints?.length ? h('div', {},
      h('div', { class: 'section-label' }, 'Puntos clave'),
      h('ol', { class: 'points' }, b.keyPoints.map((k, i) => h('li', {},
        h('span', { class: 'n' }, String(i + 1)),
        h('span', {}, k.text),
        h('span', { class: 'secs' }, `${k.seconds}s`))))) : null,

    entidadesBlock(b),

    b.quotes?.length ? h('div', {},
      h('div', { class: 'section-label' }, 'Citas textuales'),
      h('div', { class: 'steps' }, b.quotes.map((q) => h('div', { class: 'signal', 'data-tipo': 'buena' },
        icon('chat', 'ico ico-sm'),
        h('div', {},
          h('div', { class: 'signal-label' }, `"${q.text}"`),
          q.speaker ? h('div', { class: 'signal-means' }, `— ${q.speaker}`) : null))))) : null,

    b.signals?.length ? h('div', {},
      h('div', { class: 'section-label' }, 'Señales dentro de la nota', h('span', { class: 'out-meta' }, 'según tu guía')),
      h('div', { class: 'signals' }, b.signals.map((s) => h('div', { class: 'signal', dataset: { tipo: s.tipo } },
        icon(s.tipo === 'buena' ? 'check' : 'alert', 'ico ico-sm'),
        h('div', {},
          h('div', { class: 'signal-label' }, s.label),
          h('div', { class: 'signal-means' }, s.means),
          s.evidence?.[0] ? h('div', { class: 'signal-quote' }, `…${s.evidence[0].quote}`) : null))))) : null,

    b.pendientes?.length ? h('div', {},
      h('div', { class: 'section-label' }, 'Qué falta confirmar'),
      h('div', { class: 'chk' }, b.pendientes.map((p) => h('div', { class: 'chk-item', dataset: { done: 'false' } },
        h('span', { class: 'chk-mark' }, '!'),
        h('div', {}, h('b', {}, p.label), h('span', {}, p.why)))))) : null,

    b.sensitive?.length ? h('div', {},
      h('div', { class: 'section-label' }, 'Cuidado con esto'),
      h('div', { class: 'steps' }, b.sensitive.map((s) => h('div', { class: 'sensible' },
        h('b', {}, s.label), h('span', {}, s.rule))))) : null,
  );

  /* ── códigos ──────────────────────────────────────────── */
  const abiertos = new Set(state.codigosAbiertos);
  const salida = h('div', { class: 'code-out' });

  const pintarSalida = () => mount(salida,
    [...abiertos].map((id) => CODES.find((c) => c.id === id)).filter(Boolean).map((c) => renderCode(c, ctx)));

  const botones = h('div', { class: 'codes-bar' },
    Object.entries(GRUPOS).map(([gid, g]) => h('div', { class: 'code-group' },
      h('div', { class: 'section-label', title: g.hint }, g.label),
      h('div', { class: 'code-grid' }, CODES.filter((c) => c.grupo === gid).map((c) => {
        const btn = h('button', {
          class: 'code-btn', type: 'button', title: c.desc,
          'aria-pressed': String(abiertos.has(c.id)),
          dataset: { video: c.video ? '1' : '0' },
          onclick: () => {
            abiertos.has(c.id) ? abiertos.delete(c.id) : abiertos.add(c.id);
            btn.setAttribute('aria-pressed', String(abiertos.has(c.id)));
            set({ codigosAbiertos: [...abiertos] }, { silent: true });
            pintarSalida();
          },
        }, h('div', {}, h('span', { class: 'slash' }, c.slash), h('span', { class: 'nm' }, c.name)));
        return btn;
      })))),
  );

  /* ── panel lateral ────────────────────────────────────── */
  const aside = h('aside', { class: 'caso-aside' },
    h('div', { class: 'card' },
      h('div', { class: 'section-label' }, 'Acciones'),
      h('div', { style: { display: 'grid', gap: '8px' } },
        h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => onIrEstudio(item.id) }, icon('studio', 'ico ico-sm'), 'Escribir el guion'),
        h('button', { class: 'btn btn-block', type: 'button', onclick: () => agendar(item, cluster) }, icon('calendar', 'ico ico-sm'), 'Agendar para grabar'),
        h('button', { class: 'btn btn-block', type: 'button', onclick: () => copy(fichaTexto(item, cluster, ctx), 'Ficha completa copiada') }, icon('copy', 'ico ico-sm'), 'Copiar la ficha'),
        h('button', { class: 'btn btn-block', type: 'button', onclick: () => {
          const txt = [...abiertos].map((id) => CODES.find((c) => c.id === id)).filter(Boolean)
            .map((c) => outToText(c.build(ctx), c)).join('\n\n' + '─'.repeat(42) + '\n\n');
          download(`caso-${item.id}.txt`, `${item.title}\n${item.sourceName} · ${item.url}\n\n${txt}`);
          toast('Descargado', 'ok');
        } }, icon('download', 'ico ico-sm'), 'Descargar lo abierto'),
      )),

    cluster && cluster.size > 1 ? h('div', { class: 'card' },
      h('div', { class: 'section-label' }, `Lo tienen ${cluster.size} medios`),
      h('div', { class: 'confirm-note ' + (cluster.independentGroups >= 2 ? 'is-multi' : 'is-single'), style: { marginBottom: '10px' } }, cluster.note),
      h('div', { class: 'steps' }, [item, ...related].map((r) => h('div', { class: 'ev-row' },
        h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
          h('span', { class: 'src-chip', dataset: { trust: r.sourceTrust } }, r.sourceName),
          h('span', { class: 'm' }, relativeLabel(r.published)),
          r.id === item.id ? h('span', { class: 'tag tag-plain t-ok' }, 'viendo') : null),
        h('h5', {}, r.title),
        r.id !== item.id ? h('div', { style: { display: 'flex', gap: '6px' } },
          h('button', { class: 'btn btn-sm', type: 'button', onclick: () => { set({ casoActivo: r.id }); } }, 'Ver esta versión'),
          h('a', { class: 'btn btn-sm btn-ghost', href: r.url, target: '_blank', rel: 'noopener noreferrer' }, 'Original')) : null,
      )))) : h('div', { class: 'card' },
        h('div', { class: 'section-label' }, 'Confirmación'),
        h('p', { style: { fontSize: 'var(--fs-sm)', color: 'var(--txt-2)' } }, 'Ningún otro medio del registro tiene esto todavía. Es una sola fuente: dilo así si lo grabas ahora.')),

    source.caution ? h('div', { class: 'card' },
      h('div', { class: 'section-label' }, `Sobre ${source.name}`),
      source.strength ? h('p', { style: { fontSize: 'var(--fs-sm)', marginBottom: '8px' } }, source.strength) : null,
      h('p', { style: { fontSize: 'var(--fs-sm)', color: 'var(--amber)' } }, 'Ojo: ' + source.caution),
      h('div', { class: 'pill-row', style: { marginTop: '10px' } },
        h('span', { class: 'pill' }, h('span', { class: 'k' }, 'confianza'), h('b', { class: `t-${source.trust}` }, source.trust)),
        h('span', { class: 'pill' }, h('span', { class: 'k' }, 'rumor'), h('b', { class: `t-${source.rumorRisk}` }, source.rumorRisk)))) : null,
  );

  mount(root, hero, h('div', { class: 'caso-layout' },
    h('div', {}, ficha, h('div', { style: { height: '28px' } }), botones, h('div', { style: { height: '20px' } }), salida),
    aside));
  pintarSalida();
}

function entidadesBlock(b) {
  const e = b.entities || {};
  const pills = [];
  if (e.protagonist) pills.push(['protagonista', e.protagonist.name]);
  for (const p of (e.people || []).slice(1, 5)) pills.push(['también', p.name]);
  for (const p of e.programas || []) pills.push([p.tipo || 'programa', p.name]);
  for (const c of e.canales || []) pills.push(['canal', c.name]);
  for (const i of e.instituciones || []) pills.push(['organismo', i.name]);
  for (const f of (e.figures || []).slice(0, 4)) pills.push([f.kind, f.raw]);
  for (const d of (b.dates || []).filter((x) => x.date).slice(0, 3)) pills.push(['fecha', `${d.raw} → ${d.date}`]);
  if (!pills.length) return null;
  return h('div', {},
    h('div', { class: 'section-label' }, 'Quién, cuándo y cuánto'),
    h('div', { class: 'pill-row' }, pills.map(([k, v]) => h('span', { class: 'pill' }, h('span', { class: 'k' }, k), h('b', {}, v)))));
}

function fichaTexto(item, cluster, ctx) {
  const b = item.brief || {};
  return [
    item.title, '',
    `Medio: ${item.sourceName} (confianza ${item.sourceTrust}, riesgo de rumor ${item.sourceRumor})`,
    `Publicado: ${item.published ? longDate(item.published) : 'sin fecha'}`,
    `Enlace: ${item.url}`, '',
    `IDEA CENTRAL:\n${b.central || '—'}`, '',
    `PUNTOS CLAVE:\n${(b.keyPoints || []).map((k, i) => `${i + 1}. ${k.text}`).join('\n') || '—'}`, '',
    b.quotes?.length ? `CITAS:\n${b.quotes.map((q) => `"${q.text}"${q.speaker ? ` — ${q.speaker}` : ''}`).join('\n')}\n` : '',
    `VEREDICTO: ${(VERDICTS[b.verdict] || {}).label || '—'}`,
    cluster ? `CONFIRMACIÓN: ${cluster.note}` : '',
    b.pendientes?.length ? `\nFALTA CONFIRMAR:\n${b.pendientes.map((p) => `- ${p.label}: ${p.why}`).join('\n')}` : '',
    b.sensitive?.length ? `\nCUIDADO:\n${b.sensitive.map((s) => `- ${s.label}: ${s.rule}`).join('\n')}` : '',
  ].filter(Boolean).join('\n');
}

/** Corta sin partir la última palabra por la mitad. */
function recortarEnPalabra(t = '', max = 90) {
  const s2 = String(t).trim();
  if (s2.length <= max) return s2;
  const corte = s2.slice(0, max).lastIndexOf(' ');
  return (corte > max * 0.5 ? s2.slice(0, corte) : s2.slice(0, max)).trim() + '…';
}

function agendar(item, cluster) {
  const ev = addEvento({
    fecha: dayKey(new Date()), hora: '',
    // El titular del medio no es lo que ella va a grabar, pero sirve de
    // punto de partida. El prefijo con el nombre se quita: "who" a veces
    // es alguien nombrado de pasada, no el protagonista de la nota.
    titulo: recortarEnPalabra(item.title, 90),
    estado: 'planificado',
    caso: { id: cluster?.id || item.id, url: item.url, titulo: item.title, medio: item.sourceName },
    notas: item.brief?.central || '',
  });
  toast('Agendado para hoy. Ábrelo en el Calendario para moverlo de día.', 'ok');
  return ev;
}


/**
 * Si el caso es momento de una historia más larga, lo dice arriba de todo y
 * deja a mano los momentos de antes y de después. Grabar el momento 4 sin
 * saber qué pasó en el 1 es la forma más rápida de decir algo desactualizado.
 */
function tiraHistoria(cluster) {
  if (!cluster) return null;
  const marca = state.feed?.enHistoria?.[cluster.id];
  if (!marca) return null;

  const h4 = (state.red?.historias || []).find((x) => x.id === marca.id);
  const items = state.feed?.items || [];

  return h('div', { class: 'caso-hist' },
    h('div', { class: 'caso-hist-top' },
      icon('historia'),
      h('span', {}, 'Momento ', h('b', {}, String(marca.n)), ' de ', h('b', {}, String(marca.total)), ' de una historia en curso: '),
      h('a', { href: `#/linea/${marca.id}` }, marca.titulo)),
    h4 ? h('ol', { class: 'caso-hist-caps' }, h4.capitulos.map((c) =>
      h('li', { class: (c.clusterIds || [c.clusterId]).includes(cluster.id) ? 'aqui' : '' },
        h('a', { href: `#/caso/${c.clusterId}` },
          h('span', { class: 'cap-pos' }, String(c.n)),
          h('span', { class: 'cap-tit' }, c.titulo),
          h('span', { class: 'cap-fecha' }, relativeLabel(c.cuando)))))) : null);
}
