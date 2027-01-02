import { NextResponse } from 'next/server';
import { db, hasDatabase } from '@xo/db';

export const runtime = 'nodejs';

/**
 * Votes récents pour le mod EmeriaCore (système de vote obligatoire toutes les 48 h).
 * GET ?since=<epoch ms> -> [{ pseudo, ts }] : dernier vote de chaque pseudo depuis `since`.
 * Auth : header x-ig-secret == env IG_ACTION_SECRET.
 */
function auth(req: Request): boolean {
  const secret = req.headers.get('x-ig-secret');
  return !!process.env.IG_ACTION_SECRET && secret === process.env.IG_ACTION_SECRET;
}

export async function GET(req: Request) {
  if (!auth(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!hasDatabase()) return NextResponse.json([]);
  const since = Number(new URL(req.url).searchParams.get('since') ?? '0') || 0;
  const rows = await db()<{ pseudo: string; ts: string }[]>`
    select pseudo, (extract(epoch from max(voted_at)) * 1000)::bigint::text as ts
    from site_votes
    where voted_at > to_timestamp(${since} / 1000.0)
    group by pseudo
    order by ts asc
    limit 1000
  `.catch(() => [] as never[]);
  return NextResponse.json(rows.map((r) => ({ pseudo: r.pseudo, ts: Number(r.ts) })));
}

/**
 * POST { pseudo, site } -> enregistre un vote dans `site_votes`.
 * Source fiable : appelé par EmeriaCore (commande console `emeriavote`), elle-même
 * déclenchée par le plugin Votifier du serveur (« commands on vote »). Vote authentifié
 * côté serveur = infalsifiable, contrairement au parsing du salon Discord (qui reste en secours).
 * Anti-doublon : 1 vote par (pseudo, site) et par heure (identique au pont Discord du bot).
 * Auth : header x-ig-secret == env IG_ACTION_SECRET.
 */
export async function POST(req: Request) {
  if (!auth(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!hasDatabase()) return NextResponse.json({ ok: false }, { status: 503 });

  let body: { pseudo?: string; site?: string };
  try {
    body = (await req.json()) as { pseudo?: string; site?: string };
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }

  const pseudo = String(body.pseudo ?? '').trim();
  const site = (String(body.site ?? 'vote').trim() || 'vote').slice(0, 40);
  if (!/^[A-Za-z0-9_]{2,16}$/.test(pseudo)) {
    return NextResponse.json({ error: 'bad pseudo' }, { status: 400 });
  }

  const sql = db();
  const recent = await sql`
    select 1 from site_votes
    where lower(pseudo) = lower(${pseudo}) and site = ${site}
      and voted_at > now() - interval '1 hour'
    limit 1
  `.catch(() => [] as never[]);
  if ((recent as unknown[]).length) return NextResponse.json({ ok: true, dup: true });

  await sql`insert into site_votes (pseudo, site) values (${pseudo}, ${site})`.catch(() => {});
  return NextResponse.json({ ok: true });
}
