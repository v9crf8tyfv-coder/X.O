'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, HelpCircle, Pencil, X } from 'lucide-react';
import { subscribeDialogs, type DialogRequest } from '@/lib/uiDialog';

export default function UiDialogHost() {
  const [queue, setQueue] = useState<DialogRequest[]>([]);
  const [inputVal, setInputVal] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const current = queue[0] ?? null;

  useEffect(() => {
    return subscribeDialogs((req) => {
      setQueue((q) => [...q, req]);
    });
  }, []);

  useEffect(() => {
    if (current?.kind === 'prompt') {
      setInputVal(current.defaultValue ?? '');
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [current]);

  useEffect(() => {
    if (!current) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') close(current!.kind === 'confirm' ? false : current!.kind === 'prompt' ? null : undefined);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current]);

  function close(result: unknown) {
    if (!current) return;
    current.resolve(result);
    setQueue((q) => q.slice(1));
  }

  if (!current) return null;

  const Icon =
    current.kind === 'prompt' ? Pencil : current.kind === 'confirm' ? HelpCircle : AlertCircle;

  return (
    <div
      className="xo-dialog-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          close(current.kind === 'confirm' ? false : current.kind === 'prompt' ? null : undefined);
        }
      }}
    >
      <div className="xo-dialog" role="dialog" aria-modal="true">
        <div className="xo-dialog-head">
          <div className="xo-dialog-title">
            <span className={`xo-dialog-icon ${current.danger ? 'is-danger' : ''}`}>
              <Icon size={15} />
            </span>
            <span>{current.title}</span>
          </div>
          <button
            type="button"
            className="xo-dialog-close"
            aria-label="Fermer"
            onClick={() =>
              close(current.kind === 'confirm' ? false : current.kind === 'prompt' ? null : undefined)
            }
          >
            <X size={15} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (current.kind === 'prompt') close(inputVal);
            else if (current.kind === 'confirm') close(true);
            else close(undefined);
          }}
        >
          <div className="xo-dialog-body">
            <p className="xo-dialog-msg">{current.message}</p>
            {current.kind === 'prompt' && (
              <input
                ref={inputRef}
                className="xo-dialog-input"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder={current.placeholder}
              />
            )}
          </div>

          <div className="xo-dialog-foot">
            {current.kind !== 'alert' && (
              <button
                type="button"
                className="btn-sec"
                onClick={() => close(current.kind === 'confirm' ? false : null)}
              >
                {current.cancelLabel ?? 'Annuler'}
              </button>
            )}
            <button
              type="submit"
              className={current.danger ? 'xo-btn-danger' : 'btn-accent'}
            >
              {current.confirmLabel ?? 'Valider'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
