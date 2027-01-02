import { lookupPlayerIdentity } from '@/lib/playerIdentity';
import { NextResponse } from 'next/server';
import { db, hasDatabase } from '@xo/db';
import { panelLevel, DISPATCH } from '@xo/shared';
import { ADMIN_LEVEL, requirePanelSection } from '@/lib/guard';
import { igSurveil } from '@/lib/igSurveil';

export const runtime = 'nodejs';

/**
 * Dispatching : le Responsable Com (opresp_com) pose/retire le rôle "didi com" sur le serveur Com ;
 * le Responsable RP (opresp_rp) le rôle "didi rp" sur le serveur RP. Admins et + peuvent les deux.
 * L'action est mise en file (pending_actions) et appliquée par le bot sur le bon serveur.
 */
export async function POST(req: Request) {
  const guarded = await requirePanelSection('reseaux');
  if (guarded instanceof NextResponse) return guarded;
  const { account } = guarded;

  const body = (await req.json().catch(() => ({}))) as { tag?: string; side?: string; on?: boolean };
  const side = body.side === 'rp' ? 'rp' : body.side === 'com' ? 'com' : null;
  const input = typeof body.tag === 'string' ? body.tag.trim() : '';
  const on = !!body.on;
  if (!side || !input || input.length > 64) return NextResponse.json({ error: 'Identité du joueur et côté (com/rp) requis.' }, { status: 400 });

  const level = panelLevel(account.site_grade); // Super-Modo = Admin sur le panel
  const grades = account.site_grades ?? [];
  const conf = DISPATCH[side];
  const allowed = level >= ADMIN_LEVEL || grades.includes(conf.managerGrade);
  if (!allowed) return NextResponse.json({ error: 'Tu ne peux pas dispatcher ce côté.' }, { status: 403 });

  if (!hasDatabase()) return NextResponse.json({ error: 'no database' }, { status: 500 });
  const lookup = input.startsWith('@') ? null : await lookupPlayerIdentity(input);
  if (lookup?.ambiguous) {
    return NextResponse.json({ error: 'Pseudo ambigu. Essaie l’autre pseudo ou saisis le tag Discord précédé de @.' }, { status: 409 });
  }
  const tag = lookup?.identity ? lookup.identity.discord_id : input.replace(/^@/, '');
  if (!tag) return NextResponse.json({ error: 'Discord non lié. Saisis son tag Discord précédé de @ ou renseigne son ID.' }, { status: 400 });
  await db()`
    insert into pending_actions (type, discord_tag, minecraft_pseudo, grades, actor, actor_grade)
    values (${'dispatch.' + side + '.' + (on ? 'add' : 'remove')}, ${tag}, ${''}, ${'[]'}::jsonb, ${account.username}, ${account.site_grade})
  `;
  await igSurveil(account.minecraft_pseudo ?? account.username, 'Panel : dispatch ' + side + ' ' + (on ? 'ajouté' : 'retiré'), tag);
  return NextResponse.json({ ok: true });
}
