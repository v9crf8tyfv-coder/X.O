import crypto from 'crypto';
import { db } from '@xo/db';
import { getGrade } from '@xo/shared';
import bcrypt from 'bcryptjs';

export interface Account {
  id: string;
  username: string;
  site_grade: string; // grade "principal" = le plus haut de site_grades (accès)
  site_grades: string[];
  panel_access_override?: string[] | null;
  inherited_grades?: string[]; // TOUS les rôles d'accès site
  is_founder_chief: boolean;
  minecraft_pseudo: string | null;
  avatar_url: string | null;
  emeria_account_id?: number | null;
  emeria_username?: string | null;
  emeria_mc_uuid?: string | null;
  emeria_email?: string | null;
  emeria_discord_id?: string | null;
  emeria_discord_tag?: string | null;
}

const FOUNDER_CHIEFS = new Set(['xtazzking', 'orionyx84']);

/** Grade le plus élevé (par niveau) d'une liste, ou 'joueur' si vide */
export function highestGrade(grades: string[]): string {
  let best = 'joueur';
  let lvl = 0;
  for (const g of grades) {
    const l = getGrade(g).level;
    if (l > lvl) {
      lvl = l;
      best = g;
    }
  }
  return best;
}

function withPanelAccess<T extends Account>(account: T): T {
  let storedOverride: unknown = account.panel_access_override;
  // Les anciennes écritures pouvaient stocker un tableau JSON sous forme de chaîne.
  if (typeof storedOverride === 'string') {
    try {
      storedOverride = JSON.parse(storedOverride);
    } catch {
      storedOverride = null;
    }
  }
  const override = Array.isArray(storedOverride) && storedOverride.every((grade) => typeof grade === 'string')
    ? storedOverride as string[]
    : null;
  return {
    ...account,
    panel_access_override: override,
    inherited_grades: account.site_grades,
    site_grades: override ?? account.site_grades,
    site_grade: override ? highestGrade(override) : account.site_grade,
  };
}

/** Compte "public" renvoyé au client (jamais le hash) */
export function publicAccount(a: Account) {
  return {
    username: a.username,
    site_grade: a.site_grade,
    site_grades: a.site_grades ?? [],
    is_founder_chief: a.is_founder_chief,
    minecraft_pseudo: a.minecraft_pseudo,
    avatar_url: a.avatar_url,
    emeria_account_id: a.emeria_account_id ?? null,
    emeria_username: a.emeria_username ?? null,
    emeria_email: a.emeria_email ?? null,
    emeria_discord_id: a.emeria_discord_id ?? null,
    emeria_discord_tag: a.emeria_discord_tag ?? null,
  };
}

