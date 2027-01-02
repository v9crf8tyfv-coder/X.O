import { db } from '@xo/db';
import { findById, highestGrade, type Account } from './accounts';
import { getGrade } from '@xo/shared';
import { canAssignGrade } from './staffGradePolicy';
import { syncGradeToGame, resetGradeInGame } from './luckpermsSync';

export interface StaffRecord {
  id: string;
  type: string; // 'warn' | 'blame' | 'note'
  reason: string | null;
  issued_by: string | null;
  created_at: string;
}

export interface Staff {
  id: string;
  pseudo: string; // pseudo Minecraft (IG) — sert à l'effectif
  discord_tag: string;
  site_username: string | null;
  grades: string[];
  is_absent: boolean;
  protected_chief?: boolean;
  records: StaffRecord[];
}

/** Liste des staffs actifs, avec leurs dossiers (warns/blames/notes) */
export async function listStaff(): Promise<Staff[]> {
  const staff = await db()<Omit<Staff, 'records'>[]>`
    select s.id::text as id, s.pseudo, s.discord_tag, s.site_username, s.grades, s.is_absent,
           exists (
             select 1 from accounts a
             left join site_accounts sa on sa.id = a.emeria_account_id
             where a.is_founder_chief and (
               lower(coalesce(sa.username, a.username)) = lower(s.site_username)
               or lower(coalesce(sa.mc_name, a.minecraft_pseudo)) = lower(s.pseudo)
             )
           ) as protected_chief
    from staff s where s.active = true
    order by s.created_at asc
  `;
  if (staff.length === 0) return [];
  const ids = staff.map((s) => s.id);
  const records = await db()<(StaffRecord & { staff_id: string })[]>`
    select id::text as id, staff_id::text as staff_id, type, reason, issued_by,
           to_char(created_at at time zone 'Europe/Paris', 'DD/MM/YYYY HH24:MI') as created_at
    from staff_records where staff_id::text = any(${ids}::text[]) order by created_at desc
  `;
  return staff.map((s) => ({
    ...s,
    records: records.filter((r) => r.staff_id === s.id),
  }));
}

export async function countRemovedStaff(): Promise<number> {
  const [row] = await db()<{ count: number }[]>`
    select count(*)::int as count from staff where active = false
  `;
  return row.count;
}

/** Cherche un staff actif par tag Discord OU pseudo (pour éviter les doublons) */
export async function findActiveStaff(discordTag: string, pseudo: string, excludeId?: string): Promise<Staff | null> {
  const rows = await db()<Omit<Staff, 'records'>[]>`
    select id::text as id, pseudo, discord_tag, site_username, grades, is_absent
    from staff
    where active = true
      and id::text is distinct from ${excludeId ?? null}::text
      and (lower(discord_tag) = lower(${discordTag}) or lower(pseudo) = lower(${pseudo}))
    limit 1
  `;
  return rows[0] ? { ...rows[0], records: [] } : null;
}

export async function createStaff(params: {
  minecraftPseudo: string;
  discordTag: string;
  discordId?: string;
  siteUsername: string | null;
  grades: string[];
}): Promise<Staff> {
  const primary = highestGrade(params.grades);
  const rows = await db()<Omit<Staff, 'records'>[]>`
    insert into staff (pseudo, discord_tag, discord_id, site_username, primary_grade, grades)
    values (${params.minecraftPseudo}, ${params.discordTag}, ${params.discordId ?? null}, ${params.siteUsername},
            ${primary}, ${params.grades})
    returning id::text as id, pseudo, discord_tag, site_username, grades, is_absent
  `;
  return { ...rows[0]!, records: [] };
}

/** Met à jour les grades d'un staff (recalcule primary_grade) */
export async function setStaffGrades(
  id: string,
  grades: string[],
  identity?: { username: string; discordId?: string },
): Promise<void> {
  const primary = highestGrade(grades);
  await db()`
    update staff
    set grades = ${grades}, primary_grade = ${primary},
        site_username = coalesce(${identity?.username ?? null}, site_username),
        discord_id = coalesce(${identity?.discordId ?? null}, discord_id)
    where id = ${id}
  `;
}

/** Met à jour les INFOS d'une carte staff (pseudo IG, tag Discord, compte site). */
export async function updateStaffInfo(
  id: string,
  info: { pseudo: string; discordTag: string; siteUsername: string | null },
): Promise<void> {
  await db()`
    update staff
    set pseudo = ${info.pseudo},
        discord_id = case when lower(discord_tag) = lower(${info.discordTag}) then discord_id else null end,
        discord_tag = ${info.discordTag},
        site_username = ${info.siteUsername}
    where id::text = ${id} and active = true
  `;
}

