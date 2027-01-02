import type { Client } from 'discord.js';
import { db, hasDatabase } from '@xo/db';
import { getGrade, type SurveillanceCategory } from '@xo/shared';
import { logSurveillance } from '../lib/surveillance.js';
import { headUrl } from '../lib/headUrl.js';

const EVERY_MS = 30_000;

interface IgAction {
  id: string;
  actor: string;
  action: string;
  target: string | null;
  details: string | null;
  source: string | null;
}

async function ensureTable(): Promise<void> {
  await db()`
    create table if not exists ig_actions (
      id bigserial primary key,
      actor text not null,
      action text not null,
      target text,
      details text,
      source text,
      created_at timestamptz not null default now(),
      processed boolean not null default false
    )
  `;
  await db()`alter table ig_actions add column if not exists source text`;
}

/** Grade le plus élevé d'un pseudo MC (via sa fiche staff / compte) → catégorie + clé. */
async function gradeForPseudo(pseudo: string): Promise<{ category: SurveillanceCategory; key: string | null }> {
  const staff = await db()<{ grades: string[] }[]>`
    select grades from staff where lower(pseudo) = lower(${pseudo}) and active = true limit 1
  `;
  let grades = staff[0]?.grades ?? [];
  if (grades.length === 0) {
    const acc = await db()<{ site_grades: string[] }[]>`
      select site_grades from accounts where lower(minecraft_pseudo) = lower(${pseudo}) limit 1
    `;
    grades = acc[0]?.site_grades ?? [];
  }
  let best: SurveillanceCategory = 'none';
  let key: string | null = null;
  let lvl = -1;
  for (const gk of grades) {
    const g = getGrade(gk);
    if (g.level > lvl) {
      lvl = g.level;
      best = g.surveillance;
      key = gk;
    }
  }
  return { category: best, key };
}

async function tick(client: Client): Promise<void> {
  if (!hasDatabase()) return;
  // 1) PURGE EN MASSE les actions dont l'acteur n'est PAS un staff (joueurs normaux).
  //    EmeriaCore envoie TOUTES les commandes ; seules celles d'un staff sont surveillées.
  //    On marque les autres traitées en un seul UPDATE -> la file n'est jamais engorgée par
  //    le volume des joueurs, et les vraies actions staff ne prennent plus de retard.
  await db()`
    update ig_actions set processed = true
    where processed = false
      and lower(actor) not in (select lower(pseudo) from staff where active = true)
      and lower(actor) not in (
        select lower(minecraft_pseudo) from accounts
        where minecraft_pseudo is not null and coalesce(array_length(site_grades, 1), 0) > 0
      )
  `.catch(() => {});
  // 2) Relaie les actions restantes (uniquement des staff) vers le bon salon de surveillance.
  const rows = await db()<IgAction[]>`
    select id::text as id, actor, action, target, details, source
    from ig_actions where processed = false order by id asc limit 100
  `;
  for (const r of rows) {
    try {
      const { category, key } = await gradeForPseudo(r.actor);
      if (category !== 'none') {
        await logSurveillance(client, {
          category,
          action: r.action,
          actor: r.actor,
          actorGradeKey: key,
          actorAvatar: headUrl(r.actor, 64),
          target: r.target,
          source: r.source === 'site' ? 'site' : 'ig',
          fields: r.details ? [{ name: '📋 Détails', value: r.details.slice(0, 1000) }] : undefined,
        });
      }
    } catch (e) {
      console.error('[ig-surveillance] relais échoué:', e);
    }
    await db()`update ig_actions set processed = true where id = ${r.id}`;
  }
}

/** Relaie les actions staff EN JEU (mute/jail/...) vers le bon salon de surveillance. */
export function startIgActionsWatcher(client: Client): void {
  if (!hasDatabase()) {
    console.log('[ig-surveillance] pas de base → désactivé');
    return;
  }
  ensureTable().catch((e) => console.error('[ig-surveillance] table', e));
  console.log('[ig-surveillance] relai démarré (15s)');
  setInterval(() => {
    tick(client).catch((e) => console.error('[ig-surveillance]', e));
  }, EVERY_MS);
}
