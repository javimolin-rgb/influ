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

**Historias** — los casos encadenados como relato. La pelea del lunes, la
disculpa del martes y la reacción del miércoles son tres casos y **una sola
historia**. Cada hilo muestra sus capítulos en orden, quiénes aparecen y, abajo
del título, **por qué la plataforma los unió** — para que el criterio se pueda
discutir en vez de tener que creerle.

**Mapa de contactos** — la red de quién aparece con quién. Cada persona,
programa, canal o institución es un punto; cada vínculo es una línea con el
color de su tipo. El mapa crece solo: cada nombre nuevo que sale en una nota se
engancha a los que ya estaban. Al tocar un nombre, el mapa se reduce a su
círculo cercano y el panel explica de qué se conocen, **con la frase de la nota
donde se vio**.

**Línea de tiempo** — todo en orden de llegada, por día y hora, con la
temperatura de cada caso y una marca morada en los que son capítulo de una
historia más larga.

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

---

## Cómo decide que dos notas son el mismo caso

Antes de agrupar historias hay que agrupar notas. Dos medios cuentan lo mismo
con palabras distintas, así que comparar titulares palabra por palabra no basta.

| Señal | Qué mide | Cuándo alcanza |
|---|---|---|
| Jaccard | palabras compartidas sobre el total | ≥ 0,34 |
| Contención | cuánto del titular corto cabe en el largo | ≥ 0,70 por sí sola |
| Misma familia de hecho | los dos titulares describen una renuncia, unas disculpas, una muerte… | ≥ 0,38 de contención |
| Mismo protagonista o mismo par de personas | el elenco coincide | ≥ 0,38 de contención |

Y dos vetos, que mandan por encima de todo lo anterior:

- **Lugares distintos.** «Temblor en el norte» y «Temblor en el sur» comparten
  casi todas las palabras del titular y son dos sismos.
- **Hechos distintos con el mismo elenco.** La renuncia de Gallina y su
  reacción a las disculpas de Pamela comparten medio titular; juntarlas
  esconde que pasó algo nuevo. Con una sola persona en común no se veta,
  porque ahí «discusión» y «muerte» suelen ser un mismo suceso contado desde
  dos ángulos.

El veto vale para el grupo entero: si una nota contradice a *cualquiera* de
las que ya están dentro, no entra, por mucho que se parezca a otra.

Después hay una segunda pasada que funde grupos entre sí. La primera es voraz
—cada nota entra a un grupo y ahí se queda— y eso pierde las cadenas: cuatro
notas del despido de Gazzella quedaban en tres grupos porque la primera y la
tercera no se parecían entre sí, pero las dos se parecían a la cuarta.

## Cómo decide que dos casos son la misma historia

Una historia es **una secuencia de momentos**: pasó algo, después pasó otra
cosa. Cuatro medios contando el mismo despido son **un** momento, no cuatro.
Esa distinción es la que hace útil la vista, y es la parte difícil.

### Primero: quién une de verdad

Dos casos se encadenan cuando comparten gente **con peso en los dos**. Una
persona nombrada una sola vez y que nunca es protagonista no une nada: casi
siempre es la periodista que firma, o alguien de paso.

Pasaba de verdad: Cecilia Gutiérrez cubrió la disculpa de Pancha Merino y
también el romance de Camila Andrade con Marcelo Salas. Como su nombre estaba
en las dos notas, la plataforma las fundía en una historia que no existía.

| Señal | Puntos |
|---|---|
| Dos personas de peso en ambos casos | 3 a 5 |
| Una persona de peso en ambos | 1 |
| Mismo protagonista | +2 |
| Mismo programa, canal o institución | +0,5 cada uno (máx. 1) |
| El texto cuenta lo mismo | hasta +6 |
| Nombres compartidos pero de paso | +0,25 cada uno (máx. 0,5) |

Se unen desde 4 puntos, dentro de 21 días. **Sin una persona de peso en común
el puntaje se corta en 1,5**, por mucho que el texto se parezca.

### Después: cuántos momentos son

Dentro de una historia el parecido de texto **no sirve** para separar momentos.
Medido sobre el hilo real de Pamela Díaz y Rodrigo Gallina:

- "Gallina renuncia a Once Stream" ↔ "Gallina aceptó las disculpas" → **0,47**
  (hechos distintos)
- "Pamela rompe el silencio" ↔ "Pamela pidió disculpas" → **0,25**
  (el mismo hecho)

Los pares del mismo hecho salían *menos* parecidos que los de hechos
distintos, porque todos los titulares de una historia usan las mismas
palabras: los mismos nombres, el mismo programa, la misma pelea.

