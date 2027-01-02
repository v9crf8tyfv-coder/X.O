'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const SWATCHES = [
  '#7c5cff', '#9b7dff', '#3fb950', '#4c8dff',
  '#f0b429', '#e0413e', '#ffffff', '#17171d',
];

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function normalizeHex(raw: string): string {
  const s = (raw || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(s)) return '#' + s.toLowerCase();
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return '#' + s.split('').map((c) => c + c).join('').toLowerCase();
  }
  return '#7c5cff';
}

function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex).slice(1);
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

export interface XoColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  title?: string;
  showHex?: boolean;
  size?: 'sm' | 'md';
}

export default function XoColorPicker({
  value,
  onChange,
  title = 'Couleur',
  showHex = false,
  size = 'md',
}: XoColorPickerProps) {
  const norm = normalizeHex(value);
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState<[number, number, number]>(() => rgbToHsv(...hexToRgb(norm)));
  const [hexInput, setHexInput] = useState(norm.toUpperCase());
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [mounted, setMounted] = useState(false);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const n = normalizeHex(value);
    setHexInput(n.toUpperCase());
    setHsv((prev) => {
      const curHex = rgbToHex(...hsvToRgb(prev[0], prev[1], prev[2]));
      return curHex === n ? prev : rgbToHsv(...hexToRgb(n));
    });
  }, [value]);

  const updatePos = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const popW = 216;
    const popH = 228;
    let left = rect.left;
    if (left + popW > window.innerWidth - 10) left = Math.max(10, window.innerWidth - popW - 10);
    let top = rect.bottom + 6;
    if (top + popH > window.innerHeight - 10 && rect.top - popH - 6 > 10) {
      top = rect.top - popH - 6;
    }
    setPos({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [open, updatePos]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const emitHsv = useCallback(
    (h: number, s: number, v: number) => {
      const nh = clamp(h, 0, 360);
      const ns = clamp(s, 0, 1);
      const nv = clamp(v, 0, 1);
      setHsv([nh, ns, nv]);
      const hex = rgbToHex(...hsvToRgb(nh, ns, nv));
      setHexInput(hex.toUpperCase());
      onChange(hex);
    },
    [onChange],
  );

  const handleSv = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = svRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    emitHsv(
      hsv[0],
      clamp((e.clientX - rect.left) / rect.width, 0, 1),
      clamp(1 - (e.clientY - rect.top) / rect.height, 0, 1),
    );
  };

  const handleHue = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = hueRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    emitHsv(clamp(((e.clientX - rect.left) / rect.width) * 360, 0, 360), hsv[1], hsv[2]);
  };

  const currentHex = rgbToHex(...hsvToRgb(hsv[0], hsv[1], hsv[2]));
  const pureHue = rgbToHex(...hsvToRgb(hsv[0], 1, 1));
  const h = size === 'sm' ? 26 : 30;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={title}
        onClick={() => setOpen((o) => !o)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          height: h,
          padding: showHex ? '3px 8px 3px 3px' : 3,
          borderRadius: 3,
          border: open ? '1px solid var(--accent, #7c5cff)' : '1px solid var(--border, rgba(255,255,255,.14))',
          background: 'var(--card, #17171d)',
          color: 'var(--text, #e7e7ea)',
          cursor: 'pointer',
          verticalAlign: 'middle',
          flexShrink: 0,
        }}
      >
        <span
          style={{
            display: 'block',
            width: h - 4,
            height: h - 8,
            borderRadius: 2,
            background: currentHex,
          }}
        />
        {showHex && (
          <span style={{ fontSize: 12, fontFamily: 'ui-monospace, monospace', fontWeight: 600 }}>
            {currentHex.toUpperCase()}
          </span>
        )}
      </button>

      {mounted && open &&
        createPortal(
          <div
            ref={popRef}
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              width: 216,
              padding: 10,
              borderRadius: 3,
              background: 'var(--card, #16161c)',
              border: '1px solid var(--border, rgba(255,255,255,.14))',
              boxShadow: '0 10px 28px rgba(0,0,0,.45)',
              zIndex: 9999,
              userSelect: 'none',
            }}
          >
            {/* SV */}
            <div
              ref={svRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                handleSv(e);
              }}
              onPointerMove={(e) => { if (e.buttons === 1) handleSv(e); }}
              style={{
                position: 'relative',
                width: '100%',
                height: 124,
                borderRadius: 2,
                backgroundColor: pureHue,
                backgroundImage:
                  'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
                cursor: 'crosshair',
                marginBottom: 8,
                touchAction: 'none',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: `${hsv[1] * 100}%`,
                  top: `${(1 - hsv[2]) * 100}%`,
                  width: 10,
                  height: 10,
                  marginLeft: -5,
                  marginTop: -5,
                  borderRadius: 1,
                  border: '2px solid #fff',
                  boxShadow: '0 0 0 1px rgba(0,0,0,.75)',
                  pointerEvents: 'none',
                }}
              />
            </div>

            {/* Hue */}
            <div
              ref={hueRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                handleHue(e);
              }}
              onPointerMove={(e) => { if (e.buttons === 1) handleHue(e); }}
              style={{
                position: 'relative',
                width: '100%',
                height: 10,
                borderRadius: 2,
                background:
                  'linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)',
                cursor: 'ew-resize',
                marginBottom: 8,
                touchAction: 'none',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: `${(hsv[0] / 360) * 100}%`,
                  top: -2,
                  width: 6,
                  height: 14,
                  marginLeft: -3,
                  borderRadius: 1,
                  background: '#fff',
                  boxShadow: '0 0 0 1px rgba(0,0,0,.7)',
                  pointerEvents: 'none',
                }}
              />
            </div>

            {/* HEX */}
            <input
              type="text"
              value={hexInput}
              maxLength={7}
              aria-label="Code HEX"
              onChange={(e) => {
                const v = e.target.value.toUpperCase();
                setHexInput(v);
                if (/^#?[0-9A-F]{6}$/.test(v.trim())) {
                  const n = normalizeHex(v);
                  setHsv(rgbToHsv(...hexToRgb(n)));
                  onChange(n);
                }
              }}
              onBlur={() => setHexInput(currentHex.toUpperCase())}
              style={{
                width: '100%',
                height: 26,
                padding: '0 8px',
                marginBottom: 8,
                borderRadius: 2,
                border: '1px solid var(--border, rgba(255,255,255,.12))',
                background: 'var(--bg, #101015)',
                color: 'var(--text, #e7e7ea)',
                fontFamily: 'ui-monospace, monospace',
                fontSize: 12,
                fontWeight: 600,
                boxSizing: 'border-box',
              }}
            />

            {/* 8 raccourcis sobres */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 4 }}>
              {SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  title={hex.toUpperCase()}
                  onClick={() => {
                    setHsv(rgbToHsv(...hexToRgb(hex)));
                    setHexInput(hex.toUpperCase());
                    onChange(hex);
                  }}
                  style={{
                    height: 18,
                    borderRadius: 2,
                    background: hex,
                    border: hex === currentHex ? '2px solid #fff' : '1px solid rgba(255,255,255,.16)',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                />
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
