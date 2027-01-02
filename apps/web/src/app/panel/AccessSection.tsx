'use client';

import { useState, type CSSProperties } from 'react';
import { isFounderTier } from '@xo/shared';
import { PANEL_SECTIONS, ACCESS_GRADES, type PanelSectionDef } from '@/lib/panelSections';
import { canOpenPanelSection, hasPanelAccess } from '@/lib/panelPermissions';
import { SectionIcon } from './SectionIcon';

/**
 * Config d'accès (Fondateurs & Co-fondateurs) :
 * Affiche pour chaque catégorie les grades qui ont RÉELLEMENT accès (permissions par défaut
 * pré-cochées, ou liste personnalisée enregistrée en base). Cliquer sur un grade l'ajoute ou
 * le retire directement de la liste active.
 */
export default function AccessSection({
  initial,
  onSaved,
}: {
  initial: Record<string, string[]>;
  onSaved: (access: Record<string, string[]>) => void;
}) {
  const [access, setAccess] = useState<Record<string, string[]>>(initial || {});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const rows: PanelSectionDef[] = PANEL_SECTIONS.filter((s) => s.id !== 'profil' && s.id !== 'acces');
  const staffGrades = ACCESS_GRADES.filter((g) => hasPanelAccess(g.key));

  function defaultGradesOf(sectionId: string): string[] {
    return staffGrades
      .filter((g) => canOpenPanelSection(sectionId, g.key, {}))
      .map((g) => g.key);
  }

  function isCustom(sectionId: string): boolean {
    return Array.isArray(access[sectionId]) && access[sectionId]!.length > 0;
  }

  function effectiveGradesOf(sectionId: string): string[] {
    return isCustom(sectionId) ? access[sectionId]! : defaultGradesOf(sectionId);
  }

  function toggle(sectionId: string, gradeKey: string) {
    if (isFounderTier(gradeKey)) return; // Fondateur & Co-fondateur gardent toujours tous les accès
    setAccess((prev) => {
      const current =
        Array.isArray(prev[sectionId]) && prev[sectionId]!.length > 0
          ? prev[sectionId]!
          : defaultGradesOf(sectionId);
      const next = current.includes(gradeKey)
        ? current.filter((g) => g !== gradeKey)
        : [...current, gradeKey];
      return { ...prev, [sectionId]: next };
    });
  }

  function clearRow(sectionId: string) {
    setAccess((prev) => ({ ...prev, [sectionId]: [] }));
  }

  async function save() {
    setSaving(true);
    setMsg('');
    try {
      const r = await fetch('/api/panel-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        const saved = data.access ?? access;
        setAccess(saved);
        onSaved(saved);
        setMsg('Permissions enregistrées et appliquées.');
      } else {
        setMsg(data.error ?? 'Échec de l’enregistrement.');
      }
    } catch {
      setMsg('Échec de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  }

  const muted = 'var(--muted, #8f909c)';
  const chip = (on: boolean, locked = false): CSSProperties => ({
    cursor: locked ? 'not-allowed' : 'pointer',
    userSelect: 'none',
    fontSize: 12,
    fontWeight: 600,
    padding: '4px 9px',
    borderRadius: 2,
    opacity: locked ? 0.65 : 1,
    border: `1px solid ${on ? 'var(--accent, #7c5cff)' : 'var(--border, rgba(255,255,255,.12))'}`,
    background: on ? 'var(--accent-soft, rgba(124,92,255,.22))' : 'transparent',
    color: on ? 'var(--text, #fff)' : muted,
  });

  return (
    <div style={{ maxWidth: 980 }}>
      <h2 className="section-title">Accès aux catégories</h2>
      <p className="section-sub">
        Réservé aux Fondateurs et Co-fondateurs. Les grades en surbrillance ont actuellement accès à la catégorie.
        Clique sur un grade pour lui accorder ou lui retirer l’accès, puis enregistre.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rows.map((s) => {
          const activeGrades = effectiveGradesOf(s.id);
          const custom = isCustom(s.id);
          return (
            <div
              key={s.id}
              style={{
                border: '1px solid var(--border, rgba(255,255,255,.09))',
                borderRadius: 3,
                padding: '12px 14px',
                background: 'var(--card, #17171d)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <span style={{ color: 'var(--accent-2, #9b82ff)', display: 'inline-flex', alignItems: 'center' }}>
                  <SectionIcon id={s.id} size={15} />
                </span>
                <span style={{ fontWeight: 700, flex: 1 }}>{s.label}</span>
                <span style={{ color: custom ? 'var(--accent-2)' : muted, fontSize: 12, fontWeight: custom ? 700 : 500 }}>
                  {activeGrades.length} grade{activeGrades.length > 1 ? 's' : ''} · {custom ? 'personnalisé' : 'par défaut'}
                </span>
                {custom && (
                  <button
                    type="button"
                    className="btn-sec"
                    disabled={saving}
                    onClick={() => clearRow(s.id)}
                    style={{ padding: '3px 8px', fontSize: 11.5 }}
                  >
                    Réinitialiser
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {staffGrades.map((g) => {
                  const locked = isFounderTier(g.key);
                  const on = locked || activeGrades.includes(g.key);
                  return (
                    <button
                      key={g.key}
                      type="button"
                      disabled={saving || locked}
                      title={locked ? 'Les Fondateurs et Co-fondateurs ont toujours accès' : undefined}
                      onClick={() => toggle(s.id, g.key)}
                      style={chip(on, locked)}
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 18 }}>
        <button type="button" className="btn-accent" onClick={save} disabled={saving}>
          {saving ? 'Enregistrement...' : 'Enregistrer'}
        </button>
        {msg && <span style={{ color: muted, fontSize: 13 }}>{msg}</span>}
      </div>
    </div>
  );
}
