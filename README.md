# Xuper Desktop 0.1.5 — Windows 11 x64 y macOS

Versión independiente de escritorio basada en el código público de [cristianco7/XUPER-HYDRA-PORT-WEBOS](https://github.com/cristianco7/XUPER-HYDRA-PORT-WEBOS), revisión `8c81b29550de72c4aa175f54f669597796bb73f4`.

**Es una versión experimental. No es una conversión de la APK móvil 6.8.1 ni una publicación oficial de Xuper.**

![alt text](image.png)

## Cambios de la versión 0.1.5

- La barra deja de confundir el tramo de vídeo cargado con la duración total de la película o del capítulo.
- Barra, saltos e historial usan la misma duración completa. Los cambios del búfer HLS no hacen crecer el total mostrado.
- Se comprueba la duración del origen aunque el catálogo devuelva un valor positivo, para corregir datos cortos o provisionales al empezar.
- Si falta la duración completa, se muestra `--:--:--` mientras se obtiene, manteniendo los saltos ±10 segundos. No se usa el final del búfer como duración inventada.
- Cambiar o cerrar un vídeo borra la información del anterior y evita que sus eventos alteren el nuevo título.
- Se conservan la reproducción al minimizar y las correcciones previas del ratón, búsqueda, pausa, audio y subtítulos.

Las pruebas incluyen un HLS real que empieza con un tramo de cuatro segundos y luego publica los doce segundos completos, y un archivo de noventa segundos cuyo catálogo indica doce. La verificación de metadatos intenta obtener el total sin esperar a que termine el tramo corto ni retrasar la reproducción.

Cierra la versión anterior, extrae todo el nuevo ZIP en una carpeta nueva y abre su `Xuper Desktop.exe`. El perfil local conserva favoritos y preferencias.

## Cambios de la versión 0.1.4

- Minimizar u ocultar la ventana ya no ejecuta la limpieza que detenía el vídeo. Electron mantiene activos el reproductor y sus temporizadores en segundo plano; cerrar la app conserva la limpieza de recursos.
- La reproducción sigue en modo normal y fluido al minimizar, sin obtener de nuevo el enlace. Una pausa manual sigue siendo una pausa al restaurar la ventana.
- Se corrige la interpretación de duraciones numéricas: `duration` se trata en segundos y `runtimeMinutes` en minutos. También se aceptan duraciones en reloj, texto y milisegundos.
- Si faltan metadatos, una consulta breve con el FFmpeg incluido intenta recuperar la duración real del origen sin reemplazar ni detener la fuente activa.
- Si el origen no ofrece duración, los botones ±10 segundos siguen disponibles. La interfaz muestra `--:--:--`, sin inventar una duración total.
- Pulsar la barra sin duración conocida ya no abre una pantalla de carga ni dispara un falso error de reproducción después de 30 segundos. El arrastre por porcentaje requiere conocer la duración real del vídeo.

El sondeo de metadatos es opcional, limitado a ocho segundos y no modifica la sesión ni la reproducción. Puede no obtener duración de algunas señales o fuentes que no permitan leerla. El modo en segundo plano no evita que Windows suspenda el equipo.

La versión se entrega en un ZIP completo. Cierra la versión anterior, extrae todo el ZIP nuevo en otra carpeta y abre su `Xuper Desktop.exe`. El perfil local conserva favoritos y preferencias.

## Cambios de la versión 0.1.3

- Barra de reproducción con clic y arrastre del ratón. La posición se calcula sobre el tamaño real de la barra, también con escala de pantalla.
- Botones visibles para pausar/reanudar, adelantar 10 segundos y retroceder 10 segundos, abrir ajustes, seleccionar episodios y pedir pantalla completa.
- Botón **← Volver** visible: cierra el diálogo abierto o regresa del reproductor a la ficha y de la ficha al catálogo. También funciona desde búsqueda y ajustes.
- Al desplazar el vídeo en pausa se mantiene la pausa. En modo fluido se conserva la pista de audio y la duración completa al saltar.
- Los controles aparecen al mover el ratón y permanecen visibles al usarlos. Los subtítulos se desplazan para no taparlos.
- Controles de TV en vivo para lista de canales, canal anterior, favoritos persistentes, formato, reintento y diagnóstico.
- Selección de audio, subtítulos, tamaños, colores, formatos y episodios mediante clic.
- Se corrige la eliminación de la última lista M3U y se evitan instalaciones duplicadas por clics repetidos.
- Los filtros no implementados, las notificaciones remotas, la selección de calidad de TV y el bloqueo parental aparecen deshabilitados, con indicación de su disponibilidad.
- Se conservan los arreglos de sesión, mensajes de error, desplazamiento, búsqueda y carga progresiva.

El avance depende de que el vídeo informe una duración y admita saltos. La TV en vivo no ofrece una línea temporal para adelantarse. La revisión se realizó con vídeos sintéticos locales; la autorización de los servidores externos no está verificada.

Para actualizar, cierra la app anterior, extrae **todo el nuevo ZIP en una carpeta nueva** y abre su `Xuper Desktop.exe`. Los favoritos, listas y preferencias del perfil local se conservan.

## Cambios de la versión 0.1.2

- Las solicitudes simultáneas del catálogo y las fichas comparten una sola activación del dispositivo.
- Se elimina un bucle de reintentos de sesión que podía dejar la carga esperando; la activación termina o informa del fallo en 25 segundos.
- Los errores de ficha, capítulos y enlace se muestran también en la vista previa de una película, antes de obtener un vídeo.
- El reporte de Diagnóstico registra la fase y el error del último intento VOD; distingue las credenciales locales de la autorización real del servidor.
- Se rechazan enlaces vacíos antes de iniciar FFmpeg, y al cambiar de título se cancela la reproducción anterior.
- Se conservan el desplazamiento con rueda, las barras arrastrables, la carga progresiva y la búsqueda con teclado de la versión anterior.

Esta corrección permite detectar fallos del programa y mostrar los rechazos del servicio. No garantiza que el servicio externo autorice este cliente independiente. No utiliza sesiones compartidas de terceros.

Para actualizar, cierra la app anterior, extrae **todo el nuevo ZIP en una carpeta nueva** y abre su `Xuper Desktop.exe`. Los favoritos y preferencias locales se conservan.

## Abrir en Windows

1. Descarga `Xuper-Desktop-Windows11-x64-0.1.5.zip`.
2. Extrae **todo** el ZIP en una carpeta, por ejemplo `Documentos\Xuper Desktop`.
3. Abre **`Xuper Desktop.exe`** desde esa carpeta.

No necesita emulador Android, Node.js, Python ni FFmpeg instalados por separado. El ZIP incluye el entorno de escritorio y el ejecutable Windows de FFmpeg. Conserva juntos todos los archivos; el EXE no funciona aislado.

El paquete está preparado para Windows 11 de 64 bits **Intel/AMD**. No se ha preparado una versión específica para Windows ARM. No contiene firma digital de editor ni instalador MSI.

## Uso

- Ratón: pulsa las categorías, las tarjetas y los controles.
- Teclado: flechas para navegar, **Enter** para seleccionar, **Esc** para volver.
- **Ctrl+F** abre la búsqueda; **Ctrl+H** vuelve a Inicio.
- **F11** activa o desactiva la pantalla completa.
- El menú **Ayuda → Acerca de esta versión** muestra el alcance de esta adaptación.
- El modo de reproducción inicial es **Normal (Directo)**; si un video da código 4 la app reintenta sola una vez en **Modo Fluido**: FFmpeg convierte vídeo a H.264/AAC para el reproductor de escritorio. Puede consumir bastante CPU, especialmente con vídeo de alta resolución.

Las preferencias, favoritos e historial locales se guardan en `%APPDATA%\XuperDesktop`. No introduzcas credenciales de otras aplicaciones: esta versión no implementa la cuenta de la APK original.

## Funciones y límites

Se han integrado la interfaz del proyecto público, catálogo, búsqueda, detalle, favoritos e historial locales, selector de episodios, servicio de resolución y controles del reproductor. HLS.js permite reproducir HLS en Chromium. FFmpeg adapta vídeo HEVC/TS a H.264/AAC y conserva la ruta de reproducción con cambio de audio del proyecto base.

El catálogo inicial es una copia guardada del proyecto base. La etiqueta inferior indica si se actualizó o si la conexión está pendiente/falló. **Ver carátulas no demuestra que los servidores estén disponibles ni que los vídeos puedan reproducirse.**

El funcionamiento del catálogo actualizado, canales, enlaces de vídeo, idiomas y subtítulos reales depende del servicio externo y de los datos que este entregue. No se ha verificado una sesión real del servicio en esta entrega.

No están implementados o validados: inicio de sesión y sincronización con la cuenta original, compras/suscripciones, validación de contraseña parental, envío de feedback, todos los formatos o DRM, ni equivalencia total con Xuper móvil 6.8.1. Parte de esas limitaciones ya existe en el proyecto público; consulta `resources/app/licenses/UPSTREAM-LIMITATIONS.md`.

## Qué se comprobó

- Sintaxis de JavaScript y conexión entre los componentes de escritorio.
- Servicio local y rechazo de operaciones no registradas.
- Ventana Electron con renderer aislado, IPC y sin acceso directo a Node desde la página.
- Navegación por Inicio, búsqueda y ajustes.
- Conservación de datos locales al recargar y al cerrar y volver a abrir la aplicación, usando un origen estable.
- Conversión real de una señal de prueba HEVC/TS a H.264/AAC y reproducción en Electron.
- Reproducción HLS con un vídeo sintético de prueba.
- Integridad SHA-256 del entorno Electron descargado frente a su lista oficial.

Las pruebas de ejecución se realizaron en **Linux x64 con Electron 45.2.1**, utilizando el mismo código y vídeos locales sintéticos. **El ejecutable Windows y el FFmpeg Windows incluidos no se han ejecutado en un equipo Windows real.** El comportamiento de los códecs/controladores de cada PC requiere prueba en el destino.

El paquete se entrega para probarlo en Windows, con esas comprobaciones pendientes. `VERIFICACION.json` conserva los resultados técnicos.

## Si aparece un problema

- Si no abre, confirma que extrajiste todo el ZIP y que tu equipo usa Windows x64 Intel/AMD. Indica el mensaje exacto mostrado.
- Si abre pero no actualiza el catálogo, comprueba el estado de conexión inferior. Un problema del servicio externo no se resuelve convirtiendo de nuevo la APK.
- Si el reproductor no inicia, prueba otro título e indica si fallan todos o solo uno. La disponibilidad de un enlace depende del servicio.
- Si otra aplicación ocupa el puerto local **8787**, el modo de compatibilidad puede fallar. Cierra la otra instancia antes de volver a abrir.
- Para cerrar la app usa **Xuper Desktop → Salir** o **Alt+F4**. El servicio y los procesos de vídeo se cierran con ella.

## Código fuente y reconstrucción

El ZIP de fuentes incluye `desktop/`, `service/`, `ui/`, las pruebas, las licencias y los scripts. Para construir el paquete Windows desde las fuentes:

```text
python scripts/build-windows.py
```

Requiere Python 3.11 o posterior y acceso a Internet. Descarga versiones fijadas de Electron y FFmpeg, comprueba sus SHA-256 y genera el ZIP portable. El usuario final del ZIP portable no necesita Python.

Para desarrollar con Electron, instala Node.js 22.12+ y ejecuta `npm ci` y `npm start`. El binario de FFmpeg Windows se incorpora al ejecutar el script de construcción. `npm run check` valida la sintaxis y los contratos básicos. Las pruebas de medios necesitan generar antes las señales sintéticas con `python scripts/generate-test-media.py`; después `npm test`.

## Procedencia y licencias

- Código base: licencia MIT, copyright cristianco7. Se conserva en `licenses/upstream-LICENSE` junto con `licenses/upstream-THIRD_PARTY.md`.
- Adaptaciones de escritorio de esta entrega: MIT, archivo `LICENSE`.
- Electron 45.2.1: licencia MIT y avisos de Chromium incluidos en el paquete.
- HLS.js 1.7.4: licencia BSD, conservada en `licenses/HLS.js-LICENSE`.
- FFmpeg Windows 6.1.1 essentials, compilación de gyan.dev distribuida por ffmpeg-static: GPLv3. Licencia, configuración y referencias de código fuente en `licenses/FFmpeg-GPLv3.txt` y `licenses/FFmpeg-build-and-sources.txt`.
- Las imágenes y marcas reutilizadas del proyecto base mantienen sus titulares y no quedan cubiertas por la licencia MIT del código. La entrega no incluye películas ni episodios.


## Ejecutar desde el repo (Windows y macOS)

El sistema se detecta solo. Requisitos: Node.js 22.12+ y FFmpeg.

**Windows (PowerShell)**

```
winget install Gyan.FFmpeg
npm ci
npm start
```

Alternativa sin instalar FFmpeg: copiar `ffmpeg.exe` a `bin/ffmpeg.exe`. Para un ZIP portable: `python scripts/build-windows.py`.

**macOS**

```
brew install ffmpeg
npm ci
npm start
```

`./scripts/install-macos.sh` crea `/Applications/Xuper.app` (se busca como "Xuper").

`XUPER_FFMPEG_PATH` permite indicar otro ffmpeg. Si falta ffmpeg, el Modo Fluido avisa y el modo Normal sigue funcionando.

## Instaladores

Al subir una etiqueta `v*` (por ejemplo `git tag v0.1.5 && git push --tags`) GitHub Actions compila el ZIP portable de Windows (con `Xuper Desktop.exe` y FFmpeg) y el `.dmg` de macOS (Apple Silicon) y los publica en Releases. También se puede lanzar a mano desde la pestaña Actions. El `.dmg` no está firmado: la primera vez, clic derecho → Abrir. En macOS hay que instalar FFmpeg con `brew install ffmpeg`.

## Seguridad frente al servicio externo

La interfaz corre aislada (sandbox, sin acceso a Node), con una política CSP que solo permite scripts propios y medios locales, IPC limitado a una lista de métodos, permisos del navegador denegados y navegación externa bloqueada. FFmpeg solo puede abrir `http/https/tcp/tls/crypto` (no archivos locales), y los subtítulos remotos se escapan antes de mostrarse. La app nunca descarga ni ejecuta programas del servicio. Mantén Electron y FFmpeg actualizados.
