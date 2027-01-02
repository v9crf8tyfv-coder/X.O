'use client';

import XoSelect from '@/components/XoSelect';
import { uiAlert, uiConfirm } from '@/lib/uiDialog';
import { useEffect, useState } from 'react';

interface Bug {
  id: number;
  author: string;
  title: string;
  category: string;
  status: number;
  importance: string | null;
  delivered_by: string | null;
  created_at: string;
}

const SITE = 'https://emeria-site.com/bugreport';
const STATUS = ['Refusé', 'Signalé', 'Validé par l’équipe', 'Correctif en préparation', 'Correction en cours', 'Corrigé', 'Appliqué en jeu'];
const CATS: Record<string, string> = { launcher: 'Launcher', divers: 'Divers', staff: 'Staff', staffop: 'Staff OP' };
// Importance (dev only) -> somme versée IN-GAME au joueur à l'application en jeu.
const IMP: Record<string, { label: string; amount: number }> = {
  basique: { label: 'Basique', amount: 500 },
  necessaire: { label: 'Nécessaire', amount: 1500 },
  important: { label: 'Important', amount: 3000 },
  tresimportant: { label: 'Très Important', amount: 5000 },
  ultime: { label: 'Ultime', amount: 15000 },
  nonclassable: { label: 'Non Classable', amount: 300 },
};

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('fr-FR');
}
function statusColor(s: number): string {
  if (s === 0) return '#d64545';
  if (s === 6) return '#3fae6a';
  if (s === 1) return '#8b5cf6';
  return '#e0902f';
}

