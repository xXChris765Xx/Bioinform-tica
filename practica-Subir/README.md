# practica-07-itchio — Publicación del Observatorio Global de Cultivos

- **Integrantes:** Joel Iván Juárez León y Christopher Rebollar Pelayo
- **Profesor:** José Luis David Bonilla
- **Institución:** Universidad de Guadalajara · Bioinformática

Continuación del Laboratorio Bioinformático de Cultivo de la Práctica 05. Integra el simulador Three.js con un observatorio 3D que consulta clima (Open-Meteo y NASA POWER), biodiversidad (GBIF) y suelo (SoilGrids) mediante un proxy PHP FlightPHP. Permite explorar coordenadas, revisar idoneidad estimada, comparar ubicaciones, precargar una simulación y guardar análisis geográficos en MySQL.

## Objetivo y alcance de la práctica

Transformar el laboratorio bioinformático de la Práctica 05 en un observatorio global de cultivos que consulte datos públicos reales de clima, biodiversidad y suelo, y los integre con el motor de crecimiento. El observatorio permitirá explorar ubicaciones en un globo interactivo, consultar condiciones del sitio, comparar escenarios de cultivo y guardar los análisis asociados a sus simulaciones.

La solución se plantea en tres capas:

1. **Datos externos:** una API PHP con FlightPHP consulta GBIF, NASA POWER, Open-Meteo y SoilGrids. El servidor valida y normaliza las respuestas, maneja errores y protege las credenciales; las claves no se exponen en el navegador.
2. **Geovisualización:** una escena Three.js presenta la Tierra y sus marcadores georreferenciados. Al seleccionar una ubicación, el usuario consulta sus datos y puede iniciar una simulación. Mapbox GL o deck.gl pueden añadirse si se requiere una proyección cartográfica.
3. **Decisiones geo-agronómicas:** la lógica del cliente y MySQL relacionan clima, suelo, ocurrencias y resultados de crecimiento para mostrar riesgos, recomendaciones y rankings de idoneidad.

### Funciones previstas

- Consultar clima, suelo y biodiversidad para coordenadas seleccionadas.
- Mostrar registros de ocurrencia de una especie en GBIF y explorar su distribución.
- Iniciar simulaciones con condiciones del sitio y persistir el análisis geoespacial junto con sus resultados.
- Comparar dos ubicaciones para la misma especie y consultar un ranking de idoneidad.
- Aplicar reglas configurables, como alertar por precipitación anual inferior a 400 mm, temperatura media superior a 35 °C o pH inferior a 5.5.
- Mantener una caché de respuestas para reducir solicitudes repetidas y respetar los límites de las APIs.

El alcance implementado y sus limitaciones se detallan en las secciones siguientes.

### Fuentes de datos y documentación

