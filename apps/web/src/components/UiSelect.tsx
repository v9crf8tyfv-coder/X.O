'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface UiSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface UiSelectProps {
  value: string;
  options: UiSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export default function UiSelect({
  value,
  options,
  onChange,
  placeholder = 'Sélectionner...',
  className = '',
  title,
  ariaLabel,
  disabled = false,
}: UiSelectProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className={`xo-select ${open ? 'is-open' : ''} ${className}`}>
      <button
        type="button"
        className="xo-select-trigger"
        disabled={disabled}
        title={title}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => !disabled && setOpen((o) => !o)}
      >
        <span className="xo-select-label">{selected ? selected.label : placeholder}</span>
        <ChevronDown size={14} className="xo-select-chev" />
      </button>

      {open && (
        <div className="xo-select-menu" role="listbox">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value + opt.label}
                type="button"
                role="option"
                aria-selected={active}
                disabled={opt.disabled}
                className={`xo-select-opt ${active ? 'is-active' : ''}`}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span>{opt.label}</span>
                {active && <Check size={13} className="xo-select-check" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
