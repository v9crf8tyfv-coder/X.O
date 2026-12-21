'use client';

import { useRef, useState, useEffect } from 'react';
import { getGrade, isFounderTier, gradeLogoKey, panelLevel } from '@xo/shared';

/** Charge une image, la recadre en carré `size`px, renvoie un data URL JPEG */
async function resizeImage(file: File, size: number): Promise<string> {
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = URL.createObjectURL(file);
  });
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const scale = Math.max(size / img.width, size / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
  return canvas.toDataURL('image/jpeg', 0.82);
}
import SiteSection from './SiteSection';
import LauncherSection from './LauncherSection';
import SupportStaffSection from './SupportStaffSection';
import VisitsSection from './VisitsSection';
import AutoMessagesSection from './AutoMessagesSection';
import StaffSection from './StaffSection';
import RpSection from './RpSection';
import DispatchSection from './DispatchSection';
import ServeursSection from './ServeursSection';
import LiensSection from './LiensSection';
import SuivisSection from './SuivisSection';
import SanctionsSection from './SanctionsSection';
import BackgroundSection from './BackgroundSection';
import EntryStatsSection from './EntryStatsSection';
import EconomieSection from './EconomieSection';
import Skins3DSection from './Skins3DSection';
import DaSection from './DaSection';
import RecapParlementSection from './RecapParlementSection';
import AffichesSection from './AffichesSection';
import LinkEmeriaSection from './LinkEmeriaSection';
import CustomItemsSection from './CustomItemsSection';
import CmdBlocksSection from './CmdBlocksSection';
import CommandsSection from './CommandsSection';
import GestionBugSection from './GestionBugSection';
import FormationSection from './FormationSection';
import AccessSection from './AccessSection';
import { PANEL_SECTIONS, ACCESS_GRADES } from '@/lib/panelSections';
import { GradeBadge } from './GradeBadge';

/** Logo du grade (bouclier). Se cache si l'image n'existe pas encore. */
function GradeLogo({ grade }: { grade: string }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="grade-logo"
      src={`/logos/${gradeLogoKey(grade)}.png`}
      alt=""
      onError={() => setOk(false)}
    />
  );
}

interface Props {
  account: {
    username: string;
    site_grade: string;
    site_grades: string[];
    is_founder_chief: boolean;
    minecraft_pseudo: string | null;
    avatar_url: string | null;
  };
}

interface Section {
  id: string;
  label: string;
  icon: string;
  soon?: boolean;
  group: number;
}

