import type { Client, Guild, GuildMember, TextChannel } from 'discord.js';
import { db, hasDatabase } from '@xo/db';
import {
  ALL_GRADES,
  GRADE_JOUEUR,
  GRADES,
  STAFF_ROLE_ID,
  RESP_PLUS_ROLE_ID,
  STAFF_GUILD_ID,
  STAFF_GUILD_ROLE_IDS,
  STAFF_TAG_ROLE_IDS,
  CHANNELS,
  getGrade,
  staffNickname,
  isFounderTier,
  RP_GRADES,
  RP_ROLE_ID,
  DISPATCH,
  EXTERNAL_GUILD_ROLES,
} from '@xo/shared';
import { ENV } from '../env.js';
import { publishEffectif } from '../lib/effectifPublish.js';
import { logSurveillance } from '../lib/surveillance.js';
import { autoArchiveExpired } from '../lib/absenceArchive.js';
import { reconcileServerTimer } from '../lib/serverTimer.js';

interface PendingAction {
  id: string;
  type: string; // 'staff.apply' | 'staff.remove'
  discord_tag: string;
  minecraft_pseudo: string;
  grades: string[];
  actor: string | null; // pseudo site de l'auteur (surveillance)
  actor_grade: string | null; // grade site de l'auteur → salon de surveillance
  announce: boolean; // true = poster les félicitations (promotion/création)
}

let running = false;

/** Démarre le worker : applique les actions du site sur Discord (toutes les 5s) */
export function startPendingActionsWorker(client: Client): void {
  if (!hasDatabase()) {
    console.log('[worker] pas de base → worker désactivé');
    return;
  }
  console.log('[worker] pending_actions démarré (5s)');
  setInterval(() => {
    tick(client).catch((e) => console.error('[worker]', e));
    // Suit l'état du timer Bytenut en base (reset/modif depuis le site)
    reconcileServerTimer(client).catch((e) => console.error('[bytenut]', e));
  }, 5000);
  // Rafraîchit l'effectif régulièrement (absences, changements) — auto-actualisation
  setInterval(() => {
    publishEffectif(client).catch((e) => console.error('[effectif]', e));
  }, 60_000);
  // Archivage AUTOMATIQUE des absences expirées (toutes les 5 min + au démarrage)
  const archive = () => autoArchiveExpired(client).catch((e) => console.error('[auto-archive]', e));
  setTimeout(archive, 15_000);
  setInterval(archive, 300_000);
}

async function tick(client: Client): Promise<void> {
  if (running) return;
  running = true;
  try {
    const actions = await db()<PendingAction[]>`
      select id, type, discord_tag, minecraft_pseudo, grades, actor, actor_grade, announce
      from pending_actions where status = 'pending' order by created_at asc limit 10
    `;
    if (actions.length === 0) return;

    const guild = await client.guilds.fetch(ENV.DISCORD_GUILD_ID).catch(() => null);
    if (!guild) return;

    for (const a of actions) {
      try {
        await processAction(client, guild, a);
        await db()`update pending_actions set status='done', processed_at=now() where id=${a.id}`;
        await logStaffSurveillance(client, a);
        // Messages auto de félicitations/départ désactivés (demande du proprio)
        void announceStaffChange;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await db()`update pending_actions set status='error', error=${msg}, processed_at=now() where id=${a.id}`;
        console.error('[worker] action échouée', a.id, msg);
      }
    }
    // Rafraîchit l'effectif après chaque lot traité (reflète les changements)
    await publishEffectif(client).catch(() => {});
  } finally {
    running = false;
  }
}

const exists = (guild: Guild, id: string | null): id is string =>
  !!id && guild.roles.cache.has(id);