Lo que separa los momentos es **el hecho**. `hechos.js` lo nombra con un
catálogo de quince: renuncia, disculpa, acepta las disculpas, acción judicial,
muerte, embarazo, romance, quiebre, pelea, rompe el silencio, logro, salud,
fichaje, acusación y declaración. Dos casos con el mismo hecho a menos de tres
días son el mismo momento.

**Lo que va detrás de "tras" es el antecedente, no el hecho.** En "rompe el
silencio tras discusión con Gallina" lo que pasó es que habló; la discusión es
de ayer. Sin esa distinción la historia entera se clasificaba como pelea.

Y una nota en la que no se reconoce ningún hecho **no abre un momento nuevo**:
casi siempre es otro medio con un titular hecho de puras comillas. Se arrima al
momento más parecido en vez de hacer creer que hubo novedad.

### Lo que no llega a historia

Un hecho que cubren varios medios a la vez no es una secuencia, pero tampoco es
ruido: es la señal de que algo está pegando ahora. Va en su propio bloque,
**"Un hecho, varios medios"**, con los titulares de cada redacción para
comparar enfoques. Si mañana aparece un momento nuevo, sube a historias.

## Cómo decide de qué se conocen dos personas

**La regla de oro: el vínculo solo cuenta si el verbo está entre los dos
nombres.** "Pancha Merino pide disculpas a Cami Andrade tras dichos sobre la
muerte de su padre" las relaciona por la disculpa, no por el padre: esa palabra
viene después del segundo nombre y no cuenta.

| Vínculo | Color | Se dispara con |
|---|---|---|
| Familia | violeta | hijo, madre, hermana, sobrino… |
| Vínculo sentimental | rosa | pareja, pololeo, esposo, romance, separación… |
| Disculpa o acercamiento | verde | se disculpó, perdón, hicieron las paces… |
| Causa legal | ámbar | demandó, querella, tribunal, injurias… |
| Conflicto | coral | peleó, encaró, funó, escándalo con, papelón con… |
| Apoyo público | verde | defendió, respaldó, felicitó… |
| Trabajan juntos | cian | compañeros, fichó, vuelve a, proyecto con… |
| Nombrados juntos | gris | solo aparecen en la misma enumeración |
| Aparecen juntos | gris punteado | no reconoció el verbo |

### Las cuatro cosas que hace y un buscador de palabras no

**Distingue listas de relaciones.** "Luz Valdivieso, María José Prieto y Belén
Soto le manifestaron su apoyo" es una lista de tres apoyando a una cuarta
persona: entre ellas no hay apoyo. Solo si el verbo que sigue a la lista es
recíproco ("Pamela y Gallina **pelearon**") la relación se aplica dentro.

**Guarda la dirección, y la saca de la preposición.** "Maripán presentó una
querella **contra** Tuitera" va en un sentido; "terminó con disculpas públicas
**de** Maripán" va en el otro, porque el que se disculpa viene después del "de".

**Marca el estado.** La Guía lo pide y aquí está codificado:

- **presunto** — la nota dice "habría", "supuesto", "trascendió" o lo da como
  rumor. La línea del mapa sale semitransparente y pesa 30% menos.
- **desmentido** — alguien lo niega en la propia nota. "Camila Andrade salió a
  desmentir supuesto romance con Marcelo Salas" queda registrado como romance
  **desmentido**, no como romance.
- **disputado** — un medio lo afirma y otro lo niega. Se avisa.

**No afirma disparates por tipo de entidad.** Un canal no es pariente de nadie
ni se reconcilia con nadie; si un lado no es una persona, el vínculo baja a
"trabajan juntos". Y el que ataca tiene que ser alguien: "Moulian arremetió
contra Gran Hermano" vale, "Once Stream peleó con Pamela" es un cruce de
nombres y se descarta.

Un vínculo estrecho (familia, romance, disculpa, causa legal) **no se reparte a
una lista entera**: se aplica solo a los nombres que tocan el verbo. "X, esposo
de López, Gutiérrez precisó…" casa a X con López, no con Gutiérrez.

---

## Qué nombres entran al mapa

El mapa es tan bueno como los nombres que detecta, y en un titular **todo va
capitalizado**, así que "Sustentabilidad de Codelco Andina" tiene la misma
forma que "Miguel de la Fuente". Las reglas que separan una cosa de la otra:

| Regla | Qué descarta |
|---|---|
| Sufijo abstracto en la primera palabra | -ción, -dad, -miento, -anza… («Rehabilitación del Consumo de Drogas») |
| Sustantivo común al inicio | aguas, tranque, playa, formulario, penal, cárcel… |
| Palabra que nunca va en un nombre | banco, ministerio, premier, league, universidad… en *cualquier* posición |
| Club deportivo | Colo Colo, Universidad de Chile, Audax Italiano… |
| Verbo imperativo de titular | «Mirá la Premier League», «Revisa cuál fue…» |

