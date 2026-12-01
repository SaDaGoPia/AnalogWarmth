# Analog Warmth

Extensión para Chrome y Firefox que da color analógico (válvulas, cinta, vinilo, consola) al audio de YouTube y de otras páginas con `<video>`/`<audio>`.

## Instalar (modo desarrollo)

**Chrome:** `chrome://extensions` → activar *Modo de desarrollador* → *Cargar descomprimida* → elegir esta carpeta.

**Firefox (128+):** `about:debugging#/runtime/this-firefox` → *Cargar complemento temporal…* → elegir `manifest.json`. Si el audio no se procesa, en `about:addons` → Analog Warmth → *Permisos*, activar el acceso a todos los sitios.

Recarga las pestañas que ya estaban abiertas.

## Uso

- **POWER:** enciende o apaga el procesado.
- **Selector:** TUBE · TAPE · VINYL · CONSOLE.
- **Perillas:** arrastrar en vertical o usar la rueda (Shift = ajuste fino), flechas del teclado, doble clic para volver al valor del preset. RESET restaura el preset entero.
- **SOURCE / TAPE MONITOR:** mantener pulsado para oír el original; clic para fijarlo. Atajo global: `Alt+Shift+A` (configurable en `chrome://extensions/shortcuts` o en `about:addons` → engranaje → *Gestionar atajos*).
- El volumen se iguala solo entre original y procesado (tarda unos segundos), para que la comparación A/B sea justa.

## Lista de prueba manual

Las pruebas en navegador no se pueden automatizar aquí. Repetir en Chrome **y** Firefox tras cargar la extensión (recargar las pestañas abiertas).

**YouTube y popup (Tasks 9 y 11)**

1. Abrir un vídeo de YouTube y reproducirlo. En la consola de la pestaña no deben aparecer advertencias `[Analog Warmth]`.
2. Escuchar: el sonido es algo más cálido y redondo, sin cortes.
3. Pulsar `Alt+Shift+A` varias veces: alterna entre original y procesado sin clics y con volumen parecido.
4. Pasar al siguiente vídeo sin recargar: el procesado continúa.
5. Si aparece "suspendido" (pestaña en segundo plano), hacer clic en la página y comprobar que el procesado arranca.
6. Con el popup abierto: el estado muestra "Procesando · youtube.com" y las agujas se mueven con la música.
7. Cambiar de preset: válvula encendida (Tube), cassette con carretes girando y titubeando al subir WOW (Tape), disco girando (Vinyl), LEDs verde/ámbar/rojo (Console).
8. Perillas: arrastrar en vertical, rueda, flechas (Shift = fino), doble clic para volver al preset, punto ámbar junto a la etiqueta modificada, "(modificado)" y RESET.
9. SOURCE/TAPE MONITOR: clic corto lo fija; mantener pulsado más de 300 ms vuelve al soltar; sin clics audibles.
10. POWER apaga (frontal atenuado, vúmetros oscurecidos, sonido original) y vuelve a encender.
11. Cerrar y reabrir el popup conserva el preset y los ajustes.
12. En `chrome://extensions` u otra página interna el estado dice "Página no accesible · recarga la pestaña".
13. Comparar una captura del popup con la maqueta del spec §6; ajustar el CSS si algo desborda los 600 px de alto.

**Casos adicionales (Task 12)**

14. Una página con `<audio>` simple (por ejemplo, Bandcamp) se procesa.
15. Una página con audio de otro origen sin CORS sigue sonando y el estado dice "No compatible en esta página".
16. YouTube: los anuncios, el minirreproductor y la pantalla completa siguen sonando.

## Desarrollo

- Tests unitarios: `npm test` (Node 22, sin dependencias).
- Harness DSP: `npm run serve` y abrir `http://localhost:8080/test/harness/`.
- Iconos: `npm run icons`.
- Diseño: `docs/superpowers/specs/2026-12-01-analog-warmth-design.md`. Plan: `docs/superpowers/plans/2026-12-01-analog-warmth.md`.

## Limitaciones conocidas

- Medios de otro origen sin CORS no se procesan (la página sigue sonando normal).
- Medios dentro de Shadow DOM no se detectan.
- Si la pestaña no ha recibido ningún clic, el navegador no deja arrancar el audio: el estado dice "Haz clic en la página para activar".
