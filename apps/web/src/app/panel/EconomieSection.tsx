'use client';

import { useEffect, useMemo, useState } from 'react';

interface Point {
  day: string; // YYYY-MM-DD
  total: number;
}

type Mode = 'day' | 'month';

const GREEN = '#3fb950';
const RED = '#d64545';

/** Formate un montant (séparateurs fr-FR). */
function fmt(n: number): string {
  return Math.round(n).toLocaleString('fr-FR');
}
/** Abrège pour les axes : 12 300 -> 12,3k ; 4 500 000 -> 4,5M. */
function fmtShort(n: number): string {
  const a = Math.abs(n);
  if (a >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.', ',') + 'M';
  if (a >= 1_000) return (n / 1_000).toFixed(1).replace('.', ',') + 'k';
  return String(Math.round(n));
}

/** Variations à partir des totaux quotidiens : delta = total(jour) - total(jour précédent). */
function toDeltas(points: Point[]): { label: string; delta: number }[] {
  const out: { label: string; delta: number }[] = [];
  for (let i = 1; i < points.length; i++) {
    out.push({ label: points[i]!.day, delta: points[i]!.total - points[i - 1]!.total });
  }
  return out;
}

/** Regroupe les variations par mois (somme des deltas du mois = variation nette mensuelle). */
function byMonth(deltas: { label: string; delta: number }[]): { label: string; delta: number }[] {
  const map = new Map<string, number>();
  for (const d of deltas) {
    const m = d.label.slice(0, 7); // YYYY-MM
    map.set(m, (map.get(m) ?? 0) + d.delta);
  }
  return [...map.entries()].map(([label, delta]) => ({ label, delta }));
}

function dayLabel(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}
function monthLabel(iso: string): string {
  const [y, m] = iso.split('-');
  const names = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
  return `${names[Number(m) - 1]} ${y.slice(2)}`;
}

export default function EconomieSection() {
  const [points, setPoints] = useState<Point[] | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<Mode>('day');

  useEffect(() => {
    fetch('/api/money-supply')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Accès refusé ou erreur.'))))
      .then((d: { points: Point[] }) => setPoints(d.points ?? []))
      .catch((e) => setError(e.message || 'Erreur de chargement.'));
  }, []);

  const series = useMemo(() => {
    if (!points) return [];
    const deltas = toDeltas(points);
    const base = mode === 'month' ? byMonth(deltas) : deltas;
    return base.slice(-60); // on borne l'affichage aux 60 dernières périodes
  }, [points, mode]);

  const totalNow = points && points.length ? points[points.length - 1]!.total : null;
  const created = series.reduce((s, p) => s + (p.delta > 0 ? p.delta : 0), 0);
  const destroyed = series.reduce((s, p) => s + (p.delta < 0 ? -p.delta : 0), 0);
  const net = created - destroyed;

  return (
    <div className="site-section">
      <h2>Économie</h2>
      <p className="site-sub">
        Argent net créé (vert) ou détruit (rouge) par {mode === 'month' ? 'mois' : 'jour'} — calculé
        depuis la masse monétaire totale du serveur (somme de tous les comptes + banque).
      </p>

      <div style={{ display: 'flex', gap: 8, margin: '4px 0 18px', flexWrap: 'wrap' }}>
        <TabBtn active={mode === 'day'} onClick={() => setMode('day')}>Par jour</TabBtn>
        <TabBtn active={mode === 'month'} onClick={() => setMode('month')}>Par mois</TabBtn>
      </div>

      {error ? (
        <p style={{ color: RED }}>{error}</p>
      ) : !points ? (
        <p className="site-sub">Chargement…</p>
      ) : points.length < 2 ? (
        <p className="site-sub">
          Pas encore assez de données. Le mod envoie un instantané par jour quand des joueurs sont
          en ligne : le graphique apparaîtra dès qu&apos;il y aura au moins deux jours enregistrés.
          {totalNow !== null && <> (Masse actuelle : <strong>{fmt(totalNow)}</strong>.)</>}
        </p>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', marginBottom: 18 }}>
            <Stat label="Masse monétaire actuelle" value={totalNow !== null ? fmt(totalNow) : '—'} />
            <Stat label="Créé (période)" value={'+' + fmt(created)} color={GREEN} />
            <Stat label="Détruit (période)" value={'-' + fmt(destroyed)} color={RED} />
            <Stat label="Net (période)" value={(net >= 0 ? '+' : '') + fmt(net)} color={net >= 0 ? GREEN : RED} />
          </div>
          <Chart series={series} mode={mode} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div>
      <div style={{ fontSize: 12, opacity: 0.7 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: color ?? 'var(--txt, #e7e7ea)' }}>{value}</div>
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '8px 16px', borderRadius: 10, cursor: 'pointer', fontSize: 14, fontWeight: 700,
        border: '1px solid rgba(255,255,255,.16)',
        background: active ? 'var(--accent, #7c5cff)' : 'rgba(255,255,255,.06)',
        color: active ? '#fff' : 'var(--txt, #e7e7ea)',
      }}
    >
      {children}
    </button>
  );
}

/** Histogramme SVG : barres vertes (créé) vers le haut, rouges (détruit) vers le bas, ligne zéro. */
function Chart({ series, mode }: { series: { label: string; delta: number }[]; mode: Mode }) {
  const W = 920;
  const H = 320;
  const padL = 56;
  const padR = 12;
  const padT = 16;
  const padB = 46;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxAbs = Math.max(1, ...series.map((p) => Math.abs(p.delta)));
  const zeroY = padT + innerH / 2;
  const scale = innerH / 2 / maxAbs;
  const n = series.length;
  const slot = innerW / Math.max(1, n);
  const barW = Math.max(2, Math.min(28, slot * 0.6));

  // Libellés d'axe X : au plus ~12 pour rester lisible.
  const step = Math.max(1, Math.ceil(n / 12));
  const fmtX = mode === 'month' ? monthLabel : dayLabel;

  // Graduations Y (haut, zéro, bas).
  const yTicks = [maxAbs, maxAbs / 2, 0, -maxAbs / 2, -maxAbs];

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Variation de l'argent par période">
        {/* grille + axe Y */}
        {yTicks.map((v, i) => {
          const y = zeroY - v * scale;
          return (
            <g key={i}>
              <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="rgba(255,255,255,.08)" strokeWidth={1} />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize={11} fill="rgba(255,255,255,.55)">
                {fmtShort(v)}
              </text>
            </g>
          );
        })}
        {/* ligne zéro plus marquée */}
        <line x1={padL} x2={W - padR} y1={zeroY} y2={zeroY} stroke="rgba(255,255,255,.28)" strokeWidth={1.5} />

        {/* barres */}
        {series.map((p, i) => {
          const cx = padL + slot * i + slot / 2;
          const h = Math.abs(p.delta) * scale;
          const up = p.delta >= 0;
          const y = up ? zeroY - h : zeroY;
          return (
            <g key={p.label}>
              <rect
                x={cx - barW / 2}
                y={y}
                width={barW}
                height={Math.max(0, h)}
                rx={2}
                fill={up ? GREEN : RED}
              >
                <title>{`${p.label} : ${(p.delta >= 0 ? '+' : '') + fmt(p.delta)}`}</title>
              </rect>
              {i % step === 0 && (
                <text x={cx} y={H - padB + 18} textAnchor="middle" fontSize={11} fill="rgba(255,255,255,.55)">
                  {fmtX(p.label)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
