import { GRADES, getGrade } from '@xo/shared';

/**
 * Contenu des Dossiers du panel, ENTIÈREMENT géré par le code (aucun ajout manuel).
 * Chaque grade est une case de premier niveau. Dedans : des dossiers, et dans les
 * dossiers des fiches (feuilles A4). L'utilisateur dicte le texte, on le met ici.
 */

export interface FicheSection {
  heading?: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface Fiche {
  num: number;
  title: string;
  subtitle?: string;
  sections?: FicheSection[]; // vide = contenu à venir
}

export interface Folder {
  id: string;
  name: string;
  folders?: Folder[];
  fiches?: Fiche[];
}

/**
 * Visibilité d'une case de grade.
 * Par défaut un grade voit sa case et toutes celles en dessous (vrai niveau).
 * Override ici le niveau minimum pour voir une case précise.
 */
export const VIEW_OVERRIDES: Record<string, number> = {
  // Dossier Dev : réservé aux Fondateurs et Co-fondateurs (les devs ne le voient pas).
  dev: GRADES.cofondateur.level,
};

/** Niveau minimum requis pour voir la case d'un grade. */
export function viewLevelFor(gradeKey: string): number {
  return VIEW_OVERRIDES[gradeKey] ?? getGrade(gradeKey).level;
}

/** Les 14 formations Super-Modérateur (titres posés, contenu à remplir ensuite). */
const FORMATIONS_SM: Fiche[] = [
  { num: 1, title: 'Explication de son rôle' },
  { num: 2, title: 'Rank et derank' },
  { num: 3, title: 'Utilitaires et outils à disposition' },
  { num: 4, title: 'Gestion et autorité staff' },
  { num: 5, title: 'Gestion staff et organisation' },
  { num: 6, title: 'Tag en jeu' },
  { num: 7, title: 'Ezone en jeu' },
  { num: 8, title: 'Signbaton' },
  { num: 9, title: 'Servbank et event bank' },
  { num: 10, title: 'Nation' },
  { num: 11, title: 'World Edit' },
  { num: 12, title: 'Assemblée' },
  { num: 13, title: 'Item perso' },
  { num: 14, title: 'Prise d\u2019initiative, questionnaires et Google Docs' },
];

/** Arborescence par grade. Une entrée par grade qui a du contenu. */
export const CATEGORY_FOLDERS: Record<string, Folder[]> = {
  supermodo: [{ id: 'formations', name: 'Formations', fiches: FORMATIONS_SM }],
};
