# Radar · Chile minuto a minuto

Plataforma estática (GitHub Pages) para detectar lo que está pasando en Chile
en este momento, entender cada caso en segundos y salir a grabar un vertical
para Instagram y TikTok sin perder tiempo leyendo notas completas.

No usa servidor, ni base de datos, ni dependencias: es HTML + CSS + JavaScript
de módulos nativos. Lo único que se mueve solo es una GitHub Action que cada
10 minutos sale a buscar noticias y vuelve a escribir `data/feed.json`.

---

## Qué hace

**Radar** — una tarjeta por *caso*, no por nota. Si BioBioChile, Meganoticias y
La Cuarta cuentan lo mismo, aparecen agrupados y la tarjeta dice cuántos
**grupos independientes** lo sostienen. Filtros por temperatura, confianza y
área; búsqueda por persona, programa o palabra.

**Caso** — la ficha de trabajo. Idea central, hasta 5 puntos clave (sin repetir
la idea central), citas textuales verificadas, fechas detectadas en el texto,
personas / canales / programas / instituciones mencionados, imagen de portada,
señales de confianza y qué falta por confirmar.

**Estudio** — editor de guion con contador de palabras, segundos hablados y
aviso de si cabe en un vertical. Teleprónter a pantalla completa con control de
velocidad y atajos de teclado. Checklist final antes de publicar.

**Calendario** — mes a mes, con estados idea / planificado / grabado /
publicado. Se guarda en el navegador; hay botones de exportar e importar.

**Fuentes** — el registro completo de medios con su nivel de confianza, riesgo
de rumor, para qué sirve cada uno y cuándo desconfiar. Incluye el *playbook*
("para confirmar un cahuín, parte por…") y las cuentas de Instagram a vigilar.

---

## Los códigos de barra (`/comando`)

Cada caso tiene 15 códigos. Todos hacen dos cosas: **dibujan el resultado ahí
mismo**, calculado con los datos de la nota, y **copian un prompt listo** por si
quieres pedirle una versión más larga a un chat de IA.

| Código | Qué entrega |
|---|---|
| `/flashcards` | Tarjetas pregunta-respuesta para memorizar el caso |
| `/stickynotes` | Tablero de post-its: quién, qué, cuándo, dónde, por qué |
| `/eli5` | El caso explicado sin jerga |
| `/coreconcepts` | Glosario de los términos del caso |
| `/storymap` | La historia en pasos numerados |
| `/socrates` | Preguntas que *te* hace a ti antes de grabar |
| `/compare` | Dos posturas o dos versiones, lado a lado |
| `/gancho` | Cinco aperturas para los primeros 3 segundos |
| `/guion` | Guion de 40 s con marcas de tiempo |
| `/caption` | Texto de publicación + hashtags |
| `/angulos` | Distintos enfoques para el mismo caso |
| `/bruto` | Plan de tomas y qué mostrar en pantalla |
| `/verificar` | Qué revisar antes de afirmar algo |
| `/riesgo` | Alertas legales y éticas del caso |
| `/preguntas` | Lo que la audiencia va a preguntar en comentarios |

Los siete primeros son los del video de referencia, adaptados a noticias.

---

## Cómo publicarlo en GitHub Pages

1. **Settings → Pages**
2. **Source:** Deploy from a branch
3. **Branch:** la rama de trabajo (`javieramolin/confident-shannon-nv8u7k`) y
   carpeta **`/ (root)`**
4. Guardar. En un par de minutos queda en
   `https://javimolin-rgb.github.io/influ/`

El archivo `.nojekyll` existe para que GitHub no procese el sitio con Jekyll y
sirva las carpetas tal cual.

---

## Cómo se actualiza solo

`.github/workflows/ingest.yml` corre cada 10 minutos (y a mano desde la pestaña
**Actions → Ingesta → Run workflow**). Lo que hace:

1. Lee `data/sources.json`
2. Descarga sitemaps de Google News y feeds RSS/Atom de cada medio
3. Normaliza, deduplica y agrupa en casos
4. Entra a las notas más fuertes a sacar cuerpo, imagen y citas
5. Escribe `data/feed.json` y `data/status.json`
6. Hace commit **solo si algo cambió**

> La Action necesita permiso de escritura: **Settings → Actions → General →
> Workflow permissions → Read and write permissions**.

También puedes correrla localmente:

