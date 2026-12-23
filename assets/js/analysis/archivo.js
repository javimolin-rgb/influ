/**
 * archivo.js — memoria de casos entre recolecciones.
 *
 * El feed solo guarda las últimas 48 h, y en la práctica abarca unas 17,
 * porque los medios no publican feeds más largos. Eso bastaba para el Radar,
 * pero hacía imposible lo que una historia necesita: una historia es la pelea
 * del lunes, la disculpa del martes y la reacción del miércoles. Sin memoria,
 * cada recolección borraba el lunes y ninguna historia podía durar más que un
 * día.
 *
 * Aquí se guarda una versión mínima de cada caso: lo justo para reconocerlo
 * como capítulo de algo más largo, sin el cuerpo de los artículos, que es lo
 * que pesa. Un caso completo ocupa unos 3 KB; archivado, unos 600 bytes.
 *
 * El archivo no lo carga el navegador: lo lee la ingesta para armar las
 * historias, y la página recibe solo el resultado.
 */

// La misma ventana que usa sagas.js para encadenar capítulos: guardar menos
// haría la ventana mentira, y guardar más sería peso muerto.
export const DIAS_ARCHIVO = 21;

/** Reduce un caso a lo que una historia necesita recordar de él. */
export function comprimirCaso(cluster, byId) {
  const items = (cluster.itemIds || []).map((id) => byId.get(id)).filter(Boolean);
  const lead = byId.get(cluster.leadId) || items[0];
  if (!lead) return null;

  const gente = new Map();
  const otras = new Map();
  for (const it of items) {
    const e = it.brief?.entities || {};
    for (const p of e.people || []) gente.set(p.name, (gente.get(p.name) || 0) + (p.count || 1));
    for (const [arr, tipo] of [[e.programas, 'programa'], [e.canales, 'canal'], [e.instituciones, 'institucion'], [e.empresas, 'empresa']]) {
      for (const o of arr || []) otras.set(o.name, o.type || tipo);
    }
  }

  // Un caso sin ninguna persona nombrada no puede ser capítulo de nada: sin
  // gente en común el puntaje de continuidad se topa en 1.5 y el umbral es 4.
  // Son la mitad del feed, así que no archivarlos es la mitad del peso.
  if (!gente.size && !lead.brief?.entities?.protagonist?.name) return null;

  return {
    id: cluster.id,
    titulo: lead.title,
    central: lead.brief?.central || lead.summary || '',
    url: lead.url,
    medio: lead.sourceName,
    image: items.map((i) => i.image).find(Boolean) || null,
    area: cluster.area || lead.area || null,
    heat: cluster.heat || 'frio',
    desde: cluster.firstSeen,
    hasta: cluster.latest,
    notas: items.length,
    grupos: cluster.independentGroups || 1,
    medios: [...new Set(items.map((i) => i.sourceName).filter(Boolean))],
    // Los otros titulares del caso. Pesan poco y hacen falta: el parecido de
    // texto entre casos se calcula sobre todos ellos, no solo sobre el guía.
    otrosTit: items.filter((i) => i !== lead).map((i) => [i.title, i.sourceName]).slice(0, 5),
    prot: lead.brief?.entities?.protagonist?.name || null,
    gente: [...gente],
    otras: [...otras],
  };
}

/**
 * Mezcla lo recién recolectado con lo que ya había.
 *
 * Un caso que sigue vivo se actualiza: puede haber sumado medios desde la
 * corrida anterior. Los más viejos que la retención se descartan.
 */
export function mezclarArchivo(previo = [], nuevos = [], dias = DIAS_ARCHIVO) {
  const corte = Date.now() - dias * 86400000;
  const por = new Map();

  for (const r of previo) {
    if (!r?.id || new Date(r.hasta).getTime() < corte) continue;
    por.set(r.id, r);
  }
  for (const r of nuevos) {
    if (!r?.id) continue;
    const antes = por.get(r.id);
    // El caso de ahora manda, pero conserva la primera vez que se vio: es lo
    // que permite decir hace cuántos días empezó la historia.
    por.set(r.id, antes ? { ...r, desde: antes.desde < r.desde ? antes.desde : r.desde } : r);
  }

  return [...por.values()].sort((a, b) => new Date(b.hasta) - new Date(a.hasta));
}

/**
 * Devuelve los casos archivados con la forma de un cluster y sus notas, para
 * que el constructor de historias no tenga que saber de dónde salieron.
 */
export function revivir(registros = []) {
  const clusters = [];
  const items = [];

  for (const r of registros) {
    const itemId = `arch-${r.id}`;
    clusters.push({
      id: r.id,
      itemIds: [itemId],
      leadId: itemId,
      firstSeen: r.desde,
      latest: r.hasta,
      area: r.area,
      heat: r.heat,
      size: r.notas || 1,
      independentGroups: r.grupos || 1,
      archivado: true,
    });
    // Los titulares secundarios vuelven como notas sin entidades: solo
    // aportan texto, que es para lo que se guardaron.
    for (const [n, par] of (r.otrosTit || []).entries()) {
      const [t, medio] = Array.isArray(par) ? par : [par, r.medio];
      const sid = `arch-${r.id}-${n}`;
      clusters[clusters.length - 1].itemIds.push(sid);
      items.push({ id: sid, title: t, url: r.url, sourceName: medio, published: r.hasta, brief: { entities: {} } });
    }
    items.push({
      id: itemId,
      title: r.titulo,
      url: r.url,
      summary: r.central,
      image: r.image,
      sourceName: r.medio,
      area: r.area,
      published: r.hasta,
      brief: {
        central: r.central,
        entities: {
          protagonist: r.prot ? { name: r.prot, type: 'persona' } : null,
          people: (r.gente || []).map(([name, count]) => ({ name, count, type: 'persona' })),
          programas: (r.otras || []).filter(([, t]) => t === 'programa').map(([name]) => ({ name, type: 'programa' })),
          canales: (r.otras || []).filter(([, t]) => t === 'canal').map(([name]) => ({ name, type: 'canal' })),
          instituciones: (r.otras || []).filter(([, t]) => t === 'institucion').map(([name]) => ({ name, type: 'institucion' })),
          empresas: (r.otras || []).filter(([, t]) => t === 'empresa').map(([name]) => ({ name, type: 'empresa' })),
        },
      },
    });
  }

  return { clusters, items };
}