Con una lista de excepciones para los nombres de pila que sí terminan en esos
sufijos: Soledad, Esperanza, Trinidad, Constanza, Asunción, Libertad…

Los apellidos con partícula de dos palabras («Miguel de la Fuente», «Juan de
la Cruz») se reconocen desde ahora: antes la expresión admitía una sola
partícula y esas personas faltaban del mapa por completo.

## Cómo leer el mapa

- **La forma** dice qué es: círculo persona, cuadrado programa o canal, rombo
  institución.
- **El color del punto** dice de qué área viene la persona.
- **El color de la línea** dice de qué se conocen; la línea punteada marca lo
  presunto.
- Se dibujan los **60 nombres más conectados**; abajo dice cuántos quedaron
  fuera, porque callarlo haría creer que el mapa está completo.
- «Solo los que dicen algo» esconde los vínculos de «aparecen juntos», que son
  casi seis de cada diez.

## En el teléfono

Hay una versión de teléfono de verdad, no el escritorio estrechado. Lo que
cambia por debajo de 860 px de ancho:

**Barra inferior fija** con las cuatro secciones que usas al grabar —Radar,
Historias, Estudio, Calendario— y un botón «Más» que abre una hoja con Mapa,
Línea, Fuentes, Caso, el tema y el repositorio. Antes el riel lateral se
convertía en un carrusel horizontal que mostraba UNA sección: parecía que la
app tenía una sola pestaña, y estando en el Mapa la barra decía «Radar».

**Filtros plegados** detrás de un botón que lleva un contador de cuántos
tienes puestos. Antes ocupaban la pantalla entera: pasabas por un buscador,
tres desplegables y ocho chips antes de ver un caso.

**Por tandas.** El Radar pinta 18 casos y la Línea 25, con un botón para
traer más. El Radar medía 50.000 px de alto en un teléfono —medio centenar
de metros de scroll— y la Línea casi 30.000. Ahora son 8.500 y 4.500.

**El grafo del mapa se arrastra de lado** en vez de encogerse: a 340 px de
ancho los nombres quedaban en unos 3 px y no se leía quién era quién.

El teleprónter ya funcionaba bien en vertical; solo se le puso fondo opaco a
la barra de botones, porque el guion se veía correr por detrás justo
mientras lees.

No se perdió ninguna función: las ocho secciones, el tema y el repositorio
siguen alcanzables.

## De dónde salen los datos (y cada cuánto)

Hay dos caminos y conviene saber cuál te está sirviendo:

**La Acción de GitHub** recolecta y deja los datos publicados en el repo. El
cron pide cada 10 minutos, pero medido en este repositorio GitHub la corre
cada 5 o 7 horas: retrasa y se salta los cron frecuentes en repos pequeños, y
no se puede forzar. Todas las tandas que corren terminan bien; el problema es
cuándo arrancan.

**El navegador**, que es el que de verdad da el último minuto. Al abrir la
página, si lo publicado tiene más de 25 minutos, sale a buscar los medios él
mismo y rearma casos, historias y mapa sobre la marcha. Mientras la dejes
abierta repite el intento cada 15 minutos. El botón «Actualizar ahora» hace
lo mismo cuando tú quieras.

O sea: la Acción es la base tibia para que la página nunca abra vacía, y el
navegador es el que te pone al día. Si ves un caso que no estaba, es que
acaba de traerlo en vivo.

## El radar y sus filtros

La barra de arriba cuenta todos los casos; los chips, solo los que pasan el
filtro. Eran dos cifras distintas para lo mismo en la misma pantalla, así
que ahora hay una línea que las une: «Ves 87 de 186 casos», con un botón
para quitar los filtros.

**Solo espectáculos** viene puesto, porque ese es el foco. Las áreas que
apaga siguen mostrando cuántos casos esconden —Actualidad suele tener más
que todo lo demás junto— y pinchar una la enciende.

El agrupado usa un solo nombre por persona, igual que el mapa y las
historias. Sin eso leía «Diego Armando Maradona» y «Diego Maradona» como dos
personas distintas y dejaba una misma condena repartida en dos casos.

## El estudio: escribir y grabar

El guion **no es un bloque de texto, es una secuencia con tiempos**. En un
vertical el gancho tiene tres segundos y el cierre seis; saber cuál se pasó es
la diferencia entre un video que retiene y uno que no.

