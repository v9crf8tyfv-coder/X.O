'use client';

import NextImage from 'next/image';
import XoSelect from '@/components/XoSelect';
import { uiAlert } from '@/lib/uiDialog';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useRef, useState, useEffect, type ReactNode } from 'react';
import { getGrade, isFounderTier, gradeLogoKey, panelLevel } from '@xo/shared';
import {
  Activity,
  BarChart3,
  Blocks,
  Bug,
  ClipboardList,
  Coins,
  Drama,
  Folder,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  LifeBuoy,
  Link2,
  LogOut,
  MessageSquare,
  Moon,
  Palette,
  Pickaxe,
  Radio,
  Rocket,
  Scale,
  ScrollText,
  Search,
  Server,
  Signpost,
  Sun,
  Terminal,
  User,
  UserRound,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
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
import { canOpenPanelSection, hasPanelAccess } from '@/lib/panelPermissions';
import { PANEL_SECTIONS, ACCESS_GRADES, panelSectionHref, panelSectionFromSlug, isPanelDetail } from '@/lib/panelSections';
import { GradeBadge } from './GradeBadge';

const SECTION_ICONS: Record<string, LucideIcon> = {
  profil: User,
  liens: Folder,
  staff: Users,
  rp: Drama,
  suivis: ClipboardList,
  formation: GraduationCap,
  sanctions: Scale,
  gestionbug: Bug,
  serveurs: Server,
  reseaux: Radio,
  da: Palette,
  parlement: ScrollText,
  affiches: Signpost,
  skins3d: UserRound,
  fond: ImageIcon,
  launcher: Rocket,
  customitems: Wrench,
  commandes: Terminal,
  cmdblocks: Blocks,
  automsg: MessageSquare,
  linkemeria: Link2,
  support: LifeBuoy,
  trafic: Activity,
  entree: BarChart3,
  economie: Coins,
  acces: KeyRound,
};

const GROUP_LABELS: Record<number, string> = {
  1: 'Mon espace',
  2: 'Équipe & Modération',
  3: 'Contenu & Jeu',
  4: 'Technique & Support',
  5: 'Pilotage',
};

function SectionIcon({ id, size = 16 }: { id: string; size?: number }) {
  const Icon = SECTION_ICONS[id] ?? LayoutGrid;
  return <Icon size={size} strokeWidth={2} aria-hidden="true" />;
}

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
    emeria_account_id?: number | null;
    emeria_username?: string | null;
    emeria_email?: string | null;
    emeria_discord_id?: string | null;
    emeria_discord_tag?: string | null;
  };
}

interface Section {
  id: string;
  label: string;
  soon?: boolean;
  group: number;
}

