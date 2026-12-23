/**
 * Las áreas temáticas, en un solo sitio.
 *
 * Antes la lista vivía duplicada en el Radar y en la Línea, y los colores
 * solo existían dentro del mapa. Peor: "actualidad" era un cajón de sastre
 * que metía en el mismo montón al gobierno, la economía, un sismo, un
 * crimen y la contaminación del Mapocho. Con 83 casos ahí dentro y el
 * filtro "Solo espectáculos" puesto de fábrica, justo lo más comentado del
 * país quedaba invisible.
 *
 * Ahora ese cajón se parte en tres: policial, ciudad y actualidad.
 */
export const AREAS = {
  todas:         { label: 'Todo',            color: null,            corto: 'Todo' },
  famosos:       { label: 'Famosos y redes', color: 'var(--rose)',   corto: 'Famosos' },
  realities:     { label: 'Realities',       color: 'var(--violet)', corto: 'Realities' },
  tv:            { label: 'TV y rating',     color: 'var(--indigo)', corto: 'TV' },
  musica:        { label: 'Música',          color: 'var(--lime)',   corto: 'Música' },
  policial:      { label: 'Policial',        color: 'var(--coral)',  corto: 'Policial' },
  ciudad:        { label: 'Ciudad y medio ambiente', color: 'var(--amber)', corto: 'Ciudad' },
  judicial:      { label: 'Judicial',        color: 'var(--cyan)',   corto: 'Judicial' },
  actualidad:    { label: 'Actualidad',      color: 'var(--v-gris)', corto: 'Actualidad' },
  internacional: { label: 'Internacional',   color: 'var(--orange)', corto: 'Mundo' },
};

/** Las de espectáculo puro, el foco original del canal. */
export const ESPECTACULO = ['famosos', 'realities', 'tv', 'musica'];

/**
 * Lo que de verdad se comenta en Chile: espectáculo más los sucesos que
 * mueven conversación. Es el filtro que viene puesto de fábrica, en lugar
 * del antiguo "Solo espectáculos", que dejaba fuera el Mapocho y Bellavista.
 */
export const CONTINGENTE = [...ESPECTACULO, 'policial', 'ciudad', 'judicial'];

export const etiquetaArea = (k) => AREAS[k]?.label || k || 'Sin área';
export const colorArea = (k) => AREAS[k]?.color || 'var(--txt-3)';
