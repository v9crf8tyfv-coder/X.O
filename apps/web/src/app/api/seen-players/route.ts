import { NextResponse } from 'next/server';
import { db, hasDatabase } from '@xo/db';

export const runtime = 'nodejs';

/**
 * Pont IG : le mod (/jt) déclare ses FAUX joueurs ici pour qu'ils soient marqués « déjà vus ».
 * Le watcher de bienvenue du bot (newPlayerWatcher) lit la table `seen_players` : un faux joueur
 * déjà présent dedans n'est donc JAMAIS annoncé « vient de se connecter pour la première fois ».
 * Sécurisé par le secret IG partagé (x-ig-secret), comme les autres endpoints IG.
 */
export async function POST(req: Request) {
  const secret = req.headers.get('x-ig-secret');
  if (!process.env.IG_ACTION_SECRET || secret !== process.env.IG_ACTION_SECRET) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!hasDatabase()) return NextResponse.json({ error: 'no database' }, { status: 500 });

  let body: { pseudos?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }
  const pseudos = Array.isArray(body.pseudos)
    ? body.pseudos.filter((p): p is string => typeof p === 'string' && p.length > 0 && p.length <= 16)
    : [];
  if (pseudos.length === 0) return NextResponse.json({ ok: true, inserted: 0 });

  await db()`
    create table if not exists seen_players (
      pseudo text primary key, first_seen timestamptz not null default now()
    )
  `;
  for (const p of pseudos) {
    await db()`insert into seen_players (pseudo) values (${p}) on conflict (pseudo) do nothing`;
  }
  return NextResponse.json({ ok: true, inserted: pseudos.length });
}
