const ANGLES = [-60, -20, 20, 60];

export function createSelector(container, options, onChange) {
  container.classList.add('selector');
  container.innerHTML = `
    <div class="selector-knob" aria-hidden="true"><span class="knob-pointer"></span></div>
    <div class="selector-options" role="radiogroup" aria-label="Preset">
      ${options.map((o) => `<button type="button" class="sel-opt" role="radio" data-id="${o.id}" aria-checked="false" tabindex="-1"><span class="lamp"></span>${o.label}</button>`).join('')}
    </div>`;
  const knob = container.querySelector('.selector-knob');
  const group = container.querySelector('.selector-options');
  const buttons = [...container.querySelectorAll('.sel-opt')];
  let current = options[0].id;

  for (const b of buttons) b.addEventListener('click', () => onChange(b.dataset.id));
  group.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const i = options.findIndex((o) => o.id === current);
    const next = options[(i + dir + options.length) % options.length].id;
    onChange(next);
    buttons.find((b) => b.dataset.id === next).focus();
  });

  return {
    setValue(id) {
      current = id;
      const i = options.findIndex((o) => o.id === id);
      knob.style.setProperty('--sel-angle', `${ANGLES[i]}deg`);
      for (const b of buttons) {
        const on = b.dataset.id === id;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      }
    },
  };
}