async function findMember(guild: Guild, tag: string): Promise<GuildMember | null> {
  const identifier = tag.trim().replace(/^@/, '');
  if (/^\d{17,20}$/.test(identifier)) {
    return guild.members.fetch(identifier).catch(() => null);
  }
  const query = identifier.replace(/#\d{4}$/, '');
  if (!query) return null;
  const res = await guild.members.fetch({ query, limit: 10 }).catch(() => null);
  if (!res) return null;
  const match = identifier.toLowerCase();
  return res.find((m) => (query === identifier ? m.user.username : m.user.tag).toLowerCase() === match) ?? null;
}

/** IDs de rôle possibles d'un grade, tous serveurs confondus (principal + staff). */
function allRoleIdsForGrade(gradeKey: string): string[] {
  return [getGrade(gradeKey).roleId, STAFF_GUILD_ROLE_IDS[gradeKey]].filter(
    (r): r is string => !!r,
  );
}

/**
 * Rôles-TAG du Discord staff, CUMULATIFS (plusieurs possibles) :
 *  - staff : TOUS les staff, quel que soit le grade ;
 *  - modo  : EN PLUS, si Modo / Modo Test / Modo X ;
 *  - op    : EN PLUS, si Admin ou Super-Modérateur.
 * Renvoie [] si le membre n'a aucun grade.
 */
function desiredTagRoles(grades: string[]): string[] {
  if (grades.length === 0) return [];
  const tags: string[] = [STAFF_TAG_ROLE_IDS.staff]; // tag staff pour tout le monde
  if (grades.some((g) => g === 'modo' || g === 'modo_test' || g === 'modo_x'))
    tags.push(STAFF_TAG_ROLE_IDS.modo);
  if (grades.includes('admin') || grades.includes('supermodo'))
    tags.push(STAFF_TAG_ROLE_IDS.op);
  return tags;
}

async function processAction(client: Client, guild: Guild, a: PendingAction): Promise<void> {
  // DISPATCHING : pose/retire le rôle "didi" sur le serveur Com ou RP (serveurs séparés du staff).
  if (a.type.startsWith('dispatch.')) {
    const [, side, op] = a.type.split('.'); // dispatch.<com|rp>.<add|remove>
    const conf = DISPATCH[side as keyof typeof DISPATCH];
    if (!conf) throw new Error(`Dispatch inconnu: ${a.type}`);
    const guildId = side === 'com' ? ENV.DISCORD_COM_GUILD_ID : ENV.DISCORD_RP_GUILD_ID;
    if (!guildId) throw new Error(`Serveur Discord ${side} non configuré (env ${conf.guildEnv}).`);
    const target = await client.guilds.fetch(guildId).catch(() => null);
    if (!target) throw new Error(`Serveur ${side} introuvable (le bot y est-il ?).`);
    const dm = await findMember(target, a.discord_tag);
    if (!dm) throw new Error(`Membre introuvable sur le serveur ${side}: ${a.discord_tag}`);
    if (op === 'add') await dm.roles.add(conf.roleId, 'Dispatching (panel)');
    else await dm.roles.remove(conf.roleId, 'Dispatching (panel)');
    return;
  }

  // GRADE AFFILIÉ : pose/retire le rôle Discord affilié sur le serveur communauté.
  // Le grade EN JEU (LuckPerms) est appliqué côté site ; ici on ne gère QUE le rôle Discord.
  if (a.type.startsWith('affilie.')) {
    const op = a.type.split('.')[1]; // add | remove
    const ROLE_AFFILIE = '1579190304597348352';
    const am = await findMember(guild, a.discord_tag);
    if (!am) throw new Error(`Membre Discord introuvable (affilié): ${a.discord_tag}`);
    if (op === 'add') await am.roles.add(ROLE_AFFILIE, 'Grade affilié (panel)');
    else await am.roles.remove(ROLE_AFFILIE, 'Grade affilié (panel)');
    return;
  }

  const member = await findMember(guild, a.discord_tag);
  if (!member) throw new Error(`Membre Discord introuvable: ${a.discord_tag}`);

  // Actions RP : on ne touche QU'AUX rôles RP (Nécromancien/Mage + rôle RP générique).
  if (a.type === 'rp.apply' || a.type === 'rp.remove') {
    await reconcileRpRoles(guild, member, a.type === 'rp.apply' ? a.grades : []);
    return;
  }

  // Mémorise le discord_id du staff (sert à lier les absences → effectif)
  await db()`
    update staff set discord_id = ${member.id}
    where lower(discord_tag) = lower(${a.discord_tag}) and active = true
  `.catch(() => {});

  // Serveur COMMUNAUTÉ : rôles appliqués ici.
  await reconcileGuildRoles(guild, member, a);

  // Serveur STAFF : mêmes grades, avec les rôles PROPRES au serveur staff.
  // On ne touche qu'aux rôles réellement présents sur chaque serveur -> aucun conflit,
  // et si le membre n'est pas (encore) sur le Discord staff on ignore silencieusement.
  if (STAFF_GUILD_ID && STAFF_GUILD_ID !== guild.id) {
    const staffGuild = await client.guilds.fetch(STAFF_GUILD_ID).catch(() => null);
    if (staffGuild) {
      const staffMember = await findMember(staffGuild, a.discord_tag).catch(() => null);
      if (staffMember) {
        await reconcileGuildRoles(staffGuild, staffMember, a).catch((e) =>
          console.error('[worker] rôles Discord staff échoués', e),
        );
        // Retrait TOTAL du staff -> on l'expulse du Discord staff (seulement celui-là).
        // Jamais le propriétaire du serveur ; échoue en silence si le bot n'a pas le droit.
        if (a.type === 'staff.remove' && staffMember.id !== staffGuild.ownerId) {
          await staffMember.kick('Retrait du staff (site)').catch((e) =>
            console.error('[worker] expulsion Discord staff échouée', e instanceof Error ? e.message : e),
          );
        }
      }
    }
  }

  // Grades internes (Responsable RP / Com) : rôle Discord posé sur le serveur qui le possède,
  // où que soit ce serveur (no-op si le bot n'y est pas).
  await reconcileInternalRolesAnywhere(client, a).catch((e) =>
    console.error('[worker] rôles grades internes échoués', e),
  );

  // Serveurs Discord COM et RP : rôles Resp Com/RP, tags, Responsable, OP (SM/Admin), graphiste.
  await reconcileExternalGuilds(client, a).catch((e) =>
    console.error('[worker] rôles com/rp échoués', e),
  );
}

/**
 * Réconcilie les rôles des serveurs Discord COM et RP (séparés du staff/communauté) à
 * chaque rank/derank. Pour chaque serveur : calcule les rôles voulus d'après les grades,
 * et pose/retire UNIQUEMENT les rôles gérés par ce système (EXTERNAL_GUILD_ROLES). Ne touche
 * ni la communauté ni le jeu. No-op si le bot n'est pas sur le serveur ou si le membre n'y est pas.
 */
async function reconcileExternalGuilds(client: Client, a: PendingAction): Promise<void> {
  const grades = a.type === 'staff.remove' ? [] : a.grades;
  const isOp = grades.includes('supermodo') || grades.includes('admin'); // "OP" = SM ou Admin
  const isAdmin = grades.includes('admin'); // rôle Admin dédié : admin UNIQUEMENT
  for (const side of ['com', 'rp'] as const) {
    const conf = EXTERNAL_GUILD_ROLES[side];
    const envId = side === 'com' ? ENV.DISCORD_COM_GUILD_ID : ENV.DISCORD_RP_GUILD_ID;
    const guildId = envId || conf.guildId;
    if (!guildId) continue;
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) continue; // bot pas présent sur ce serveur
    const member = await findMember(guild, a.discord_tag).catch(() => null);
    if (!member) continue; // membre pas (encore) sur ce serveur

    // Rôles voulus d'après les grades + OP.
    const desired = new Set<string>();
    for (const [g, roles] of Object.entries(conf.byGrade)) {
      if (grades.includes(g)) for (const r of roles) desired.add(r);
    }
    if (isOp && conf.opRole) desired.add(conf.opRole);
    if (isAdmin && conf.adminRole) desired.add(conf.adminRole);

    // Tous les rôles gérés par ce système sur ce serveur (pour retirer ce qui ne doit plus y être).
    const managed = new Set<string>();
    for (const roles of Object.values(conf.byGrade)) for (const r of roles) managed.add(r);
    if (conf.opRole) managed.add(conf.opRole);
    if (conf.adminRole) managed.add(conf.adminRole);

    for (const roleId of managed) {
      if (!exists(guild, roleId)) continue; // rôle absent de ce serveur -> on ignore
      const has = member.roles.cache.has(roleId);
      if (desired.has(roleId) && !has) {
        await member.roles.add(roleId, `Grade staff ${side} (site)`).catch(() => {});
      } else if (!desired.has(roleId) && has) {
        await member.roles.remove(roleId, `MAJ staff ${side} (site)`).catch(() => {});
      }
    }

    // Renommage Com/RP : "OP│pseudo" pour les OP (SM/Admin), sinon le pseudo nu (blaze de base).
    // On ne touche pas aux fondateurs (comme sur la communauté).
    if (!grades.some(isFounderTier)) {
      await setNick(member, isOp ? `OP│${a.minecraft_pseudo}` : a.minecraft_pseudo);
    }
  }
}

