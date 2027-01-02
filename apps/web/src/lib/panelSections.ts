import { GRADES_RESPO_SPECIALISE } from '@xo/shared';

/** Registre central des sections du panel + leur niveau d'accès par défaut. */
export interface PanelSectionDef {
  id: string;
  label: string;
  icon: string;
  group: number;
}

// Les permissions des sections sont définies dans panelPermissions.ts.
export const PANEL_SECTIONS: PanelSectionDef[] = [
  // Groupe 1 : Mon espace
  { id: 'profil', label: 'Profil', icon: 'user', group: 1 },
  { id: 'liens', label: 'Dossiers', icon: 'folder', group: 1 },
  // Groupe 2 : Équipe & Modération
  { id: 'staff', label: 'Carte Staff', icon: 'users', group: 2 },
  { id: 'rp', label: 'Gestion RP', icon: 'drama', group: 2 },
  { id: 'suivis', label: 'Suivis Staff', icon: 'clipboard-list', group: 2 },
  { id: 'formation', label: 'Gestion Formation', icon: 'graduation-cap', group: 2 },
  { id: 'sanctions', label: 'Gestion Sanction(s)', icon: 'scale', group: 2 },
  // Groupe 3 : Contenu & Jeu
  { id: 'da', label: 'Studio Visuel', icon: 'palette', group: 3 },
  { id: 'parlement', label: 'Récap Assemblée', icon: 'scroll-text', group: 3 },
  { id: 'affiches', label: 'Affiches', icon: 'signpost', group: 3 },
  { id: 'skins3d', label: 'Skins 3D', icon: 'user-round', group: 3 },
  { id: 'linkemeria', label: 'Link Emeria', icon: 'link-2', group: 3 },
  { id: 'customitems', label: 'Items custom', icon: 'wrench', group: 3 },
  { id: 'commandes', label: 'Commandes', icon: 'terminal', group: 3 },
  { id: 'cmdblocks', label: 'Command blocks', icon: 'blocks', group: 3 },
  { id: 'automsg', label: 'Messages auto', icon: 'message-square', group: 3 },
  { id: 'reseaux', label: 'Gestion Réseaux', icon: 'radio', group: 3 },
  // Groupe 4 : Technique & Support
  { id: 'serveurs', label: 'Gestion Serveurs', icon: 'server', group: 4 },
  { id: 'launcher', label: 'Launcher', icon: 'rocket', group: 4 },
  { id: 'gestionbug', label: 'Gestion Bug Report', icon: 'bug', group: 4 },
  { id: 'support', label: 'Support', icon: 'life-buoy', group: 4 },
  // Groupe 5 : Pilotage
  { id: 'trafic', label: 'Statistiques', icon: 'bar-chart-3', group: 5 },
  { id: 'entree', label: "Statistiques d'entrée", icon: 'bar-chart-3', group: 5 },
  { id: 'economie', label: 'Économie', icon: 'coins', group: 5 },
  { id: 'acces', label: 'Accès', icon: 'key-round', group: 5 },
];

const SECTION_SLUGS: Record<string, string> = {
  liens: 'dossiers',
  staff: 'gestion-staff',
  rp: 'gestion-rp',
  suivis: 'suivis-staff',
  formation: 'formations',
  gestionbug: 'signalements',
  serveurs: 'serveurs',
  reseaux: 'reseaux',
  parlement: 'recap-assemblee',
  customitems: 'items-custom',
  cmdblocks: 'command-blocks',
  automsg: 'messages-automatiques',
  linkemeria: 'link-emeria',
  trafic: 'trafic',
  entree: 'statistiques-entree',
  acces: 'acces-categories',
};

function sectionSlug(id: string) {
  return SECTION_SLUGS[id] ?? id;
}

export function panelSectionHref(id: string) {
  return `/panel/${sectionSlug(id)}`;
}

export function panelSectionFromSlug(slug: string | undefined) {
  return PANEL_SECTIONS.find((section) => sectionSlug(section.id) === slug);
}

export function isStaffCardId(id: string | undefined) {
  return !!id && (/^[1-9]\d{0,18}$/.test(id) || /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id));
}

export function isPanelDetail(id: string, parts: readonly string[]) {
  if (!parts.length) return true;
  if (id === 'staff') {
    return parts.length === 1 && (parts[0] === 'formations' || parts[0] === 'suivis' || parts[0] === 'rp' || isStaffCardId(parts[0]));
  }
  if (id === 'da') {
    return parts.length === 1 && ['parlement', 'affiches', 'skins3d', 'linkemeria'].includes(parts[0]!);
  }
  if (id === 'trafic') {
    return parts.length === 1 && ['entree', 'economie'].includes(parts[0]!);
  }
  if (id !== 'serveurs' || parts[0] !== 'discord') return false;
  return parts.length === 1 ||
    (parts[0] === 'discord' && parts.length === 2 && ['roles', 'effectif', 'playlist'].includes(parts[1]!));
}

/**
 * Grades sélectionnables dans l'UI de config d'accès.
 * On coche 1 ou plusieurs grades par catégorie. Aucun coché = accès par défaut (niveau).
 */
export const ACCESS_GRADES: { key: string; label: string }[] = [
  { key: 'fondateur', label: 'Fondateur' },
  { key: 'cofondateur', label: 'Co-fondateur' },
  { key: 'responsable', label: 'Responsable' },
  ...Object.values(GRADES_RESPO_SPECIALISE).map(({ key, label }) => ({ key, label })),
  { key: 'dev', label: 'Dev' },
  { key: 'admin', label: 'Admin' },
  { key: 'supermodo', label: 'Super-Modérateur' },
  { key: 'modo_x', label: 'Modérateur X' },
  { key: 'modo', label: 'Modérateur' },
  { key: 'buildeur', label: 'Buildeur' },
  { key: 'modo_test', label: 'Modérateur Test' },
  { key: 'com', label: 'Com / Graphiste' },
  { key: 'betatesteur', label: 'Bêta-testeur' },
  { key: 'joueur', label: 'Joueur' },
];