```bash
node scripts/ingest.mjs --limit 60 --enrich-max 25
```

```bash
node scripts/ingest.mjs --source biobiochile --no-enrich
```

Y levantar el sitio para verlo:

```bash
python3 -m http.server 8777
```

El botón **Actualizar ahora** del sitio no espera a la Action: corre la misma
tubería en tu navegador. Como el navegador no puede pedirle datos a otro
dominio directamente, usa proxies públicos de CORS (AllOrigins, CodeTabs,
corsproxy.io, Jina Reader). Eso significa que **las URLs que consultas pasan por
un tercero**. Si prefieres evitarlo, no uses ese botón y deja que la Action
haga el trabajo.

---

## Editar las fuentes

Todo vive en `data/sources.json`. Para agregar un medio:

```json
{
  "id": "mimedio",
  "name": "Mi Medio",
  "short": "MiMedio",
  "type": "digital",
  "group": "independiente",
  "trust": "media",
  "rumorRisk": "medio",
  "enabled": true,
  "areas": ["farandula"],
  "homepage": "https://mimedio.cl/",
  "endpoints": [{ "kind": "rss", "url": "https://mimedio.cl/feed/" }]
}
```

`kind` acepta `rss`, `atom`, `news-sitemap`, `sitemap`, `sitemap-index-last`
(con `match` para elegir cuál) y `auto`. Puedes poner varios endpoints: si el
primero no devuelve nada, pasa al siguiente.

Para apagar un medio sin borrarlo: `"enabled": false`.

---

## Límites conocidos (a propósito, no son bugs)

- **24 Horas (TVN)** no publica feed ni sitemap de noticias en vivo; solo
  archivos mensuales comprimidos. Está en el registro como referencia manual,
  desactivado.
- **La CVC** (`lacvc.cl`) no resuelve DNS hoy. Queda registrado y desactivado;
  si el dominio vuelve, basta cambiar `enabled` a `true`.
- **Maldita Farándula** publica muy poco; es normal que aparezca con 0 notas
  recientes.
- **Instagram** no se puede leer sin credenciales. Las cuentas de la guía están
  en **Fuentes** como enlaces para abrir a mano.
- **El calendario y los guiones viven en el navegador** (localStorage). Si
  borras los datos del sitio, se pierden. Por eso están los botones de exportar
  e importar.
- Los resúmenes son **extractivos**: la plataforma elige frases que el medio ya
  escribió, nunca inventa texto. Si una nota está mal escrita, el resumen hereda
  ese problema.

---

## Criterio editorial

Las reglas vienen de la guía de medios y están codificadas, no son adorno:

- **Dos fuentes independientes.** Página 7 es del mismo grupo que BioBioChile,
  así que juntas cuentan como una sola confirmación.
- **"Habría", "trascendió", "aseguran"** bajan la confianza del caso.
- **"Fuentes cercanas" sin nombre** la bajan más todavía.
- **Cita directa al afectado** o **documento / fallo / video** la suben.
- La ficha marca material **sensible** (íntimo, menores, salud, causas
  judiciales abiertas) para que no se publique sin pensarlo.

---

## Estructura

```
index.html                  shell y carga
.nojekyll                   GitHub Pages sirve las carpetas tal cual
assets/css/tokens.css       colores, tipografía, espaciado, tema claro/oscuro
assets/css/app.css          todos los componentes
assets/js/app.js            arranque, ruteo por hash, atajos
assets/js/core/             dom, iconos, store (localStorage)
assets/js/analysis/         texto, señales, fechas, entidades, resumen,
                            puntaje, agrupación
assets/js/ingest/           parsers, normalización, fetch con proxies, vivo
assets/js/codes/            los 15 códigos y su renderizado
assets/js/views/            radar, caso, estudio, calendario, fuentes
scripts/ingest.mjs          el mismo pipeline, en Node, para la Action
data/sources.json           el registro de medios (editable)
data/feed.json              lo que escribe la Action
data/status.json            cómo le fue a cada medio en la última corrida
```

Los módulos de `analysis/` e `ingest/` son los **mismos archivos** en el
navegador y en Node. No hay dos versiones de la lógica que puedan desincronizarse.

---

## Atajos

| Tecla | Acción |
|---|---|
| `R` | Actualizar ahora |
| `/` | Buscar |
| `1`–`5` | Cambiar de vista |
| `Esc` | Cerrar teleprónter o modal |
