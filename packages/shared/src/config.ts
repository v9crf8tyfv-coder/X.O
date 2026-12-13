/**
 * Configuration du serveur Discord : IDs de salons, catégories de tickets, etc.
 * Tout ce qui est propre à TON serveur est centralisé ici.
 */

/** IDs des salons Discord (fournis) */
export const CHANNELS = {
  // --- Salons STAFF : sur le NOUVEAU Discord staff (le bot doit y être invité) ---
  absences: '1548684777941372948',
  archivesAbsence: '1548691590321668137',
  ticketStaff: '1548691307600412783',
  archivesTicketStaff: '1548691693816119487', // transcripts des tickets STAFF
  trainModo: '1548688291941978112', // salon "train modo" : panneau + faux messages à modérer
  trainResultat: '1548688419121799238', // salon "résultats" : log des sanctions d'entraînement
  // Surveillance : sur le NOUVEAU Discord staff.
  surveillanceRespo: '1548689103149732013',
  surveillanceAdmin: '1548688857099145216',
  surveillanceStaff: '1548688673430708315',
  surveillanceSupermodo: '1559240232195588157', // surveillance dédiée des Super-Modérateurs
  // --- Salons du serveur COMMUNAUTÉ (principal) ---
  accueil: '1535380217257005148',
  ticketNormal: '1535383613263183883',
  archivesTicketNormal: '1553898063435927552', // transcripts des tickets JOUEURS -> salon staff (nouveau Discord)
  taverne: '1535347207195328652', // annonces de rank (public)
  generalStaff: '1535333104733003896', // annonces de rank (staff)
  lancerJeu: '1535350366382719037', // embed "lancer le jeu"
} as const;

/**
 * Rôles "présents partout" dans les tickets : peuvent répondre à TOUTES
 * les catégories même sans être explicitement listés.
 * (Fondateurs, Co-fondateurs, Responsables)
 */
export const TICKET_OMNIPRESENT_GRADES = ['fondateur', 'cofondateur', 'responsable'] as const;

/**
 * Rôles du NOUVEAU Discord staff (grade -> roleId sur le serveur staff).
 * Utilisés EN PLUS des rôles du serveur principal (getGrade().roleId) : le bot n'applique
 * que les rôles réellement présents sur le serveur où il agit -> aucun conflit entre les 2.
 * (Admin : à compléter quand l'ID sera fourni.)
 */
export const STAFF_GUILD_ROLE_IDS: Record<string, string> = {
  responsable: '1548681983050121477',
  admin: '1548682096090808495',
  supermodo: '1548682418926518384',
  dev: '1577750413497602058',
  modo_x: '1548682473150619648',
  modo: '1548682543161810995',
  modo_test: '1548682651983028355',
  betatesteur: '1548682710724116530',
  buildeur: '1548682782027550780',
};

/** ID du NOUVEAU serveur Discord staff (pour y déployer aussi les commandes slash). */
export const STAFF_GUILD_ID = '1548681178771623948';

/**
 * Rôles "TAG" du Discord staff, donnés EN PLUS du rôle de grade, selon le grade :
 *  - modo  : si le membre a Modo / Modo Test / Modo X
 *  - op    : si le membre est Admin
 *  - staff : pour tous les autres grades staff
 * (Super modo : à ajouter plus tard.) Réconciliés : le tag suit le grade et part
 * automatiquement quand le membre n'a plus de grade de la catégorie.
 */
export const STAFF_TAG_ROLE_IDS = {
  modo: '1548682937560600737',
  op: '1548682958225809408',
  staff: '1548682889757986846',
} as const;

/**
 * Catégories de tickets STAFF (salon ticketStaff).
 * `allowedGrades` = grades autorisés à voir/répondre (EN PLUS des omniprésents).
 */
export const TICKET_CATEGORIES_STAFF = [
  {
    id: 'divers_staff',
    label: 'Divers',
    description: 'Ticket général (bug, question, erreur…)',
    emoji: '📩',
    allowedGrades: ['modo', 'admin'],
  },
  {
    id: 'besoin_responsable_staff',
    label: 'Besoin Responsable',
    description: 'Réservé aux responsables',
    emoji: '🗣️',
    allowedGrades: [], // uniquement responsables (via omniprésents)
    onlyOmnipresent: true,
  },
] as const;

/**
 * Catégories de tickets JOUEURS (salon ticketNormal).
 */