export default function PanelClient({
  account,
  initialAccess,
  panelGrade,
  children,
}: Props & { initialAccess: Record<string, string[]>; panelGrade: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [, , sectionSlug, ...details] = pathname.split('/').filter((part, i) => part || i === 0);
  const detail = details[0];
  const activeSection = panelSectionFromSlug(sectionSlug);
  const [avatar, setAvatar] = useState(account.avatar_url);
  const [access, setAccess] = useState(initialAccess);
  useEffect(() => setAccess(initialAccess), [initialAccess]);
  useEffect(() => setAvatar(account.avatar_url), [account.avatar_url]);

  useEffect(() => {
    function refreshVisible() {
      if (document.visibilityState === 'visible') router.refresh();
    }
    const timer = window.setInterval(refreshVisible, 60_000);
    document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, [router]);
  // Mode simulation (fondateurs chefs uniquement : Xtazzking + Orionyx84)
  const [simGrade, setSimGrade] = useState<string | null>(null);
  const simulating = simGrade !== null && isFounderTier(account.site_grade);
  const effGradeKey = simulating ? simGrade! : panelGrade;
  const effGrades = simulating ? [simGrade!] : (account.site_grades || []);

  const level = panelLevel(effGradeKey);

  // Sections regroupées dans la sidebar :
  // - Formations & Suivis Staff vivent dans Carte Staff
  // - Récap Assemblée, Affiches, Skins 3D & Link Emeria vivent dans Studio Visuel (da)
  // - Statistiques d'entrée & Économie vivent dans Statistiques (trafic)
  const SIDEBAR_SUBSECTIONS = new Set([
    'formation', 'suivis',
    'parlement', 'affiches', 'skins3d', 'linkemeria',
    'entree', 'economie',
  ]);
  const sections: Section[] = PANEL_SECTIONS.filter((section) => !SIDEBAR_SUBSECTIONS.has(section.id) && (
    canOpenPanelSection(section.id, effGradeKey, access)
    || (hasPanelAccess(effGradeKey) && section.id === 'rp' && effGrades.includes('opresp_rp'))
  ));
  const current = activeSection && (
    canOpenPanelSection(activeSection.id, effGradeKey, access)
    || (hasPanelAccess(effGradeKey) && activeSection.id === 'rp' && effGrades.includes('opresp_rp'))
  ) ? activeSection : undefined;
  const missingRoute = !activeSection || !isPanelDetail(activeSection.id, details);
  const [navQuery, setNavQuery] = useState('');
  const navQ = navQuery.trim().toLowerCase();
  const navSections = navQ
    ? sections.filter((s) => s.label.toLowerCase().includes(navQ))
    : sections;

  // Thème clair / sombre (sombre par défaut selon la DA EmeriaMC)
  const [isDark, setIsDark] = useState(true);
  useEffect(() => {
    try {
      const saved = localStorage.getItem('xo_theme');
      const theme = saved === 'light' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', theme);
      setIsDark(theme === 'dark');
    } catch {
      /* ignore */
    }
  }, []);

  function toggleTheme() {
    const next = isDark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('xo_theme', next);
    } catch {
      /* ignore */
    }
    setIsDark(next === 'dark');
  }

  async function handleLogout() {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (response.ok) router.replace('/');
    else void uiAlert('Impossible de se déconnecter.');
  }

  const userInitial = account.username.charAt(0).toUpperCase();
  const mainGradeLabel =
    account.site_grade === 'joueur' ? 'Joueur' : getGrade(account.site_grade).label;

  return (
    <div className="panel">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <NextImage unoptimized className="brand-mark" src="/emeria/logo.png" width={34} height={34} alt="" />
          <div className="brand-text">
            <span className="brand-title">X.O Panel</span>
            <span className="brand-sub">EmeriaMC Staff</span>
          </div>
        </div>

        <div className="sidebar-search-wrap">
          <Search size={13} className="sidebar-search-icon" aria-hidden="true" />
          <input
            className="nav-search"
            type="search"
            placeholder="Rechercher une section…"
            value={navQuery}
            onChange={(e) => setNavQuery(e.target.value)}
            aria-label="Rechercher une section"
          />
        </div>

        <nav className="sidebar-nav">
          {navSections.length === 0 && (
            <p style={{ padding: '6px 10px', opacity: 0.6, fontSize: 12.5 }}>
              Aucune section trouvée.
            </p>
          )}
          {navSections.map((s, i) => {
            const showGroup = !navQ && (i === 0 || navSections[i - 1]!.group !== s.group);
            return (
              <div key={s.id} style={{ display: 'contents' }}>
                {showGroup && (
                  <div className="sidebar-group-label">
                    {GROUP_LABELS[s.group] ?? `Groupe ${s.group}`}
                  </div>
                )}
                <Link
                  href={panelSectionHref(s.id)}
                  prefetch={false}
                  className={`nav-item ${current?.id === s.id ? 'active' : ''}`}
                  aria-current={current?.id === s.id ? 'page' : undefined}
                >
                  <span className="nav-icon">
                    <SectionIcon id={s.id} size={15} />
                  </span>
                  <span>{s.label}</span>
                </Link>
              </div>
            );
          })}
        </nav>

        <div className="mobile-nav">
          <XoSelect
            value={current?.id ?? ''}
            onChange={(e) => router.push(panelSectionHref(e.target.value))}
            aria-label="Choisir une section"
          >
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </XoSelect>
        </div>

        <div className="sidebar-user">
          <div className="sidebar-user-avatar">
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt={account.username} />
            ) : (
              <span>{userInitial}</span>
            )}
          </div>
          <div className="sidebar-user-info">
            <span className="sidebar-user-name">{account.username}</span>
            <span className="sidebar-user-grade">
              <GradeBadge gk={account.site_grade} />
              <span>{mainGradeLabel}</span>
            </span>
          </div>
          <button
            type="button"
            className="logout-icon-btn"
            onClick={handleLogout}
            title="Déconnexion"
            aria-label="Déconnexion"
          >
            <LogOut size={15} />
          </button>
        </div>
      </aside>

      {/* Workspace : Topbar + Contenu */}
      <div className="panel-workspace">
        <header className="panel-topbar">
          <div className="topbar-title">
            <span className="topbar-title-icon">
              <SectionIcon id={activeSection?.id ?? ''} size={17} />
            </span>
            <span>{activeSection?.label ?? 'X.O Panel'}</span>
          </div>

          <div className="topbar-actions">
            {isFounderTier(account.site_grade) && (
              <XoSelect
                className={`sim-select ${simulating ? 'is-simulating' : ''}`}
                value={simGrade ?? ''}
                onChange={(e) => setSimGrade(e.target.value || null)}
                title="Mode simulation : prévisualiser les accès du panel comme le grade choisi."
                aria-label="Mode simulation du grade"
              >
                <option value="">Simulation : mon grade</option>
                {ACCESS_GRADES.map((g) => (
                  <option key={g.key} value={g.key}>
                    Voir comme : {g.label}
                  </option>
                ))}
              </XoSelect>
            )}

            {account.site_grade !== 'joueur' && (
              <a
                href="https://emeria-site.com"
                target="_blank"
                rel="noopener noreferrer"
                className="topbar-btn topbar-btn-accent"
                title="Aller sur le site EmeriaMC"
              >
                <Globe size={14} />
                <span>Site</span>
              </a>
            )}

            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              title="Thème clair / sombre"
              aria-label="Changer de thème"
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>

        <main className="panel-main">
          {missingRoute ? children : !current ? (
            <div className="soon-card">
              <h2>Section indisponible</h2>
              <p>Ton grade actuel ne donne pas accès à cette section.</p>
              <Link className="btn-launch" href={panelSectionHref('profil')}>Voir mon profil</Link>
            </div>
          ) : current.id === 'profil' ? (
            <ProfileCard account={{ ...account, avatar_url: avatar }} onAvatarSaved={setAvatar} />
          ) : current.id === 'liens' ? (
            <LiensSection myGrade={effGradeKey} />
          ) : current.id === 'trafic' || current.id === 'entree' || current.id === 'economie' ? (
            (() => {
              const statTab =
                current.id === 'entree' || detail === 'entree' ? 'entree'
                : current.id === 'economie' || detail === 'economie' ? 'economie'
                : 'trafic';
              const tabs = [
                { id: 'trafic', label: 'Trafic du site', href: panelSectionHref('trafic') },
                { id: 'entree', label: "Statistiques d'entrée", href: `${panelSectionHref('trafic')}/entree` },
                { id: 'economie', label: 'Économie', href: `${panelSectionHref('trafic')}/economie` },
              ].filter((t) => canOpenPanelSection(t.id, effGradeKey, access));
              return (
                <div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 18, borderBottom: '1px solid var(--border)', paddingBottom: 12 }}>
                    {tabs.map((t) => (
                      <Link
                        key={t.id}
                        href={t.href}
                        className={`topbar-btn ${statTab === t.id ? 'topbar-btn-accent' : ''}`}
                      >
                        {t.label}
                      </Link>
                    ))}
                  </div>
                  {statTab === 'entree' ? (
                    <EntryStatsSection />
                  ) : statTab === 'economie' ? (
                    <EconomieSection />
                  ) : (
                    <VisitsSection />
                  )}
                </div>
              );
            })()
          ) : current.id === 'da' || current.id === 'parlement' || current.id === 'affiches' || current.id === 'skins3d' || current.id === 'linkemeria' ? (
            (() => {
              const studioTab =
                current.id === 'parlement' || detail === 'parlement' ? 'parlement'
                : current.id === 'affiches' || detail === 'affiches' ? 'affiches'
                : current.id === 'skins3d' || detail === 'skins3d' ? 'skins3d'
                : current.id === 'linkemeria' || detail === 'linkemeria' ? 'linkemeria'
                : 'da';
              const tabs = [
                { id: 'da', label: 'Direction Artistique', href: panelSectionHref('da') },
                { id: 'parlement', label: 'Récap Assemblée', href: `${panelSectionHref('da')}/parlement` },
                { id: 'affiches', label: 'Affiches', href: `${panelSectionHref('da')}/affiches` },
                { id: 'skins3d', label: 'Skins 3D', href: `${panelSectionHref('da')}/skins3d` },
                { id: 'linkemeria', label: 'Link Emeria', href: `${panelSectionHref('da')}/linkemeria` },
              ].filter((t) => canOpenPanelSection(t.id, effGradeKey, access));
              return (
                <div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 18, borderBottom: '1px solid var(--border)', paddingBottom: 12 }}>
                    {tabs.map((t) => (
                      <Link
                        key={t.id}
                        href={t.href}
                        className={`topbar-btn ${studioTab === t.id ? 'topbar-btn-accent' : ''}`}
                      >
                        {t.label}
                      </Link>
                    ))}
                  </div>
                  {studioTab === 'parlement' ? (
                    <RecapParlementSection />
                  ) : studioTab === 'affiches' ? (
                    <AffichesSection />
                  ) : studioTab === 'skins3d' ? (
                    <Skins3DSection />
                  ) : studioTab === 'linkemeria' ? (
                    <LinkEmeriaSection />
                  ) : (
                    <DaSection />
                  )}
                </div>
              );
            })()
          ) : current.id === 'launcher' ? (
            <LauncherSection />
          ) : current.id === 'support' ? (
            <SupportStaffSection />
          ) : current.id === 'automsg' ? (
            <AutoMessagesSection myGrade={effGradeKey} />
          ) : current.id === 'acces' ? (
            <AccessSection initial={access} onSaved={setAccess} />
          ) : current.id === 'staff' && detail === 'rp' ? (
            <RpSection />
          ) : current.id === 'staff' && detail === 'formations' ? (
            <div className="staff-section">
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
                <Link className="topbar-btn" href={panelSectionHref('staff')}>Fiches Staff</Link>
                <Link className="topbar-btn topbar-btn-accent" href={`${panelSectionHref('staff')}/formations`}>Modèle &amp; Archives</Link>
              </div>
              <FormationSection restricted={getGrade(effGradeKey).level < getGrade('responsable').level} />
            </div>
          ) : current.id === 'staff' && detail === 'suivis' ? (
            <div className="staff-section">
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
                <Link className="topbar-btn" href={panelSectionHref('staff')}>Fiches Staff</Link>
                <Link className="topbar-btn topbar-btn-accent" href={`${panelSectionHref('staff')}/suivis`}>Suivis Staff</Link>
              </div>
              <SuivisSection simGrade={simulating ? simGrade : null} />
            </div>
          ) : current.id === 'staff' ? (
            <StaffSection
              myGrade={effGradeKey}
              selected={detail ?? null}
              isChief={!simulating && account.is_founder_chief}
              mySiteUsername={account.emeria_username ?? account.username}
              myMcPseudo={account.minecraft_pseudo}
            />
          ) : current.id === 'rp' ? (
            <RpSection />
          ) : current.id === 'serveurs' ? (
            <ServeursSection discord={detail === 'discord'} sub={details[1]} />
          ) : current.id === 'cmdblocks' ? (
            <CmdBlocksSection />
          ) : current.id === 'suivis' ? (
            <SuivisSection simGrade={simulating ? simGrade : null} />
          ) : current.id === 'sanctions' ? (
            <SanctionsSection />
          ) : current.id === 'customitems' ? (
            <CustomItemsSection />
          ) : current.id === 'commandes' ? (
            <CommandsSection />
          ) : current.id === 'gestionbug' ? (
            <GestionBugSection />
          ) : (
            <div className="soon-card">
              <div className="soon-icon">
                <SectionIcon id={current.id} size={26} />
              </div>
              <h2>{current.label}</h2>
              <p>Cette section arrive bientôt.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function ProfileCard({ account, onAvatarSaved }: Props & { onAvatarSaved: (avatar: string) => void }) {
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
      if (res.ok) onAvatarSaved(dataUrl);
      else void uiAlert((await res.json().catch(() => ({}))).error ?? 'Échec de l’envoi.');
    } catch {
      void uiAlert('Impossible d’envoyer la photo.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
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
          <span>{uploading ? '...' : initial}</span>
        )}
      </button>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      <div className="profile-info">
        <div className="profile-name">
          <span>{account.username}</span>
          {[
            'fondateur',
            'cofondateur',
            'responsable',
            'dev',
            'admin',
            'supermodo',
          ].includes(account.site_grade) && <GradeLogo grade={account.site_grade} />}
        </div>
        {account.minecraft_pseudo && (
          <div className="profile-mc">
            <Pickaxe size={14} />
            <span>{account.minecraft_pseudo}</span>
          </div>
        )}
        {account.emeria_email && (
          <div className="profile-mc">
            <User size={14} />
            <span>{account.emeria_email}</span>
          </div>
        )}
        {account.emeria_discord_tag && (
          <div className="profile-mc">
            <MessageSquare size={14} />
            <span>@{account.emeria_discord_tag}</span>
          </div>
        )}
        <div className="profile-grade">
          {(account.site_grades.length ? account.site_grades : ['joueur']).map((gk) => {
            const gg = getGrade(gk);
            const label = gk === 'joueur' ? 'Joueur' : gg.label;
            return (
              <span className="grade-tag" key={gk}>
                <GradeBadge gk={gk} />
                <span>{label}</span>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
