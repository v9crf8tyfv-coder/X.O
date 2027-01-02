'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ClipboardCheck } from 'lucide-react';

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}
function addMonths(m: string, n: number): string {
  const [y, mm] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y!, mm! - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
function monthLabel(m: string): string {
  const [y, mm] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y!, mm! - 1, 1));
  return d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Suivi mensuel des /dmdfinish intégré directement dans la Carte Staff d'un membre. */
export default function StaffDmdFinish({ pseudo }: { pseudo: string }) {
  const [month, setMonth] = useState(currentMonth());
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    (m: string) => {
      setLoading(true);
      fetch(`/api/dmdfinish-stats?month=${encodeURIComponent(m)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const rows = Array.isArray(d?.staff) ? d.staff : [];
          const hit = rows.find(
            (r: { pseudo?: string; count?: number }) =>
              (r.pseudo || '').toLowerCase() === pseudo.toLowerCase(),
          );
          setCount(hit ? Number(hit.count || 0) : 0);
        })
        .catch(() => setCount(0))
        .finally(() => setLoading(false));
    },
    [pseudo],
  );

  useEffect(() => {
    load(month);
  }, [month, load]);

  return (
    <div className="lchr-card" style={{ marginTop: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <ClipboardCheck size={15} style={{ color: 'var(--accent-2)' }} />
          <strong>Suivi demandes (/dmdfinish)</strong>
          <span className="lchr-count">{loading ? '...' : `${count ?? 0} ce mois`}</span>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="topbar-btn"
            onClick={() => setMonth((m) => addMonths(m, -1))}
            aria-label="Mois précédent"
          >
            <ChevronLeft size={14} />
          </button>
          <span style={{ fontSize: 12.5, fontWeight: 600, minWidth: 110, textAlign: 'center', textTransform: 'capitalize' }}>
            {monthLabel(month)}
          </span>
          <button
            type="button"
            className="topbar-btn"
            disabled={month >= currentMonth()}
            onClick={() => setMonth((m) => addMonths(m, 1))}
            aria-label="Mois suivant"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
