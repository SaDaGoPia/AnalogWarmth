# Analog Warmth

Extensión para Chrome y Firefox que da color analógico (válvulas, cinta, vinilo, consola) al audio de YouTube y de otras páginas con `<video>`/`<audio>`.

Probada en Zen Browser (basado en Firefox).

## Instalar (modo desarrollo)

Descarga el código (*Code* → *Download ZIP* en GitHub, o `git clone`) y descomprímelo.

**Chrome:** `chrome://extensions` → activar *Modo de desarrollador* → *Cargar descomprimida* → elegir esta carpeta.

**Firefox (128+):** `about:debugging#/runtime/this-firefox` → *Cargar complemento temporal…* → elegir `manifest.json`. Si el audio no se procesa, en `about:addons` → Analog Warmth → *Permisos*, activar el acceso a todos los sitios.

Recarga las pestañas que ya estaban abiertas.

## Uso

- **POWER:** enciende o apaga el procesado.
- **Selector:** TUBE · TAPE · VINYL · CONSOLE.
- **Perillas:** arrastrar en vertical o usar la rueda (Shift = ajuste fino), flechas del teclado, doble clic para volver al valor del preset. RESET restaura el preset entero.
- **SOURCE / TAPE MONITOR:** mantener pulsado para oír el original; clic para fijarlo. Atajo global: `Alt+Shift+A` (configurable en `chrome://extensions/shortcuts` o en `about:addons` → engranaje → *Gestionar atajos*).
- El volumen se iguala solo entre original y procesado (arranca con una estimación por preset y se afina en un par de segundos), para que la comparación A/B sea justa.

## Lista de prueba manual

Las pruebas en navegador no se pueden automatizar aquí. Repetir en Chrome **y** Firefox tras cargar la extensión (recargar las pestañas abiertas).

**YouTube y popup (Tasks 9 y 11)**

1. Abrir un vídeo de YouTube y reproducirlo. En la consola de la pestaña no deben aparecer advertencias `[Analog Warmth]`.
2. Escuchar: el sonido es algo más cálido y redondo, sin cortes.
3. Pulsar `Alt+Shift+A` varias veces: alterna entre original y procesado sin clics y con volumen parecido desde el primer segundo.
4. Pasar al siguiente vídeo sin recargar: el procesado continúa.
5. Si el estado dice "Haz clic en la página para activar" (pestaña abierta sin haber hecho clic), hacer clic en la página y comprobar que el procesado arranca.
6. Con el popup abierto: el estado muestra "Procesando · youtube.com" y las agujas se mueven con la música.
7. Cambiar de preset: válvula encendida (Tube), cassette con carretes girando y titubeando al subir WOW (Tape), disco girando (Vinyl), LEDs verde/ámbar/rojo (Console). El cambio no hace clic.
8. Perillas: arrastrar en vertical, rueda, flechas (Shift = fino), doble clic para volver al preset, punto ámbar junto a la etiqueta modificada, "(modificado)" y RESET.
9. SOURCE/TAPE MONITOR: clic corto lo fija; mantener pulsado más de 300 ms vuelve al soltar; sin clics audibles.
10. POWER apaga (frontal atenuado, vúmetros oscurecidos, sonido original) y vuelve a encender.
11. Cerrar y reabrir el popup conserva el preset y los ajustes.
12. En `chrome://extensions`, `about:addons` u otra página interna del navegador el estado dice "Página no accesible (si acabas de instalar, recarga la pestaña)"; ahí la extensión no puede entrar, recargar no cambia nada.
13. Comparar una captura del popup con la maqueta del spec §6; ajustar el CSS si algo desborda los 600 px de alto.

**Casos adicionales (Task 12)**

14. Una página con `<audio>` servido desde su mismo origen (por ejemplo, un archivo de `npm run serve` o un MP3 en un servidor propio) se procesa.
15. Una página con audio de otro origen sin CORS (por ejemplo, Bandcamp, que sirve el audio desde su CDN) sigue sonando y el estado dice "No compatible en esta página".
16. YouTube: los anuncios, el minirreproductor y la pantalla completa siguen sonando.
17. Contenido con DRM (por ejemplo, Spotify Web o Netflix): sigue sonando con normalidad y el estado dice "No compatible en esta página".
18. Al subir y bajar el volumen o silenciar el reproductor con NOISE alto, el siseo y el crackle siguen al volumen (y callan al silenciar).
19. Firefox en YouTube: en la consola de la pestaña no aparece "[Analog Warmth] no se pudo cargar" (los módulos se cargan bien).

## Desarrollo

- Tests unitarios: `npm test` (Node 22, sin dependencias).
- Harness DSP: `npm run serve` y abrir `http://localhost:8080/test/harness/`.
- Iconos: `npm run icons`.
- Diseño: `docs/superpowers/specs/2026-12-01-analog-warmth-design.md`. Plan: `docs/superpowers/plans/2026-12-01-analog-warmth.md`.

## Limitaciones conocidas

- Medios de otro origen sin CORS no se procesan (la página sigue sonando normal). Tampoco los de una URL del mismo origen que redirige a otro (se comprueba con una petición `HEAD` antes de capturar).
- Medios con DRM (EME) no se procesan (siguen sonando normal).
- Si un elemento ya procesado cambia su fuente a otro origen sin CORS (o pasa a DRM), queda en silencio hasta recargar la página: la captura de Web Audio no se puede deshacer. La extensión lo avisa en la consola y el estado pasa a "No compatible en esta página".
- Medios dentro de Shadow DOM no se detectan.
- Si la pestaña no ha recibido ningún clic, el navegador no deja arrancar el audio: el estado dice "Haz clic en la página para activar".

## Licencia

Código bajo licencia [MIT](LICENSE). Las fuentes incluidas en `popup/fonts/` (Fraunces e IBM Plex Mono) se distribuyen bajo la SIL Open Font License; sus textos están junto a ellas.
