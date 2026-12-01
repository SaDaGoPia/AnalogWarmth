import { STORAGE_KEY, normalizeState } from './state.js';

export const api = globalThis.browser ?? globalThis.chrome;

export async function loadState() {
  const got = await api.storage.local.get(STORAGE_KEY);
  return normalizeState(got[STORAGE_KEY]);
}

export function saveState(state) {
  return api.storage.local.set({ [STORAGE_KEY]: state });
}

export function onStateChange(callback) {
  const listener = (changes, area) => {
    if (area === 'local' && STORAGE_KEY in changes) callback(normalizeState(changes[STORAGE_KEY].newValue));
  };
  api.storage.onChanged.addListener(listener);
  return () => api.storage.onChanged.removeListener(listener);
}