export async function getStaff(id: string): Promise<Staff | null> {
  const rows = await db()<Omit<Staff, 'records'>[]>`
    select id::text as id, pseudo, discord_tag, site_username, grades, is_absent
    from staff where id::text = ${id} and active = true
  `;
  if (!rows[0]) return null;
  const records = await db()<StaffRecord[]>`
    select id, type, reason, issued_by,
           to_char(created_at at time zone 'Europe/Paris', 'DD/MM/YYYY HH24:MI') as created_at
    from staff_records where staff_id = ${id} order by created_at desc
  `;
  return { ...rows[0], records };
}

export async function addRecord(params: {
  staffId: string;
  type: 'warn' | 'blame' | 'note';
  reason: string;
  issuedBy: string;
}): Promise<void> {
  await db()`
    insert into staff_records (staff_id, type, reason, issued_by)
    values (${params.staffId}, ${params.type}, ${params.reason}, ${params.issuedBy})
  `;
}

export async function deleteRecord(recordId: string): Promise<void> {
  await db()`delete from staff_records where id = ${recordId}`;
}

/** Retire quelqu'un du staff (soft) → l'historique reste */
export async function removeStaff(id: string): Promise<Staff | null> {
  const rows = await db()<Omit<Staff, 'records'>[]>`
    update staff set active = false, removed_at = now()
    where id = ${id} returning id::text as id, pseudo, discord_tag, site_username, grades, is_absent
  `;
  // Carte staff retirée -> on efface aussi son temps de jeu (les fonda ne sont pas des cartes staff)
  if (rows[0]) {
    await db()`delete from playtime where lower(pseudo) = lower(${rows[0].pseudo})`.catch(() => {});
  }
  return rows[0] ? { ...rows[0], records: [] } : null;
}

/**
 * Synchronise l'accès SITE du compte lié (par pseudo site) sur des grades.
 * grades = [] → repasse joueur.
 */
// Comptes protégés : ne peuvent jamais être modifiés via la Gestion Staff/effectif
const PROTECTED = ['ixtazzking'];
export function isProtected(name: string | null | undefined): boolean {
  return !!name && PROTECTED.includes(name.toLowerCase());
}

export async function canManageStaffIdentity(
  actor: Account,
  siteUsername: string | null | undefined,
  pseudo: string,
): Promise<boolean> {
  if (isProtected(siteUsername) || isProtected(pseudo)) return false;
  const rows = await db()<{ id: string }[]>`
    select distinct a.id from accounts a
    left join site_accounts sa on sa.id = a.emeria_account_id
      or (a.emeria_account_id is null and sa.xo_account_id = a.id)
    where (sa.id is not null or a.emeria_account_id is null)
      and (
        lower(coalesce(sa.username, a.username)) = lower(${siteUsername ?? null})
        or lower(coalesce(sa.mc_name, a.minecraft_pseudo)) = lower(${pseudo})
      )
  `;
  const targets = await Promise.all(rows.map(({ id }) => findById(id)));
  return targets.every((target) => target && !target.is_founder_chief
    && target.site_grades.filter((grade) => grade === 'fondateur' || grade === 'cofondateur')
      .every((grade) => canAssignGrade(grade, getGrade(actor.site_grade).level, actor.is_founder_chief)));
}

/** Synchronise les grades secondaires du fondateur principal sans changer son statut. */
export async function setOwnFounderAccess(id: string, grades: string[]): Promise<void> {
  const withFounder = [...new Set(['fondateur', ...grades])];
  await db()`
    update accounts set site_grades = ${withFounder}, site_grade = 'fondateur', panel_access_override = null
    where id = ${id} and is_founder_chief and site_grade = 'fondateur'
  `;
}

export async function syncSiteAccess(
  siteUsername: string | null,
  grades: string[],
  minecraftPseudo: string | undefined,
  actor: Account,
): Promise<void> {
  if (!siteUsername && minecraftPseudo) {
    const matches = await db()<{ username: string }[]>`
      select username from site_accounts where lower(mc_name) = lower(${minecraftPseudo}) limit 2
    `;
    if (matches.length === 1) siteUsername = matches[0].username;
  }
  if (!siteUsername || isProtected(siteUsername)) return;
  const primary = highestGrade(grades);
  await db()`
    update accounts a set site_grades = ${grades}, site_grade = ${primary}, panel_access_override = null
    where not a.is_founder_chief
    and (a.site_grade <> 'fondateur' or ${canAssignGrade('fondateur', getGrade(actor.site_grade).level, actor.is_founder_chief)})
    and (a.site_grade <> 'cofondateur' or ${canAssignGrade('cofondateur', getGrade(actor.site_grade).level, actor.is_founder_chief)})
    and (exists (
      select 1 from site_accounts sa
      where lower(sa.username) = lower(${siteUsername})
        and (sa.id = a.emeria_account_id or (a.emeria_account_id is null and sa.xo_account_id = a.id))
    ) or (
      a.emeria_account_id is null and lower(a.username) = lower(${siteUsername})
      and not exists (
        select 1 from site_accounts sa
        where lower(sa.username) = lower(${siteUsername})
          and (sa.xo_account_id is not null or exists (
            select 1 from accounts linked where linked.emeria_account_id = sa.id
          ))
      )
    ))
  `;
}