export const TICKET_CATEGORIES_NORMAL = [
  {
    // Accès : Modo t, Modo, Modo X, SM, Admin (+ omniprésents : Resp, Co-fonda, Fonda)
    id: 'question_gameplay',
    label: 'Question Gameplay',
    description: 'Une question sur le jeu',
    emoji: '🎮',
    allowedGrades: ['modo_test', 'modo', 'modo_x', 'supermodo', 'admin'],
  },
  {
    // Accès : SM, Admin, Dev (+ omniprésents : Resp, Co-fonda, Fonda)
    id: 'bug_report_normal',
    label: 'Bug Report',
    description: 'Signaler un bug',
    emoji: '🐛',
    allowedGrades: ['supermodo', 'admin', 'dev'],
  },
  {
    // Accès : SM, Admin (+ omniprésents : Resp, Co-fonda, Fonda)
    id: 'question_sanction',
    label: 'Question Sanction',
    description: 'Une question sur une sanction',
    emoji: '⚖️',
    allowedGrades: ['supermodo', 'admin'],
  },
  {
    // Accès : SM, Admin (+ omniprésents : Resp, Co-fonda, Fonda)
    id: 'remboursement',
    label: 'Remboursement',
    description: 'Demande de remboursement',
    emoji: '💰',
    allowedGrades: ['supermodo', 'admin'],
  },
  {
    // Accès : SM, Admin (+ omniprésents : Resp, Co-fonda, Fonda)
    id: 'autres',
    label: 'Autres',
    description: 'Toute autre demande',
    emoji: '📩',
    allowedGrades: ['supermodo', 'admin'],
  },
] as const;

export type TicketCategory =
  | (typeof TICKET_CATEGORIES_STAFF)[number]
  | (typeof TICKET_CATEGORIES_NORMAL)[number];

// Rôle "transverse" du staff, en plus du grade. C'est l'UN OU l'AUTRE :
/** Staff SOUS responsable (modo/dev/build/com/admin/beta) → ce rôle */
export const STAFF_ROLE_ID = '1535321928477446196';
/** Staff À PARTIR de responsable → ce rôle (à la place de STAFF_ROLE_ID) */
export const RESP_PLUS_ROLE_ID = '1535324397768806500';

/** ID Discord du propriétaire (ixtazzking) — seul autorisé pour /blockfull */
export const OWNER_DISCORD_ID = '1098211189059756115';

/** Couleur de marque du bot X.O (embeds génériques) */
export const BRAND_COLOR = 0x2b2d31; // gris Discord (bord d'embed discret, style EmeriaMC)

/** Rôle donné à l'arrivée (accès à un seul salon, tant que la source n'est pas choisie). */
export const ROLE_INCONNU = '1538983147473993778';

/** "Comment as-tu connu EmeriaMC ?" — options du menu d'entrée + libellés des stats. */
export const ENTRY_SOURCES: { value: string; label: string; emoji: string }[] = [
  { value: 'bouche', label: 'Bouche à oreille', emoji: '🗣️' },
  { value: 'staff', label: "Demande d'un staff", emoji: '🛡️' },
  { value: 'invite', label: 'Invitation Discord', emoji: '💌' },
  { value: 'tag', label: 'Tags Discord', emoji: '🏷️' },
  { value: 'site', label: 'Site internet', emoji: '🌐' },
  { value: 'event', label: 'Un event', emoji: '🎉' },
  { value: 'forum', label: 'Un forum', emoji: '💬' },
  { value: 'vote', label: 'Un site de vote', emoji: '🗳️' },
  { value: 'video', label: 'Une vidéo', emoji: '🎬' },
  { value: 'tiktok', label: 'TikTok / Shorts', emoji: '📱' },
  { value: 'reseau', label: 'Un autre réseau', emoji: '🔗' },
  { value: 'autre', label: 'Autre', emoji: '✨' },
];

/* =========================================================================
 * RP (Jeu de Rôle) — système SÉPARÉ des grades staff.
 * ========================================================================= */

/** Grades RP (grade en jeu + rôle Discord). Gérés dans la section RP des cartes staff. */
export const RP_GRADES: Record<string, { key: string; label: string; color: string; roleId: string }> = {
  necromancien: { key: 'necromancien', label: 'Nécromancien', color: '6b21a8', roleId: '1552728951686832158' },
  mage: { key: 'mage', label: 'Mage', color: '3b82f6', roleId: '1552728910314348595' },
};

/** Rôle Discord "RP" générique (donné à tout membre ayant un grade RP). */
export const RP_ROLE_ID = '1549513477670838353';

/**
 * Grade INTERNE de gestion RP posé sur une carte Staff (OPResp.RP).
 * Ne s'affiche nulle part (ni effectif, ni tab, ni équipe) : il donne juste
 * l'accès à la gestion RP (voir la catégorie RP, poser des warn/blame RP…).
 * Assignable UNIQUEMENT par admin et au-dessus.
 */
export const OPRESP_RP_KEY = 'opresp_rp';
export const OPRESP_RP_LABEL = 'OPResp. RP';
export const OPRESP_RP_COLOR = '9b59ff';

