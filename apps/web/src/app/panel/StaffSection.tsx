'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isOwnFounderCard } from '@/lib/staffGradePolicy';
import { panelSectionHref } from '@/lib/panelSections';
import { canEditCardGrade, canManageStaffRecords, canOpenPanelSection, canViewStaffRecord } from '@/lib/panelPermissions';
import FormationSection from './FormationSection';
import StaffPlaytime from './StaffPlaytime';
import StaffDmdFinish from './StaffDmdFinish';
import XoSelect from '@/components/XoSelect';
import { uiConfirm } from '@/lib/uiDialog';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Gamepad2, Globe, MessageSquare, Pencil } from 'lucide-react';
import { getGrade, gradeRank } from '@xo/shared';
import { GradeBadge } from './GradeBadge';

/** Grade À AFFICHER pour un staff : le vrai grade le plus fort, en IGNORANT les grades internes
 *  (World Edit, dispatching RP…). On ne retombe sur un interne que si le staff n'a QUE des internes. */
function displayGrade(grades: string[]): string {
  const real = grades.filter((g) => !getGrade(g).internal);
  const pool = real.length ? real : grades;
  return pool.reduce((t, g) => (gradeRank(g) > gradeRank(t) ? g : t), pool[0] ?? 'joueur');
}

interface Rec {
  id: string;
  type: string;
  reason: string | null;
  issued_by: string | null;
  created_at: string;
}
interface Staff {
  id: string;
  pseudo: string;
  discord_tag: string;
  site_username: string | null;
  grades: string[];
  is_absent: boolean;
  records: Rec[];
  protected_chief?: boolean;
}
interface EmeriaStaffAccount {
  username: string;
  minecraftPseudo: string | null;
  discordTag: string | null;
}

// Hiérarchie exacte EmeriaMC :
// Fonda / Co-fonda / Resp (+ Resp spécialisés) / Dev / Admin / SM / MX / Modo / Buildeur / ModoT / Comm / Bêta-testeur
// puis grades internes (Responsable RP / Responsable Com / World Edit) affichés à part.
const CANDIDATE = [
  'fondateur',
  'cofondateur',
  'responsable',
  'resp_admin',
  'resp_com',
  'resp_dev',
  'resp_build',
  'resp_infra',
  'resp_systeme',
  'dev',
  'admin',
  'supermodo',
  'modo_x',
  'modo',
  'buildeur',
  'modo_test',
  'com',
  'betatesteur',
  'opresp_rp',
  'opresp_com',
  'worldedit',
];

const Bubble = GradeBadge;

