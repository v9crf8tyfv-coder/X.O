import { ALL_GRADES, getGrade, gradeRank, isFounderTier } from '@xo/shared';
import { PANEL_SECTIONS } from './panelSections';

const BLOCKED = new Set(['joueur', 'betatesteur', 'modo_test', 'com', 'buildeur', 'modo']);
const SM_SECTIONS = new Set([
  'profil', 'staff', 'suivis', 'formation', 'sanctions', 'da', 'parlement',
  'affiches', 'customitems', 'commandes', 'automsg', 'linkemeria', 'rp', 'skins3d',
]);
const ADMIN_SECTIONS = new Set(['liens', 'gestionbug']);
const RESP_SECTIONS = new Set(['serveurs', 'reseaux', 'cmdblocks', 'support', 'trafic', 'entree', 'economie']);

export function hasPanelAccess(grade: string) {
  return !BLOCKED.has(grade) && getGrade(grade).level > 0;
}

/** Le grade d’affichage et le profil d’accès peuvent différer quand plusieurs grades coexistent. */
export function panelRoleFor(primary: string, grades: string[]) {
  const keys = [...new Set([primary, ...grades])].filter(hasPanelAccess);
  const priority = (key: string) => {
    if (key === 'dev') return 1;
    if (key === 'modo_x') return 2;
    return getGrade(key).level;
  };
  return keys.sort((a, b) => priority(b) - priority(a))[0] ?? 'joueur';
}

export function canOpenPanelSection(id: string, grade: string, access: Record<string, string[]> = {}) {
  if (!hasPanelAccess(grade)) return false;
  if (isFounderTier(grade)) return PANEL_SECTIONS.some((section) => section.id === id);
  if (id === 'profil') return true;
  if (id === 'acces') return false;
  // Permissions personnalisées configurées par les Fondateurs / Co-fondateurs dans « Accès »
  const custom = access[id];
  if (Array.isArray(custom) && custom.length > 0) {
    if (custom.includes(grade)) return true;
    // Héritage hiérarchique : Super-Modérateur, Admin et Responsable héritent
    // automatiquement des accès accordés aux grades en dessous d'eux (hors spécialité Dev).
    const viewerLevel = getGrade(grade).level;
    if (grade !== 'dev' && grade !== 'modo_x' && viewerLevel >= getGrade('supermodo').level) {
      return custom.some((g) => g !== 'dev' && getGrade(g).level < viewerLevel);
    }
    return false;
  }
  if (grade === 'modo_x') return ['staff', 'formation', 'sanctions'].includes(id);
  if (grade === 'dev') return ['da', 'gestionbug'].includes(id);
  const level = getGrade(grade).level;
  return (level >= getGrade('supermodo').level && SM_SECTIONS.has(id))
    || (level >= getGrade('admin').level && ADMIN_SECTIONS.has(id))
    || (level >= getGrade('responsable').level && RESP_SECTIONS.has(id));
}

export function canViewDossier(viewer: string, target: string) {
  if (isFounderTier(viewer)) return true;
  if (getGrade(viewer).level < getGrade('admin').level || viewer === 'dev') return false;
  if (isFounderTier(target)) return false;
  const isResp = viewer === 'responsable' || viewer.startsWith('resp_');
  if (isResp) {
    return target === 'responsable' || gradeRank(target) <= gradeRank('responsable');
  }
  if (target === 'responsable' || target.startsWith('resp_')) return false;
  return gradeRank(target) <= gradeRank('admin');
}

export function canEditCardGrade(actor: string, grade: string, chief: boolean) {
  if (!Object.hasOwn(ALL_GRADES, grade)) return false;
  if (getGrade(grade).internal) return getGrade(actor).level >= getGrade('admin').level && actor !== 'dev';
  if (actor === 'modo_x') return gradeRank(grade) > gradeRank('joueur') && gradeRank(grade) < gradeRank(actor);
  if (getGrade(actor).level < getGrade('responsable').level) return false;
  if (grade === 'fondateur') return actor === 'fondateur' && chief;
  if (grade === 'cofondateur') return actor === 'fondateur';
  if (!isFounderTier(actor) && (grade === 'responsable' || grade.startsWith('resp_'))) return false;
  return gradeRank(grade) > gradeRank('joueur') && gradeRank(grade) < gradeRank(actor);
}

export function canManageStaffRecords(grade: string) {
  return grade === 'modo_x' || (getGrade(grade).level >= getGrade('admin').level && grade !== 'dev');
}


export function canViewStaffRecord(viewer: string, grades: string[]) {
  if (viewer === 'modo_x') {
    return grades.every((grade) => getGrade(grade).internal || gradeRank(grade) < gradeRank(viewer));
  }
  return grades.filter((grade) => !getGrade(grade).internal).every((grade) => canViewDossier(viewer, grade));
}
