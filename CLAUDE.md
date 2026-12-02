# Analog Warmth — guía para Claude

Extensión de navegador (Chrome y Firefox, Manifest V3, JavaScript puro, sin dependencias) que da color analógico (válvulas, cinta, vinilo, consola) al audio de YouTube y de otras páginas con `<video>`/`<audio>`. Su interfaz es un popup con estética de frontal hi-fi de los 70.

## Cómo retomar el trabajo

1. Lee la sección **Estado actual** de este archivo.
2. Spec (qué se construye y por qué): `docs/superpowers/specs/2026-12-01-analog-warmth-design.md`
3. Plan (cómo, tarea por tarea): `docs/superpowers/plans/2026-12-01-analog-warmth.md`. Las tareas usan checkboxes `- [ ]`; **la primera sin marcar es por donde seguir**. Lee también la sección "Desviaciones respecto al spec".
4. Ejecuta `git log --oneline -15` para ver lo último que se hizo.
5. Flujo de trabajo: skills de superpowers. Para ejecutar el plan: `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans`.

## Estado actual

- [x] 2026-12-01: brainstorming y spec aprobados.
- [x] 2026-12-01: plan de implementación escrito (12 tareas).
- [x] 2026-12-01: plan ejecutado (Tasks 1–12) en la rama `feat/v1`, más una ronda de correcciones tras la revisión final de toda la rama, que salió limpia. Pruebas: `npm test` 63/63 y harness 14/14.
- [x] 2026-12-02: el usuario la probó en Zen Browser (basado en Firefox): funciona. Se corrigió un detalle visual del pie (interruptor SOURCE/TAPE MONITOR partido en dos líneas).
- [x] 2026-12-02: merge de `feat/v1` a master. Licencia MIT. Publicación en GitHub como repositorio público (el usuario crea el repo vacío y se hace push de master).
- [ ] Probar también en Chrome (checklist en README → «Lista de prueba manual»).

**Siguiente paso:** ideas de «Futuro» del spec §8; la primera es un botón dentro de los controles de YouTube. Cada idea nueva empieza con `superpowers:brainstorming`.

**Registro de ejecución:** `.superpowers/sdd/2026-12-01-analog-warmth/` (no versionado). Se conserva hasta el merge porque contiene:
- `progress.md`: el ledger con todas las decisiones («Ruling:») y los hallazgos menores aparcados.
- Los informes de cada tarea.
- `popup-stub.js`: sirve para previsualizar el popup en Playwright con una API falsa.

## Decisiones clave

- Captura con Web Audio sobre el elemento multimedia (`createMediaElementSource`), no con `tabCapture`. Un solo código para los dos navegadores. Foco principal: YouTube.
- DSP solo con nodos nativos de Web Audio, por módulos. En el futuro un bloque se podrá sustituir por un `AudioWorklet`.
- 4 presets (Tube, Tape, Vinyl, Console) y 9 perillas (Drive, Warmth, Bright, Glue, Wow, Noise, Width, Mix, Output).
- Compensación de volumen automática en tiempo real para que el A/B sea justo.
- A/B justo (revisión final): el camino seco va retrasado exactamente la latencia medida del procesado (en muestras enteras, `wetLatencySamples` en `chain.js`), la mezcla es de ganancia igual (`dry = 1 − mix`), la auto-ganancia arranca con una semilla por preset (`content/dsp/compensation.js`) y converge rápido los 2 primeros segundos, y un trim fijo cancela la ganancia de compensación interna del limitador.
- Nunca se captura lo que quedaría mudo: medios con DRM (`mediaKeys` o evento `encrypted`) y URLs del mismo origen que redirigen a otro (sondeo `HEAD`) cuentan como "No compatible".
- v1: solo popup. Para más adelante: un botón dentro de los controles de YouTube, presets de usuario y `AudioWorklet`.

## Comandos

- Tests unitarios: `npm test` (Node 22, `node --test`).
- Harness DSP: `npm run serve` y abrir `http://localhost:8080/test/harness/` (el título pasa a `HARNESS PASS` o `HARNESS FAIL`).
- Iconos: `npm run icons`.
- Cargar la extensión:
  - Chrome: `chrome://extensions` → Modo desarrollador → *Cargar descomprimida*.
  - Firefox: `about:debugging#/runtime/this-firefox` → *Cargar complemento temporal* → `manifest.json`.

## Convenciones

- Conversación con el usuario y textos de la interfaz en español. Etiquetas serigrafiadas del frontal en inglés (TUBE, DRIVE, SOURCE…).
- Sin npm deps, sin bundler, sin recursos remotos en tiempo de ejecución.
- La extensión nunca debe dejar una página muda: ante cualquier error, el audio pasa sin procesar.
- Commits pequeños por tarea, con el trailer `Co-Authored-By`.

## Mantener este archivo al día

Al terminar cada tarea del plan o tomar una decisión nueva, en el mismo commit:
1. Marca los checkboxes de la tarea en el plan.
2. Actualiza **Estado actual** (y **Decisiones clave** si cambió algo).
