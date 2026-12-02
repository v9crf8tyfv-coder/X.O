import { NextResponse } from 'next/server';
import { db, hasDatabase } from '@xo/db';
import { getGrade } from '@xo/shared';
import { getCurrentAccount } from '@/lib/auth';
import { RESP_LEVEL } from '@/lib/guard';

export const runtime = 'nodejs';

/**
 * GESTION BUG (panel) — même table `bug_reports` que le site public (EmeriaSite).
 * Accès : développeur, responsable, cofondateur, fondateur.
 *   -> level >= responsable (70) OU grade `dev` (40, en dessous des admins).
 *
 * Suivi : 1 Signalé → 2 Validé → 3 Correctif en préparation → 4 Correction en cours → 5 Corrigé
 *         → 6 Appliqué en jeu (livraison : importance + "délivré par <dev>")  |  0 Refusé.
 * On AVANCE une étape à la fois (pas de skip). La livraison (6) se fait via `deliver` avec une
 * importance (somme prédéfinie à verser au joueur — à brancher plus tard, cf. TODO).
 *
 * LÉGER (quota) : lecture/écriture à la demande, aucune donnée gardée en mémoire.
 */

const DEV_KEY = 'dev';

async function requireBugManager(): Promise<{ account: Awaited<ReturnType<typeof getCurrentAccount>> } | { error: NextResponse }> {
  const account = await getCurrentAccount();
  if (!account) return { error: NextResponse.json({ error: 'Non connecté.' }, { status: 401 }) };
  const level = getGrade(account.site_grade).level;
  const ok = level >= RESP_LEVEL || (account.site_grades ?? []).includes(DEV_KEY);
  if (!ok) return { error: NextResponse.json({ error: 'Accès refusé.' }, { status: 403 }) };
  return { account };
}

async function ensure(): Promise<void> {
  // La table est créée par le site ; on garantit juste les colonnes utilisées ici.
  await db()`create table if not exists bug_reports (
    id bigserial primary key, author text, title text, description text,
    status int not null default 1, created_at timestamptz not null default now(),
    updated_at timestamptz not null default now())`;
  await db()`alter table bug_reports add column if not exists category text not null default 'divers'`;
  await db()`alter table bug_reports add column if not exists importance text`;
  await db()`alter table bug_reports add column if not exists delivered_by text`;
}

export async function GET(req: Request) {
  if (!hasDatabase()) return NextResponse.json({ bugs: [] });
  const g = await requireBugManager();
  if ('error' in g) return g.error;
  await ensure();
  const cat = new URL(req.url).searchParams.get('category');
  const rows = cat
    ? await db()`select id, author, title, category, status, importance, delivered_by, created_at
                 from bug_reports where category = ${cat}
                 order by (status in (0,6)) asc, updated_at desc limit 300`
    : await db()`select id, author, title, category, status, importance, delivered_by, created_at
                 from bug_reports order by (status in (0,6)) asc, updated_at desc limit 300`;
  return NextResponse.json({ bugs: rows });
}

export async function POST(req: Request) {
  if (!hasDatabase()) return NextResponse.json({ error: 'Base indisponible.' }, { status: 503 });
  const g = await requireBugManager();
  if ('error' in g) return g.error;
  await ensure();

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = Number(body.id);
  const action = String(body.action || '');
  if (!id) return NextResponse.json({ error: 'id manquant.' }, { status: 400 });

  const cur = await db()`select status from bug_reports where id = ${id} limit 1`;
  if (!cur.length) return NextResponse.json({ error: 'Bug introuvable.' }, { status: 404 });
  const status = cur[0].status as number;

  if (action === 'reject') {
    await db()`update bug_reports set status = 0, updated_at = now() where id = ${id}`;
    return NextResponse.json({ ok: true });
  }

  if (action === 'advance') {
    // une étape à la fois, de 1 (Signalé) à 5 (Corrigé). L'étape 6 passe par `deliver`.
    if (status < 1 || status >= 5) {
      return NextResponse.json({ error: 'Cette étape ne peut pas être avancée ici.' }, { status: 400 });
    }
    await db()`update bug_reports set status = ${status + 1}, updated_at = now() where id = ${id}`;
    return NextResponse.json({ ok: true });
  }

  if (action === 'deliver') {
    const importance = String(body.importance || '');
    if (!importance) return NextResponse.json({ error: 'Choisis une importance.' }, { status: 400 });
    if (status !== 5) {
      return NextResponse.json({ error: 'Le bug doit être à l’étape "Corrigé" avant d’être appliqué.' }, { status: 400 });
    }
    const dev = g.account!.minecraft_pseudo || g.account!.username;
    await db()`update bug_reports set status = 6, importance = ${importance}, delivered_by = ${dev}, updated_at = now() where id = ${id}`;
    // TODO (plus tard) : verser une somme prédéfinie (selon `importance`) au joueur `author` en jeu,
    // via le pont IG (une seule fois). Pour l'instant : aucun argent (montants non définis).
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Action inconnue.' }, { status: 400 });
}
