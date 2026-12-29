/** Acts on touching, not on letting go: that's a tenth of a second sooner. */
export function onTouch(button, act) {
  button.addEventListener("pointerdown", (e) => { if (e.button === 0 && !button.disabled) act(); });
  button.addEventListener("click", (e) => { if (e.detail === 0) act(); }); // from a keyboard
  return button;
}

export const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};