export default function GestionBugSection() {
  const [bugs, setBugs] = useState<Bug[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [busy, setBusy] = useState<number>(0);
  const [deliverId, setDeliverId] = useState<number>(0);
  const [imp, setImp] = useState<string>('');

  async function load() {
    setLoading(true); setErr('');
    try {
      const qs = filter === 'all' ? '' : '?category=' + encodeURIComponent(filter);
      const r = await fetch('/api/bugs' + qs);
      const j = await r.json();
      if (!r.ok) { setErr(j.error || 'Erreur.'); setBugs([]); }
      else setBugs(j.bugs || []);
    } catch { setErr('Impossible de charger.'); }
    setLoading(false);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [filter]);

  async function act(id: number, body: Record<string, unknown>) {
    setBusy(id);
    try {
      const r = await fetch('/api/bugs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...body }) });
      const j = await r.json();
      if (!r.ok) void uiAlert(j.error || 'Échec.');
    } catch { void uiAlert('Échec réseau.'); }
    setBusy(0); setDeliverId(0); setImp('');
    load();
  }

  return (
    <div>
      <h2 className="section-title">Gestion Bug Report</h2>
      <p className="section-sub">
        Les signalements des joueurs (site). Clique sur le titre pour lire le bug complet sur le site.
        Fais avancer le suivi une étape à la fois, ou refuse. À l’application en jeu, choisis l’importance.
      </p>

      <div className="gb-filters">
        <button className={'gb-fbtn' + (filter === 'all' ? ' on' : '')} onClick={() => setFilter('all')}>Tous</button>
        {Object.keys(CATS).map((k) => (
          <button key={k} className={'gb-fbtn' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{CATS[k]}</button>
        ))}
      </div>

      {loading ? <p className="gb-muted">Chargement…</p>
        : err ? <p className="gb-err">{err}</p>
        : bugs.length === 0 ? <p className="gb-muted">Aucun bug signalé.</p>
        : (
          <div className="gb-list">
            {bugs.map((b) => {
              return (
                <div className="gb-row" key={b.id}>
                  <div className="gb-main">
                    <a className="gb-title" href={SITE + '#bug-' + b.id} target="_blank" rel="noopener noreferrer">{b.title}</a>
                    <div className="gb-meta">
                      <span className="gb-cat">{CATS[b.category] || b.category}</span>
                      <span>signalé par <b>{b.author}</b> · {fmtDate(b.created_at)}</span>
                    </div>
                  </div>
                  <div className="gb-state">
                    <span className="gb-step">{b.status >= 1 && b.status <= 6 ? 'Étape ' + b.status + '/6' : ''}</span>
                    <span className="gb-badge" style={{ color: statusColor(b.status), borderColor: statusColor(b.status) + '66', background: statusColor(b.status) + '1a' }}>
                      {STATUS[b.status]}
                    </span>
                    {b.status === 6 && b.delivered_by && <span className="gb-deliv">Délivré par {b.delivered_by}{b.importance && IMP[b.importance] ? ' · ' + IMP[b.importance].label + ' (' + IMP[b.importance].amount + '$)' : ''}</span>}
                  </div>
                  {b.status === 6 ? (
                    <div className="gb-locked">Verrouillé</div>
                  ) : deliverId === b.id ? (
                    <div className="gb-actions">
                      <XoSelect className="gb-sel" value={imp} onChange={(e) => setImp(e.target.value)}>
                        <option value="">Importance du bug (= récompense)…</option>
                        {Object.keys(IMP).map((k) => <option key={k} value={k}>{IMP[k].label} · {IMP[k].amount}$</option>)}
                      </XoSelect>
                      <button className="gb-btn ok" disabled={!imp || busy === b.id} onClick={() => act(b.id, { action: 'deliver', importance: imp })}>Confirmer l’application</button>
                      <button className="gb-btn" onClick={() => { setDeliverId(0); setImp(''); }}>Annuler</button>
                    </div>
                  ) : (
                    <div className="gb-actions">
                      {(b.status >= 2 || b.status === 0) && (
                        <button className="gb-btn" title="Revenir à l’étape précédente" disabled={busy === b.id} onClick={() => act(b.id, { action: 'back' })}>
                          {b.status === 0 ? 'Rouvrir' : 'Revenir'}
                        </button>
                      )}
                      {b.status >= 1 && b.status <= 4 && (
                        <button className="gb-btn adv" disabled={busy === b.id} onClick={() => act(b.id, { action: 'advance' })}>Avancer</button>
                      )}
                      {b.status === 5 && (
                        <button className="gb-btn ok" onClick={() => { setDeliverId(b.id); setImp(''); }}>Appliquer en jeu</button>
                      )}
                      {b.status !== 0 && (
                        <button className="gb-btn rej" disabled={busy === b.id} onClick={async () => { if (await uiConfirm('Refuser ce bug ?')) act(b.id, { action: 'reject' }); }}>
                          Refuser
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

      <style jsx>{`
        .gb-filters { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
        .gb-fbtn { padding: 7px 14px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--muted); font: inherit; font-size: 13.5px; cursor: pointer; }
        .gb-fbtn.on { border-color: var(--accent); color: var(--text); background: color-mix(in srgb, var(--accent) 14%, transparent); }
        .gb-muted { color: var(--muted); font-size: 0.9rem; }
        .gb-err { color: #ff9b9b; font-size: 0.9rem; }
        .gb-list { display: flex; flex-direction: column; border: 1px solid var(--border); border-radius: 11px; overflow: hidden; background: var(--card); }
        .gb-row { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-top: 1px solid var(--border); flex-wrap: wrap; }
        .gb-row:first-child { border-top: none; }
        .gb-main { flex: 1; min-width: 180px; }
        .gb-title { color: var(--text); font-weight: 700; font-size: 15px; text-decoration: none; }
        .gb-title:hover { color: var(--accent); text-decoration: underline; }
        .gb-meta { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; color: var(--muted); font-size: 12.5px; margin-top: 4px; }
        .gb-cat { font-size: 10.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; padding: 3px 8px; border-radius: 3px; color: var(--text); border: 1px solid var(--border); }
        .gb-state { display: flex; flex-direction: column; gap: 4px; align-items: flex-end; }
        .gb-badge { font-size: 11.5px; font-weight: 700; padding: 3px 10px; border-radius: 999px; border: 1px solid; white-space: nowrap; }
        .gb-deliv { font-size: 11px; color: var(--muted); }
        .gb-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
        .gb-deliver-box { display: inline-flex; gap: 6px; align-items: center; }
        .gb-sel { padding: 7px 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text); font: inherit; font-size: 13px; }
        .gb-btn { padding: 8px 14px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text); font: inherit; font-size: 13px; cursor: pointer; }
        .gb-btn:disabled { opacity: .5; cursor: default; }
        .gb-btn.adv { border-color: var(--accent); color: #fff; background: var(--accent); }
        .gb-btn.ok { border-color: #3fae6a; color: #fff; background: #3fae6a; }
        .gb-btn.rej:hover { border-color: #d64545; color: #ff9b9b; }
        .gb-step { font-size: 11px; color: var(--muted); font-weight: 600; margin-bottom: 2px; }
        .gb-locked { font-size: 12px; color: var(--muted); font-style: italic; white-space: nowrap; }
      `}</style>
    </div>
  );
}
