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
    title: 'Explication du rôle',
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
  {
    num: 2,
    title: 'Rank / Derank un membre du staff',
    subtitle: "Savoir quand et comment rank un membre, et la responsabilité que cela engage.",
    sections: [
      {
        heading: 'Le principe',
        paragraphs: [
          "Cette formation porte sur la décision de rank ou non une personne, et sur la procédure à suivre du début à la fin.",
        ],
      },
      {
        heading: 'La candidature écrite',
        paragraphs: [
          "Lorsqu'une candidature écrite est postée sur le forum, tous les opérateurs reçoivent un ping du bot. Chaque opérateur, quel que soit son grade, peut donner son avis, par exemple en ouvrant un fil de discussion sous la notification. La décision finale d'accepter ou non la candidature écrite revient aux administrateurs.",
        ],
      },
      {
        heading: "L'oral",
        paragraphs: [
          "Une fois la candidature écrite acceptée, le candidat passe un oral en vocal avec un opérateur. En tant que Super-Modérateur, tu peux faire passer cet oral.",
          "Les questions se trouvent dans l'onglet Candidature, dans les messages épinglés. Tu notes le résultat de l'oral dans le message épinglé Réponse candidature orale. Ce résultat est présenté à l'assemblée le jour même, la réponse est oui ou non.",
        ],
      },
      {
        heading: 'Le rank',
        paragraphs: [
          "Lorsque le candidat a réussi l'écrit et l'oral, et qu'il est venu en vocal avec un opérateur ayant validé ces deux étapes, admin ou non, tu peux procéder au rank. Dans le salon Rank / Derank, section staff, tu postes un message avec le grade à attribuer et le pseudo en jeu du joueur.",
        ],
        bullets: [
          "Tu ne peux pas rank une personne de ton grade ou d'un grade supérieur.",
          "Pour un membre de ton grade, c'est possible uniquement avec l'autorisation d'un admin.",
        ],
      },
      {
        heading: "Avant d'annoncer",
        paragraphs: [
          "Tu ne postes pas tout de suite les annonces en Taverne Staff et Taverne Générale. Tu attends d'abord la confirmation d'un responsable staff. Une fois confirmé, tu peux poster ces annonces et commencer la formation.",
        ],
      },
      {
        heading: 'Ta responsabilité',
        paragraphs: [
          "En postant dans Rank / Derank, tu reconnais être responsable de ce rank. En cas de problème de formation ou autre, c'est toi qui en répondras. Veille donc à indiquer le bon grade et le bon pseudo en jeu.",
        ],
      },
      {
        heading: 'Derank',
        paragraphs: [
          "Pour un derank, seuls les administrateurs peuvent te prévenir qu'une personne va être rétrogradée. Soit ils s'en occupent eux-mêmes, soit ils te donnent la permission de le faire. Si on te donne la main, tu postes le message annonçant que c'est terminé pour la personne.",
        ],
        bullets: [
          "Si le départ se passe en mauvais termes, tu peux l'expulser directement du Discord staff.",
          "Si le départ est serein, par exemple une démission et la personne reste correcte, tu peux la laisser poster un dernier message, et les responsables staff finaliseront le retrait.",
        ],
      },
    ],
  },
  {
    num: 3,
    title: 'Utilitaires et outils à disposition',
    subtitle: "Les outils qu'Emeria met à ta disposition, et la règle simple pour t'en servir.",
    sections: [
      {
        heading: 'Ce qui est à ta disposition',
        paragraphs: [
          "En tant que Super-Modérateur, tu as accès à tous les outils qu'Emeria met à disposition du staff, en jeu comme en dehors.",
        ],
        bullets: [
          'Le XO Panel, le panneau de gestion du staff.',
          "Le Discord et l'ensemble de ses outils.",
          "Les autres outils fournis par Emeria pour t'aider dans ton rôle.",
        ],
      },
      {
        heading: 'Créer ton compte',
        paragraphs: [
          "Pour accéder au XO Panel, tu dois d'abord y créer ton compte. C'est le point de passage pour tout ce qui concerne la gestion du staff.",
        ],
      },
      {
        heading: 'La règle à retenir',
        paragraphs: [
          "Avoir accès à un outil ne veut pas dire qu'il faut forcément l'utiliser. Si tu ne sais pas à quoi sert un outil, en jeu ou ailleurs, tu ne t'en sers pas.",
          "Dans ce cas, tu demandes avant de l'utiliser. On ne te reprochera jamais une question, on te reprochera une mauvaise manipulation.",
        ],
      },
      {
        heading: 'Uniquement dans le cadre Emeria',
        paragraphs: [
          "Tout ce que tu peux faire grâce à ces outils, et même ce que tu peux faire sans aucun outil, doit uniquement servir dans le cadre d'EmeriaMC. Tu ne t'en sers jamais à des fins personnelles ni en dehors du serveur.",
        ],
      },
    ],
  },
  {
    num: 4,
    title: 'Autorité staff',
    subtitle: "Ton devoir d'intervenir quand un staff commet une erreur, et sur qui s'exerce ton autorité.",
    sections: [
      {
        heading: "Ton devoir d'intervention",
        paragraphs: [
          "Dès qu'un membre du staff commet une erreur, ou dans toute situation qui le demande, tu dois intervenir. Ce n'est pas une option, c'est une obligation liée à ton grade.",
        ],
      },
      {
        heading: 'Comment intervenir',
        paragraphs: [
          "Tu déplaces le staff concerné dans un salon à part, tu le fais venir, et tu lui expliques fermement ce qui ne va pas. Le ton reste correct, mais le message doit être clair, l'erreur doit être comprise et ne pas se reproduire.",
        ],
      },
      {
        heading: "Sur qui s'exerce ton autorité",
        paragraphs: [
          "Ton autorité s'applique à tous les grades en dessous de toi, tu as une autorité totale sur eux.",
        ],
        bullets: [
          "Elle ne s'applique pas aux autres Super-Modérateurs.",
          "Elle ne s'applique pas aux grades au-dessus de toi.",
        ],
      },
      {
        heading: 'Prévenir un administrateur',
        paragraphs: [
          "À chaque erreur constatée, tu dois prévenir un administrateur. C'est lui qui décidera d'appliquer une sanction ou non. Ton rôle est d'intervenir et de faire remonter, pas de sanctionner toi-même.",
        ],
      },
    ],
  },
  { num: 5, title: 'Gestion staff et organisation' },
  { num: 6, title: 'Tag' },
  { num: 7, title: 'Ezone' },
  { num: 8, title: 'Sign ainsi que SignBaton' },
  { num: 9, title: 'Banques' },
  { num: 10, title: 'Nation' },
  { num: 11, title: 'World Edit' },
  { num: 12, title: 'Assemblée' },
  { num: 13, title: 'Item personnalisés' },
  { num: 14, title: 'Prise d\u2019initiative, questionnaires et Google Docs' },
];

/** Arborescence par grade. Une entrée par grade qui a du contenu. */
export const CATEGORY_FOLDERS: Record<string, Folder[]> = {
  supermodo: [{ id: 'formations', name: 'Formations', fiches: FORMATIONS_SM }],
};