Cada bloque lleva tres cosas:

- **Qué digo** — el texto hablado.
- **Qué se ve** — el texto sobreimpreso. Grabando maquillándose esto es la
  mitad del mensaje, porque la mayoría mira sin sonido.
- **Su tiempo** — segundos hablados contra el objetivo del tramo, en rojo si
  se pasó. Arriba, una barra reparte el video por bloque: se ve de un vistazo
  en qué se te está yendo el tiempo.

| Bloque | Objetivo |
|---|---|
| Gancho | 3 s |
| Qué pasó | 8 s |
| Dato 1 y Dato 2 | 9 s cada uno |
| La frase | 6 s |
| Cierre | 6 s |

Los bloques se renombran, se reordenan y se borran. Los botones de **Pegar al
guion** mandan cada cosa a su bloque: un gancho va arriba, una cita va a "La
frase", un punto clave va a los datos.

**Contar la historia completa** aparece cuando el caso es parte de una
historia con varios momentos, y arma un guion que los recorre en orden: para
los videos de "te explico cómo llegamos acá".

### El teleprónter

Va en **palabras por minuto**, no en píxeles por segundo, así que la velocidad
significa algo: 162 ppm es el ritmo normal de un vertical, y abajo dice cuánto
dura el guion a ese ritmo. Tiene tamaño de letra, **espejo** (para leer
reflejado en un vidrio frente al lente) y muestra el nombre de cada bloque y
su texto en pantalla mientras lees. Espacio pausa, las flechas cambian el
ritmo, Esc cierra.

El guion se guarda solo en el navegador mientras escribes, y el estudio
recuerda el último caso: si recargas, sigues donde ibas.

---

## La línea de tiempo

Existe para dos cosas: ver **a qué hora se movió el día** y seguir una
historia momento a momento.

- Se agrupa **por hora**, con una barra proporcional al lado: antes era una
  lista plana de 130 titulares y no se veía ningún pico.
- Los rangos llevan su número al lado, y los que no añaden nada no aparecen:
  con un feed de un día, «3 días» y «Semana» devolvían exactamente lo mismo
  que «24 h».
- Tiene filtro de área, igual que el radar. Sin él había que recorrer 190
  casos para encontrar los 78 de farándula.
- Las filas son compactas a propósito: aquí se barre, se lee en el caso.

En toda la plataforma un tramo de una historia se llama **momento**, no
capítulo. Antes cada vista usaba una palabra distinta.

## El estudio

El guion no es un bloque de texto: es una secuencia con tiempos. El gancho
tiene tres segundos y el cierre seis, y cada bloque lleva su cronómetro y su
texto en pantalla, porque casi nadie mira con sonido.

Los tiempos de cada tramo viven en un solo sitio, junto al generador que los
respeta. Antes había una copia en la vista y otra en el generador, no
coincidían, y el borrador incumplía casi todos los tramos: pedía 40 segundos
y entregaba 51. Ahora cada bloque se recorta a los segundos que anuncia,
cortando en frase, en coma o en palabra entera, nunca a media palabra.

Un borrador es un punto de partida, no un guion terminado: sale de frases
del artículo, así que suena a prensa y hay que pasarlo a tu voz. Para eso
están el panel de pegar, el botón de rehacer y el de armar el guion de la
historia completa.

El teleprónter tiene velocidad, pausa, tamaño y modo espejo, y se cierra con
Escape.

## Las historias y la memoria

Una historia es una secuencia de momentos: la pelea del lunes, la disculpa
del martes, la reacción del miércoles. Para verla hace falta recordar el
lunes, y ahí estaba el problema: los feeds de los medios abarcan unas pocas
horas —en la práctica el feed completo cubría **17**— y cada recolección
borraba la anterior. Ninguna historia podía durar más de un día.

Por eso existe `data/archivo.json`: una versión mínima de cada caso que
sobrevive entre corridas, **21 días**, la misma ventana que usa el
encadenado. Un caso completo pesa unos 3 KB; archivado, unos 800 bytes, y
solo se archivan los que tienen alguna persona nombrada, porque sin gente en
común el puntaje de continuidad nunca llega al umbral. Eso deja fuera la
mitad del feed sin perder nada.

El navegador no carga ese archivo: lo lee la recolección para armar las
historias, y la página recibe solo el resultado.

Una historia necesita **dos personas de peso en común**, o un protagonista
compartido más parecido de texto. Compartir un solo nombre no basta: una
periodista que firma dos notas no las convierte en la misma historia.

## Las fuentes y su estado

La tabla no dice solo si el feed respondió: eso no basta para saber si un
medio sirve. Distingue cuatro cosas que antes se pintaban igual:

