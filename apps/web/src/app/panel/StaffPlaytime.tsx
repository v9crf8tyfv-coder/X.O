'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface Row {
  id: string;
  pseudo: string;
  grades: string[];
  perDay: Record<string, number>;
  absentDays: string[];
  total: number;
}

interface Data {
  monday: string;
  days: string[];
  staff: Row[];
}

const DAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

function fmt(min: number): string {
  if (!min) return '-';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h && m) return `${h}h${String(m).padStart(2, '0')}`;
  if (h) return `${h}h`;
  return `${m}min`;
}

function shiftWeek(monday: string, deltaWeeks: number): string {
  const d = new Date(monday + 'T12:00:00');
  d.setDate(d.getDate() + deltaWeeks * 7);
  return d.toISOString().slice(0, 10);
}

export default function StaffPlaytime({ staffId, pseudo }: { staffId: string; pseudo?: string }) {
  const [week, setWeek] = useState<string | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const qs = week ? `?week=${encodeURIComponent(week)}` : '';
      const r = await fetch(`/api/playtime${qs}`);
      if (!r.ok) throw new Error('Temps de jeu indisponible.');
      setData(await r.json());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [week]);

  useEffect(() => {
    load();
  }, [load]);

  const monday = data?.monday ?? '';
  const weekLabel = monday
    ? `Semaine du ${new Date(monday + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'long' })}`
    : '...';
  const nowMonday = () => monday || new Date().toISOString().slice(0, 10);

  const row = data?.staff.find(
    (s) => String(s.id) === String(staffId) || (pseudo && s.pseudo.toLowerCase() === pseudo.toLowerCase()),
  ) ?? null;

  return (
    <section style={{ marginTop: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <h3 className="staff-h3" style={{ margin: 0 }}>Temps de jeu</h3>
        <div className="pt-weeknav" style={{ margin: 0 }}>
          <button type="button" className="chip" onClick={() => setWeek(shiftWeek(nowMonday(), -1))} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <ChevronLeft size={13} /> Précédente
          </button>
          <span className="pt-weeklabel">{weekLabel}</span>
          <button type="button" className="chip" onClick={() => setWeek(shiftWeek(nowMonday(), 1))} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            Suivante <ChevronRight size={13} />
          </button>
        </div>
      </div>

      {error ? (
        <p className="site-sub">Temps de jeu indisponible.</p>
      ) : loading || !data ? (
        <p className="site-sub">Chargement...</p>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table className="pt-table pt-detail">
              <thead>
                <tr>
                  {(data.days ?? []).map((d, i) => (
                    <th key={d}>
                      {DAY_LABELS[i]}
                      <div className="pt-date">
                        {new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {(data.days ?? []).map((d) => {
                    const absent = row ? row.absentDays.includes(d) : false;
                    const min = row ? (row.perDay[d] ?? 0) : 0;
                    return (
                      <td key={d} className={absent ? 'pt-absent' : ''}>
                        {absent ? (
                          <>
                            ABSENT
                            {min > 0 && <div className="pt-absent-play">joué {fmt(min)}</div>}
                          </>
                        ) : (
                          fmt(min)
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
          <div className="pt-weektotal" style={{ marginTop: 10 }}>
            Total de la semaine : <strong>{fmt(row?.total ?? 0)}</strong>
          </div>
        </>
      )}
    </section>
  );
}
