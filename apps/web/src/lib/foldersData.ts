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

export interface FolderLink {
  title: string;
  url: string;
}

/** Contenu libre ajouté depuis le panel (en base). */
export interface ContentItem {
  id?: number; // présent => vient de la base (modifiable / supprimable)
  kind: 'link' | 'image' | 'text';
  title: string;
  url?: string;
  body?: string;
}

export interface Folder {
  id: string;
  name: string;
  dbId?: number; // présent => dossier ajouté depuis le panel (modifiable / supprimable)
  folders?: Folder[];
  fiches?: Fiche[];
  links?: FolderLink[];
  items?: ContentItem[];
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

/** Les formations Super-Modérateur (titres posés, contenu à remplir ensuite). */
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
        heading: 'Ce que veut dire annoncer',
        paragraphs: [
          "Annoncer, c'est poster un message de félicitations dans les salons Taverne Staff et Taverne Générale, pour présenter le membre qui vient de passer un grade.",
          "Le message suit toujours le même format, une flèche, puis Félicitations à pseudo qui passe grade, et à la fin le logo du grade. Par exemple, Félicitations à Alexp1664 qui passe Béta-Testeur, suivi du logo Béta-Testeur.",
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
    title: 'Formation au Rank d\u2019un Staff',
    subtitle: "Ce que tu fais une fois qu'un staff vient d'être rank.",
    sections: [
      {
        heading: 'Après le rank',
        paragraphs: [
          "Une fois que le staff a été rank, tu n'as qu'une chose à faire, suivre les explications du rôle correspondant à son grade.",
        ],
      },
      {
        heading: 'Où les trouver',
        paragraphs: [
          "Les Explication Du Rôles au Rank sont rangées dans la catégorie Explication Du Rôles au Rank. Tu y cliques sur le document du grade concerné et tu le suis.",
        ],
      },
    ],
  },
  {
    num: 4,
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
          "Important, tu crées ton compte avec exactement le même pseudo que ton pseudo Minecraft. C'est ce qui permet de te reconnaître et de relier ton compte à ton grade en jeu.",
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
    num: 5,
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
  {
    num: 6,
    title: 'Gestion staff',
    subtitle: 'Comment surveiller le staff, réagir aux incidents, et le cadre des convocations.',
    sections: [
      {
        heading: 'Surveiller le staff',
        paragraphs: [
          "Ton rôle, c'est de veiller à ce que tout se passe bien au sein du staff et de réagir quand c'est nécessaire. Pour ça, plusieurs outils sont à ta disposition.",
        ],
        bullets: [
          'La surveillance staff sur le Discord de staff, pour suivre les commandes et les actions utilisées.',
          'En jeu, la commande /emerialogs, pour surveiller directement les actions du staff.',
          'Sur le XO Panel, la section Suivi Staff, pour voir les temps de jeu, les demandes terminées sur les tickets, et plus encore.',
          "L'ensemble de tes outils, pour observer la façon dont le staff se comporte et se parle.",
        ],
      },
      {
        heading: 'Surveiller fait partie de ton rôle',
        paragraphs: [
          "Surveiller n'est pas de l'espionnage, c'est de la gestion, et cela fait pleinement partie de ton rôle.",
        ],
      },
      {
        heading: 'Ce que tu ne décides pas',
        paragraphs: [
          "Tu surveilles et tu signales, mais toute décision finale revient à un administrateur. Un rank, un derank, un blâme ou un warn ne sont jamais de ton ressort.",
          "Si tu constates un problème, tu le signales à un administrateur, qui décidera de la suite.",
        ],
      },
      {
        heading: 'À quoi sert cette surveillance',
        paragraphs: [
          "Tout ce que tu observes sert aussi à la réunion OP, lors du récapitulatif de l'ensemble du staff. Cela te donne, à toi aussi, une vraie vision de ce qui se passe.",
        ],
      },
      {
        heading: 'Gérer les incidents en jeu',
        paragraphs: [
          "En jeu, toutes les règles du staff, comme toutes les règles de base des joueurs, s'appliquent aussi au staff. Tu dois donc gérer les incidents quand ils arrivent.",
          "Exemple concret, un staff lâche une insulte dans le chat. Tu peux faire /videchat, puis déplacer le membre dans un salon Discord pour le recadrer s'il est en vocal. S'il n'y est pas, tu lui demandes de venir, ou tu le convoques. Et dans tous les cas, tu préviens un administrateur.",
          "Ce n'est qu'un exemple parmi beaucoup d'autres, le principe reste le même, tu interviens, tu recadres, et tu fais remonter.",
        ],
      },
      {
        heading: 'Convoquer un staff',
        paragraphs: [
          "Tu peux convoquer les staffs que tu veux, mais toujours pour une vraie raison. Tu n'as pas besoin de l'accord d'un administrateur pour convoquer quelqu'un.",
          "Si tu convoques, c'est qu'il y a une raison derrière. On ne viendra pas te la demander, mais si un OP te demande de justifier, tu dois pouvoir le faire, sous peine de warn et de blâme.",
          "Une convocation se fait par un message propre et poli, par exemple : Bonjour pseudo, tu es convoqué, merci de venir me voir prochainement ou de me communiquer tes disponibilités.",
          "La convocation peut aussi se faire par un message Discord, sur le même principe et avec le même message propre et poli.",
          "Particularité du Discord, une fois la convocation faite, tu ajoutes une petite réaction verte sur le message Discord que tu as posté pour convoquer. Cela indique aux OP que la convocation a bien été faite.",
          "En jeu, les commandes suivantes sont obligatoires.",
        ],
        bullets: [
          "Tant qu'il est convoqué, tu fais /OPbanconvoc.",
          "Dès qu'il est venu, tu fais /OPunbanconvoc.",
        ],
      },
      {
        heading: "Pas d'acharnement",
        paragraphs: [
          "L'acharnement sur un staff précis se remarque tout de suite, et il entraîne directement un derank.",
        ],
      },
    ],
  },
  {
    num: 7,
    title: 'Point Staff',
    subtitle: 'Le rendez-vous mensuel avec chaque staff non OP, pour faire le point en confiance.',
    sections: [
      {
        heading: 'Le principe',
        paragraphs: [
          "Chaque mois, les opérateurs se répartissent les staffs non OP, et chacun fait le point staff avec les siens. C'est un échange individuel pour prendre des nouvelles et voir comment le staff se sent.",
        ],
      },
      {
        heading: "L'état d'esprit",
        paragraphs: [
          "Pendant ce point, tu ne mets surtout pas le staff mal à l'aise. Tu le rassures, tu le mets bien, le but est qu'il s'ouvre et qu'il ait confiance en toi.",
          "Tu réponds à ses questions avec sincérité, sauf sur les sujets auxquels il n'a pas accès.",
        ],
      },
      {
        heading: 'Le rapport',
        paragraphs: [
          "Après chaque point, tu remplis le compte rendu dans le salon Rapport Point Staff. Une DA des points staffs y est disponible, tu t'en sers comme modèle.",
          'Le titre du rapport suit toujours ce format : Pseudo jj/mm/aaaa.',
        ],
      },
    ],
  },
  {
    num: 8,
    title: 'Commandes Vanilla',
    subtitle: "Les formats de base de Minecraft à connaître avant d'utiliser les commandes.",
    sections: [
      {
        heading: 'Avant de commencer',
        paragraphs: [
          "Avant d'utiliser les commandes, tu dois connaître certains formats de base de Minecraft. Toutes les commandes Vanilla te sont accessibles, et pour t'en servir correctement, il faut comprendre comment viser la bonne cible.",
        ],
      },
      {
        heading: 'Les sélecteurs',
        paragraphs: [
          "Pour choisir qui sera visé par une commande, comment et où, on utilise des sélecteurs, reconnaissables à leur arobase.",
        ],
        bullets: [
          '@a vise tous les joueurs, sans exception.',
          "@e vise toutes les entités, c'est à dire tout ce qui n'est pas un joueur.",
          "@n vise l'entité la plus proche.",
          '@p vise le joueur le plus proche.',
          '@r vise un joueur au hasard.',
          "@s vise l'entité qui exécute la commande, c'est à dire toi même.",
          'Tu peux aussi viser directement le pseudo de la personne.',
        ],
      },
      {
        heading: 'Une base à maîtriser',
        paragraphs: [
          "Ces sélecteurs sont essentiels dans n'importe quelle commande, pour les tags comme pour tout le reste. C'est une base que tu dois connaître.",
        ],
      },
      {
        heading: 'Affiner avec les crochets',
        paragraphs: [
          "Après un sélecteur, tu peux ajouter un crochet. À l'intérieur, tu peux préciser beaucoup de choses, un avancement, une distance, et bien d'autres critères. Cela sert à cibler encore plus précisément les cibles choisies.",
          'Un point important, chaque critère est toujours suivi du signe égal.',
        ],
      },
      {
        heading: 'Exemple avec les tags',
        paragraphs: [
          "Prenons l'exemple des tags.",
        ],
        bullets: [
          '@a vise tout le monde.',
          '@a[tag=lenom] vise toutes les personnes qui possèdent ce tag. Tu écris tag, le signe égal, le nom du tag, puis tu refermes le crochet.',
          "@s[tag=lenom] vise l'entité qui exécute la commande, mais seulement si elle possède ce tag. C'est une précision en plus.",
        ],
      },
      {
        heading: 'Un principe qui sert partout',
        paragraphs: [
          "Ce principe vaut pour énormément d'autres usages, pas seulement les tags. Dès que tu veux cibler précisément, tu reviens aux sélecteurs et aux crochets.",
        ],
      },
      {
        heading: 'Les commandes classiques',
        paragraphs: [
          "En dehors des sélecteurs, toutes les commandes classiques de Minecraft sont d'actualité et à ta disposition, par exemple /give, /fill, /weather, et toutes les autres du même genre.",
        ],
      },
    ],
  },
  {
    num: 9,
    title: 'Tag',
    subtitle: "Ce que sont les tags, et comment t'en servir dans les commandes.",
    sections: [
      {
        heading: 'À quoi servent les tags',
        paragraphs: [
          "Les tags permettent de créer plusieurs équipes, dans un event ou ailleurs. Ce sont des marques invisibles posées sur les joueurs, qui servent à les départager et à les répartir dans une équipe.",
        ],
      },
      {
        heading: 'Gérer les tags',
        bullets: [
          "Voir les tags d'un joueur : /tag pseudo list",
          'Créer un tag : /tag ton_pseudo add nom_du_tag',
          'Supprimer un tag pour tout le monde : /tag @a remove nom_du_tag',
          'Supprimer un tag pour une personne précise : /tag pseudo remove nom_du_tag',
        ],
      },
      {
        heading: 'Utiliser les tags dans les commandes',
        paragraphs: [
          "Les tags s'utilisent dans les commandes grâce aux sélecteurs. Prends l'exemple de deux équipes, les Rouge et les Bleu.",
        ],
        bullets: [
          "/tp @a[tag=Rouge] 0 60 0 téléporte tous les membres de l'équipe rouge en 0 60 0.",
          "/tp @a[tag=Bleu] 1 1 1 téléporte toute l'équipe bleue en 1 1 1.",
        ],
      },
      {
        heading: 'Ça marche avec tout',
        paragraphs: [
          "Ça ne se limite pas au tp, ça fonctionne avec toutes les commandes, le give par exemple.",
          "Toutes les commandes peuvent être appliquées avec les tags, tu peux donc contrôler exactement ce que tu veux, comme tu veux. Le schéma général : /commande @selecteur[tag=nom_du_tag] puis les arguments.",
        ],
      },
    ],
  },
  {
    num: 10,
    title: 'Ezone',
    subtitle: 'Délimiter une zone en jeu pour y déclencher des commandes ou capturer un décor, dans le style WorldEdit.',
    sections: [
      {
        heading: 'À quoi sert une Ezone',
        paragraphs: [
          "Une Ezone, c'est une zone que tu délimites en jeu, un peu comme avec WorldEdit. Elle sert à deux choses, déclencher des commandes sur tout ce qui s'y trouve, ou capturer un décor pour le reconstruire ou le vider à volonté.",
        ],
      },
      {
        heading: 'Sélectionner la zone',
        paragraphs: [
          "Tu commences toujours par délimiter la zone avec l'outil de sélection.",
        ],
        bullets: [
          "/eZone te donne l'outil, une pelle en bois nommée Sélecteur de zone.",
          'Clic gauche sur un bloc pose le point 1.',
          'Clic droit sur un bloc pose le point 2.',
          "Le contour s'affiche en particules, et la taille en blocs te l'indique.",
          '/esel annule la sélection en cours.',
        ],
      },
      {
        heading: 'Zone commande',
        paragraphs: [
          'Une zone commande exécute une ou plusieurs commandes sur la zone.',
        ],
        bullets: [
          '/eZone nom commande la_commande enregistre une commande sur la zone sélectionnée. Tu peux en ajouter plusieurs.',
          '/eZone nom déclenche la zone, toutes ses commandes se lancent.',
          '/eZone nom clear vide les commandes de la zone.',
        ],
      },
      {
        heading: 'Qui est visé quand tu déclenches',
        paragraphs: [
          "Quand tu déclenches une zone avec son nom, les commandes s'appliquent à ce qui se trouve dans la zone au moment du déclenchement. Les sélecteurs @a, @e, @p et @r sont automatiquement restreints au volume de la zone.",
        ],
        bullets: [
          'Une commande avec un sélecteur large, comme tp @e, ne touche que les joueurs ou entités présents dans la zone.',
          "Une commande sans sélecteur, comme heal ou tp 1 1 1, s'applique individuellement à chaque joueur présent dans la zone.",
          'Tu peux affiner avec un tag, par exemple @a[tag=Rouge], qui se combine à la limite de la zone, seuls les joueurs taggés Rouge et présents dans la zone sont visés.',
        ],
      },
      {
        heading: 'Zone constru',
        paragraphs: [
          "Une zone constru capture un décor, les blocs, les panneaux et les PNJ, pour le reconstruire ou le vider quand tu veux. Pratique pour un event rejouable.",
        ],
        bullets: [
          "/eZone nom constru capture la sélection, jusqu'à deux millions de blocs.",
          '/eZone nom reconstruit le décor capturé.',
          '/eZone nom reset vide la zone, tout passe en air.',
        ],
      },
      {
        heading: 'Infos et suppression',
        bullets: [
          '/eZone nom info affiche le type de la zone, son créateur et son contenu.',
          '/erZone nom supprime totalement la zone.',
        ],
      },
      {
        heading: 'Depuis un panneau',
        paragraphs: [
          "Une zone peut aussi se déclencher depuis un panneau à commande, puisque la commande tourne alors en console avec les droits nécessaires. Pratique pour qu'un décor se reconstruise ou qu'un effet se lance d'un simple clic sur une pancarte.",
        ],
      },
    ],
  },
  {
    num: 11,
    title: 'SignBaton',
    subtitle: "Créer des panneaux à commande que n'importe quel joueur peut cliquer, avec l'EmeriaBaton.",
    sections: [
      {
        heading: 'Le principe',
        paragraphs: [
          "Un panneau à commande, c'est un panneau Minecraft classique auquel tu attaches une ou plusieurs commandes. Quand un joueur clique dessus, les commandes se lancent. Tu configures tout ça avec l'EmeriaBaton.",
        ],
      },
      {
        heading: "Obtenir l'EmeriaBaton",
        bullets: [
          "/signbaton te donne l'EmeriaBaton, un bâton de blaze nommé EmeriaBaton.",
          "Clic droit avec le bâton sur un panneau, l'interface de configuration s'ouvre et le panneau est sélectionné.",
        ],
      },
      {
        heading: 'Configurer le panneau',
        paragraphs: [
          "Quand tu cliques un panneau avec l'EmeriaBaton, une interface s'ouvre, Configuration du panneau. Tout se règle à la souris, sans aucune commande.",
        ],
        bullets: [
          'Le papier, pour saisir le texte affiché sur le panneau.',
          'La teinture, pour passer à la couleur suivante du texte.',
          "Le sac d'encre, pour activer ou désactiver la surbrillance du texte.",
          "L'étiquette, pour changer le type du panneau, limité à ton grade.",
          'Le bloc de commande, clic gauche pour ajouter une commande, clic droit pour les gérer et les supprimer une par une.',
          "Le bloc d'émeraude, pour sauvegarder et appliquer le panneau.",
          'La barrière, pour supprimer le panneau et le rendre normal.',
        ],
      },
      {
        heading: 'Ajouter une commande',
        paragraphs: [
          "Quand tu ajoutes une commande depuis l'interface, tu la saisis sans le slash du début. Tu peux en mettre plusieurs, elles se lanceront toutes au clic.",
        ],
      },
      {
        heading: 'Qui peut cliquer, qui peut créer',
        paragraphs: [
          "Une fois configuré, un panneau à commande est cliquable par tout le monde, sans aucune permission, quel que soit son type. Le contrôle se fait à la création, seul un staff muni de l'EmeriaBaton peut configurer un panneau.",
          "Tu ne peux pas modifier un panneau d'un grade supérieur au tien, ni créer un panneau d'un type au-dessus de ton grade.",
        ],
      },
      {
        heading: 'Comment tournent les commandes',
        paragraphs: [
          "Les commandes d'un panneau se lancent au nom du joueur qui clique, mais avec les droits op. Ainsi {player} devient son pseudo, @s le vise lui, et sa position est prise en compte.",
        ],
      },
      {
        heading: 'Règle de sécurité',
        paragraphs: [
          "Comme n'importe quel joueur peut cliquer un panneau, tu ne mets que des commandes sûres, pensées pour les joueurs. Ne mets jamais une commande dangereuse sur un panneau, elle serait accessible à tous.",
        ],
      },
    ],
  },
  {
    num: 12,
    title: 'Bank',
    subtitle: "Les banques d'Emeria, la banque serveur et les cagnottes d'event, et leurs commandes.",
    sections: [
      {
        heading: 'La banque serveur',
        paragraphs: [
          "La banque serveur est une réserve d'argent commune, gérée par le staff. C'est la banque à utiliser en priorité pour récompenser les joueurs.",
        ],
        bullets: [
          '/OPservbank affiche le solde de la banque serveur.',
          "/OPservbkgv montant ajoute de l'argent dans la banque serveur.",
          "/OPservbkrm montant retire de l'argent de la banque serveur.",
          '/OPpaybk pseudo montant verse de l\'argent à un joueur depuis la banque serveur.',
        ],
      },
      {
        heading: 'Pourquoi passer par la banque',
        paragraphs: [
          "Verser depuis la banque serveur ne crée pas d'argent, le montant est pris sur la réserve. Contrairement à un give qui crée de la monnaie, cela garde l'économie saine. C'est pour ça que la banque est la voie à privilégier pour les récompenses.",
        ],
      },
      {
        heading: "Les banques d'event",
        paragraphs: [
          "Une banque d'event, c'est une cagnotte nommée, créée le temps d'un event. Les joueurs peuvent y verser, et tu peux ensuite la redistribuer.",
        ],
        bullets: [
          '/OPcreatebkevent nom crée une cagnotte d\'event.',
          '/OPeventbk nom affiche le solde de la cagnotte.',
          '/OPpaybkevent nom montant, un joueur verse ce montant de son propre argent dans la cagnotte.',
          '/OPpaybkevent nom cible montant, la cagnotte verse ce montant à un joueur.',
          '/OPdeleteevent nom supprime la cagnotte.',
        ],
      },
      {
        heading: 'Qui peut quoi',
        paragraphs: [
          "Consulter un solde est ouvert au staff. En revanche, créer une cagnotte, ajouter, retirer ou verser de l'argent demande les droits administrateur.",
        ],
      },
    ],
  },
  { num: 13, title: 'Nation', subtitle: 'Plus tard.' },
  {
    num: 14,
    title: 'World Edit',
    subtitle: "L'outil d'édition de terrain en masse, et comment y accéder.",
    sections: [
      {
        heading: 'À quoi sert WorldEdit',
        paragraphs: [
          "WorldEdit permet de modifier le terrain en masse, poser, remplacer ou supprimer des milliers de blocs en une seule commande. C'est l'outil des gros chantiers et de la construction rapide.",
        ],
      },
      {
        heading: 'Ton accès',
        paragraphs: [
          "Ton accès à WorldEdit n'est valable que si un administrateur te l'accorde. Tant qu'il ne t'a pas donné la permission, aucune commande ne fonctionne. Si tu en as besoin, tu dois donc la demander à un admin.",
          'Une fois la permission accordée, tu as accès à tout WorldEdit.',
        ],
      },
      {
        heading: 'La sélection',
        paragraphs: [
          "Tu travailles toujours sur une région que tu délimites d'abord.",
        ],
        bullets: [
          '//wand te donne la baguette, une hache en bois.',
          'Clic gauche sur un bloc pose le point 1.',
          'Clic droit sur un bloc pose le point 2.',
          '//pos1 et //pos2 définissent les points à ta position, sans la baguette.',
        ],
      },
      {
        heading: 'Les commandes de base',
        bullets: [
          '//set bloc remplit toute la sélection avec un bloc.',
          '//replace bloc1 bloc2 remplace un bloc par un autre dans la sélection.',
          '//walls bloc ne crée que les murs de la sélection.',
          '//copy puis //paste pour copier puis coller une construction.',
          '//sphere bloc rayon et //cyl bloc rayon hauteur pour des formes.',
        ],
      },
      {
        heading: "En cas d'erreur",
        paragraphs: [
          '//undo annule ta dernière action, //redo la refait. Utilise //undo dès que tu te trompes.',
        ],
      },
      {
        heading: 'À utiliser avec prudence',
        paragraphs: [
          "WorldEdit est très puissant, une seule commande peut toucher énormément de blocs. Vérifie toujours ta sélection avant de lancer une commande, et reste dans le cadre de ce qu'on t'a demandé.",
        ],
      },
    ],
  },
  { num: 15, title: 'Assemblée', subtitle: 'Plus tard.' },
  {
    num: 16,
    title: 'Item personnalisés',
    subtitle: 'Créer des items uniques depuis le panel X.O, livrés en jeu au joueur.',
    sections: [
      {
        heading: 'Où ça se passe',
        paragraphs: [
          "Les items personnalisés ne se créent pas en jeu avec une commande, mais depuis le panel X.O, dans la section dédiée. Tu construis l'item, tu choisis qui le reçoit, et le reste est automatique.",
        ],
      },
      {
        heading: 'Ce que tu peux configurer',
        bullets: [
          "La base, n'importe quel item du jeu, modés compris, ou un dessin pixel personnalisé.",
          'Le nom, coloré, avec des codes couleur et les badges de grade.',
          'La description, les lignes de lore que tu veux.',
          "Les enchantements, à n'importe quel niveau, même très élevé.",
          'La rareté, affichée avec un badge visuel.',
          'Une tête de joueur, avec le skin du pseudo choisi.',
          'La brillance collector, un effet de glint même sans enchantement.',
        ],
      },
      {
        heading: 'La livraison',
        paragraphs: [
          "Tu indiques le pseudo du joueur visé. Dès qu'il est en ligne, l'item lui est donné automatiquement, avec un message qui le prévient. Tu n'as aucune commande à taper en jeu.",
        ],
      },
      {
        heading: 'À retenir',
        paragraphs: [
          "Tout se fait proprement depuis le panel, et l'item arrive tout seul au joueur. Pense bien à viser le bon pseudo.",
        ],
      },
    ],
  },
  {
    num: 17,
    title: 'Réunion OP',
    subtitle: "Le rendez-vous des opérateurs, où se décide la vie d'Emeria.",
    sections: [
      {
        heading: 'Le tour des staffs',
        paragraphs: [
          "En réunion OP, on fait le tour de tous les staffs, ce qui va bien, ce qui va mal, les chances de rank, et tout le reste.",
        ],
      },
      {
        heading: "L'organisation",
        paragraphs: [
          "On y dispatche les équipes et les tâches, qui gère quoi, quel pôle, quel build, ce qu'il faut améliorer sur un pôle ou non.",
        ],
      },
      {
        heading: 'Les décisions',
        paragraphs: [
          "On parle de tout Emeria, sans contrainte, entre OP. On y prend les décisions pour le futur, et on étudie les suggestions, qu'elles viennent des points staffs ou non.",
          "En bref, on y parle de tout.",
        ],
      },
    ],
  },
  {
    num: 18,
    title: 'Prise d\u2019initiative, questionnaires et Google Docs',
    subtitle: 'Prendre des initiatives, créer les outils dont tu as besoin, porter des projets.',
    sections: [
      {
        heading: 'Prends des initiatives',
        paragraphs: [
          "Tu peux, et tu dois, prendre des initiatives dans tout ton travail. On attend de toi que tu sois force de proposition, pas seulement que tu exécutes.",
        ],
      },
      {
        heading: 'Crée les outils dont tu as besoin',
        paragraphs: [
          "Si un event a besoin d'un document, d'un Google Doc, d'un questionnaire ou de n'importe quoi d'autre, tu peux totalement le faire. Tu n'as pas à attendre qu'on te le demande.",
        ],
      },
      {
        heading: 'Les projets communautaires',
        paragraphs: [
          "Les projets communautaires sont d'actualité. Si tu as une idée pour la communauté, lance-toi, propose, construis.",
        ],
      },
    ],
  },
  {
    num: 19,
    title: 'Vérification Admin, la VA',
    subtitle: "Demander l'accord d'un administrateur avant d'agir.",
    sections: [
      {
        heading: 'À quoi sert la VA',
        paragraphs: [
          "La VA, vérification admin, sert quand tu as besoin de l'accord d'un administrateur pour quelque chose. Peu importe quoi, un remboursement ou autre, dès que tu sais qu'il te faut la validation d'un admin.",
        ],
      },
      {
        heading: 'Comment faire',
        paragraphs: [
          "Tu postes un message dans le salon VA. Un administrateur te répondra dans un fil sous ton message, oui ou non. C'est seulement à partir de sa réponse que tu peux faire l'action.",
        ],
      },
    ],
  },
];

/** Les formations Administrateur. On n'y met que ce qui s'ajoute au rôle Super-Modérateur. */
const FORMATIONS_ADMIN: Fiche[] = [
  {
    num: 1,
    title: 'Information du rôle',
    subtitle: "Ton autorité, ton rôle, tes accès en tant qu'Administrateur.",
    sections: [
      {
        heading: 'Ton autorité',
        paragraphs: [
          "En tant qu'Administrateur, tu as l'autorité suprême sur le serveur. Tu peux presque tout faire, sauf ce que les associés supérieurs à toi te demandent.",
          "Tu as autorité sur tout le monde en dehors de toi, l'ensemble des équipes sauf les responsables. Tu peux être amené à gérer un peu les développeurs, mais presque pas.",
        ],
      },
      {
        heading: 'Ton rôle au quotidien',
        paragraphs: [
          "Ton rôle est de gérer tous les pôles du staff. N'hésite jamais à demander l'aide d'un responsable.",
          "Ta priorité numéro un, c'est la gestion du staff. Tu surveilles beaucoup les staffs, tu t'assures qu'ils vont bien, et tu veilles au bon fonctionnement de chaque équipe.",
        ],
      },
      {
        heading: 'Tu connais déjà tout le rôle opérateur',
        paragraphs: [
          "Un Administrateur doit déjà savoir tout ce qu'un opérateur doit savoir. Tout le rôle Super-Modérateur est acquis, il est détaillé dans Formation SM. Ici, on ajoute seulement ce qui change à ton niveau.",
        ],
      },
      {
        heading: 'Ce que tu peux faire',
        paragraphs: [
          "Tu peux poser des blâmes, des ranks et des déranks. Tout cela doit rester justifié, car tu es toi aussi suivi.",
        ],
      },
      {
        heading: 'Tes accès',
        paragraphs: [
          "Tu as accès à quasiment tout, sauf ce qui est réservé aux responsables. Côté gestion administrative, tu t'occupes des candidatures et des informations admin.",
          "En jeu, les commandes n'ont pas changé, tu les connais déjà.",
        ],
      },
    ],
  },
  {
    num: 2,
    title: 'Rank',
    subtitle: 'Comment ranker un membre, et la procédure particulière du Super-Modérateur.',
    sections: [
      {
        heading: 'Pour un rank normal',
        paragraphs: [
          "Avant de ranker, vérifie tout. Son historique staff, s'il a déjà été staff, ses sanctions, si c'est un bon joueur, et tout ce qui peut compter.",
          "Ensuite tu donnes ta réponse, après t'être concerté avec les autres administrateurs.",
        ],
      },
      {
        heading: 'Pour un rank Super-Modérateur, la procédure',
        paragraphs: [
          "Le rank d'un Super-Modérateur suit une procédure précise. Suis la bien dans l'ordre.",
        ],
        bullets: [
          "Tu postes le rank dans le salon Discord rank derank.",
          "Toi-même, tu mets une petite réaction en attente sur ton message.",
          "Tu envoies le contrat opérateur au Super-Modérateur via DocuSeal. Pour cela, tu te connectes à DocuSeal avec l'adresse mail admin.",
          "Dès que le Super-Modérateur a signé le contrat, et que tu l'as bien vu signé, tu remplaces ta réaction par une réaction verte.",
          "C'est seulement à ce moment que les responsables staff mettent eux aussi une réaction verte, pour confirmer qu'ils ont posé les rôles.",
          "Tu transmets le contrat signé au responsable.",
          "Enfin, une fois le rank posé, tu publies l'annonce dans le Discord communautaire avec l'affiche de rank. Le modèle est juste en dessous.",
        ],
      },
      {
        heading: "L'annonce dans le Discord communautaire",
        paragraphs: [
          "Cette annonce communautaire vaut pour les grades Opérateur, Super-Modérateur et Administrateur. Tu la publies dans deux cas, quand la personne signe son contrat et arrive dans le staff, et quand elle démissionne ou quitte son poste.",
          "Pour une arrivée, une fois le rank effectif, tu annonces le nouveau membre dans le Discord communautaire, accompagné de son affiche de rank.",
          "Tu reprends le modèle ci-dessous, en changeant le pseudo, la date, le grade, et l'affiche. L'affiche reprend la direction artistique des annonces de rank, fond sombre, skin du joueur, son pseudo en gros et le grade visé.",
          "Modèle d'annonce. Titre en gros, MOUVEMENT COTÉ OPÉRATEUR, avec les pings staff juste en dessous.",
          "Corps du message, Nous pouvons féliciter (pseudo) qui passe (grade) ! Il a rejoint le staff le (date) !",
          "Pour finir, en gras italique, Félicitations (prénom) !",
          "Tu joins l'affiche de rank sous le message.",
          "Pour un départ, quand un Opérateur, un Super-Modérateur ou un Administrateur démissionne ou quitte son poste, tu publies aussi une annonce dans le Discord communautaire, sur le même principe, pour informer de son départ avec une affiche.",
        ],
      },
    ],
  },
  {
    num: 3,
    title: 'Formation Sanction',
    subtitle: 'Les sanctions, quand les utiliser, et les règles à ne jamais oublier.',
    sections: [
      {
        heading: 'Les sanctions disponibles',
        paragraphs: [
          "En tant qu'administrateur, tu disposes de plusieurs sanctions. À toi de choisir la bonne selon la situation, et de toujours t'adapter à ce qui s'est passé.",
        ],
      },
      {
        heading: "L'unrank",
        paragraphs: [
          "L'unrank fait passer la personne au grade juste en dessous. Par exemple, un Super-Modérateur redescend Modérateur X, puis Modérateur.",
        ],
      },
      {
        heading: 'Le warn',
        paragraphs: [
          "Le warn, c'est à toi d'en juger. Il sert pour une action pas trop grave, mais quand même significative. Vois le comme le niveau zéro des sanctions.",
        ],
      },
      {
        heading: 'Le blâme',
        paragraphs: [
          "Le blâme, c'est quand ça touche le serveur, par exemple avoir fait crash le serveur, ou quand c'est vraiment très grave.",
        ],
      },
      {
        heading: 'Les seuils',
        bullets: [
          "Trois blâmes pour un non-opérateur, et la personne dégage, c'est un dérank.",
          "Pour un opérateur, la limite est de cinq blâmes.",
          "Trois warns entrainent automatiquement un blâme.",
        ],
      },
      {
        heading: "Règle importante, on n'enlève jamais",
        paragraphs: [
          "Une fois posés, les warns et les blâmes ne s'enlèvent pas, c'est définitif. Fais donc très attention avant d'en mettre un.",
        ],
      },
      {
        heading: 'Associer un dérank',
        paragraphs: [
          "Un dérank peut être noté dans le dossier de la personne. Tu peux très bien faire suivre un blâme d'un dérank, dans ce cas tu l'indiques dans la raison du blâme.",
        ],
      },
      {
        heading: 'S\u2019adapter à chaque situation',
        paragraphs: [
          "Adapte toujours la sanction au cas. Par exemple, si une personne a triché pendant sa formation de test, tu peux lui remettre un mois de formation, plus un warn ou un blâme.",
          "Tu peux parfois passer directement par le dérank, mais c'est très surveillé. En règle générale, respecte la procédure, les blâmes d'abord.",
          "Certains cas le justifient quand même, par exemple un membre complètement AFK qui se moque des warns et des blâmes. Ce n'est qu'un exemple, ne le fais pas directement, adapte toi au staff concerné.",
        ],
      },
    ],
  },
  {
    num: 4,
    title: 'Vérification Admin, la VA',
    subtitle: 'Répondre aux demandes de validation des Super-Modérateurs.',
    sections: [
      {
        heading: 'Ton rôle dans la VA',
        paragraphs: [
          "La VA, vérification admin, est le salon où les Super-Modérateurs demandent ton accord pour une action.",
          "Quand un Super-Modérateur poste une VA, tu réponds dans un fil sous son message. Tu juges, tu analyses si c'est la bonne décision, puis tu réponds oui ou non. C'est ta réponse qui l'autorise à agir.",
        ],
      },
    ],
  },
];

/** Dossiers de liens partagés entre la case Super-Modo et la case Admin. */
const EXPLICATION_RANK_FOLDER: Folder = {
  id: 'explication-rank',
  name: 'Explication Du Rôles au Rank',
  links: [
    { title: 'Rôle au Rank MODO', url: 'https://docs.google.com/document/d/1AmRZADlHLo136nhcVmkUCY9gOtfXB38DKDKhxE83EuU/edit' },
    { title: 'Rôle au Rank BUILDEUR', url: 'https://docs.google.com/document/d/1tQjBnRO9QFYdnpeK-AD39DDsfIBqDLIVDwv62fHayEU/edit' },
    { title: 'Rôle au Rank BETA TESTEUR', url: 'https://docs.google.com/document/d/1AxjOTRNIp8NuyflfCUYdZrWFFgGW68FVtP15YtksC5c/edit' },
    { title: 'Charte Staff', url: 'https://drive.google.com/file/d/1ebk9xHkAGotgzYBVPSFm6_uGYDeRjzuK/view' },
  ],
};
const STAFF_FOLDER: Folder = {
  id: 'staff',
  name: 'Staff',
  links: [
    { title: 'Wiki pour passer MX', url: 'https://docs.google.com/spreadsheets/d/1KMcTt-TCxKVypXDjXo8ZpnXrb-DWSw0eG_m9vUSbDi8/edit' },
    { title: 'Feedback', url: 'https://docs.google.com/forms/d/e/1FAIpQLScF7Z0OuKWrtasXUQzL5QvgoVq3YdRb61dETkJ_muZzuInYXg/viewform' },
  ],
};

/** Catégorie Fondateur : tout pour accueillir un nouveau développeur. */
const FORMATIONS_RANK_DEV: Fiche[] = [
  {
    num: 1,
    title: 'Message à envoyer au développeur',
    subtitle: 'À copier et envoyer tel quel à chaque nouveau développeur. Adapte le si besoin.',
    sections: [
      {
        heading: 'Présentation du projet',
        paragraphs: [
          "Emeria, c'est un serveur Minecraft avec son écosystème. Cinq projets séparés, chacun son dépôt Git.",
        ],
        bullets: [
          'EmeriaCore, le mod serveur, le coeur du gameplay custom, commandes, économie, nations, cosmétiques, zones.',
          'xo-panel, deux choses dans un même dépôt, un site de gestion du staff et un bot Discord.',
          'EmeriaSite, le site vitrine public, avec le wiki.',
          'EmeriaLauncher, le launcher que les joueurs installent pour lancer le jeu avec les bons mods.',
          'EmeriaDA, les ressources de direction artistique, badges et textures, plus de l\u2019outillage.',
        ],
      },
      {
        heading: 'Les langages et la stack',
        bullets: [
          'EmeriaCore, Java 21, Fabric pour Minecraft 1.21.1, build Gradle avec Loom.',
          'xo-panel, monorepo TypeScript, site en Next.js 14 et React 18, bot en discord.js 14, base PostgreSQL sur Supabase.',
          'EmeriaSite, Node.js avec Express, base PostgreSQL pour quelques pages dynamiques.',
          'EmeriaLauncher, Electron 32, du JavaScript avec HTML et CSS.',
          'EmeriaDA, outillage Python et scripts.',
        ],
      },
      {
        heading: 'Où est rangé quoi',
        bullets: [
          'EmeriaCore, code dans src/main/java/fr/emeria/core, une classe par fonctionnalité, mixins dans le sous-dossier mixin, ressources dans src/main/resources.',
          'xo-panel, apps/web pour le site, apps/web/src/app/panel pour les sections du panel, apps/web/src/lib pour la logique serveur, apps/bot pour le bot, packages/shared pour le code commun, packages/db pour la base.',
          'EmeriaSite, server.js plus les pages et routes.',
          'EmeriaLauncher, main.js plus l\u2019interface.',
        ],
      },
      {
        heading: 'Lancer en local',
        bullets: [
          'EmeriaCore, Java 21, tâche Gradle remapJar, le jar sort dans build/libs.',
          'xo-panel, npm install à la racine, le site avec npm run dev dans apps/web, le bot avec npm run bot:dev à la racine, et un fichier d\u2019environnement dont je te donne un exemple.',
          'EmeriaSite, npm install puis npm start.',
          'EmeriaLauncher, npm install puis le script de démarrage Electron.',
        ],
      },
      {
        heading: 'En production',
        bullets: [
          'Site xo-panel et EmeriaSite sur Render, redéploiement automatique à chaque envoi sur la branche main.',
          'Bot Discord sur bot-hosting.net.',
          'Serveur Minecraft chez OMGServ, mods déposés par FTP.',
          'Une seule base PostgreSQL Supabase, partagée par le site, le bot et le site vitrine.',
          'EmeriaCore et EmeriaLauncher construits aussi par GitHub Actions.',
        ],
      },
      {
        heading: 'Notre façon de travailler',
        bullets: [
          'Travaille sur une branche dédiée puis ouvre une pull request, rien ne part en production sans validation.',
          'Ne pousse jamais directement sur main.',
          'Teste en local avant de proposer, on ne publie jamais une prod sans l\u2019avoir vue.',
          'Aucun secret dans le code, les clés vivent dans les variables d\u2019environnement de l\u2019hébergeur.',
          'Tout doit rester gratuit, on ne dépasse jamais une offre gratuite.',
          'Style des textes visibles, sobre, sans emoji, virgules plutôt que tirets.',
        ],
      },
    ],
  },
  {
    num: 2,
    title: 'Accès à donner au développeur',
    subtitle: 'Méthode lecture seule plus fork, le dev ne touche jamais au vrai code, et c\u2019est gratuit.',
    sections: [
      {
        heading: 'La méthode, en clair',
        paragraphs: [
          "On donne au développeur un accès en lecture seule. Il peut voir le code, mais il ne peut pousser sur aucune de tes branches.",
          "Pour proposer une modification, il fait sa propre copie du dépôt, un fork, chez lui. Il t'envoie ses changements sous forme de pull request. C'est toi qui valides, et c'est seulement là que ça entre dans le vrai code.",
        ],
        bullets: [
          "Résultat, il ne touche jamais ton dépôt directement, c'est gratuit, et ton code reste privé.",
        ],
      },
      {
        heading: 'Pourquoi pas la protection de branche',
        paragraphs: [
          "Sur le plan gratuit, la protection de branche ne marche que sur les dépôts publics. Nos dépôts sont privés, donc elle ne servirait à rien. La lecture seule fait le travail à sa place, et gratuitement.",
        ],
      },
      {
        heading: 'Comment donner l\u2019accès, pas à pas',
        paragraphs: [
          "À faire pendant l'appel, quand tu as son pseudo GitHub. Connecte toi d'abord sur le compte v9crf8tyfv-coder.",
        ],
        bullets: [
          "Dans la barre d'adresse du navigateur, va sur github.com/v9crf8tyfv-coder/EmeriaCore/settings/access",
          "Clique sur Add people, tape son pseudo GitHub.",
          "Choisis le rôle Read. Surtout pas Write ni Admin.",
          "Clique pour l'ajouter. Il reçoit une invitation à accepter dans ses mails.",
          "Refais la même chose sur chaque dépôt, en changeant juste le nom, EmeriaSite, EmeriaLauncher, X.O",
        ],
      },
      {
        heading: 'Ce que tu lui envoies à côté',
        bullets: [
          "Le message de présentation, la fiche précédente.",
          "La consigne, travaille depuis un fork et envoie tes changements en pull request.",
        ],
      },
      {
        heading: 'À ne jamais partager',
        bullets: [
          "Les comptes Render, Supabase, bot-hosting, OMGServ.",
          "Le vrai fichier de clés.",
          "Les mots de passe, jetons et clés. Tout ça vit dans les variables d'environnement des hébergeurs.",
        ],
      },
      {
        heading: 'Discord',
        paragraphs: [
          "Invite le sur le serveur staff, puis assigne lui le grade Dev dans Gestion Staff, ça posera ses rôles.",
        ],
      },
    ],
  },
  {
    num: 3,
    title: 'Ce que le développeur peut faire, et pas faire',
    subtitle: 'Repo par repo, avec la lecture seule.',
    sections: [
      {
        heading: 'Le principe, partout pareil',
        paragraphs: [
          "Avec la lecture seule, c'est identique sur tous les dépôts. Il peut tout lire et tout proposer, il ne peut rien appliquer sans toi, et il ne peut rien détruire.",
        ],
        bullets: [
          "Il peut, lire le code, le copier chez lui, proposer des changements en pull request.",
          "Il ne peut pas, pousser sur tes branches, supprimer le dépôt, changer les réglages, déclencher une mise en production.",
        ],
      },
      {
        heading: 'EmeriaCore, le mod serveur',
        paragraphs: [
          "Il voit et propose des changements sur le gameplay du serveur. Rien n'arrive sur le serveur tant que tu n'as pas validé, puis déposé le mod toi-même.",
        ],
      },
      {
        heading: 'X.O, le panel et le bot',
        paragraphs: [
          "Il voit et propose des changements sur le site de gestion staff et le bot Discord. La mise en ligne se fait quand toi tu fusionnes, Render redéploie alors tout seul. Il n'a aucun accès au panel lui-même, ni à la base de données.",
        ],
      },
      {
        heading: 'EmeriaSite, le site vitrine',
        paragraphs: [
          "Il voit et propose des changements sur le site public et le wiki. Pareil, ça part en ligne seulement quand toi tu fusionnes.",
        ],
      },
      {
        heading: 'EmeriaLauncher, le launcher',
        paragraphs: [
          "Il voit et propose des changements sur le launcher des joueurs. La construction envoyée aux joueurs ne se lance que depuis chez toi.",
        ],
      },
      {
        heading: 'Et s\u2019il part',
        paragraphs: [
          "Tu retires son accès en un clic, au même endroit, Settings, Collaborators. Comme il n'a jamais eu que la lecture, il ne reste rien à nettoyer.",
        ],
      },
    ],
  },
];

/** Arborescence par grade. Une entrée par grade qui a du contenu. */
export const CATEGORY_FOLDERS: Record<string, Folder[]> = {
  fondateur: [
    { id: 'rank-dev', name: 'Rank Développeur', fiches: FORMATIONS_RANK_DEV },
  ],
  supermodo: [
    { id: 'formations', name: 'Formation SM', fiches: FORMATIONS_SM },
    EXPLICATION_RANK_FOLDER,
    STAFF_FOLDER,
  ],
  admin: [
    { id: 'formations-admin', name: 'Formation Admin', fiches: FORMATIONS_ADMIN },
    EXPLICATION_RANK_FOLDER,
    STAFF_FOLDER,
  ],
};
