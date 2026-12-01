import { PRESETS, resolveKnobs } from '../shared/presets.js';
import { createChain } from './dsp/chain.js';
import { mapParams, mixGains } from './dsp/params.js';

const TICK_SECONDS = 0.1;
const RESUME_TIMEOUT_MS = 300;
const RAMP = 0.02;

export function createEngine() {
  let ctx = null;
  let state = null;
  let timer = null;
  const sources = new WeakMap();
  const chains = new Map();

  function context() {
    if (!ctx) ctx = new AudioContext();
    return ctx;
  }

  async function ready() {
    const c = context();
    if (c.state !== 'running') {
      await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, RESUME_TIMEOUT_MS))]);
    }
    return c.state === 'running';
  }

  function apply(chain, rampTime) {
    if (!state) return;
    const knobs = resolveKnobs(state.preset, state.overrides[state.preset]);
    chain.setParams(mapParams(knobs, PRESETS[state.preset].character, ctx.sampleRate), rampTime);
    chain.setMix(mixGains(knobs.mix / 100, state.enabled && !state.bypass), rampTime);
  }

  function startTimer() {
    if (!timer) timer = setInterval(tick, TICK_SECONDS * 1000);
  }

  function stopTimer() {
    clearInterval(timer);
    timer = null;
  }

  function release(el, chain) {
    chain.dispose();
    chains.delete(el);
    const source = sources.get(el);
    source.disconnect();
    source.connect(ctx.destination);
  }

  function tick() {
    for (const [el, chain] of chains) {
      if (!el.isConnected && el.paused) {
        release(el, chain);
        continue;
      }
      chain.updateAutoGain(TICK_SECONDS);
    }
    if (chains.size === 0) stopTimer();
  }

  function attach(el) {
    if (chains.has(el)) return chains.get(el);
    const c = context();
    let source = sources.get(el);
    if (!source) {
      source = c.createMediaElementSource(el);
      sources.set(el, source);
    }
    source.disconnect();
    let chain = null;
    try {
      chain = createChain(c, source);
      chain.output.connect(c.destination);
    } catch (err) {
      console.warn('[Analog Warmth] no se pudo crear la cadena; el audio sigue sin procesar', err);
      try {
        chain?.dispose();
      } catch {}
      source.disconnect();
      source.connect(c.destination);
      return null;
    }
    chains.set(el, chain);
    apply(chain, 0);
    chain.setPlaying(!el.paused, 0);
    startTimer();
    return chain;
  }

  return {
    ready,
    attach,
    setState(next) {
      state = next;
      for (const chain of chains.values()) apply(chain, RAMP);
    },
    setPlaying(el, playing) {
      chains.get(el)?.setPlaying(playing);
    },
    levels() {
      let l = 0;
      let r = 0;
      for (const chain of chains.values()) {
        const [a, b] = chain.levels();
        l = Math.max(l, a);
        r = Math.max(r, b);
      }
      return [l, r];
    },
    has: (el) => chains.has(el),
    hasChains: () => chains.size > 0,
  };
}