/**
 * Réconcilie les rôles d'UN serveur : le membre doit avoir EXACTEMENT les rôles voulus.
 * Ne manipule que les rôles réellement présents sur `guild` (les IDs des autres serveurs
 * sont filtrés par `exists`), donc la même logique marche pour le communautaire et le staff.
 */
/**
 * Grades INTERNES dont le rôle Discord vit sur un AUTRE serveur (ni communauté ni staff) :
 * Responsable RP, Responsable Com. On cherche le rôle sur TOUS les serveurs où le bot est
 * présent et on l'ajoute/retire là-bas. No-op si le bot n'est pas sur le serveur en question
 * (Discord interdit de toucher aux rôles d'un serveur dont le bot n'est pas membre).
 */
async function reconcileInternalRolesAnywhere(client: Client, a: PendingAction): Promise<void> {
  const internal = Object.values(ALL_GRADES).filter((g) => g.internal && g.roleId);
  if (internal.length === 0) return;
  const wanted = new Set(a.type === 'staff.remove' ? [] : a.grades);
  for (const g of internal) {
    const roleId = g.roleId as string;
    const guild = client.guilds.cache.find((gd) => gd.roles.cache.has(roleId));
    if (!guild) continue; // bot pas présent sur ce Discord -> impossible, on ignore
    const member = await findMember(guild, a.discord_tag).catch(() => null);
    if (!member) continue;
    const has = member.roles.cache.has(roleId);
    const want = wanted.has(g.key);
    if (want && !has) await member.roles.add(roleId, 'Grade interne (site)').catch(() => {});
    else if (!want && has) await member.roles.remove(roleId, 'Retrait grade interne (site)').catch(() => {});
  }
}

