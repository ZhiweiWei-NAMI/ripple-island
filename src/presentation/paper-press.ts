/** Copy only geometry to a paint-only flash before the actual action replaces
 * the button. Never clone a button, replay a click or defer navigation. */
export function carryPaperPress(button: HTMLButtonElement): void {
  if (button.disabled || button.getAttribute('aria-disabled') === 'true' ||
      button.closest('[inert]') || typeof matchMedia !== 'function' ||
      !matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  const rect = button.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const stage = button.closest('.pf-stage');
  if (!stage) return;
  const old = stage.querySelector(':scope > .pf-press-carry');
  old?.remove();
  const ink = button.ownerDocument.createElement('span');
  ink.className = 'pf-press-carry';
  ink.setAttribute('aria-hidden', 'true');
  ink.inert = true;
  Object.assign(ink.style, {
    left: `${rect.left}px`, top: `${rect.top}px`,
    width: `${rect.width}px`, height: `${rect.height}px`
  });
  const remove = () => ink.remove();
  ink.addEventListener('animationend', remove, { once: true });
  ink.addEventListener('animationcancel', remove, { once: true });
  stage.append(ink);
  // CSS can be unloaded, or reduced motion toggled mid-press.
  setTimeout(remove, 250);
}