| Estado | Qué significa |
|---|---|
| **N notas** | Trajo notas en la última recolección. |
| **Nada en 48 h** | El feed contesta bien, pero no tiene nada reciente. Casi siempre es que el medio dejó de publicar. |
| **Falló esta vez** | Un tropiezo de red. Se arregla solo en la corrida siguiente. |
| **Falla hace N corridas** | Caído de verdad. |

La diferencia entre las dos últimas necesita memoria entre corridas, así que
cada recolección arrastra del archivo anterior cuándo fue la última vez que
la fuente trajo algo.

Dos datos más por fila: **hace cuánto publicó lo más nuevo** —una fuente
puede responder perfecto y llevar meses muerta— y **cuántas de sus notas
llegaron al Radar**, que es menos de las que ofrece: se van las repetidas
entre medios, las columnas de opinión y las que no caben en el tope de 220
notas más recientes entre todas las fuentes.

## El calendario

Es el único sitio donde los datos son **tuyos y no se recalculan**: lo que
agendas vive en este navegador. Por eso el panel de «Tus datos» con exportar
e importar no es un adorno.

- Desde la ficha de un caso, **Agendar para grabar** lo deja en hoy con el
  titular como punto de partida y el resumen en las notas; después lo mueves
  de día.
- **Lo que viene** lista lo pendiente sin tener que ir pinchando día por día,
  y avisa de lo que quedó atrás sin grabar.
- Cada entrada dice **dónde se publica** (Instagram, TikTok, YouTube). El dato
  se guardaba desde el principio pero no se veía en ninguna parte.
- Los cuatro estados —idea, planificado, grabado, publicado— se cambian desde
  la propia fila, sin abrir el formulario.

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
5. Encadena las historias y arma el mapa de contactos
6. Escribe `data/feed.json`, `data/red.json` y `data/status.json`
7. Hace commit **solo si algo cambió**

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
- Los nombres se detectan por mayúsculas, sin diccionario de personas. Hay
  filtros para cargos, lugares, empresas, programas y marcas de medios, pero
  **de vez en cuando se va a colar algo que no es una persona**. Si ves uno
  repetido, agrégalo al filtro en `assets/js/analysis/entities.js`.
- El mapa muestra como máximo 60 nombres a la vez (70 al enfocar a alguien).
  Con más, deja de leerse. El control de **fuerza mínima** sube ese corte.
- En una ventana de un día suele haber **una sola historia** de verdad. No es
  un fallo: las secuencias toman días, y la vista se llena a medida que el bot
  acumula. Mientras tanto, lo de abajo ("Un hecho, varios medios") es lo que
  está pegando ahora.
- El guion y el calendario viven solo en **este** navegador. No hay cuenta ni
  sincronización: si cambias de computador, no viajan.
- El catálogo de hechos tiene quince entradas y está escrito para farándula y
  noticias chilenas. Un hecho que no esté en la lista queda sin clasificar, y
  esa nota se arrima al momento más parecido en vez de abrir uno propio.
- Cerca de un tercio de los vínculos quedan como "aparecen juntos" o
  "nombrados juntos". Es a propósito: **se prefiere no decir nada antes que
  decir algo falso.** Si el motor no encuentra el verbo entre los dos nombres,
  no inventa la relación.
- Cuando entre dos nombres se cuela un tercero, el vínculo puede saltar al
  nombre equivocado. Los filtros bajan mucho ese caso, pero no a cero.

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
                            puntaje, agrupación, relaciones, hechos,
                            historias, grafo
assets/js/ingest/           parsers, normalización, fetch con proxies, vivo
assets/js/codes/            los 15 códigos y su renderizado
assets/js/views/            radar, historias, mapa, línea, caso, estudio,
                            calendario, fuentes
scripts/ingest.mjs          el mismo pipeline, en Node, para la Action
data/sources.json           el registro de medios (editable)
data/feed.json              lo que escribe la Action
data/red.json               historias encadenadas y mapa de contactos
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
| `1`–`8` | Cambiar de vista |
| `Esc` | Cerrar teleprónter o modal |

## Qué busca Chile (Tendencias)

La pestaña **Tendencias** lee lo más buscado en Google Chile y lo cruza con
tus casos. Lo parte en dos listas:

- **Se busca y no lo tienes.** Ningún medio de tu lista lo ha contado todavía,
  o la recolección no llegó. Es donde puedes llegar primero.
- **Se busca y ya lo tienes.** Con un botón para abrir el caso.