/** Applique/retire UNIQUEMENT les rôles RP (Nécromancien/Mage + rôle RP générique). */
async function reconcileRpRoles(guild: Guild, member: GuildMember, grades: string[]): Promise<void> {
  const wanted = new Set<string>();
  for (const g of grades) {
    const r = RP_GRADES[g]?.roleId ?? null;
    if (exists(guild, r)) wanted.add(r);
  }
  if (grades.length > 0 && exists(guild, RP_ROLE_ID)) wanted.add(RP_ROLE_ID); // rôle RP générique
  const allRp = [...Object.values(RP_GRADES).map((g) => g.roleId), RP_ROLE_ID].filter(
    (id): id is string => exists(guild, id),
  );
  for (const id of allRp) {
    const has = member.roles.cache.has(id);
    if (wanted.has(id) && !has) await member.roles.add(id).catch(() => {});
    else if (!wanted.has(id) && has) await member.roles.remove(id).catch(() => {});
  }
}

async function reconcileGuildRoles(guild: Guild, member: GuildMember, a: PendingAction): Promise<void> {
  const joueur = GRADE_JOUEUR.roleId;
  const isStaffGuild = guild.id === STAFF_GUILD_ID;
  const tagRoleIds = Object.values(STAFF_TAG_ROLE_IDS) as string[];

  if (a.type === 'staff.remove') {
    const toRemove = [
      ...Object.values(ALL_GRADES).flatMap((g) => allRoleIdsForGrade(g.key)),
      STAFF_ROLE_ID,
      RESP_PLUS_ROLE_ID,
      ...(isStaffGuild ? tagRoleIds : []), // Discord staff : on retire aussi les tags
    ].filter((id): id is string => exists(guild, id) && member.roles.cache.has(id));
    if (toRemove.length) await member.roles.remove(toRemove, 'Retrait du staff (site)');
    if (exists(guild, joueur) && !member.roles.cache.has(joueur))
      await member.roles.add(joueur, 'Retour joueur');
    // Communauté : on remet le pseudo nu (sans préfixe de grade).
    if (!isStaffGuild) await setNick(member, a.minecraft_pseudo);
    return;
  }

  // staff.apply — rôles de grade voulus (principal + staff), filtrés à ce serveur
  const desired = new Set<string>();
  for (const g of a.grades) {
    for (const id of allRoleIdsForGrade(g)) if (exists(guild, id)) desired.add(id);
  }
  // Le grade Communication n'est pas du staff sur la communauté : il ne donne jamais le rôle Staff général.
  // Un membre qui est à la fois Communication et un vrai grade staff (Modo, Admin…) garde le rôle Staff via cet autre grade.
  const staffGrades = a.grades.filter((g) => g !== 'com');
  if (staffGrades.length) {
    const highest = Math.max(0, ...staffGrades.map((g) => getGrade(g).level));
    const transverse = highest >= GRADES.responsable.level ? RESP_PLUS_ROLE_ID : STAFF_ROLE_ID;
    if (exists(guild, transverse)) desired.add(transverse);
  }

  // Discord STAFF : tags cumulatifs (staff pour tous + modo + op) en plus des rôles de grade.
  if (isStaffGuild) {
    for (const tag of desiredTagRoles(a.grades)) if (exists(guild, tag)) desired.add(tag);
  }

  // Les rôles fondateurs ne sont retirés que si la modification les a explicitement retirés de la fiche.
  const removedFounderGrades = a.actor_grade === 'fondateur' && a.type.startsWith('staff.apply.remove.')
    ? a.type.slice('staff.apply.remove.'.length).split('.')
    : [];
  const managed = [
    ...Object.values(ALL_GRADES)
      .filter((g) => !isFounderTier(g.key) || removedFounderGrades.includes(g.key))
      .flatMap((g) => allRoleIdsForGrade(g.key)),
    STAFF_ROLE_ID,
    RESP_PLUS_ROLE_ID,
    joueur,
    ...(isStaffGuild ? tagRoleIds : []), // les 3 tags sont réconciliés (seul le bon reste)
  ].filter((id): id is string => exists(guild, id));

  const toAdd = [...desired].filter((id) => !member.roles.cache.has(id));
  const toRemove = managed.filter((id) => !desired.has(id) && member.roles.cache.has(id));
  if (toAdd.length) await member.roles.add(toAdd, 'Grade staff (site)');
  if (toRemove.length) await member.roles.remove(toRemove, 'MAJ staff (site)');

  // Communauté : renomme le pseudo "<abbrev du grade> | <pseudoMC>" (ex: "M | Faiko2004").
  // Exception : on NE touche PAS au pseudo des fondateurs / co-fondateurs.
  if (!isStaffGuild && !a.grades.some(isFounderTier))
    await setNick(member, staffNickname(a.grades, a.minecraft_pseudo));
}

