# Analog Warmth — Diseño (v1)

Fecha: 2026-12-01
Estado: implementado (v1) — pendiente de prueba manual en Chrome y Firefox

## 1. Objetivo

Extensión de navegador (Chrome y Firefox) que procesa en tiempo real el audio de
YouTube y de otras páginas con elementos `<video>`/`<audio>` para darle un carácter
analógico (válvulas, cinta, vinilo, consola), orientada a audiófilos.

**Éxito en v1:**
- En YouTube (Chrome y Firefox) el audio se procesa sin cortes, sin clics y sin
  latencia perceptible, incluyendo navegación entre vídeos sin recargar.
- 4 presets con 9 controles finos, ajustes persistentes.
- Comparación A/B a volumen similar (compensación de ganancia).
- La extensión nunca deja una página sin sonido.

**Fuera de alcance v1:** panel dentro de los controles de YouTube (futuro), presets
de usuario guardables / exportar-importar, captura de pestaña (`tabCapture`),
DSP con `AudioWorklet` (la arquitectura lo permite más adelante).

## 2. Decisiones tomadas

| Tema | Decisión |
|---|---|
| Captura | Web Audio sobre el elemento multimedia de la página (`createMediaElementSource`). Un solo código para Chrome y Firefox. |
| DSP | Nodos nativos de Web Audio, modular por bloque, para poder sustituir un bloque por `AudioWorklet` en el futuro. |
| UI | Solo popup. Estética de frontal hi-fi de los 70 con microtema por preset. |
| Stack | Manifest V3, JavaScript puro (módulos ES), sin bundler ni dependencias. |
| Ubicación | `C:\Users\USUARIO\Proyectos\analog-warmth` |

## 3. Arquitectura

```
analog-warmth/
  manifest.json              # MV3; browser_specific_settings.gecko para Firefox
  background.js              # atajo de teclado A/B (commands) → storage
  content/
    content.js               # detección de medios, ciclo de vida, mensajería
    engine.js                # construye la cadena por elemento, aplica parámetros
    params.js                # mapeo perilla (0–100) → parámetros de nodos (puro)
    curves.js                # generación de curvas de WaveShaper (puro)
    presets.js               # valores base de los 4 presets + fusión con overrides
    modules/
      saturation.js
      tone.js
      compressor.js
      wowflutter.js
      noise.js
      stereo.js
      output.js              # compensación de ganancia + limitador
  popup/
    popup.html / popup.css / popup.js
    components/knob.js       # perilla accesible
    components/vumeter.js    # vúmetro con balística
    components/selector.js   # selector rotatorio de presets
    fonts/                   # fuentes empaquetadas localmente
  icons/
  test/
    unit/                    # node --test, módulos puros
    harness/                 # página local con tonos/ruido rosa + OfflineAudioContext
```

Nota: los content scripts MV3 no admiten `import` estático; `content.js` carga los
módulos mediante `import(chrome.runtime.getURL(...))` con los archivos declarados en
`web_accessible_resources` (válido en Chrome y Firefox). Si en la implementación
resulta problemático, alternativa: listar los archivos en orden en `content_scripts.js`
como scripts clásicos que se registran en un espacio de nombres global.

Cada módulo de `modules/` expone la misma interfaz:

```js
createX(ctx) → { input: AudioNode, output: AudioNode, set(params, rampTime), dispose() }
```

### 3.1 Cadena de señal (por elemento multimedia)

```
source ─┬─► saturación ► tono ► compresor ► wow/flutter ► estéreo ─► (+ruido) ─► wetGain ─┐
        └──────────────────────────────────────────────────────────────────────► dryGain ─┴► salida (compensación + limitador) ► analyser ► destination
```

- Un `AudioContext` por pestaña, compartido por todas las cadenas.
- `createMediaElementSource` solo puede llamarse una vez por elemento → `WeakMap<HTMLMediaElement, Chain>`.
- **Apagado** = dry 1 / wet 0 con compensación neutra (no se desconecta: un elemento
  ya capturado solo suena a través del grafo).
- **Bypass A/B** = igual que apagado pero temporal; rampas de ~20 ms en todos los
  cambios de ganancia para evitar clics.
- **Mezcla** = crossfade de potencia constante entre dry y wet.

### 3.2 Flujo

1. `content.js` se ejecuta en `<all_urls>` (y `all_frames: true` para reproductores
   embebidos). Busca `video, audio` y observa el DOM con `MutationObserver`.
2. Solo engancha un elemento cuando la extensión está encendida **y** el elemento
   empieza a reproducirse (`play`), para no tocar páginas innecesariamente.