export default function PanelClient({ account }: Props) {
  // ----- Mode simulation (fondateurs chefs uniquement : Xtazzking + Orionyx84) -----
  // Permet de prévisualiser la sidebar/les accès du panel « comme » un grade donné, sans
  // créer de compte de test. N'affecte QUE l'affichage (filtrage des sections) ; les données
  // dans les sections restent celles du compte réel.
  const [simGrade, setSimGrade] = useState<string | null>(null);
  const simulating = simGrade !== null && account.is_founder_chief;
  const effGradeKey = simulating ? simGrade! : account.site_grade;
  const effGrades = simulating ? [simGrade!] : (account.site_grades || []);

  const grade = getGrade(effGradeKey);
  const founder = isFounderTier(effGradeKey);
  // Accès panel : le Super-Modo a les mêmes accès qu'un Admin (panelLevel). Les cartes staff
  // (section founderOnly) restent exclues. La surveillance/IG garde le level réel ailleurs.
  const level = panelLevel(effGradeKey);

  // Config d'accès par catégorie (définie par les Fondateurs dans la section « Accès »).
  const [access, setAccess] = useState<Record<string, string[]>>({});
  useEffect(() => {
    fetch('/api/panel-access')
      .then((r) => (r.ok ? r.json() : { access: {} }))
      .then((d) => setAccess(d.access || {}))
      .catch(() => {});
  }, []);

  // Sections visibles = registre filtré par la config d'accès.
  // Si des grades précis sont cochés pour une section : seuls ces grades y accèdent.
  // Sinon : accès par défaut (niveau du grade). Les fondateurs voient tout.
  const mine = [effGradeKey, ...effGrades];
  const isSupermodo = effGradeKey === 'supermodo';
  const sections: Section[] = PANEL_SECTIONS.filter((s) => {
    if (s.founderOnly) return founder; // ex : la config d'accès elle-même
    // Super-Modo = Admin sur le panel : pour la config d'accès, il compte comme un admin
    // (sauf sections strictes = cartes staff + bug report, où il reste à son niveau réel).
    const mineEff = isSupermodo && !s.strictLevel ? [...mine, 'admin'] : mine;
    const allowed = access[s.id];
    if (Array.isArray(allowed) && allowed.length > 0) {
      if (founder || mineEff.some((g) => allowed.includes(g))) return true;
      return Boolean(s.extraGrade && effGrades.includes(s.extraGrade));
    }
    // Cartes staff / bug report (strictLevel) : niveau RÉEL, le Super-Modo n'est pas remonté à Admin ici.
    const effLevel = s.strictLevel ? grade.level : level;
    if (effLevel >= s.defaultLevel) return true;
    return Boolean(s.extraGrade && effGrades.includes(s.extraGrade));
  }).map((s) => ({ id: s.id, label: s.label, icon: s.icon, soon: s.soon, group: s.group }));

  const [active, setActive] = useState('profil');
  const current = sections.find((s) => s.id === active) ?? sections[0];

  // Recherche dans la barre latérale : filtre les sections (salons) accessibles par leur nom.
  const [navQuery, setNavQuery] = useState('');
  const navQ = navQuery.trim().toLowerCase();
  const navSections = navQ ? sections.filter((s) => s.label.toLowerCase().includes(navQ)) : sections;

  // Mémorise la section ouverte → on y revient après un rafraîchissement de la page.
  useEffect(() => {
    try { const s = localStorage.getItem('xo_panel_section'); if (s) setActive(s); } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem('xo_panel_section', active); } catch { /* ignore */ }
  }, [active]);

  // Thème clair / sombre (choix manuel mémorisé ; sinon suit l'OS).
  const [isDark, setIsDark] = useState(true);
  useEffect(() => {
    try {
      const saved = localStorage.getItem('xo_theme');
      if (saved === 'light' || saved === 'dark') {
        document.documentElement.setAttribute('data-theme', saved);
        setIsDark(saved === 'dark');
      } else {
        setIsDark(window.matchMedia('(prefers-color-scheme: dark)').matches);
      }
    } catch { /* ignore */ }
  }, []);
  function toggleTheme() {
    const next = isDark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('xo_theme', next); } catch { /* ignore */ }
    setIsDark(next === 'dark');
  }

  return (
    <div className="panel">
      {/* Boutons fixes en haut à droite : Simulation (fonda chefs) + Rafraîchir (tous) + Site (sauf joueur) */}
      <div className="top-actions" style={{ position: 'fixed', top: 14, right: 16, zIndex: 60, display: 'flex', gap: 8 }}>
        {account.is_founder_chief && (
          <select
            value={simGrade ?? ''}
            onChange={(e) => setSimGrade(e.target.value || null)}
            title="Mode simulation : afficher le panel comme le ferait le grade choisi (aperçu des accès ; les données restent les tiennes)."
            aria-label="Mode simulation du grade"
            style={{
              padding: '9px 12px', borderRadius: 10, cursor: 'pointer', fontSize: 14, fontWeight: 700,
              maxWidth: 230,
              border: simulating ? '1px solid #f0a81f' : '1px solid rgba(255,255,255,.16)',
              background: simulating ? 'rgba(240,168,31,.18)' : 'rgba(255,255,255,.08)',
              color: simulating ? '#f2b84d' : 'var(--txt, #e7e7ea)',
              backdropFilter: 'blur(6px)',
            }}
          >
            <option value="">Simulation : mon grade</option>
            {ACCESS_GRADES.map((g) => (
              <option key={g.key} value={g.key}>Voir comme : {g.label}</option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={() => window.location.reload()}
          title="Rafraîchir la page"
          aria-label="Rafraîchir"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer',
            padding: '9px 16px', borderRadius: 10, border: '1px solid rgba(255,255,255,.16)',
            background: 'rgba(255,255,255,.08)', color: 'var(--txt, #e7e7ea)', fontWeight: 700, fontSize: 14,
            backdropFilter: 'blur(6px)',
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M23 4v6h-6M1 20v-6h6" /><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" /></svg>
          Rafraîchir
        </button>
        {account.site_grade !== 'joueur' && (
          <a
            href="https://emeria-site.com"
            target="_blank"
            rel="noopener noreferrer"
            title="Aller sur le site EmeriaMC"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '9px 16px', borderRadius: 10, textDecoration: 'none',
              background: '#7c5cff', color: '#fff', fontWeight: 700, fontSize: 14,
              boxShadow: '0 4px 14px rgba(124,92,255,.35)',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>
            Site
          </a>
        )}
      </div>
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark" aria-hidden="true">XO</span>
          <span>X.O</span>
          <button className="theme-toggle" type="button" onClick={toggleTheme} title="Thème clair / sombre" aria-label="Changer de thème">
            {isDark ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
            )}
          </button>
        </div>
        <input
          className="nav-search"
          type="search"
          placeholder="Rechercher un salon…"
          value={navQuery}
          onChange={(e) => setNavQuery(e.target.value)}
          aria-label="Rechercher une section"
          style={{ margin: '0 8px 8px', padding: '7px 10px', borderRadius: 8, border: '1px solid rgba(128,128,128,0.35)', background: 'transparent', color: 'inherit', fontSize: 13, width: 'calc(100% - 16px)', boxSizing: 'border-box' }}
        />
        <nav className="sidebar-nav">
          {navSections.length === 0 && (
            <p style={{ padding: '4px 12px', opacity: 0.6, fontSize: 13 }}>Aucun salon trouvé.</p>
          )}
          {navSections.map((s, i) => (
            <div key={s.id} style={{ display: 'contents' }}>
              {i > 0 && navSections[i - 1]!.group !== s.group && <div className="nav-sep" aria-hidden="true" />}
              <button
                className={`nav-item ${active === s.id ? 'active' : ''}`}
                onClick={() => setActive(s.id)}
              >
                {s.icon && <span className="nav-icon">{s.icon}</span>}
                <span>{s.label}</span>
              </button>
            </div>
          ))}
        </nav>
        <select
          className="mobile-nav"
          value={active}
          onChange={(e) => setActive(e.target.value)}
          aria-label="Choisir une section"
        >
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <button
          className="logout"
          onClick={async () => {
            await fetch('/api/auth/logout', { method: 'POST' });
            window.location.href = '/';
          }}
        >
          Déconnexion
        </button>
      </aside>

      {/* Contenu */}
      <main className="panel-main">
        {current.id === 'profil' ? (
          <ProfileCard account={account} />
        ) : current.id === 'liens' ? (
          <LiensSection myGrade={account.site_grade} />
        ) : current.id === 'site' ? (
          <SiteSection myGrade={account.site_grade} isChief={account.is_founder_chief} />
        ) : current.id === 'fond' ? (
          <BackgroundSection />
        ) : current.id === 'entree' ? (
          <EntryStatsSection />
        ) : current.id === 'economie' ? (
          <EconomieSection />
        ) : current.id === 'skins3d' ? (
          <Skins3DSection />
        ) : current.id === 'da' ? (
          <DaSection />
        ) : current.id === 'parlement' ? (
          <RecapParlementSection />
        ) : current.id === 'launcher' ? (
          <LauncherSection />
        ) : current.id === 'support' ? (
          <SupportStaffSection />
        ) : current.id === 'trafic' ? (
          <VisitsSection />
        ) : current.id === 'automsg' ? (
          <AutoMessagesSection myGrade={account.site_grade} />
        ) : current.id === 'acces' ? (
          <AccessSection initial={access} />
        ) : current.id === 'staff' ? (
          <StaffSection
            myGrade={account.site_grade}
            mySiteUsername={account.username}
            myMcPseudo={account.minecraft_pseudo}
          />
        ) : current.id === 'rp' ? (
          <RpSection />
        ) : current.id === 'dispatch' ? (
          <DispatchSection myGrades={account.site_grades ?? []} isAdmin={level >= getGrade('admin').level} />
        ) : current.id === 'serveurs' ? (
          <ServeursSection />
        ) : current.id === 'cmdblocks' ? (
          <CmdBlocksSection />
        ) : current.id === 'suivis' ? (
          <SuivisSection simGrade={simulating ? simGrade : null} />
        ) : current.id === 'sanctions' ? (
          <SanctionsSection />
        ) : current.id === 'affiches' ? (
          <AffichesSection />
        ) : current.id === 'linkemeria' ? (
          <LinkEmeriaSection />
        ) : current.id === 'customitems' ? (
          <CustomItemsSection />
        ) : current.id === 'formation' ? (
          <FormationSection />
        ) : current.id === 'commandes' ? (
          <CommandsSection />
        ) : current.id === 'gestionbug' ? (
          <GestionBugSection />
        ) : (
          <div className="soon-card">
            <div className="soon-emoji">{current.icon}</div>
            <h2>{current.label}</h2>
            <p>Cette section arrive bientôt.</p>
          </div>
        )}
      </main>
    </div>
  );
}

function ProfileCard({ account }: Props) {
  const initial = account.username.charAt(0).toUpperCase();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await resizeImage(file, 256);
      const res = await fetch('/api/profile/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      if (res.ok) window.location.reload();
      else alert((await res.json().catch(() => ({}))).error ?? 'Échec de l’envoi.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="profile-card">
      <button
        type="button"
        className="profile-avatar avatar-edit"
        onClick={() => fileRef.current?.click()}
        title="Changer la photo"
      >
        {account.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={account.avatar_url} alt={account.username} />
        ) : (
          <span>{uploading ? '…' : initial}</span>
        )}
      </button>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      <div className="profile-info">
        <div className="profile-name">
          {account.username}
          {['fondateur', 'cofondateur', 'responsable', 'dev', 'admin', 'supermodo'].includes(account.site_grade) && (
            <GradeLogo grade={account.site_grade} />
          )}
        </div>
        {account.minecraft_pseudo && (
          <div className="profile-mc">⛏️ {account.minecraft_pseudo}</div>
        )}
        <div className="profile-grade">
          {(account.site_grades.length ? account.site_grades : ['joueur']).map((gk) => {
            const gg = getGrade(gk);
            const label = gk === 'joueur' ? 'Joueur' : gg.label;
            return (
              <span className="grade-tag" key={gk}>
                <GradeBadge gk={gk} />
                {label}
              </span>
            );
          })}
          {account.is_founder_chief && (
            <span className="chief-dot" title="Fondateur principal" />
          )}
        </div>
      </div>
    </div>
  );
}