/** Renomme un membre, en silence si le bot n'a pas les droits (owner, hiérarchie des rôles…). */
async function setNick(member: GuildMember, nick: string): Promise<void> {
  if ((member.nickname ?? member.user.username) === nick) return; // déjà bon
  try {
    await member.setNickname(nick, 'Pseudo staff (site)');
  } catch (e) {
    console.warn('[worker] renommage impossible', member.user.username, e instanceof Error ? e.message : e);
  }
}

/** Messages automatiques de rank / départ (taverne + général staff) */
async function announceStaffChange(client: Client, a: PendingAction): Promise<void> {
  // Apply : on n'annonce que sur une promotion/création (pas un simple retrait de grade)
  if (a.type.startsWith('staff.apply') && !a.announce) return;
  const pseudo = a.minecraft_pseudo;
  const taverne = await client.channels.fetch(CHANNELS.taverne).catch(() => null);
  const staffCh = await client.channels.fetch(CHANNELS.generalStaff).catch(() => null);

  if (a.type === 'staff.remove') {
    if (taverne?.isTextBased())
      await (taverne as TextChannel).send(`Merci à **${pseudo}** pour son travail dans le staff.`);
    if (staffCh?.isTextBased())
      await (staffCh as TextChannel).send(
        `Un grand merci à **${pseudo}** qui part vers de plus belles aventures !`,
      );
    return;
  }

  if (a.grades.length === 0) return;
  let top = a.grades[0]!;
  for (const g of a.grades) if (getGrade(g).level > getGrade(top).level) top = g;
  const grade = getGrade(top).label;

  if (taverne?.isTextBased())
    await (taverne as TextChannel).send(`Félicitations à **${pseudo}** qui passe **${grade}** !`);
  if (staffCh?.isTextBased())
    await (staffCh as TextChannel).send(
      `Félicitations à **${pseudo}** qui passe **${grade}**, accueillez-le comme il se doit !`,
    );
}

/** Surveillance d'une action staff faite DEPUIS LE SITE (auteur = pseudo site). */
async function logStaffSurveillance(client: Client, a: PendingAction): Promise<void> {
  if (!a.actor || !a.actor_grade) return;
  const cat = getGrade(a.actor_grade).surveillance;
  if (cat === 'none') return; // actions des fonda/co-fonda non surveillées
  await logSurveillance(client, {
    category: cat,
    action: a.type === 'staff.remove' ? 'Retrait du staff' : 'Grade staff mis à jour',
    actor: a.actor,
    target: a.minecraft_pseudo,
    source: 'site',
    fields: a.grades.length
      ? [{ name: 'Grades', value: a.grades.map((g) => getGrade(g).label).join(', ') }]
      : undefined,
  });
}