3. Comprobación de origen antes de capturar: se captura si `currentSrc` es `blob:`,
   `data:`, del mismo origen, o si el elemento tiene `crossOrigin` definido. En otro
   caso se marca "no compatible" y no se toca (evita silencio por CORS).
4. `AudioContext` se crea/reanuda en el evento `play` (cuenta como gesto del usuario).
5. Estado en `storage.local`:
   ```js
   { enabled: bool, bypass: bool, preset: 'tube'|'tape'|'vinyl'|'console',
     overrides: { tube: {...}, tape: {...}, vinyl: {...}, console: {...} } }
   ```
   El popup escribe; cada pestaña escucha `storage.onChanged` y aplica con rampa.
6. Estado y niveles hacia el popup vía `runtime.Port` (`connect` desde el popup a la
   pestaña activa con `tabs.connect`). Mientras el puerto está abierto, el content
   script envía `{status, levels: [L, R]}` a ~30 Hz; al cerrar el popup se detiene.

### 3.3 Manejo de errores

| Situación | Comportamiento |
|---|---|
| Medio de otro origen sin CORS | No se captura; estado "No compatible en esta página". |
| Fallo al crear `AudioContext` o nodos | `console.warn`, no se captura, la página suena normal. |
| Fallo tras capturar (excepción al construir la cadena) | Conectar `source → destination` directamente como red de seguridad. |
| Varios medios en la página | Una cadena por elemento, contexto compartido. |
| Elemento eliminado del DOM | La cadena se libera cuando el elemento no está en el DOM y está pausado. |
| Pestaña sin medios / popup sin content script (p. ej. `chrome://`) | Estado "Sin audio detectado" / "Página no accesible". |

## 4. DSP: módulos y parámetros

Todas las perillas van de 0 a 100 salvo Brillo (−100…+100) y Salida (−12…+6 dB).
El mapeo vive en `params.js` (función pura, testeable).

| Perilla | Módulo | Mapeo |
|---|---|---|
| **Drive** | saturación | Ganancia previa al WaveShaper 0 → +18 dB; ganancia posterior inversa parcial. Curva según preset: asimétrica `tanh` con sesgo (Tube, 2º armónico), `tanh` simétrica suave (Tape), arctan suave (Console), casi lineal (Vinyl). `oversample = '4x'`. |
| **Calidez** | tono | Lowshelf/peaking. Tape: peaking ~80 Hz, Q 0.9, 0 → +4 dB (head bump). Resto: lowshelf ~200 Hz, 0 → +3 dB. |
| **Brillo** | tono | Highshelf ~8 kHz ±6 dB + lowpass de 12 dB/oct cuya frecuencia baja de 22 kHz (0) a 9 kHz (−100). |
| **Glue** | compresor | `DynamicsCompressor`: threshold 0 → −24 dB, ratio 1.5–3, attack 10–30 ms, release 150–250 ms, knee 12 dB. |
| **Wow/Flutter** | wow/flutter | `DelayNode` base 5 ms modulado por dos LFO: wow ~0.5 Hz (hasta ±1.5 ms) y flutter ~6 Hz (hasta ±0.15 ms). A 0 los LFO se desconectan. |
| **Ruido** | ruido | Siseo: ruido rosa filtrado (bandpass 2–10 kHz) en bucle. Crackle: buffer de impulsos aleatorios dispersos (filtrados, con amplitud variable) en bucle de ~13 s. Vinyl usa sobre todo crackle; Tape solo siseo. 0 → silencio, 100 → ~−40 dBFS. |
| **Ancho estéreo** | estéreo | Matriz M/S con nodos de ganancia: lado × (ancho/100). Vinyl además suma a mono por debajo de ~120 Hz (crossover con filtros). Console añade crosstalk ~−30 dB. |
| **Mezcla** | mezcla | Crossfade de potencia constante dry/wet. |
| **Salida** | salida | Ganancia de usuario + compensación automática + limitador final (`DynamicsCompressor` con threshold −1 dB, ratio 20, attack 1 ms). |

**Compensación automática de ganancia:** se mide en tiempo de ejecución. Se comparan
el RMS de la señal seca y el de la procesada, y la ganancia del camino procesado
converge lentamente (τ ≈ 3 s, límites −18/+12 dB) a la diferencia, con lo que el A/B
queda a nivel parecido con cualquier ajuste. El harness comprueba que la compensación
de cada preset cae en rango y deja el nivel a ±1 dB. *(Revisado al planificar: sustituye
a la fórmula calibrada; véase "Desviaciones" en el plan.)*

## 5. Presets (valores base)

