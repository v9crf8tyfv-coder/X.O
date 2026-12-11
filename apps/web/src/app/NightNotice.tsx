'use client';

import { useEffect, useState } from 'react';

// Fenêtre « nuit » (heure de Paris). Pendant ces heures, l'hébergement gratuit
// (Render) laisse le panel s'endormir pour économiser le quota d'heures. On
// prévient juste l'utilisateur. Pour changer la plage, modifie ces 2 valeurs.
const NIGHT_START = 2; // 02 h
const NIGHT_END = 8;   // 08 h

function parisHour(): number {
  try {
    const s = new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Europe/Paris',
      hour: '2-digit',
      hour12: false,
    }).format(new Date());
    const h = parseInt(s, 10);
    return Number.isFinite(h) ? h % 24 : -1;
  } catch {
    return -1;
  }
}

function isNight(h: number): boolean {
  if (h < 0) return false;
  // plage simple (NIGHT_START < NIGHT_END)
  return h >= NIGHT_START && h < NIGHT_END;
}

export default function NightNotice() {
  const [show, setShow] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const tick = () => setShow(isNight(parisHour()));
    tick();
    const id = setInterval(tick, 60_000); // revérifie chaque minute
    return () => clearInterval(id);
  }, []);

  if (!show || closed) return null;

  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        left: 12,
        right: 12,
        bottom: 12,
        zIndex: 9999,
        margin: '0 auto',
        maxWidth: 680,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 16px',
        borderRadius: 12,
        background: 'rgba(24, 18, 38, 0.96)',
        border: '1px solid rgba(124, 92, 255, 0.55)',
        boxShadow: '0 8px 30px rgba(0,0,0,0.45)',
        color: '#efeaff',
        font: '500 13.5px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif',
        backdropFilter: 'blur(6px)',
      }}
    >
      <span
        aria-hidden
        style={{
          flex: '0 0 auto',
          width: 9,
          height: 9,
          borderRadius: '50%',
          background: '#7c5cff',
          boxShadow: '0 0 10px #7c5cff',
        }}
      />
      <span style={{ flex: 1 }}>
        <strong style={{ color: '#c9b8ff' }}>Panel en mode nuit</strong> — entre {NIGHT_START} h et{' '}
        {NIGHT_END} h, l'hébergement gratuit met le panel en veille pour économiser le quota. S'il ne
        répond pas tout de suite, patiente 30 à 60 secondes : il se réveille.
      </span>
      <button
        type="button"
        onClick={() => setClosed(true)}
        aria-label="Fermer"
        style={{
          flex: '0 0 auto',
          width: 26,
          height: 26,
          borderRadius: 8,
          border: '1px solid rgba(124, 92, 255, 0.4)',
          background: 'transparent',
          color: '#c9b8ff',
          cursor: 'pointer',
          lineHeight: 1,
          fontSize: 14,
        }}
      >
        ×
      </button>
    </div>
  );
}
