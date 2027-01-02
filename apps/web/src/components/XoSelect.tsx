'use client';

import {
  Children,
  isValidElement,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from 'react';
import UiSelect, { type UiSelectOption } from './UiSelect';

/**
 * Remplaçant direct de <select> : accepte les mêmes <option> en enfants,
 * mais affiche le menu déroulant custom EmeriaMC (UiSelect).
 */

type ChangeLike = { target: { value: string }; currentTarget: { value: string } };

interface XoSelectProps {
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (e: ChangeLike) => void;
  className?: string;
  style?: CSSProperties;
  title?: string;
  disabled?: boolean;
  'aria-label'?: string;
  children?: ReactNode;
}

function textOf(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return '';
}

function collect(children: ReactNode, out: UiSelectOption[]) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const el = child as ReactElement<{ value?: unknown; children?: ReactNode; disabled?: boolean }>;
    if (el.type === 'option') {
      const label = textOf(el.props.children);
      const value = el.props.value !== undefined ? String(el.props.value) : label;
      out.push({ value, label, disabled: !!el.props.disabled });
    } else if (el.props && el.props.children) {
      collect(el.props.children, out);
    }
  });
}

const DROP_CLASSES = new Set(['btn-sec', 'sim-select', 'gb-sel']);
const KEEP_STYLE: (keyof CSSProperties)[] = ['width', 'minWidth', 'maxWidth', 'flex', 'margin', 'marginTop', 'marginLeft'];

export default function XoSelect({
  value,
  defaultValue,
  onChange,
  className = '',
  style,
  title,
  disabled,
  'aria-label': ariaLabel,
  children,
}: XoSelectProps) {
  const [inner, setInner] = useState<string>(defaultValue !== undefined ? String(defaultValue) : '');
  const controlled = value !== undefined;
  const current = controlled ? String(value) : inner;

  const options: UiSelectOption[] = [];
  collect(children, options);

  const cls = className
    .split(/\s+/)
    .filter((c) => c && !DROP_CLASSES.has(c))
    .join(' ');

  const kept: CSSProperties = {};
  if (style) {
    for (const k of KEEP_STYLE) {
      if (style[k] !== undefined) (kept as Record<string, unknown>)[k] = style[k];
    }
  }

  return (
    <div style={kept} className="xo-select-host">
      <UiSelect
        value={current}
        options={options}
        className={cls}
        title={title}
        ariaLabel={ariaLabel}
        disabled={disabled}
        placeholder={options[0]?.label ?? 'Sélectionner...'}
        onChange={(v) => {
          if (!controlled) setInner(v);
          const evt: ChangeLike = { target: { value: v }, currentTarget: { value: v } };
          onChange?.(evt);
        }}
      />
    </div>
  );
}