| | Drive | Calidez | Brillo | Glue | Wow | Ruido | Ancho | Mezcla | Salida |
|---|---|---|---|---|---|---|---|---|---|
| **Tube** | 45 | 65 | −15 | 15 | 0 | 0 | 100 | 100 | 0 |
| **Tape** | 35 | 60 | −30 | 40 | 15 | 10 | 100 | 100 | 0 |
| **Vinyl** | 15 | 50 | −25 | 20 | 5 | 25 | 85 | 100 | 0 |
| **Console** | 25 | 30 | 0 | 60 | 0 | 0 | 95 | 100 | 0 |

Los valores son puntos de partida y se afinan a oído durante la implementación.

- Mover una perilla guarda un override para ese preset; el selector muestra
  "(modificado)". **Reset** borra los overrides del preset actual.
- Volver a un preset recupera sus overrides.

## 6. Interfaz (popup)

Estética: frontal hi-fi de los 70. Laterales de nogal, placa de aluminio cepillado,
serigrafía crema, retroiluminación ámbar, capa sutil de grano de película y viñeta
cálida. Paleta: naranja quemado, ámbar, crema, negro carbón. Fuentes empaquetadas
localmente (una serif de display para el título, una monoespaciada para valores),
con licencia libre (OFL).

```
┌─────────────────────────────────────────┐
│▓│  ANALOG WARMTH          ● POWER    │▓│
│▓│ ┌──────────┐  ┌──────────┐          │▓│
│▓│ │  ◜ L ◝   │  │  ◜ R ◝   │  VU      │▓│
│▓│ └──────────┘  └──────────┘          │▓│
│▓│  TUBE · TAPE · VINYL · CONSOLE  (◉) │▓│
│▓│  (◉)DRIVE (◉)WARMTH (◉)BRIGHT        │▓│
│▓│  (◉)GLUE  (◉)WOW    (◉)NOISE         │▓│
│▓│  (◉)WIDTH (◉)MIX    (◉)OUTPUT        │▓│
│▓│  [ SOURCE | TAPE MONITOR ]  Reset    │▓│
│▓│  ● Procesando · YouTube              │▓│
└─────────────────────────────────────────┘
```
Ancho aproximado: 360 px.

**Microtemas por preset:**
- **Tube:** agujas y retroiluminación con brillo de filamento.
- **Tape:** ventana de cassette translúcida con dos carretes que giran mientras hay
  señal; su giro titubea según Wow/Flutter.
- **Vinyl:** galleta de disco girando junto al selector.
- **Console:** fila de LEDs de nivel en lugar de iluminación cálida.

Todas las animaciones respetan `prefers-reduced-motion`.

**Componentes:**
- **Perilla** (`role="slider"`, `aria-valuenow/min/max`): arrastre vertical, rueda,
  flechas (Shift = paso fino), Inicio/Fin, doble clic = valor del preset. Tooltip
  con el valor exacto al interactuar.
- **Vúmetro:** balística VU (integración ~300 ms) sobre niveles RMS recibidos a ~30 Hz.
- **Selector rotatorio:** clic en la etiqueta o flechas izquierda/derecha.
- **Interruptor SOURCE / TAPE MONITOR:** mantener pulsado = escucha el original;
  clic corto alterna y lo deja fijo.
- **POWER:** encendido/apagado global con piloto rojo.
- **Línea de estado:** Procesando · Sin audio detectado · No compatible en esta
  página · Página no accesible.

**Atajo global** (`commands`): alternar A/B, configurable por el usuario
(sugerido `Alt+Shift+A`).

## 7. Pruebas

- **Unitarias** (`node --test`, sin dependencias): `curves.js` (forma, simetría o
  asimetría, ausencia de NaN), `params.js` (rangos, monotonía, extremos), `presets.js`
  (fusión base + overrides, reset).
- **Harness en navegador** (`test/harness/index.html`, abierto manualmente):
  `OfflineAudioContext` con seno de 1 kHz y ruido rosa; verifica la aparición de
  2º armónico en Tube, la respuesta de los filtros de Calidez y Brillo, el nivel RMS
  a ±1 dB con compensación y la ausencia de clipping tras el limitador.
- **Manual** en Chrome y Firefox: YouTube (cambio de vídeo sin recargar, anuncios,
  minirreproductor, pantalla completa), A/B sin clics, popup con vúmetros, apagar y
  encender, una página con `<audio>` simple (p. ej. Bandcamp) y una página con medios
  de otro origen sin CORS (debe seguir sonando).

## 8. Futuro (no v1)

- Botón o panel dentro de los controles del reproductor de YouTube.
- Presets de usuario, exportar/importar.
- Sustituir bloques (p. ej. saturación de cinta con histéresis) por `AudioWorklet`.
- Respaldo con `tabCapture` en Chrome para páginas no compatibles.