/** Vérifie un mot de passe Emeria (format salt:scryptHex) */
export function verifyEmeriaPassword(plain: string, stored: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  try {
    const [salt, hash] = stored.split(':');
    const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
    const a = Buffer.from(hash, 'hex');
    const b = Buffer.from(derived, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function findByUsername(
  username: string,
): Promise<(Account & { password_hash: string }) | null> {
  const rows = await db()<(Account & { password_hash: string })[]>`
    select a.id, a.username, a.password_hash, a.site_grade, a.site_grades, a.is_founder_chief,
           a.minecraft_pseudo, a.avatar_url, a.emeria_account_id,
           to_jsonb(a)->'panel_access_override' as panel_access_override,
           sa.username as emeria_username, sa.mc_uuid as emeria_mc_uuid, sa.email as emeria_email,
           sa.discord_id as emeria_discord_id, sa.discord_tag as emeria_discord_tag
    from accounts a
    left join site_accounts sa on sa.id = a.emeria_account_id
    where lower(a.username) = lower(${username})
    limit 1
  `.catch(async () => {
    return db()<(Account & { password_hash: string })[]>`
      select id, username, password_hash, site_grade, site_grades, is_founder_chief,
             minecraft_pseudo, avatar_url
      from accounts where lower(username) = lower(${username}) limit 1
    `;
  });
  return rows[0] ? withPanelAccess(rows[0]) : null;
}

export async function findById(id: string): Promise<Account | null> {
  const rows = await db()<Account[]>`
    select a.id, a.username, a.site_grade, a.site_grades, a.is_founder_chief,
           a.minecraft_pseudo, a.avatar_url, a.emeria_account_id,
           to_jsonb(a)->'panel_access_override' as panel_access_override,
           sa.username as emeria_username, sa.mc_uuid as emeria_mc_uuid, sa.email as emeria_email,
           sa.discord_id as emeria_discord_id, sa.discord_tag as emeria_discord_tag
    from accounts a
    left join site_accounts sa on sa.id = a.emeria_account_id
    where a.id = ${id}
    limit 1
  `.catch(async () => {
    return db()<Account[]>`
      select id, username, site_grade, site_grades, is_founder_chief, minecraft_pseudo, avatar_url
      from accounts where id = ${id} limit 1
    `;
  });
  return rows[0] ? withPanelAccess(rows[0]) : null;
}

export async function createAccount(params: {
  username: string;
  password: string;
  minecraftPseudo: string;
}): Promise<Account> {
  const hash = await bcrypt.hash(params.password, 10);
  const rows = await db()<Account[]>`
    insert into accounts (username, password_hash, minecraft_pseudo)
    values (${params.username}, ${hash}, ${params.minecraftPseudo})
    returning id, username, site_grade, site_grades, is_founder_chief, minecraft_pseudo, avatar_url
  `;
  return rows[0]!;
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Authentifie un utilisateur via son compte Emeria (`site_accounts` : pseudo ou email),
 * puis résout ou provisionne son compte X.O Panel lié (`accounts`) de façon bidirectionnelle.
 */
export class MinecraftLinkRequired extends Error {}

export async function findOrProvisionFromEmeria(
  identifier: string,
  password: string,
): Promise<Account | null> {
  const sql = db();
  let emeriaRows: Array<{
    id: number;
    username: string;
    email: string;
    password_hash: string;
    mc_name: string | null;
    mc_uuid: string | null;
    xo_account_id: string | null;
  }> = [];

  try {
    emeriaRows = await sql`
      select id, username, email, password_hash, mc_name, mc_uuid, xo_account_id
      from site_accounts
      where lower(username) = lower(${identifier}) or lower(email) = lower(${identifier})
      limit 2
    `;
    if (!emeriaRows.length) {
      emeriaRows = await sql`
        select id, username, email, password_hash, mc_name, mc_uuid, xo_account_id
        from site_accounts where lower(mc_name) = lower(${identifier})
        limit 2
      `;
    }
  } catch {
    return null;
  }

  const em = emeriaRows.length === 1 ? emeriaRows[0] : null;
  if (!em || !verifyEmeriaPassword(password, em.password_hash)) {
    return null;
  }

  if (!em.mc_uuid || !em.mc_name) throw new MinecraftLinkRequired('Lie ton compte Microsoft depuis ton Compte EmeriaMC.');

  // 1. Cherche un compte X.O appartenant UNIQUEMENT à ce compte Emeria (jamais celui d'un autre utilisateur)
  let xo: Account | null = null;
  if (em.xo_account_id) {
    const candidate = await findById(em.xo_account_id);
    if (candidate && (candidate.emeria_account_id == null || Number(candidate.emeria_account_id) === Number(em.id))) {
      xo = candidate;
    }
  }
  if (!xo) {
    const byLink = await sql<Account[]>`
      select id, username, site_grade, site_grades, is_founder_chief, minecraft_pseudo, avatar_url, emeria_account_id
      from accounts where emeria_account_id = ${em.id} limit 1
    `.catch(() => []);
    xo = byLink[0] ?? null;
  }
  if (!xo && em.mc_uuid && em.mc_name) {
    const byName = await sql<Account[]>`
      select id, username, site_grade, site_grades, is_founder_chief, minecraft_pseudo, avatar_url, emeria_account_id
      from accounts
      where lower(username) = lower(${em.username})
        and lower(minecraft_pseudo) = lower(${em.mc_name})
        and emeria_account_id is null
      limit 1
    `.catch(() => []);
    xo = byName[0] ?? null;
  }

  // 2. Si aucun compte X.O n'existe encore, on en crée un lié automatiquement
  if (!xo) {
    const mcOrUser = (em.mc_name || em.username).trim();
    const isChief = !!em.mc_uuid && !!em.mc_name && FOUNDER_CHIEFS.has(em.mc_name.toLowerCase());
    let grades: string[] = isChief ? ['fondateur'] : [];

    // Tente de récupérer les grades staff depuis la table `staff` si présent
    if (!grades.length) {
      try {
        const staffRows = await sql<{ grades?: string[]; primary_grade?: string }[]>`
          select * from staff
          where active = true
            and (
              lower(site_username) = lower(${em.username})
              or (site_username is null and ${em.mc_name ?? null}::text is not null
                  and lower(pseudo) = lower(${em.mc_name ?? null}))
            )
          order by (site_username is not null) desc
          limit 1
        `;
        const st = staffRows[0];
        if (st) {
          if (Array.isArray(st.grades) && st.grades.length) {
            grades = st.grades.map((g) => String(g).toLowerCase());
          } else if (st.primary_grade) {
            grades = [String(st.primary_grade).toLowerCase()];
          }
        }
      } catch {
        /* ignore */
      }
    }

    const primary = highestGrade(grades);
    const bcryptHash = await bcrypt.hash(password, 10);
    const inserted = await sql<Account[]>`
      insert into accounts (username, password_hash, minecraft_pseudo, site_grade, site_grades, is_founder_chief, emeria_account_id)
      values (${em.username}, ${bcryptHash}, ${em.mc_name ?? null}, ${primary}, ${grades}, ${isChief}, ${em.id})
      returning id, username, site_grade, site_grades, is_founder_chief, minecraft_pseudo, avatar_url, emeria_account_id
    `;
    xo = inserted[0]!;
  } else {
    // Synchronise le lien bidirectionnel + le pseudo Minecraft s'il manque côté X.O
    await sql`
      update accounts
      set emeria_account_id = ${em.id},
          minecraft_pseudo = coalesce(minecraft_pseudo, ${em.mc_name ?? null})
      where id = ${xo.id}
    `.catch(() => {});
  }

  await sql`
    update site_accounts set xo_account_id = ${xo.id} where id = ${em.id}
  `.catch(() => {});

  return (await findById(xo.id)) ?? {
    ...xo,
    minecraft_pseudo: xo.minecraft_pseudo ?? em.mc_name ?? null,
    emeria_account_id: Number(em.id),
    emeria_username: em.username,
    emeria_mc_uuid: em.mc_uuid,
    emeria_email: em.email,
  };
}

/** Comptes provisionnés dans le panel et leur accès effectif. */
export async function listAllAccounts(): Promise<(Account & { created_at: string; has_staff_card: boolean })[]> {
  const rows = await db()<(Account & { created_at: string; has_staff_card: boolean })[]>`
    select a.id, a.username, a.site_grade, a.site_grades, a.is_founder_chief,
           coalesce(sa.mc_name, a.minecraft_pseudo) as minecraft_pseudo, a.avatar_url,
           sa.username as emeria_username,
           exists (
             select 1 from staff s where s.active = true and (
               lower(s.site_username) = lower(coalesce(sa.username, a.username))
               or (s.site_username is null and lower(s.pseudo) = lower(coalesce(sa.mc_name, a.minecraft_pseudo)))
             )
           ) as has_staff_card,
           to_jsonb(a)->'panel_access_override' as panel_access_override,
           to_char(a.created_at at time zone 'Europe/Paris', 'DD/MM/YYYY HH24:MI') as created_at
    from accounts a
    left join site_accounts sa on sa.id = a.emeria_account_id
    order by a.created_at asc
  `;
  return rows.map(withPanelAccess);
}
