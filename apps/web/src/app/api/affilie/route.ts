import { resolveMinecraftPseudo } from '@/lib/playerIdentity';
import { NextResponse } from 'next/server';
import { db, hasDatabase } from '@xo/db';
import { getCurrentAccount } from '@/lib/auth';
import { panelLevel } from '@xo/shared';
import { ADMIN_LEVEL } from '@/lib/guard';
import { igSurveil } from '@/lib/igSurveil';
import { setAffilieInGame, removeAffilieInGame } from '@/lib/luckpermsSync';

export const runtime = 'nodejs';

/**
 * Grade AFFILIÉ (créateur de contenu restreint) — "considéré comme un Dispatch".
 * Un Admin+ pose/retire le grade pour un joueur (par son pseudo Minecraft). On :
 *  - applique le grade EN JEU (LuckPerms : groupe « affilié » + marqueur emeria.affilie.member) ;
 *  - met en file (pending_actions) la pose/retrait du RÔLE DISCORD affilié, appliqué par le bot
 *    (si le pseudo est lié à un compte avec un tag Discord).
 * En jeu, le joueur bascule ensuite lui-même player <-> affilié via /afon et /afoff.
 */
export async function POST(req: Request) {
  const account = await getCurrentAccount();
  if (!account) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 });

  const level = panelLevel(account.site_grade); // Super-Modo = Admin sur le panel
  if (level < ADMIN_LEVEL) return NextResponse.json({ error: 'Réservé aux Admins et +.' }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { pseudo?: string; on?: boolean };
  const pseudo = await resolveMinecraftPseudo(body.pseudo);
  if (pseudo instanceof NextResponse) return pseudo;
  const on = !!body.on;
  if (!pseudo) return NextResponse.json({ error: 'Pseudo Minecraft du joueur requis.' }, { status: 400 });

  // Applique le grade EN JEU (LuckPerms via MySQL). N'échoue jamais l'action globale.
  let igWarn = '';
  try {
    if (on) await setAffilieInGame(pseudo);
    else await removeAffilieInGame(pseudo);
  } catch (e) {
    igWarn = e instanceof Error ? e.message : String(e);
    console.error('[affilié IG sync]', pseudo, igWarn);
  }

  // Tag Discord lié au pseudo (pour poser le rôle affilié). Facultatif : sans compte lié, on
  // applique quand même le grade en jeu et on signale juste que le rôle Discord n'a pas été posé.
  let discordTag = '';
  if (hasDatabase()) {
    const rows = await db()<{ tag: string | null }[]>`
      select discord_id as tag from site_accounts
      where lower(mc_name) = lower(${pseudo}) and discord_id is not null
      limit 2
    `.catch(() => [] as { tag: string | null }[]);
    discordTag = rows.length === 1 ? (rows[0].tag ?? '').trim() : '';
    if (discordTag) {
      await db()`
        insert into pending_actions (type, discord_tag, minecraft_pseudo, grades, actor, actor_grade)
        values (${'affilie.' + (on ? 'add' : 'remove')}, ${discordTag}, ${pseudo}, ${'[]'}::jsonb, ${account.username}, ${account.site_grade})
      `;
    }
  }

  await igSurveil(account.minecraft_pseudo ?? account.username, 'Panel : affilié ' + (on ? 'posé' : 'retiré'), pseudo);

  return NextResponse.json({
    ok: true,
    discordQueued: !!discordTag,
    igWarn: igWarn || undefined,
  });
}