/**
 * Met une action en file pour que le BOT l'applique (rôles Discord, IG plus tard,
 * effectif). type: 'staff.apply' | 'staff.remove'.
 */
export async function queueAction(params: {
  type: 'staff.apply' | 'staff.remove';
  discordTag: string | null | undefined;
  minecraftPseudo: string;
  grades: string[];
  prevGrades?: string[]; // grades AVANT l'action -> whitelist touchée seulement si le statut change
  actor: string; // pseudo SITE de celui qui fait l'action (surveillance)
  actorGrade: string; // son grade site (détermine le salon de surveillance)
  announce?: boolean; // true = poste le message de félicitations (promotion/création)
}): Promise<void> {
  const removedFounderGrades = ['fondateur', 'cofondateur'].filter((grade) =>
    params.prevGrades?.includes(grade) && !params.grades.includes(grade),
  );
  const actionType = params.type === 'staff.apply' && removedFounderGrades.length
    ? `staff.apply.remove.${removedFounderGrades.join('.')}`
    : params.type;
  const discordTag = typeof params.discordTag === 'string' ? params.discordTag.trim() : '';
  if (discordTag) {
    await db()`
      insert into pending_actions (type, discord_tag, minecraft_pseudo, grades, actor, actor_grade, announce)
      values (${actionType}, ${discordTag}, ${params.minecraftPseudo}, ${params.grades},
              ${params.actor}, ${params.actorGrade}, ${params.announce ?? false})
    `;
  }

  // Applique AUSSI le grade EN JEU (LuckPerms via MySQL). N'échoue jamais l'action.
  try {
    if (params.type === 'staff.remove') {
      await resetGradeInGame(params.minecraftPseudo);
    } else {
      await syncGradeToGame(params.minecraftPseudo, params.grades);
    }
  } catch (e) {
    console.error('[IG sync]', params.minecraftPseudo, e instanceof Error ? e.message : e);
  }

  // Whitelist IG : les grades à partir de Super-Modo (SM / Admin / Dev / Resp / Fonda / Cofonda)
  // sont TOUJOURS whitelistés -> ils peuvent jouer pendant une maintenance. Les autres (ou un
  // retrait total du staff) sont retirés de la whitelist.
  // On passe par le PONT CONSOLE IN-GAME (table ig_console, exécutée par EmeriaCore) et PAS par
  // RCON (souvent non configuré sur Vercel). Best-effort, n'échoue jamais l'action.
  // SEULS les vrais grades (SM / Admin / Dev / Resp / Fonda / Cofonda) comptent pour la whitelist.
  // Les grades INTERNES de dispatching (World Edit, Resp Com/RP…) n'y touchent PAS : on n'émet la
  // commande QUE si le statut whitelist CHANGE réellement (sinon ré-émission inutile à chaque grade).
  try {
    const WL = new Set(['supermodo', 'admin', 'dev', 'responsable', 'fondateur', 'cofondateur']);
    const realWl = (gs: string[]) => (gs || []).some((g) => WL.has(g));
    const keepNew = params.type !== 'staff.remove' && realWl(params.grades);
    const keepOld = realWl(params.prevGrades || []);
    if (keepNew !== keepOld) {
      const cmd = `whitelist ${keepNew ? 'add' : 'remove'} ${params.minecraftPseudo}`;
      await db()`create table if not exists ig_console (id bigserial primary key, cmd text not null, actor text, do_log boolean not null default false, processed boolean not null default false, created_at timestamptz not null default now())`;
      await db()`insert into ig_console (cmd, actor, do_log) values (${cmd}, ${'panel'}, false)`;
    }
  } catch (e) {
    console.error('[whitelist sync]', params.minecraftPseudo, e instanceof Error ? e.message : e);
  }

  // Google Sheet "listes staff" : à chaque RANK (pas de retrait), on ajoute le pseudo dans la
  // colonne de chaque grade qu'il a, avec la DATE du jour (le script ignore ce qui y est déjà).
  // Best-effort, n'échoue jamais le rank.
  if (params.type !== 'staff.remove') {
    try {
      const { pushRankToSheet } = await import('./sheetSync');
      await pushRankToSheet(params.minecraftPseudo, params.grades, true);
    } catch (e) {
      console.error('[sheet sync]', params.minecraftPseudo, e instanceof Error ? e.message : e);
    }
  }
}