Para decidir si un caso habla de un término se usa **contención**, no
parecido: "mapocho" son dos palabras y un titular quince, así que medir si
se parecen los dejaría siempre fuera. Se mide si las palabras de la búsqueda
están dentro del caso. Si encajan varios, gana el de mayor puntaje del Radar.

### Qué no se mide, y por qué

Pediste Google, IA, Instagram y TikTok. Solo Google es posible:

| Fuente | Estado |
|---|---|
| Google Trends Chile | **Funciona.** Público, sin credenciales. |
| TikTok | Necesita credenciales de su API comercial. |
| Instagram | Igual: hace falta cuenta de empresa y token. |
| Reddit Chile | Responde 403 a peticiones automáticas. |
| ChatGPT, Gemini y otras IA | No publican qué les pregunta la gente. No existe fuente. |

Prefiero decírtelo a que creas que estás viendo las cinco y veas una.

## Las áreas y sus colores

Cada área tiene un color fijo, y es el mismo en el filtro del Radar, en la
ficha de cada caso y en el mapa. Viven en un solo archivo,
`assets/js/core/areas.js`, para que no se separen nunca:

| Área | Color |
|---|---|
| Famosos y redes | rosa |
| Realities | violeta |
| TV y rating | índigo |
| Música | lima |
| Policial | coral |
| Ciudad y medio ambiente | ámbar |
| Judicial | cian |
| Actualidad (política, economía) | gris |
| Internacional | naranja |

El filtro de fábrica se llama **"Lo que se comenta"** y deja ver farándula,
realities, TV, música, policial, ciudad y judicial. Antes era "Solo
espectáculos" y escondía lo del Mapocho y los casos policiales, que es justo
lo contrario de lo que sirve para hablar de actualidad. Política, economía e
internacional siguen a un toque de distancia.

## De dónde viene cada historia (el trasfondo)

La nota de hoy casi nunca explica por qué importa. Que Parived desaloje un
departamento no se entiende sin los audios de 2022; que una minera empiece a
construir no se entiende sin el permiso que le dieron y el que le quitaron.

Por eso, en cada recolección se abre un **expediente** por protagonista
recurrente y por pareja de una historia: una búsqueda en Google Noticias que
devuelve la cobertura de años anteriores, no solo la de hoy. Aparece en la
ficha del caso, bajo **"De dónde viene esto"**, y en la Línea, bajo
**"Antes de esto"**.

Cada hito es un titular real, con su fecha, su medio y cuántos medios lo
cubrieron. No hay ni una frase escrita por la plataforma: si lo cuentas en un
video, lo puedes respaldar.

### Tres decisiones que importan

**Dos consultas, no una.** Sin operador de fecha, el buscador premia lo
reciente y devuelve los últimos tres meses, que es justo lo que ya tenemos.
La segunda consulta lleva `before:` y es la que abre los años. Medido con la
minera Dominga: la primera da 2026; la segunda, de 2015 a 2026, con la
aprobación, el rechazo y el inicio de obras.

**El tema, no solo el nombre.** Buscar `"SQM"` devuelve un año; buscar
`SQM litio Chile` devuelve cuatro. Las palabras del tema salen de los
titulares del propio caso.

**Pertinencia antes que cantidad.** Buscar `"Tonka Tomicic" departamento
parived` también devuelve "Así lució Tonka Tomicic a la espera del partido
entre Chile y Brasil". La nombra, pero no es del tema, y colada en la línea
de tiempo hacía que el guion dijera que la historia del desalojo empieza en
una foto de fútbol de 2015. Un hito tiene que nombrar lo que buscaste **y**
tocar el tema.

## Dos guiones, no uno

- **Versión corta** (`/guion`): unos 40 segundos, solo lo de hoy. Para una
  noticia suelta.
- **Versión contada** (`/contado`): unos dos minutos. Gancho, lo que pasó hoy,
  de dónde viene (con cuatro momentos fechados del expediente), quién es
  quién, los datos, la cita, lo que todavía no se sabe, y el cierre.

Cuando hay trasfondo, el borrador se abre en la versión contada. La corta
queda a un botón.