/**
 * Dispatching : le Responsable Com (opresp_com) peut poser le rôle "didi com" sur le SERVEUR Discord Com,
 * et le Responsable RP (opresp_rp) le rôle "didi rp" sur le SERVEUR Discord RP. Les IDs des serveurs
 * (guilds) sont fournis au bot via les variables d'env ci-dessous (serveurs séparés du staff).
 */
export const DISPATCH = {
  com: { roleId: '1552735838062911650', guildEnv: 'DISCORD_COM_GUILD_ID', managerGrade: 'opresp_com', label: 'Com' },
  rp: { roleId: '1552732934098911262', guildEnv: 'DISCORD_RP_GUILD_ID', managerGrade: 'opresp_rp', label: 'RP' },
} as const;
export type DispatchSide = keyof typeof DISPATCH;

/** IDs des serveurs Discord Com et RP (séparés du staff/communauté). Fournis en dur
 *  pour ne pas dépendre des variables d'env (souvent absentes), avec override possible
 *  via DISCORD_COM_GUILD_ID / DISCORD_RP_GUILD_ID. */
export const COM_GUILD_ID = '1552735625260834969';
export const RP_GUILD_ID = '1552731546392199258';

/**
 * Rôles posés AUTOMATIQUEMENT sur les serveurs Discord Com et RP à chaque rank/derank
 * d'une carte staff (EN PLUS de la communauté/staff, qui ne sont pas touchés ici).
 *  - byGrade : si la carte contient ce grade, on donne ces rôles sur ce serveur.
 *  - opRole  : donné si le staff est "OP" (Super-Modérateur ou Admin).
 * Réconcilié : on ne touche QU'À ces rôles ; retirés automatiquement au derank.
 */
export const EXTERNAL_GUILD_ROLES: Record<
  'com' | 'rp',
  { guildId: string; byGrade: Record<string, string[]>; opRole?: string; adminRole?: string }
> = {
  com: {
    guildId: COM_GUILD_ID,
    byGrade: {
      opresp_com: ['1552735838062911650', '1552736014966194216'], // Responsable Com + tag Com
      resp_com: ['1552735838062911650', '1552736014966194216'], // Resp. Com (spécialisé) : même rôle
      com: ['1558565320011288697', '1552736014966194216'], // Communication/Graphiste + tag Com
      responsable: ['1558565156571578380'], // Responsable (rôle "responsable" sur la Com)
    },
    opRole: '1552735930220159088', // SM / Admin -> OP sur la Com
    adminRole: '1558869058185859093', // Admin UNIQUEMENT -> rôle Admin sur la Com (en plus de l'OP)
  },
  rp: {
    guildId: RP_GUILD_ID,
    byGrade: {
      opresp_rp: ['1552732934098911262', '1552733672753336340'], // Responsable RP + tag RP
      responsable: ['1581790921492537547'], // Responsable (rôle "responsable" sur le RP)
    },
    opRole: '1552733038625030194', // SM / Admin -> OP sur le RP
    adminRole: '1581795096406393114', // Admin UNIQUEMENT -> rôle Admin sur le RP (en plus de l'OP)
  },
};

/**
 * Emojis Discord "logo de grade" (clé de LOGO -> NOM de l'emoji custom sur le serveur).
 * ⚠️ Indexé par la clé de LOGO (voir gradeLogoKey) : modo_test / modo_x partagent LogoModo,
 * les resp spécialisés partagent LogoResp. Le bot résout l'emoji par ce NOM dans le serveur
 * (pas d'ID en dur, comparaison souple sans accents/underscores). S'il n'est pas trouvé,
 * rien ne s'affiche (pas de plantage). Ex : /dmdfinish -> "Cordialement, Pseudo <logo>".
 * Noms tels qu'uploadés sur le Discord EmeriaMC.
 */
/**
 * Repli pseudo IN-GAME pour les fondateurs SANS carte staff (username Discord -> pseudo IG).
 * Utilisé uniquement quand aucune carte staff n'existe (ex : /dmdfinish). Clé en minuscule.
 */
export const FOUNDER_IG_PSEUDO: Record<string, string> = {
  orionyx84: 'Orionyx84',
  ilian0800: 'Xtazzking',
};

export const STAFF_GRADE_EMOJI: Record<string, string> = {
  fondateur: 'LogoFondateur',
  cofondateur: 'LogoCF',
  responsable: 'LogoResp',
  admin: 'LogoAdmin',
  supermodo: 'logo_super_modo',
  dev: 'LogoDev',
  buildeur: 'LogoBuildeur',
  com: 'LogoCom',
  modo: 'LogoModo',
  betatesteur: 'LogoBetaTest',
  joueur: 'Logojoueur',
};
