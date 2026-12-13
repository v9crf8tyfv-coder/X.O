import { NextResponse } from 'next/server';
import { db, hasDatabase } from '@xo/db';
import { getGrade } from '@xo/shared';
import { getCurrentAccount } from '@/lib/auth';
import { ADMIN_LEVEL } from '@/lib/guard';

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

// Importance -> somme versée IN-GAME au joueur qui a signalé, à l'application en jeu (étape 6).
const AMOUNTS: Record<string, number> = {
  basique: 500, necessaire: 1500, important: 3000, tresimportant: 5000, ultime: 15000, nonclassable: 300,
};
const IMP_LABELS: Record<string, string> = {
  basique: 'Basique', necessaire: 'Nécessaire', important: 'Important',
  tresimportant: 'Très Important', ultime: 'Ultime', nonclassable: 'Non Classable',
};

async function requireBugManager(): Promise<{ account: Awaited<ReturnType<typeof getCurrentAccount>> } | { error: NextResponse }> {
  const account = await getCurrentAccount();
  if (!account) return { error: NextResponse.json({ error: 'Non connecté.' }, { status: 401 }) };
  const level = getGrade(account.site_grade).level; // niveau RÉEL : le Super-Modo n'accède PAS au Bug Report (seul Admin+ ou grade Dev)
  const ok = level >= ADMIN_LEVEL || (account.site_grades ?? []).includes(DEV_KEY);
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
  // Notifications joueur (lues côté site) : posées quand un bug passe appliqué (6) / refusé (0).
  await db()`create table if not exists bug_notifs (
    id bigserial primary key, pseudo text not null, bug_id bigint not null,
    kind text not null, created_at timestamptz not null default now(), read_at timestamptz)`;
}

export async function GET(req: Request) {
  if (!hasDatabase()) return NextResponse.json({ bugs: [] });
  const g = await requireBugManager();
  if ('error' in g) return g.error;
  await ensure();
  const cat = new URL(req.url).searchParams.get('category');
  // Ordre STABLE : on garde l'ordre de création (id). Faire avancer/reculer un palier
  // NE réordonne PAS la liste (avant : updated_at desc faisait remonter le bug modifié).
  const rows = cat
    ? await db()`select id, author, title, category, status, importance, delivered_by, created_at
                 from bug_reports where category = ${cat}
                 order by id desc limit 300`
    : await db()`select id, author, title, category, status, importance, delivered_by, created_at
                 from bug_reports order by id desc limit 300`;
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

  const cur = await db()`select status, author from bug_reports where id = ${id} limit 1`;
  if (!cur.length) return NextResponse.json({ error: 'Bug introuvable.' }, { status: 404 });
  const status = cur[0].status as number;
  const author = (cur[0].author as string | null) || '';

  if (action === 'reject') {
    await db()`update bug_reports set status = 0, updated_at = now() where id = ${id}`;
    // Notifie le joueur (cloche du site).
    if (author) await db()`insert into bug_notifs (pseudo, bug_id, kind) values (${author}, ${id}, 'refused')`;
    return NextResponse.json({ ok: true });
  }

  if (action === 'back') {
    // Revenir en arrière — INTERDIT si délivré (appliqué en jeu = 6, verrouillé).
    if (status === 6) return NextResponse.json({ error: 'Déjà appliqué en jeu — impossible de revenir en arrière.' }, { status: 400 });
    const target = status === 0 ? 1 : status - 1; // refusé -> rouvre à "Signalé" ; sinon une étape en arrière
    if (target < 1) return NextResponse.json({ error: 'Déjà à la première étape.' }, { status: 400 });
    await db()`update bug_reports set status = ${target}, updated_at = now() where id = ${id}`;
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
    if (!(importance in AMOUNTS)) return NextResponse.json({ error: 'Choisis une importance.' }, { status: 400 });
    if (status !== 5) {
      return NextResponse.json({ error: 'Le bug doit être à l’étape "Corrigé" avant d’être appliqué.' }, { status: 400 });
    }
    const dev = g.account!.minecraft_pseudo || g.account!.username;
    await db()`update bug_reports set status = 6, importance = ${importance}, delivered_by = ${dev}, updated_at = now() where id = ${id}`;
    // Notifie le joueur (cloche du site).
    if (author) await db()`insert into bug_notifs (pseudo, bug_id, kind) values (${author}, ${id}, 'applied')`;
    // Verse la somme prédéfinie (selon l'importance) au joueur IN-GAME, via le pont console
    // (table ig_console exécutée par EmeriaCore : /OPpaybkbug <pseudo> <montant>). Une seule fois.
    // IMPORTANT : la récompense est prise sur la BANQUE SERVEUR (pas de création d'argent). Si la
    // banque n'a pas assez, EmeriaCore ne verse RIEN (le joueur ne reçoit alors ni argent ni message).
    const amount = AMOUNTS[importance] || 0;
    if (author && amount > 0) {
      // Loggé dans EmeriaLogs : l'acteur porte le dev + l'importance + le montant (do_log=true).
      const actor = dev + ' [Bug Report #' + id + ' · ' + (IMP_LABELS[importance] || importance) + ' · ' + amount + '$ -> ' + author + ']';
      await db()`create table if not exists ig_console (id bigserial primary key, cmd text not null, actor text, do_log boolean not null default false, processed boolean not null default false, created_at timestamptz not null default now())`;
      await db()`insert into ig_console (cmd, actor, do_log) values (${'OPpaybkbug ' + author + ' ' + amount}, ${actor}, true)`;
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Action inconnue.' }, { status: 400 });
}
