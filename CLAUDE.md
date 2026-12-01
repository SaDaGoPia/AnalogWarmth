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
- [ ] Ejecución del plan en marcha con `superpowers:subagent-driven-development`, en la rama **`feat/v1`** (no en master). Pausada el 2026-12-01 porque se agotó la cuota.
  - Tasks 1–5: implementadas y revisadas (aprobadas).
  - Task 6 (harness DSP): implementada y con commit `2b5cb3d`, pero **su revisión quedó interrumpida**. Hay que repetirla.

**Siguiente paso:** en la rama `feat/v1`, volver a lanzar la revisión de la Task 6 (el paquete de diff ya existe: `.superpowers/sdd/2026-12-01-analog-warmth/review-271f062..2b5cb3d.diff`). Si se aprueba, seguir con la Task 7.

**Registro de ejecución (para el controlador):** `.superpowers/sdd/2026-12-01-analog-warmth/` (no versionado). Contiene:
- `progress.md`: ledger con las decisiones tomadas y el estado de cada tarea. Léelo antes que nada al retomar.
- `context.md`: restricciones comunes para los implementadores.
- `reviewer-instructions.md`: instrucciones para los revisores.
- `task-N-brief.md` y `task-N-report.md`: el encargo y el informe de cada tarea.

Detalles del proceso:
- Los subagentes implementadores usan el modelo Haiku y los revisores Sonnet.
- Playwright MCP funciona dentro de los subagentes, así que sirve para ejecutar el harness (necesario en la Task 7).
- Las pruebas manuales en el navegador (Tasks 9, 11 y 12) quedan para el usuario: en esta máquina no hay Chrome ni Firefox instalados.

## Decisiones clave

- Captura con Web Audio sobre el elemento multimedia (`createMediaElementSource`), no con `tabCapture`. Un solo código para los dos navegadores. Foco principal: YouTube.
- DSP solo con nodos nativos de Web Audio, por módulos. En el futuro un bloque se podrá sustituir por un `AudioWorklet`.
- 4 presets (Tube, Tape, Vinyl, Console) y 9 perillas (Drive, Warmth, Bright, Glue, Wow, Noise, Width, Mix, Output).
- Compensación de volumen automática en tiempo real para que el A/B sea justo.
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