export default function StaffSection({
  myGrade,
  selected,
  isChief,
  mySiteUsername,
  myMcPseudo,
}: {
  myGrade: string;
  selected: string | null;
  isChief: boolean;
  mySiteUsername?: string | null;
  myMcPseudo?: string | null;
}) {
  const myLevel = getGrade(myGrade).level;
  const canRank = myLevel >= getGrade('responsable').level; // resp+ = ajouter/rank/derank
  // Voir SA PROPRE carte : réservé fondateur / cofondateur / responsable (resp+).
  // Un admin, un dev, etc. ne voient jamais leur propre fiche.
  const canSeeOwnCard = canOpenPanelSection('staff', myGrade);
  const isMyCard = (s: Staff) =>
    (!!mySiteUsername && (s.site_username ?? '').toLowerCase() === mySiteUsername.toLowerCase()) ||
    (!!myMcPseudo && (s.pseudo ?? '').toLowerCase() === myMcPseudo.toLowerCase());
  const assignable = CANDIDATE.filter((k) => canEditCardGrade(myGrade, k, isChief));
  // Grades "réels" (affichés en effectif/tab) = au-dessus de la ligne.
  const assignableReal = assignable.filter((k) => !getGrade(k).internal);
  // Grades INTERNES / dispatching (OPResp. RP, World Edit, Resp. Com…) = sous la ligne,
  // assignables UNIQUEMENT par les admins et + (pose juste le groupe LuckPerms en jeu).
  const canSetInternal = myLevel >= getGrade('admin').level;
  const assignableInternal = canSetInternal ? assignable.filter((k) => getGrade(k).internal) : [];

  const [staff, setStaff] = useState<Staff[]>([]);
  const [removedCount, setRemovedCount] = useState(0);
  const [gradeSaving, setGradeSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const router = useRouter();
  const staffHref = panelSectionHref('staff');
  const [adding, setAdding] = useState(false);

  const [emeriaUsername, setEmeriaUsername] = useState('');
  const [emeriaAccount, setEmeriaAccount] = useState<EmeriaStaffAccount | null>(null);
  const [manualDiscord, setManualDiscord] = useState('');
  const [checkingAccount, setCheckingAccount] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newGrades, setNewGrades] = useState<string[]>([]);

  const [recType, setRecType] = useState<'warn' | 'blame' | 'note'>('warn');
  const [recReason, setRecReason] = useState('');

  // Édition des infos d'une carte (pseudo IG / tag Discord / compte site) — resp+
  const [editInfo, setEditInfo] = useState(false);
  const [eMc, setEMc] = useState('');
  const [eTag, setETag] = useState('');
  const [eSite, setESite] = useState('');

  useEffect(() => {
    setEditInfo(false);
    setRecReason('');
  }, [selected]);

  // Compteur de modifs en cours : tant qu'une modif optimiste n'est pas confirmée,
  // le rafraîchissement automatique NE réécrit PAS la liste (sinon le bouton "revient").
  const pending = useRef(0);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/staff?summary=1');
      if (!r.ok) {
        setError('Accès refusé ou erreur serveur.');
        return;
      }
      const data = await r.json();
      if (pending.current === 0) setStaff(data.staff);
      setRemovedCount(data.removed);
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30000); // STOP si onglet caché (quota Vercel)
    return () => clearInterval(t);
  }, [load]);

  async function checkEmeriaAccount() {
    setError('');
    setEmeriaAccount(null);
    setManualDiscord('');
    setCheckingAccount(true);
    try {
      const query = new URLSearchParams({ emeriaUsername: emeriaUsername.trim() });
      const res = await fetch(`/api/staff?${query}`);
      const data = await res.json();
      if (res.ok) setEmeriaAccount(data);
      else setError(data.error ?? 'Impossible de vérifier le compte.');
    } catch {
      setError('Impossible de vérifier le compte.');
    } finally {
      setCheckingAccount(false);
    }
  }

  async function submitAdd() {
    if (!emeriaAccount?.minecraftPseudo || (!emeriaAccount.discordTag && !manualDiscord.trim()) || !newGrades.length || creating) return;
    setError('');
    setCreating(true);
    try {
      const res = await fetch('/api/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emeriaUsername: emeriaUsername.trim(),
          discordTag: emeriaAccount.discordTag ? undefined : manualDiscord.trim(),
          grades: newGrades,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? 'Ajout refusé.');
        return;
      }
      setAdding(false);
      setEmeriaUsername('');
      setEmeriaAccount(null);
      setNewGrades([]);
      load();
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setCreating(false);
    }
  }

  async function toggleGrade(s: Staff, role: string) {
    if (pending.current > 0) return;
    const next = s.grades.includes(role)
      ? s.grades.filter((r) => r !== role)
      : [...s.grades, role];
    if (next.length === 0) {
      setError('Un staff doit garder au moins un grade (ou retire-le du staff).');
      return;
    }
    setError('');
    const prev = s.grades;
    // Mise à jour OPTIMISTE : le bouton change instantanément, l'envoi se fait en arrière-plan.
    setStaff((list) => list.map((x) => (x.id === s.id ? { ...x, grades: next } : x)));
    pending.current++;
    setGradeSaving(true);
    try {
      const res = await fetch(`/api/staff/${s.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grades: next }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error ?? 'Modification refusée.');
        // Échec : on remet l'état d'avant.
        setStaff((list) => list.map((x) => (x.id === s.id ? { ...x, grades: prev } : x)));
      } else {
        const saved = await res.json();
        if (saved.siteUsername) {
          setStaff((rows) => rows.map((row) => row.id === s.id ? { ...row, site_username: saved.siteUsername } : row));
        }
      }
    } catch {
      setError('Impossible de contacter le serveur.');
      setStaff((list) => list.map((x) => (x.id === s.id ? { ...x, grades: prev } : x)));
    } finally {
      pending.current--;
      setGradeSaving(false);
    }
  }

  async function removeStaff(s: Staff) {
    if (!await uiConfirm(`Retirer ${s.pseudo} du staff ? Il repasse Joueur partout.`)) return;
    const res = await fetch(`/api/staff/${s.id}`, { method: 'DELETE' });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Retrait refusé.');
      return;
    }
    setStaff((rows) => rows.filter((row) => row.id !== s.id));
    setRemovedCount((count) => count + 1);
    router.replace(staffHref);
    void load();
  }

  function startEditInfo(s: Staff) {
    setEMc(s.pseudo);
    setETag(s.discord_tag);
    setESite(s.site_username ?? '');
    setEditInfo(true);
  }

  async function submitInfo(s: Staff) {
    setError('');
    if (!eMc.trim() || !eTag.trim()) {
      setError('Pseudo IG et tag Discord sont requis.');
      return;
    }
    const res = await fetch(`/api/staff/${s.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pseudo: eMc, discordTag: eTag, siteUsername: eSite }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Modification refusée.');
      return;
    }
    setEditInfo(false);
    load();
  }

  async function submitRecord(s: Staff) {
    if (!recReason.trim()) return;
    const res = await fetch(`/api/staff/${s.id}/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: recType, reason: recReason }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Ajout refusé.');
      return;
    }
    setRecReason('');
    load();
  }

  async function deleteRec(id: string) {
    const res = await fetch(`/api/staff/record/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Suppression refusée.');
    }
    load();
  }

  // On empêche aussi d'ouvrir sa propre fiche en vue détail si on n'y a pas droit.
  const selectedStaff =
    staff.find((s) => String(s.id) === selected && (canSeeOwnCard || !isMyCard(s))) ?? null;

  // ---------- Vue détail (fiche d'un staff) ----------
  if (selectedStaff) {
    const s = selectedStaff;
    const isProtectedChief = s.protected_chief || (isChief && isMyCard(s));
    const canManageCard = canRank && !isProtectedChief
      && s.grades.every((grade) => canEditCardGrade(myGrade, grade, isChief));
    const canEditOwnFounder = isOwnFounderCard(isChief, mySiteUsername, myMcPseudo, s);
    const canChangeMxGrades = myGrade === 'modo_x' && !isProtectedChief
      && s.grades.every((grade) => getGrade(grade).internal || gradeRank(grade) < gradeRank('modo_x'));
    const canManageInternal = !isProtectedChief && assignableInternal.length > 0
      && (canManageCard || !s.grades.some((grade) => grade === 'fondateur' || grade === 'cofondateur'));
    const canSeeRecords = canManageStaffRecords(myGrade) && canViewStaffRecord(myGrade, s.grades);
    const showFormation = s.grades.includes('modo_test') && canOpenPanelSection('formation', myGrade);
    return (
      <div className={showFormation ? 'staff-section staff-section-wide' : 'staff-section'}>
        <Link className="back-btn" href={staffHref}>
          ← Retour
        </Link>
        <div className={showFormation ? 'staff-detail-layout' : undefined}>
        <div className="staff-detail">
          <h2>{s.pseudo}</h2>
          {!editInfo ? (
            <div className="site-meta" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Gamepad2 size={13} /> {s.pseudo}
              </span>
              <span>·</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <MessageSquare size={13} /> {s.discord_tag}
              </span>
              <span>·</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Globe size={13} /> Compte EmeriaMC · {s.site_username ?? 'Non renseigné'}
              </span>
              {canManageCard && (
                <button
                  className="chip"
                  style={{ marginLeft: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  onClick={() => startEditInfo(s)}
                >
                  <Pencil size={12} /> Éditer les infos
                </button>
              )}
            </div>
          ) : (
            <div className="record-add" style={{ flexWrap: 'wrap' }}>
              <input placeholder="Pseudo Minecraft ou EmeriaMC" value={eMc} onChange={(e) => setEMc(e.target.value)} />
              <input placeholder="Tag Discord" value={eTag} onChange={(e) => setETag(e.target.value)} />
              <input placeholder="Compte à associer (Minecraft ou EmeriaMC)" value={eSite} onChange={(e) => setESite(e.target.value)} />
              <button type="button" className="btn-accent" onClick={() => submitInfo(s)}>Enregistrer</button>
              <button className="chip" onClick={() => setEditInfo(false)}>Annuler</button>
            </div>
          )}
          <div className="staff-grades">
            {s.grades.map((gk) => (
              <span
                className="grade-tag"
                key={gk}
                style={{ color: `#${getGrade(gk).color}` }}
              >
                <Bubble gk={gk} />
                {getGrade(gk).label}
              </span>
            ))}
          </div>

          {isProtectedChief && <p className="site-sub">Le grade Fondateur principal est protégé.</p>}
          {(canManageCard || canChangeMxGrades || canEditOwnFounder || canManageInternal) && (
            <>
              <h3 className="staff-h3">Grades (clique pour ajouter/retirer)</h3>
              {/* Vrais grades : responsables uniquement */}
              {(canManageCard || canChangeMxGrades || canEditOwnFounder) && (
                <div className="staff-grade-grid">
                  {assignableReal.filter((role) => !canEditOwnFounder || role !== 'fondateur').map((role) => {
                    const active = s.grades.includes(role);
                    const g = getGrade(role);
                    return (
                      <button
                        type="button"
                        key={role}
                        className={`chip ${active ? 'active' : ''}`}
                        style={
                          active
                            ? { backgroundColor: `#${g.color}`, borderColor: `#${g.color}` }
                            : { color: `#${g.color}`, borderColor: `#${g.color}55` }
                        }
                        disabled={gradeSaving}
                        onClick={() => toggleGrade(s, role)}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              )}
              {/* Grades internes / dispatching : admins et + (barre de séparation si on voit aussi les vrais) */}
              {canManageInternal && (
                <>
                  <div className="staff-internal-sep">
                    <span>Grades internes &amp; spécialités</span>
                  </div>
                  <div className="staff-grade-grid">
                    {assignableInternal.map((role) => {
                      const active = s.grades.includes(role);
                      const g = getGrade(role);
                      return (
                        <button
                          type="button"
                          key={role}
                          className={`chip ${active ? 'active' : ''}`}
                          style={
                            active
                              ? { backgroundColor: `#${g.color}`, borderColor: `#${g.color}` }
                              : { color: `#${g.color}`, borderColor: `#${g.color}55` }
                          }
                          disabled={gradeSaving}
                          onClick={() => toggleGrade(s, role)}
                        >
                          {g.label}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {canOpenPanelSection('suivis', myGrade) && (
            <>
              <StaffPlaytime key={`pt-${s.id}`} staffId={s.id} pseudo={s.pseudo} />
              <StaffDmdFinish key={`dmd-${s.id}`} pseudo={s.pseudo} />
            </>
          )}
          {canSeeRecords && <>
          <h3 className="staff-h3">Dossier ({s.records.length})</h3>
          <div className="record-add">
            <XoSelect value={recType} onChange={(e) => setRecType(e.target.value as never)}>
              <option value="warn">Warn</option>
              <option value="blame">Blame</option>
              <option value="note">Note</option>
            </XoSelect>
            <input
              placeholder="Motif…"
              value={recReason}
              onChange={(e) => setRecReason(e.target.value)}
            />
            <button type="button" className="btn-accent" onClick={() => submitRecord(s)}>
              Ajouter
            </button>
          </div>
          <div className="record-list">
            {s.records.length === 0 && <p className="site-sub">Aucun élément.</p>}
            {s.records.map((r) => (
              <div className={`record record-${r.type}`} key={r.id}>
                <span className="record-type">{r.type}</span>
                <span className="record-reason">{r.reason}</span>
                <span className="record-meta">
                  {r.issued_by} · {r.created_at}
                </span>
                <button
                  className="record-del"
                  title="Supprimer"
                  onClick={() => deleteRec(r.id)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          </>}

          {canManageCard && (
            <button className="remove-staff" onClick={() => removeStaff(s)}>
              Retirer du staff
            </button>
          )}
          {error && <div className="form-error">{error}</div>}
        </div>
        {showFormation && (
          <aside className="staff-formation-col">
            <FormationSection key={s.id} pseudo={s.pseudo} restricted={myLevel < getGrade('responsable').level} />
          </aside>
        )}
        </div>
      </div>
    );
  }

  if (selected) {
    return (
      <div className="staff-section">
        <Link className="back-btn" href={staffHref}>Retour aux fiches staff</Link>
        {loading ? (
          <p className="site-sub" role="status">Chargement de la fiche…</p>
        ) : (
          <p className="site-sub" role="status">{error || 'Fiche introuvable ou inaccessible.'}</p>
        )}
      </div>
    );
  }

  // ---------- Vue liste (fiches) ----------
  return (
    <div className="staff-section">
      <div className="site-head">
        <div>
          <h2>Carte Staff</h2>
          <p className="site-sub">
            {staff.length} fiche{staff.length > 1 ? 's' : ''} active{staff.length > 1 ? 's' : ''}.{' '}
            {removedCount > 0 && `${removedCount} fiche${removedCount > 1 ? 's' : ''} retirée${removedCount > 1 ? 's' : ''} conservée${removedCount > 1 ? 's' : ''} en historique. `}
            {canRank
              ? 'Clique une fiche pour le dossier, ou “+” pour ajouter.'
              : 'Clique une fiche pour ajouter des warns/blames.'}
          </p>
        </div>
        <div className="topbar-actions">
          {canRank && canOpenPanelSection('formation', myGrade) && (
            <Link className="topbar-btn" href={`${staffHref}/formations`}>Modèle &amp; Archives</Link>
          )}
          {canRank && (
            <button type="button" className="topbar-btn topbar-btn-accent" disabled={creating || checkingAccount} onClick={() => setAdding((a) => !a)}>
              {adding ? 'Fermer' : '+ Ajouter'}
            </button>
          )}
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}

      {adding && canRank && (
        <div className="add-form">
          <div className="field">
            <label htmlFor="staff-emeria-username">Pseudo Minecraft ou EmeriaMC</label>
            <div className="record-add">
              <input
                id="staff-emeria-username"
                value={emeriaUsername}
                disabled={checkingAccount || creating}
                onChange={(e) => {
                  setEmeriaUsername(e.target.value);
                  setEmeriaAccount(null);
                  setError('');
                }}
              />
              <button
                type="button"
                className="btn-accent"
                disabled={!emeriaUsername.trim() || checkingAccount || creating}
                onClick={checkEmeriaAccount}
              >
                {checkingAccount ? 'Recherche...' : 'Rechercher'}
              </button>
            </div>
          </div>
          {emeriaAccount && (
            <div className="site-meta" aria-live="polite" style={{ marginBottom: 14 }}>
              <p>{emeriaAccount.username} · Minecraft {emeriaAccount.minecraftPseudo ?? 'non lié'} · Discord {emeriaAccount.discordTag ?? 'non lié'}</p>
              {!emeriaAccount.minecraftPseudo && (
                <p>Le membre doit lier Minecraft depuis la page Compte EmeriaMC.</p>
              )}
              {!emeriaAccount.discordTag && (
                <div className="field" style={{ marginTop: 10 }}>
                  <label htmlFor="staff-manual-discord">ID ou tag Discord</label>
                  <input
                    id="staff-manual-discord"
                    placeholder="@pseudo ou identifiant numérique"
                    value={manualDiscord}
                    onChange={(e) => setManualDiscord(e.target.value)}
                    disabled={creating}
                  />
                </div>
              )}
            </div>
          )}
          <label className="field-label">Grades principaux (ordre hiérarchique)</label>
          <div className="staff-grade-grid">
            {assignableReal.map((role) => {
              const active = newGrades.includes(role);
              const g = getGrade(role);
              return (
                <button
                  type="button"
                  key={role}
                  className={`chip ${active ? 'active' : ''}`}
                  style={
                    active
                      ? { backgroundColor: `#${g.color}`, borderColor: `#${g.color}` }
                      : { color: `#${g.color}`, borderColor: `#${g.color}55` }
                  }
                  onClick={() =>
                    setNewGrades((p) =>
                      p.includes(role) ? p.filter((r) => r !== role) : [...p, role],
                    )
                  }
                >
                  {g.label}
                </button>
              );
            })}
          </div>
          {assignableInternal.length > 0 && (
            <>
              <div className="staff-internal-sep">
                <span>Grades internes &amp; spécialités</span>
              </div>
              <div className="staff-grade-grid">
                {assignableInternal.map((role) => {
                  const active = newGrades.includes(role);
                  const g = getGrade(role);
                  return (
                    <button
                      type="button"
                      key={role}
                      className={`chip ${active ? 'active' : ''}`}
                      style={
                        active
                          ? { backgroundColor: `#${g.color}`, borderColor: `#${g.color}` }
                          : { color: `#${g.color}`, borderColor: `#${g.color}55` }
                      }
                      onClick={() =>
                        setNewGrades((p) =>
                          p.includes(role) ? p.filter((r) => r !== role) : [...p, role],
                        )
                      }
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
            <button
              type="button"
              className="btn-accent"
              disabled={!emeriaAccount?.minecraftPseudo || (!emeriaAccount.discordTag && !manualDiscord.trim()) || !newGrades.length || creating}
              onClick={submitAdd}
            >
              {creating ? 'Enregistrement...' : 'Créer la fiche'}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="site-sub">Chargement…</p>
      ) : (
        <div className="list-rows">
          {[...staff]
            .filter((s) => canSeeOwnCard || !isMyCard(s))
            .sort(
              (a, b) =>
                gradeRank(displayGrade(b.grades)) - gradeRank(displayGrade(a.grades)),
            )
            .map((s) => {
              const top = displayGrade(s.grades);
              return (
                <Link className="pt-row staff-card-link" key={s.id} href={`${staffHref}/${s.id}`} prefetch={false}>
                  <span className="pt-staff">
                    <GradeBadge gk={top} />
                    <strong>{s.pseudo}</strong>
                    <span className="pt-grade">{getGrade(top).label}</span>
                    {s.is_absent && (
                      <span className="absent-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={12} /> absent
                      </span>
                    )}
                  </span>
                  <span className="pt-rowtotal" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <MessageSquare size={12} /> {s.discord_tag}
                    {s.records.length > 0 ? ` · ${s.records.length} dossier(s)` : ''} ›
                  </span>
                </Link>
              );
            })}
          {staff.length === 0 && <p className="site-sub">Aucun staff pour l’instant.</p>}
        </div>
      )}
    </div>
  );
}
