/**
 * Keyboard Navigation Utilities for RSM Accounting System.
 * Enables Enter-key advancing to the next field across forms and vouchers,
 * matching standard ERP workflow (Tally / BUSY) without prematurely saving.
 */

export function getFocusableFormElements(container?: HTMLElement): HTMLElement[] {
  const root = container || document;
  const selector = [
    'input:not([type="hidden"]):not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'button[type="submit"]:not([disabled])',
    'button[data-save-button="true"]:not([disabled])',
    '[data-focusable="true"]'
  ].join(', ');

  const elements = Array.from(root.querySelectorAll<HTMLElement>(selector));

  return elements.filter((el) => {
    // Only return visible elements
    if (el.offsetParent === null && el.style.display !== 'contents') return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  });
}

export function focusNextFormField(currentEl: HTMLElement, container?: HTMLElement): boolean {
  const form = container || currentEl.closest('form') || currentEl.closest('[data-form-container="true"]') || document.body;
  const elements = getFocusableFormElements(form as HTMLElement);

  const currentIndex = elements.indexOf(currentEl);
  if (currentIndex >= 0 && currentIndex < elements.length - 1) {
    const nextEl = elements[currentIndex + 1];
    nextEl.focus();
    if (typeof nextEl.scrollIntoView === 'function') {
      nextEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    if (nextEl instanceof HTMLInputElement && typeof nextEl.select === 'function') {
      // Auto-select text in inputs for fast overwrite
      nextEl.select();
    }
    return true;
  }
  return false;
}

/**
 * Handles Enter key on form inputs:
 * Advances to next input instead of prematurely submitting,
 * focuses the Save button at the end, and submits when on Save.
 */
export function handleFormEnterKeyDown(
  e: React.KeyboardEvent<HTMLElement>,
  options?: {
    containerRef?: React.RefObject<HTMLElement | null>;
    onSave?: () => void;
  }
): void {
  if (e.key !== 'Enter') return;

  const target = e.target as HTMLElement;

  const isSaveButton =
    target.getAttribute('type') === 'submit' ||
    target.getAttribute('data-save-button') === 'true' ||
    (target.tagName.toLowerCase() === 'button' && (target.getAttribute('type') === 'submit' || target.getAttribute('data-save-button') === 'true'));

  // If focus is already on the submit/save button, trigger save immediately
  if (isSaveButton) {
    e.preventDefault();
    if (options?.onSave) {
      options.onSave();
    } else if (typeof (target as any).click === 'function') {
      (target as any).click();
    }
    return;
  }

  // Inside multiline textarea: Shift+Enter inserts a newline, plain Enter advances to Save / next field
  if (target.tagName.toLowerCase() === 'textarea') {
    if (e.shiftKey) {
      return;
    }
  }

  // Intercept Enter to focus next field or Save button
  e.preventDefault();
  const container = options?.containerRef?.current || undefined;
  const moved = focusNextFormField(target, container);

  // If at the end of the form (no next field), trigger save immediately
  if (!moved && options?.onSave) {
    options.onSave();
  }
}
