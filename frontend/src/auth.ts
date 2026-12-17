import { composedParent, deepElements, isTextEntry } from './dom';

export function isAuthUsername(element: Element): boolean {
  return element.matches('input[autocomplete="username"], input[name="username"]');
}

export function authImeTarget(active: Element): HTMLElement | undefined {
  let form: Element | null = active;
  while (form && form.localName !== 'form') form = composedParent(form);
  if (!form) return;

  const controls = deepElements(form);
  if (isAuthUsername(active)) {
    return controls.find(
      (control): control is HTMLInputElement => control instanceof HTMLInputElement &&
        !control.disabled && control.matches('input[autocomplete="current-password"], input[name="password"]'),
    );
  }
  if (!isTextEntry(active)) return;

  return controls.find(
    (control): control is HTMLButtonElement => control instanceof HTMLButtonElement && !control.disabled &&
      ((control.type === 'submit' && control.form === form) ||
        composedParent(control)?.matches('ha-button[variant="brand"]') === true),
  );
}
