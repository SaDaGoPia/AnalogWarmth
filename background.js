const api = globalThis.browser ?? globalThis.chrome;
const KEY = 'aw:state';

api.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-ab') return;
  const stored = (await api.storage.local.get(KEY))[KEY] ?? {};
  await api.storage.local.set({ [KEY]: { ...stored, bypass: !stored.bypass } });
});