"Más completo" no es "más largo": cada línea del trasfondo es un titular real
con su fecha. Si no hay expediente, ese bloque no existe en vez de rellenarse
con palabras. Y los avisos internos del Radar ("usa *habría*") ya no se leen
en voz alta: se traducen a la duda real que hay detrás ("esto está como
versión, no como hecho confirmado").

## El expediente de una empresa o un organismo

El trasfondo de una persona se arma preguntando por su asunto del día. El de
una empresa no sirve así: lo que hay que saber es **desde cuándo está en
Chile, quién le dio el permiso, cuántas veces la han sancionado y quién
respondió por ella cada vez**. Eso no sale de los titulares de hoy, hay que
preguntarlo aparte.

Por eso, cuando en una noticia aparece una empresa o un organismo con nombre
propio, se le hacen cuatro preguntas además de la del día, cada una con sus
propias palabras clave:

| Hilo | Qué busca |
| --- | --- |
| **Llegada y operación** | cuándo llegó, qué compró, qué faena abrió |
| **Permisos** | permiso ambiental, aprobación, resolución, rechazo |
| **Sanciones** | multa, cargos, superintendencia, demanda, sumario |
| **Quién respondió** | ministro, gobierno, Contraloría, comisión investigadora, renuncia |

Cada hilo tiene un color en la ficha del caso, y el guion largo muestra en
pantalla de qué hilo es cada momento: *PERMISOS · febrero de 2017*,
*SANCIONES · diciembre de 2024*. Al elegir los cuatro momentos que se cuentan,
se toma **uno de cada hilo** y se ordenan como se entienden, no solo por
fecha: sin el permiso de 2017 y el rechazo de 2022, la multa de 2025 parece
que salió de la nada.

Un ejemplo real, el de Anglo American tal como quedó armado:

```
2014  Llegada     detiene sus operaciones en Los Bronces tras disturbios
2017  Permisos    advierte que abandonará El Soldado si no recibe el permiso
2022  Permisos    la autoridad ambiental rechaza su megaproyecto
2024  Sanciones   le formulan tres cargos graves por incumplimientos
2025  Sanciones   la DGA le aplica una multa millonaria por extraer agua
2026  —           Chile denuncia a sus ejecutivos por contaminar el Mapocho
```

**Qué no entra.** Las palabras que son un sustantivo común antes que una
organización —*Fiscalía*, *Tribunales*, *Seremi de Salud*— quedan fuera de
este trato. Preguntarle a "Fiscalía" desde cuándo opera no significa nada, y
además traía expedientes de la Fiscalía de Morelos y la de Oaxaca, porque la
palabra se usa igual en media América Latina.

## Qué área sube

El radar distingue las áreas por color, pero no dice cuál está creciendo.
Esa es la vista **Qué sube**, y mide tres cosas distintas que conviene no
confundir:

| Columna | De dónde sale | Qué significa |
| --- | --- | --- |
| **Ritmo** | hora de publicación de las notas | cuánto se está hablando de eso ahora |
| **Búsquedas** | volumen de Google Trends | cuánto lo busca la gente |
| **Casos** | tu propio radar | cuánto tienes tú |

**El ritmo no se mide en bruto.** Comparando cada área consigo misma, a las
tres de la mañana *todas* bajaban un 40%: no es que la noticia se enfriara,
es que de madrugada los medios chilenos publican la mitad. Lo que se compara
es el **trozo de la torta** que se lleva cada área, no cuántas notas hay. Con
menos de seis notas entre las dos ventanas no se enseña porcentaje, sino
«pocos datos»: con tres notas, un número con decimales es ruido disfrazado
de dato.

**El hueco** es la diferencia entre lo que se busca y lo que tienes. Junto a
cada hueco va el término que lo empuja, porque Google Trends con `geo=CL`
trae bastante tráfico que no es de acá y conviene que lo juzgues tú: si dice
*Música (martin palermo)*, ya sabes que no es un hueco tuyo.

**Lo que se aparta solo.** Las búsquedas cuyos titulares vienen en inglés
—partidos de la NBA, códigos de promoción de casas de apuestas— no entran en
el pulso de ningún área, pero se enseñan en su propia lista para que no
parezca que se perdieron.

Pulsando un área se abre el radar ya filtrado por ella.

### Dos áreas nuevas, y un cajón que estaba mintiendo

Al montar esto apareció que el clasificador, cuando no encontraba nada,
devolvía **«famosos» por defecto**. De las 99 notas que había en esa área,
**79 estaban ahí por descarte**: la muerte de Clint Eastwood, una cuarta
entrega de Iron Man, la parrilla de Meganoticias. Cualquier recuento por área
mentía, y el de esta vista habría mentido igual.

Ahora el defecto es «actualidad», que es un nombre honesto para lo que no se
sabe clasificar, y se sumaron las dos áreas que faltaban:

- **Deportes** — se buscaba y caía entero en actualidad, junto a una ley de
  presupuesto.
- **Cine y series** — Eastwood y Marvel caían en famosos por descarte.

## El calor de un caso

Pedí revisar esto creyendo que el radar no tenía decaimiento por antigüedad.
**Lo tenía**: `freshness()` en `score.js`, con vida media de 4 horas. Lo que
estaba mal era otra cosa, y hace falta explicarla porque no es evidente.

**Por qué recalcular el puntaje no arreglaba nada.** El decaimiento es
exponencial, así que al pasar las horas multiplica a *todos* los casos por la
misma constante. Recalculado ocho horas después, el orden del radar no se
movía ni un puesto: los ocho primeros seguían siendo los ocho primeros, en el
mismo orden. Lo único que cambiaba era el número.

**El problema real estaba en la etiqueta.** «Ardiendo», «Caliente», «Tibio» y
«Frío» se decidían comparando ese puntaje contra números fijos (95, 70, 40).
Como el puntaje encoge solo, la etiqueta no medía qué tan grande era un caso:
medía hace cuánto se había publicado. Sobre los datos reales:

| | Ardiendo | Caliente | Tibio | Frío |
| --- | --- | --- | --- | --- |
| Antes, al recolectar | 1 | 3 | 11 | **173** |
| Antes, 9 h después | 0 | 0 | 0 | **188** |
| Ahora, al recolectar | 2 | 31 | 61 | 94 |
| Ahora, 9 h después | 0 | 5 | 82 | 101 |
| Ahora, a los 2 días | 0 | 0 | 0 | 188 |

Entre esos 188 «fríos» estaba la denuncia contra Anglo American por el
Mapocho, que era lo que más se movía ese día. Una tarjeta que dice «ya pasó,
úsalo solo si tienes un ángulo propio» sobre la noticia del día no avisa de
nada: enseña a no mirar la etiqueta.

**Cómo se decide ahora.** El calor es relativo a la tanda que tienes delante
—cuál es lo más fuerte de lo que hay— con dos frenos para que no mienta en un
día muerto:

- **Ardiendo**: entre el 5% de arriba, con dos o más medios independientes y
  con la última nota de las últimas 6 horas.
- **Caliente**: entre el 20% de arriba, y además reciente o con varios medios.
- **Tibio**: en la mitad de arriba.
- **Frío**: el resto, y **siempre** si la última nota tiene más de 18 horas,
  por muy arriba que esté.

**Se calcula al mirar, no al recolectar.** Si se guardara, una tarjeta
seguiría diciendo «ardiendo» nueve horas después. Se recalcula al cargar la
página y en cada cambio de vista; son 188 casos y no se nota.

## La Acción de GitHub, y por qué el archivo no crecía

El archivo guarda 21 días de casos, pero llevaba **dos**. La causa no era la
que parecía.

**Lo que creía:** que la Acción corre pocas veces. Es cierto —y está
medido—: pidiendo `*/10` (unas 138 veces al día), GitHub entregó **5
ejecuciones programadas en 23 horas**, un 3,6%. GitHub retrasa y descarta los
cron frecuentes y no hay forma de obligarlo desde el repositorio.

**Lo que pasaba de verdad:** la recolección escribe **seis** ficheros y la
Acción guardaba **dos**. Los otros cuatro se regeneraban en cada ejecución
para tirarse a la basura al terminar. Entre ellos `archivo.json`, que la
recolección lee, le mezcla lo del día y reescribe: al no guardarse, cada
ejecución partía otra vez del mismo archivo viejo. Con cinco pasadas al día
el archivo habría crecido perfectamente; lo que fallaba era que se tiraba.

Comprobado metiendo tres casos fechados a 5, 20 y 30 días y recolectando: los
de 5 y 20 sobrevivieron, el de 30 se descartó por pasarse de la ventana, y el
archivo pasó a decir «20 días de memoria». El mecanismo estaba bien desde el
principio.

**De paso, dos cosas más del mismo paso:**

- El cron pasa a `7,27,47` — menos agresivo y en minuto impar, porque los
  redondos son los primeros que GitHub descarta. Es una apuesta razonable,
  **no una certeza**: si en unos días sigue entregando cinco, el problema es
  de GitHub.
- La publicación ya no hace `git pull --rebase`. Con dos ficheros colaba; con
  seis, un conflicto era cuestión de tiempo, y un rebase conflictivo se queda
  a medias: el siguiente reintento se encuentra un rebase en curso y los
  cuatro se van en lo mismo, perdiendo la ejecución entera. Ahora los
  ficheros generados se apartan, la rama se pone como está en el remoto y se
  vuelven a dejar encima. Sin conflicto posible, porque entre dos versiones
  de una salida generada la buena es siempre la recién calculada.
  `sources.json`, que se edita a mano, no se toca.

Y conviene recordar que **la página no depende de esto**: si los datos
publicados pasan de 25 minutos, el navegador sale a buscar los medios él
mismo. Esta Acción sostiene el archivo, no el último minuto.
