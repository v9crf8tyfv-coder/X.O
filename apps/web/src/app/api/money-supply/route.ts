import { NextResponse } from 'next/server';
import { db, hasDatabase } from '@xo/db';
import { requireLevel, FOUNDER_LEVEL } from '@/lib/guard';

export const runtime = 'nodejs';

/**
 * Masse monétaire du serveur (somme de tous les comptes + banque), un instantané par JOUR.
 * Le mod EmeriaCore POSTe le total une fois par jour (quand des joueurs sont en ligne) ;
 * le panel garde le dernier total de la journée. La variation jour-à-jour = argent net
 * créé (positif) ou détruit (négatif) ce jour-là. Aucune dépense Render en plus : l'envoi
 * est collé au polling existant du mod.
 *
 *  - POST (mod, header x-ig-secret) : { total } -> upsert du jour courant (heure de Paris).
 *  - GET  (panel, admin+)          : liste des totaux quotidiens pour le graphique.
 */
async function ensureTable(): Promise<void> {
  await db()`
    create table if not exists money_supply (
      day date primary key,
      total bigint not null,
      updated_at timestamptz not null default now()
    )
  `.catch(() => {});
}

export async function POST(req: Request) {
  const secret = req.headers.get('x-ig-secret');
  if (!process.env.IG_ACTION_SECRET || secret !== process.env.IG_ACTION_SECRET) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!hasDatabase()) return NextResponse.json({ error: 'no database' }, { status: 500 });

  let body: { total?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }
  const total = Number(body.total);
  if (!Number.isFinite(total)) {
    return NextResponse.json({ error: 'total invalide' }, { status: 400 });
  }

  await ensureTable();
  // Un seul enregistrement par jour (le dernier instantané de la journée gagne).
  await db()`
    insert into money_supply (day, total)
    values ((now() at time zone 'Europe/Paris')::date, ${Math.round(total)})
    on conflict (day) do update set total = excluded.total, updated_at = now()
  `.catch(() => {});

  return NextResponse.json({ ok: true });
}

export async function GET() {
  const g = await requireLevel(FOUNDER_LEVEL); // Économie réservée aux fondateurs (co-fonda + fonda)
  if (g instanceof NextResponse) return g;
  if (!hasDatabase()) return NextResponse.json({ points: [] });

  await ensureTable();
  // On renvoie les totaux quotidiens (le client calcule les variations créé/détruit).
  const rows = await db()<{ day: string; total: string }[]>`
    select to_char(day, 'YYYY-MM-DD') as day, total::text as total
    from money_supply
    order by day asc
  `.catch(() => [] as never[]);

  return NextResponse.json({
    points: rows.map((r) => ({ day: r.day, total: Number(r.total) })),
  });
}