- [GBIF Occurrence API](https://www.gbif.org/developer/occurrence): registros de presencia de especies.
- [GBIF Maps API](https://www.gbif.org/developer/maps): capas cartográficas de biodiversidad.
- [NASA POWER](https://power.larc.nasa.gov/api/): series agroclimáticas de radiación, temperatura y precipitación.
- [Open-Meteo](https://open-meteo.com): clima, pronóstico y geocodificación sin clave de API.
- [OpenStreetMap Nominatim](https://nominatim.org/release-docs/latest/api/Reverse/): localidad y región aproximada a partir de coordenadas.
- [SoilGrids](https://rest.isric.org/soilgrids/v2.0/docs): propiedades globales del suelo.
- [OpenLandMap STAC](https://docs.openlandmap.org/020-stac.html): capas de suelo de las fichas locales sin conexión.
- [three-globe](https://github.com/vasturiano/three-globe) y [lithosphere](https://www.npmjs.com/package/lithosphere): opciones para representar el globo con Three.js.
- [Threebox](https://github.com/jscastro76/threebox): integración de Three.js con Mapbox GL JS.

## Estado del proyecto

- El visor representa un limonero procedural con tronco, ramas, hojas y limones; conserva la jerarquía, viento, OrbitControls, raycasting y `requestAnimationFrame`.
- `database/schema.sql` define especies, plantas, simulaciones, mediciones y decisiones.
- `database/seed.sql` carga especies de referencia y una corrida de ejemplo con mediciones.
- `api/` contiene rutas FlightPHP para catálogo, simulaciones, mediciones, decisiones e indicadores de reportes.
- `api/src/geo.php` centraliza consultas cURL a Open-Meteo, NASA POWER, SoilGrids y GBIF, con caché MySQL y manejo de fallas por proveedor.
- `database/schema.sql` incluye `geo_cache` y `analisis_geograficos` para reutilizar respuestas y persistir análisis.
- `assets/gbif-occurrences.json` contiene los puntos GBIF precargados para las tres especies del catálogo; el mapa los lee localmente.
- `scripts/actualizar-ocurrencias-gbif.mjs` descarga una muestra actualizada desde GBIF y regenera el archivo local.
- `assets/geo-sites.json` guarda clima, suelo, localidad y conteos de cada foco que muestra el globo para las tres especies.
- `scripts/actualizar-sitios-offline.mjs` genera esas fichas a partir de la muestra GBIF y las capas públicas.
- `scripts/muestrear-suelo-offline.py` extrae pH, arcilla y arena desde capas GeoTIFF de OpenLandMap; `scripts/requirements-offline.txt` declara Rasterio.
- `vendor/` contiene las bibliotecas Three.js y Chart.js para que la interfaz no necesite descargarlas de un CDN.
- `geo-globe.js` crea el globo Three.js, convierte clics a coordenadas y resalta las ocurrencias GBIF con puntos luminosos.
- `assets/earth-blue-marble.jpg` aporta una textura terrestre de mayor resolución; se conserva un mapa procedural de respaldo.
- La vista Observatorio presenta datos del sitio, reglas de riesgo, ranking por especie y comparación A/B; permite transferir variables a la simulación.
- `simulation.js` implementa los cuatro modelos, índices de estrés y cosecha aproximada.
- La interfaz consume la API con `fetch`, presenta KPIs, gráficas, historial y exportación CSV/impresión PDF.

## Modelo de limonero

El reporte de requisitos del proyecto describe rangos óptimos de 17–28 °C, 50–70 % de humedad ambiental, al menos 6 horas de luz, pH 6–7 y umbral de estrés hídrico bajo 30 %. También describe el descenso diario de humedad del suelo por evapotranspiración, respuesta a riego y efectos de temperatura, luz y nutrientes. Estos datos son los parámetros iniciales del simulador, no una validación agronómica de un modelo de campo.

La entidad `especies` conserva óptimos y parámetros para que otras especies se puedan añadir. `plantas` contiene el estado inicial de cada árbol. `simulaciones` guarda el modelo y las condiciones elegidas. `mediciones` registra resultados por día y los índices de estrés. `decisiones` conserva reglas y recomendaciones emitidas.

La corrida visual comienza con el árbol adulto sin flores ni limones. El modelo didáctico inicia la floración, forma los primeros frutos después de 28 días simulados y los aumenta gradualmente durante los siguientes 120 días; el panel estima cuándo completarían ese ciclo.

## Base de datos

Importa primero el esquema y luego los datos de ejemplo en MariaDB/MySQL. Con XAMPP, arranca MySQL y ejecuta desde la carpeta del proyecto:

```sh
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS practica05_bioinformatica CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
mysql -u root -p practica05_bioinformatica < database/schema.sql
mysql -u root -p practica05_bioinformatica < database/seed.sql
```

Los scripts no seleccionan ni crean bases automáticamente: así se pueden importar también en un hosting que asigne otro nombre a la base. Selecciona la base correspondiente en phpMyAdmin o indica su nombre con `mysql nombre_base < archivo.sql`.

## API local

Requiere PHP 8.1+, Composer y MySQL 8 o MariaDB 10.4+ (MariaDB viene incluido con XAMPP). PHP necesita habilitada la extensión ZIP para que Composer descargue los paquetes. En XAMPP se habilita en `C:\xampp\php\php.ini` quitando el `;` de `;extension=zip`; después, abre una terminal nueva. La primera vez, desde `api/`:

```sh
composer install
Copy-Item .env.example .env
```

Configura las variables de conexión en `api/.env`. Inicia **MySQL** desde el panel de XAMPP y después inicia FlightPHP. En Windows puedes abrir `iniciar-api.bat` desde la carpeta del proyecto; también puedes ejecutar desde `api/`:

```sh
php -S 127.0.0.1:8000 index.php
```

Rutas disponibles:

| Método y ruta | Propósito |
| --- | --- |
| `GET /health` | Verifica la API y la conexión MySQL; úsala para comprobar el hosting |
| `GET /api/health` | Verifica API y conexión MySQL |
| `GET /api/especies` | Devuelve el catálogo activo |
| `GET /api/simulaciones` | Lista las últimas simulaciones |
| `GET /api/simulaciones/{id}` | Devuelve una simulación, mediciones y decisiones |
| `POST /api/simulaciones` | Crea una planta y una simulación |
| `POST /api/simulaciones/{id}/mediciones` | Persiste el estado de un día simulado |
| `DELETE /api/simulaciones/{id}/mediciones/despues/{dia}` | Recorta mediciones futuras al reanudar desde un día anterior |
| `POST /api/simulaciones/{id}/decisiones` | Guarda una recomendación |
| `GET /api/reportes/resumen` | Consulta top de biomasa y días hasta primeros frutos |
| `GET /api/geo/site?lat=...&lon=...&speciesId=...` | Consulta clima, suelo y ocurrencias GBIF para una ubicación; usa caché MySQL |
| `GET /api/geo/occurrences?speciesId=...` | Ruta auxiliar que consulta hasta 100 puntos GBIF; la capa del mapa usa el archivo JSON local |
| `POST /api/geo/analyses` | Guarda un análisis geográfico y su relación opcional con simulación/especie |
| `GET /api/geo/analyses` | Lista los últimos 50 análisis guardados |

### Publicar la base y la API para itch.io

itch.io aloja el ZIP estático del cliente; la API PHP y MySQL deben publicarse en un hosting externo con HTTPS. Crea una base en ese hosting, importa `database/schema.sql` y luego `database/seed.sql`, y configura el `.env` **solo en el servidor de la API** con `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` y `DB_PASSWORD`. Usa un usuario MySQL dedicado con permisos de lectura/escritura sobre esa base; no incluyas `.env` ni contraseñas en el ZIP.

En el frontend copia `.env.production.example` como `.env.production` y reemplaza el valor por la URL HTTPS pública que termina en `/api`, por ejemplo `https://api.ejemplo.com/api`. La API acepta HTTPS desde `*.itch.zone` y `*.hwcdn.net`; para otro dominio, agrégalo como origen exacto en `API_ALLOWED_ORIGIN`. Antes de subir el juego, comprueba `https://api.ejemplo.com/health`: debe responder JSON con `ok: true` y la conexión MySQL confirmada.

Los comandos de producción son `npm install`, `npm run build` y `npm run package:itch`. El ZIP `itch-html5.zip` deja `index.html` en su raíz. Para probar la salida, ejecuta `npm run preview` y abre la app; si la API no responde, aparece «Modo demo» y las corridas/reportes se conservan en el almacenamiento local de ese navegador (máximo 40 corridas). Ese respaldo no se sincroniza con MySQL ni con otros equipos.

#### InfinityFree

Los pasos específicos para InfinityFree están en `api/INFINITYFREE.md`. El paquete de la API se genera con `powershell -ExecutionPolicy Bypass -File scripts/package-infinityfree-api.ps1`; sube el contenido de `infinityfree-api.zip` a la raíz del dominio indicada por el panel y crea allí `.env` con las credenciales MySQL del proveedor. No reutilices las de XAMPP. La API expone `/health` en la raíz y las rutas `/api/...`; para el build de itch, `VITE_API_BASE_URL` debe terminar en `/api`.

El cliente Three.js consume estas rutas con `fetch`. La API usa PDO con consultas preparadas para los valores recibidos. Vite está habilitado en `http://127.0.0.1:5173`; también puedes usar Live Server en `http://127.0.0.1:5500`, `http://localhost:5500`, `http://127.0.0.1:5501` o `http://localhost:5501`.

## Puntos GBIF sin conexión

La capa del globo obtiene sus puntos de `assets/gbif-occurrences.json`; no consulta GBIF ni la API local al dibujarlos. El archivo incluido guarda muestras para Citrus limon, Solanum lycopersicum y Phaseolus vulgaris. Para renovar los datos cuando haya conexión, ejecuta desde la carpeta del proyecto:

```sh
node scripts/actualizar-ocurrencias-gbif.mjs
```

El generador consulta hasta 300 ocurrencias georreferenciadas en cada uno de los cinco países con más registros de cada especie, elimina duplicados y guarda la fecha, los totales y las coordenadas en el JSON. El archivo `assets/geo-sites.json` incluye una ficha por cada foco que el mapa muestra (hasta 30 por especie), con temperatura, humedad, precipitación anual, radiación, pH, arcilla, arena, localidad y conteo GBIF. Para actualizar las fichas mientras haya conexión, instala Rasterio y ejecuta:

```sh
python -m pip install -r scripts/requirements-offline.txt
node scripts/actualizar-sitios-offline.mjs
```

Al seleccionar un foco visible, la interfaz carga primero su ficha local por coordenadas; los focos guardados no dependen de FlightPHP ni de Internet. El generador lee las capas GeoTIFF de OpenLandMap mediante solicitudes por rangos; no descarga los mosaicos completos. El pH proviene de la capa superficial y la textura de una capa de 0–30 cm. Algunos píxeles pueden carecer de cobertura y se muestran como «Sin dato». Para usar los puntos y sus fichas sin Internet, conserva ambos JSON junto al proyecto y abre la aplicación mediante Live Server. El globo y las gráficas también cargan sus bibliotecas desde `vendor/`. Las coordenadas arbitrarias fuera de los focos guardados y las operaciones de guardado todavía requieren la API y sus fuentes externas.

## Cliente Three.js

Para desarrollo, instala dependencias con `npm install` y ejecuta `npm run dev` (o abre `index.html` mediante Live Server). El selector mantiene Citrus limon como especie enfocada. El panel permite cambiar modelo, clima, riego, nutrientes, pH y parámetros genéticos; iniciar y guardar corridas; recorrer la línea de tiempo para volver a un día guardado y reanudar desde allí; revisar reportes; cargar el historial; exportar CSV o imprimir un reporte en PDF. El visor incluye un espantapájaros junto al limonero. Las bibliotecas Three.js y Chart.js están incluidas en `vendor/`.

Al abrir Observatorio, la capa carga del JSON local los puntos georreferenciados y agrupa sus coordenadas en focos geográficos. Cada foco visible tiene una ficha climática y de suelo local, sin depender de FlightPHP, MySQL ni conexión a Internet. Consultar coordenadas arbitrarias fuera de esos focos y guardar análisis sí requiere la API y conexión a las fuentes públicas. Los focos representan una muestra de registros publicados en GBIF, no el conteo real de árboles ni la distribución completa.

## Preguntas y respuestas de la Práctica 07

Estas respuestas corresponden a la publicación del Observatorio Global de Cultivos en itch.io. Las cifras de archivos se refieren al paquete generado actualmente; las funciones de publicación que todavía dependen de configurar itch.io o InfinityFree se describen como pasos planeados.

### 1. ¿Qué partes del proyecto se pueden subir a itch.io y cuáles no? ¿Por qué?

Se sube `itch-html5.zip`, que contiene el cliente estático compilado: `index.html`, JavaScript, CSS y los recursos que necesita el juego. El ZIP actual incluye 10 archivos. itch.io sirve contenido estático, así que no ejecuta el backend PHP ni MySQL; `api/` y `database/` se despliegan por separado en un hosting compatible. El ZIP sí incluye copias de algunos recursos estáticos, como el modelo 3D y Chart.js.

### 2. ¿Qué hosting gratuito se eligió para el backend y qué limitaciones tiene?

Se eligió probar InfinityFree porque ofrece hosting PHP y MySQL gratuito. La API tiene configuración CORS para itch.io, pero un hosting compartido todavía puede aplicar filtros anti-bots, demorar o bloquear solicitudes entre dominios y restringir llamadas desde el iframe. Por eso el cliente incluye datos locales para el observatorio y almacenamiento local para corridas e informes cuando la API no responde.

### 3. ¿Cuál es el flujo navegador → itch.io → backend → API externa → caché MySQL → JSON?

El navegador carga el cliente desde el iframe de itch.io. Al consultar un sitio, el cliente envía `fetch` por HTTPS a FlightPHP. El backend valida la solicitud y busca una respuesta vigente en `geo_cache`; si no existe, consulta proveedores como GBIF, NASA POWER, Open-Meteo o SoilGrids mediante cURL, guarda las respuestas en MySQL y devuelve JSON. El cliente usa esos datos para actualizar el observatorio. Las corridas y análisis también pueden guardarse en la base cuando la API está disponible.

### 4. ¿Qué errores de CORS o mixed content se encontraron y cómo se resuelven?

El cliente publicado debe llamar a la API con HTTPS para que el navegador no bloquee la solicitud como mixed content. FlightPHP devuelve `Access-Control-Allow-Origin` solo para orígenes de itch.io, `hwcdn.net`, orígenes locales permitidos o los dominios exactos configurados en `API_ALLOWED_ORIGIN`; no usa `*`. También permite `GET, POST, DELETE, OPTIONS`, acepta `Content-Type` y `Authorization`, y responde `204` a la solicitud previa `OPTIONS`.

### 5. ¿Cómo funciona el modo demo y qué datos locales contiene?

El cliente incluye `assets/gbif-occurrences.json` y `assets/geo-sites.json`, con puntos y fichas de sitios para las tres especies del catálogo: limón, tomate y frijol. Esto permite explorar los focos guardados sin consultar la API. Las consultas geográficas en vivo pueden esperar hasta 30 segundos antes de cancelar; las demás solicitudes a la API usan hasta 6 segundos. Si no hay conexión, las corridas y los reportes se conservan en `localStorage` del navegador, hasta 40 corridas. Las coordenadas fuera de los sitios precargados pueden no tener ficha local.

### 6. ¿Qué optimizaciones se aplicaron al build y cuál es su tamaño?

Vite genera el build de producción con JavaScript y CSS empaquetados, minificados y con nombres versionados. En el build actual, el JavaScript principal ocupa 622,456 bytes, el CSS 14,634 bytes y `itch-html5.zip` ocupa 1,868,443 bytes; el ZIP contiene 10 archivos. No se guardó una medición comparable del proyecto antes del build, así que no se afirma una reducción porcentual.

### 7. ¿Cómo se evita exponer claves de API o contraseñas en el build publicado?

El cliente solo necesita conocer la URL pública de la API; las credenciales de MySQL están en `api/.env`, que no forma parte del ZIP de itch. Los proveedores usados por las consultas geográficas no requieren que el navegador reciba credenciales privadas. Si se agrega una API key en el futuro, debe leerse y usarse desde el backend, nunca desde `main.js` ni desde `.env.production`.

### 8. ¿Qué decisiones de título, portada, etiquetas y descripción ayudan a presentar el proyecto?

La ficha se plantea con el nombre **Observatorio Global de Cultivos**, una portada que muestre el globo 3D y sus marcadores, y una descripción inicial que explique que permite explorar sitios y comparar escenarios A/B de cultivo. Las etiquetas sugeridas son agricultura, ciencia y simulación. La página también debe incluir los créditos del equipo, del profesor y de las herramientas utilizadas.

### 9. ¿Cómo se comporta la aplicación en pantallas pequeñas y en pantalla completa?

El globo y la escena de Three.js observan los cambios de tamaño del contenedor con `ResizeObserver` y ajustan el renderizador y la cámara. La opción de pantalla completa se controla desde la configuración del juego en itch.io; conviene comprobarla en la página publicada además de revisar el tamaño adaptable dentro del cliente.

### 10. ¿Qué observaron dos personas externas al probar el proyecto y qué cambiarían?

En la prueba reportada por el equipo, dos compañeros pudieron girar el globo, pero no descubrieron enseguida que debían seleccionar los marcadores para explorar un sitio. Una mejora útil sería mostrar al inicio una indicación breve, como «Haz clic en un marcador para comenzar».

### 11. ¿Cómo se podría automatizar la publicación con Butler y GitHub Actions?

Se puede añadir un flujo de GitHub Actions que, al recibir cambios en la rama principal, instale las dependencias, ejecute `npm run build` y publique el resultado con Butler. La clave de itch.io se guardaría como secreto de GitHub y el comando subiría `dist/` al canal HTML5. Esta automatización es una mejora propuesta; no está configurada en el proyecto actual.

### 12. ¿Qué ventajas y desventajas tiene itch.io frente a GitHub Pages, Netlify o un hosting propio?

itch.io ofrece una página de proyecto fácil de compartir, con espacio para capturas, descripción y el juego integrado. Como el juego corre dentro de un iframe, las llamadas a un backend externo pueden requerir atención especial a HTTPS, CORS y los filtros del hosting. GitHub Pages y Netlify son opciones directas para servir un frontend estático; un hosting propio da más control sobre frontend y backend, pero requiere administrar el servidor y la base de datos.
