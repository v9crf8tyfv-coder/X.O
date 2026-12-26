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
  {
    num: 1,
    title: 'Explication de son rôle',
    subtitle: "Comprendre ta place, tes responsabilités et ton autorité en tant que Super-Modérateur.",
    sections: [
      {
        heading: 'Un grade du staff opérateur',
        paragraphs: [
          "En tant que Super-Modérateur, tu fais partie du staff opérateur. Tes permissions sont donc presque illimitées. Ce niveau de confiance implique, en retour, un engagement sérieux et de vraies responsabilités.",
        ],
      },
      {
        heading: 'Vérification et engagement',
        paragraphs: [
          "En cas de promotion à ce grade, une vérification de ton identité dans la vie réelle est effectuée. Avant d'être rank, tu dois signer un vrai contrat que les administrateurs t'envoient, et transmettre en même temps ta carte d'identité. Sans contrat signé, le rank ne peut pas être accordé.",
        ],
      },
      {
        heading: 'Ton rôle au quotidien',
        paragraphs: [
          "Tu épaules les administrateurs dans la gestion d'Emeria, du staff et de la communication. Tu peux prendre en charge un ou plusieurs pôles, par exemple la communication.",
        ],
        bullets: [
          'Organiser et animer des events.',
          'Gérer le staff au quotidien.',
          'Gérer les pôles qui te sont confiés.',
          "Participer aux orientations et au futur d'Emeria.",
        ],
      },
      {
        heading: 'Ton autorité',
        paragraphs: [
          "Ton rôle te confère une autorité sur les autres membres du staff. Tu es tenu d'intervenir lorsqu'un staff commet une erreur ou un écart. Cette autorité ne s'applique jamais à tes supérieurs, c'est à dire les administrateurs et au dessus.",
        ],
      },
      {
        heading: 'Ce qu\u2019on attend de toi',
        paragraphs: [
          "Aucun temps de jeu minimum n'est exigé. En revanche, les tâches qui te sont confiées doivent être accomplies, sérieusement et dans les délais.",
        ],
      },
      {
        heading: 'À retenir',
        paragraphs: [
          "Les formations qui suivent sont décisives et à garder en tête en permanence. Elles définissent ta façon de travailler et ton rôle au sein d'Emeria.",
        ],
      },
    ],
  },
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
