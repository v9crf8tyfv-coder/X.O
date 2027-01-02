export type DialogKind = 'alert' | 'confirm' | 'prompt';

export interface DialogRequest {
  kind: DialogKind;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  placeholder?: string;
  defaultValue?: string;
  danger?: boolean;
  resolve: (value: unknown) => void;
}

type Listener = (req: DialogRequest) => void;

const listeners = new Set<Listener>();

export function subscribeDialogs(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function enqueue<T>(req: Omit<DialogRequest, 'resolve'>): Promise<T> {
  return new Promise<T>((resolve) => {
    const full: DialogRequest = { ...req, resolve: resolve as (v: unknown) => void };
    if (listeners.size === 0) {
      resolve((req.kind === 'confirm' ? false : req.kind === 'prompt' ? null : undefined) as T);
      return;
    }
    listeners.forEach((fn) => fn(full));
  });
}

export function uiAlert(message: string, title = 'Information'): Promise<void> {
  return enqueue<void>({ kind: 'alert', title, message, confirmLabel: 'OK' });
}

export function uiConfirm(
  message: string,
  opts?: { title?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean },
): Promise<boolean> {
  return enqueue<boolean>({
    kind: 'confirm',
    title: opts?.title ?? 'Confirmation',
    message,
    confirmLabel: opts?.confirmLabel ?? 'Confirmer',
    cancelLabel: opts?.cancelLabel ?? 'Annuler',
    danger: opts?.danger,
  });
}

export function uiPrompt(
  message: string,
  defaultValue = '',
  opts?: { title?: string; placeholder?: string; confirmLabel?: string },
): Promise<string | null> {
  return enqueue<string | null>({
    kind: 'prompt',
    title: opts?.title ?? 'Saisie',
    message,
    defaultValue,
    placeholder: opts?.placeholder ?? '',
    confirmLabel: opts?.confirmLabel ?? 'Valider',
    cancelLabel: 'Annuler',
  });
}
